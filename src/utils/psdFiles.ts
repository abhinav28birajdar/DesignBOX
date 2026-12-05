import { fabric } from "fabric";
import { readPsd, writePsd, type Layer, type BlendMode } from "ag-psd";
import { canvasProperties, readProject, type SavedProject } from "./fileUtils";
import { renderDocument } from "./exportUtils";

const compatibleModes: BlendMode[] = [
  "multiply", "screen", "overlay", "darken", "lighten", "color dodge", "color burn",
  "hard light", "soft light", "difference", "exclusion", "hue", "saturation", "color", "luminosity",
];

function normalizeSize(width: number, height: number) {
  if (!width || !height || width > 16384 || height > 16384 || width * height > 64_000_000) {
    throw new Error("PSD supports up to 16,384 pixels per side and 64 megapixels in this editor.");
  }
}

function fromPsdLayer(layer: Layer): fabric.Object | null {
  const paint: fabric.IObjectOptions = {
    opacity: layer.opacity ?? 1,
    visible: !layer.hidden,
    data: { name: layer.name || "Layer" },
    globalCompositeOperation: layer.blendMode && compatibleModes.includes(layer.blendMode)
      ? layer.blendMode.replace(/ /g, "-") as GlobalCompositeOperation : "source-over",
  };
  if (layer.children) {
    const objects = layer.children.map(fromPsdLayer).filter((object): object is fabric.Object => object !== null);
    return objects.length ? new fabric.Group(objects, paint) : null;
  }
  if (!layer.canvas?.width || !layer.canvas.height) return null;
  return new fabric.Image(layer.canvas, { ...paint, left: layer.left ?? 0, top: layer.top ?? 0 });
}

export async function openPsd(file: File): Promise<{ project: SavedProject; compositeOnly: boolean }> {
  const buffer = await file.arrayBuffer();
  if (buffer.byteLength < 26) throw new Error("This is not a valid PSD file.");
  const header = new DataView(buffer);
  if (header.getUint32(0) !== 0x38425053 || header.getUint16(4) !== 1) {
    throw new Error("Choose a standard .psd file.");
  }
  normalizeSize(header.getUint32(18), header.getUint32(14));
  const psd = readPsd(buffer, { skipThumbnail: true });
  const layers = (psd.children ?? []).map(fromPsdLayer).filter((object): object is fabric.Object => object !== null);
  const compositeOnly = layers.length === 0 && !!psd.canvas;
  if (compositeOnly) layers.push(new fabric.Image(psd.canvas!, { data: { name: "Composite image" } }));
  return {
    project: readProject({
      name: file.name.replace(/\.psd$/i, ""),
      width: psd.width,
      height: psd.height,
      background: "",
      fabricJSON: { objects: layers.map((object) => object.toObject(canvasProperties)) },
    }),
    compositeOnly,
  };
}

export async function exportPsd(canvas: fabric.Canvas): Promise<Blob> {
  const width = canvas.getWidth();
  const height = canvas.getHeight();
  normalizeSize(width, height);

  const copy = new fabric.StaticCanvas(document.createElement("canvas"), {
    width, height, enableRetinaScaling: false, renderOnAddRemove: false,
  });
  try {
    await new Promise<void>((resolve) => copy.loadFromJSON(canvas.toJSON(canvasProperties), resolve));
    const composite = renderDocument(copy);
    const layers: Layer[] = [];
    if (copy.backgroundColor || copy.backgroundImage) {
      const background = new fabric.StaticCanvas(document.createElement("canvas"), { width, height, enableRetinaScaling: false });
      try {
        background.backgroundColor = copy.backgroundColor;
        background.backgroundImage = copy.backgroundImage;
        layers.push({ name: "Background", canvas: renderDocument(background) });
      } finally {
        background.dispose();
      }
    }
    for (const [index, object] of copy.getObjects().entries()) {
      const { left, top } = object.getBoundingRect(true, true);
      const { opacity, visible, globalCompositeOperation } = object;
      const blend = globalCompositeOperation?.replace(/-/g, " ") as BlendMode | undefined;
      object.set({ visible: true, opacity: 1, globalCompositeOperation: "source-over" });
      const pixels = object.toCanvasElement({ enableRetinaScaling: false });
      layers.push({
        name: object.data?.name || object.name || `Layer ${index + 1}`,
        left: Math.floor(left),
        top: Math.floor(top),
        opacity: opacity ?? 1,
        hidden: visible === false,
        blendMode: blend && compatibleModes.includes(blend) ? blend : "normal",
        canvas: pixels,
      });
    }
    return new Blob([writePsd({ width, height, canvas: composite, children: layers })], { type: "image/vnd.adobe.photoshop" });
  } finally {
    copy.dispose();
  }
}

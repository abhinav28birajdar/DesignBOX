import type { fabric } from "fabric";

export function renderDocument(
  canvas: fabric.StaticCanvas,
  scale = 1,
  crop?: { left: number; top: number; width: number; height: number },
  background = canvas.backgroundColor,
): HTMLCanvasElement {
  const before = {
    viewportTransform: canvas.viewportTransform,
    backgroundColor: canvas.backgroundColor,
    width: canvas.getWidth(), height: canvas.getHeight(),
    enableRetinaScaling: canvas.enableRetinaScaling,
  };
  const overlays = canvas.getObjects().filter((object) => object.visible && object.excludeFromExport);
  try {
    canvas.viewportTransform = [1, 0, 0, 1, 0, 0];
    canvas.backgroundColor = background;
    overlays.forEach((object) => { object.visible = false; });
    return canvas.toCanvasElement(scale, crop);
  } finally {
    Object.assign(canvas, before);
    overlays.forEach((object) => { object.visible = true; });
    canvas.calcViewportBoundaries();
  }
}

export function canvasToBlob(canvas: HTMLCanvasElement, type = "image/png", quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => canvas.toBlob((blob) => {
    if (blob?.type === type) resolve(blob);
    else reject(new Error(`This browser could not encode ${type}.`));
  }, type, quality));
}

export async function zipFiles(files: Record<string, Uint8Array>): Promise<Blob> {
  const { zip } = await import("fflate");
  return new Promise((resolve, reject) => zip(files, { level: 0 }, (error, data) => {
    if (error) reject(error);
    else resolve(new Blob([new Uint8Array(data)], { type: "application/zip" }));
  }));
}

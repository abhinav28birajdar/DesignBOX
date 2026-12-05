import { useEffect, useState } from "react";
import { fabric } from "fabric";
import localforage from "localforage";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/Tabs";
import { useCanvasStore } from "@/store/canvasStore";
import { useColorStore } from "@/store/colorStore";
import { useNotificationStore } from "@/store/notificationStore";
import { getCurrentProject } from "@/hooks/useFileHandler";
import { addSvgLayer, canvasProperties, readImage, readProject, readSvg, shapeDragType, type SavedProject } from "@/utils/fileUtils";
import { loadGoogleFont } from "@/utils/fontLoader";
import { BUILTIN_SHAPES, PALETTES, BUILTIN_FONTS, TEMPLATE_PRESETS, STICKERS_PACK } from "@/utils/assetsLibrary";

type LocalShape = { id: string; name: string; svg: string; category: string; preview: string };
type Palette = { id: string; name: string; colors: string[] };

function useLibrary<T>(key: string) {
  const [entries, setEntries] = useState<T[]>([]);
  useEffect(() => {
    let mounted = true;
    void localforage.getItem<T[]>(key).then((saved) => {
      if (mounted && Array.isArray(saved)) setEntries(saved);
    }).catch(() => undefined);
    return () => { mounted = false; };
  }, [key]);
  const append = async (entry: T) => {
    const next = [...entries, entry];
    await localforage.setItem(key, next);
    setEntries(next);
  };
  return [entries, append] as const;
}

function fullSvg(shape: LocalShape) {
  return shape.category === "My Shapes" ? shape.svg :
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">${shape.svg.replace(/currentColor/g, "#6366f1")}</svg>`;
}

const assetButton = "surface rounded px-2 py-1.5 text-left text-xs hover:bg-[var(--bg-hover)]";

export const AssetsPanel = ({ onOpenDocument }: { onOpenDocument: (project: SavedProject) => void }) => {
  const canvas = useCanvasStore((state) => state.canvas);
  const [selectedTab, setSelectedTab] = useState("shapes");
  const [shapeSearch, setShapeSearch] = useState("");
  const [stickerSearch, setStickerSearch] = useState("");
  const [fontSearch, setFontSearch] = useState("");
  const [preview, setPreview] = useState("Design Without Limits");
  const [favorites, setFavorites] = useState<string[]>([]);
  const [shapes, addShape] = useLibrary<LocalShape>("designbox-shapes");
  const [palettes, addPalette] = useLibrary<Palette>("designbox-palettes");
  const [templates, addTemplate] = useLibrary<SavedProject>("designbox-templates");
  const notify = useNotificationStore((state) => state.addToast);

  const filteredShapes = [...BUILTIN_SHAPES, ...shapes].filter((shape) =>
    `${shape.name} ${shape.category}`.toLowerCase().includes(shapeSearch.toLowerCase()));

  const loadPalette = (palette: Palette) => {
    const colors = useColorStore.getState();
    palette.colors.forEach(colors.addSwatch);
    if (palette.colors.length) colors.setForeground(palette.colors[0]);
  };

  const uploadSvg = async (file: File) => {
    if (file.size > 2 * 1024 * 1024) throw new Error("Choose an SVG under 2 MB.");
    const svg = await file.text();
    await readSvg(svg);
    await addShape({ id: crypto.randomUUID(), name: file.name.replace(/\.svg$/i, ""), svg, category: "My Shapes", preview: "◇" });
  };

  const extractPalette = async (file: File) => {
    const image = await readImage(file);
    const sample = document.createElement("canvas");
    const scale = Math.min(1, 128 / Math.max(image.width || 1, image.height || 1));
    sample.width = Math.max(1, Math.round((image.width || 1) * scale));
    sample.height = Math.max(1, Math.round((image.height || 1) * scale));
    const ctx = sample.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(image.getElement(), 0, 0, sample.width, sample.height);
    const rgba = ctx.getImageData(0, 0, sample.width, sample.height).data;
    const opaque: number[] = [];
    for (let i = 0; i < rgba.length; i += 4) {
      if (rgba[i + 3] >= 128) opaque.push(rgba[i], rgba[i + 1], rgba[i + 2], 255);
    }
    if (!opaque.length) throw new Error("The image contains no visible colors.");
    const { quantize } = await import("gifenc");
    const colors = quantize(new Uint8ClampedArray(opaque), 5, {
      format: "rgb565", oneBitAlpha: false, clearAlphaThreshold: 0,
    }).map((color) => `#${color.slice(0, 3).map((value) => value.toString(16).padStart(2, "0")).join("")}`);
    const palette = { id: crypto.randomUUID(), name: file.name.replace(/\.[^.]+$/, ""), colors };
    await addPalette(palette);
    loadPalette(palette);
  };

  const applyFont = async (fontFamily: string) => {
    if (!canvas) return;
    const selected = canvas.getActiveObject();
    await loadGoogleFont(fontFamily);
    if (useCanvasStore.getState().canvas !== canvas) return;
    if (selected && ["textbox", "text", "i-text"].includes(selected.type || "")) {
      (selected as fabric.IText).set("fontFamily", fontFamily);
      selected.setCoords();
      canvas.fire("object:modified", { target: selected });
    } else {
      const text = new fabric.IText(preview || fontFamily, {
        left: canvas.getWidth() / 4, top: canvas.getHeight() / 3, fontFamily,
        fontSize: 32, fill: useColorStore.getState().foreground,
      });
      canvas.add(text);
      canvas.setActiveObject(text);
    }
    canvas.requestRenderAll();
  };

  const addSticker = (sticker: { name: string; url: string }) => {
    if (!canvas) return;
    const bitmap = document.createElement("canvas");
    bitmap.width = 192;
    bitmap.height = 192;
    const ctx = bitmap.getContext("2d");
    if (!ctx) return;
    ctx.font = "92px 'Segoe UI Emoji', 'Apple Color Emoji', sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#6366f1";
    ctx.fillText(sticker.url, 96, 102, 172);
    const image = new fabric.Image(bitmap, {
      left: (canvas.getWidth() - 192) / 2, top: (canvas.getHeight() - 192) / 2,
      data: { name: sticker.name },
    });
    canvas.add(image);
    canvas.setActiveObject(image);
    canvas.requestRenderAll();
  };

  const openPreset = (template: (typeof TEMPLATE_PRESETS)[number]) => {
    const [width, height] = template.size.split("x").map(Number);
    if (!width || !height) return;
    const title = new fabric.Textbox(template.name, {
      left: width * 0.09, top: height * 0.42, width: width * 0.82,
      fontSize: Math.max(28, Math.round(Math.min(width, height) * 0.09)),
      fontFamily: "sans-serif", fontWeight: "bold", fill: "#f8fafc", data: { name: "Title" },
    });
    const accent = new fabric.Rect({
      left: width * 0.09, top: height * 0.34, width: width * 0.16, height: height * 0.02,
      fill: "#818cf8", data: { name: "Accent" },
    });
    onOpenDocument(readProject({ name: template.name, width, height, background: "#1e1b4b",
      fabricJSON: { background: "#1e1b4b", objects: [accent.toObject(canvasProperties), title.toObject(canvasProperties)] } }));
  };

  const run = (operation: Promise<unknown>) => void operation.catch((error) =>
    notify(error instanceof Error ? error.message : "Could not load the asset.", "error"));

  const uploadInput = (label: string, accept: string, operation: (file: File) => Promise<void>) => (
    <label className={`${assetButton} block cursor-pointer`}>
      {label}
      <input type="file" className="sr-only" accept={accept} onChange={(event) => {
        const file = event.target.files?.[0];
        if (file) run(operation(file));
        event.target.value = "";
      }} />
    </label>
  );

  return (
    <section className="flex h-full min-h-0 flex-col">
      <h3 className="border-b border-[var(--border)] px-3 py-2 font-semibold">Assets</h3>
      <Tabs value={selectedTab} onValueChange={setSelectedTab} className="flex min-h-0 flex-1 flex-col">
        <TabsList className="h-auto max-w-full gap-1 overflow-x-auto rounded-none p-1">
          {["shapes", "colors", "fonts", "templates", "stickers"].map((tab) => (
            <TabsTrigger key={tab} value={tab} className="px-2 text-xs capitalize">{tab}</TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value="shapes" className="min-h-0 flex-1 space-y-3 overflow-auto p-3">
          <input aria-label="Search shapes" className="surface w-full rounded px-2 py-1.5 text-xs"
            placeholder="Search shapes" value={shapeSearch} onChange={(event) => setShapeSearch(event.target.value)} />
          {uploadInput("Upload SVG", ".svg,image/svg+xml", uploadSvg)}
          {!filteredShapes.length && <p className="text-xs text-[var(--text-muted)]">No matching shapes.</p>}
          {[...new Set(filteredShapes.map((shape) => shape.category))].map((category) => (
            <div key={category}>
              <h4 className="mb-1 text-xs font-medium">{category}</h4>
              <div className="grid grid-cols-4 gap-1">
                {filteredShapes.filter((shape) => shape.category === category).map((shape) => (
                  <div key={shape.id} className="group relative">
                  <button title={shape.name} aria-label={shape.name}
                    className={`${assetButton} flex aspect-square w-full items-center justify-center text-lg`} draggable
                    onDragStart={(event) => {
                      event.dataTransfer.effectAllowed = "copy";
                      event.dataTransfer.setData(shapeDragType, JSON.stringify({ name: shape.name, svg: fullSvg(shape) }));
                    }}
                    onClick={() => { if (canvas) run(addSvgLayer(canvas, fullSvg(shape), shape.name)); }}>
                    {shape.preview}
                  </button>
                  <button type="button" aria-pressed={favorites.includes(shape.id)} aria-label={`Favorite ${shape.name}`}
                    className={`absolute right-0.5 top-0.5 rounded px-0.5 text-xs focus:opacity-100 ${favorites.includes(shape.id)
                      ? "text-amber-400" : "opacity-0 group-hover:opacity-100"}`}
                    onClick={() => setFavorites((previous) => previous.includes(shape.id)
                      ? previous.filter((id) => id !== shape.id) : [...previous, shape.id])}>★</button>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </TabsContent>
        <TabsContent value="colors" className="min-h-0 flex-1 space-y-2 overflow-auto p-3">
          {uploadInput("Extract palette from image", "image/*", extractPalette)}
          {[...palettes, ...PALETTES].map((palette) => (
            <button key={palette.id} className={`${assetButton} block w-full`} onClick={() => loadPalette(palette)}>
              {palette.name}
              <span className="mt-1 flex gap-1">
                {palette.colors.map((color) => <span key={color} className="h-6 flex-1 rounded" style={{ backgroundColor: color }} title={color} />)}
              </span>
            </button>
          ))}
        </TabsContent>
        <TabsContent value="fonts" className="min-h-0 flex-1 space-y-2 overflow-auto p-3">
          <input aria-label="Search fonts" className="surface w-full rounded px-2 py-1.5 text-xs" placeholder="Search fonts"
            value={fontSearch} onChange={(event) => setFontSearch(event.target.value)} />
          <input aria-label="Font preview text" className="surface w-full rounded px-2 py-1.5 text-xs"
            value={preview} onChange={(event) => setPreview(event.target.value)} />
          {BUILTIN_FONTS.filter((font) => font.toLowerCase().includes(fontSearch.toLowerCase())).map((font) => (
            <button key={font} className={`${assetButton} block w-full`} onFocus={() => run(loadGoogleFont(font))}
              onPointerEnter={() => run(loadGoogleFont(font))} onClick={() => run(applyFont(font))}>
              <span className="block">{font}</span>
              <span className="block truncate text-base" style={{ fontFamily: font }}>{preview || font}</span>
            </button>
          ))}
        </TabsContent>
        <TabsContent value="templates" className="min-h-0 flex-1 space-y-2 overflow-auto p-3">
          <button className={assetButton} onClick={() => {
            const current = getCurrentProject();
            if (current) run(addTemplate(current.project).then(() => notify("Template saved.", "success")));
          }}>Save project as template</button>
          {templates.map((project, index) => (
            <button key={index} className={`${assetButton} block w-full`} onClick={() => onOpenDocument(project)}>
              {project.name} · {project.width} × {project.height}
            </button>
          ))}
          <div className="grid grid-cols-2 gap-2">
            {TEMPLATE_PRESETS.map((template) => (
              <button key={template.id} className={assetButton} onClick={() => openPreset(template)}>
                <span className="block">{template.name}</span>
                <span className="text-[var(--text-muted)]">{template.size}</span>
              </button>
            ))}
          </div>
        </TabsContent>
        <TabsContent value="stickers" className="min-h-0 flex-1 space-y-2 overflow-auto p-3">
          <input aria-label="Search stickers" className="surface w-full rounded px-2 py-1.5 text-xs" placeholder="Search stickers"
            value={stickerSearch} onChange={(event) => setStickerSearch(event.target.value)} />
          <div className="grid grid-cols-4 gap-1">
            {STICKERS_PACK.filter((sticker) => `${sticker.name} ${sticker.category}`.toLowerCase().includes(stickerSearch.toLowerCase()))
              .map((sticker) => <button key={sticker.id} title={sticker.name} aria-label={sticker.name}
                className={`${assetButton} flex aspect-square items-center justify-center text-xl`} onClick={() => addSticker(sticker)}>
                {sticker.url}
              </button>)}
          </div>
        </TabsContent>
      </Tabs>
    </section>
  );
};

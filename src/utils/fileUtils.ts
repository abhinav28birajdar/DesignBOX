import localforage from "localforage";
import { fabric } from "fabric";
import { useCanvasStore } from "@/store/canvasStore";
import { useArtboardsStore } from "@/store/artboardsStore";
import { useAnimationStore, type AnimationTrack } from "@/store/animationStore";
import { useNotesStore, type NoteItem } from "@/store/notesStore";
import type { Project, ProjectTab } from "@/types";
import type { Artboard } from "@/utils/artboardUtils";

export interface SavedProject extends Project {
  artboards?: Artboard[];
  notes?: NoteItem[];
  animation?: { tracks: AnimationTrack[]; duration: number };
}

export const recoveryKey = "designbox_autosave";
export const canvasProperties = ["data", "globalCompositeOperation", "name", "id"];

export function serializeProject(canvas: fabric.Canvas, tab: ProjectTab): SavedProject {
  const timestamp = new Date().toISOString();
  const { tracks, duration } = useAnimationStore.getState();
  return {
    app: "DesignBox",
    version: "1.1",
    name: tab.name,
    created: timestamp,
    modified: timestamp,
    width: canvas.getWidth(),
    height: canvas.getHeight(),
    dpi: tab.dpi,
    background: typeof canvas.backgroundColor === "string" ? canvas.backgroundColor : tab.background,
    fabricJSON: canvas.toJSON(canvasProperties),
    guides: useCanvasStore.getState().guides,
    artboards: useArtboardsStore.getState().artboards,
    notes: useNotesStore.getState().notes,
    animation: { tracks, duration },
  };
}

export function readProject(value: unknown, filename = "Untitled"): SavedProject {
  if (!value || typeof value !== "object") throw new Error("Invalid DesignBox project.");
  const project = value as Partial<SavedProject> & {
    canvas?: { width?: number; height?: number; dpi?: number; background?: string };
  };
  if (!Array.isArray(project.fabricJSON?.objects) || (project.app && project.app !== "DesignBox")) {
    throw new Error("The file does not contain a DesignBox canvas.");
  }
  const dimension = (value: unknown, fallback: number) =>
    typeof value === "number" && Number.isFinite(value) && value >= 1 && value <= 32767
      ? Math.round(value)
      : fallback;

  return {
    ...project,
    app: "DesignBox",
    version: "1.1",
    name: typeof project.name === "string" && project.name.trim() ? project.name : filename,
    created: project.created ?? new Date().toISOString(),
    modified: project.modified ?? new Date().toISOString(),
    width: dimension(project.width ?? project.canvas?.width, 1920),
    height: dimension(project.height ?? project.canvas?.height, 1080),
    dpi: dimension(project.dpi ?? project.canvas?.dpi, 72),
    background: project.background ?? project.canvas?.background ?? project.fabricJSON.background ?? "#ffffff",
    fabricJSON: project.fabricJSON,
  };
}

export async function readImage(file: File): Promise<fabric.Image> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("The image file could not be read."));
    reader.readAsDataURL(file);
  });
  return new Promise((resolve, reject) => {
    fabric.Image.fromURL(dataUrl, (image) => {
      if (!image?.width || !image.height) {
        reject(new Error("The browser could not decode this image."));
        return;
      }
      image.set({ data: { name: file.name, layerType: "image" } });
      resolve(image);
    });
  });
}

export function readSvg(markup: string): Promise<fabric.Object> {
  const svg = new DOMParser().parseFromString(markup, "image/svg+xml").documentElement;
  if (svg.localName !== "svg") return Promise.reject(new Error("Choose a valid SVG file."));
  return new Promise((resolve, reject) => {
    fabric.loadSVGFromString(markup, (items, options) => {
      const shapes = items.filter(Boolean);
      if (shapes.length) resolve(fabric.util.groupSVGElements(shapes, options));
      else reject(new Error("The SVG does not contain a supported vector shape."));
    });
  });
}

export const shapeDragType = "application/x-designbox-svg";

export async function addSvgLayer(canvas: fabric.Canvas, markup: string, name: string, position?: { x: number; y: number }) {
  const shape = await readSvg(markup);
  if (useCanvasStore.getState().canvas !== canvas) return;
  shape.scale(Math.min(1, (canvas.getWidth() * 0.8) / (shape.width || 1),
    (canvas.getHeight() * 0.8) / (shape.height || 1)));
  shape.set({
    left: position ? position.x - shape.getScaledWidth() / 2 : (canvas.getWidth() - shape.getScaledWidth()) / 2,
    top: position ? position.y - shape.getScaledHeight() / 2 : (canvas.getHeight() - shape.getScaledHeight()) / 2,
    data: { name },
  });
  canvas.add(shape);
  canvas.setActiveObject(shape);
  canvas.requestRenderAll();
}

export async function listProjects(): Promise<Array<{ id: string; project: SavedProject }>> {
  const projects: Array<{ id: string; project: SavedProject }> = [];
  await localforage.iterate((value: unknown, key: string) => {
    if (key !== recoveryKey && !key.startsWith("project_")) return;
    try {
      projects.push({ id: key, project: readProject(value) });
    } catch {
      // Skip unreadable entries while keeping the rest of the local library.
    }
  });
  return projects.sort((a, b) => Date.parse(b.project.modified) - Date.parse(a.project.modified));
}

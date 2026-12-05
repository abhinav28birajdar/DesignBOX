import { useEffect } from "react";
import { fabric } from "fabric";
import { useCanvasStore } from "@/store/canvasStore";
import { useNotificationStore } from "@/store/notificationStore";
import { canvasProperties, readImage, readSvg } from "@/utils/fileUtils";

let clipboard: fabric.Object | undefined;
let pendingCopy: Promise<void> = Promise.resolve();

function currentCanvas() {
  return useCanvasStore.getState().canvas;
}

function clone(object: fabric.Object): Promise<fabric.Object> {
  return new Promise((resolve) => object.clone(resolve, canvasProperties));
}

function isCurrent(canvas: fabric.Canvas) {
  return currentCanvas() === canvas;
}

function editingText(canvas: fabric.Canvas, target: EventTarget | null) {
  return (target instanceof HTMLElement && !!target.closest("input, textarea, select, [contenteditable]")) ||
    (canvas.getActiveObject() as fabric.IText | undefined)?.isEditing === true;
}

function addObjects(canvas: fabric.Canvas, object: fabric.Object, offset = 0) {
  canvas.discardActiveObject();
  object.set({ left: (object.left ?? 0) + offset, top: (object.top ?? 0) + offset });
  if (object.type === "activeSelection") {
    const selection = object as fabric.ActiveSelection;
    selection.canvas = canvas;
    for (const item of selection.getObjects()) canvas.add(item);
  } else {
    canvas.add(object);
  }
  object.setCoords();
  canvas.setActiveObject(object);
  canvas.requestRenderAll();
}

export function copyLayers(cut = false) {
  const canvas = currentCanvas();
  const object = canvas?.getActiveObject();
  if (!canvas || !object) return;
  const objects = canvas.getActiveObjects();
  pendingCopy = clone(object).then((result) => {
    clipboard = result;
    if (cut && isCurrent(canvas)) {
      canvas.discardActiveObject();
      canvas.remove(...objects);
      canvas.requestRenderAll();
    }
  });
}

export async function pasteLayers(inPlace = false) {
  const canvas = currentCanvas();
  if (!canvas) return;
  await pendingCopy;
  if (!clipboard || !isCurrent(canvas)) return;
  const object = await clone(clipboard);
  if (isCurrent(canvas)) addObjects(canvas, object, inPlace ? 0 : 10);
}

export async function duplicateLayers() {
  const canvas = currentCanvas();
  const object = canvas?.getActiveObject();
  if (!canvas || !object) return;
  const result = await clone(object);
  if (isCurrent(canvas)) addObjects(canvas, result);
}

async function pasteExternal(canvas: fabric.Canvas, data: DataTransfer) {
  let image = [...data.files].find((file) => file.type.startsWith("image/"));
  const text = data.getData("text/plain").trim();
  if (!image && /^https?:\/\/\S+$/i.test(text)) {
    const response = await fetch(text, { credentials: "omit" });
    if (!response.ok) throw new Error("The image could not be fetched.");
    const blob = await response.blob();
    if (!blob.type.startsWith("image/")) throw new Error("The URL does not point to an image.");
    image = new File([blob], "Pasted image", { type: blob.type });
  }
  let object: fabric.Object;
  if (image) {
    object = await readImage(image);
  } else {
    object = await readSvg(text);
  }
  if (!isCurrent(canvas)) return;
  const maxWidth = canvas.getWidth() * 0.9;
  const maxHeight = canvas.getHeight() * 0.9;
  const scale = Math.min(1, maxWidth / (object.width || 1), maxHeight / (object.height || 1));
  object.scale(scale);
  object.set({ left: (canvas.getWidth() - object.getScaledWidth()) / 2,
    top: (canvas.getHeight() - object.getScaledHeight()) / 2 });
  addObjects(canvas, object);
}

export function useCanvasClipboard() {
  useEffect(() => {
    const copy = (event: ClipboardEvent) => {
      const canvas = currentCanvas();
      if (!canvas?.getActiveObject() || editingText(canvas, event.target)) return;
      event.preventDefault();
      copyLayers(event.type === "cut");
    };
    const paste = (event: ClipboardEvent) => {
      const canvas = currentCanvas();
      const data = event.clipboardData;
      if (!canvas || !data || editingText(canvas, event.target)) return;
      const text = data.getData("text/plain").trim();
      const hasImage = [...data.files].some((file) => file.type.startsWith("image/")) ||
        /^(<svg\b|https?:\/\/\S+$)/i.test(text);
      event.preventDefault();
      if (hasImage) {
        void pasteExternal(canvas, data).catch(() =>
          useNotificationStore.getState().addToast("Could not paste this image or SVG.", "error"));
      } else {
        void pasteLayers();
      }
    };
    const special = (event: KeyboardEvent) => {
      const canvas = currentCanvas();
      if (!canvas || !(event.ctrlKey || event.metaKey) || editingText(canvas, event.target)) return;
      if (event.shiftKey && event.key.toLowerCase() === "v") {
        event.preventDefault();
        void pasteLayers(true);
      } else if (!event.shiftKey && event.key.toLowerCase() === "j") {
        event.preventDefault();
        void duplicateLayers();
      }
    };
    window.addEventListener("copy", copy);
    window.addEventListener("cut", copy);
    window.addEventListener("paste", paste);
    window.addEventListener("keydown", special);
    return () => {
      window.removeEventListener("copy", copy);
      window.removeEventListener("cut", copy);
      window.removeEventListener("paste", paste);
      window.removeEventListener("keydown", special);
    };
  }, []);
}

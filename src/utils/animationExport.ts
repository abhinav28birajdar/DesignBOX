import { fabric } from "fabric";
import type { Keyframe } from "@/store/animationStore";
import { useAnimationStore } from "@/store/animationStore";
import { canvasProperties } from "./fileUtils";
import { canvasToBlob, renderDocument, zipFiles } from "./exportUtils";

export type AnimationFormat = "gif" | "webm" | "png-zip" | "apng";

const animationProperties = {
  x: "left", y: "top", scaleX: "scaleX", scaleY: "scaleY", angle: "angle", opacity: "opacity",
} as const;

export function applyAnimationFrame(canvas: fabric.StaticCanvas, time: number) {
  const { tracks, getPropertyAtTime } = useAnimationStore.getState();
  const objects = canvas.getObjects();
  for (const track of tracks) {
    const object = objects.find((item) => [item.data?.layerId, item.name].includes(track.objectId));
    if (!object) continue;
    for (const property of Object.keys(animationProperties) as (keyof Keyframe["properties"])[]) {
      const value = getPropertyAtTime(track.id, time, property);
      if (value !== undefined) object.set(animationProperties[property], value);
    }
    object.setCoords();
  }
}

function nextFrame() {
  return new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
}

export async function exportAnimation(
  canvas: fabric.Canvas, format: AnimationFormat, fps: number, signal: AbortSignal,
  onProgress: (progress: number) => void,
): Promise<Blob> {
  const { duration, tracks } = useAnimationStore.getState();
  const frameCount = Math.max(2, Math.ceil(duration * fps / 1000));
  const width = canvas.getWidth();
  const height = canvas.getHeight();
  if (!tracks.some((track) => track.keyframes.length > 0)) throw new Error("Add a keyframe before exporting.");
  if (format !== "webm" && width * height * frameCount > 40_000_000) {
    throw new Error("Reduce the document dimensions, duration, or frame rate for this export.");
  }
  const copy = new fabric.StaticCanvas(document.createElement("canvas"), {
    width, height, enableRetinaScaling: false, renderOnAddRemove: false,
  });
  try {
    await new Promise<void>((resolve) => copy.loadFromJSON(canvas.toJSON(canvasProperties), resolve));
    const paint = (index: number) => {
      if (signal.aborted) throw new DOMException("Export cancelled.", "AbortError");
      onProgress(Math.round((index + 1) * 100 / frameCount));
      applyAnimationFrame(copy, Math.min(duration, index * 1000 / fps));
      return renderDocument(copy);
    };

    if (format === "webm") {
      const screen = document.createElement("canvas");
      screen.width = width;
      screen.height = height;
      const context = screen.getContext("2d");
      if (!context || !screen.captureStream || typeof MediaRecorder === "undefined" ||
        !MediaRecorder.isTypeSupported("video/webm")) {
        throw new Error("WebM recording is unavailable in this browser.");
      }
      const stream = screen.captureStream(fps);
      const recorder = new MediaRecorder(stream, { mimeType: "video/webm" });
      const parts: Blob[] = [];
      recorder.addEventListener("dataavailable", (event) => { if (event.data.size) parts.push(event.data); });
      const result = new Promise<Blob>((resolve) => recorder.addEventListener("stop", () =>
        resolve(new Blob(parts, { type: "video/webm" })), { once: true }));
      try {
        recorder.start();
        for (let index = 0; index < frameCount; index++) {
          context.clearRect(0, 0, width, height);
          context.drawImage(paint(index), 0, 0);
          await new Promise((resolve) => setTimeout(resolve, 1000 / fps));
        }
        recorder.stop();
        return await result;
      } finally {
        if (recorder.state !== "inactive") recorder.stop();
        stream.getTracks().forEach((track) => track.stop());
      }
    }

    if (format === "gif") {
      const { GIFEncoder, quantize, applyPalette } = await import("gifenc");
      const gif = GIFEncoder();
      for (let index = 0; index < frameCount; index++) {
        const pixels = paint(index).getContext("2d")!.getImageData(0, 0, width, height).data;
        const format = "rgba4444";
        const palette = quantize(pixels, 256, { format, oneBitAlpha: true, clearAlphaThreshold: 127 });
        const transparentIndex = palette.findIndex((color: number[]) => color[3] === 0);
        gif.writeFrame(applyPalette(pixels, palette, format), width, height, {
          palette, delay: 1000 / fps, transparent: transparentIndex >= 0,
          transparentIndex: Math.max(0, transparentIndex), dispose: 2,
        });
        await nextFrame();
      }
      gif.finish();
      return new Blob([new Uint8Array(gif.bytes())], { type: "image/gif" });
    }

    if (format === "apng") {
      const { default: upng } = await import("upng-js");
      const frames: ArrayBuffer[] = [];
      for (let index = 0; index < frameCount; index++) {
        const pixels = paint(index).getContext("2d")!.getImageData(0, 0, width, height).data;
        frames.push(new Uint8Array(pixels).buffer);
        await nextFrame();
      }
      if (signal.aborted) throw new DOMException("Export cancelled.", "AbortError");
      return new Blob([upng.encode(frames, width, height, 0, frames.map(() => Math.round(1000 / fps)))], { type: "image/png" });
    }

    const files: Record<string, Uint8Array> = {};
    for (let index = 0; index < frameCount; index++) {
      const blob = await canvasToBlob(paint(index));
      files[`frame-${String(index + 1).padStart(4, "0")}.png`] = new Uint8Array(await blob.arrayBuffer());
    }
    return await zipFiles(files);
  } finally {
    copy.dispose();
  }
}

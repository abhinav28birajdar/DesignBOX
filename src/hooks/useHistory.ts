import { useCallback } from "react";
import type { fabric } from "fabric";
import { useHistoryStore, type HistoryEntry } from "@/store/historyStore";
import { useCanvasStore } from "@/store/canvasStore";
import { useLayersStore } from "@/store/layersStore";
import { canvasProperties } from "@/utils/fileUtils";

function restore(canvas: fabric.Canvas | null, takeEntry: () => HistoryEntry | null) {
  if (!canvas || useHistoryStore.getState().restoring) return;
  const entry = takeEntry();
  if (!entry) return;
  useHistoryStore.setState({ restoring: true });
  canvas.loadFromJSON(entry.json, () => {
    if (useCanvasStore.getState().canvas !== canvas) return;
    useLayersStore.getState().syncFromCanvas(canvas);
    useHistoryStore.setState({ restoring: false });
    canvas.requestRenderAll();
  });
}

export const useHistory = () => {
  const canvas = useCanvasStore((state) => state.canvas);
  const past = useHistoryStore((state) => state.past);
  const snapshot = useCallback((label: string) => {
    if (canvas) useHistoryStore.getState().push(JSON.stringify(canvas.toJSON(canvasProperties)), label);
  }, [canvas]);
  const undo = useCallback(() => restore(canvas, useHistoryStore.getState().undo), [canvas]);
  const redo = useCallback(() => restore(canvas, useHistoryStore.getState().redo), [canvas]);
  const jumpTo = useCallback((id: string) => restore(canvas, () => useHistoryStore.getState().jumpTo(id)), [canvas]);

  return { snapshot, undo, redo, jumpTo, past };
};

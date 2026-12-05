import { useState } from "react";
import { saveAs } from "file-saver";
import { useArtboardsStore } from "@/store/artboardsStore";
import { useCanvasStore } from "@/store/canvasStore";
import { useNotificationStore } from "@/store/notificationStore";
import { canvasToBlob, renderDocument, zipFiles } from "@/utils/exportUtils";
import { canvasProperties } from "@/utils/fileUtils";
import type { Artboard } from "@/utils/artboardUtils";
import type { fabric } from "fabric";

export default function ArtboardsPanel() {
  const canvas = useCanvasStore((state) => state.canvas);
  const { artboards, selectedArtboardId, selectArtboard, addArtboard, updateArtboard, deleteArtboard, setArtboards } = useArtboardsStore();
  const [exporting, setExporting] = useState(false);
  const [duplicating, setDuplicating] = useState(false);
  const selected = artboards.find((board) => board.id === selectedArtboardId);

  const focus = (board: Artboard) => {
    selectArtboard(board.id);
    if (!canvas) return;
    const zoom = canvas.getZoom();
    canvas.setViewportTransform([zoom, 0, 0, zoom, -board.left * zoom, -board.top * zoom]);
    canvas.requestRenderAll();
  };

  const add = () => {
    if (!canvas) return;
    const board = {
      id: crypto.randomUUID(),
      name: `Artboard ${artboards.length + 1}`,
      left: Math.max(0, ...artboards.map((board) => board.left + board.width + 48)),
      top: 0,
      width: canvas.getWidth(),
      height: canvas.getHeight(),
      backgroundColor: "#ffffff",
      visible: true,
      locked: false,
    };
    addArtboard(board);
    focus(board);
  };

  const download = async (all: boolean) => {
    if (!canvas || !selected) return;
    const boards = all ? artboards.filter((board) => board.visible) : [selected];
    if (!boards.length) return;
    setExporting(true);
    try {
      const files: Record<string, Uint8Array> = {};
      for (const board of boards) {
        if (useCanvasStore.getState().canvas !== canvas) return;
        const frame = renderDocument(canvas, 1, board, board.backgroundColor);
        const blob = await canvasToBlob(frame);
        const name = board.name.replace(/[^\p{L}\p{N} _-]/gu, "-").trim() || "Artboard";
        if (!all) {
          saveAs(blob, `${name}.png`);
          return;
        }
        let filename = `${name}.png`;
        let suffix = 2;
        while (files[filename]) filename = `${name}-${suffix++}.png`;
        files[filename] = new Uint8Array(await blob.arrayBuffer());
      }
      saveAs(await zipFiles(files), "artboards.zip");
    } catch {
      useNotificationStore.getState().addToast("Artboard export failed.", "error");
    } finally {
      setExporting(false);
    }
  };

  const reorder = (offset: number) => {
    const index = artboards.findIndex((board) => board.id === selectedArtboardId);
    const destination = index + offset;
    if (index < 0 || destination < 0 || destination >= artboards.length) return;
    const ordered = [...artboards];
    ordered.splice(destination, 0, ...ordered.splice(index, 1));
    setArtboards(ordered);
  };

  const duplicate = async () => {
    if (!canvas || !selected) return;
    setDuplicating(true);
    try {
      const left = Math.max(...artboards.map((board) => board.left + board.width)) + 48;
      const clones = await Promise.all(canvas.getObjects().filter((object) => {
        if (object.excludeFromExport) return false;
        const center = object.getCenterPoint();
        return center.x >= selected.left && center.x < selected.left + selected.width &&
          center.y >= selected.top && center.y < selected.top + selected.height;
      }).map((object) => new Promise<fabric.Object>((resolve) => object.clone(resolve, canvasProperties))));
      if (useCanvasStore.getState().canvas !== canvas) return;
      const board = { ...selected, id: crypto.randomUUID(), name: `${selected.name} copy`, left };
      for (const clone of clones) {
        clone.set({ left: (clone.left ?? 0) + left - selected.left,
          data: { ...clone.data, layerId: crypto.randomUUID() } });
        clone.setCoords();
      }
      canvas.add(...clones);
      addArtboard(board);
      focus(board);
    } catch {
      useNotificationStore.getState().addToast("Could not duplicate this artboard.", "error");
    } finally {
      setDuplicating(false);
    }
  };

  return (
    <section className="flex flex-col gap-3 p-3 text-sm">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold">Artboards</h3>
        <button className="surface rounded px-2 py-1" onClick={add}>Add artboard</button>
      </div>
      {artboards.map((board) => (
        <button key={board.id} onClick={() => focus(board)}
          className={`flex items-center justify-between rounded px-3 py-2 ${selected === board ? "bg-indigo-600" : "surface"}`}>
          <span className="truncate">{board.name}</span>
          <span className="shrink-0 text-xs">{board.width} × {board.height}</span>
        </button>
      ))}
      {selected && (
        <>
          <label className="flex flex-col gap-1">
            Name
            <input className="surface rounded px-2 py-1" value={selected.name}
              onChange={(event) => updateArtboard(selected.id, { name: event.target.value })} />
          </label>
          <div className="grid grid-cols-2 gap-2">
            {(["left", "top", "width", "height"] as const).map((key) => (
              <label key={key} className="flex flex-col gap-1 capitalize">
                {key}
                <input type="number" className="surface min-w-0 rounded px-2 py-1"
                  value={selected[key]} disabled={selected.locked}
                  onChange={(event) => {
                    const value = event.target.valueAsNumber;
                    if (!Number.isFinite(value)) return;
                    updateArtboard(selected.id, { [key]: key === "width" || key === "height"
                      ? Math.max(1, Math.min(16384, Math.round(value))) : Math.round(value) });
                  }} />
              </label>
            ))}
          </div>
          <label className="flex items-center justify-between">
            Background
            <input type="color" disabled={selected.locked}
              value={/^#[\da-f]{6}$/i.test(selected.backgroundColor) ? selected.backgroundColor : "#ffffff"}
              onChange={(event) => updateArtboard(selected.id, { backgroundColor: event.target.value })} />
          </label>
          <div className="flex flex-wrap gap-2">
            <button className="surface rounded px-2 py-1" onClick={() => reorder(-1)}>Move up</button>
            <button className="surface rounded px-2 py-1" onClick={() => reorder(1)}>Move down</button>
            <button className="surface rounded px-2 py-1" disabled={duplicating}
              onClick={() => void duplicate()}>{duplicating ? "Duplicating…" : "Duplicate with layers"}</button>
            <button className="surface rounded px-2 py-1" onClick={() => updateArtboard(selected.id, { locked: !selected.locked })}>
              {selected.locked ? "Unlock" : "Lock"}
            </button>
            <button className="surface rounded px-2 py-1" onClick={() => updateArtboard(selected.id, { visible: !selected.visible })}>
              {selected.visible ? "Hide" : "Show"}
            </button>
            <button className="surface rounded px-2 py-1" disabled={artboards.length < 2} onClick={() => {
              deleteArtboard(selected.id);
              const next = useArtboardsStore.getState().getSelectedArtboard();
              if (next) focus(next);
            }}>Delete</button>
          </div>
          <div className="flex flex-wrap gap-2">
            <button className="surface rounded px-2 py-1" disabled={exporting} onClick={() => void download(false)}>Export PNG</button>
            <button className="rounded bg-indigo-600 px-2 py-1 text-white" disabled={exporting}
              onClick={() => void download(true)}>{exporting ? "Exporting…" : "Export all as ZIP"}</button>
          </div>
        </>
      )}
    </section>
  );
}

import { useEffect, useRef, type PointerEvent } from "react";
import { fabric } from "fabric";
import { useCanvasStore } from "@/store/canvasStore";
import { renderDocument } from "@/utils/exportUtils";

const previewWidth = 248;
const previewHeight = 158;

function getPreviewBounds(canvas: fabric.Canvas) {
  const scale = Math.min(previewWidth / canvas.getWidth(), previewHeight / canvas.getHeight());
  return { scale, x: (previewWidth - canvas.getWidth() * scale) / 2,
    y: (previewHeight - canvas.getHeight() * scale) / 2 };
}

function getWorkspace(canvas: fabric.Canvas) {
  return canvas.getSelectionElement().closest<HTMLElement>("[data-designbox-workspace]");
}

export const NavigatorPanel = () => {
  const canvas = useCanvasStore((state) => state.canvas);
  const zoom = useCanvasStore((state) => state.zoom);
  const setZoom = useCanvasStore((state) => state.setZoom);
  const previewRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!canvas || !previewRef.current) return;
    const preview = previewRef.current;
    const context = preview.getContext("2d");
    if (!context) return;
    const draw = () => {
      const { scale, x, y } = getPreviewBounds(canvas);
      if (!Number.isFinite(scale) || scale <= 0) return;
      const viewport = canvas.viewportTransform ?? [1, 0, 0, 1, 0, 0];
      const workspace = getWorkspace(canvas);
      const visibleWidth = Math.min(canvas.getWidth(), workspace?.clientWidth ?? canvas.getWidth());
      const visibleHeight = Math.min(canvas.getHeight(), workspace?.clientHeight ?? canvas.getHeight());
      context.fillStyle = "#0f172a";
      context.fillRect(0, 0, previewWidth, previewHeight);
      context.fillStyle = "#e5e7eb";
      context.fillRect(x, y, canvas.getWidth() * scale, canvas.getHeight() * scale);
      context.drawImage(renderDocument(canvas, scale), x, y);
      context.strokeStyle = "#f87171";
      context.lineWidth = 1.5;
      context.strokeRect(x - viewport[4] * scale / viewport[0], y - viewport[5] * scale / viewport[3],
        visibleWidth * scale / viewport[0], visibleHeight * scale / viewport[3]);
    };
    draw();
    const interval = window.setInterval(draw, 700);
    return () => window.clearInterval(interval);
  }, [canvas, zoom]);

  const pan = (event: PointerEvent<HTMLCanvasElement>) => {
    if (!canvas) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const { scale, x, y } = getPreviewBounds(canvas);
    const viewportZoom = canvas.getZoom();
    const view = getWorkspace(canvas);
    const w = Math.min(canvas.getWidth(), view?.clientWidth ?? canvas.getWidth());
    const h = Math.min(canvas.getHeight(), view?.clientHeight ?? canvas.getHeight());
    const targetX = ((event.clientX - rect.left) * previewWidth / rect.width - x) / scale;
    const targetY = ((event.clientY - rect.top) * previewHeight / rect.height - y) / scale;
    canvas.absolutePan(new fabric.Point(targetX * viewportZoom - w / 2, targetY * viewportZoom - h / 2));
    canvas.requestRenderAll();
  };

  const fit = () => {
    if (!canvas) return;
    const workspace = getWorkspace(canvas);
    if (!workspace) return;
    canvas.absolutePan(new fabric.Point(0, 0));
    setZoom(Math.floor(Math.min((workspace.clientWidth - 36) / canvas.getWidth(),
      (workspace.clientHeight - 36) / canvas.getHeight()) * 100));
  };

  return (
    <section className="flex flex-col gap-3 p-3 text-sm">
      <h3 className="font-semibold">Navigator</h3>
      <canvas ref={previewRef} width={previewWidth} height={previewHeight}
        aria-label="Document preview. Drag to pan."
        className="w-full touch-none rounded border border-slate-700"
        onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); pan(event); }}
        onPointerMove={(event) => { if (event.currentTarget.hasPointerCapture(event.pointerId)) pan(event); }} />
      <label className="flex items-center gap-2">
        Zoom
        <input type="range" className="min-w-0 flex-1 accent-indigo-500" aria-label="Navigator zoom"
          min={10} max={3200} value={zoom} onChange={(event) => setZoom(event.target.valueAsNumber)} />
        <input type="number" aria-label="Zoom percentage" className="surface w-16 rounded px-1 py-1"
          min={10} max={3200} defaultValue={zoom} key={zoom}
          onBlur={(event) => {
            if (Number.isFinite(event.target.valueAsNumber)) setZoom(event.target.valueAsNumber);
          }}
          onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }} />
      </label>
      <div className="flex flex-wrap gap-2">
        <button className="surface rounded px-2 py-1" onClick={fit}>Fit</button>
        {[50, 100, 200].map((percent) => <button key={percent} className="surface rounded px-2 py-1"
          onClick={() => setZoom(percent)}>{percent}%</button>)}
      </div>
    </section>
  );
};

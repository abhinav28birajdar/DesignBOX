import { fabric } from "fabric";
import type { ToolContext } from "@/tools/toolCommon";
import { disableDrawing } from "@/tools/toolCommon";

type Point = { x: number; y: number };
type Anchor = Point & { tangent?: Point };

export const activatePenTool = ({ canvas, foreground, options, onLayerSync }: ToolContext) => {
  disableDrawing(canvas);
  canvas.selection = false;
  canvas.skipTargetFind = true;
  canvas.defaultCursor = "crosshair";
  const anchors: Anchor[] = [];
  let draft: fabric.Path | undefined;
  let drawing = false;

  function segment(from: Anchor, to: Anchor): string {
    if (!from.tangent && !to.tangent) return `L ${to.x} ${to.y}`;
    const outgoing = from.tangent ?? { x: 0, y: 0 };
    const incoming = to.tangent ?? { x: 0, y: 0 };
    return `C ${from.x + outgoing.x} ${from.y + outgoing.y} ${to.x - incoming.x} ${to.y - incoming.y} ${to.x} ${to.y}`;
  }

  function pathData(points: Anchor[], closed: boolean) {
    const first = points[0];
    const commands = [`M ${first.x} ${first.y}`];
    for (let i = 1; i < points.length; i++) commands.push(segment(points[i - 1], points[i]));
    if (closed) commands.push(segment(points[points.length - 1], first), "Z");
    return commands.join(" ");
  }

  function clearDraft() {
    if (draft) canvas.remove(draft);
    draft = undefined;
  }

  function renderDraft(pointer?: Point) {
    clearDraft();
    if (!anchors.length) return;
    const points = pointer ? [...anchors, pointer] : anchors;
    draft = new fabric.Path(pathData(points, false), {
      fill: "", stroke: foreground, strokeWidth: options.strokeWidth, opacity: 0.7,
      selectable: false, evented: false, excludeFromExport: true, data: { tempToolObject: true },
    });
    canvas.add(draft);
    canvas.requestRenderAll();
  }

  function finish(closed: boolean) {
    clearDraft();
    if (anchors.length > 1) {
      const path = new fabric.Path(pathData(anchors, closed), {
        fill: closed ? foreground : "", stroke: foreground, strokeWidth: options.strokeWidth,
        data: { name: "Pen path" },
      });
      canvas.add(path);
      onLayerSync();
    }
    anchors.length = 0;
    canvas.requestRenderAll();
  }

  const down = ({ e }: fabric.IEvent<MouseEvent>) => {
    if (e.button !== 0) return;
    const point = canvas.getPointer(e);
    const first = anchors[0];
    if (anchors.length >= 3 && Math.hypot(point.x - first.x, point.y - first.y) * canvas.getZoom() < 9) {
      finish(true);
      return;
    }
    if (e.detail >= 2 && anchors.length > 1) {
      finish(false);
      return;
    }
    anchors.push({ x: point.x, y: point.y });
    drawing = true;
    renderDraft();
  };

  const move = ({ e }: fabric.IEvent<MouseEvent>) => {
    if (!anchors.length) return;
    const point = canvas.getPointer(e);
    if (drawing) {
      const anchor = anchors[anchors.length - 1];
      const tangent = { x: point.x - anchor.x, y: point.y - anchor.y };
      anchor.tangent = Math.hypot(tangent.x, tangent.y) * canvas.getZoom() > 3 ? tangent : undefined;
      renderDraft();
    } else {
      renderDraft(point);
    }
  };

  const up = () => { drawing = false; };
  const key = (event: KeyboardEvent) => {
    if (!anchors.length || (event.target instanceof HTMLElement &&
      event.target.closest("input, textarea, select, [contenteditable='true']"))) return;
    if (event.key === "Enter") {
      event.preventDefault();
      finish(false);
    } else if (event.key === "Escape") {
      anchors.length = 0;
      clearDraft();
      canvas.requestRenderAll();
    }
  };

  canvas.on("mouse:down", down);
  canvas.on("mouse:move", move);
  canvas.on("mouse:up", up);
  window.addEventListener("keydown", key);
  return () => {
    window.removeEventListener("keydown", key);
    clearDraft();
    canvas.skipTargetFind = false;
  };
};

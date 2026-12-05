import { fabric } from "fabric";
import { useEffect, useRef } from "react";
import { useCanvasStore } from "@/store/canvasStore";
import { useToolStore } from "@/store/toolStore";
import { useColorStore } from "@/store/colorStore";
import { useLayersStore } from "@/store/layersStore";
import { useHistoryStore, type HistoryEntry } from "@/store/historyStore";
import { useArtboardsStore } from "@/store/artboardsStore";
import { useAnimationStore } from "@/store/animationStore";
import { useNotesStore } from "@/store/notesStore";
import { useProjectStore } from "@/store/projectStore";
import { useNotificationStore } from "@/store/notificationStore";
import { canvasProperties, serializeProject, type SavedProject } from "@/utils/fileUtils";
import type { ProjectTab } from "@/types";
import GridOverlay from "@/canvas/GridOverlay";
import { wireCanvasEvents } from "@/canvas/CanvasEvents";
import { activateMoveTool } from "@/tools/MoveTool";
import { activateSelectTool, activateEllipseSelectTool } from "@/tools/SelectTool";
import { activateLassoTool } from "@/tools/LassoTool";
import { activateMagicWandTool } from "@/tools/MagicWandTool";
import { activateCropTool } from "@/tools/CropTool";
import { activateBrushTool } from "@/tools/BrushTool";
import { activateEraserTool } from "@/tools/EraserTool";
import { activateFillTool } from "@/tools/FillTool";
import { activateGradientFillTool } from "@/tools/GradientFillTool";
import { activateEyedropperTool } from "@/tools/EyedropperTool";
import { activateTextTool } from "@/tools/TextTool";
import { activateShapeTool } from "@/tools/ShapeTool";
import { activateCloneTool } from "@/tools/CloneTool";
import { activatePenTool } from "@/tools/PenTool";
import { activateHandTool } from "@/tools/HandTool";
import { activateZoomTool } from "@/tools/ZoomTool";
import { activateBlurSharpenSmudgeTool } from "@/tools/BlurSharpenSmudgeTool";
import { activateHealingBrushTool } from "@/tools/HealingBrushTool";
import { activateMeasureTool } from "@/tools/MeasureTool";
import { activateNotesTool } from "@/tools/NotesTool";
import RulerHorizontal from "@/canvas/RulerHorizontal";
import RulerVertical from "@/canvas/RulerVertical";
import GuideOverlay from "@/components/overlays/GuideOverlay";

interface CanvasEngineProps {
  tab: ProjectTab;
  documents: Map<string, SavedProject>;
  histories: Map<string, { past: HistoryEntry[]; future: HistoryEntry[] }>;
}

export default function CanvasEngine({ tab, documents, histories }: CanvasEngineProps) {
  const { width, height } = tab;
  const initialTab = useRef(tab);
  const toolCleanup = useRef<(() => void) | undefined>();
  const hostRef = useRef<HTMLCanvasElement | null>(null);
  const wrapperRef = useRef<HTMLDivElement | null>(null);

  const zoom = useCanvasStore((state) => state.zoom);
  const gridVisible = useCanvasStore((state) => state.gridVisible);
  const gridSize = useCanvasStore((state) => state.gridSize);
  const addGuide = useCanvasStore((state) => state.addGuide);
  const activeTool = useToolStore((state) => state.activeTool);
  const options = useToolStore((state) => state.options);
  const foreground = useColorStore((state) => state.foreground);
  const background = useColorStore((state) => state.background);
  const setForeground = useColorStore((state) => state.setForeground);
  const setBackground = useColorStore((state) => state.setBackground);
  const syncFromCanvas = useLayersStore((state) => state.syncFromCanvas);
  useEffect(() => {
    if (!hostRef.current) return;
    const tab = initialTab.current;
    const saved = documents.get(tab.id);
    let isDisposed = false;
    let ready = false;

    const canvas = new fabric.Canvas(hostRef.current, {
      width: saved?.width ?? tab.width,
      height: saved?.height ?? tab.height,
      backgroundColor: saved?.background ?? tab.background,
      preserveObjectStacking: true,
      stopContextMenu: true,
      selection: true,
    });

    const cleanupEvents = wireCanvasEvents(canvas, () => {
      if (isDisposed || !ready || useHistoryStore.getState().restoring) return;
      useLayersStore.getState().syncFromCanvas(canvas);
      useHistoryStore.getState().push(JSON.stringify(canvas.toJSON(canvasProperties)), "Canvas Change");
      useProjectStore.getState().markModified(tab.id, true);
    });

    const wheel = (event: WheelEvent) => {
      event.preventDefault();
      if (isDisposed || (canvas as any).isDisposed) return;
      const factor = event.deltaY > 0 ? 0.95 : 1.05;
      const point = new fabric.Point(event.offsetX, event.offsetY);
      const next = Math.max(0.1, Math.min(32, canvas.getZoom() * factor));
      canvas.zoomToPoint(point, next);
      useCanvasStore.getState().setZoom(Math.round(next * 100));
    };

    const el = canvas.getSelectionElement?.() || (canvas as any).upperCanvasEl;
    if (el) {
      el.addEventListener("wheel", wheel, { passive: false });
    }

    const initialize = () => {
      if (isDisposed) {
        canvas.dispose();
        return;
      }
      ready = true;
      const artboards = saved?.artboards ?? [{
        id: "artboard-1", name: tab.name, width: canvas.getWidth(), height: canvas.getHeight(),
        left: 0, top: 0, backgroundColor: tab.background, visible: true, locked: false,
      }];
      useCanvasStore.setState({ guides: saved?.guides ?? [] });
      useLayersStore.setState({ layers: [], selectedId: null });
      useArtboardsStore.setState({ artboards, selectedArtboardId: artboards[0]?.id ?? null });
      useNotesStore.setState({ notes: saved?.notes ?? [] });
      useAnimationStore.setState({
        tracks: saved?.animation?.tracks ?? [], duration: saved?.animation?.duration ?? 5000,
        currentTime: 0, isPlaying: false, selectedKeyframeId: null,
      });
      useLayersStore.getState().syncFromCanvas(canvas);
      const history = histories.get(tab.id);
      useHistoryStore.setState({ past: history?.past ?? [], future: history?.future ?? [], restoring: false });
      if (!history) useHistoryStore.getState().push(JSON.stringify(canvas.toJSON(canvasProperties)), "Initial");
      useCanvasStore.getState().setCanvas(canvas, tab.id);
      canvas.requestRenderAll();
    };
    let loading = false;
    queueMicrotask(() => {
      if (isDisposed) return;
      if (!saved) {
        initialize();
        return;
      }
      try {
        loading = true;
        canvas.loadFromJSON(saved.fabricJSON, () => {
          loading = false;
          initialize();
        });
      } catch {
        loading = false;
        useNotificationStore.getState().addToast("Could not restore this canvas.", "error");
      }
    });

    return () => {
      isDisposed = true;
      (canvas as any).isDisposed = true;
      toolCleanup.current?.();
      toolCleanup.current = undefined;
      if (ready && useProjectStore.getState().tabs.some((item) => item.id === tab.id)) {
        documents.set(tab.id, serializeProject(canvas, tab));
        const { past, future } = useHistoryStore.getState();
        histories.set(tab.id, { past, future });
      }
      if (el) {
        el.removeEventListener("wheel", wheel);
      }
      cleanupEvents();
      useCanvasStore.getState().setCanvas(null);
      try {
        if (!loading) canvas.dispose();
      } catch (e) {
        console.warn("Canvas dispose:", e);
      }
    };
  }, [documents, histories]);

  const canvas = useCanvasStore((state) => state.canvas);

  useEffect(() => {
    if (!canvas || (canvas as any).isDisposed || !(canvas as any).contextContainer) return;
    const context = { canvas, options, foreground, background, onLayerSync: () => syncFromCanvas(canvas) };

    try {
      canvas.off("mouse:down");
      canvas.off("mouse:move");
      canvas.off("mouse:up");
      canvas.off("path:created");

      switch (activeTool) {
        case "move":
          activateMoveTool(context);
          break;
        case "select-rect":
          activateSelectTool(context);
          break;
        case "select-ellipse":
          activateEllipseSelectTool(context);
          break;
        case "lasso":
          activateLassoTool(context);
          break;
        case "magic-wand":
          activateMagicWandTool(context);
          break;
        case "crop":
          activateCropTool(context);
          break;
        case "brush":
          activateBrushTool(context);
          break;
        case "eraser":
          activateEraserTool(context);
          break;
        case "fill":
          activateFillTool(context);
          break;
        case "gradient-fill":
          activateGradientFillTool(context);
          break;
        case "eyedropper":
          activateEyedropperTool(context, (hex, useBg) => {
            if (useBg) setBackground(hex);
            else setForeground(hex);
          });
          break;
        case "text":
          activateTextTool(context);
          break;
        case "shape":
          activateShapeTool(context);
          break;
        case "clone":
          activateCloneTool(context);
          break;
        case "pen":
          toolCleanup.current = activatePenTool(context);
          break;
        case "hand":
          activateHandTool(context);
          break;
        case "zoom":
          activateZoomTool(context);
          break;
        case "blur-sharpen-smudge":
          activateBlurSharpenSmudgeTool(context);
          break;
        case "healing-brush":
          activateHealingBrushTool(context);
          break;
        case "measure":
          activateMeasureTool(context);
          break;
        case "notes":
          activateNotesTool(context);
          break;
        default:
          activateMoveTool(context);
      }

      canvas.on("mouse:move", ({ e }) => {
        if (!e) return;
        const pointer = canvas.getPointer(e);
        useCanvasStore.getState().setCursor(Math.round(pointer.x), Math.round(pointer.y));
      });
      canvas.renderAll();
    } catch (err) {
      console.warn("Tool activation:", err);
    }
    return () => {
      toolCleanup.current?.();
      toolCleanup.current = undefined;
    };
  }, [activeTool, background, canvas, foreground, options, setBackground, setForeground, syncFromCanvas]);

  useEffect(() => {
    if (!canvas || (canvas as any).isDisposed || !(canvas as any).contextContainer) return;
    try {
      canvas.setZoom(zoom / 100);
      canvas.renderAll();
    } catch (err) {
      console.warn("Zoom update:", err);
    }
  }, [canvas, zoom]);

  return (
    <div ref={wrapperRef} className="absolute inset-0 overflow-hidden bg-[var(--canvas-bg)]">
      <div className="absolute inset-0 overflow-auto" data-designbox-workspace>
        <div className="relative mx-auto w-fit pl-6 pt-6">
          <button
            className="absolute left-0 top-0 h-6 w-6 bg-slate-800 text-[10px] text-slate-400 z-10"
            onClick={() => useCanvasStore.getState().clearGuides()}
            title="Clear Guides"
          >
            +
          </button>
          <RulerHorizontal width={width} zoom={zoom} onCreateGuide={(position) => addGuide("v", position)} />
          <RulerVertical height={height} zoom={zoom} onCreateGuide={(position) => addGuide("h", position)} />
          <div className="canvas-paper relative w-fit rounded-md border border-slate-700 shadow-[0_16px_40px_rgba(0,0,0,0.45)]">
            <canvas ref={hostRef} width={width} height={height} style={{ display: 'block' }} />
            <GridOverlay visible={gridVisible} gridSize={gridSize} zoom={zoom} />
            <GuideOverlay width={width} height={height} zoom={zoom} />
          </div>
        </div>
      </div>
    </div>
  );
}

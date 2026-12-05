import { useEffect, useRef, useState, type DragEvent } from "react";
import localforage from "localforage";
import CanvasEngine from "@/canvas/CanvasEngine";
import SelectionManager from "@/canvas/SelectionManager";
import TopMenuBar from "@/components/layout/TopMenuBar";
import LeftToolbar from "@/components/layout/LeftToolbar";
import RightPanel from "@/components/layout/RightPanel";
import BottomStatusBar from "@/components/layout/BottomStatusBar";
import OptionsBar from "@/components/layout/OptionsBar";
import SplashScreen from "@/components/layout/SplashScreen";
import NewProjectModal from "@/components/modals/NewProjectModal";
import ExportModal from "@/components/modals/ExportModal";
import FontPickerModal from "@/components/modals/FontPickerModal";
import KeyboardShortcutsModal from "@/components/modals/KeyboardShortcutsModal";
import PreferencesModal from "@/components/modals/PreferencesModal";
import FindReplaceModal from "@/components/modals/FindReplaceModalNew";
import PrintModal from "@/components/modals/PrintModal";
import BreakpointsModal from "@/components/modals/BreakpointsModal";
import DistortRenderModal from "@/components/modals/DistortRenderModal";
import RefineEdgeModal from "@/components/modals/RefineEdgeModal";
import AboutModal from "@/components/modals/AboutModal";
import CanvasSizeModal from "@/components/modals/CanvasSizeModal";
import LayerStylesModal from "@/components/modals/LayerStylesModal";
import { AnimationTimelinePanel } from "@/components/panels/AnimationTimelinePanel";
import { useUiStore } from "@/store/uiStore";
import { useProjectStore } from "@/store/projectStore";
import { useCanvasStore } from "@/store/canvasStore";
import { useFileHandler } from "@/hooks/useFileHandler";
import { useAutoSave } from "@/hooks/useAutoSave";
import { useKeyboardShortcuts } from "@/hooks/useKeyboardShortcuts";
import { useCanvasClipboard } from "@/hooks/useCanvasClipboard";
import { useHistory } from "@/hooks/useHistory";
import { useLayersStore } from "@/store/layersStore";
import type { fabric } from "fabric";
import type { ProjectTab } from "@/types";
import { useHistoryStore, type HistoryEntry } from "@/store/historyStore";
import { useNotificationStore } from "@/store/notificationStore";
import { addSvgLayer, canvasProperties, readImage, readProject, shapeDragType, type SavedProject } from "@/utils/fileUtils";
import ContextMenu from "@/components/overlays/ContextMenu";
import ToastContainer from "@/components/overlays/ToastContainer";
import HomePage from "@/pages/HomePage";

export default function App() {
  const [showSplash, setShowSplash] = useState(true);
  const [isOnHomePage, setIsOnHomePage] = useState(true);
  const documents = useRef(new Map<string, SavedProject>()).current;
  const histories = useRef(new Map<string, { past: HistoryEntry[]; future: HistoryEntry[] }>()).current;

  const theme = useUiStore((state) => state.theme);
  const setTheme = useUiStore((state) => state.setTheme);
  const openExportModal = useUiStore((state) => state.openExportModal);
  const openFontModal = useUiStore((state) => state.openFontModal);
  const openNewProjectModal = useUiStore((state) => state.openNewProjectModal);
  const openShortcutsModal = useUiStore((state) => state.openShortcutsModal);
  const openPreferencesModal = useUiStore((state) => state.openPreferencesModal);
  const openFindReplaceModal = useUiStore((state) => state.openFindReplaceModal);
  const openPrintModal = useUiStore((state) => state.openPrintModal);
  const openBreakpointsModal = useUiStore((state) => state.openBreakpointsModal);
  const openDistortModal = useUiStore((state) => state.openDistortModal);
  const openRefineEdgeModal = useUiStore((state) => state.openRefineEdgeModal);
  const openAboutModal = useUiStore((state) => state.openAboutModal);
  const openCanvasSizeModal = useUiStore((state) => state.openCanvasSizeModal);
  const openLayerStylesModal = useUiStore((state) => state.openLayerStylesModal);
  const showAnimationTimeline = useUiStore((state) => state.showAnimationTimeline);
  const setModal = useUiStore((state) => state.setModal);
  const togglePanel = useUiStore((state) => state.togglePanel);

  const tabs = useProjectStore((state) => state.tabs);
  const activeTabId = useProjectStore((state) => state.activeTabId);
  const openTab = useProjectStore((state) => state.openTab);
  const closeTab = useProjectStore((state) => state.closeTab);
  const setActiveTab = useProjectStore((state) => state.setActiveTab);

  const canvas = useCanvasStore((state) => state.canvas);
  const setZoom = useCanvasStore((state) => state.setZoom);
  const toggleGrid = useCanvasStore((state) => state.toggleGrid);
  const toggleGuidesVisible = useCanvasStore((state) => state.toggleGuidesVisible);
  const clearGuides = useCanvasStore((state) => state.clearGuides);
  const syncFromCanvas = useLayersStore((state) => state.syncFromCanvas);

  const { saveProject, saveAsProject } = useFileHandler();
  const { undo, redo } = useHistory();
  useAutoSave();
  useCanvasClipboard();

  useEffect(() => {
    const timeout = window.setTimeout(() => setShowSplash(false), 850);
    return () => window.clearTimeout(timeout);
  }, []);

  useEffect(() => {
    document.documentElement.classList.remove("dark", "light");
    document.documentElement.classList.add(theme);
  }, [theme]);

  const handleNewProject = (tab: ProjectTab, project?: SavedProject) => {
    if (useHistoryStore.getState().restoring) return;
    if (useProjectStore.getState().tabs.length >= 10) {
      useNotificationStore.getState().addToast("Close a project tab before opening another.", "warning");
      return;
    }
    if (project) documents.set(tab.id, project);
    openTab(tab);
    setIsOnHomePage(false);
  };

  const openDocument = (project: SavedProject, id: string = crypto.randomUUID()) => {
    if (useProjectStore.getState().tabs.some((tab) => tab.id === id)) {
      setActiveTab(id);
      setIsOnHomePage(false);
      return;
    }
    handleNewProject({
      id, name: project.name, width: project.width, height: project.height,
      dpi: project.dpi, background: project.background, modified: false,
    }, project);
  };

  const handleOpenProject = async (key: string) => {
    if (useProjectStore.getState().tabs.some((tab) => tab.id === key)) {
      setActiveTab(key);
      setIsOnHomePage(false);
      return;
    }
    try {
      const project = readProject(await localforage.getItem(key));
      openDocument(project, key.startsWith("project_") ? key.slice(8) : undefined);
    } catch {
      useNotificationStore.getState().addToast("This local project could not be opened.", "error");
    }
  };

  const handleBackToHome = () => {
    if (!useHistoryStore.getState().restoring) setIsOnHomePage(true);
  };

  const activeTab = tabs.find((tab) => tab.id === activeTabId) || tabs[0];
  const handleCloseTab = (id: string) => {
    if (useHistoryStore.getState().restoring) return;
    closeTab(id);
    documents.delete(id);
    histories.delete(id);
    if (!useProjectStore.getState().tabs.length) setIsOnHomePage(true);
  };

  useKeyboardShortcuts({
    undo,
    redo,
    save: saveProject,
    exportOpen: () => setModal("export", true),
    deleteSelected: () => {
      if (!canvas) return;
      const active = canvas.getActiveObject();
      if (!active) return;
      canvas.remove(active);
      canvas.discardActiveObject();
      canvas.renderAll();
      syncFromCanvas(canvas);
    },
    fit: () => setZoom(100),
    zoomIn: () => setZoom(useCanvasStore.getState().zoom + 10),
    zoomOut: () => setZoom(useCanvasStore.getState().zoom - 10),
    actual: () => setZoom(100),
    toggleGrid,
    toggleGuides: toggleGuidesVisible,
    togglePanels: () => {
      togglePanel("layers");
      togglePanel("properties");
      togglePanel("adjustments");
    },
    newProject: () => setModal("newProject", true),
    openPreferences: () => setModal("preferences", true),
    openShortcutEditor: () => setModal("shortcuts", true),
  });

  const openAny = async (file: File) => {
    const name = file.name.replace(/\.[^.]+$/, "");
    try {
      if (/\.psd$/i.test(file.name)) {
        const { openPsd } = await import("@/utils/psdFiles");
        const { project, compositeOnly } = await openPsd(file);
        openDocument(project);
        if (compositeOnly) {
          useNotificationStore.getState().addToast("Opened the PSD composite as a single image.", "info");
        }
        return;
      }
      if (/\.(designbox|json)$/i.test(file.name)) {
        openDocument(readProject(JSON.parse(await file.text()), name));
        return;
      }
      const image = await readImage(file);
      openDocument(readProject({
        name, width: image.width, height: image.height, background: "",
        fabricJSON: { objects: [image.toObject(canvasProperties)] },
      }));
    } catch (error) {
      useNotificationStore.getState().addToast(error instanceof SyntaxError ? "This project contains invalid JSON." :
        error instanceof Error ? error.message : "Could not open this file.", "error");
    }
  };

  const handleDrop = async (event: DragEvent<HTMLDivElement>) => {
    const shape = event.dataTransfer.getData(shapeDragType);
    if (shape && canvas) {
      event.preventDefault();
      try {
        const { name, svg } = JSON.parse(shape);
        await addSvgLayer(canvas, svg, name, canvas.getPointer(event.nativeEvent));
      } catch {
        useNotificationStore.getState().addToast("Could not add this SVG to the canvas.", "error");
      }
      return;
    }
    const file = event.dataTransfer.files[0];
    if (!file) return;
    event.preventDefault();
    if (!canvas || /\.(designbox|json|psd)$/i.test(file.name)) {
      await openAny(file);
      return;
    }
    const { x, y } = canvas.getPointer(event.nativeEvent);
    try {
      const image = await readImage(file);
      if (useCanvasStore.getState().canvas !== canvas) return;
      image.set({ left: x, top: y });
      canvas.add(image);
      canvas.setActiveObject(image);
      canvas.requestRenderAll();
    } catch {
      useNotificationStore.getState().addToast("Could not add this image to the canvas.", "error");
    }
  };

  if (showSplash) {
    return <SplashScreen visible={true} />;
  }

  if (isOnHomePage) {
    return (
      <div className={`h-screen w-screen ${theme}`}
        onDragOver={(event) => {
          if (event.dataTransfer.types.includes("Files")) event.preventDefault();
        }}
        onDrop={handleDrop}
      >
        <HomePage onNewProject={handleNewProject} onOpenProject={handleOpenProject} onOpenFile={openAny} />
        <ToastContainer />
      </div>
    );
  }

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[var(--bg-primary)] text-[var(--text-primary)]">
      <TopMenuBar
        onNew={() => setModal("newProject", true)}
        onOpen={openAny}
        onClose={() => {
          if (activeTab) handleCloseTab(activeTab.id);
        }}
        onSave={saveProject}
        onSaveAs={saveAsProject}
        onExport={() => setModal("export", true)}
        onToggleTheme={() => setTheme(theme === "dark" ? "light" : "dark")}
        onUndo={undo}
        onRedo={redo}
        onGrid={toggleGrid}
        onGuides={toggleGuidesVisible}
        onClearGuides={clearGuides}
        onOpenShortcuts={() => setModal("shortcuts", true)}
        onOpenPreferences={() => setModal("preferences", true)}
      />

      <div className="panel flex h-9 items-center gap-1 overflow-auto px-2">
        <button
          onClick={handleBackToHome}
          className="rounded bg-slate-700 px-2 py-1 text-xs hover:bg-slate-600 mr-2"
          title="Back to Home"
        >
          ⌂ Home
        </button>
        {tabs.map((tab) => (
          <button
            key={tab.id}
            className={`flex items-center gap-2 rounded px-3 py-1 text-xs ${tab.id === activeTabId ? "bg-indigo-600" : "bg-slate-700"}`}
            onClick={() => {
              if (!useHistoryStore.getState().restoring) setActiveTab(tab.id);
            }}
          >
            <span>{tab.name}{tab.modified ? " *" : ""}</span>
            <span
              onClick={(e) => {
                e.stopPropagation();
                handleCloseTab(tab.id);
              }}
            >
              x
            </span>
          </button>
        ))}
        <button className="rounded bg-slate-700 px-2 py-1 text-xs" onClick={() => setModal("newProject", true)}>
          +
        </button>
      </div>

      <OptionsBar />

      <div className="flex flex-1 min-h-0 overflow-hidden">
        <LeftToolbar />
        <div className="flex-1 relative overflow-hidden"
          onDragOver={(event) => {
            if (event.dataTransfer.types.some((type) => type === "Files" || type === shapeDragType)) event.preventDefault();
          }}
          onDrop={handleDrop}
        >
          {activeTab ? <CanvasEngine key={activeTab.id} tab={activeTab} documents={documents} histories={histories} /> : null}
          <SelectionManager />
          <ContextMenu />
        </div>
        <RightPanel onOpenDocument={openDocument} />
      </div>

      {showAnimationTimeline && (
        <div className="h-52 shrink-0 overflow-hidden">
          <AnimationTimelinePanel />
        </div>
      )}
      <BottomStatusBar />

      <NewProjectModal
        open={openNewProjectModal}
        onClose={() => setModal("newProject", false)}
        onCreate={handleNewProject}
      />

      <ExportModal
        open={openExportModal}
        onClose={() => setModal("export", false)}
      />

      <FontPickerModal
        open={openFontModal}
        onClose={() => setModal("font", false)}
        onSelect={(font) => {
          if (!canvas) return;
          const active = canvas.getActiveObject();
          if (active && (active.type === "textbox" || active.type === "text")) {
            (active as fabric.Textbox).set("fontFamily", font);
            canvas.renderAll();
          }
        }}
      />

      <KeyboardShortcutsModal open={openShortcutsModal} onClose={() => setModal("shortcuts", false)} />
      <PreferencesModal open={openPreferencesModal} onClose={() => setModal("preferences", false)} />
      <FindReplaceModal isOpen={openFindReplaceModal} onClose={() => setModal("findReplace", false)} />
      <PrintModal open={openPrintModal} onClose={() => setModal("print", false)} />
      <BreakpointsModal open={openBreakpointsModal} onClose={() => setModal("breakpoints", false)} />
      <DistortRenderModal open={openDistortModal} onClose={() => setModal("distort", false)} />
      <RefineEdgeModal open={openRefineEdgeModal} onClose={() => setModal("refineEdge", false)} />
      <AboutModal
        open={openAboutModal}
        onClose={() => setModal("about", false)}
        onOpenShortcuts={() => setModal("shortcuts", true)}
      />
      <CanvasSizeModal open={openCanvasSizeModal} onClose={() => setModal("canvasSize", false)} />
      <LayerStylesModal open={openLayerStylesModal} onClose={() => setModal("layerStyle", false)} />

      <ToastContainer />
    </div>
  );
}

import localforage from "localforage";
import { saveAs } from "file-saver";
import { useCanvasStore } from "@/store/canvasStore";
import { useProjectStore } from "@/store/projectStore";
import { useNotificationStore } from "@/store/notificationStore";
import { recoveryKey, serializeProject } from "@/utils/fileUtils";

export function getCurrentProject() {
  const { canvas, documentId } = useCanvasStore.getState();
  const tab = useProjectStore.getState().tabs.find((tab) => tab.id === documentId);
  return canvas && tab ? { tab, project: serializeProject(canvas, tab) } : null;
}

export const useFileHandler = () => {
  const saveProject = async () => {
    const current = getCurrentProject();
    if (!current) return;
    const { tab, project } = current;
    try {
      await localforage.setItem(`project_${tab.id}`, project);
      useProjectStore.getState().markModified(tab.id, false);
      useNotificationStore.getState().addToast("Project saved to this browser.", "success");
    } catch {
      useNotificationStore.getState().addToast("Could not save locally. Use Save As to download the project.", "error");
    }
  };

  const saveAsProject = () => {
    const current = getCurrentProject();
    if (!current) return;
    const { project } = current;
    const filename = project.name.replace(/[<>:"\/\\|?*]/g, "-").trim() || "Untitled";
    saveAs(new Blob([JSON.stringify(project)], { type: "application/json" }), `${filename}.designbox`);
  };

  return { saveProject, saveAsProject };
};

export async function saveRecovery() {
  const current = getCurrentProject();
  if (current) await localforage.setItem(recoveryKey, current.project);
}

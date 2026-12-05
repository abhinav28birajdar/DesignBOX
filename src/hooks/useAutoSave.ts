import { useEffect } from "react";
import { saveRecovery } from "@/hooks/useFileHandler";
import { usePreferenceStore } from "@/store/preferenceStore";

export const useAutoSave = () => {
  const autoRecovery = usePreferenceStore((state) => state.autoRecovery);
  const intervalSeconds = usePreferenceStore((state) => state.autoSaveInterval);

  useEffect(() => {
    if (!autoRecovery) return;
    const save = () => { void saveRecovery().catch(() => undefined); };
    const visibility = () => {
      if (document.visibilityState === "hidden") save();
    };
    const interval = window.setInterval(save, intervalSeconds * 1000);
    window.addEventListener("pagehide", save);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("pagehide", save);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [autoRecovery, intervalSeconds]);
};

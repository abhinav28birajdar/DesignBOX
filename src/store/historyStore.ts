import { create } from "zustand";
import { usePreferenceStore } from "./preferenceStore";

export interface HistoryEntry {
  id: string;
  label: string;
  json: string;
  createdAt: number;
}

interface HistoryState {
  past: HistoryEntry[];
  future: HistoryEntry[];
  restoring: boolean;
  push: (json: string, label: string) => void;
  jumpTo: (id: string) => HistoryEntry | null;
  undo: () => HistoryEntry | null;
  redo: () => HistoryEntry | null;
  clear: () => void;
}

export const useHistoryStore = create<HistoryState>((set, get) => ({
  past: [],
  future: [],
  restoring: false,
  push: (json, label) =>
    set((state) => {
      if (state.restoring || state.past[state.past.length - 1]?.json === json) return state;
      const entry: HistoryEntry = {
        id: crypto.randomUUID(),
        label,
        json,
        createdAt: Date.now(),
      };
      const capped = [...state.past, entry].slice(-usePreferenceStore.getState().historyLimit);
      return { past: capped, future: [] };
    }),
  jumpTo: (id) => {
    const state = get();
    const targetIndex = state.past.findIndex((entry) => entry.id === id);
    if (targetIndex < 0) return null;

    const target = state.past[targetIndex];
    const nextPast = state.past.slice(0, targetIndex + 1);
    const movedToFuture = state.past.slice(targetIndex + 1);

    set({
      past: nextPast,
      future: [...movedToFuture, ...state.future],
    });

    return target;
  },
  undo: () => {
    const state = get();
    if (state.past.length < 2) return null;
    const current = state.past[state.past.length - 1];
    const previous = state.past[state.past.length - 2];
    set({
      past: state.past.slice(0, -1),
      future: [current, ...state.future],
    });
    return previous;
  },
  redo: () => {
    const state = get();
    if (state.future.length === 0) return null;
    const next = state.future[0];
    set({
      past: [...state.past, next].slice(-usePreferenceStore.getState().historyLimit),
      future: state.future.slice(1),
    });
    return next;
  },
  clear: () => set({ past: [], future: [] }),
}));

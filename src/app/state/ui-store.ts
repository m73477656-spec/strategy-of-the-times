import { create } from "zustand";

export type AppView = "overview" | "development";

interface UiState {
  activeView: AppView;
  setActiveView: (view: AppView) => void;
}

export const useUiStore = create<UiState>()((set) => ({
  activeView: "overview",
  setActiveView: (view) => set({ activeView: view })
}));

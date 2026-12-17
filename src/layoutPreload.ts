import { contextBridge, ipcRenderer } from "electron";
import type { LayoutRow, Placement } from "./widgets/savedLayout";

export interface LayoutState {
  columns: number;
  rows: LayoutRow[];
}

/** `error` is "" when it worked. `rows` is what is on the bar now. */
export type LayoutResult = LayoutState & { error: string };

contextBridge.exposeInMainWorld("layout", {
  get: (): Promise<LayoutState | null> => ipcRenderer.invoke("layout:get"),
  apply: (placements: Placement[]): Promise<LayoutResult | null> => ipcRenderer.invoke("layout:apply", placements),
  reset: (): Promise<LayoutResult | null> => ipcRenderer.invoke("layout:reset"),
});

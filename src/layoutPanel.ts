import { ipcMain, type BrowserWindow } from "electron";
import { openPanel } from "./panelWindow";
import { COLUMNS, type LayoutRow } from "./widgets/savedLayout";

export interface LayoutPanelHandlers {
  rows: () => LayoutRow[];
  /** Apply a layout from the panel (unchecked), or `undefined` for the defaults. Throws to refuse it. */
  apply: (placements: unknown) => void;
}

let panel: BrowserWindow | null = null;

export function registerLayoutPanel(h: LayoutPanelHandlers): void {
  const fromPanel = (e: Electron.IpcMainInvokeEvent) => panel?.webContents === e.sender;
  const state = () => ({ columns: COLUMNS, rows: h.rows() });
  const attempt = (change: () => void) => {
    try {
      change();
      return { error: "", ...state() };
    } catch (err) {
      return { error: (err as Error).message, ...state() };
    }
  };
  ipcMain.handle("layout:get", (e) => (fromPanel(e) ? state() : null));
  ipcMain.handle("layout:apply", (e, placements: unknown) => (fromPanel(e) ? attempt(() => h.apply(placements ?? [])) : null));
  ipcMain.handle("layout:reset", (e) => (fromPanel(e) ? attempt(() => h.apply(undefined)) : null));
}

export function openLayoutPanel(): void {
  if (panel) {
    panel.focus();
    return;
  }
  const window = openPanel({
    title: "Arrange widgets", width: 640, height: 470, resizable: true, page: "layout.html", preload: "layoutPreload.js",
  });
  panel = window;
  window.on("closed", () => { panel = null; });
}

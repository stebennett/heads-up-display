import { app, BrowserWindow, screen } from "electron";
import { join } from "node:path";

export interface PanelOptions {
  title: string;
  width: number;
  height: number;
  /** File names in dist/. */
  page: string;
  preload: string;
  resizable?: boolean;
}

/** Open a small sandboxed window, opened from the menu, on the screen the pointer is on. */
export function openPanel(o: PanelOptions): BrowserWindow {
  const { workArea } = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
  const window = new BrowserWindow({
    width: o.width,
    height: o.height,
    x: Math.round(workArea.x + (workArea.width - o.width) / 2),
    y: Math.round(workArea.y + (workArea.height - o.height) / 3),
    useContentSize: true,
    title: o.title,
    resizable: o.resizable ?? false,
    minimizable: false,
    fullscreenable: false,
    show: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      preload: join(__dirname, o.preload),
    },
  });
  window.setAlwaysOnTop(true, "screen-saver"); // or the display window would cover it on the same screen
  window.once("ready-to-show", () => {
    window.show();
    app.focus({ steal: true }); // the app has no Dock icon, so it isn't brought forward by itself
  });
  void window.loadFile(join(__dirname, o.page));
  return window;
}

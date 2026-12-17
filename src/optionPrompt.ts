import { app, BrowserWindow, ipcMain, screen } from "electron";
import { join } from "node:path";

export interface PromptRequest {
  widgetName: string;
  label: string;
  help?: string;
  secret: boolean;
  /** Current text to edit. Never given for a secret. */
  value: string;
  /** Rejects to keep the window open and show the message. */
  onSave: (value: string) => Promise<void>;
}

const SIZE = { width: 440, height: 210 };
let open: { window: BrowserWindow; request: PromptRequest } | null = null;

/** The open prompt, if this message came from its own window. */
function promptFor(sender: Electron.WebContents) {
  return open?.window.webContents === sender ? open : null;
}

export function registerOptionPrompt(): void {
  ipcMain.handle("option:describe", (e) => {
    const prompt = promptFor(e.sender);
    if (!prompt) return null;
    const { widgetName, label, help, secret, value } = prompt.request;
    return { widgetName, label, help, secret, value };
  });
  ipcMain.handle("option:save", async (e, value: unknown) => {
    const prompt = promptFor(e.sender);
    if (!prompt || typeof value !== "string") return "Cannot save";
    try {
      await prompt.request.onSave(value.trim());
    } catch (err) {
      return (err as Error).message;
    }
    if (!prompt.window.isDestroyed()) prompt.window.close();
    return "";
  });
  ipcMain.on("option:cancel", (e) => promptFor(e.sender)?.window.close());
}

/** Ask for a value in a small window on the screen the pointer is on. Replaces any open prompt. */
export function promptForOption(request: PromptRequest): void {
  open?.window.close();
  const { workArea } = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
  const window = new BrowserWindow({
    ...SIZE,
    x: Math.round(workArea.x + (workArea.width - SIZE.width) / 2),
    y: Math.round(workArea.y + (workArea.height - SIZE.height) / 3),
    useContentSize: true,
    title: request.widgetName,
    resizable: false,
    minimizable: false,
    fullscreenable: false,
    show: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      preload: join(__dirname, "optionPreload.js"),
    },
  });
  open = { window, request };
  window.setAlwaysOnTop(true, "screen-saver"); // or the display window would cover it on the same screen
  window.once("ready-to-show", () => {
    window.show();
    app.focus({ steal: true }); // the app has no Dock icon, so it isn't brought forward by itself
  });
  window.on("closed", () => {
    if (open?.window === window) open = null;
  });
  void window.loadFile(join(__dirname, "option.html"));
}

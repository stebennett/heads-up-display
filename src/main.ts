import { app, BrowserWindow, screen } from "electron";
import { join } from "node:path";
import { loadConfig } from "./config";
import { pickDisplay } from "./display";
const config = loadConfig(join(__dirname, ".."));
let win: BrowserWindow | null = null;
function listDisplays(): void {
  for (const d of screen.getAllDisplays()) {
    const { x, y, width, height } = d.bounds;
    console.log(
      `id=${d.id} label="${d.label}" bounds=${width}x${height}@(${x},${y}) ` +
        `scale=${d.scaleFactor} rotation=${d.rotation}`,
    );
  }
}
function createWindow(bounds: Electron.Rectangle): BrowserWindow {
  const w = new BrowserWindow({
    ...bounds,
    frame: false,
    resizable: false,
    movable: false,
    minimizable: false,
    enableLargerThanScreen: true, // stops macOS nudging the window below the menu bar
    fullscreenable: false, // avoid macOS Spaces; we fill the display ourselves
    hasShadow: false,
    show: false,
    backgroundColor: "#000000",
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  w.setAlwaysOnTop(true, "screen-saver"); // above the macOS menu bar, which sits over "floating" windows
  w.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  w.once("ready-to-show", () => {
    w.setBounds(bounds); // re-apply: macOS may have constrained the initial frame
    w.show();
  });
  w.loadFile(join(__dirname, "index.html"));
  w.on("closed", () => { win = null; });
  w.once("ready-to-show", () => {
    const b = w.getBounds();
    const on = screen.getDisplayMatching(b);
    console.log(`Window ${b.width}x${b.height}@(${b.x},${b.y}) on display "${on.label}" (id=${on.id})`);
  });
  return w;
}
/** Make the window match the bar: create, move or close as the display set changes. */
function syncToDisplay(): void {
  const target = pickDisplay(screen.getAllDisplays(), config.display);
  if (!target) {
    if (win) { win.close(); win = null; }
    console.warn("Heads-up display not connected; waiting for it to appear.");
    return;
  }
  if (!win) win = createWindow(target.bounds);
  else win.setBounds(target.bounds);
}
app.whenReady().then(() => {
  if (process.argv.includes("--list-displays")) {
    listDisplays();
    app.quit();
    return;
  }
  app.dock?.hide();
  syncToDisplay();
  screen.on("display-added", syncToDisplay);
  screen.on("display-removed", syncToDisplay);
  screen.on("display-metrics-changed", syncToDisplay);
});
app.on("window-all-closed", () => {
  // Stay alive: the bar may be unplugged and replugged.
});

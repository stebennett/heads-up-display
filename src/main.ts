import { app, BrowserWindow, Menu, Tray, nativeImage, screen } from "electron";
import { join } from "node:path";
import { loadConfig } from "./config";
import { resolveTarget, type Selection } from "./display";
import { buildMenu } from "./menu";
import { loadSelection, saveSelection } from "./settings";
const config = loadConfig(join(__dirname, ".."));
let win: BrowserWindow | null = null;
let tray: Tray | null = null;
let selection: Selection = { mode: "auto" };
let settingsFile = "";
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
function setSelection(next: Selection): void {
  selection = next;
  saveSelection(settingsFile, selection);
  syncToDisplay();
}
function refreshMenu(current: Electron.Display | undefined): void {
  if (!tray) return;
  const template = buildMenu(screen.getAllDisplays(), selection, current, {
    onAuto: () => setSelection({ mode: "auto" }),
    onSelect: (d) => setSelection({ mode: "display", id: d.id, label: d.label ?? "" }),
    onQuit: () => app.quit(),
  });
  tray.setContextMenu(Menu.buildFromTemplate(template));
}
function createTray(): void {
  const icon = nativeImage.createFromPath(join(__dirname, "iconTemplate.png"));
  icon.setTemplateImage(true);
  tray = new Tray(icon);
  tray.setToolTip("Heads-up display");
}
/** Make the window match the chosen display: create, move or close as things change. */
function syncToDisplay(): void {
  const target = resolveTarget(screen.getAllDisplays(), selection, config.display);
  refreshMenu(target);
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
  settingsFile = join(app.getPath("userData"), "settings.json");
  selection = loadSelection(settingsFile);
  createTray();
  syncToDisplay();
  if (process.argv.includes("--selftest")) {
    settingsFile = join(app.getPath("temp"), "hud-selftest-settings.json"); // don't touch real settings
    void selfTest();
  }
  screen.on("display-added", syncToDisplay);
  screen.on("display-removed", syncToDisplay);
  screen.on("display-metrics-changed", syncToDisplay);
});
/** `--selftest`: exercise the tray + screen switching for real, print results, quit. */
async function selfTest(): Promise<void> {
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  const where = () => {
    if (!win) return "no window";
    const b = win.getBounds();
    return `${b.width}x${b.height}@(${b.x},${b.y}) on "${screen.getDisplayMatching(b).label}"`;
  };
  await wait(1500);
  const tb = tray?.getBounds();
  console.log(`SELFTEST tray icon bounds: ${tb ? `${tb.width}x${tb.height}@(${tb.x},${tb.y})` : "none"}`);
  console.log(`SELFTEST auto -> ${where()}`);
  const first = screen.getAllDisplays().find((d) => d.id !== screen.getPrimaryDisplay().id) ?? screen.getPrimaryDisplay();
  setSelection({ mode: "display", id: first.id, label: first.label });
  await wait(800);
  console.log(`SELFTEST chose "${first.label}" -> ${where()}`);
  setSelection({ mode: "auto" });
  await wait(800);
  console.log(`SELFTEST back to auto -> ${where()}`);
  app.quit();
}
app.on("window-all-closed", () => {
  // Stay alive: the bar may be unplugged and replugged.
});

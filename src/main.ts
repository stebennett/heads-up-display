import { app, BrowserWindow, Menu, Tray, nativeImage, safeStorage, screen } from "electron";
import { join } from "node:path";
import { loadConfig } from "./config";
import { resolveTarget, type Selection } from "./display";
import { openLayoutPanel, registerLayoutPanel } from "./layoutPanel";
import { opensAtLogin, setOpensAtLogin } from "./loginItem";
import { buildMenu, buildWidgetMenus } from "./menu";
import { promptForOption, registerOptionPrompt } from "./optionPrompt";
import { loadSelection, saveSelection } from "./settings";
import {
  currentLayout, currentWidgets, initWidgets, latestFor, openUserWidgetsFolder, registerWidgetScheme, reloadWidgets, setLayout,
  setWidgetOption,  userWidgetsDir, widgetOptions,
} from "./widgetHost";
import type { OptionValue, WidgetOption } from "./widgets/options";
import { createOptionStore, noCipher } from "./widgets/optionStore";
import { fileStorage, memoryStorage } from "./widgets/storage";
const root = join(__dirname, "..");
const config = loadConfig(root);
registerWidgetScheme();
let win: BrowserWindow | null = null;
let tray: Tray | null = null;
let selection: Selection = { mode: "auto" };
let settingsFile = "";
/** `--windowed`: for development, show the bar in an ordinary window and leave the screens alone. */
const windowed = process.argv.includes("--windowed");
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
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      preload: join(__dirname, "preload.js"),
    },
  });
  w.setAlwaysOnTop(true, "screen-saver"); // above the macOS menu bar, which sits over "floating" windows
  w.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  w.once("ready-to-show", () => {
    w.setBounds(bounds); // re-apply: macOS may have constrained the initial frame
    w.show();
  });
  w.loadFile(join(__dirname, "index.html"));
  if (process.env.HUD_DEVTOOLS) w.webContents.openDevTools({ mode: "detach" }); // for widget debugging
  w.on("closed", () => { win = null; });
  w.once("ready-to-show", () => {
    const b = w.getBounds();
    const on = screen.getDisplayMatching(b);
    console.log(`Window ${b.width}x${b.height}@(${b.x},${b.y}) on display "${on.label}" (id=${on.id})`);
  });
  return w;
}
/** A movable window the size of the bar, in the middle of the main screen. */
function createFloatingWindow(): BrowserWindow {
  const { width, height } = config.display;
  const w = new BrowserWindow({
    width,
    height,
    useContentSize: true,
    resizable: false,
    fullscreenable: false,
    backgroundColor: "#000000",
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      preload: join(__dirname, "preload.js"),
    },
  });
  w.loadFile(join(__dirname, "index.html"));
  if (process.env.HUD_DEVTOOLS) w.webContents.openDevTools({ mode: "detach" });
  w.on("closed", () => app.quit());
  return w;
}
function setSelection(next: Selection): void {
  selection = next;
  saveSelection(settingsFile, selection);
  syncToDisplay();
}
async function setOption(widgetId: string, option: WidgetOption, value: OptionValue | undefined): Promise<void> {
  await setWidgetOption(widgetId, option, value);
  syncToDisplay(); // rebuilds the menu, which shows what is set
}

function editOption(widgetId: string, option: WidgetOption): void {
  const widget = widgetOptions().find((w) => w.id === widgetId);
  if (!widget) return;
  const secret = option.type === "secret";
  promptForOption({
    widgetName: widget.name,
    label: option.label,
    help: option.help,
    secret,
    value: secret ? "" : String(widget.values[option.key] ?? ""),
    onSave: (value) => setOption(widgetId, option, value || undefined),
  });
}

function refreshMenu(current: Electron.Display | undefined): void {
  if (!tray) return;
  const template = buildMenu(screen.getAllDisplays(), selection, current, {
    onAuto: () => setSelection({ mode: "auto" }),
    onSelect: (d) => setSelection({ mode: "display", id: d.id, label: d.label ?? "" }),
    onArrangeWidgets: openLayoutPanel,
    onOpenWidgets: openUserWidgetsFolder,
    onReloadWidgets: () => {
      reloadWidgets();
      syncToDisplay(); // the widgets' own menu entries may have changed
    },
    onOpenAtLogin: (open) => {
      setOpensAtLogin(open);
      syncToDisplay(); // rebuilds the menu, which shows whether it is on
    },
    onQuit: () => app.quit(),
  }, buildWidgetMenus(widgetOptions(), {
    onEdit: editOption,
    onSet: (id, option, value) => void setOption(id, option, value).catch((e: Error) => console.warn(`Option not saved: ${e.message}`)),
  }), opensAtLogin());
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
  if (windowed) {
    refreshMenu(undefined);
    win ??= createFloatingWindow();
    return;
  }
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
  if (!windowed) app.dock?.hide();
  // A floating window keeps its screen choice to itself, so the real bar's stays as it is.
  settingsFile = windowed
    ? join(app.getPath("temp"), "hud-windowed-settings.json")
    : join(app.getPath("userData"), "settings.json");
  selection = loadSelection(settingsFile);
  createTray();
  registerOptionPrompt();
  registerLayoutPanel({
    rows: currentLayout,
    apply: (placements) => {
      setLayout(placements);
      syncToDisplay(); // the menu only offers options for widgets on the bar
    },
  });
  initWidgets({
    roots: [join(root, "widgets"), userWidgetsDir()],
    sdkDir: __dirname,
    defaultLayout: () => config.widgets,
    // A development window keeps its layout and options (keys included) in memory, apart from the real app's.
    layoutStorage: windowed ? memoryStorage() : fileStorage(join(app.getPath("userData"), "layout.json")),
    optionStore: windowed
      ? createOptionStore(memoryStorage(), noCipher)
      : createOptionStore(fileStorage(join(app.getPath("userData"), "widget-options.json")), safeStorage),
    onChoicesChanged: syncToDisplay, // rebuilds the menu, which lists them
    getWindow: () => win,
  });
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
  const ids = currentWidgets().map((w) => w.manifest.id);
  const frames = win?.webContents.mainFrame.frames ?? [];
  const cards = await win?.webContents.executeJavaScript('document.querySelectorAll(".card").length');
  console.log(`SELFTEST widgets loaded: ${ids.join(",")} | iframes: ${frames.length} | error cards: ${cards}`);
  for (const f of frames) {
    const text = await f.executeJavaScript("document.body.innerText.replace(/\\s+/g,' ').trim()").catch((e: Error) => `ERR ${e.message}`);
    console.log(`SELFTEST   ${f.url} -> ${text}`);
  }
  for (const f of frames) {
    const probe = await f.executeJavaScript(
      `[typeof window.hud, typeof require, typeof process, (() => { try { return typeof window.parent.document; } catch { return "blocked"; } })(), location.origin].join(" | ")`,
    ).catch((e: Error) => `ERR ${e.message}`);
    console.log(`SELFTEST   isolation ${f.url.split("/")[2]}: hud|require|process|parent.document|origin = ${probe}`);
  }
  console.log(`SELFTEST uptime provider data: ${JSON.stringify(latestFor("uptime")?.data)}`);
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

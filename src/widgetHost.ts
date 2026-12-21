import { app, ipcMain, net, protocol, shell, type BrowserWindow } from "electron";
import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { discoverWidgets, type LoadedWidget, type WidgetError } from "./widgets/loader";
import type { WidgetLayoutConfig } from "./widgets/layout";
import { applyLayout, layoutRows, loadLayout, saveLayout, validatePlacements, type LayoutRow } from "./widgets/savedLayout";
import type { OptionStore } from "./widgets/optionStore";
import type { Storage } from "./widgets/storage";
import type { Choice, OptionValue, WidgetOption } from "./widgets/options";
import { startProviders, type Provider, type WidgetMessage } from "./widgets/runner";
import { resolveWithin } from "./widgets/safePath";
const SCHEME = "hud-widget";
/** Must run before the app is ready. */
export function registerWidgetScheme(): void {
  protocol.registerSchemesAsPrivileged([
    { scheme: SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true } },
  ]);
}
interface Options {
  /** Built-in widgets, then user widgets (later wins on the same id). */
  roots: string[];
  /** Where the SDK files (sdk.js, base.css) live. */
  sdkDir: string;
  /** Layout to use until one is saved from the panel. */
  defaultLayout: () => WidgetLayoutConfig | undefined;
  /** Where the layout chosen in the panel is kept. */
  layoutStorage: Storage;
  optionStore: OptionStore;
  /** Called when a widget changes the entries it offers in the menu. */
  onChoicesChanged: () => void;
  getWindow: () => BrowserWindow | null;
}
let opts: Options;
/** Every valid widget found, with its own width. */
let installed: LoadedWidget[] = [];
/** The widgets on the bar, in order, with their widths in the current layout. */
let widgets: LoadedWidget[] = [];
let errors: WidgetError[] = [];
/** Stops each running widget's provider, by widget id. */
const running = new Map<string, () => void>();
const latest = new Map<string, WidgetMessage>();
/** Entries for `choices` options, by widget id and then option key. */
const choices = new Map<string, Record<string, Choice[]>>();
export function userWidgetsDir(): string {
  const dir = join(app.getPath("userData"), "widgets");
  mkdirSync(dir, { recursive: true });
  return dir;
}
export function openUserWidgetsFolder(): void {
  void shell.openPath(userWidgetsDir());
}
function storeChoices(id: string, key: string, list: Choice[]): void {
  const known = choices.get(id) ?? {};
  if (JSON.stringify(known[key]) === JSON.stringify(list)) return; // don't rebuild the menu on every run
  choices.set(id, { ...known, [key]: list });
  opts.onChoicesChanged();
}

/** (Re)start one widget's data provider, leaving the others alone. */
function startProvider(widget: LoadedWidget): void {
  running.get(widget.manifest.id)?.();
  running.set(widget.manifest.id, startProviders([widget], {
    load: (file) => {
      delete require.cache[require.resolve(file)];
      const mod = require(file) as { default?: Provider } & Provider;
      return mod.default ?? mod;
    },
    resolve: resolveWithin,
    options: (w) => opts.optionStore.values(w.manifest.id, w.manifest.options ?? []),
    onChoices: storeChoices,
    log: (line) => console.warn(line),
    send: (id, msg) => {
      latest.set(id, msg);
      opts.getWindow()?.webContents.send("hud:data", id, msg);
    },
  }));
}

function arrange(): LoadedWidget[] {
  return applyLayout(installed, loadLayout(opts.layoutStorage), opts.defaultLayout());
}

function load(): void {
  const found = discoverWidgets(opts.roots);
  errors = found.errors;
  installed = found.widgets;
  widgets = arrange();
  for (const e of errors) console.warn(`Widget not loaded (${e.dir}): ${e.error}`);
  latest.clear();
  choices.clear();
  widgets.forEach(startProvider);
}
/** Rediscover widgets from disk and reload the display. */
export function reloadWidgets(): void {
  for (const stop of running.values()) stop();
  running.clear();
  load();
  opts.getWindow()?.webContents.reload();
}
export function currentLayout(): LayoutRow[] {
  return layoutRows(installed, widgets);
}

/**
 * Save a layout from the panel and show it; `undefined` goes back to the defaults. Throws if it
 * is not valid. Widgets that stay on the bar keep running, so they don't have to fetch again.
 */
export function setLayout(placements: unknown): void {
  if (placements === undefined) {
    saveLayout(opts.layoutStorage, undefined);
  } else {
    const shown = validatePlacements(placements);
    const ids = new Set(shown.map((p) => p.id));
    if (shown.some((p) => !installed.some((w) => w.manifest.id === p.id))) {
      throw new Error("A widget in this layout is no longer installed");
    }
    saveLayout(opts.layoutStorage, { shown, hidden: installed.map((w) => w.manifest.id).filter((id) => !ids.has(id)) });
  }
  widgets = arrange();
  const onBar = new Set(widgets.map((w) => w.manifest.id));
  for (const [id, stop] of running) {
    if (onBar.has(id)) continue;
    stop();
    running.delete(id);
    latest.delete(id);
  }
  widgets.filter((w) => !running.has(w.manifest.id)).forEach(startProvider);
  opts.getWindow()?.webContents.reload();
}

/** Widgets on the display with their options and what is set, for the menu. Holds no secrets. */
export function widgetOptions() {
  return widgets.map((w) => ({
    id: w.manifest.id,
    name: w.manifest.name,
    options: w.manifest.options ?? [],
    values: opts.optionStore.summary(w.manifest.id, w.manifest.options ?? []),
    choices: choices.get(w.manifest.id),
  }));
}

/** Save an option and refresh its widget with it. */
export async function setWidgetOption(id: string, option: WidgetOption, value: OptionValue | undefined): Promise<void> {
  await opts.optionStore.set(id, option, value);
  const widget = widgets.find((w) => w.manifest.id === id);
  if (widget) startProvider(widget);
}

export function currentWidgets(): LoadedWidget[] { return widgets; }
export function latestFor(id: string): WidgetMessage | undefined { return latest.get(id); }
export function initWidgets(options: Options): void {
  opts = options;
  protocol.handle(SCHEME, (req) => {
    const url = new URL(req.url);
    const rel = decodeURIComponent(url.pathname);
    const root = url.hostname === "sdk" ? opts.sdkDir : widgets.find((w) => w.manifest.id === url.hostname)?.dir;
    const file = root ? resolveWithin(root, rel) : undefined;
    // The SDK folder also holds the host's own files; only expose what widgets need.
    const allowed = url.hostname !== "sdk" || rel === "/sdk.js" || rel === "/base.css";
    if (!file || !allowed || !existsSync(file)) return new Response("Not found", { status: 404 });
    return net.fetch(pathToFileURL(file).toString());
  });
  ipcMain.handle("hud:state", () => ({
    widgets: widgets.map((w) => ({
      id: w.manifest.id,
      name: w.manifest.name,
      width: w.manifest.width,
      url: `${SCHEME}://${w.manifest.id}/${w.manifest.entry}`,
    })),
    errors: errors.map((e) => ({ dir: e.dir, error: e.error })),
    latest: Object.fromEntries(latest),
  }));
  load();
}

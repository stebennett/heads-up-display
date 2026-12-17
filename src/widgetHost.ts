import { app, ipcMain, net, protocol, shell, type BrowserWindow } from "electron";
import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { discoverWidgets, type LoadedWidget, type WidgetError } from "./widgets/loader";
import { arrangeWidgets, type WidgetLayoutConfig } from "./widgets/layout";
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
  layout: () => WidgetLayoutConfig | undefined;
  getWindow: () => BrowserWindow | null;
}
let opts: Options;
let widgets: LoadedWidget[] = [];
let errors: WidgetError[] = [];
let stopProviders: () => void = () => {};
const latest = new Map<string, WidgetMessage>();
export function userWidgetsDir(): string {
  const dir = join(app.getPath("userData"), "widgets");
  mkdirSync(dir, { recursive: true });
  return dir;
}
export function openUserWidgetsFolder(): void {
  void shell.openPath(userWidgetsDir());
}
function load(): void {
  const found = discoverWidgets(opts.roots);
  errors = found.errors;
  widgets = arrangeWidgets(found.widgets, opts.layout());
  for (const e of errors) console.warn(`Widget not loaded (${e.dir}): ${e.error}`);
  latest.clear();
  stopProviders = startProviders(widgets, {
    load: (file) => {
      delete require.cache[require.resolve(file)];
      const mod = require(file) as { default?: Provider } & Provider;
      return mod.default ?? mod;
    },
    resolve: resolveWithin,
    log: (line) => console.warn(line),
    send: (id, msg) => {
      latest.set(id, msg);
      opts.getWindow()?.webContents.send("hud:data", id, msg);
    },
  });
}
/** Rediscover widgets from disk and reload the display. */
export function reloadWidgets(): void {
  stopProviders();
  load();
  opts.getWindow()?.webContents.reload();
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

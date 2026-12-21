import type { LoadedWidget } from "./loader";
import { parseChoices, type Choice, type OptionValues } from "./options";
export interface Provider {
  fetch(ctx: {
    widgetId: string;
    dir: string;
    options: OptionValues;
    /** Offer these entries in the menu for a `choices` option. */
    setChoices: (key: string, choices: Choice[]) => void;
  }): unknown | Promise<unknown>;
}
export interface WidgetMessage {
  data?: unknown;
  error?: string;
  at: number;
}
export interface RunnerDeps {
  /** Load a provider module from an absolute path. */
  load: (file: string) => Provider;
  /** Resolve a widget-relative path to an absolute one (or undefined if unsafe). */
  resolve: (dir: string, rel: string) => string | undefined;
  send: (widgetId: string, msg: WidgetMessage) => void;
  /** Current values of a widget's options, read afresh for every run. */
  options?: (widget: LoadedWidget) => OptionValues | Promise<OptionValues>;
  onChoices?: (widgetId: string, key: string, choices: Choice[]) => void;
  log?: (line: string) => void;
}
/**
 * Run each widget's main-process provider now and then every `refreshSeconds`.
 * A provider that throws or is slow only affects its own widget: errors are sent to
 * the widget as `{ error }`, and a run is skipped while the previous one is in flight.
 * Returns a function that stops everything, including the result of a run still in flight.
 */
export function startProviders(widgets: LoadedWidget[], deps: RunnerDeps): () => void {
  const timers: ReturnType<typeof setInterval>[] = [];
  const log = deps.log ?? (() => {});
  let stopped = false;
  const send: RunnerDeps["send"] = (id, msg) => { if (!stopped) deps.send(id, msg); };
  for (const w of widgets) {
    const { id, main, refreshSeconds } = w.manifest;
    if (!main) continue;
    let provider: Provider;
    try {
      const file = deps.resolve(w.dir, main);
      if (!file) throw new Error("main path escapes the widget folder");
      provider = deps.load(file);
      if (typeof provider?.fetch !== "function") throw new Error("main must export a fetch() function");
    } catch (e) {
      const error = (e as Error).message;
      log(`widget ${id}: cannot load provider: ${error}`);
      deps.send(id, { error, at: Date.now() });
      continue;
    }
    const setChoices = (key: string, raw: unknown) => {
      if (!w.manifest.options?.some((o) => o.key === key && o.type === "choices")) {
        throw new Error(`"${key}" is not a choices option in widget.json`);
      }
      const choices = parseChoices(raw);
      if (!stopped) deps.onChoices?.(id, key, choices);
    };
    let running = false;
    const run = async () => {
      if (running) return;
      running = true;
      try {
        const options = (await deps.options?.(w)) ?? {};
        const data = await provider.fetch({ widgetId: id, dir: w.dir, options, setChoices });
        send(id, { data, at: Date.now() });
      } catch (e) {
        const error = (e as Error).message ?? String(e);
        if (!stopped) log(`widget ${id}: provider failed: ${error}`);
        send(id, { error, at: Date.now() });
      } finally {
        running = false;
      }
    };
    void run();
    timers.push(setInterval(run, refreshSeconds * 1000));
  }
  return () => {
    stopped = true;
    for (const t of timers) clearInterval(t);
  };
}

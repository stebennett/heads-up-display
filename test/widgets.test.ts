import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { discoverWidgets, type LoadedWidget } from "../src/widgets/loader";
import { arrangeWidgets } from "../src/widgets/layout";
import { isSafeRelative, parseManifest } from "../src/widgets/manifest";
import { startProviders } from "../src/widgets/runner";
import { resolveWithin } from "../src/widgets/safePath";
describe("parseManifest", () => {
  it("applies defaults", () => {
    const r = parseManifest({ id: "clock", name: "Clock" });
    expect(r).toEqual({ ok: true, manifest: expect.objectContaining({ entry: "index.html", width: 4, refreshSeconds: 30 }) });
  });
  it.each([
    [{ name: "x" }, "id"],
    [{ id: "Bad Id", name: "x" }, "id"],
    [{ id: "sdk", name: "x" }, "reserved"],
    [{ id: "a" }, "name"],
    [{ id: "a", name: "x", width: 13 }, "width"],
    [{ id: "a", name: "x", width: 2.5 }, "width"],
    [{ id: "a", name: "x", entry: "../evil.html" }, "entry"],
    [{ id: "a", name: "x", entry: "/etc/passwd" }, "entry"],
    [{ id: "a", name: "x", main: "../../x.js" }, "main"],
    [{ id: "a", name: "x", refreshSeconds: 0 }, "refreshSeconds"],
  ])("rejects %j", (input, mention) => {
    const r = parseManifest(input);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain(mention);
  });
  it("rejects non-objects", () => {
    expect(parseManifest(null).ok).toBe(false);
    expect(parseManifest([]).ok).toBe(false);
  });
});
describe("path safety", () => {
  it("accepts nested relative paths", () => {
    expect(isSafeRelative("js/app.js")).toBe(true);
  });
  it("rejects traversal, absolute and backslash paths", () => {
    for (const p of ["../x", "a/../../x", "/abs", "a\\b", ""]) expect(isSafeRelative(p)).toBe(false);
  });
  it("resolveWithin stays inside the root", () => {
    expect(resolveWithin("/w/clock", "/index.html")).toBe("/w/clock/index.html");
    expect(resolveWithin("/w/clock", "/../secret.json")).toBeUndefined();
    expect(resolveWithin("/w/clock", "/a/../../secret.json")).toBeUndefined();
    expect(resolveWithin("/w/clock", "/")).toBeUndefined();
  });
});
function widgetDir(root: string, folder: string, manifest: object | string, files: string[] = ["index.html"]) {
  const dir = join(root, folder);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "widget.json"), typeof manifest === "string" ? manifest : JSON.stringify(manifest));
  for (const f of files) writeFileSync(join(dir, f), "x");
}
const tmp = () => mkdtempSync(join(tmpdir(), "hud-widgets-"));
describe("discoverWidgets", () => {
  it("finds valid widgets and reports bad ones without failing the rest", () => {
    const root = tmp();
    widgetDir(root, "good", { id: "good", name: "Good" });
    widgetDir(root, "badjson", "{nope");
    widgetDir(root, "noentry", { id: "noentry", name: "N", entry: "missing.html" });
    widgetDir(root, "nomain", { id: "nomain", name: "N", main: "main.js" });
    const { widgets, errors } = discoverWidgets([root]);
    expect(widgets.map((w) => w.manifest.id)).toEqual(["good"]);
    expect(errors).toHaveLength(3);
  });
  it("lets a later root override an earlier one with the same id", () => {
    const builtin = tmp(), user = tmp();
    widgetDir(builtin, "clock", { id: "clock", name: "Built-in" });
    widgetDir(user, "my-clock", { id: "clock", name: "Mine" });
    const { widgets } = discoverWidgets([builtin, user]);
    expect(widgets).toHaveLength(1);
    expect(widgets[0].manifest.name).toBe("Mine");
  });
  it("ignores missing roots and stray files", () => {
    const root = tmp();
    writeFileSync(join(root, "notes.txt"), "hi");
    expect(discoverWidgets([join(root, "nope"), root])).toEqual({ widgets: [], errors: [] });
  });
});
const w = (id: string): LoadedWidget => ({
  dir: `/w/${id}`,
  manifest: { id, name: id, entry: "index.html", width: 4, refreshSeconds: 10 },
});
describe("arrangeWidgets", () => {
  const all = [w("c"), w("a"), w("b")];
  it("sorts alphabetically by default", () => {
    expect(arrangeWidgets(all).map((x) => x.manifest.id)).toEqual(["a", "b", "c"]);
  });
  it("puts ordered ids first, rest alphabetical", () => {
    expect(arrangeWidgets(all, { order: ["c"] }).map((x) => x.manifest.id)).toEqual(["c", "a", "b"]);
  });
  it("hides disabled widgets and ignores unknown ids", () => {
    expect(arrangeWidgets(all, { order: ["zzz"], disabled: ["b"] }).map((x) => x.manifest.id)).toEqual(["a", "c"]);
  });
});
describe("startProviders", () => {
  afterEach(() => vi.useRealTimers());
  const withMain = (id: string, refreshSeconds = 10): LoadedWidget => ({
    dir: `/w/${id}`,
    manifest: { id, name: id, entry: "index.html", main: "main.js", width: 4, refreshSeconds },
  });
  const deps = (provider: unknown) => {
    const sent: [string, any][] = [];
    return {
      sent,
      deps: { load: () => provider as any, resolve: (d: string, r: string) => `${d}/${r}`, send: (id: string, m: any) => sent.push([id, m]) },
    };
  };
  it("runs immediately, then on the interval, and stops", async () => {
    vi.useFakeTimers();
    let n = 0;
    const { sent, deps: d } = deps({ fetch: async () => ++n });
    const stop = startProviders([withMain("a")], d);
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(sent.map(([, m]) => m.data)).toEqual([1, 2]);
    stop();
    await vi.advanceTimersByTimeAsync(30_000);
    expect(sent).toHaveLength(2);
  });
  it("sends an error when the provider throws, and keeps going", async () => {
    vi.useFakeTimers();
    let n = 0;
    const { sent, deps: d } = deps({ fetch: async () => { if (++n === 1) throw new Error("boom"); return "ok"; } });
    startProviders([withMain("a")], d);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(sent[0][1].error).toBe("boom");
    expect(sent[1][1].data).toBe("ok");
  });
  it("reports a provider without fetch() and doesn't schedule it", async () => {
    vi.useFakeTimers();
    const { sent, deps: d } = deps({});
    startProviders([withMain("a")], d);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(sent).toHaveLength(1);
    expect(sent[0][1].error).toMatch(/fetch/);
  });
  it("skips a run while the previous is still in flight", async () => {
    vi.useFakeTimers();
    let calls = 0;
    const { deps: d } = deps({ fetch: () => { calls++; return new Promise(() => {}); } });
    startProviders([withMain("a")], d);
    await vi.advanceTimersByTimeAsync(50_000);
    expect(calls).toBe(1);
  });
  it("one failing widget doesn't affect another", async () => {
    vi.useFakeTimers();
    const sent: [string, any][] = [];
    startProviders([withMain("bad"), withMain("good")], {
      load: (f) => (f.includes("bad") ? ({ fetch: async () => { throw new Error("x"); } } as any) : ({ fetch: async () => 42 } as any)),
      resolve: (d, r) => `${d}/${r}`,
      send: (id, m) => sent.push([id, m]),
    });
    await vi.advanceTimersByTimeAsync(0);
    expect(sent.find(([id]) => id === "good")![1].data).toBe(42);
    expect(sent.find(([id]) => id === "bad")![1].error).toBe("x");
  });
  it("passes the widget's current options to each run", async () => {
    vi.useFakeTimers();
    let city = "London";
    const { sent, deps: d } = deps({ fetch: (ctx: any) => ctx.options.city });
    startProviders([withMain("a")], { ...d, options: () => ({ city }) });
    await vi.advanceTimersByTimeAsync(0);
    city = "Leeds";
    await vi.advanceTimersByTimeAsync(10_000);
    expect(sent.map(([, m]) => m.data)).toEqual(["London", "Leeds"]);
  });
  it("drops the result of a run that finishes after stopping", async () => {
    let finish = (_: string) => {};
    const { sent, deps: d } = deps({ fetch: () => new Promise<string>((r) => { finish = r; }) });
    const stop = startProviders([withMain("a")], d);
    stop();
    finish("late");
    await new Promise((r) => setTimeout(r));
    expect(sent).toEqual([]);
  });
  it("widgets without main are not scheduled", async () => {
    vi.useFakeTimers();
    const { sent, deps: d } = deps({ fetch: async () => 1 });
    startProviders([{ dir: "/w/x", manifest: { id: "x", name: "x", entry: "index.html", width: 4, refreshSeconds: 1 } }], d);
    await vi.advanceTimersByTimeAsync(5000);
    expect(sent).toHaveLength(0);
  });
});

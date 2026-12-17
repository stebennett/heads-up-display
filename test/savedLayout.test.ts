import { existsSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { LoadedWidget } from "../src/widgets/loader";
import { applyLayout, layoutRows, loadLayout, saveLayout, validatePlacements } from "../src/widgets/savedLayout";

const widget = (id: string, width = 4): LoadedWidget =>
  ({ dir: `/w/${id}`, manifest: { id, name: id.toUpperCase(), entry: "index.html", width, refreshSeconds: 10 } });
const summary = (widgets: LoadedWidget[]) => widgets.map((w) => `${w.manifest.id}:${w.manifest.width}`);
const installed = [widget("a"), widget("b"), widget("c", 2)];

describe("validatePlacements", () => {
  it("accepts a layout that fits, dropping anything extra", () => {
    expect(validatePlacements([{ id: "a", width: 8, junk: 1 }, { id: "b", width: 4 }]))
      .toEqual([{ id: "a", width: 8 }, { id: "b", width: 4 }]);
  });

  it.each([
    [undefined, "not valid"],
    [[null], "not valid"],
    [[{ id: "a" }], "not valid"],
    [[{ id: "a", width: 0 }], "not valid"],
    [[{ id: "a", width: 2.5 }], "not valid"],
    [[{ id: "a", width: 13 }], "not valid"],
    [[], "at least one"],
    [[{ id: "a", width: 1 }, { id: "a", width: 1 }], "twice"],
    [[{ id: "a", width: 8 }, { id: "b", width: 5 }], "need 13 columns"],
  ])("refuses %j", (raw, message) => {
    expect(() => validatePlacements(raw)).toThrow(message);
  });
});

describe("saved layout file", () => {
  const newFile = () => join(mkdtempSync(join(tmpdir(), "hud-layout-")), "nested", "layout.json");
  const layout = { shown: [{ id: "b", width: 6 }], hidden: ["a"] };

  it("round-trips, and removing it is safe to repeat", () => {
    const file = newFile();
    expect(loadLayout(file)).toBeUndefined();
    saveLayout(file, layout);
    expect(loadLayout(file)).toEqual(layout);
    saveLayout(file, undefined);
    saveLayout(file, undefined);
    expect(existsSync(file)).toBe(false);
  });

  it("ignores a file it cannot use", () => {
    const file = newFile();
    saveLayout(file, layout);
    for (const bad of ["{oops", "null", '{"shown":[]}', '{"shown":[{"id":"a","width":99}]}']) {
      writeFileSync(file, bad);
      expect(loadLayout(file)).toBeUndefined();
    }
  });
});

describe("applyLayout", () => {
  it("leaves it to the config when nothing is saved", () => {
    expect(summary(applyLayout(installed, undefined, { order: ["c"], disabled: ["a"] }))).toEqual(["c:2", "b:4"]);
  });

  it("uses the saved order, widths and visibility instead of the config", () => {
    const saved = { shown: [{ id: "c", width: 3 }, { id: "a", width: 6 }], hidden: ["b"] };
    expect(summary(applyLayout(installed, saved, { order: ["b"], disabled: ["a"] }))).toEqual(["c:3", "a:6"]);
    expect(summary(installed)).toEqual(["a:4", "b:4", "c:2"]); // the widgets' own widths are untouched
  });

  it("adds newly installed widgets at the end and skips removed ones", () => {
    const saved = { shown: [{ id: "gone", width: 2 }, { id: "b", width: 5 }], hidden: ["a"] };
    expect(summary(applyLayout(installed, saved))).toEqual(["b:5", "c:2"]);
  });
});

describe("layoutRows", () => {
  it("lists what is on the bar in order, then the hidden widgets", () => {
    const onBar = applyLayout(installed, { shown: [{ id: "c", width: 3 }], hidden: ["a", "b"] });
    expect(layoutRows(installed, onBar)).toEqual([
      { id: "c", name: "C", width: 3, designedWidth: 2, shown: true },
      { id: "a", name: "A", width: 4, designedWidth: 4, shown: false },
      { id: "b", name: "B", width: 4, designedWidth: 4, shown: false },
    ]);
  });
});

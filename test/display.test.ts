import { describe, expect, it } from "vitest";
import { pickDisplay, type DisplayLike } from "../src/display";
const mk = (id: number, width: number, height: number, label = ""): DisplayLike => ({
  id, label, bounds: { x: 0, y: 0, width, height },
});
const main = mk(1, 3008, 1692, "Main");
const second = mk(2, 3008, 1692, "Second");
const bar = mk(3, 960, 220, "Bar");
describe("pickDisplay", () => {
  it("matches by size", () => {
    expect(pickDisplay([main, second, bar], { width: 960, height: 220 })).toBe(bar);
  });
  it("matches a rotated bar", () => {
    const rotated = mk(4, 220, 960);
    expect(pickDisplay([main, rotated], { width: 960, height: 220 })).toBe(rotated);
  });
  it("prefers id over size", () => {
    const other = mk(9, 960, 220);
    expect(pickDisplay([other, bar], { id: 3, width: 960, height: 220 })).toBe(bar);
  });
  it("matches by label", () => {
    expect(pickDisplay([main, bar], { label: "Bar" })).toBe(bar);
  });
  it("returns undefined when the bar is absent, never a main screen", () => {
    expect(pickDisplay([main, second], { width: 960, height: 220 })).toBeUndefined();
  });
  it("returns undefined with an empty match", () => {
    expect(pickDisplay([main], {})).toBeUndefined();
  });
});
import { resolveTarget } from "../src/display";
import { buildMenu } from "../src/menu";
describe("resolveTarget", () => {
  const cfg = { width: 960, height: 220 };
  it("auto uses the config match", () => {
    expect(resolveTarget([main, bar], { mode: "auto" }, cfg)).toBe(bar);
  });
  it("an explicit choice wins", () => {
    expect(resolveTarget([main, bar], { mode: "display", id: 1, label: "Main" }, cfg)).toBe(main);
  });
  it("falls back to label when the id changed", () => {
    const renumbered = mk(77, 3008, 1692, "Main");
    expect(resolveTarget([renumbered, bar], { mode: "display", id: 1, label: "Main" }, cfg)).toBe(renumbered);
  });
  it("falls back to the bar when the chosen screen is gone", () => {
    expect(resolveTarget([bar], { mode: "display", id: 1, label: "Main" }, cfg)).toBe(bar);
  });
});
describe("buildMenu", () => {
  const h = { onAuto: () => {}, onSelect: () => {}, onArrangeWidgets: () => {}, onOpenWidgets: () => {}, onReloadWidgets: () => {}, onQuit: () => {} };
  const radios = (items: ReturnType<typeof buildMenu>) => items.filter((i) => i.type === "radio");
  it("lists auto plus every screen, auto checked by default", () => {
    const r = radios(buildMenu([main, second, bar], { mode: "auto" }, bar, h));
    expect(r).toHaveLength(4);
    expect(r.filter((i) => i.checked).map((i) => i.label)).toEqual(["Automatic (the bar)"]);
  });
  it("checks only the explicitly chosen screen", () => {
    const r = radios(buildMenu([main, bar], { mode: "display", id: 1, label: "Main" }, main, h));
    expect(r.filter((i) => i.checked).map((i) => i.label)).toEqual(["Main (3008×1692)"]);
  });
  it("shows auto as checked when the explicit choice is disconnected", () => {
    const r = radios(buildMenu([bar], { mode: "display", id: 1, label: "Main" }, bar, h));
    expect(r[0].checked).toBe(true);
  });
  it("selecting a screen calls onSelect with it", () => {
    let picked: unknown;
    const items = buildMenu([main, bar], { mode: "auto" }, bar, { ...h, onSelect: (d) => (picked = d) });
    radios(items).find((i) => i.label?.startsWith("Main"))!.click!();
    expect(picked).toBe(main);
  });
});

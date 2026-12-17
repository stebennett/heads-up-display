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

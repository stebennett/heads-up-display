import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { loadSelection, saveSelection } from "../src/settings";
const file = () => join(mkdtempSync(join(tmpdir(), "hud-")), "nested", "settings.json");
describe("settings", () => {
  it("defaults to auto when nothing is saved", () => {
    expect(loadSelection(file())).toEqual({ mode: "auto" });
  });
  it("round-trips an explicit display", () => {
    const f = file();
    saveSelection(f, { mode: "display", id: 2, label: "Main" });
    expect(loadSelection(f)).toEqual({ mode: "display", id: 2, label: "Main" });
  });
  it("falls back to auto on a corrupt file", () => {
    const f = file();
    saveSelection(f, { mode: "auto" });
    writeFileSync(f, "{not json");
    expect(loadSelection(f)).toEqual({ mode: "auto" });
  });
});

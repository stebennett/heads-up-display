import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import type { Selection } from "./display";
const AUTO: Selection = { mode: "auto" };
export function loadSelection(file: string): Selection {
  try {
    const s = JSON.parse(readFileSync(file, "utf8")) as Partial<Selection>;
    if (s.mode === "display" && typeof s.id === "number" && typeof s.label === "string") {
      return { mode: "display", id: s.id, label: s.label };
    }
  } catch {
    /* missing or corrupt: use auto */
  }
  return AUTO;
}
export function saveSelection(file: string, selection: Selection): void {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(selection, null, 2));
}

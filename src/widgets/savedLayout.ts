import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { arrangeWidgets, type WidgetLayoutConfig } from "./layout";
import type { LoadedWidget } from "./loader";

export const COLUMNS = 12;

export interface Placement {
  id: string;
  /** Width in columns, overriding the widget's own. */
  width: number;
}

/** A layout chosen in the panel. It replaces the order and visibility in heads-up.config.json. */
export interface SavedLayout {
  /** Widgets on the bar, left to right. */
  shown: Placement[];
  hidden: string[];
}

/** One row of the layout panel. */
export interface LayoutRow extends Placement {
  name: string;
  /** The width the widget was designed for. */
  designedWidth: number;
  shown: boolean;
}

/** Check a layout from the panel or from disk. Throws with a message fit to show the user. */
export function validatePlacements(raw: unknown): Placement[] {
  if (!Array.isArray(raw)) throw new Error("The layout is not valid");
  const placements = raw.map((p: Partial<Placement> | null): Placement => {
    if (typeof p?.id !== "string" || !Number.isInteger(p.width) || p.width! < 1 || p.width! > COLUMNS) {
      throw new Error("The layout is not valid");
    }
    return { id: p.id, width: p.width! };
  });
  if (placements.length === 0) throw new Error("Show at least one widget");
  if (new Set(placements.map((p) => p.id)).size !== placements.length) throw new Error("A widget is listed twice");
  const used = placements.reduce((sum, p) => sum + p.width, 0);
  if (used > COLUMNS) throw new Error(`These widgets need ${used} columns and the bar has ${COLUMNS}`);
  return placements;
}

/** The saved layout, or undefined if there is none or it can't be used. */
export function loadLayout(file: string): SavedLayout | undefined {
  try {
    const raw = JSON.parse(readFileSync(file, "utf8")) as Partial<SavedLayout>;
    const hidden = Array.isArray(raw.hidden) ? raw.hidden.filter((id) => typeof id === "string") : [];
    return { shown: validatePlacements(raw.shown), hidden };
  } catch {
    return undefined;
  }
}

/** Save a layout; `undefined` removes it, going back to heads-up.config.json. */
export function saveLayout(file: string, layout: SavedLayout | undefined): void {
  if (!layout) {
    rmSync(file, { force: true });
    return;
  }
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(`${file}.tmp`, JSON.stringify(layout, null, 2));
  renameSync(`${file}.tmp`, file);
}

/**
 * The widgets to show, in order, with their widths. Without a saved layout the config decides.
 * A widget installed since the layout was saved goes at the end, so it doesn't go unnoticed.
 */
export function applyLayout(widgets: LoadedWidget[], saved: SavedLayout | undefined, config?: WidgetLayoutConfig): LoadedWidget[] {
  if (!saved) return arrangeWidgets(widgets, config);
  const byId = new Map(widgets.map((w) => [w.manifest.id, w]));
  const placed = saved.shown.flatMap(({ id, width }) => {
    const w = byId.get(id);
    return w ? [{ ...w, manifest: { ...w.manifest, width } }] : [];
  });
  const known = new Set([...saved.shown.map((p) => p.id), ...saved.hidden]);
  return [...placed, ...arrangeWidgets(widgets.filter((w) => !known.has(w.manifest.id)), config)];
}

/** Every installed widget for the panel: those on the bar in order, then the hidden ones by name. */
export function layoutRows(installed: LoadedWidget[], onBar: LoadedWidget[]): LayoutRow[] {
  const designed = new Map(installed.map((w) => [w.manifest.id, w.manifest.width]));
  const shownIds = new Set(onBar.map((w) => w.manifest.id));
  const row = (shown: boolean) => ({ manifest: { id, name, width } }: LoadedWidget): LayoutRow =>
    ({ id, name, width, designedWidth: designed.get(id) ?? width, shown });
  const hidden = installed
    .filter((w) => !shownIds.has(w.manifest.id))
    .sort((a, b) => a.manifest.name.localeCompare(b.manifest.name));
  return [...onBar.map(row(true)), ...hidden.map(row(false))];
}

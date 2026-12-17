export interface DisplayLike {
  id: number;
  label?: string;
  bounds: { x: number; y: number; width: number; height: number };
}
export interface DisplayMatch {
  /** Electron's numeric display id (see `npm run displays`). Most specific. */
  id?: number;
  /** Exact display label, e.g. the monitor model name. */
  label?: string;
  /** Logical size in points. Matched in either orientation. */
  width?: number;
  height?: number;
}
export interface Config {
  display: DisplayMatch;
  widgets?: { order?: string[]; disabled?: string[] };
}
/** Find the display the HUD belongs on, or undefined if it isn't connected. */
export function pickDisplay<T extends DisplayLike>(
  displays: T[],
  match: DisplayMatch,
): T | undefined {
  if (match.id !== undefined) {
    const byId = displays.find((d) => d.id === match.id);
    if (byId) return byId;
  }
  if (match.label) {
    const byLabel = displays.find((d) => d.label === match.label);
    if (byLabel) return byLabel;
  }
  if (match.width !== undefined && match.height !== undefined) {
    const { width: w, height: h } = match;
    return displays.find(({ bounds: b }) =>
      (b.width === w && b.height === h) || (b.width === h && b.height === w),
    );
  }
  return undefined;
}
/** What the user chose from the menu-bar icon. */
export type Selection =
  | { mode: "auto" }
  | { mode: "display"; id: number; label: string };
/**
 * Decide which display the HUD goes on. An explicit choice wins while that screen
 * is connected (matched by id, then label); otherwise fall back to the config match.
 */
export function resolveTarget<T extends DisplayLike>(
  displays: T[],
  selection: Selection,
  match: DisplayMatch,
): T | undefined {
  if (selection.mode === "display") {
    const chosen =
      displays.find((d) => d.id === selection.id) ??
      displays.find((d) => !!selection.label && d.label === selection.label);
    if (chosen) return chosen;
  }
  return pickDisplay(displays, match);
}

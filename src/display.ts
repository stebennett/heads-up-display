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

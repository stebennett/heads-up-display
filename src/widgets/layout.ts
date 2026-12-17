import type { LoadedWidget } from "./loader";
export interface WidgetLayoutConfig {
  /** Widget ids in display order. Widgets not listed follow, alphabetically. */
  order?: string[];
  /** Widget ids to hide. */
  disabled?: string[];
}
export function arrangeWidgets(widgets: LoadedWidget[], cfg: WidgetLayoutConfig = {}): LoadedWidget[] {
  const disabled = new Set(cfg.disabled ?? []);
  const live = widgets.filter((w) => !disabled.has(w.manifest.id));
  const rank = new Map((cfg.order ?? []).map((id, i) => [id, i]));
  return [...live].sort((a, b) => {
    const ra = rank.get(a.manifest.id) ?? Infinity;
    const rb = rank.get(b.manifest.id) ?? Infinity;
    if (ra !== rb) return ra < rb ? -1 : 1;
    return a.manifest.id.localeCompare(b.manifest.id);
  });
}

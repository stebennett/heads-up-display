import type { DisplayLike, Selection } from "./display";
/** Minimal menu item shape; structurally compatible with Electron's MenuItemConstructorOptions. */
export interface MenuItem {
  label?: string;
  type?: "normal" | "separator" | "radio";
  checked?: boolean;
  enabled?: boolean;
  click?: () => void;
}
export interface MenuHandlers {
  onAuto: () => void;
  onSelect: (display: DisplayLike) => void;
  onOpenWidgets: () => void;
  onReloadWidgets: () => void;
  onQuit: () => void;
}
/**
 * Menu for the menu-bar icon: "Automatic" plus one radio item per connected screen.
 * `current` is the display the HUD is actually on, `selection` is what the user asked for.
 */
export function buildMenu(
  displays: DisplayLike[],
  selection: Selection,
  current: DisplayLike | undefined,
  h: MenuHandlers,
): MenuItem[] {
  const explicit = selection.mode === "display" && current !== undefined &&
    (current.id === selection.id || current.label === selection.label);
  return [
    { label: "Show heads-up display on:", enabled: false },
    { label: "Automatic (the bar)", type: "radio", checked: !explicit, click: h.onAuto },
    ...displays.map((d): MenuItem => ({
      label: `${d.label || `Display ${d.id}`} (${d.bounds.width}×${d.bounds.height})`,
      type: "radio",
      checked: explicit && current?.id === d.id,
      click: () => h.onSelect(d),
    })),
    { type: "separator" },
    { label: "Open widgets folder", click: h.onOpenWidgets },
    { label: "Reload widgets", click: h.onReloadWidgets },
    { type: "separator" },
    { label: "Quit Heads-up display", click: h.onQuit },
  ];
}

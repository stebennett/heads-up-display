import type { DisplayLike, Selection } from "./display";
import type { OptionValue, OptionValues, WidgetOption } from "./widgets/options";
/** Minimal menu item shape; structurally compatible with Electron's MenuItemConstructorOptions. */
export interface MenuItem {
  label?: string;
  type?: "normal" | "separator" | "radio" | "checkbox";
  checked?: boolean;
  enabled?: boolean;
  click?: () => void;
  submenu?: MenuItem[];
}
export interface MenuHandlers {
  onAuto: () => void;
  onSelect: (display: DisplayLike) => void;
  onArrangeWidgets: () => void;
  onOpenWidgets: () => void;
  onReloadWidgets: () => void;
  onOpenAtLogin: (open: boolean) => void;
  onQuit: () => void;
}
export interface WidgetMenuSource {
  id: string;
  name: string;
  options: WidgetOption[];
  values: OptionValues;
}

export interface WidgetMenuHandlers {
  /** Ask the user for a new value. */
  onEdit: (widgetId: string, option: WidgetOption) => void;
  /** Store a value straight away; `undefined` removes it. */
  onSet: (widgetId: string, option: WidgetOption, value: OptionValue | undefined) => void;
}

function optionItems(w: WidgetMenuSource, option: WidgetOption, h: WidgetMenuHandlers): MenuItem[] {
  const value = w.values[option.key];
  const edit = () => h.onEdit(w.id, option);
  switch (option.type) {
    case "toggle":
      return [{ label: option.label, type: "checkbox", checked: value === true, click: () => h.onSet(w.id, option, !value) }];
    case "text":
      return [{ label: `${option.label}${value ? `: ${value}` : ""}…`, click: edit }];
    case "secret":
      if (value === undefined) return [{ label: `Set ${option.label}…`, click: edit }];
      return [
        { label: `Change ${option.label}…`, click: edit },
        { label: `Remove ${option.label}`, click: () => h.onSet(w.id, option, undefined) },
      ];
  }
}

/** One submenu per widget that declares options, under a separator. */
export function buildWidgetMenus(widgets: WidgetMenuSource[], h: WidgetMenuHandlers): MenuItem[] {
  const menus = widgets
    .filter((w) => w.options.length > 0)
    .map((w): MenuItem => ({ label: w.name, submenu: w.options.flatMap((o) => optionItems(w, o, h)) }));
  return menus.length ? [{ type: "separator" }, ...menus] : [];
}

/**
 * Menu for the menu-bar icon: "Automatic" plus one radio item per connected screen.
 * `widgetMenus` are the entries widgets contribute (see buildWidgetMenus).
 * `openAtLogin` is undefined when this copy of the app can't be a login item.
 * `current` is the display the HUD is actually on, `selection` is what the user asked for.
 */
export function buildMenu(
  displays: DisplayLike[],
  selection: Selection,
  current: DisplayLike | undefined,
  h: MenuHandlers,
  widgetMenus: MenuItem[] = [],
  openAtLogin?: boolean,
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
    ...widgetMenus,
    { type: "separator" },
    { label: "Arrange widgets…", click: h.onArrangeWidgets },
    { label: "Open widgets folder", click: h.onOpenWidgets },
    { label: "Reload widgets", click: h.onReloadWidgets },
    { type: "separator" },
    openAtLogin === undefined
      ? { label: "Open at login (installed app only)", enabled: false }
      : { label: "Open at login", type: "checkbox", checked: openAtLogin, click: () => h.onOpenAtLogin(!openAtLogin) },
    { label: "Quit Heads-up display", click: h.onQuit },
  ];
}

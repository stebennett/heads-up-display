/** An option a widget offers in the menu-bar menu. Its value is passed to the widget's main.js. */
export type WidgetOption =
  | { key: string; label: string; help?: string; type: "secret" }
  | { key: string; label: string; help?: string; type: "text"; default: string }
  | { key: string; label: string; help?: string; type: "toggle"; default: boolean }
  | { key: string; label: string; help?: string; type: "choices" };

/** `choices` options hold the list of ticked values. */
export type OptionValue = string | boolean | string[];

/** One entry of a `choices` option, supplied by the widget while it runs. */
export interface Choice {
  value: string;
  label: string;
  /** Entries with the same group are listed together under it. */
  group?: string;
}

/** Values by option key. A secret or choice that has not been set is absent. */
export type OptionValues = Record<string, OptionValue>;

const KEY = /^[a-z][a-zA-Z0-9]{0,40}$/;

type Result = { ok: true; options: WidgetOption[] } | { ok: false; error: string };

function parseOption(raw: unknown): WidgetOption | string {
  if (typeof raw !== "object" || raw === null) return "each option must be an object";
  const o = raw as Record<string, unknown>;
  if (typeof o.key !== "string" || !KEY.test(o.key)) {
    return 'option "key" must be letters and digits, starting with a lowercase letter';
  }
  if (typeof o.label !== "string" || o.label.trim() === "") return `option "${o.key}" needs a "label"`;
  if (o.help !== undefined && typeof o.help !== "string") return `option "${o.key}": "help" must be text`;
  const base = { key: o.key, label: o.label, help: o.help };
  switch (o.type) {
    case "secret":
      if (o.default !== undefined) return `option "${o.key}": a secret cannot have a "default"`;
      return { ...base, type: "secret" };
    case "text":
      if (o.default !== undefined && typeof o.default !== "string") return `option "${o.key}": "default" must be text`;
      return { ...base, type: "text", default: o.default ?? "" };
    case "toggle":
      if (o.default !== undefined && typeof o.default !== "boolean") return `option "${o.key}": "default" must be true or false`;
      return { ...base, type: "toggle", default: o.default ?? false };
    case "choices":
      if (o.default !== undefined) return `option "${o.key}": choices cannot have a "default"`;
      return { ...base, type: "choices" };
    default:
      return `option "${o.key}": "type" must be secret, text, toggle or choices`;
  }
}

export function isStringList(raw: unknown): raw is string[] {
  return Array.isArray(raw) && raw.every((item) => typeof item === "string");
}

/** Check the entries a widget supplies for a `choices` option. Throws if they can't be shown. */
export function parseChoices(raw: unknown): Choice[] {
  if (!Array.isArray(raw)) throw new Error("choices must be a list");
  return raw.map((c: Partial<Choice> | null) => {
    if (typeof c?.value !== "string" || typeof c.label !== "string") throw new Error("each choice needs a value and a label");
    return { value: c.value, label: c.label, ...(typeof c.group === "string" && { group: c.group }) };
  });
}

/** Validate the "options" list of a widget.json. */
export function parseOptions(raw: unknown): Result {
  if (raw === undefined) return { ok: true, options: [] };
  if (!Array.isArray(raw)) return { ok: false, error: '"options" must be a list' };
  const options: WidgetOption[] = [];
  for (const item of raw) {
    const option = parseOption(item);
    if (typeof option === "string") return { ok: false, error: option };
    if (options.some((o) => o.key === option.key)) return { ok: false, error: `option "${option.key}" is listed twice` };
    options.push(option);
  }
  return { ok: true, options };
}

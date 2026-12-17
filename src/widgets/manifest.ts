import { parseOptions, type WidgetOption } from "./options";

export interface WidgetManifest {
  /** Unique, lowercase, used in URLs and config. */
  id: string;
  name: string;
  version?: string;
  /** HTML file inside the widget folder. */
  entry: string;
  /** Width in columns of a 12-column grid (1-12). */
  width: number;
  /** Optional main-process data provider, relative to the widget folder. */
  main?: string;
  /** How often the provider runs, in seconds. */
  refreshSeconds: number;
  /** Options offered in the menu-bar menu and passed to the data provider. */
  options?: WidgetOption[];
}
export type ParseResult =
  | { ok: true; manifest: WidgetManifest }
  | { ok: false; error: string };
const ID = /^[a-z0-9][a-z0-9-]{0,40}$/;
/** Ids that would collide with the host's own URLs. */
const RESERVED_IDS = new Set(["sdk"]);
/** A path that stays inside the widget folder: relative, no `..`, no odd characters. */
export function isSafeRelative(p: unknown): p is string {
  if (typeof p !== "string" || p === "" || p.includes("\0") || p.includes("\\")) return false;
  if (p.startsWith("/")) return false;
  return !p.split("/").some((seg) => seg === ".." );
}
export function parseManifest(raw: unknown): ParseResult {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return { ok: false, error: "widget.json must be a JSON object" };
  }
  const m = raw as Record<string, unknown>;
  if (typeof m.id !== "string" || !ID.test(m.id)) {
    return { ok: false, error: '"id" must be lowercase letters, digits and dashes (max 41 chars)' };
  }
  if (RESERVED_IDS.has(m.id)) return { ok: false, error: `"${m.id}" is a reserved id` };
  if (typeof m.name !== "string" || m.name.trim() === "") {
    return { ok: false, error: '"name" is required' };
  }
  const entry = m.entry ?? "index.html";
  if (!isSafeRelative(entry)) return { ok: false, error: '"entry" must be a relative path inside the widget folder' };
  const width = m.width ?? 4;
  if (typeof width !== "number" || !Number.isInteger(width) || width < 1 || width > 12) {
    return { ok: false, error: '"width" must be a whole number from 1 to 12' };
  }
  if (m.main !== undefined && !isSafeRelative(m.main)) {
    return { ok: false, error: '"main" must be a relative path inside the widget folder' };
  }
  const refresh = m.refreshSeconds ?? 30;
  if (typeof refresh !== "number" || !(refresh >= 1)) {
    return { ok: false, error: '"refreshSeconds" must be a number of at least 1' };
  }
  const parsed = parseOptions(m.options);
  if (!parsed.ok) return { ok: false, error: parsed.error };
  if (parsed.options.length && m.main === undefined) {
    return { ok: false, error: '"options" need a "main" script to receive them' };
  }
  return {
    ok: true,
    manifest: {
      id: m.id,
      name: m.name,
      version: typeof m.version === "string" ? m.version : undefined,
      entry,
      width,
      main: m.main as string | undefined,
      refreshSeconds: refresh,
      options: parsed.options,
    },
  };
}

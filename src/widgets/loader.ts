import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { type ParseResult, parseManifest, type WidgetManifest } from "./manifest";
import { resolveWithin } from "./safePath";
export interface LoadedWidget {
  manifest: WidgetManifest;
  dir: string;
}
export interface WidgetError {
  dir: string;
  error: string;
}
/**
 * Find widgets in each root (a folder of widget folders). A later root wins over an
 * earlier one with the same id, so user widgets can override built-ins.
 * Problems are reported, never thrown: one bad widget must not stop the others.
 */
export function discoverWidgets(roots: string[]): { widgets: LoadedWidget[]; errors: WidgetError[] } {
  const byId = new Map<string, LoadedWidget>();
  const errors: WidgetError[] = [];
  for (const root of roots) {
    if (!existsSync(root)) continue;
    for (const name of readdirSync(root).sort()) {
      const dir = join(root, name);
      if (!statSync(dir).isDirectory()) continue;
      const file = join(dir, "widget.json");
      if (!existsSync(file)) continue;
      let parsed: ParseResult;
      try {
        parsed = parseManifest(JSON.parse(readFileSync(file, "utf8")));
      } catch (e) {
        errors.push({ dir, error: `widget.json is not valid JSON: ${(e as Error).message}` });
        continue;
      }
      if (!parsed.ok) { errors.push({ dir, error: parsed.error }); continue; }
      const { manifest } = parsed;
      const entry = resolveWithin(dir, manifest.entry);
      if (!entry || !existsSync(entry)) { errors.push({ dir, error: `entry "${manifest.entry}" not found` }); continue; }
      if (manifest.main) {
        const main = resolveWithin(dir, manifest.main);
        if (!main || !existsSync(main)) { errors.push({ dir, error: `main "${manifest.main}" not found` }); continue; }
      }
      byId.set(manifest.id, { manifest, dir });
    }
  }
  return { widgets: [...byId.values()], errors };
}

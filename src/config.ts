import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Config } from "./display";
const DEFAULT_CONFIG: Config = { display: { width: 960, height: 220 } };
/** Load heads-up.config.json from the project root; fall back to defaults. */
export function loadConfig(root: string): Config {
  try {
    const raw = readFileSync(join(root, "heads-up.config.json"), "utf8");
    return { ...DEFAULT_CONFIG, ...(JSON.parse(raw) as Partial<Config>) };
  } catch {
    return DEFAULT_CONFIG;
  }
}

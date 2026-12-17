import { isAbsolute, relative, resolve } from "node:path";
/** Resolve `rel` under `root`, or undefined if it would escape the folder. */
export function resolveWithin(root: string, rel: string): string | undefined {
  if (rel.includes("\0")) return undefined;
  const full = resolve(root, rel.replace(/^\/+/, ""));
  const back = relative(resolve(root), full);
  if (back === "" || back.startsWith("..") || isAbsolute(back)) return undefined;
  return full;
}

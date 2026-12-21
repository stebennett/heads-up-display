// Writes package.json for the copy of the app published to GitHub Packages, into the folder given.
// The repo's own package.json keeps its unscoped name, because Electron names the app's data folder
// after it; GitHub Packages needs a name scoped to the owner. Run by .github/workflows/release.yml.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const [dir] = process.argv.slice(2);
const owner = process.env.GITHUB_REPOSITORY_OWNER?.toLowerCase();
const repo = process.env.GITHUB_REPOSITORY;
if (!dir || !owner || !repo) {
  console.error("usage: GITHUB_REPOSITORY_OWNER=… GITHUB_REPOSITORY=… node scripts/release-package.mjs <dir>");
  process.exit(1);
}

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const src = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const pkg = {
  name: `@${owner}/${src.name}`,
  version: src.version,
  description: src.description,
  license: src.license,
  repository: { type: "git", url: `https://github.com/${repo}.git` },
  files: ["*.dmg", "README.md"],
  publishConfig: { registry: "https://npm.pkg.github.com" },
};
writeFileSync(join(dir, "package.json"), `${JSON.stringify(pkg, null, 2)}\n`);
console.log(`Wrote ${pkg.name}@${pkg.version} to ${dir}`);

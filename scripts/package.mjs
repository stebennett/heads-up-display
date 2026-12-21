// Builds out/heads-up-display-<version>-<arch>.dmg for this Mac. Run with `npm run package`.
import { packager } from "@electron/packager";
import { execFileSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(root, "out");
const NAME = "Heads-up display";
const SHIPPED = ["dist", "widgets", "heads-up.config.json", "package.json"];

const run = (command, args) => execFileSync(command, args, { stdio: ["ignore", "ignore", "inherit"] });

async function buildApp() {
  const [dir] = await packager({
    dir: root,
    out,
    overwrite: true,
    name: NAME,
    icon: join(root, "assets", "icon.icns"),
    appBundleId: "local.heads-up-display",
    appCategoryType: "public.app-category.productivity",
    asar: { unpack: "**/widgets/mac-calendar/bin/*" }, // macOS can't run a program from inside the archive
    ignore: (path) => path !== "" && !SHIPPED.includes(path.split("/")[1]),
    extendInfo: {
      LSUIElement: true, // menu-bar app: no Dock icon
      NSCalendarsFullAccessUsageDescription: "The Mac Calendar widget shows your upcoming events. It never changes them.",
    },
  });
  const app = join(dir, `${NAME}.app`);
  run("codesign", ["--force", "--deep", "--sign", "-", app]); // ad-hoc: Apple silicon won't run unsigned apps
  return app;
}

function buildDmg(app, dmg) {
  const staging = mkdtempSync(join(tmpdir(), "heads-up-dmg-"));
  try {
    cpSync(app, join(staging, basename(app)), { recursive: true, verbatimSymlinks: true });
    symlinkSync("/Applications", join(staging, "Applications"));
    run("diskutil", ["image", "create", "from", "--volumeName", NAME, "--format", "UDZO", staging, dmg]);
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }
}

const { version } = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const dmg = join(out, `heads-up-display-${version}-${process.arch}.dmg`);
buildDmg(await buildApp(), dmg);
console.log(`Built ${dmg}`);

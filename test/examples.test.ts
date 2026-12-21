import { cpSync, mkdtempSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { discoverWidgets } from "../src/widgets/loader";
// The widgets used in docs/WIDGETS.md must actually work, or the guide is lying.
const examples = join(__dirname, "..", "docs", "examples");
const builtins = join(__dirname, "..", "widgets");
describe("documented example widgets", () => {
  it("all validate", () => {
    const { widgets, errors } = discoverWidgets([examples]);
    expect(errors).toEqual([]);
    expect(widgets.map((w) => w.manifest.id)).toContain("site-status");
  });
  it("built-in widgets all validate", () => {
    const { widgets, errors } = discoverWidgets([builtins]);
    expect(errors).toEqual([]);
    expect(widgets.map((w) => w.manifest.id).sort()).toEqual(["claude-usage", "clock", "mac-calendar", "meetings", "todoist", "uptime"]);
  });
  it("site-status provider reports up, down and unreachable sites", async () => {
    const server = createServer((req, res) => {
      res.statusCode = req.url === "/broken" ? 500 : 200;
      res.end();
    });
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    const port = (server.address() as { port: number }).port;
    const dir = mkdtempSync(join(tmpdir(), "hud-example-"));
    cpSync(join(examples, "site-status"), dir, { recursive: true });
    writeFileSync(join(dir, "config.json"), JSON.stringify({ sites: [
      { name: "good", url: `http://127.0.0.1:${port}/` },
      { name: "broken", url: `http://127.0.0.1:${port}/broken` },
      { name: "gone", url: "http://127.0.0.1:1/" },
    ] }));
    try {
      const provider = createRequire(import.meta.url)(join(dir, "main.js"));
      const result = await provider.fetch({ widgetId: "site-status", dir });
      expect(result[0]).toMatchObject({ name: "good", ok: true, status: 200 });
      expect(result[1]).toMatchObject({ name: "broken", ok: false, status: 500 });
      expect(result[2]).toMatchObject({ name: "gone", ok: false, error: "unreachable" });
    } finally {
      server.close();
    }
  });
});

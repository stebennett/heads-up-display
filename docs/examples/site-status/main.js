// Runs in the app's main process every `refreshSeconds`. Network calls live here, not in
// index.html. `dir` is this widget's folder, so settings can sit next to the code.
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
module.exports = {
  async fetch({ dir }) {
    const { sites } = JSON.parse(readFileSync(join(dir, "config.json"), "utf8"));
    return Promise.all(
      sites.map(async (site) => {
        const started = Date.now();
        try {
          const res = await fetch(site.url, { method: "HEAD", signal: AbortSignal.timeout(5000) });
          return { name: site.name, ok: res.ok, status: res.status, ms: Date.now() - started };
        } catch (e) {
          return { name: site.name, ok: false, error: e.name === "TimeoutError" ? "timeout" : "unreachable" };
        }
      }),
    );
  },
};

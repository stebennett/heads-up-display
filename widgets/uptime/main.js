// Runs in the app's main process (Node) every refreshSeconds. Whatever fetch() returns
// is sent to the widget page. Keep secrets and network calls here, not in index.html.
const os = require("node:os");
module.exports = {
  async fetch() {
    return {
      uptimeSeconds: os.uptime(),
      load1: os.loadavg()[0],
      freeMemPct: Math.round((os.freemem() / os.totalmem()) * 100),
    };
  },
};

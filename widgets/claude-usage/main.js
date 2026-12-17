// Limits come from Claude Code's own `/usage` command, so this never handles the login itself.
// Open sessions come from `claude agents --json`.
// Token counts come from the transcripts Claude Code keeps on this Mac. See README.md.
const { execFile } = require("node:child_process");
const { readFileSync } = require("node:fs");
const { homedir, tmpdir } = require("node:os");
const { basename, join } = require("node:path");
const { promisify } = require("node:util");
const { createTokenCounter } = require("./tokens.js");
const run = promisify(execFile);
const LIMITS_EVERY = 120_000;
const USAGE_ARGS = [
  "-p", "/usage", "--output-format", "stream-json", "--verbose", "--no-session-persistence",
  "--settings", '{"disableAllHooks":true}', // a poll should not fire the user's session hooks
];
const LABELS = { session: "Session", weekly_all: "Week" };
function configPaths() {
  const custom = process.env.CLAUDE_CONFIG_DIR;
  return {
    account: join(custom || homedir(), ".claude.json"),
    transcripts: join(custom || join(homedir(), ".claude"), "projects"),
  };
}
function readAccount(file) {
  let account;
  try {
    account = JSON.parse(readFileSync(file, "utf8")).oauthAccount;
  } catch (e) {
    if (e.code !== "ENOENT") throw new Error("Cannot read the Claude Code account");
  }
  if (!account?.emailAddress) throw new Error("Not logged in to Claude Code");
  return { email: account.emailAddress, key: `${account.accountUuid}/${account.organizationUuid}/${account.emailAddress}` };
}
function parseLimits(stdout) {
  const report = stdout.split("\n").filter(Boolean).map((l) => JSON.parse(l)).find((m) => m.usage_report);
  return (report?.usage_report.rate_limits?.limits ?? []).map((l) => ({
    label: l.scope?.model?.display_name || LABELS[l.kind] || String(l.kind).replace(/_/g, " "),
    percent: l.percent,
    resetsAt: l.resets_at ? Date.parse(l.resets_at) : null,
  }));
}
async function claude(args) {
  // An app not started from a terminal has a minimal PATH, so add the usual install locations.
  const PATH = [process.env.PATH, join(homedir(), ".local/bin"), "/opt/homebrew/bin", "/usr/local/bin"].join(":");
  const running = run("claude", args, { cwd: tmpdir(), env: { ...process.env, PATH }, timeout: 30000 });
  running.child.stdin.end();
  return (await running).stdout;
}

async function readLimits() {
  let limits;
  try {
    limits = parseLimits(await claude(USAGE_ARGS));
  } catch (e) {
    throw new Error(e.code === "ENOENT" ? "Claude Code is not installed" : "Cannot get limits from Claude Code");
  }
  if (!limits.length) throw new Error("No plan limits reported for this login");
  return limits;
}
function sessionState({ state, status }) {
  if (state === "blocked" || status === "waiting") return "waiting";
  return state === "working" || status === "busy" ? "working" : "idle";
}

function parseSessions(stdout) {
  return JSON.parse(stdout).map((s) => ({
    name: s.name || basename(s.cwd || "") || "session",
    state: sessionState(s),
    live: s.pid !== undefined, // a blocked background session is listed even after its process exits
  }));
}

function createProvider(now = Date.now) {
  const countTokens = createTokenCounter();
  let last = { key: null };
  return {
    async fetch() {
      const paths = configPaths();
      const account = readAccount(paths.account);
      if (last.key !== account.key) last = { key: account.key, limits: [], at: null, error: "", triedAt: -Infinity };
      const refreshLimits = async () => {
        if (now() - last.triedAt < LIMITS_EVERY) return;
        last.triedAt = now();
        try {
          Object.assign(last, { limits: await readLimits(), at: now(), error: "" });
        } catch (e) {
          last.error = e.message;
        }
      };
      const [tokens, sessions] = await Promise.all([
        countTokens(paths.transcripts, new Date(now())),
        claude(["agents", "--json"]).then(parseSessions).catch(() => null),
        refreshLimits(),
      ]);
      return { account: account.email, limits: last.limits, limitsAt: last.at, limitsError: last.error, sessions, tokens };
    },
  };
}
module.exports = { ...createProvider(), createProvider, parseLimits, parseSessions };

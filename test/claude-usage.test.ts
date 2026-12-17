import { appendFileSync, chmodSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
const dir = join(__dirname, "..", "widgets", "claude-usage");
const load = createRequire(import.meta.url);
const { createProvider, parseLimits, parseSessions } = load(join(dir, "main.js"));
const { createTokenCounter } = load(join(dir, "tokens.js"));
const { buildView, compact, resetLabel, sessionsView } = load(join(dir, "view.js"));
const limit = (kind: string, percent: number, resets_at: string | null, model?: string) =>
  ({ kind, group: kind.split("_")[0], percent, resets_at, scope: model ? { model: { display_name: model }, surface: null } : null });
const output = (rate_limits: unknown) => [
  { type: "system", subtype: "init" },
  { type: "assistant", message: { content: [] }, usage_report: { session: {}, rate_limits } },
  { type: "result", subtype: "success" },
].map((o) => JSON.stringify(o)).join("\n") + "\n";
const USAGE = output({ limits: [
  limit("session", 28, "2026-12-17T10:40:00+00:00"),
  limit("weekly_all", 47, "2026-12-21T12:00:00+00:00"),
  limit("weekly_scoped", 0, null, "Fable"),
] });
const now = new Date(2026, 11, 17, 10, 30);
const line = (id: string, at: Date, output: number, extra = {}) => JSON.stringify({
  type: "assistant",
  timestamp: at.toISOString(),
  message: { id, usage: { input_tokens: 1, output_tokens: output, cache_read_input_tokens: 100, cache_creation_input_tokens: 10, ...extra } },
}) + "\n";
describe("claude usage limits", () => {
  it("reads every limit from the usage report", () => {
    expect(parseLimits(USAGE)).toEqual([
      { label: "Session", percent: 28, resetsAt: Date.UTC(2026, 11, 17, 10, 40) },
      { label: "Week", percent: 47, resetsAt: Date.UTC(2026, 11, 21, 12, 0) },
      { label: "Fable", percent: 0, resetsAt: null },
    ]);
  });
  it("finds none when the report has no plan limits", () => {
    expect(parseLimits(output(null))).toEqual([]);
    expect(parseLimits('{"type":"result"}\n')).toEqual([]);
  });
});
describe("claude sessions", () => {
  it("sorts sessions into working, waiting and idle", () => {
    const raw = [
      { name: "a", pid: 1, status: "busy" },
      { name: "b", pid: 2, status: "waiting", waitingFor: "permission prompt" },
      { name: "c", pid: 3, status: "idle" },
      { name: "d", pid: 4, state: "working", status: "idle" },
      { name: "e", state: "blocked" },
      { cwd: "/code/my-project", pid: 5, status: "busy" },
    ];
    expect(parseSessions(JSON.stringify(raw))).toEqual([
      { name: "a", state: "working", live: true },
      { name: "b", state: "waiting", live: true },
      { name: "c", state: "idle", live: true },
      { name: "d", state: "working", live: true },
      { name: "e", state: "waiting", live: false },
      { name: "my-project", state: "working", live: true },
    ]);
  });

  it("counts them and names those in progress, live ones needing you first", () => {
    const session = (name: string, state: string, live = true) => ({ name, state, live });
    expect(sessionsView([
      session("parked", "waiting", false), session("quiet", "idle"),
      session("busy", "working"), session("asking", "waiting"),
    ])).toEqual({
      summary: "1 working · 2 waiting · 1 idle",
      names: [{ name: "asking", state: "waiting" }, { name: "busy", state: "working" }],
      more: 1,
    });
    expect(sessionsView([])).toEqual({ summary: "none open", names: [], more: 0 });
    expect(sessionsView(null).summary).toBe("unavailable");
  });
});

describe("claude token counter", () => {
  let root: string;
  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "hud-claude-"));
    mkdirSync(join(root, "project", "session", "subagents"), { recursive: true });
  });
  it("splits today from the last 7 days and includes subagents", async () => {
    writeFileSync(join(root, "project", "a.jsonl"),
      line("today", new Date(2026, 11, 17, 0, 0), 5) +
      line("week", new Date(2026, 11, 11, 0, 0), 7) +
      line("old", new Date(2026, 11, 10, 23, 59), 1000));
    writeFileSync(join(root, "project", "session", "subagents", "b.jsonl"), line("sub", now, 3));
    const { today, week } = await createTokenCounter()(root, now);
    expect(today).toEqual({ input: 2, output: 8, cacheRead: 200, cacheWrite: 20 });
    expect(week).toEqual({ input: 3, output: 15, cacheRead: 300, cacheWrite: 30 });
  });
  it("counts a message once though it is logged once per content block", async () => {
    writeFileSync(join(root, "project", "a.jsonl"), line("m", now, 5) + line("m", now, 9));
    expect((await createTokenCounter()(root, now)).today.output).toBe(9);
  });
  it("picks up appended lines, waiting for half-written ones", async () => {
    const file = join(root, "project", "a.jsonl");
    const count = createTokenCounter();
    const second = line("two", now, 4);
    writeFileSync(file, line("one", now, 5) + second.slice(0, 60));
    expect((await count(root, now)).today.output).toBe(5);
    appendFileSync(file, second.slice(60));
    expect((await count(root, now)).today.output).toBe(9);
  });
  it("survives junk lines and a missing folder", async () => {
    writeFileSync(join(root, "project", "a.jsonl"), '{"type":"assistant" "usage" broken\n' + line("ok", now, 2));
    expect((await createTokenCounter()(root, now)).today.output).toBe(2);
    expect((await createTokenCounter()(join(root, "nope"), now)).week.output).toBe(0);
  });
});
describe("claude usage provider", () => {
  const saved = { PATH: process.env.PATH, CLAUDE_CONFIG_DIR: process.env.CLAUDE_CONFIG_DIR };
  let config: string;
  const fakeClaude = (body: string) => {
    writeFileSync(join(config, "claude"), `#!/bin/sh\n${body}\n`);
    chmodSync(join(config, "claude"), 0o755);
  };
  beforeEach(() => {
    config = mkdtempSync(join(tmpdir(), "hud-claude-"));
    process.env.CLAUDE_CONFIG_DIR = config;
    process.env.PATH = `${config}:${saved.PATH}`;
    writeFileSync(join(config, ".claude.json"), JSON.stringify({ oauthAccount: { emailAddress: "me@example.com" } }));
    writeFileSync(join(config, "usage.jsonl"), USAGE);
  });
  afterEach(() => {
    process.env.PATH = saved.PATH;
    if (saved.CLAUDE_CONFIG_DIR === undefined) delete process.env.CLAUDE_CONFIG_DIR;
    else process.env.CLAUDE_CONFIG_DIR = saved.CLAUDE_CONFIG_DIR;
  });
  it("reports the account and limits, and keeps the last limits after a failure", async () => {
    fakeClaude('cat "$CLAUDE_CONFIG_DIR/usage.jsonl"');
    let time = now.getTime();
    const provider = createProvider(() => time);
    const good = await provider.fetch();
    expect(good).toMatchObject({ account: "me@example.com", limitsError: "" });
    expect(good.limits).toHaveLength(3);
    fakeClaude("exit 1");
    time += 119_000;
    expect((await provider.fetch()).limitsError).toBe(""); // too soon to ask again
    time += 1000;
    const bad = await provider.fetch();
    expect(bad.limits).toEqual(good.limits);
    expect(bad.limitsAt).toBe(good.limitsAt);
    expect(bad.limitsError).toBe("Cannot get limits from Claude Code");
  });
  it("lists sessions on every run, and copes when it cannot", async () => {
    const provider = createProvider();
    fakeClaude(`echo '[{"name":"a","pid":1,"status":"busy"}]'`);
    expect((await provider.fetch()).sessions).toEqual([{ name: "a", state: "working", live: true }]);
    fakeClaude("echo '[]'");
    expect((await provider.fetch()).sessions).toEqual([]);
    fakeClaude("exit 1");
    expect((await provider.fetch()).sessions).toBeNull();
  });

  it("says when the account has no plan limits", async () => {
    fakeClaude(`echo '{"type":"result"}'`);
    expect((await createProvider().fetch()).limitsError).toBe("No plan limits reported for this login");
  });
  it("does not show one account's limits under another", async () => {
    fakeClaude('cat "$CLAUDE_CONFIG_DIR/usage.jsonl"');
    const provider = createProvider();
    await provider.fetch();
    writeFileSync(join(config, ".claude.json"), JSON.stringify({ oauthAccount: { emailAddress: "other@example.com" } }));
    fakeClaude("exit 1");
    expect((await provider.fetch()).limits).toEqual([]);
  });
  it("says when nobody is logged in", async () => {
    writeFileSync(join(config, ".claude.json"), "{}");
    await expect(createProvider().fetch()).rejects.toThrow("Not logged in to Claude Code");
  });
});
describe("claude usage view", () => {
  it("shortens token counts", () => {
    expect([0, 999, 1000, 12_345, 999_999, 1_250_000, 2_345_678_901].map(compact))
      .toEqual(["0", "999", "1.0K", "12K", "1.0M", "1.3M", "2.3B"]);
  });
  it("names the day for a reset that is not today", () => {
    expect(resetLabel(new Date(2026, 11, 17, 10, 40).getTime(), now)).toBe("10:40");
    expect(resetLabel(new Date(2026, 11, 21, 12, 0).getTime(), now)).toBe("Mon 12:00");
    expect(resetLabel(null, now)).toBe("");
  });
  it("flags high limits and totals the tokens", () => {
    const tokens = { input: 1, output: 2, cacheRead: 3000, cacheWrite: 4 };
    const v = buildView({
      account: "me@example.com",
      limits: [74, 75, 90].map((percent) => ({ label: "x", percent, resetsAt: null })),
      limitsAt: now.getTime(), limitsError: "", sessions: [], tokens: { today: tokens, week: tokens },
    }, now);
    expect(v.limits.map((l: { level: string }) => l.level)).toEqual(["", "warn", "high"]);
    expect(v.tokens[0]).toEqual(["Today", "3.0K", "1", "2", "3.0K"]);
    expect(v.tokens[1][0]).toBe("7 days");
    expect(v.status).toBe("");
  });
  it("dates the limits when they could not be refreshed", () => {
    const none = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };
    const base = { account: "a", limits: [], limitsError: "Oops", sessions: [], tokens: { today: none, week: none } };
    expect(buildView({ ...base, limitsAt: now.getTime() }, now).status).toBe("Oops (showing 10:30)");
    expect(buildView({ ...base, limitsAt: null }, now).status).toBe("Oops");
  });
});

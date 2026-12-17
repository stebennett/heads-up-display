import { createRequire } from "node:module";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const dir = join(__dirname, "..", "widgets", "todoist");
const load = createRequire(import.meta.url);
const provider = load(join(dir, "main.js"));
const { buildView, dueLabel } = load(join(dir, "view.js"));

describe("todoist provider", () => {
  const options = { apiToken: "test-token" };
  const request = vi.fn();
  const respond = (results: unknown[]) => request.mockResolvedValue(Response.json({ results, next_cursor: null }));
  beforeEach(() => {
    request.mockReset();
    vi.stubGlobal("fetch", request);
  });
  afterEach(() => vi.unstubAllGlobals());

  it("asks Todoist for the top tasks with the token", async () => {
    respond([]);
    expect(await provider.fetch({ options })).toEqual({ tasks: [] });
    const [url, sent] = request.mock.calls[0];
    expect(new URL(url).origin + new URL(url).pathname).toBe("https://api.todoist.com/api/v1/tasks/filter");
    expect(new URL(url).searchParams.get("query")).toBe("((##Work & /Now) | p1) & !assigned to: others");
    expect(sent.headers).toEqual({ Authorization: "Bearer test-token" });
  });

  it("puts the highest priority first, then the earliest date, undated last", async () => {
    respond([
      { content: "undated", priority: 3, due: null, deadline: null },
      { content: "low", priority: 1, due: { date: "2026-01-01" } },
      { content: "later", priority: 3, due: { date: "2026-12-18" } },
      { content: "deadline", priority: 3, due: null, deadline: { date: "2026-12-16" } },
      { content: "urgent", priority: 4, due: { date: "2026-12-31" } },
    ]);
    const { tasks } = await provider.fetch({ options });
    expect(tasks.map((t: { title: string }) => t.title)).toEqual(["urgent", "deadline", "later", "undated", "low"]);
    expect(tasks[0].priority).toBe(1);
  });

  it("drops register references and reads each kind of date as a local day", async () => {
    const utc = new Date(2026, 11, 17, 0, 30).toISOString().replace(".000", "");
    respond([
      { content: "CMT-0123: Call Sam", priority: 4, due: { date: "2026-12-17T09:00:00" } },
      { content: "DEC-0004 Pick a venue", priority: 3, due: { date: utc } },
    ]);
    expect((await provider.fetch({ options })).tasks).toEqual([
      { title: "Call Sam", priority: 1, date: "2026-12-17" },
      { title: "Pick a venue", priority: 2, date: "2026-12-17" },
    ]);
  });

  it("explains what went wrong without revealing the token", async () => {
    request.mockResolvedValue(new Response("", { status: 401 }));
    await expect(provider.fetch({ options })).rejects.toThrow("Todoist rejected the API token");
    request.mockResolvedValue(new Response("", { status: 500 }));
    await expect(provider.fetch({ options })).rejects.toThrow("Todoist error (HTTP 500)");
    request.mockRejectedValue(new Error("test-token"));
    await expect(provider.fetch({ options })).rejects.toThrow(/^Cannot reach Todoist$/);
  });

  it("asks for a token, and makes no request, when there is none", async () => {
    await expect(provider.fetch({ options: {} })).rejects.toThrow("Add your API token");
    expect(request).not.toHaveBeenCalled();
  });
});

describe("todoist view", () => {
  const now = new Date(2026, 11, 17, 10, 0).getTime();
  const task = (date: string | null) => ({ title: "t", priority: 2, date });

  it("labels due dates", () => {
    expect(dueLabel("2026-12-17", now)).toEqual({ text: "Today", level: "today" });
    expect(dueLabel("2026-12-16", now)).toEqual({ text: "16 Dec", level: "overdue" });
    expect(dueLabel("2026-12-18", now)).toEqual({ text: "18 Dec", level: "" });
    expect(dueLabel(null, now)).toEqual({ text: "", level: "" });
  });

  it("limits the rows but counts every task", () => {
    const v = buildView({ tasks: [task("2026-12-16"), task("2026-12-17"), task(null)] }, now, 2);
    expect(v.rows).toHaveLength(2);
    expect(v.summary).toBe("3 tasks · 1 late");
    expect(v.empty).toBe("");
    expect(buildView({ tasks: [task(null)] }, now, 2).summary).toBe("1 task");
  });

  it("says when there is nothing to do", () => {
    expect(buildView({ tasks: [] }, now, 4)).toEqual({ summary: "", rows: [], empty: "All clear" });
  });
});

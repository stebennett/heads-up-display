import { createRequire } from "node:module";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { startProviders, type Provider } from "../src/widgets/runner";

const load = createRequire(import.meta.url);
const dir = join(__dirname, "..", "widgets", "mac-calendar");
const { createProvider } = load(join(dir, "main.js"));
const { buildView } = load(join(dir, "view.js"));
const MIN = 60_000;
const now = new Date(2026, 11, 17, 9, 0).getTime();
const event = (subject: string, startsIn: number, extra = {}) =>
  ({ subject, color: "#ff0000", start: now + startsIn * MIN, end: now + (startsIn + 30) * MIN, allDay: false, cancelled: false, declined: false, ...extra });
const calendars = [{ id: "h", title: "Home", account: "iCloud" }, { id: "w", title: "Work", account: "Exchange" }];

describe("mac-calendar provider", () => {
  const fetch = (result: object, options = {}) => {
    const run = vi.fn(async (..._: unknown[]) => ({ access: true, calendars, events: [], ...result }));
    const setChoices = vi.fn();
    return { run, setChoices, data: createProvider(run).fetch({ dir: "/w", options, setChoices }) as Promise<{ meetings: { subject: string }[] }> };
  };

  it("asks for every calendar until some are chosen, then only for those", async () => {
    const all = fetch({});
    await all.data;
    expect(all.run).toHaveBeenCalledWith("/w", ["4"]);
    const some = fetch({}, { calendars: ["w"] });
    await some.data;
    expect(some.run).toHaveBeenCalledWith("/w", ["4", '["w"]']);
  });
  it("offers the calendars in the menu, grouped by account", async () => {
    const { data, setChoices } = fetch({});
    await data;
    expect(setChoices).toHaveBeenCalledWith("calendars", [
      { value: "w", label: "Work", group: "Exchange" }, { value: "h", label: "Home", group: "iCloud" },
    ]);
  });
  it("sorts events, and leaves out all-day, cancelled, declined and multi-day ones", async () => {
    const { data } = fetch({ events: [
      event("later", 60), event("", 10), event("all day", 0, { allDay: true }), event("off", 0, { cancelled: true }),
      event("no", 0, { declined: true }), event("freeze", 0, { end: now + 3 * 24 * 60 * MIN }),
    ] });
    expect((await data).meetings.map((m) => m.subject)).toEqual(["(no subject)", "later"]);
  });
  it("says what to do without access, or clears the widget when no calendar is chosen", async () => {
    await expect(fetch({ access: false }).data).rejects.toThrow("System Settings");
    const none = fetch({}, { calendars: ["gone"] });
    expect(await none.data).toEqual({ meetings: [], notice: expect.stringContaining("No calendar chosen") });
    expect(none.setChoices).toHaveBeenCalled();
  });
});

describe("mac-calendar view", () => {
  const meeting = (subject: string, startsIn: number) => event(subject, startsIn);
  it("shows the countdown, what is on now and what follows, with calendar colours", () => {
    const view = buildView([meeting("current", -10), meeting("next", 5), meeting("after", 90), meeting("last", 200)], now, 2);
    expect(view.next).toEqual({ countdown: "in 5m", when: "09:05", subject: "next", color: "#ff0000", soon: true });
    expect(view.rows).toEqual([
      { when: "Now", subject: "current", color: "#ff0000", note: "20m left", now: true },
      { when: "10:30", subject: "after", color: "#ff0000" },
    ]);
  });
  it("names the day when it is not today, and copes with nothing ahead", () => {
    expect(buildView([meeting("x", 26 * 60)], now, 3).next).toMatchObject({ countdown: "in 1d 2h", when: "Fri 11:00", soon: false });
    expect(buildView([], now, 3)).toEqual({ next: undefined, rows: [] });
  });
});

describe("setChoices", () => {
  const run = async (provider: Provider["fetch"]) => {
    const onChoices = vi.fn();
    const send = vi.fn();
    const manifest = { id: "w", name: "W", entry: "index.html", width: 3, main: "main.js", refreshSeconds: 60, options: [{ key: "feeds", label: "Feeds", type: "choices" as const }] };
    const stop = startProviders([{ dir: "/w", manifest }], { load: () => ({ fetch: provider }), resolve: () => "/w/main.js", send, onChoices });
    await vi.waitFor(() => expect(send).toHaveBeenCalled());
    stop();
    return { onChoices, message: send.mock.calls[0][1] };
  };
  it("passes valid entries on", async () => {
    const { onChoices } = await run(({ setChoices }) => setChoices("feeds", [{ value: "a", label: "A" }]));
    expect(onChoices).toHaveBeenCalledWith("w", "feeds", [{ value: "a", label: "A" }]);
  });
  it("reports an undeclared option or bad entries as the widget's error", async () => {
    expect((await run(({ setChoices }) => setChoices("nope", []))).message.error).toContain("not a choices option");
    expect((await run(({ setChoices }) => setChoices("feeds", [{ value: "a" } as never]))).message.error).toContain("label");
  });
});

import { mkdtempSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
const dir = join(__dirname, "..", "widgets", "meetings");
const load = createRequire(import.meta.url);
const provider = load(join(dir, "main.js"));
const { buildView, duration } = load(join(dir, "view.js"));
const MIN = 60_000;
describe("meetings provider", () => {
  let file: string;
  beforeEach(() => {
    file = join(mkdtempSync(join(tmpdir(), "hud-meetings-")), "calendar.json");
    process.env.HUD_CALENDAR_FILE = file;
  });
  afterEach(() => { delete process.env.HUD_CALENDAR_FILE; });
  const event = (subject: string, extra = {}) =>
    ({ subject, start: "2026-12-17T09:30:00", end: "2026-12-17T10:00:00", status: "accepted", ...extra });
  it("sorts meetings and reads times as local", async () => {
    writeFileSync(file, JSON.stringify([
      event("later", { start: "2026-12-17T11:00:00.0000000", end: "2026-12-17T12:00:00.0000000" }),
      event("first"),
    ]));
    const { meetings, updatedAt } = await provider.fetch();
    expect(meetings.map((m: { subject: string }) => m.subject)).toEqual(["first", "later"]);
    expect(meetings[0].start).toBe(new Date(2026, 11, 17, 9, 30).getTime());
    expect(meetings[1].start).toBe(new Date(2026, 11, 17, 11, 0).getTime());
    expect(Math.abs(Date.now() - updatedAt)).toBeLessThan(MIN);
  });
  it("leaves out all-day, multi-day, cancelled and declined events", async () => {
    writeFileSync(file, JSON.stringify([
      event("holiday", { is_all_day: true }),
      event("freeze", { end: "2027-01-04T09:00:00" }),
      event("off", { is_cancelled: true }),
      event("off too", { status: "cancelled" }),
      event("no", { status: "declined" }),
      event("yes"),
    ]));
    const { meetings } = await provider.fetch();
    expect(meetings.map((m: { subject: string }) => m.subject)).toEqual(["yes"]);
  });
  it("reads the file named in the Calendar file option, ahead of the environment", async () => {
    const other = join(mkdtempSync(join(tmpdir(), "hud-meetings-")), "onedrive.json");
    writeFileSync(file, JSON.stringify([event("env")]));
    writeFileSync(other, JSON.stringify([event("option")]));
    const { meetings } = await provider.fetch({ options: { file: ` ${other} ` } });
    expect(meetings.map((m: { subject: string }) => m.subject)).toEqual(["option"]);
    const blank = await provider.fetch({ options: { file: "" } });
    expect(blank.meetings.map((m: { subject: string }) => m.subject)).toEqual(["env"]);
  });
  it("expands ~ in the Calendar file option", async () => {
    await expect(provider.fetch({ options: { file: "~/no-such-folder/calendar.json" } })).rejects.toThrow("No calendar file yet");
  });
  it("explains a missing or broken feed", async () => {
    await expect(provider.fetch()).rejects.toThrow("No calendar file yet");
    writeFileSync(file, "[{");
    await expect(provider.fetch()).rejects.toThrow("not valid JSON");
    writeFileSync(file, "{}");
    await expect(provider.fetch()).rejects.toThrow("JSON array");
    writeFileSync(file, JSON.stringify([event("bad", { start: "soon" })]));
    await expect(provider.fetch()).rejects.toThrow("invalid time");
  });
});
describe("meetings view", () => {
  const now = new Date(2026, 11, 17, 10, 0).getTime();
  const meeting = (subject: string, from: number, to: number) =>
    ({ subject, start: now + from * MIN, end: now + to * MIN });
  const view = (meetings: unknown[], updatedAt = now) => buildView({ meetings, updatedAt }, now, 3);
  it("formats durations, rounding up", () => {
    expect(duration(1)).toBe("1m");
    expect(duration(25 * MIN)).toBe("25m");
    expect(duration(60 * MIN)).toBe("1h");
    expect(duration(59.5 * MIN)).toBe("1h");
    expect(duration(135 * MIN)).toBe("2h 15m");
    expect(duration(1440 * MIN)).toBe("1d");
    expect(duration((2 * 1440 + 180) * MIN)).toBe("2d 3h");
  });
  it("counts down to the next meeting while one is in progress", () => {
    const v = view([meeting("done", -60, 0), meeting("current", -10, 20), meeting("next", 25, 55), meeting("after", 60, 90)]);
    expect(v.next).toEqual({ countdown: "in 25m", when: "10:25", subject: "next", soon: false });
    expect(v.rows).toEqual([
      { when: "Now", subject: "current", note: "20m left", now: true },
      { when: "11:00", subject: "after" },
    ]);
  });
  it("treats a meeting starting this instant as in progress", () => {
    const v = view([meeting("go", 0, 30)]);
    expect(v.next).toBeUndefined();
    expect(v.rows[0].when).toBe("Now");
  });
  it("names the day for meetings that are not today and limits rows", () => {
    const v = view([1, 2, 3, 4, 5].map((d) => meeting("m" + d, d * 1440, d * 1440 + 30)));
    expect(v.next.when).toBe("Fri 10:00");
    expect(v.rows).toHaveLength(3);
  });
  it("highlights a meeting about to start", () => {
    expect(view([meeting("x", 5, 30)]).next.soon).toBe(true);
    expect(view([meeting("x", 6, 30)]).next.soon).toBe(false);
  });
  it("says when the calendar is out of date", () => {
    expect(view([], now - 120 * MIN).stale).toBe("");
    expect(view([], now - 180 * MIN).stale).toBe("Calendar last updated 3h ago");
  });
});

import { describe, expect, it } from "vitest";
// @ts-expect-error plain JavaScript, so it can run without a build
import { claudeArgs, dateRange, toFeed } from "../scripts/calendar-feed.mjs";

const TOOL = "mcp__claude_ai_Microsoft_365__outlook_calendar_search";
const ZONE = "Europe/London";
const range = dateRange(new Date(2026, 11, 30, 15, 0));
const at = (time: string, ianaTimeZone = ZONE) => ({ dateTime: `2026-12-30T${time}:00.0000000`, timeZone: "x", ianaTimeZone });
const event = (id: string, extra = {}) => ({
  id, subject: `Event ${id}`, start: at("09:00"), end: at("09:30"), isAllDay: false, isCancelled: false,
  calendarOwnerResponse: "accepted", attendees: ["someone@example.com"], ...extra,
});
/** One search and its result, as Claude Code's stream-json lines. */
const search = (id: string, items: object[] | string, { input = {}, is_error = false } = {}) =>
  [
    { type: "assistant", message: { content: [{ type: "tool_use", id, name: TOOL, input: { query: "*", ...range, ...input } }] } },
    {
      type: "user",
      message: {
        content: [{
          type: "tool_result", tool_use_id: id, is_error,
          content: typeof items === "string" ? items : items.map((i) => ({ type: "text", text: JSON.stringify(i) })),
        }],
      },
    },
  ].map((m) => JSON.stringify(m)).join("\n");

describe("calendar feed job", () => {
  it("covers today and the next four days, across a year end", () => {
    expect(range).toEqual({ afterDateTime: "2026-12-30T00:00:00", beforeDateTime: "2027-01-03T23:59:59" });
  });
  it("lets Claude use only the calendar search", () => {
    const args = claudeArgs(range);
    expect(args[args.indexOf("--permission-mode") + 1]).toBe("dontAsk");
    expect(args[args.indexOf("--allowedTools") + 1]).toBe(TOOL);
  });
  it("keeps only the fields the widget needs", () => {
    expect(toFeed(search("a", [event("1"), { totalResultCount: 1 }]), range, ZONE)).toEqual([{
      subject: "Event 1", start: "2026-12-30T09:00:00", end: "2026-12-30T09:30:00",
      is_all_day: false, is_cancelled: false, status: "accepted",
    }]);
  });
  it("joins pages and drops repeats", () => {
    const out = [
      search("a", [event("1"), event("2"), { nextOffset: 2, totalResultCount: 3 }]),
      search("b", [event("2"), event("3"), { totalResultCount: 3 }]),
    ].join("\n");
    expect(toFeed(out, range, ZONE).map((e: { subject: string }) => e.subject)).toEqual(["Event 1", "Event 2", "Event 3"]);
  });
  it("refuses an incomplete result", () => {
    expect(() => toFeed(search("a", [event("1"), { nextOffset: 1, totalResultCount: 2 }]), range, ZONE)).toThrow("Got 1 of 2");
    expect(() => toFeed(search("a", [event("1"), { nextOffset: 1 }]), range, ZONE)).toThrow("did not say how many");
  });
  it("ignores failed searches and ones for another range", () => {
    expect(() => toFeed(search("a", "denied", { is_error: true }), range, ZONE)).toThrow("No calendar search succeeded");
    const other = search("a", [event("1"), { totalResultCount: 1 }], { input: { beforeDateTime: "2026-12-31T00:00:00" } });
    expect(() => toFeed(other, range, ZONE)).toThrow("No calendar search succeeded");
  });
  it("gives an empty feed when there are no events", () => {
    expect(toFeed(search("a", `(${TOOL} completed with no output)`), range, ZONE)).toEqual([]);
  });
  it("marks cancelled events, by flag or subject", () => {
    const items = [event("1", { isCancelled: true }), event("2", { subject: "Canceled: Sync" }), event("3"), { totalResultCount: 3 }];
    expect(toFeed(search("a", items), range, ZONE).map((e: { is_cancelled: boolean }) => e.is_cancelled)).toEqual([true, true, false]);
  });
  it("marks UTC times and refuses other time zones", () => {
    const utc = event("1", { start: at("09:00", "UTC"), end: at("10:00", "UTC") });
    expect(toFeed(search("a", [utc, { totalResultCount: 1 }]), range, ZONE)[0].start).toBe("2026-12-30T09:00:00Z");
    const paris = event("1", { start: at("09:00", "Europe/Paris") });
    expect(() => toFeed(search("a", [paris, { totalResultCount: 1 }]), range, ZONE)).toThrow("Europe/Paris");
  });
});

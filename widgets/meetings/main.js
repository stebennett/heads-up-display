// Reads the calendar feed: a JSON file written by something else (see README.md).
// It holds private data, so it lives in the app's data folder, not in this repository.
const { readFileSync, statSync } = require("node:fs");
const { homedir } = require("node:os");
const { join } = require("node:path");
const DEFAULT_FEED = join(homedir(), "Library", "Application Support", "heads-up-display", "calendar.json");
const DAY = 24 * 60 * 60 * 1000;
/** The "Calendar file" option, then HUD_CALENDAR_FILE, then the app's data folder. A leading ~ is this user's home. */
function feedPath(options) {
  const chosen = ((options && options.file) || "").trim();
  if (!chosen) return process.env.HUD_CALENDAR_FILE || DEFAULT_FEED;
  return chosen === "~" || chosen.startsWith("~/") ? join(homedir(), chosen.slice(1)) : chosen;
}
function toMeeting(e) {
  // Times without an offset are local wall-clock times, which is how Date parses them.
  const start = Date.parse(e.start);
  const end = Date.parse(e.end);
  if (Number.isNaN(start) || Number.isNaN(end)) throw new Error("Calendar feed has a meeting with an invalid time");
  return { subject: String(e.subject || "(no subject)"), start, end };
}
module.exports = {
  async fetch({ options } = {}) {
    const file = feedPath(options);
    let text, updatedAt;
    try {
      text = readFileSync(file, "utf8");
      updatedAt = statSync(file).mtimeMs;
    } catch (e) {
      throw new Error(e.code === "ENOENT" ? "No calendar file yet: see the meetings widget's README" : `Cannot read calendar feed (${e.code})`);
    }
    let events;
    try {
      events = JSON.parse(text);
    } catch {
      throw new Error("Calendar feed is not valid JSON");
    }
    if (!Array.isArray(events)) throw new Error("Calendar feed must be a JSON array");
    const meetings = events
      .filter((e) => !e.is_all_day && !e.is_cancelled && e.status !== "cancelled" && e.status !== "declined")
      .map(toMeeting)
      .filter((m) => m.end - m.start < DAY) // multi-day blocks (a change freeze, leave) are not meetings
      .sort((a, b) => a.start - b.start);
    return { meetings, updatedAt };
  },
};

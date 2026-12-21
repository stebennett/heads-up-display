// Reads Mac Calendar through calendar-helper (Swift), because Electron has no calendar API.
const { execFile } = require("node:child_process");
const { join } = require("node:path");
const { promisify } = require("node:util");
const DAYS_AHEAD = 4;
const DAY = 24 * 60 * 60 * 1000;
const TIMEOUT = 5 * 60 * 1000; // long, because the first run waits for the user to answer macOS

async function runHelper(dir, args) {
  try {
    const { stdout } = await promisify(execFile)(join(dir, "bin", "calendar-helper"), args, { timeout: TIMEOUT, maxBuffer: 16 * 1024 * 1024 });
    return JSON.parse(stdout);
  } catch (e) {
    throw new Error(e.code === "ENOENT" ? "Calendar helper is missing: run npm run build" : "Cannot read Mac Calendar");
  }
}

function toMeetings(events) {
  return events
    .filter((e) => !e.allDay && !e.cancelled && !e.declined)
    .filter((e) => e.end - e.start < DAY) // multi-day blocks (a change freeze, leave) are not meetings
    .map(({ subject, start, end, color }) => ({ subject: subject || "(no subject)", start, end, color }))
    .sort((a, b) => a.start - b.start);
}

function createProvider(run = runHelper) {
  return {
    async fetch({ dir, options, setChoices }) {
      const chosen = options.calendars; // missing until the user chooses, which means all of them
      const result = await run(dir, [String(DAYS_AHEAD), ...(chosen ? [JSON.stringify(chosen)] : [])]);
      if (!result.access) throw new Error("No calendar access: allow it in System Settings > Privacy & Security > Calendars");
      setChoices("calendars", result.calendars
        .map((c) => ({ value: c.id, label: c.title, group: c.account }))
        .sort((a, b) => a.group.localeCompare(b.group) || a.label.localeCompare(b.label)));
      if (chosen && !result.calendars.some((c) => chosen.includes(c.id))) {
        return { meetings: [], notice: "No calendar chosen: heads-up menu-bar icon > Mac Calendar" };
      }
      return { meetings: toMeetings(result.events) };
    },
  };
}

module.exports = { ...createProvider(), createProvider };

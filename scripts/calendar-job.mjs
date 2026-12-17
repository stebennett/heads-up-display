// Installs or removes the launchd job that keeps the meetings widget's feed up to date.
// Usage: node scripts/calendar-job.mjs install | uninstall
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const LABEL = "local.heads-up-display.calendar";
const library = join(homedir(), "Library");
const plist = join(library, "LaunchAgents", `${LABEL}.plist`);
const script = join(library, "Application Support", "heads-up-display", "jobs", "calendar-feed.mjs");
const logFile = join(library, "Logs", "heads-up-display", "calendar-job.log");
const domain = `gui/${process.getuid()}`;
const WEEKDAYS = [1, 2, 3, 4, 5];
const HOURS = [7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18];
const MINUTE = 5;

function definition() {
  // launchd starts jobs with a minimal PATH, so name the places Node and Claude Code install to.
  const path = [join(homedir(), ".local/bin"), dirname(process.execPath), "/opt/homebrew/bin", "/usr/local/bin", "/usr/bin", "/bin"];
  return {
    Label: LABEL,
    ProgramArguments: ["/usr/bin/env", "node", script],
    EnvironmentVariables: { PATH: path.join(":") },
    StartCalendarInterval: WEEKDAYS.flatMap((Weekday) => HOURS.map((Hour) => ({ Weekday, Hour, Minute: MINUTE }))),
    RunAtLoad: true, // so the feed is fresh after a restart
    ProcessType: "Background",
    StandardOutPath: logFile,
    StandardErrorPath: logFile,
  };
}

function stop() {
  try {
    execFileSync("launchctl", ["bootout", `${domain}/${LABEL}`], { stdio: "ignore" });
  } catch {
    // not loaded
  }
}

function install() {
  for (const file of [plist, script, logFile]) mkdirSync(dirname(file), { recursive: true });
  copyFileSync(join(dirname(fileURLToPath(import.meta.url)), "calendar-feed.mjs"), script);
  stop();
  execFileSync("plutil", ["-convert", "xml1", "-o", plist, "-"], { input: JSON.stringify(definition()) });
  execFileSync("launchctl", ["bootstrap", domain, plist], { stdio: "inherit" });
  console.log(`Installed ${LABEL}: weekdays, hourly from 07:05 to 18:05, and at login.\nLog: ${logFile}`);
}

function uninstall() {
  stop();
  for (const file of [plist, script]) if (existsSync(file)) rmSync(file);
  console.log(`Removed ${LABEL}. The last feed and the log are left in place.`);
}

const command = { install, uninstall }[process.argv[2]];
if (!command) {
  console.error("Usage: node scripts/calendar-job.mjs install | uninstall");
  process.exit(1);
}
command();

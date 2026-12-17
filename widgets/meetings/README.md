# Meetings widget

Shows the time to your next meeting, what it is, any meeting in progress, and what follows.

It does not connect to Outlook itself. A scheduled job writes your calendar to a file and
the widget reads that file every 15 seconds. The countdown is worked out on the page, so it stays
live between job runs; a meeting added or moved in Outlook appears after the next run. If the file
is more than two hours old the widget says so.

`main.js` runs unsandboxed, like every data provider. It only reads the feed file.

## The feed

`~/Library/Application Support/heads-up-display/calendar.json` (set `HUD_CALENDAR_FILE` to use
another path). It is private data: keep it out of the repository.

```json
[
  {
    "subject": "Weekly sync",
    "start": "2026-12-17T09:30:00",
    "end": "2026-12-17T10:00:00",
    "is_all_day": false,
    "is_cancelled": false,
    "status": "accepted"
  }
]
```

Times without an offset are this Mac's local time. All-day, cancelled and declined events, and
anything lasting 24 hours or more, are not shown. An empty array means no meetings. Other fields are ignored, so the output of the penfold
`calendar-fetch` skill works unchanged.

## The scheduled job

```sh
npm run calendar-job -- install     # or uninstall
```

This sets up a macOS background job (a `launchd` agent) for your user. It runs on weekdays, hourly
from 07:05 to 18:05, and when you log in. If the Mac was asleep at a run time, it runs on waking.

You need Claude Code installed and logged in, with the Microsoft 365 connector signed in on the same
account. Each run uses a little of your Claude plan (one short conversation with the Haiku model).

- **What it does:** `scripts/calendar-feed.mjs` asks Claude Code to search today and the next four
  days, then builds the feed from the connector's raw results. Claude's own words are not used, so it
  cannot misquote a meeting.
- **Safety:** Claude may use only the calendar search, which is read-only. Everything else is refused,
  because invitations contain text written by other people.
- **If it fails:** it tries three times, a minute apart, and leaves the existing feed alone. It also
  refuses a result that has fewer events than Outlook says there are.
- **Log:** `~/Library/Logs/heads-up-display/calendar-job.log` has times and event counts, never
  meeting details.

The job runs a copy of the script in `~/Library/Application Support/heads-up-display/jobs/`, so it
doesn't depend on this repository. Install again after changing the script.

To run it now: `launchctl kickstart gui/$(id -u)/local.heads-up-display.calendar`

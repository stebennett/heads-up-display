# Meetings widget

Shows the time to your next meeting, what it is, any meeting in progress, and what follows.

It only reads a file, every 15 seconds. Something else has to write that file; this project does not
include anything that does. The countdown is worked out on the page, so it stays live between
updates. If the file is more than two hours old the widget says so.

To read the Mac Calendar app directly instead, use the [`mac-calendar`](../mac-calendar/README.md) widget.

`main.js` runs unsandboxed, like every data provider. It only reads the feed file.

## The feed

By default `~/Library/Application Support/heads-up-display/calendar.json`. To read a file somewhere
else, such as a OneDrive folder that Power Automate updates, set **Calendar file** in the menu-bar
menu (heads-up icon > Meetings) to its full path; a leading `~` means your home folder. Leave it empty
to use the default. The path is looked up in this order: the menu option, then the `HUD_CALENDAR_FILE`
environment variable, then the default. The feed is private data: keep it out of the repository.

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

Replace the file in one step (write to another name, then rename it), so the widget never reads half of it.

# Mac Calendar widget

Shows the time to your next event from the Mac Calendar app, what is on now, and what follows. The
coloured bar beside each event is its calendar's colour.

It is hidden until you add it: menu-bar icon → **Arrange widgets...**. The bar holds 12 columns, so
you will probably want it in place of `meetings`, which shows the same things from a file.

## Calendar access

macOS asks for access the first time the widget runs. Choose **Allow Full Access**: macOS has no
read-only choice, but the widget never adds or changes events. To change your answer, go to System
Settings > Privacy & Security > Calendars.

- The permission belongs to the whole app, not just this widget. With `npm start` it belongs to the
  terminal you ran it from.
- The app is not signed with an Apple developer certificate, so macOS may ask again after you install
  a new build.

## Choosing calendars

Menu-bar icon → **Mac Calendar** → **Calendars** lists every calendar in Mac Calendar by account.
**All** includes calendars you add later. Once you tick or untick one, only the ticked ones show.
Events from other calendars are not read.

Work calendars appear here after you add the account in System Settings > Internet Accounts.

## What it shows

Today and the next four days, checked every minute. All-day, cancelled and declined events, and
anything lasting 24 hours or more, are left out.

## How it works

Electron has no calendar API, so `calendar-helper.swift` reads the calendars and prints JSON for
`main.js`. `npm run build` compiles it into `bin/`, which needs Apple's command line tools
(`xcode-select --install`).

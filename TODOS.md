# TODOs

## Phase 1: Minimal app that locks to the bar

- [x] Electron + TypeScript project scaffolded
- [x] Display matching logic with unit tests
- [x] Window created frameless at the bar's bounds
- [x] Re-snaps on display add/remove/metrics change
- [x] `--list-displays` helper to discover Electron ids
- [x] Placeholder clock page
- [x] Verified on the real bar (window bounds 960x220@(2048,1692) on LC1012-23; fixed a 30px menu-bar offset)
- [x] Window sits above the macOS menu bar so it fills the whole bar (level `screen-saver`)
- [x] README up to date

## Phase 1b: Menu-bar icon and screen selection

- [x] Menu-bar (tray) icon
- [x] Menu lists Automatic + every connected screen (radio)
- [x] Selecting a screen moves the HUD immediately
- [x] Choice persisted; falls back to the bar if that screen disappears
- [x] Verified end-to-end with `--selftest` on the real displays
- [x] README up to date

## Phase 2a: Widget plugin mechanism

- [x] Widget manifest (`widget.json`) with validation and safe paths
- [x] Discovery from built-in and user folders; user widgets override built-ins; bad widgets reported, not fatal
- [x] Sandboxed iframe per widget, served over `hud-widget://` from its own folder only
- [x] Optional main-process data provider on a timer, with error isolation and no overlapping runs
- [x] Widget SDK (`HUD.onData`) and shared `base.css`
- [x] Ordering/hiding via config; 12-column width layout
- [x] Menu-bar items: Open widgets folder, Reload widgets
- [x] Built-in example widgets: `clock` (page only) and `uptime` (with provider)
- [x] Unit tests for the plugin core (44 tests total)
- [x] Verified in the real app with `--selftest` (iframes load, provider data arrives, sandbox isolates)
- [x] Widget authoring guide (`docs/WIDGETS.md`) and README up to date

## Phase 2c: Developer documentation for widgets

- [x] Full developer guide (`docs/WIDGETS.md`): quick start, anatomy, manifest/SDK/provider reference, sizing, debugging, security, limits, troubleshooting, share checklist
- [x] Worked example widget (`docs/examples/site-status`) with a test that runs its provider against a local server
- [x] Test that every built-in and example widget validates, so the docs' examples can't rot
- [x] `HUD_DEVTOOLS=1` switch for inspecting widget pages; `--selftest` also reports error cards
- [x] Commands and behaviour in the guide checked against the running app (quick-start widget, `--user-data-dir`, `npm start -- --selftest`, provider under plain `node`, error card)
- [x] README up to date

## Phase 2d: Widget options in the menu-bar menu

- [x] Widgets declare options (`secret`, `text`, `toggle`) in `widget.json`, validated with the manifest
- [x] Each widget with options gets a submenu in the menu-bar menu; small window for entering values
- [x] Values passed to `main.js`; changing one restarts only that widget's provider
- [x] Secrets encrypted on disk with `safeStorage`, and never sent to a page or the menu
- [x] Todoist token set through it
- [x] Unit tests, and checked end to end in the real app with a dummy token
- [x] Developer guide, design notes and README up to date

## Phase 2e: Layout panel

- [x] **Arrange widgets...** in the menu-bar menu opens a panel with a to-scale preview of the bar
- [x] Show or hide widgets, reorder them (drag or buttons) and set their widths
- [x] Layouts over 12 columns, or with nothing showing, cannot be applied
- [x] Applies at once and is remembered; widgets staying on the bar keep their data
- [x] **Use defaults** goes back to `heads-up.config.json`
- [x] Unit tests, and checked end to end in the real app
- [x] Developer guide, design notes and README up to date

## Phase 2b: Real data widgets (in progress)

Meetings (`widgets/meetings`):

- [x] Widget shows time to next meeting, meeting in progress and what follows, from a local calendar feed
- [x] Unit tests, and checked on the real bar with sample meetings
- [x] Feed format and scheduled-job prompt documented; README up to date
- [x] Verified with real Outlook meetings (multi-day blocks are left out as a result)
- [x] Outlook background job removed: the widget only reads a file, and `mac-calendar` reads the calendar directly

Mac Calendar (`widgets/mac-calendar`):

- [x] Widget shows the next event, what is on now and what follows, from the Mac Calendar app
- [x] Menu lists your calendars by account, to choose which to show (new `choices` option type, open to any widget)
- [x] Unit tests; menu and widget checked in the real app, and in a packaged copy, with made-up calendars
- [x] Widget README, developer guide and README up to date
- [ ] Calendar access allowed, and the widget checked against real calendars

Claude usage (`widgets/claude-usage`):

- [x] Widget shows percentage of each plan limit used, with reset times, for the logged-in account
- [x] Token counts for today and the last 7 days from local transcripts
- [x] Unit tests; token totals cross-checked against a separate count; checked in the real app on the bar
- [x] Sessions in progress: counts of working, waiting and idle, with names
- [x] Clock and system widgets narrowed so all four fit the 12 columns
- [x] README up to date

Todoist (`widgets/todoist`):

- [x] Widget shows the top tasks (Work / Now, plus any p1) by priority and date, from the Todoist API
- [x] Unit tests, and layout checked in the real app on the bar with real tasks
- [x] Room made on the bar: meetings narrowed to 3 columns, System hidden in the config
- [x] Token setup documented; README up to date
- [ ] API token added from the menu-bar icon, and the widget checked against the live API

Clock weather (`widgets/clock`):

- [x] "CLOCK" heading removed; date shortened to one line (`Mon 21 Dec`)
- [x] Weather under the date: icons labelled NOW and +1HR, current temperature and today's range, in °C
- [x] Provider calls OpenWeatherMap One Call API 4.0 (current, 1h and 1day timelines) in metric units
- [x] Condition ids mapped to SVG weather icons (day and night), with a fallback on the condition's `main`
- [x] Sunrise and sunset above the time, with icons, in the location's own time (a dash in polar day or night)
- [x] API key (secret) and location (place name or lat,lon) options in the menu-bar menu
- [x] Unit tests; every icon and the setup message checked at the real widget size; checked in the real app
- [x] Widget README, developer guide and README up to date
- [x] `just window` runs the bar in a floating window for development, leaving the screens alone
- [x] The floating window keeps its layout and widget options (keys included) in memory, apart from the real app's files
- [x] API key added from the menu-bar icon, and the widget checked against the live API

Not started: incidents, sprint, Slack mentions, as plugins using the mechanism above.

## Phase 3: Packaging and launch-at-login (in progress)

- [x] `npm run package` builds a `.dmg` for local testing
- [x] Packaged app checked: launched through macOS, widgets load with live data, panels work
- [x] README up to date
- [x] App icon
- [x] **Open at login** in the menu-bar menu, checked by registering and removing the login item in the packaged app
- [ ] Confirm the installed app opens after a real logout and login

## Phase 3b: CI and releases

- [x] Linter (Biome) with `npm run lint` and `just lint`; existing lint errors fixed
- [x] CI workflow: lint, type-check, test and DMG build on pull requests and pushes to `main`
- [x] Release workflow: `vX.Y.Z` tags check the version, run CI, create a GitHub release with the DMG and publish to GitHub Packages
- [x] Workflows checked with actionlint; publish staging checked with `npm pack --dry-run`
- [x] `just release` bumps the version and opens a release pull request; `just tag` pushes the tag (checked against a local test remote)
- [ ] First release run checked on GitHub (needs a tag after merge)
- [x] README up to date

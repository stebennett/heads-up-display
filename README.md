# Heads-up display

An Electron app that opens full-screen on a narrow 960x220 bar monitor positioned
under the main screens, ready to show key information through the day.

## Run

```sh
npm install          # also needs Apple's command line tools: xcode-select --install
npm start            # build and launch on the bar
npm run window       # development: build and launch in a floating window, leaving the screens alone
npm run displays     # list displays as Electron sees them (id, label, bounds)
npm test             # unit tests
npm run lint         # lint with Biome
npm run package      # build an installer in out/
```
If you have [just](https://github.com/casey/just), `just` lists the same jobs: `just build`, `just test`,
`just lint`, `just check` (lint, type-check and test), `just package` (checks first, then builds the installer),
`just window` (the bar in a floating window, for development) and `just release` / `just tag` (see
[CI and releases](#ci-and-releases)).

The floating window is the size of the bar in `heads-up.config.json` and can be moved like any window;
closing it quits. It doesn't move or cover any screen, and is kept apart from the real app: its
screen choice, widget layout and widget options (API keys included) are held in memory and forgotten
when it quits, so set keys again from its menu-bar icon each run.

## Install on this Mac

`npm run package` builds `out/heads-up-display-<version>-<arch>.dmg` for the kind of Mac it runs on.
Open it and drag **Heads-up display** to Applications. It has no Dock icon or window of its own:
look for its icon in the menu bar, and quit it from there. To start it with your Mac, tick
**Open at login** in the same menu.

- It shares its settings, layout and user widgets with `npm start`. Run one at a time, or two copies
  will sit on the bar.
- `heads-up.config.json` and the built-in widgets are fixed when you package. Use the menu-bar icon
  for the screen and layout; package again to pick up other changes.
- The app is signed only for local use, not notarised, so macOS will block a copy downloaded on
  another Mac. After installing a new build, macOS may ask for access to the Keychain item that
  protects saved secrets such as the Todoist token and OpenWeatherMap key.

## CI and releases

GitHub Actions runs lint, type-check and tests on Ubuntu, and builds the DMG on macOS, for every pull
request and every push to `main` (`.github/workflows/ci.yml`). Each run keeps the DMG as a `dmg` artifact
for 14 days.

`main` is protected: changes go in through pull requests, which merge once Lint, Test and Build pass
on a branch that is up to date with `main` and every review conversation is resolved. No approval is needed.
Nobody can force-push or delete `main`, admins included.

To release, in two steps, from an up-to-date `main` with no uncommitted changes:

```sh
just release minor   # or patch (the default), major, or an exact version such as 1.2.0
# review and merge the "Release vX.Y.Z" pull request it opens, then:
git switch main && git pull && just tag
```

`just release` runs lint, type-check and tests, bumps `version` in `package.json` and
`package-lock.json` on a `release/vX.Y.Z` branch, pushes it and opens a pull request (it needs the
[`gh`](https://cli.github.com) CLI). `just tag` tags `main` with that version and pushes the tag.

A tag of the form `vX.Y.Z` runs `.github/workflows/release.yml`: it checks the tag matches
`package.json`, runs the full CI, creates a GitHub release with the DMG attached and publishes
`@stebennett/heads-up-display` (the DMG and this README) to GitHub Packages. The DMG is built on an
Apple silicon runner, so it is for Apple silicon Macs.

## How it finds the bar

`heads-up.config.json` says which display to use:

```json
{ "display": { "width": 960, "height": 220 } }
```

Matching order: `id` (Electron's numeric id) → `label` → `width`x`height`
(either orientation). Run `npm run displays` to see the values. Electron does not
expose `displayplacer`'s persistent UUID, so size is the default match.

If the bar is not connected the app opens nothing (it never falls back to a main
screen) and re-snaps when the display appears, moves or changes. The window is
frameless and always-on-top at the `screen-saver` level (above the macOS menu bar,
so it fills the whole display), sized to the display bounds rather than using native
fullscreen, so it doesn't create a macOS Space.

## Choosing the screen

A small icon in the macOS menu bar lists **Automatic (the bar)** plus every connected
screen. Pick one and the HUD moves there immediately; the choice is remembered
(`settings.json` in the app's userData folder). If the chosen screen is unplugged the
HUD falls back to the bar. Because the HUD covers the menu bar of the screen it's on,
use the menu bar of another screen to change the selection.

`npm start -- --selftest` launches the real app, switches screens through the same
code path as the menu, prints where the window landed and quits.

## Widgets

The display is a row of widgets. Each widget is a folder with a `widget.json` manifest, an
`index.html` (shown in a sandboxed iframe) and an optional `main.js` data provider that runs
in the main process on a timer and pushes data to the page. Built-ins (`claude-usage`, `clock`, `mac-calendar`, `meetings`, `todoist`, `uptime`) are in
`widgets/`; add your own through the menu-bar icon → **Open widgets folder**, then
**Reload widgets**.

**Arrange widgets...** in the same menu opens a panel where you choose which widgets show, their
order and their widths, with a preview of the bar. Your layout is kept in `layout.json` in the app's
data folder. Until you apply one, or after **Use defaults**, `widgets.order` and `widgets.disabled`
in `heads-up.config.json` decide.

The built-in `meetings` widget shows the time to your next meeting and an outline of what follows.
It reads a local calendar file that you provide; see [its README](widgets/meetings/README.md) for the
format.

The built-in `mac-calendar` widget shows the same from the Mac Calendar app, for the calendars you tick
under **Mac Calendar** in the menu. It is hidden until you add it with **Arrange widgets...**, and macOS
then asks for calendar access. See [its README](widgets/mac-calendar/README.md).

The built-in `claude-usage` widget shows how much of your Claude plan limits you have used and your
token counts, plus the sessions in progress, for the account Claude Code is logged in to; see
[its README](widgets/claude-usage/README.md) for what each number covers.

The built-in `clock` widget shows the time, the date, sunrise and sunset, and the weather now and in an
hour with today's range, from OpenWeatherMap. Add your API key and location from the menu-bar icon: **Clock > Set
OpenWeatherMap API key…** and **Clock > Weather location…**. See [its README](widgets/clock/README.md).

The built-in `todoist` widget shows your top Todoist tasks from the Todoist API. Add your API
token from the menu-bar icon: **Todoist > Set API token...**. See [its README](widgets/todoist/README.md).

The bar holds 12 columns and the built-ins need 17, so `mac-calendar` and `uptime` (System) are hidden
in `heads-up.config.json` by default. Use **Arrange widgets...** to change what fits.

Widgets can add their own options to the menu-bar icon's menu (secrets, text, tick boxes and lists to choose from) by
listing them in `widget.json`. Secrets are stored encrypted. See
[Options in the menu-bar menu](docs/WIDGETS.md#options-in-the-menu-bar-menu).

**Writing a widget?** Start with the [widget developer guide](docs/WIDGETS.md): a five-minute
quick start, the manifest and SDK reference, a worked example
([`docs/examples/site-status`](docs/examples/site-status)), debugging tips
(`HUD_DEVTOOLS=1 npm start`, `npm start -- --selftest`) and the trust model.

## Layout

- `src/display.ts`: pure display-matching and target-resolution logic (tested)
- `src/menu.ts`: menu-bar menu model, including the entries widgets contribute (tested)
- `src/panelWindow.ts`: opens the small windows below
- `src/layoutPanel.ts`, `src/layoutPreload.ts`, `src/renderer/layout.html`: the layout panel
- `src/optionPrompt.ts`, `src/optionPreload.ts`, `src/renderer/option.html`: the window for entering an option
- `src/settings.ts`: persisted screen choice (tested)
- `src/main.ts`: window lifecycle, tray icon and display events
- `src/widgets/`: plugin core: manifest validation, discovery, layout, provider runner, options and their storage, saved layouts, path safety (tested)
- `src/widgetHost.ts`: Electron side of the plugin system: `hud-widget://` protocol, IPC, reload
- `src/preload.ts`: the small bridge the host page uses
- `src/widget-sdk/`: `sdk.js` and `base.css` offered to widgets
- `src/renderer/index.html`: host page that lays widgets out in a 12-column grid
- `widgets/`: built-in widgets
- `src/loginItem.ts`: the **Open at login** setting, which macOS stores
- `assets/`: the app icon, `icon.svg` and the `icon.icns` made from it by `npm run icon` (needs `rsvg-convert`)
- `scripts/build-calendar-helper.sh`: compiles the Mac Calendar widget's Swift helper, as part of `npm run build`
- `scripts/package.mjs`: builds the installer with `@electron/packager` and macOS's own tools
- `scripts/release.sh`, `scripts/tag-release.sh`: `just release` and `just tag`
- `scripts/release-package.mjs`: writes the package.json published to GitHub Packages on release
- `.github/workflows/`: CI (`ci.yml`) and release (`release.yml`); `biome.json` holds the lint rules
- `docs/WIDGETS.md`: widget developer guide; `docs/examples/`: tested example widgets;
  `docs/superpowers/specs/`: design notes

## Status

Phase 1 (minimal app), 1b (menu-bar screen picker), 2a (widget plugin mechanism) and 2c
(widget developer docs) complete.
Phase 2b (real data widgets) is in progress: the meetings, Claude usage, Todoist and clock weather
widgets are built; the Todoist token and OpenWeatherMap key need setting up.
Phase 3 (packaging) is built: local installer, app icon and **Open at login**.
Next: more data widgets. See `TODOS.md`.

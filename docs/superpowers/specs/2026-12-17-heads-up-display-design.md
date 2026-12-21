# Heads-up display: design

## Intent

A narrow 960x220 bar monitor sits under the two main screens. A small app should
open on it automatically, fill it, and later show key information for the day.

## Goals

- Launching the app always places it full-screen on the bar, never on a main screen.
- Re-snaps when displays are added, removed or rearranged; waits if the bar is absent.
- Portable: one Electron app, display match driven by `heads-up.config.json`.
- A menu-bar icon lets the user choose which screen shows the HUD (phase 1b).

## Non-goals (so far)

- Real data panels (calendar, Slack, Jira...). Placeholder clock only.
- Packaging as a `.app`, launch-at-login.

## Approaches considered

1. Chrome `--app` + `displayplacer` script: tiny, but window placement and fullscreen on macOS are unreliable.
2. **Electron (chosen by user)**: positions via the `screen` API, no Spaces, reacts to display events, room for a data layer.

## Decisions

- Match the bar by size (either orientation) with optional Electron `id`/`label` override. The `displayplacer` UUID isn't exposed by Electron.
- Frameless, always-on-top window sized to the display bounds (not native fullscreen), at the `screen-saver` level so it covers the macOS menu bar.
- If the bar isn't connected, show nothing rather than fall back to a main screen (my call).
- Menu-bar choice: "Automatic" (config match) or an explicit screen, persisted by id with label as fallback. If the chosen screen disappears, fall back to the bar.
- Open at login is off by default and stored by macOS, not by the app. It is offered only when the app runs from an Applications folder, so source and installer copies are never registered.
- Pure logic in `src/display.ts`, `src/menu.ts` and `src/settings.ts`, unit tested.

## Widget plugins (phase 2a)

- A widget is a folder: `widget.json` + `index.html` + optional `main.js`. Discovered from `widgets/` (built-in) and the userData `widgets/` folder (user wins on same id); reload from the menu bar, no rebuild.
- Page code is sandboxed (`<iframe sandbox="allow-scripts">`, served by a `hud-widget://` protocol that can only read that widget's own folder). Widgets get data only via `postMessage` from the host.
- Anything needing secrets or network goes in `main.js` (main process, on a timer, errors isolated per widget). `main.js` is trusted local code, not sandboxed; documented in `docs/WIDGETS.md`.
- Layout is a 12-column grid; order/disable via config. Both choices (12 columns, `main.js` unsandboxed) are my calls.
- Considered: renderer-only widgets that call APIs themselves (simple, but tokens would live in page code), and `<webview>`/BrowserView per widget (stronger isolation, much heavier). Iframes + provider split chosen.

## Widget options (phase 2d)

- Widgets declare options in `widget.json`; the app builds the menu entries, the entry window and the storage. Considered letting a widget's `main.js` build its own menu items: more flexible, but every widget would then repeat the prompting and storage, and secrets would be handled differently each time.
- Three types only (`secret`, `text`, `toggle`). Add more when a widget needs one.
- Secrets use Electron `safeStorage` (encrypted file, key in the Keychain) rather than one Keychain item per secret through the `security` tool, which would put the secret on a command line.
- Values go only to the widget's provider. Pages are not network-isolated, so they never get secrets.

## Layout panel (phase 2e)

- A window opened from the menu-bar menu, not editing on the bar itself: the bar hides the cursor, and its widgets are sandboxed iframes that would swallow drags.
- The layout is saved in the app's data folder rather than written back to `heads-up.config.json`, which is in the repository and supplies the defaults.
- One layout at a time. Considered several named layouts to switch between; left out until there is a need for a second one.
- Still a single row of 12 columns, so the panel only deals with order, width and visibility.

## Left to later

Data layer, launch-at-login, packaging, handling the reported 90-degree rotation if needed.

## Mac Calendar widget

- Sits alongside `meetings`, which reads a file. Hidden by default, so nobody is asked for calendar access before choosing the widget.
- Electron has no calendar API, so a small Swift program reads EventKit and prints JSON. It is given the chosen calendars, so events from the others are never read.
- `choices` options get their entries from the widget while it runs, because they can't be known in `widget.json`. Not having chosen is kept apart from choosing none: the first means all.

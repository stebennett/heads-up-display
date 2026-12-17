# Heads-up display

An Electron app that opens full-screen on a narrow 960x220 bar monitor positioned
under the main screens, ready to show key information through the day.

## Run

```sh
npm install
npm start            # build and launch on the bar
npm run displays     # list displays as Electron sees them (id, label, bounds)
npm test             # unit tests
```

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
in the main process on a timer and pushes data to the page. Built-ins (`clock`, `uptime`) are in
`widgets/`; add your own through the menu-bar icon → **Open widgets folder**, then
**Reload widgets**. Order and hide widgets with `widgets.order` / `widgets.disabled` in
`heads-up.config.json`.

See [docs/WIDGETS.md](docs/WIDGETS.md) for how to write one, including the trust model.

## Layout

- `src/display.ts`: pure display-matching and target-resolution logic (tested)
- `src/menu.ts`: menu-bar menu model (tested)
- `src/settings.ts`: persisted screen choice (tested)
- `src/main.ts`: window lifecycle, tray icon and display events
- `src/widgets/`: plugin core: manifest validation, discovery, layout, provider runner, path safety (tested)
- `src/widgetHost.ts`: Electron side of the plugin system: `hud-widget://` protocol, IPC, reload
- `src/preload.ts`: the small bridge the host page uses
- `src/widget-sdk/`: `sdk.js` and `base.css` offered to widgets
- `src/renderer/index.html`: host page that lays widgets out in a 12-column grid
- `widgets/`: built-in widgets
- `docs/`: widget authoring guide; `docs/superpowers/specs/`: design notes

## Status

Phase 1 (minimal app), 1b (menu-bar screen picker) and 2a (widget plugin mechanism) complete.
Next: real data widgets, packaging, launch-at-login. See `TODOS.md`.

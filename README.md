An Electron app that opens full-screen on a narrow 960x220 bar monitor positioned
under the main screens, ready to show key information through the day.
```sh
npm install
npm start            # build and launch on the bar
npm run displays     # list displays as Electron sees them (id, label, bounds)
npm test             # unit tests
```
`heads-up.config.json` says which display to use:
```json
{ "display": { "width": 960, "height": 220 } }
```
Matching order: `id` (Electron's numeric id) → `label` → `width`x`height`
(either orientation). Run `npm run displays` to see the values. Electron does not
expose `displayplacer`'s persistent UUID, so size is the default match.
If the bar is not connected the app opens nothing (it never falls back to a main
screen) and re-snaps when the display appears, moves or changes. The window is
frameless and always-on-top at the `screen-saver` level (above the macOS menu bar, so it fills the whole display), sized to the display bounds rather than using native
fullscreen, so it doesn't create a macOS Space.
- `src/display.ts`: pure display-matching logic (tested)
- `src/main.ts`: window lifecycle and display events
- `src/renderer/index.html`: placeholder page (clock + empty panel)
- `docs/superpowers/specs/`: design notes
Phase 1 (minimal app) complete. Next: data panels, packaging, launch-at-login.
See `TODOS.md`.

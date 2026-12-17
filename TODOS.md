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

## Phase 2: Data panels (not started)

## Phase 3: Packaging and launch-at-login (not started)

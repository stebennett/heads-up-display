A narrow 960x220 bar monitor sits under the two main screens. A small app should
open on it automatically, fill it, and later show key information for the day.
- Launching the app always places it full-screen on the bar, never on a main screen.
- Re-snaps when displays are added, removed or rearranged; waits if the bar is absent.
- Portable: one Electron app, display match driven by `heads-up.config.json`.
- Real data panels (calendar, Slack, Jira...). Placeholder clock only.
- Packaging as a `.app`, launch-at-login.
1. Chrome `--app` + `displayplacer` script: tiny, but window placement and fullscreen on macOS are unreliable.
2. **Electron (chosen by user)**: positions via the `screen` API, no Spaces, reacts to display events, room for a data layer.
- Match the bar by size (either orientation) with optional Electron `id`/`label` override. The `displayplacer` UUID isn't exposed by Electron.
- Frameless, always-on-top window sized to the display bounds (not native fullscreen).
- If the bar isn't connected, show nothing rather than fall back to a main screen (my call).
- Pure matching logic in `src/display.ts`, unit tested.
Data layer, launch-at-login, packaging, handling the reported 90-degree rotation if needed.

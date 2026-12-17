# Writing a widget

A widget is a folder. Drop it in the widgets folder (menu-bar icon → **Open widgets folder**),
then choose **Reload widgets**. No rebuild needed.

```
my-widget/
  widget.json     required: describes the widget
  index.html      required: what's drawn on the display
  main.js         optional: gathers data (runs in the app's main process)
```

Built-in widgets live in this repo's `widgets/` folder. A widget in your own folder with the
same `id` replaces the built-in one.

## widget.json

```json
{
  "id": "next-meeting",
  "name": "Next meeting",
  "version": "1.0.0",
  "width": 4,
  "entry": "index.html",
  "main": "main.js",
  "refreshSeconds": 60
}
```

| Field | Required | Default | Meaning |
|---|---|---|---|
| `id` | yes | | Lowercase letters, digits and dashes. Unique. `sdk` is reserved. |
| `name` | yes | | Human-readable name. |
| `version` | no | | Free text. |
| `entry` | no | `index.html` | HTML file to display, relative to the folder. |
| `width` | no | `4` | Columns of a 12-column grid (1-12). Three widgets of 4 fill the bar. |
| `main` | no | | Data provider script, relative to the folder. |
| `refreshSeconds` | no | `30` | How often `main.js` runs (at least 1). |

Paths must stay inside the widget folder. A widget with a bad manifest is skipped and shown as a
red card on the display (and logged); it never stops other widgets loading.

## index.html

Rendered in a sandboxed iframe. It can run its own scripts and load files from its own folder,
and nothing else: it cannot reach the app, Node, the host page or other widgets.

Two helpers are available from the host:

```html
<link rel="stylesheet" href="hud-widget://sdk/base.css">  <!-- shared dark theme + .title .big .muted .error -->
<script src="hud-widget://sdk/sdk.js"></script>           <!-- adds window.HUD -->
```

`HUD.onData((data, meta) => { ... })` is called each time `main.js` produces a value, and once
straight away with the latest value if one exists. When `main.js` fails, `meta.error` holds the
message instead of `data`. A widget with no `main.js` (like the clock) doesn't need the SDK.

The display is 960x220, so a 4-column widget is roughly 305x200 pixels.

## main.js

Runs in the app's main process every `refreshSeconds` (and once at start-up). Export a `fetch`
function; whatever it returns (JSON-serialisable) is sent to the page.

```js
module.exports = {
  async fetch({ widgetId, dir }) {
    const res = await fetch("https://example.com/api/next");   // network and secrets stay here
    return res.json();
  },
};
```

- A throw or rejection becomes `meta.error` on the page; the schedule carries on.
- A run is skipped while the previous one is still running, so slow calls don't pile up.
- Keep API tokens in `main.js` (or files it reads), never in `index.html`.

## Trust model

`index.html` is sandboxed. **`main.js` is not**: it is Node code running with your user's
permissions, like any program you install. Only install widgets you trust or have read.

## Ordering and hiding

In `heads-up.config.json`:

```json
{
  "widgets": {
    "order": ["next-meeting", "clock"],
    "disabled": ["uptime"]
  }
}
```

Widgets in `order` come first in that order; the rest follow alphabetically. A 12-column row
fills up and wraps, so keep the total width at 12 or less for a single-row bar.

## Try it

Copy `widgets/uptime` into your widgets folder under a new name, change its `id` and
`name`, edit `main.js`, then **Reload widgets**.

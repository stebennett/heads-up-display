# Widget developer guide

How to add a widget to the heads-up display. A widget is a folder; there is nothing to compile
and no app code to change.

- [Quick start](#quick-start) (five minutes)
- [Anatomy of a widget](#anatomy-of-a-widget)
- [widget.json reference](#widgetjson-reference)
- [The page: index.html](#the-page-indexhtml)
- [The SDK](#the-sdk)
- [The data provider: main.js](#the-data-provider-mainjs)
- [Options in the menu-bar menu](#options-in-the-menu-bar-menu)
- [Worked example: site-status](#worked-example-site-status)
- [Sizing and layout](#sizing-and-layout)
- [Developing and debugging](#developing-and-debugging)
- [Security and trust](#security-and-trust)
- [Limits](#limits)
- [Troubleshooting](#troubleshooting)
- [Checklist before you share a widget](#checklist-before-you-share-a-widget)

## Quick start

**1. Open the widgets folder.** Click the heads-up icon in the macOS menu bar and choose
**Open widgets folder**. (It is `~/Library/Application Support/heads-up-display/widgets`.)
If the display is covering that screen's menu bar, use the menu bar of another screen.

**2. Make a folder** called `hello` with two files.

`widget.json`

```json
{ "id": "hello", "name": "Hello", "width": 4 }
```

`index.html`

```html
<!DOCTYPE html>
<html>
<body style="color:#e8e8e8;font:28px -apple-system;margin:12px">Hello, bar</body>
</html>
```

**3. Choose Reload widgets** from the same menu. The widget appears on the display.

That is a complete, static widget. To make it show live data, add a [`main.js`](#the-data-provider-mainjs)
and read the data on the page with the [SDK](#the-sdk). The
[worked example](#worked-example-site-status) does exactly that.

## Anatomy of a widget

```
my-widget/
  widget.json     required   describes the widget
  index.html      required*  what is drawn (*or whatever "entry" names)
  main.js         optional   gathers data; runs in the app's main process
  ...             anything else the page needs: images, CSS, scripts, config.json
```

Two places are searched, in this order:

1. `widgets/` in this repository: the built-in widgets.
2. Your widgets folder (above).

If both contain a widget with the same `id`, **yours wins**. That is how you replace a built-in
widget without editing the repository.

Data flows one way:

```
main.js  --(fetch every refreshSeconds)-->  app  --(postMessage)-->  index.html  --> HUD.onData(...)
```

The page never talks to the app directly, and the app never runs code from the page.

## widget.json reference

```json
{
  "id": "site-status",
  "name": "Site status",
  "version": "1.0.0",
  "width": 4,
  "entry": "index.html",
  "main": "main.js",
  "refreshSeconds": 60
}
```

| Field | Required | Default | Rules |
|---|---|---|---|
| `id` | yes | | Lowercase letters, digits and dashes, starting with a letter or digit, up to 41 characters. Must be unique. `sdk` is reserved. |
| `name` | yes | | Non-empty text. Shown in error messages and as the iframe title. |
| `version` | no | | Free text. |
| `entry` | no | `index.html` | HTML file to show. Must exist. |
| `width` | no | `4` | Whole number 1-12: columns of the 12-column grid. See [Sizing](#sizing-and-layout). |
| `main` | no | | Data provider script. Must exist if given. |
| `refreshSeconds` | no | `30` | How often `main.js` runs. At least 1. Ignored without `main`. |
| `options` | no | | Settings offered in the menu-bar menu. Needs `main`. See [Options](#options-in-the-menu-bar-menu). |

`entry` and `main` must be relative paths that stay inside the widget folder: no leading `/`, no
`..`, no backslashes.

A widget whose manifest is invalid, or whose `entry` / `main` file is missing, is **skipped**: the
app logs `Widget not loaded (<folder>): <reason>` and shows a red card on the display with the same
reason. Other widgets are unaffected.

## The page: index.html

Your page is shown in a sandboxed iframe. It can run scripts, load files from its own folder
and draw. It cannot reach the app, Node, the host page or other widgets (see
[Security](#security-and-trust)).

Two helpers are served by the host. Both are optional:

```html
<link rel="stylesheet" href="hud-widget://sdk/base.css">  <!-- shared dark theme -->
<script src="hud-widget://sdk/sdk.js"></script>           <!-- adds window.HUD -->
```

Your own files are referenced with ordinary relative URLs (`<img src="logo.png">`,
`<script src="app.js">`).

`base.css` provides:

| | |
|---|---|
| Variables | `--fg` text, `--muted` secondary text, `--accent`, `--bad` errors |
| Page | transparent background, system font, no scrollbars, hidden cursor, 10px/12px padding |
| `.title` | small uppercase label for the top of the widget |
| `.big` | 56px light, tabular numbers: for the headline value |
| `.muted`, `.error` | secondary and error text |

The widget sits on a near-black card (`#0a0a0a`) with a thin border, so keep your own
background transparent.

Design for a glance across the room, not for clicking: use large text and few elements. The
cursor is hidden and nothing in the host expects interaction.

## The SDK

`hud-widget://sdk/sdk.js` defines one global, `HUD`.

### `HUD.onData(callback)`

Register a function to receive data from your `main.js`.

```js
HUD.onData(function (data, meta) {
  // data: whatever main.js returned (undefined if this update is an error)
  // meta: { source, type, data, error, at }
  //   meta.error  string, set when the provider failed (data is then undefined)
  //   meta.at     milliseconds since epoch when this update was produced
});
```

- Called once per provider run, success or failure.
- If an update already exists when you register (the page loaded after the first run), the callback
  is called straight away with the latest one, so you never miss the first value.
- You can register more than one callback.
- A widget **without** `main.js` never receives data and does not need the SDK (the built-in
  clock is like this).
- After a failure the previous data is *not* re-sent; keep showing the last good value if that is
  what you want, and show `meta.error` alongside it.

You can use plain `window.addEventListener("message", ...)` instead of the SDK. Updates are
`{ source: "hud", type: "data", data, error, at }` and you should ignore anything with a
different `source`.

## The data provider: main.js

`main.js` is a CommonJS module that exports an object with a `fetch` function.

```js
module.exports = {
  async fetch({ widgetId, dir, options, setChoices }) {
    return { hello: "world" };
  },
};
```

| | |
|---|---|
| Argument | `{ widgetId, dir, options, setChoices }`: your id, the absolute path of your widget folder, and the current values of your [options](#options-in-the-menu-bar-menu) (`{}` if you have none), and a function that supplies the entries of a `choices` option. |
| Return | Anything plain: objects, arrays, strings, numbers, booleans, `null`. No functions or class instances. Sync or `async`. |
| Throw / reject | Sent to the page as `meta.error` (the message). The schedule continues. |
| Runs | Once at start-up (and after **Reload widgets**), then every `refreshSeconds`. |
| Overlap | A run is skipped if the previous one has not finished, so a slow API cannot pile up requests. Add your own timeouts (`AbortSignal.timeout(5000)`) so a hung call eventually ends. |
| Environment | Node, in the app's main process. Global `fetch` is available. `require("node:fs")` etc. work. |
| Dependencies | Normal Node resolution from the widget folder: run `npm install` inside the widget folder to use packages. |
| Logging | `console.log` / `console.warn` go to the terminal the app was started from. |

Things worth knowing:

- Read settings and secrets here. Use [options](#options-in-the-menu-bar-menu) for anything the user
  should set, above all tokens; a `config.json` next to the script (via `dir`) suits longer settings.
  Do not put secrets in `index.html`.
- Editing `main.js` and choosing **Reload widgets** picks up the change. Files that `main.js`
  itself `require`s are cached until the app restarts.
- A `main.js` that does not export a `fetch` function is reported once and not scheduled.

## Options in the menu-bar menu

A widget can add its own entries to the menu of the heads-up icon in the macOS menu bar. List them
in `widget.json`; there is no code to write for the menu:

```json
{
  "id": "weather",
  "name": "Weather",
  "main": "main.js",
  "options": [
    { "key": "apiKey", "label": "API key", "type": "secret", "help": "From your account page." },
    { "key": "city", "label": "City", "type": "text", "default": "London" },
    { "key": "fahrenheit", "label": "Use Fahrenheit", "type": "toggle" }
  ]
}
```

The menu then has a **Weather** submenu, and `main.js` receives the values:

```js
async fetch({ options }) {
  if (!options.apiKey) throw new Error("Add your API key: heads-up menu-bar icon > Weather");
  // options.city is "London" and options.fahrenheit is false until the user changes them
}
```

| `type` | In the menu | Value in `main.js` |
|---|---|---|
| `secret` | **Set ...**, then **Change ...** and **Remove ...**. Opens a small window with a hidden field. | Text. Missing until set, so check for it. |
| `text` | The label and current value. Opens a small window; saving it empty goes back to the default. | Text (`default`, or `""`) |
| `toggle` | A tick box | `true` or `false` (`default`, or `false`) |
| `choices` | A submenu of tick boxes, with **All** at the top. Your `main.js` supplies the entries. | List of the ticked values. Missing until the user chooses, which means all. |

| Field | Required | Rules |
|---|---|---|
| `key` | yes | Letters and digits, starting with a lowercase letter. Unique within the widget. |
| `label` | yes | Shown in the menu and the window. |
| `type` | yes | `secret`, `text`, `toggle` or `choices`. |
| `help` | no | A sentence shown in the window, such as where to find a token. |
| `default` | no | Text for `text`, `true`/`false` for `toggle`. Not allowed for `secret` or `choices`. |

For a `choices` option, call `setChoices` from `fetch` with what there is to choose from. Entries with
the same `group` are listed together:

```js
async fetch({ options, setChoices }) {
  const feeds = await listFeeds();
  setChoices("feeds", feeds.map((f) => ({ value: f.id, label: f.name, group: f.account })));
  const chosen = feeds.filter((f) => !options.feeds || options.feeds.includes(f.id));
}
```

Call it on every run; the menu is rebuilt only when the entries change.

When the user changes an option, your provider restarts and runs at once, so the widget updates
straight away. Other widgets are not touched.

Values are kept in `widget-options.json` in the app's data folder, under your widget's `id`.
Secrets are encrypted with a key that macOS holds in the Keychain. They are given only to your
`main.js`, never to a page or the menu, unless your `main.js` returns them: don't. A widget in your
widgets folder that replaces a built-in one with the same `id` also receives that widget's options.

## Worked example: site-status

[`docs/examples/site-status/`](examples/site-status) shows the lot: a manifest, a provider that does
network calls with timeouts and reads its settings from the widget folder, and a page that renders
the result safely. It checks whether sites respond and how quickly.

`config.json`: the widget's own settings

```json
{ "sites": [ { "name": "Example", "url": "https://example.com" } ] }
```

`main.js`: runs in the main process

```js
const { readFileSync } = require("node:fs");
const { join } = require("node:path");

module.exports = {
  async fetch({ dir }) {
    const { sites } = JSON.parse(readFileSync(join(dir, "config.json"), "utf8"));
    return Promise.all(
      sites.map(async (site) => {
        const started = Date.now();
        try {
          const res = await fetch(site.url, { method: "HEAD", signal: AbortSignal.timeout(5000) });
          return { name: site.name, ok: res.ok, status: res.status, ms: Date.now() - started };
        } catch (e) {
          return { name: site.name, ok: false, error: e.name === "TimeoutError" ? "timeout" : "unreachable" };
        }
      }),
    );
  },
};
```

`index.html`: renders whatever `main.js` returned

```html
<link rel="stylesheet" href="hud-widget://sdk/base.css">
<script src="hud-widget://sdk/sdk.js"></script>
<div class="title">Site status</div>
<ul id="list"></ul>
<div id="err" class="error"></div>
<script>
  HUD.onData(function (sites, meta) {
    document.getElementById("err").textContent = meta.error || "";
    var list = document.getElementById("list");
    list.textContent = "";
    (sites || []).forEach(function (s) {
      var li = document.createElement("li");
      li.textContent = s.name + " " + (s.ok ? s.ms + " ms" : (s.error || "HTTP " + s.status));
      list.appendChild(li);
    });
  });
</script>
```

(The real file adds styling.) Note `textContent`, not `innerHTML`: data from outside should never
be inserted as markup.

To try it, copy the folder into your widgets folder, edit `config.json`, and choose
**Reload widgets**.

## Sizing and layout

The display is 960x220 points. The host page lays widgets out on a **12-column grid** with 10px
padding and 10px gaps, so each widget gets this many CSS pixels (height is about 200 for all):

| `width` | 1 | 2 | 3 | 4 | 6 | 8 | 12 |
|---|---|---|---|---|---|---|---|
| px wide | 69 | 148 | 228 | 307 | 465 | 623 | 940 |

- Make the widths in use add up to **12 or less**. The bar has room for one row; a thirteenth
  column wraps to a second row that will not fit.
- The screen is 2x (retina). Use 2x images, or SVG.
- Only system fonts are available unless you ship a font file in your folder.

The user decides which widgets show, their order and their widths with **Arrange widgets...** in the
menu-bar menu. It takes effect at once and nothing over 12 columns can be applied. The `width` in
your `widget.json` is the width the widget is designed for and starts with; the user can change it,
so check that your page copes with being a column or two narrower. A widget installed after a layout
was applied is added at the right-hand end; if that takes it past 12 columns, rearrange.

Until a layout is applied, `heads-up.config.json` (project root) sets the order and visibility:

```json
{
  "widgets": {
    "order": ["site-status", "clock"],
    "disabled": ["uptime"]
  }
}
```

Widgets named in `order` come first, in that order; the rest follow alphabetically; `disabled`
hides a widget. **This file is read at start-up, so restart the app after editing it.** (Reload
widgets re-reads the widget folders only.)

## Developing and debugging

| I want to... | Do this |
|---|---|
| See logs and load errors | Start the app from a terminal with `npm start`. Manifest errors, provider failures and your `console.log` calls print there. |
| Inspect a widget page | Run `HUD_DEVTOOLS=1 npm start`. A DevTools window opens for the host page; widget iframes appear in the Elements tree, and the Console's context selector lets you run code inside one. |
| Develop without touching my real widgets | `npm start -- --user-data-dir=/tmp/hud-dev`, then put widgets in `/tmp/hud-dev/widgets`. |
| Check everything loaded | `npm start -- --selftest` prints each widget loaded, what text each page shows, the provider data for `uptime`, and how many error cards were shown, then quits. It uses a temporary settings file so your saved screen choice is not changed. |
| Test a provider on its own | `node -e "require('./main.js').fetch({ widgetId: 'x', dir: __dirname }).then(console.log)"` from the widget folder. It is a plain module, so you can also unit test it. |
| Edit the page and see the change | Save, then **Reload widgets**. |

A good loop: write `main.js`, run it with the `node -e` line until the data looks right, then
build the page against that data.

## Security and trust

**The page is sandboxed.** It runs in an iframe with `sandbox="allow-scripts"`, served from a
`hud-widget://<id>/` address that can only read files inside that widget's own folder (requests
that try to escape it with `..` get a 404). It has no `require`, no `process`, none of the app's
bridge, and cannot touch the host page. We check this with `--selftest`, which probes each
page for those.

**The page is not network-isolated.** The sandbox protects the *app* from the widget, not the
internet from the widget: a page can still make network requests and load remote files. So never
put secrets in a page, and treat any widget you did not write as able to send out whatever data
it is shown.

**`main.js` is not sandboxed.** It is ordinary Node code running as you, with your files and
network. Installing a widget with a `main.js` is like installing a program. Read it first, and
only install widgets from people you trust.

## Limits

- No widget-to-widget messaging, and no way for a page to send data back to its `main.js`.
- Do not rely on `localStorage` or cookies in a page (it has no stable origin); keep state in
  `main.js`, for example in a file in `dir`.
- No scheduling finer than 1 second, and no push from a provider: data arrives when the timer fires.
- Layout is one row of columns on a fixed 12-column grid; no free positioning.
- Config changes (`heads-up.config.json`) need a restart; widget changes only need **Reload widgets**.

## Troubleshooting

| Symptom | Likely cause |
|---|---|
| Widget missing, red card on the display | Read the card or the terminal: invalid `widget.json`, a bad `id`, or a missing `entry` / `main` file. |
| Widget missing, no card | It is hidden: check **Arrange widgets...**; or the bar is already full; or the folder has no `widget.json`; or it is nested one level too deep (widgets must be directly inside the widgets folder). |
| My widget replaced a built-in one | It has the same `id` as the built-in. Intended, but rename yours if not. |
| Blank dark card | The page loaded but errored. Use `HUD_DEVTOOLS=1` and look at the Console. |
| `base.css` / `sdk.js` not loading | The URL must be exactly `hud-widget://sdk/base.css` or `hud-widget://sdk/sdk.js`; nothing else under `sdk` is served. |
| `HUD is not defined` | The SDK `<script>` is missing, or comes after the script that uses it. |
| Data never arrives | `main.js` does not export `fetch` (check the terminal), the run is hanging (add a timeout), or `main` is not set in `widget.json`. |
| Shows `meta.error` | `fetch` threw. The message is what your code threw. |
| Old data after an edit | Choose **Reload widgets**. If you changed a file that `main.js` requires, restart the app. |
| Widgets wrap or are squashed | The `width` values add up to more than 12. |
| Config change ignored | `heads-up.config.json` is only read at start-up, and a layout applied from **Arrange widgets...** takes the place of its `widgets` section (choose **Use defaults** there to go back). |

## Checklist before you share a widget

- [ ] `id` is unique and lowercase; `width` fits alongside the other widgets.
- [ ] The page handles `meta.error` and an empty first state (before any data arrives).
- [ ] Data from outside goes in with `textContent`, never `innerHTML`.
- [ ] Network calls in `main.js` have timeouts.
- [ ] No secrets in `index.html`, or in what `main.js` returns; tokens are `secret` options.
- [ ] The provider runs under plain `node` and returns plain data.
- [ ] Looks right at about 300x200 and readable from a distance.
- [ ] A short README in the widget folder says what it shows, what `config.json` / environment
      it needs, and that it contains a `main.js` that runs unsandboxed.

To contribute a built-in widget, put it in `widgets/` and add its `id` to the list in
`test/examples.test.ts`, which keeps built-ins honest.

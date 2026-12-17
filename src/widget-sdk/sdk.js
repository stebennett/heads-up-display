/* Heads-up display widget SDK. Include with:
 *   <script src="hud-widget://sdk/sdk.js"></script>
 * HUD.onData((data, meta) => ...) is called whenever the widget's main.js provider
 * produces a value (meta.error is set instead of data when it fails), and once
 * immediately with the latest value if one already exists. */
(function () {
  var handlers = [];
  var last = null;
  window.HUD = {
    onData: function (cb) {
      handlers.push(cb);
      if (last) cb(last.data, last);
    },
  };
  window.addEventListener("message", function (e) {
    var m = e.data;
    if (!m || m.source !== "hud" || m.type !== "data") return;
    last = m;
    handlers.forEach(function (cb) { cb(m.data, m); });
  });
})();

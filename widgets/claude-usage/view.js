// Works out what to show. Kept apart from the page so it can be tested.
(function (root) {
  function compact(n) {
    var units = [[1e9, "B"], [1e6, "M"], [1e3, "K"]];
    for (var i = 0; i < units.length; i++) {
      // 999,500 and up would round to 1000K, so it belongs to the next unit
      if (n >= units[i][0] * (i < 2 ? 0.9995 : 1)) {
        var v = n / units[i][0];
        return (v < 9.95 ? v.toFixed(1) : Math.round(v)) + units[i][1];
      }
    }
    return String(n);
  }
  function clock(ms) {
    return new Date(ms).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  }
  function resetLabel(ms, now) {
    if (!ms) return "";
    if (new Date(ms).toDateString() === new Date(now).toDateString()) return clock(ms);
    return new Date(ms).toLocaleDateString("en-GB", { weekday: "short" }) + " " + clock(ms);
  }
  function tokenRow(label, t) {
    var cached = t.cacheRead + t.cacheWrite;
    return [label].concat([t.input + t.output + cached, t.input, t.output, cached].map(compact));
  }
  function sessionsView(sessions) {
    if (!sessions) return { summary: "unavailable", names: [], more: 0 };
    var counts = ["working", "waiting", "idle"].map(function (state) {
      var n = sessions.filter(function (s) { return s.state === state; }).length;
      return n ? n + " " + state : "";
    }).filter(Boolean);
    function rank(s) { return s.state === "working" ? 1 : s.live ? 0 : 2; }
    var active = sessions.filter(function (s) { return s.state !== "idle"; })
      .sort(function (a, b) { return rank(a) - rank(b); });
    return {
      summary: counts.join(" · ") || "none open",
      names: active.slice(0, 2).map(function (s) { return { name: s.name, state: s.state }; }),
      more: Math.max(0, active.length - 2),
    };
  }
  function buildView(data, now) {
    var status = data.limitsError;
    if (status && data.limitsAt) status += " (showing " + clock(data.limitsAt) + ")";
    return {
      account: data.account,
      limits: data.limits.map(function (l) {
        return {
          label: l.label,
          percent: Math.round(l.percent),
          resets: resetLabel(l.resetsAt, now),
          level: l.percent >= 90 ? "high" : l.percent >= 75 ? "warn" : "",
        };
      }),
      tokens: [tokenRow("Today", data.tokens.today), tokenRow("7 days", data.tokens.week)],
      sessions: sessionsView(data.sessions),
      status: status,
    };
  }
  var api = { buildView: buildView, compact: compact, resetLabel: resetLabel, sessionsView: sessionsView };
  if (typeof module !== "undefined") module.exports = api;
  else root.ClaudeUsage = api;
})(this);

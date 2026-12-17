// Works out what to show at a given moment. Kept apart from the page so it can be tested.
(function (root) {
  var MINUTE = 60000;
  var STALE_AFTER = 120 * MINUTE;
  function duration(ms) {
    var mins = Math.ceil(ms / MINUTE); // round up, so it never reads 0m before the start
    var d = Math.floor(mins / 1440), h = Math.floor((mins % 1440) / 60), m = mins % 60;
    if (d) return d + "d" + (h ? " " + h + "h" : "");
    if (h) return h + "h" + (m ? " " + m + "m" : "");
    return m + "m";
  }
  function when(ms, now) {
    var t = new Date(ms);
    var time = t.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
    if (t.toDateString() === new Date(now).toDateString()) return time;
    return t.toLocaleDateString("en-GB", { weekday: "short" }) + " " + time;
  }
  function buildView(data, now, maxRows) {
    var current = data.meetings.filter(function (m) { return m.start <= now && m.end > now; });
    var upcoming = data.meetings.filter(function (m) { return m.start > now; });
    var next = upcoming[0];
    var rows = current.map(function (m) {
      return { when: "Now", subject: m.subject, note: duration(m.end - now) + " left", now: true };
    }).concat(upcoming.slice(1).map(function (m) {
      return { when: when(m.start, now), subject: m.subject };
    }));
    var age = now - data.updatedAt;
    return {
      next: next && {
        countdown: "in " + duration(next.start - now),
        when: when(next.start, now),
        subject: next.subject,
        soon: next.start - now <= 5 * MINUTE,
      },
      rows: rows.slice(0, maxRows),
      stale: age > STALE_AFTER ? "Calendar last updated " + duration(age) + " ago" : "",
    };
  }
  var api = { buildView: buildView, duration: duration };
  if (typeof module !== "undefined") module.exports = api;
  else root.Meetings = api;
})(this);

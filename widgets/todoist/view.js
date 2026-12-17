// Works out what to show at a given moment. Kept apart from the page so it can be tested.
(function (root) {
  function localDay(date) {
    var p = date.split("-").map(Number);
    return new Date(p[0], p[1] - 1, p[2]);
  }

  function dueLabel(date, now) {
    if (!date) return { text: "", level: "" };
    var day = localDay(date);
    var n = new Date(now);
    var today = new Date(n.getFullYear(), n.getMonth(), n.getDate());
    if (day.getTime() === today.getTime()) return { text: "Today", level: "today" };
    return {
      text: day.toLocaleDateString("en-GB", { day: "numeric", month: "short" }),
      level: day < today ? "overdue" : "",
    };
  }

  function buildView(data, now, maxRows) {
    var rows = data.tasks.map(function (t) {
      return { title: t.title, priority: t.priority, due: dueLabel(t.date, now) };
    });
    var overdue = rows.filter(function (r) { return r.due.level === "overdue"; }).length;
    return {
      summary: rows.length ? rows.length + (rows.length === 1 ? " task" : " tasks") + (overdue ? " · " + overdue + " late" : "") : "",
      rows: rows.slice(0, maxRows),
      empty: rows.length ? "" : "All clear",
    };
  }

  var api = { buildView: buildView, dueLabel: dueLabel };
  if (typeof module !== "undefined") module.exports = api;
  else root.Todoist = api;
})(this);

// Fetches the top tasks from the Todoist API. The API token is an option set from the menu-bar
// icon (see README.md) and is only ever sent to Todoist.
const TOP_TASKS = "((##Work & /Now) | p1) & !assigned to: others";
const URL_TASKS = "https://api.todoist.com/api/v1/tasks/filter?" + new URLSearchParams({ query: TOP_TASKS, limit: "200" });

/** The local day of a Todoist date: a plain day, a local time, or a UTC time ending in Z. */
function localDay(date) {
  if (!date) return null;
  if (!date.endsWith("Z")) return date.slice(0, 10);
  const d = new Date(date);
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, "0")).join("-");
}

function toTask(t) {
  return {
    // Register references (CMT-0123:) mean nothing at a glance and use up the space.
    title: t.content.replace(/^(CMT|DEC)-\d+:?\s+/, ""),
    priority: 5 - t.priority, // the API counts up to 4 for urgent; the apps call that p1
    date: localDay(t.due?.date || t.deadline?.date),
  };
}

function byImportance(a, b) {
  return a.priority - b.priority || (a.date || "9999").localeCompare(b.date || "9999");
}

module.exports = {
  async fetch({ options }) {
    const token = options.apiToken;
    if (!token) throw new Error("Add your API token: heads-up menu-bar icon > Todoist");
    let res;
    try {
      res = await fetch(URL_TASKS, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(10000) });
    } catch {
      throw new Error("Cannot reach Todoist");
    }
    if (res.status === 401 || res.status === 403) throw new Error("Todoist rejected the API token");
    if (!res.ok) throw new Error(`Todoist error (HTTP ${res.status})`);
    const { results } = await res.json();
    return { tasks: results.map(toTask).sort(byImportance) };
  },
};

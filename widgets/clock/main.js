// Fetches the weather now, in an hour, today's range and sunrise and sunset from OpenWeatherMap's One Call API 4.0.
// The API key and location are options set from the menu-bar icon; the key is only sent to
// OpenWeatherMap. Temperatures are asked for in Celsius (units=metric).
const API = "https://api.openweathermap.org";
const HOUR = 3600;
const DAY = 86400;
const LAT_LON = /^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/;

let place = null; // { query, lat, lon }: the location is looked up once, not on every refresh

async function get(path, params) {
  let res;
  try {
    res = await fetch(`${API}${path}?${new URLSearchParams(params)}`, { signal: AbortSignal.timeout(10000) });
  } catch {
    throw new Error("Cannot reach OpenWeatherMap");
  }
  if (res.status === 401) throw new Error("OpenWeatherMap rejected the API key (One Call needs its own subscription)");
  if (res.status === 429) throw new Error("OpenWeatherMap call limit reached");
  if (!res.ok) throw new Error(`OpenWeatherMap error (HTTP ${res.status})`);
  return res.json();
}

/** Latitude and longitude typed in as they are, or a place name such as "London,GB" looked up. */
async function locate(query, appid) {
  const m = LAT_LON.exec(query);
  if (m) return { query, lat: Number(m[1]), lon: Number(m[2]) };
  if (place?.query === query) return place;
  const [found] = await get("/geo/1.0/direct", { q: query, limit: "1", appid });
  if (!found) throw new Error(`Cannot find "${query}": try City,CountryCode`);
  place = { query, lat: found.lat, lon: found.lon };
  return place;
}

/** The condition of a record: the OpenWeatherMap id picks the icon, the icon code says day or night. */
function condition(record) {
  const w = record.weather?.[0] ?? {};
  return { id: w.id, main: w.main ?? "", description: w.description ?? "", night: /n$/.test(w.icon ?? "") };
}

function closest(records, t) {
  return records.reduce((best, r) => (Math.abs(r.dt - t) < Math.abs(best.dt - t) ? r : best));
}

/** Today's record by the location's own calendar, or the first one if the timeline has moved on. */
function today(days, now, offset) {
  const day = (t) => Math.floor((t + offset) / DAY);
  return days.find((d) => day(d.dt) === day(now)) ?? days[0];
}

module.exports = {
  async fetch({ options }) {
    const appid = options.apiKey;
    const location = String(options.location ?? "").trim();
    if (!appid) throw new Error("Add your API key: heads-up menu-bar icon > Clock");
    if (!location) throw new Error("Set a location: heads-up menu-bar icon > Clock");
    const { lat, lon } = await locate(location, appid);
    const params = { lat: String(lat), lon: String(lon), units: "metric", appid };
    const [current, hourly, daily] = await Promise.all([
      get("/data/4.0/onecall/current", params),
      get("/data/4.0/onecall/timeline/1h", params),
      get("/data/4.0/onecall/timeline/1day", params),
    ]);
    const now = current.data?.[0];
    if (!now || !hourly.data?.length || !daily.data?.length) throw new Error("OpenWeatherMap sent no forecast");
    const next = closest(hourly.data, now.dt + HOUR);
    const offset = current.timezone_offset ?? 0;
    const day = today(daily.data, now.dt, offset);
    return {
      now: { temp: now.temp, ...condition(now) },
      next: { temp: next.temp, ...condition(next) },
      low: day.temp.min,
      high: day.temp.max,
      // UTC times; absent in polar day or night. The offset shows them in the location's own time.
      sun: { rise: now.sunrise, set: now.sunset, offset },
    };
  },
};

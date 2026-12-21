import { createRequire } from "node:module";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const dir = join(__dirname, "..", "widgets", "clock");
const load = createRequire(import.meta.url);
const { iconKey, iconSvg, degrees, shortDate, buildWeather, buildSun, localTime, ICONS } = load(join(dir, "view.js"));

const NOW = 1_782_043_200; // a UTC timestamp; the location below is 1 hour ahead
const weather = (id: number, icon = "01d") => [{ id, main: "", description: `cond ${id}`, icon }];

function responses(path: string) {
  if (path.endsWith("/geo/1.0/direct")) return [{ name: "Berlin", lat: 52.52, lon: 13.4, country: "DE" }];
  if (path.endsWith("/onecall/current")) {
    return {
      timezone_offset: 3600,
      data: [{ dt: NOW, sunrise: NOW - 10_000, sunset: NOW + 20_000, temp: 6.6, weather: weather(500, "10d") }],
    };
  }
  if (path.endsWith("/timeline/1h")) {
    return {
      timezone_offset: 3600,
      data: [0, 1, 2].map((h) => ({ dt: NOW - 1200 + h * 3600, temp: 7 + h, weather: weather(800 + h, "02n") })),
    };
  }
  if (path.endsWith("/timeline/1day")) {
    return {
      timezone_offset: 3600,
      data: [
        { dt: NOW - 86400, temp: { min: -5, max: 0 }, weather: weather(600) },
        { dt: NOW + 3600, temp: { min: -0.4, max: 9.5 }, weather: weather(500) },
      ],
    };
  }
  throw new Error(`unexpected ${path}`);
}

describe("clock weather provider", () => {
  const request = vi.fn();
  let provider: { fetch: (ctx: { options: Record<string, string> }) => Promise<unknown> };
  beforeEach(() => {
    request.mockReset();
    request.mockImplementation(async (url: string) => Response.json(responses(new URL(url).pathname)));
    vi.stubGlobal("fetch", request);
    delete load.cache[load.resolve(join(dir, "main.js"))]; // forget the looked-up place
    provider = load(join(dir, "main.js"));
  });
  afterEach(() => vi.unstubAllGlobals());

  const urls = () => request.mock.calls.map(([u]) => new URL(u));

  it("looks the place up once, then asks One Call 4.0 for metric weather", async () => {
    const options = { apiKey: "test-key", location: "Berlin,DE" };
    const data = await provider.fetch({ options });
    await provider.fetch({ options });
    const [geo, ...calls] = urls();
    expect(geo.pathname).toBe("/geo/1.0/direct");
    expect(geo.searchParams.get("q")).toBe("Berlin,DE");
    expect(urls().filter((u) => u.pathname === "/geo/1.0/direct")).toHaveLength(1);
    expect(calls.map((u) => u.pathname).slice(0, 3).sort()).toEqual([
      "/data/4.0/onecall/current",
      "/data/4.0/onecall/timeline/1day",
      "/data/4.0/onecall/timeline/1h",
    ]);
    for (const u of calls) {
      expect(u.origin).toBe("https://api.openweathermap.org");
      expect(Object.fromEntries(u.searchParams)).toEqual({ lat: "52.52", lon: "13.4", units: "metric", appid: "test-key" });
    }
    expect(data).toEqual({
      now: { temp: 6.6, id: 500, main: "", description: "cond 500", night: false },
      next: { temp: 8, id: 801, main: "", description: "cond 801", night: true }, // the hour nearest now + 1h
      low: -0.4, // today by the location's calendar, not yesterday's record
      high: 9.5,
      sun: { rise: NOW - 10_000, set: NOW + 20_000, offset: 3600 },
    });
  });

  it("takes latitude,longitude as given without looking it up", async () => {
    await provider.fetch({ options: { apiKey: "k", location: " 51.51, -0.13 " } });
    expect(urls().some((u) => u.pathname.startsWith("/geo"))).toBe(false);
    expect(urls()[0].searchParams.get("lat")).toBe("51.51");
    expect(urls()[0].searchParams.get("lon")).toBe("-0.13");
  });

  it("asks for the key and location before calling anything", async () => {
    await expect(provider.fetch({ options: { location: "Paris" } })).rejects.toThrow(/Add your API key/);
    await expect(provider.fetch({ options: { apiKey: "k", location: " " } })).rejects.toThrow(/Set a location/);
    expect(request).not.toHaveBeenCalled();
  });

  it("explains what went wrong without revealing the key", async () => {
    const options = { apiKey: "test-key", location: "1,2" };
    request.mockResolvedValue(new Response("", { status: 401 }));
    await expect(provider.fetch({ options })).rejects.toThrow(/rejected the API key/);
    request.mockResolvedValue(new Response("", { status: 429 }));
    await expect(provider.fetch({ options })).rejects.toThrow("OpenWeatherMap call limit reached");
    request.mockResolvedValue(new Response("", { status: 500 }));
    await expect(provider.fetch({ options })).rejects.toThrow("OpenWeatherMap error (HTTP 500)");
    request.mockRejectedValue(new Error("test-key"));
    await expect(provider.fetch({ options })).rejects.toThrow(/^Cannot reach OpenWeatherMap$/);
    request.mockResolvedValue(Response.json([]));
    await expect(provider.fetch({ options: { apiKey: "k", location: "Nowhere" } })).rejects.toThrow('Cannot find "Nowhere"');
  });
});

describe("clock view", () => {
  it("maps each OpenWeatherMap condition group to an icon", () => {
    const key = (id: number, night = false) => iconKey({ id, night });
    expect([200, 232].map((id) => key(id))).toEqual(["thunder", "thunder"]);
    expect([300, 321].map((id) => key(id))).toEqual(["drizzle", "drizzle"]);
    expect([500, 504, 520, 531].map((id) => key(id))).toEqual(["rain", "rain", "rain", "rain"]);
    expect([511, 611, 616].map((id) => key(id))).toEqual(["sleet", "sleet", "sleet"]);
    expect([600, 622].map((id) => key(id))).toEqual(["snow", "snow"]);
    expect([701, 741, 761].map((id) => key(id))).toEqual(["fog", "fog", "fog"]);
    expect([771, 781].map((id) => key(id))).toEqual(["wind", "wind"]);
    expect([key(800), key(800, true)]).toEqual(["clear-day", "clear-night"]);
    expect([key(801), key(802, true)]).toEqual(["partly-day", "partly-night"]);
    expect([key(803), key(804)]).toEqual(["cloudy", "cloudy"]);
  });

  it("falls back on the condition's main text, then a cloud", () => {
    expect(iconKey({ main: "Snow" })).toBe("snow");
    expect(iconKey({ main: "Haze" })).toBe("fog");
    expect(iconKey({ main: "Something new" })).toBe("cloudy");
  });

  it("has a drawing for every icon it can choose", () => {
    const keys = [200, 300, 500, 511, 600, 701, 781, 800, 801, 804].flatMap((id) => [iconKey({ id }), iconKey({ id, night: true })]);
    for (const k of keys) expect(ICONS[k]).toBeDefined();
    expect(iconSvg("nonsense")).toBe(iconSvg("cloudy"));
  });

  it("shows whole degrees Celsius and the date in short form", () => {
    expect([degrees(6.6), degrees(-0.4), degrees(-2.5), degrees(12)]).toEqual(["7°", "0°", "-2°", "12°"]);
    expect(shortDate(new Date(2026, 11, 21, 9))).toBe("Mon 21 Dec");
    expect(shortDate(new Date(2027, 0, 3))).toBe("Sun 3 Jan");
  });

  it("shows sunrise and sunset in the location's own time, with a dash in polar day or night", () => {
    const rise = Date.UTC(2026, 11, 21, 7, 58) / 1000;
    const set = Date.UTC(2026, 11, 21, 15, 54) / 1000;
    expect(buildSun({ rise, set, offset: 0 })).toEqual({ rise: "07:58", set: "15:54" });
    expect(buildSun({ rise, set, offset: -5 * 3600 })).toEqual({ rise: "02:58", set: "10:54" });
    expect(buildSun({ rise, set, offset: 5.5 * 3600 })).toEqual({ rise: "13:28", set: "21:24" });
    expect(buildSun({ offset: 3600 })).toEqual({ rise: "–", set: "–" });
    expect(buildSun(undefined)).toBeNull();
    expect(localTime(Date.UTC(2026, 11, 21, 23, 30) / 1000, 3600)).toBe("00:30");
  });

  it("has drawings for sunrise and sunset", () => {
    expect(iconSvg("sunrise")).toContain("M16 15V4");
    expect(iconSvg("sunset")).toContain("M16 4v11");
  });

  it("builds the Now and +1hr slots and today's range", () => {
    const view = buildWeather({
      now: { temp: 6.6, id: 500, description: "light rain", night: false },
      next: { temp: 3.2, id: 800, description: "clear sky", night: true },
      low: -1.2,
      high: 9.5,
    });
    expect(view).toEqual({
      slots: [
        { label: "Now", icon: "rain", title: "light rain", temp: "7°" },
        { label: "+1hr", icon: "clear-night", title: "clear sky", temp: "3°" },
      ],
      range: "-1° – 10°",
    });
  });
});

// Works out what the clock shows: the date, and an icon and temperatures for the weather.
// Kept apart from the page so it can be tested.
(function (root) {
  /**
   * The icon for an OpenWeatherMap condition. Its id is grouped by kind (2xx thunderstorm,
   * 3xx drizzle, 5xx rain, 6xx snow, 7xx atmosphere, 800 clear, 80x clouds), which is
   * steadier than the description text; "main" ("Rain", "Snow"...) is the fallback.
   */
  function iconKey(c) {
    var id = Number(c.id);
    var sky = c.night ? "night" : "day";
    if (id >= 200 && id < 300) return "thunder";
    if (id >= 300 && id < 400) return "drizzle";
    if (id === 511 || (id >= 611 && id <= 616)) return "sleet"; // freezing rain, sleet, rain and snow
    if (id >= 500 && id < 600) return "rain";
    if (id >= 600 && id < 700) return "snow";
    if (id === 771 || id === 781) return "wind"; // squalls, tornado
    if (id >= 700 && id < 800) return "fog"; // mist, smoke, haze, dust, fog, sand, ash
    if (id === 800) return "clear-" + sky;
    if (id === 801 || id === 802) return "partly-" + sky;
    if (id === 803 || id === 804) return "cloudy";
    var byMain = { Thunderstorm: "thunder", Drizzle: "drizzle", Rain: "rain", Snow: "snow", Clear: "clear-" + sky, Clouds: "cloudy" };
    return byMain[c.main] || (/mist|fog|haze|smoke|dust|sand|ash/i.test(c.main || "") ? "fog" : "cloudy");
  }

  // Line icons on a 32-unit square, drawn in the text colour; sun yellow, rain and snow blue.
  var CLOUD = '<path class="cloud" d="M9 24h15a5 5 0 0 0 0-10a7 7 0 0 0-13.3 1.5A4.4 4.4 0 0 0 9 24z"/>';
  var HIGH_CLOUD = '<g transform="translate(0 -5)">' + CLOUD + "</g>";
  var SUN_RAYS = "M16 3v3M16 26v3M3 16h3M26 16h3M6.8 6.8l2.1 2.1M23.1 23.1l2.1 2.1M6.8 25.2l2.1-2.1M23.1 8.9l2.1-2.1";
  var MOON = "M24 20.5A9.5 9.5 0 0 1 11.5 8a9.5 9.5 0 1 0 12.5 12.5z";
  var ICONS = {
    "clear-day": '<g class="sun"><circle cx="16" cy="16" r="6"/><path d="' + SUN_RAYS + '"/></g>',
    "clear-night": '<path class="moon" d="' + MOON + '"/>',
    "partly-day": '<g class="sun" transform="translate(-4 -5) scale(.8)"><circle cx="16" cy="16" r="6"/><path d="' + SUN_RAYS + '"/></g>' + CLOUD,
    "partly-night": '<path class="moon" transform="translate(-3 -5) scale(.8)" d="' + MOON + '"/>' + CLOUD,
    cloudy: '<g transform="translate(0 -2)">' + CLOUD + "</g>",
    drizzle: HIGH_CLOUD + '<path class="wet" d="M11 23v2M16 25v2M21 23v2M13.5 28v1M18.5 28v1"/>',
    rain: HIGH_CLOUD + '<path class="wet" d="M11.5 22l-2 6M16.5 22l-2 7M21.5 22l-2 6"/>',
    sleet: HIGH_CLOUD + '<path class="wet" d="M11.5 22l-2 6M21.5 22l-2 6"/><g class="flake"><circle cx="15.5" cy="25" r="1.3"/><circle cx="14.5" cy="29" r="1.3"/></g>',
    snow: HIGH_CLOUD + '<g class="flake"><circle cx="11" cy="23.5" r="1.3"/><circle cx="16" cy="25.5" r="1.3"/><circle cx="21" cy="23.5" r="1.3"/><circle cx="13.5" cy="29" r="1.3"/><circle cx="18.5" cy="29" r="1.3"/></g>',
    thunder: HIGH_CLOUD + '<path class="bolt" d="M17 20l-4 5h5l-4 6"/>',
    fog: HIGH_CLOUD + '<path d="M6 23h20M8 27h16M11 31h10"/>',
    wind: '<path d="M3 11h17a3.5 3.5 0 1 0-3.5-3.5M3 17h23a3.5 3.5 0 1 1-3.5 3.5M3 23h12"/>',
    // Half a sun on the horizon, with an arrow for rising or setting.
    sunrise: '<path class="sun" d="M9 26a7 7 0 0 1 14 0M4.5 19.5l2.5 1.5M27.5 19.5l-2.5 1.5"/><path d="M3 26h26"/><path class="sun" d="M16 15V4M11.5 8.5L16 4l4.5 4.5"/>',
    sunset: '<path class="sun" d="M9 26a7 7 0 0 1 14 0M4.5 19.5l2.5 1.5M27.5 19.5l-2.5 1.5"/><path d="M3 26h26"/><path class="sun" d="M16 4v11M11.5 10.5L16 15l4.5-4.5"/>',
  };

  function iconSvg(key) {
    return '<svg viewBox="0 0 32 32" aria-hidden="true">' + (ICONS[key] || ICONS.cloudy) + "</svg>";
  }

  /** A whole-degree Celsius temperature, never "-0°". */
  function degrees(t) {
    var n = Math.round(t);
    return (n === 0 ? 0 : n) + "°";
  }

  /** A UTC time as "07:58" in the location's own time, or a dash when there is none (polar day or night). */
  function localTime(t, offset) {
    if (typeof t !== "number") return "–";
    var d = new Date((t + (offset || 0)) * 1000);
    return String(d.getUTCHours()).padStart(2, "0") + ":" + String(d.getUTCMinutes()).padStart(2, "0");
  }

  /** Sunrise and sunset to show above the time, or null until the weather has been fetched. */
  function buildSun(sun) {
    if (!sun) return null;
    return { rise: localTime(sun.rise, sun.offset), set: localTime(sun.set, sun.offset) };
  }

  /** "Mon 21 Dec": short enough to sit on one line under the time. */
  function shortDate(d) {
    return d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" }).replace(",", "");
  }

  function buildWeather(data) {
    function slot(label, c) {
      return { label: label, icon: iconKey(c), title: c.description, temp: degrees(c.temp) };
    }
    return {
      slots: [slot("Now", data.now), slot("+1hr", data.next)],
      range: degrees(data.low) + " – " + degrees(data.high),
    };
  }

  var api = { iconKey: iconKey, iconSvg: iconSvg, degrees: degrees, shortDate: shortDate, buildWeather: buildWeather, buildSun: buildSun, localTime: localTime, ICONS: ICONS };
  if (typeof module !== "undefined") module.exports = api;
  else root.ClockView = api;
})(this);

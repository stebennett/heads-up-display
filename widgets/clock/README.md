# Clock

The time, the date (`Mon 21 Dec`) and the weather: an icon and temperature for **Now** and for
**+1hr**, and today's low and high, all in °C. A small line above the time gives today's sunrise and
sunset at the location.

## Setting up the weather

The weather comes from OpenWeatherMap's [One Call API 4.0](https://openweathermap.org/api/one-call-4?collection=one_call).

1. Make an account at openweathermap.org and subscribe to the **One Call API** (1,000 calls a day are
   free). Copy your key from the **API keys** tab of your account.
2. Menu-bar icon > **Clock > Set OpenWeatherMap API key…**. The key is stored encrypted and only sent
   to OpenWeatherMap.
3. Menu-bar icon > **Clock > Weather location…**: a place such as `London,GB` (city, then
   [country code](https://en.wikipedia.org/wiki/ISO_3166-1_alpha-2); US places can add a state,
   `Portland,OR,US`), or `latitude,longitude` such as `51.51,-0.13`.

Until both are set the clock shows the time and date with a note saying what is missing.

## How it works

`main.js` runs every 10 minutes. A place name is looked up once with the
[Geocoding API](https://openweathermap.org/api/geocoding-api) (`/geo/1.0/direct`); coordinates are used
as typed. It then calls, with `units=metric`:

| Shown as | Endpoint | Field used |
|---|---|---|
| Now | `/data/4.0/onecall/current` | `data[0].temp`, `data[0].weather[0]` |
| +1hr | `/data/4.0/onecall/timeline/1h` | the record whose `dt` is nearest now + 1 hour |
| Sunrise, sunset | `/data/4.0/onecall/current` | `data[0].sunrise`, `data[0].sunset` (UTC), shown in the location's time with `timezone_offset`; a dash in polar day or night, when they are absent |
| Low – high | `/data/4.0/onecall/timeline/1day` | today's record (by the location's `timezone_offset`): `temp.min`, `temp.max` |

That is 3 calls a run, about 430 a day. After a failed run the last good weather stays on screen for up
to an hour.

## Icons

`view.js` picks an icon from the condition `id` OpenWeatherMap returns rather than its free-text
description, as the ids are grouped by kind ([condition codes](https://openweathermap.org/weather-conditions)):

| Condition ids | Icon |
|---|---|
| 2xx thunderstorm | cloud with lightning |
| 3xx drizzle | cloud with short drops |
| 5xx rain (but 511) | cloud with rain |
| 511 freezing rain, 611–616 sleet, rain and snow | cloud with rain and snow |
| 6xx snow | cloud with snow |
| 701–762 mist, smoke, haze, dust, fog, sand, ash | cloud with fog lines |
| 771 squalls, 781 tornado | wind |
| 800 clear | sun, or moon at night |
| 801–802 few or scattered clouds | sun or moon behind a cloud |
| 803–804 broken or overcast clouds | cloud |

Day or night comes from the `d`/`n` ending of the condition's `icon` code. An unknown id falls back on
the condition's `main` word (`Rain`, `Snow`…), then on a cloud. The icons are SVG drawn in the page,
because widget pages can't load images from the internet. Hover an icon for OpenWeatherMap's description.

# Astrological Calendar data

| File | Contents |
|---|---|
| `events.json.gz` | Ingresses, aspects, lunar phases and stations, December 2026 to December 2027, UTC and Pacific time |
| `quarter_hour.json.gz` | Geocentric apparent longitudes and speeds of the Sun through Pluto every 15 minutes, December 2026 to December 2027 |
| `solar.json` | Sunrise and sunset at Berkeley, California (37.8715° N, 122.2730° W), 30 November 2026 to 1 January 2028 |
| `natal_charts.json` | The 13 council officers' natal charts: tropical, Placidus, true node |
| `roster.json` | The officers, with sign and birth date from the ICC Zodiac Register |

Computed with the Swiss Ephemeris 2.10.03 (Astrodienst AG, https://www.astro.com/swisseph/) and its ephemeris files semo_18.se1 and sepl_18.se1. The first three files come from OrdoDesk v0.9's AstroCalendar. The natal charts use the birth dates of `public/personnel/biographies/roster_with_zodiac.json`, the hometowns of `public/personnel/registry/Agent Registry.json`, city-center coordinates, and the birth times assigned in OrdoDesk v0.9.

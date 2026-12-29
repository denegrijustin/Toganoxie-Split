# Architecture proposal

Status: **proposed, waiting for approval.**

```
NOAA buckets / NOMADS ──> Python processor (small server) ──> R2 (value tiles, run lists)
                                                                  │
api.weather.gov, SPC ───────────> Cloudflare Worker (typed API, cache) ──> Web app (PWA) ──> iOS later
```

## Decisions

| Topic | Proposal | Why |
|---|---|---|
| Web | React, Vite, TypeScript, MapLibre GL, PWA | As you asked. The map stays outside React so panel updates never cause map stutter |
| Map tiles | **Values, not pictures.** Each pixel stores the number and the phone's GPU colors it | One download gives color, tap-to-read, swipe, difference and color-blind palettes. Proven in the prototype |
| Processor | Python on one small server in AWS us-east-1 | It must run every few minutes and hold a grid in memory (Workers cap at 128 MB). NOAA's main buckets are there |
| Point charts | A second copy of each run arranged by place | A meteogram becomes one small read. The prototype downloads up to 45 images, which is too slow on 4G |
| Basemap | US extract stored in our R2, plus Census city names | No third-party outage. The free tiles omit Kansas City at regional zoom |
| Alerts | Worker joins alerts to zone shapes and simplifies them | NOAA's shape service took 3 to 12 s |
| Search | Census place list on the device | Instant, free, private |
| Contract | One OpenAPI file generates TypeScript now and Swift later | Web and iOS share the backend |
| Help text | Written rules filled from on-screen values | It can only describe what is displayed. An AI version is question 3 |

API: `/v1/point`, `/v1/alerts`, `/v1/layers`, `/v1/runs`, `/v1/tiles/{model}/{run}/{var}/{hour}/{z}/{x}/{y}`, `/v1/series`. Every response carries `source`, `run`, `validTime`, `fetchedAt` and `status` (`ok`, `delayed`, `missing`).

A run is published only when complete. If a newer run is late, the last good one stays up with its age.

## Other sources you raised

| Source | What it is | Recommendation |
|---|---|---|
| Open-Meteo Maps and server | Open-source map and weather server. Publishes 8 of our 10 models as map-ready files (not RAP or REFS). | **Use as a design reference and to cross-check our numbers.** Not as the data source: that breaks "NOAA directly", and the free API is non-commercial. The map code is GPL-2.0 and the server AGPL-3.0, which would put sharing duties on our code and complicate an App Store release |
| NASA POWER | Historical and climate data. On December 29 its newest value was December 25 | Not for the live map. Possible later for "warmer than normal" |
| OpenWeatherMap | Commercial service, needs a key and attribution | Not used. It is not NOAA, and its forecast is its own blend |
| Reddit r/networking thread | "Network weather map" means a chart of internet traffic | Not relevant. I could not open the thread, so this is from its title |

## Monthly cost estimate

Prices were read from Cloudflare and AWS on December 29, 2026. Volumes are estimates.

| Item | Phase 1 (no models) | All models, small audience | All models, 10,000 daily users |
|---|---|---|---|
| Cloudflare Workers | $5 | $5 | about $20 |
| R2 storage and requests | $0 to 1 | $1 to 4 | $5 to 15 |
| Processing server | $12 (2 CPU, 2 GB) | $24 to 84 (2 CPU, 4 GB to 4 CPU, 16 GB) | $84 |
| **Total** | **about $18** | **about $30 to 95** | **about $110 to 120** |

Basis:

- About 53,000 fields a day across all ten models, using means and spreads for ensembles. At the measured 1.1 MB per field, that is about 60 GB a day in.
- The sample took 0.055 s of processing per field at reduced size. I assume 0.5 s at full size, or about 7.5 CPU-hours a day.
- About 27 GB a day out, kept for 2 days. The server plan's transfer allowance is not verified.
- Storing every ensemble member would multiply processing several times. See question 5.
- NOAA data is free. An Apple developer account is extra in Phase 6.

## Risks

1. NOMADS moves in January 2027 and its new limits are unknown. It is the only HGEFS source.
2. Speed on a real mid-range phone is not measured yet.
3. NBM percentiles arrive about 7.6 h after the run. Easy mode should use NBM core spread and ensembles for confidence, and percentiles only when fresh.

## Questions

1. **Audience:** private, free to the public, or commercial?
2. **Server and budget:** is one small AWS server at $24 to $84 a month acceptable?
3. **Help Me Understand:** written rules only, or an AI model too (adds cost and a key, and needs checks against invention)?
4. **Coverage:** lower 48 first, or Alaska, Hawaii and Puerto Rico from the start?
5. **Ensembles:** mean and spread, or every member?

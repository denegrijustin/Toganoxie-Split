# Architecture proposal

Status: **owner's answers recorded December 29, 2026. Phase 1 is waiting for approval.**

## Owner's answers

| Question | Answer |
|---|---|
| Audience | Free and public |
| Processing server | No paid server. A computer the owner has, from Phase 2 |
| Cloudflare | Free plan only |
| Help Me Understand | AI model, at most $10 a month, then written rules |
| Coverage | Lower 48 first for model and radar layers |
| Ensembles | Every member |

## What that changes

```
Phase 1:  NOAA (forecast, alerts, radar, outlooks) ──> the phone directly
          Cloudflare static files ──> app, basemap, zone shapes, place list

Phase 2:  NOAA buckets / NOMADS ──> owner's computer (Python) ──> R2 ──> the phone
Phase 4:  the phone ──> one small Worker (holds the AI key, enforces the cap)
```

1. **The phone asks NOAA directly wherever NOAA allows it.** The free Workers plan stops at 100,000 requests a day and 10 ms of CPU per request, and the national alert list is 3.9 MB. Static files are free and unlimited, so almost everything is a static file.
2. **Phase 1 radar uses NOAA's ready-made images, recolored on the phone** with a color-blind-safe palette. To be proven early in Phase 1.
3. **Use a separate Cloudflare account.** Free limits are shared by everything in one account, so a busy storm day could otherwise affect elskatemm.com.
4. **The owner's computer only makes outgoing connections.** It uploads finished files with a key that can write to one bucket. Nothing on the home network is opened. If it is off, model maps show their age and then a clear "not updating" message. The NWS forecast, alerts and radar keep working.
5. **Fewer, bigger files in R2.** The free tier is 10 GB stored and 1 million writes a month. One file per run and variable, read in pieces, replaces thousands of tiles. Old runs are deleted quickly. The full design below would exceed both limits.

6. **Refresh is a button, not a background task.** One tap checks every source the app uses, loads anything newer, and otherwise says "No new data" with the latest time. For models it will list each one's newest processed run. The owner's computer still has to watch for new runs, or be told to by the button, which Phase 2 must decide. Official alerts are the exception: they are checked automatically while the app is open.

## Ensemble members and home internet

Measured on one GEFS member file: temperature, wind, gust, rain and CAPE take 3.6 MB per time step.

| Plan for GEFS alone (31 members, 81 steps to 10 days) | Download |
|---|---|
| All four runs a day | about 37 GB a day, 1.1 TB a month |
| One run a day | about 9 GB a day, 0.3 TB a month |

AIGEFS would be of similar size. Many home plans cap at around 1 TB a month. Proposal: show every member as lines on the chart for a tapped place, and map the average and spread. Start with one or two runs a day. Decide in Phase 3 from measurements on the real computer.

## Still needed from the owner

- Before Phase 2: which computer (system, processor, memory, free disk), whether it can stay on, and the internet plan's speed and data cap.
- Before any preview: a separate Cloudflare account.
- Before Phase 4: which AI model, and a key stored only as a Worker secret.

## Decisions

Items changed by the answers above are marked.

| Topic | Proposal | Why |
|---|---|---|
| Web | React, Vite, TypeScript, MapLibre GL, PWA | As you asked. The map stays outside React so panel updates never cause map stutter |
| Map tiles | **Values, not pictures.** Each pixel stores the number and the phone's GPU colors it | One download gives color, tap-to-read, swipe, difference and color-blind palettes. Proven in the prototype |
| Processor | **Changed:** Python on the owner's computer, from Phase 2 | It must run every few minutes and hold a grid in memory, which a Worker cannot |
| Point charts | A second copy of each run arranged by place | A meteogram becomes one small read. The prototype downloads up to 45 images, which is too slow on 4G |
| Basemap | US extract stored in our R2, plus Census city names | No third-party outage. The free tiles omit Kansas City at regional zoom |
| Alerts | **Changed:** the phone joins live alerts to zone shapes stored as static files | NOAA's shape service took 3 to 12 s |
| Search | Census place list on the device | Instant, free, private |
| Contract | One OpenAPI file generates TypeScript now and Swift later | Web and iOS share the backend |
| Help text | **Changed:** AI, given only the values on screen, with written rules as the fallback | Numbers in each answer are checked against the screen, and a mismatch shows the written rules instead. Answers for the same screen are reused |

**Changed:** the typed contract stays, but most paths are static files or direct NOAA calls. API: `/v1/point`, `/v1/alerts`, `/v1/layers`, `/v1/runs`, `/v1/tiles/{model}/{run}/{var}/{hour}/{z}/{x}/{y}`, `/v1/series`. Every response carries `source`, `run`, `validTime`, `fetchedAt` and `status` (`ok`, `delayed`, `missing`).

A run is published only when complete. If a newer run is late, the last good one stays up with its age.

## Other sources you raised

| Source | What it is | Recommendation |
|---|---|---|
| Open-Meteo Maps and server | Open-source map and weather server. Publishes 8 of our 10 models as map-ready files (not RAP or REFS). | **Use as a design reference and to cross-check our numbers.** Not as the data source: that breaks "NOAA directly", and the free API is non-commercial. The map code is GPL-2.0 and the server AGPL-3.0, which would put sharing duties on our code and complicate an App Store release |
| NASA POWER | Historical and climate data. On December 29 its newest value was December 25 | Not for the live map. Possible later for "warmer than normal" |
| OpenWeatherMap | Commercial service, needs a key and attribution | Not used. It is not NOAA, and its forecast is its own blend |
| Reddit r/networking thread | "Network weather map" means a chart of internet traffic | Not relevant. I could not open the thread, so this is from its title |

## Monthly cost estimate

| Item | Phase 1 | Phases 2 and 3 | Phase 4 on |
|---|---|---|---|
| Cloudflare Workers and static files | $0 | $0 | $0 |
| R2 storage | $0 | $0 if kept inside the free 10 GB, then $0.0185 per GB | same |
| Processing | none | Electricity and home internet | same |
| AI explanations | none | none | up to $10 |
| **Total** | **$0** | **about $0 plus electricity** | **up to about $10 plus electricity** |

A domain name, if wanted, is extra.

### Sizing for all ten models

- About 53,000 fields a day across all ten models, using means and spreads for ensembles. At the measured 1.1 MB per field, that is about 60 GB a day in.
- The sample took 0.055 s of processing per field at reduced size. I assume 0.5 s at full size, or about 7.5 CPU-hours a day.
- About 27 GB a day out, kept for 2 days. This is above the free storage limit, so shorter retention or fewer models are needed.
- This counts averages and spreads only. Members are extra (see above).
- NOAA data is free. An Apple developer account is extra in Phase 6.

## Risks

0. Model maps depend on one home computer and connection.
1. NOMADS moves in January 2027 and its new limits are unknown. It is the only HGEFS source.
2. Speed on a real mid-range phone is not measured yet.
3. NBM percentiles arrive about 7.6 h after the run. Easy mode should use NBM core spread and ensembles for confidence, and percentiles only when fresh.

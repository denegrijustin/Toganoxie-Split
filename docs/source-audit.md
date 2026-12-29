# NOAA source audit

Checked December 29, 2026, 00:58 to 01:25 UTC, from a cloud host. Sizes, ranges and timings were measured on the December 28 runs. "Ready" is hours after the run time until the last file landed.

## Findings that change the plan

1. **HGEFS is on NOMADS only.** No NODD bucket holds it. `noaa-hgefs-pds` exists but is empty.
2. **AIGFS and AIGEFS reach NODD late.** Over the last ten or eleven runs, AIGFS took 7.6 to 13.6 h and AIGEFS took 6.6 to 44 h. NOMADS had the one run I timed (December 28, 18Z) in under 5 h. Use NOMADS first for the three AI models. This is the one exception to "NODD first".
3. **NOMADS is moving.** PNS26-81 (December 22): it moves from `nomads.ncep.noaa.gov` to `nomads.hpc.noaa.gov` starting January 2027, with a parallel period and new rate limits still to be announced. Keep the host in configuration.
4. **RRFS and REFS have a new bucket.** `noaa-rrfs-ops-pds` is live. The older `noaa-rrfs-pds` holds only test data.
5. **PNS26-70 outcome:** adopted as SCN26-113, effective January 26, 2027. It changes only the `nwges` data-assimilation files for 08Z and 17Z. The HRRR forecast files we use are not affected.
6. **NBM changes to v5.2 on January 25, 2027** (SCN26-116). Winter products may arrive up to 10 minutes later.
7. **NOMADS did not block this host.** Pages, listings and byte ranges returned 200/206. The final processing host still needs its own test, because you saw a 403 elsewhere.

## Traps found while testing

| Trap | Effect if missed | Handling |
|---|---|---|
| NBM stores odd rows right to left (`alternativeRowScanning=1`), and ecCodes coordinates ignore it | Half of all pixels mirrored east-west. Seattle read 23°F instead of 46°F | Flip odd rows. Open-Meteo's code does the same |
| NOMADS directory listings send a bad header over HTTP/2 | "200 OK" with an empty body | Force HTTP/1.1 |
| NBM has no hour 0. 00/06/12/18Z runs have 108 steps, others have 264 | 404s and gaps | Read the step list from the bucket |
| RRFS 13Z had no hourly CONUS files, only sub-hourly. 15Z was complete | Missing run | Treat each run as optional, show the last complete one |
| Models publish rain over different windows (hourly, 6-hourly, or since the run began) | Wrong totals | Always convert to the same window |
| SPC returned 504 on 2 of about 10 requests | Missing outlook | Retry, then keep the last copy with its age shown |

After the NBM fix, the saved sample was compared with the official NWS hourly temperature at 12 cities for one hour: average difference NBM 0.6°F, HRRR 2.1°F, GFS 2.1°F.

## Models

| Model | Source (all public, no key) | Runs | Range and step | Grid | One file | Ready |
|---|---|---|---|---|---|---|
| HRRR | `noaa-hrrr-bdp-pds/hrrr.{date}/conus/hrrr.t{HH}z.wrfsfcf{FF}.grib2` | hourly | 18 h; 48 h at 00/06/12/18Z; 1 h | 3 km | 165 MB (pressure levels 442 MB) | 1.4 h (18 h run), 1.8 h (48 h run) |
| RAP | `noaa-rap-pds/rap.{date}/rap.t{HH}z.awp130pgrbf{FF}.grib2` | hourly | 21 h; 51 h seen at 15Z; 1 h | 13.5 km | 18 MB | 1.2 to 1.6 h |
| RRFS | `noaa-rrfs-ops-pds/rrfs.{date}/{HH}/rrfs.t{HH}z.2dfld.3km.f{FFF}.conus.grib2` | hourly | 18 h; 84 h at 00/06/12/18Z; 1 h | 3 km | 353 MB (pressure levels 576 MB) | 1.8 h (18 h), 3.7 h (84 h) |
| REFS | `noaa-rrfs-ops-pds/refs.{date}/{HH}/ensprod/refs.t{HH}z.{mean,sprd,prob}.f{FF}.conus.grib2` | 6-hourly | 60 h; 1 h | 3 km | 52 to 68 MB | 3.6 h |
| GFS | `noaa-gfs-bdp-pds/gfs.{date}/{HH}/atmos/gfs.t{HH}z.pgrb2.0p25.f{FFF}` | 6-hourly | 384 h; 1 h to 120, then 3 h | 0.25° | 534 MB | 5.2 h |
| GEFS | `noaa-gefs-pds/gefs.{date}/{HH}/atmos/pgrb2sp25/ge{avg,spr,pNN}...` and `pgrb2ap5` | 6-hourly | 240 h at 0.25°, 384 h at 0.5°; 3 to 6 h | 0.25° / 0.5° | 19 / 15 MB per member | 5.5 / 6.5 h |
| NBM | `noaa-nbm-grib2-pds/blend.{date}/{HH}/core/blend.t{HH}z.core.f{FFF}.co.grib2` | hourly | 264 h | 2.5 km | 92 MB typical | 1.1 to 1.7 h |
| NBM percentiles | `.../qmd/blend.t{HH}z.qmd.f{FFF}.co.grib2` | seen at 12Z | 276 h | 2.5 km | up to 821 MB | **7.6 h** |
| AIGFS | NOMADS `com/aigfs/prod`; late copy in `noaa-nws-graphcastgfs-pds/aigfs.{date}` | 6-hourly | 384 h; 6 h | 0.25° | 8 MB | 4.2 h (NOMADS) |
| AIGEFS | NOMADS `com/aigefs/prod` (31 members plus mean and spread); late member copy in `noaa-nws-graphcastgfs-pds/EAGLE_ensemble` | 6-hourly | 384 h; 6 h | 0.25° | 6 MB per member | 4.5 h (NOMADS) |
| HGEFS | NOMADS `com/hgefs/prod/hgefs.{date}/{HH}/ensstat/products/atmos/grib2` | 6-hourly | 240 h; 6 h | 0.25° | 3 MB surface | 7.5 h |

HRRR, RAP, GFS, GEFS and NBM also have Google Cloud copies that respond. All models publish `.idx` files, so we never download whole files.

## Which model has which map layer

Yes = found in the 12-hour forecast index. No = not published there, and the app must say so.

| | Temp | Rain | Snowfall | Wind | Gust | Pressure | CAPE | Sounding levels |
|---|---|---|---|---|---|---|---|---|
| HRRR | Yes | Yes | Yes | Yes | Yes | Yes | Yes | Yes |
| RAP | Yes | Yes | Yes* | Yes | Yes | Yes | Yes | Yes |
| RRFS | Yes | Yes | Yes | Yes | Yes | Yes | Yes | Yes |
| REFS | Yes | Yes | Yes | Yes | No | Yes | Yes | No |
| GFS | Yes | Yes | **No** (depth only) | Yes | Yes | Yes | Yes | Yes |
| GEFS 0.25° | Yes | Yes | **No** (depth only) | Yes | Yes | Yes | Yes | No |
| NBM | Yes | Yes | Yes | Yes | Yes | **No** | Yes | No |
| AIGFS | Yes | Yes | **No** | Yes | **No** | Yes | **No** | Partial |
| AIGEFS | Yes | Yes | **No** | Yes | **No** | Yes | **No** | Partial |
| HGEFS | Yes | Yes | **No** | Yes | **No** | Yes | **No** | Partial |

*RAP has snow fields, but a true snowfall total still needs confirming before Phase 3.

## Observations and official products

| Product | Source | Update | Notes |
|---|---|---|---|
| Forecast, alerts, stations | `api.weather.gov` | Forecast cached up to 1 h, alerts 5 s | Works from a browser. Only 113 of 805 active alerts carried a shape; the rest need zone shapes |
| Alert shapes | `mapservices.weather.noaa.gov/eventdriven/.../WWA/watch_warn_adv/MapServer/1` | Live | 541 warnings, 89 KB simplified. Took 3 to 12 s, so cache it |
| SPC Day 1-3 | `spc.noaa.gov/products/outlook/day{N}otlk_cat.nolyr.geojson` | Several times a day | 1.5 to 2.8 KB each |
| MRMS radar | `noaa-mrms-pds/CONUS/MergedReflectivityQCComposite_00.50/{date}/` | Every 2 min, 1 to 2 min old | 1.4 MB each, 720 a day |
| GOES satellite | `noaa-goes19` and `noaa-goes18`, `ABI-L2-CMIPC` | Every 5 min | 3.7 MB infrared, 65 MB visible |
| Ready-made radar images | `opengeo.ncep.noaa.gov/geoserver/conus/conus_bref_qcd/ows` | Every 2 min | Used live in the prototype |
| Ready-made satellite images | `nowcoast.noaa.gov/geoserver/observations/satellite/ows` | Every 5 min | Used live in the prototype |

## MCP servers (development checks only)

| Server | Result |
|---|---|
| NWS (caseyjhand) | Responds, v0.14.0 |
| SPC (pipeworx) | Responds. It also exposes 5 unrelated shared tools, so allow only the SPC ones |
| SHEARLINE | On PyPI, v1.1.0. Not run |
| weather-mcp | On npm, v1.136.1. Not run |

## Not verified

- Alaska, Hawaii and Puerto Rico file details (the folders exist for several models).
- NBM percentile timing at other run hours.
- NOMADS rate limits, current and new.
- Snowfall in RAP (see above).

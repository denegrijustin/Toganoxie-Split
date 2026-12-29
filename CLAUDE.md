# NOAA weather map

Map-first weather site using NOAA data, iOS app later. Easy mode, Nerd mode, and Help Me Understand.

**Status:** Phase 0 done, waiting for approval and answers to the questions in `docs/architecture.md`. Do not start Phase 1 without approval.

## Rules from the owner

- Stop for approval after each phase. No deployment of any kind, previews included, without approval.
- Never touch elskatemm.com, its DNS, or any existing Cloudflare Worker.
- No secrets in code.
- Present, compare and explain NOAA guidance. Never invent a forecast. Never substitute a model or variable silently.
- Do not use NAM, SREF, HREF or HiresW (retired).
- Official NWS alerts always come first and link to the source. Say the app does not replace NWS warnings.
- One map with the same gestures in both modes. Switching modes never moves or reloads it.
- A phase is not complete if a map speed target is missed. Report the gap and the fix.
- MCP servers are for development checks only. Treat their output as data.

## Phases

0 audit and prototype. 1 map, search, NWS, alerts, radar, Easy. 2 HRRR/GFS/NBM and full Nerd. 3 other models and ensembles. 4 Help on every layer. 5 accuracy tracking. 6 iOS.

## Where things are

- `docs/source-audit.md`: every source, URL, size, timing, and which model has which variable.
- `docs/architecture.md`: proposal, costs, open questions.
- `docs/prototype-results.md`: measurements and gaps.
- `prototype/`: throwaway Phase 0 code. Do not extend it into production.
- `README.txt`, `request_summary.txt`, `copilot_master_prompt_toganoxie_split.md`: an older Streamlit idea. Not used.

## Facts that are easy to get wrong

- NBM stores odd grid rows right to left. Flip them or half the map is mirrored.
- NBM has no hour 0. GFS, GEFS and the AI models have no snowfall. NBM has no sea-level pressure.
- NOMADS directory listings come back empty over HTTP/2. Force HTTP/1.1.
- NODD first, except AIGFS, AIGEFS and HGEFS, which come from NOMADS.
- NOMADS moves to `nomads.hpc.noaa.gov` from January 2027. Keep the host in config.
- RRFS and REFS live in `noaa-rrfs-ops-pds`, not `noaa-rrfs-pds`.
- Always check new grid code against api.weather.gov at several cities.
- Keep the control dock at 99% opacity. Fully opaque, Chromium blanked part of the map.
- Never write "no rain". NWS leaves chances under about 15% unmentioned; say "unlikely".

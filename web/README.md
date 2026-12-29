# NOAA weather map, Phase 1

Map, search, NWS forecast, alerts, radar, clouds, storm outlooks, Easy mode, and the Nerd mode shell. Needs Node 22. No server, keys or accounts.

```bash
cd web && npm install && npm run dev
```

Open http://localhost:5173.

**On a phone, same Wi-Fi:** run `npm run phone` and open the "Network" address it prints. Add `?fps` to the address to measure smoothness. "My location" and installing the app need a secure address, so they do not work this way.

| Command | What it does |
|---|---|
| `npm test` | Units, time zones, valid times, summary wording, radar colors, search |
| `npm run build` | Type check and production build |
| `npm run preview`, then `npm run check` | Browser checks against the map targets (needs Playwright) |

- `src/lib`: data, time, units, state. `src/map`: the map, kept outside React. `src/ui`: controls and panels.
- `tools/build-geo.sh`: rebuilds alert zones and the built-in basemap. **Rerun when NWS updates its zone shapefiles** (about twice a year, see weather.gov/gis).
- `tools/calibrate_radar.py`: re-measures NOAA's radar colors. Run it during strong storms to confirm 50 dBZ and up.

Credits: NOAA and the National Weather Service; US Census Bureau; Natural Earth; OpenFreeMap, OpenMapTiles, OpenStreetMap; Noto Sans and Public Sans (SIL Open Font License).

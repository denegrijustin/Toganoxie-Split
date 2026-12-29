# Phase 0 prototype

Throwaway code to test the map design. Not production code. Needs Node 22.

```bash
cd prototype && npm install && npm run dev
```

Open http://localhost:5180. To use a phone on the same Wi-Fi, run `npm run phone` and open the "Network" address it prints. "My location" needs a secure page, so it works on localhost but not at that address.

**Live:** NWS forecast, alerts, observations, warning outlines, radar, satellite, SPC outlooks.
**Saved sample:** temperature, rain, snow, wind, CAPE and pressure. These are real HRRR, GFS and NBM fields from the December 28, 2026 18Z run. They are labeled in the app and do not update.

Refresh the sample (Python with `numpy scipy eccodes eccodeslib pillow pyproj contourpy`); pick a 00/06/12/18Z run at least 6 hours old:

```bash
rm -r public/sample && python tools/build_sample.py 2026122818 2026122818 public/sample
```

Checks need Playwright: `npm run build`, `npx vite preview --port 5181`, then `npm run check`.

Credits: OpenFreeMap, OpenMapTiles, OpenStreetMap; US Census Bureau; NOAA.

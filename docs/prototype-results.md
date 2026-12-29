# Phase 0 prototype results

Measured December 29, 2026 with `prototype/tools/check.mjs`: production build, emulated 390x844 phone, 9 Mbps with 165 ms added delay, CPU slowed 4x. This is not a real phone. Figures are from three runs of the final build.

| Target | Result | Status |
|---|---|---|
| Map usable under 3 s | 2.5 to 2.75 s for all basemap tiles; first weather layer at 2.5 to 2.9 s | Met in emulation, **thin margin**. Phase 1 fix: smaller first download and basemap served from our own cache |
| Pan and zoom 60 fps, never under 30 | 16 to 23 fps, on a machine with no graphics chip | **Not measurable here.** Needs a real phone |
| Tap response under 100 ms | 27 to 56 ms | Met in emulation |
| Cached time step under 100 ms | 24 to 45 ms | Met in emulation |
| Uncached layer under 1.5 s | 0.73 to 0.79 s for a saved model layer | Met for samples. Live NOAA images not timed |
| Old frame stays until the new one is ready | Built that way for every layer | Not tested automatically |
| Find a place, change layer, move time: 2 taps each | Search then result; layer then choice; one drag | Met by design. Needs a first-time user |

Also passing: scrubbing and sheet drags never move the map, mode switches keep map/time/layer, double-tap drops no pin, the tapped place stays above the sheet, 44x44 px targets, NWS and radar outages show clear messages, a missing variable is announced.

The formal acceptance test belongs to Phase 1.

## Known gaps

- Compare uses the swipe divider on all screens. Side-by-side maps on large screens are not built.
- No soundings, run history, offline install or ensemble data.
- Sample layers cover the lower 48 only, 42 hours, one run. Rain and snow are 6-hour totals.
- Radar and satellite use NOAA's ready-made images. The radar colors are NOAA's and are **not** color-blind safe; recoloring on the phone should fix that in Phase 1.
- Only warnings are outlined on the map. Tapping a place shows every alert.
- Screen readers and iPhone Safari have not been tested.

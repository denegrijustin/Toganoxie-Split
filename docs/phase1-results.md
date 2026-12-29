# Phase 1 results

**Status: built, not complete.** Smoothness needs a real phone, and the first cached time step sometimes goes over its limit.

Measured December 28, 2026 (Central) on the production build: emulated 390x844 phone, 9 Mbps with 165 ms added delay, CPU slowed 4x, on a machine with no graphics chip. Four runs of the final design.

| Target | Result | Status |
|---|---|---|
| Map usable under 3 s | 1.7 to 1.9 s (prototype: 2.5 to 2.75 s) | Met in emulation |
| Pan and zoom 60 fps, never under 30 | 24 to 31 fps | **Not verified.** Needs a real phone: open with `?fps` |
| Response to a tap under 100 ms | 15 to 37 ms | Met in emulation |
| Cached time step under 100 ms | 44 to 110 ms; 2 of 12 steps went over (102 and 110 ms), both the first step after loading | **Missed.** About 8 ms is the app; the rest is drawing without a graphics chip. Confirm on a phone |
| Uncached layer under 1.5 s | Radar 0.4 to 0.6 s; first view of other layers 0.1 to 1.0 s, live from NOAA | Met in emulation |
| Old frame stays until the new one is ready | Tested with a deliberately lost radar image | Met |
| Find a place, change layer, move time in 2 taps, both modes | Search 2 taps plus typing; layer 2 taps; time 1 touch | Met in scripted checks. Needs a first-time user |

## Update: lower radar detail

**The table above was measured at 1x pixel density. Many phones are 3x, which is far more work, so those numbers were too kind.** At 3x, still with no graphics chip:

| Measure | Before | After |
|---|---|---|
| Map usable | 2.5 s | 2.1 s |
| Cached time step (target 100 ms) | 490 to 559 ms | 104 to 256 ms, **missed** |
| Uncached radar image | 1.1 to 1.2 s | 0.6 to 0.7 s |
| Easy/Nerd switch (target 100 ms) | 229 ms | 135 ms, **missed** |
| Pan and zoom | 5 fps | 10 fps, **not valid without a graphics chip** |

One run each, on the same machine. At 1x density there was no gain: cached steps took 82 to 137 ms.

- **Map drawn at 2x density at most.** This gave nearly all of the speedup. Street names are slightly softer on 3x phones.
- **Radar at half detail while the map or the time moves**, then full detail once still. Frame time barely changed here, but it sends about 40% less image data to the graphics chip in a pan and 75% less while scrubbing time. Each block keeps its strongest echo, so storms never look weaker. No extra downloads.

## Update: lower map density on slow phones

The map now times every pan and zoom. Two in a row under 45 fps lower its density from 2x to 1.5x, then to 1x. If that does not speed it up by 15%, it goes back to the sharper setting and stays there. The choice is remembered for a week. Fast phones keep 2x.

Emulated 3x phone with no graphics chip, after settling at 1x:

| Measure | At 2x | Settled at 1x |
|---|---|---|
| Cached time step (target 100 ms) | 104 to 256 ms | 47 to 168 ms over 9 steps, 4 over: **still missed** |
| Easy/Nerd switch (target 100 ms) | 135 ms, missed | 42 to 44 ms, met |
| Pan and zoom | 10 fps | 19 to 22 fps, **not valid without a graphics chip** |

The change showed no blank frame in 201 recorded frames, and the map did not move. Names are softer at 1x but readable.

There is no lower density worth using. A real phone decides whether the remaining targets are met. The `?fps` readout also shows the density the phone settled on.

## Also checked

- 36 gesture and layout checks in both modes, 7 failure checks, and 5 Refresh checks.
- 4 checks that a slow phone lowers its density without a flash or a jump.
- 23 unit tests: units, time zones, valid times, wording, alert order, radar colors, search.
- 83 of 83 forecast temperatures match the official weather.gov pages (Olathe, Seattle, Miami, Denver, Boston, Phoenix).
- All 1,786 zones in the live national alert feed were found in the built-in zone shapes.
- Radar colors are within 1 dBZ of raw MRMS data from 3 to about 35 dBZ. **50 dBZ and up is unconfirmed**: no storm that strong was active. NOAA's printed legend reads about 2.5 dBZ low, so it is not used.
- Radar and alert colors stay distinct in simulated red, green and blue color blindness.

## Known gaps

- Real phones, iPhone Safari and screen readers are not tested.
- Radar covers the lower 48 only. Forecasts and alerts work everywhere NWS serves.
- Easy mode explains the official chance of rain or snow. Agreement between models arrives with model data.
- The SPC outlook keeps SPC's own colors, which are not color-blind safe. The names are always written in the legend.
- Street detail above zoom 7 comes from OpenFreeMap. If it is down, the built-in map still works.
- `npm audit` lists 4 moderate issues in a build-only tool (PWA generator). They are not in the code sent to phones. The offered fix is a downgrade, so it was not applied.
- Compare, model maps and soundings belong to later phases.

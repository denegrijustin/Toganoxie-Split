"""Prototype only: save a few REAL NOAA model fields as small value images.

Uses .idx byte ranges, so only the needed variables are downloaded. Output pixels hold
encoded VALUES (not colors); the browser colors them and can read a value back on tap.
R = encoded value, G = 255 where the model has data.

Usage: python build_sample.py <YYYYMMDDHH hrrr run> <YYYYMMDDHH gfs+nbm run> <out dir>
Needs: numpy scipy eccodes eccodeslib pillow pyproj contourpy
"""
import datetime as dt, io, json, re, sys, time, urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import contourpy, eccodes as ec, numpy as np
from PIL import Image
from pyproj import Transformer
from scipy.ndimage import gaussian_filter, maximum_filter, minimum_filter

HRUN, GRUN = (dt.datetime.strptime(a, "%Y%m%d%H") for a in sys.argv[1:3])
OUT = Path(sys.argv[3])
W, S, E, N = -126.0, 23.5, -66.0, 50.5
WIDTH = 800
VARS = {  # vmax with gamma 2 = square-root packing, finer steps near zero
    "temp": dict(units="°F", vmin=-60, vmax=130, gamma=1, step=1),
    "wind": dict(units="mph", vmin=0, vmax=100, gamma=1, step=1),
    "precip": dict(units="in", vmin=0, vmax=8, gamma=2, step=0.01),
    "snow": dict(units="in", vmin=0, vmax=40, gamma=2, step=0.1),
    "cape": dict(units="J/kg", vmin=0, vmax=6000, gamma=2, step=25),
}
MODELS = {
    "hrrr": (HRUN, lambda r, f: f"https://noaa-hrrr-bdp-pds.s3.amazonaws.com/hrrr.{r:%Y%m%d}/conus/hrrr.t{r:%H}z.wrfsfcf{f:02d}.grib2"),
    "gfs": (GRUN, lambda r, f: f"https://noaa-gfs-bdp-pds.s3.amazonaws.com/gfs.{r:%Y%m%d}/{r:%H}/atmos/gfs.t{r:%H}z.pgrb2.0p25.f{f:03d}"),
    "nbm": (GRUN, lambda r, f: f"https://noaa-nbm-grib2-pds.s3.amazonaws.com/blend.{r:%Y%m%d}/{r:%H}/core/blend.t{r:%H}z.core.f{f:03d}.co.grib2"),
}
stats = dict(bytes=0, download_s=0.0, process_s=0.0, fields=0)
my = lambda lat: np.log(np.tan(np.pi / 4 + np.radians(lat) / 2))
HEIGHT = round(WIDTH * (my(N) - my(S)) / np.radians(E - W))
lon = W + (np.arange(WIDTH) + 0.5) * (E - W) / WIDTH
yy = my(N) - (np.arange(HEIGHT) + 0.5) * (my(N) - my(S)) / HEIGHT
lat = np.degrees(2 * np.arctan(np.exp(yy)) - np.pi / 2)
LON, LAT = np.meshgrid(lon, lat)
_index, _idx = {}, {}


def fetch(url, rng=None):
    for attempt in range(4):
        try:
            h = {"Range": f"bytes={rng[0]}-{rng[1]}"} if rng else {}
            t = time.time()
            d = urllib.request.urlopen(urllib.request.Request(url, headers=h), timeout=60).read()
            stats["bytes"] += len(d); stats["download_s"] += time.time() - t
            return d
        except Exception:
            if attempt == 3: raise
            time.sleep(1 + attempt)


def message(url, pattern):
    """Return exactly one matching GRIB message, or None when the model does not publish it."""
    if url not in _idx: _idx[url] = fetch(url + ".idx").decode().splitlines()
    lines = _idx[url]
    hit = [i for i, l in enumerate(lines) if re.search(pattern, l)]
    if not hit: return None
    i = hit[0]; start = int(lines[i].split(":")[1])
    end = next((int(l.split(":")[1]) for l in lines[i + 1:] if int(l.split(":")[1]) > start), None)
    return fetch(url, (start, end - 1 if end else ""))


def lookup(g):
    """Source grid index for each output pixel (cached per model grid)."""
    key = (ec.codes_get(g, "gridType"), ec.codes_get(g, "Ni"), ec.codes_get(g, "Nj"), ec.codes_get(g, "alternativeRowScanning"))
    if key in _index: return _index[key]
    nx, ny = key[1:3]
    if key[0] == "regular_ll":
        i = np.rint((LON % 360) / 0.25).astype(int) % nx
        j = np.rint((90 - LAT) / 0.25).astype(int)
        ok = np.ones_like(i, bool)
    else:
        get = lambda k: ec.codes_get(g, k)
        r = 6371229.0 if get("shapeOfTheEarth") == 6 else get("scaledValueOfRadiusOfSphericalEarth") / 10 ** get("scaleFactorOfRadiusOfSphericalEarth")
        t = Transformer.from_crs("EPSG:4326", f"+proj=lcc +lat_1={get('Latin1InDegrees')} +lat_2={get('Latin2InDegrees')} "
            f"+lat_0={get('LaDInDegrees')} +lon_0={get('LoVInDegrees')} +R={r} +units=m", always_xy=True)
        x0, y0 = t.transform(get("longitudeOfFirstGridPointInDegrees"), get("latitudeOfFirstGridPointInDegrees"))
        x, y = t.transform(LON, LAT)
        i = np.rint((x - x0) / get("DxInMetres")).astype(int); j = np.rint((y - y0) / get("DyInMetres")).astype(int)
        ok = (i >= 0) & (i < nx) & (j >= 0) & (j < ny)
        i, j = i.clip(0, nx - 1), j.clip(0, ny - 1)
        # NBM stores odd rows right-to-left. ecCodes returns values in file order, so flip them here.
        if get("alternativeRowScanning"): i = np.where(j % 2 == 1, nx - 1 - i, i)
    _index[key] = (j * nx + i, ok)
    return _index[key]


def field(url, pattern):
    d = message(url, pattern)
    if d is None: return None
    t = time.time(); g = ec.codes_new_from_message(d)
    ec.codes_set(g, "missingValue", 1e20)
    v = ec.codes_get_values(g); idx, ok = lookup(g); ec.codes_release(g)
    out = np.where(ok & (v[idx] < 1e19), v[idx], np.nan)
    stats["process_s"] += time.time() - t; stats["fields"] += 1
    return out


def save(var, model, valid, v):
    s = VARS[var]; v = np.rint(v / s["step"]) * s["step"]  # rounding keeps files small
    u = ((np.nan_to_num(v, nan=s["vmin"]) - s["vmin"]) / (s["vmax"] - s["vmin"])).clip(0, 1) ** (1 / s["gamma"])
    rgb = np.zeros((HEIGHT, WIDTH, 3), np.uint8)
    rgb[..., 0] = np.rint(u * 255); rgb[..., 1] = np.where(np.isnan(v), 0, 255)
    p = OUT / f"{var}_{model}_{valid:%Y%m%d%H}.webp"
    Image.fromarray(rgb).save(p, lossless=True, quality=80, method=4, exact=True)


def pressure(model, valid, pa):
    hpa = gaussian_filter(np.nan_to_num(pa, nan=np.nanmean(pa)) / 100, 7); hpa[np.isnan(pa)] = np.nan
    gen = contourpy.contour_generator(lon, lat, np.ma.masked_invalid(hpa)); feats = []
    for level in range(940, 1064, 4):
        for line in gen.lines(level):
            if len(line) < 25: continue
            feats.append(dict(type="Feature", properties=dict(hpa=level), geometry=dict(type="LineString", coordinates=[[round(a, 2), round(b, 2)] for a, b in line[::4].tolist() + [line[-1].tolist()]])))
    full = np.nan_to_num(hpa, nan=np.nanmean(hpa))
    for kind, filt, sign in (("H", maximum_filter, 1), ("L", minimum_filter, -1)):
        for j, i in zip(*np.where((filt(full, 95) == full) & ~np.isnan(hpa))):
            if 15 < i < WIDTH - 15 and 15 < j < HEIGHT - 15 and sign * (full[j, i] - 1014) > 2:
                feats.append(dict(type="Feature", properties=dict(kind=kind, hpa=round(float(full[j, i]))), geometry=dict(type="Point", coordinates=[round(float(lon[i]), 2), round(float(lat[j]), 2)])))
    (OUT / f"pressure_{model}_{valid:%Y%m%d%H}.json").write_text(json.dumps(dict(type="FeatureCollection", features=feats), separators=(",", ":")))


def job(model, valid):
    run, url = MODELS[model]; f = int((valid - run).total_seconds() // 3600); u = url(run, f); done = []
    def put(var, v):
        if v is not None: save(var, model, valid, v); done.append((var, model, valid))
    t = field(u, r":TMP:2 m above ground:\d+ hour fcst:$|:TMP:2 m above ground:anl:$")
    put("temp", None if t is None else t * 9 / 5 - 459.67)
    if model == "nbm": w = field(u, r":WIND:10 m above ground:\d+ hour fcst:$")
    else:
        a, b = (field(u, rf":{c}GRD:10 m above ground:(\d+ hour fcst|anl):") for c in "UV"); w = np.hypot(a, b)
    put("wind", None if w is None else w * 2.23694)
    put("cape", field(u, r":CAPE:surface:(\d+ hour fcst|anl):$"))
    if model != "nbm":
        pressure(model, valid, field(u, r":(MSLMA|PRMSL):mean sea level:")); done.append(("pressure", model, valid))
    if valid.hour % 6 == 0 and f >= 6:  # same 6-hour window for every model
        win = rf"surface:{f-6}-{f} hour acc fcst:$"
        for var, code, k in (("precip", "APCP", 1 / 25.4), ("snow", "ASNOW", 39.3701)):
            if model == "gfs" and var == "snow": continue  # GFS publishes no snowfall accumulation
            v = field(u, rf":{code}:{win}")
            if v is None and model == "hrrr":
                span = lambda n: rf":{code}:surface:0-({n}|{n // 24}) (hour|day) acc fcst:"
                v = field(u, span(f)); prev = field(url(run, f - 6), span(f - 6))
                if v is None or prev is None: raise RuntimeError(f"no window {model} {var} f{f}")
                v = (v - prev).clip(0)
            put(var, None if v is None else v * k)
    return done


OUT.mkdir(parents=True, exist_ok=True); t0 = time.time()
times = [HRUN + dt.timedelta(hours=h) for h in range(6, 49, 3)]  # NBM has no hour 0; +6 h gives every model a full 6-hour window
with ThreadPoolExecutor(8) as ex: made = [x for r in ex.map(lambda a: job(*a), [(m, t) for m in MODELS for t in times]) for x in r]
frames = {}
for var, model, valid in made: frames.setdefault(var, {}).setdefault(model, []).append(f"{valid:%Y-%m-%dT%H:00:00Z}")
manifest = dict(note="Saved sample of real NOAA model output. Not current weather.", bounds=[W, S, E, N], width=WIDTH, height=HEIGHT, variables=VARS,
    runs={m: f"{r:%Y-%m-%dT%H:00:00Z}" for m, (r, _) in MODELS.items()}, frames={v: {m: sorted(t) for m, t in d.items()} for v, d in frames.items()})
(OUT / "manifest.json").write_text(json.dumps(manifest))
stats["wall_s"] = round(time.time() - t0, 1); print(json.dumps(stats)); print({v: {m: len(t) for m, t in d.items()} for v, d in frames.items()})

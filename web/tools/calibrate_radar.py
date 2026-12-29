"""Measures which dBZ each NOAA radar image color stands for, using the raw MRMS grid for the same minutes.
Writes tests/radar-calibration.json. Needs numpy, pillow, eccodes, and best run while strong storms are active.
Usage: python tools/calibrate_radar.py"""
import collections, concurrent.futures as cf, datetime as D, gzip, io, json, re, urllib.request
import eccodes as ec, numpy as np
from PIL import Image
WMS = 'https://opengeo.ncep.noaa.gov/geoserver/conus/conus_bref_qcd/ows?service=WMS'
S3 = 'https://noaa-mrms-pds.s3.amazonaws.com/'
X0, X1, Y0, Y1, W, H = -14000000, -7600000, 2800000, 6300000, 1600, 875
get = lambda u: urllib.request.urlopen(u, timeout=40).read()
cap = get(WMS + '&version=1.3.0&request=GetCapabilities').decode()
times = sorted({D.datetime.fromisoformat(t[:19]) for t in re.findall(r'20\d\d-\d\d-\d\dT[\d:.]+Z', cap)})
grids = [(D.datetime.strptime(k[-24:-9], '%Y%m%d-%H%M%S'), k) for d in {f'{t:%Y%m%d}' for t in times} for k in re.findall(r'<Key>([^<]+\.gz)', get(f'{S3}?list-type=2&prefix=CONUS/MergedBaseReflectivityQC_00.50/{d}/').decode())]
pairs = [(t, k) for t in times for d, k in [min((abs((t - a).total_seconds()), k) for a, k in grids)] if d <= 15]
def one(p):
    t, k = p; h = ec.codes_new_from_message(gzip.decompress(get(S3 + k)))
    v = ec.codes_get_values(h).reshape(ec.codes_get(h, 'Nj'), ec.codes_get(h, 'Ni')); la, lo = ec.codes_get(h, 'latitudeOfFirstGridPointInDegrees'), ec.codes_get(h, 'longitudeOfFirstGridPointInDegrees')
    lo -= 360 * (lo > 180); im = np.array(Image.open(io.BytesIO(get(f'{WMS}&version=1.1.1&request=GetMap&layers=conus_bref_qcd&styles=&format=image/png&transparent=true&srs=EPSG:3857&bbox={X0},{Y0},{X1},{Y1}&width={W}&height={H}&time={t:%Y-%m-%dT%H:%M:%S}.000Z'))).convert('RGBA')).astype(int)
    lon = np.degrees((X0 + (np.arange(W) + .5) * (X1 - X0) / W) / 6378137); lat = np.degrees(2 * np.arctan(np.exp((Y1 - (np.arange(H) + .5) * (Y1 - Y0) / H) / 6378137)) - np.pi / 2)
    s = v[np.ix_(np.round((la - lat) / .01).astype(int).clip(0, v.shape[0] - 1), np.round((lon - lo) / .01).astype(int).clip(0, v.shape[1] - 1))]
    return (im[..., 0] << 16 | im[..., 1] << 8 | im[..., 2])[im[..., 3] > 0], s[im[..., 3] > 0]
c = collections.defaultdict(list)
for code, val in cf.ThreadPoolExecutor(4).map(one, pairs[::max(1, len(pairs) // 6)][:7]):
    for a, b in zip(code, val): c[a].append(b)
rows = sorted((float(np.median(v)), f'{int(k):06x}', len(v)) for k, v in c.items() if len(v) >= 100)
json.dump({'source': f'Raw MRMS MergedBaseReflectivityQC grids vs NOAA radar image colors, {times[0]} to {times[-1]} UTC. Median dBZ under each color, colors with 100+ pixels.', 'rows': [[k, m, n] for m, k, n in rows]}, open('tests/radar-calibration.json', 'w'), separators=(',', ':'))
print(len(rows), 'colors, up to', rows[-1][0], 'dBZ')

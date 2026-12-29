// What each layer is, in plain words and in detail. Color stops are [value, hex, alpha].
export const LAYERS = {
  radar: { easy: 'Radar', nerd: 'Radar', kind: 'wms', live: true, desc: 'Rain and snow falling now',
    source: 'NOAA/NCEP MRMS base reflectivity', step: 10, wms: 'https://opengeo.ncep.noaa.gov/geoserver/conus/conus_bref_qcd/ows', wmsLayer: 'conus_bref_qcd', res: '1 km, about every 2 min' },
  precip: { easy: 'Rain', nerd: 'Precip 6 h', kind: 'grid', units: 'in', desc: 'How much rain or melted snow is expected', window: 6, digits: 2, diff: 1,
    stops: [[0, '#d9f0e3', 0], [.01, '#cfeadf', .75], [.1, '#8fd0c8', 1], [.25, '#4da9c4', 1], [.5, '#2b7bb5', 1], [1, '#29509a', 1], [2, '#46307f', 1], [4, '#7a1f6b', 1], [8, '#3b0a2e', 1]], ticks: [.01, .1, .25, .5, 1, 2, 4] },
  snow: { easy: 'Snow', nerd: 'Snow 6 h', kind: 'grid', units: 'in', desc: 'How much new snow is expected', window: 6, digits: 1, diff: 4,
    stops: [[0, '#e3ecfa', 0], [.1, '#d3e0f5', .8], [1, '#a3bfe6', 1], [3, '#6a93d0', 1], [6, '#4a62b3', 1], [12, '#51358f', 1], [24, '#7b1f74', 1], [40, '#3b0a2e', 1]], ticks: [.1, 1, 3, 6, 12, 24] },
  temp: { easy: 'Temperature', nerd: 'Temp 2 m', kind: 'grid', units: '°F', desc: 'How warm or cold it will be', digits: 0, diff: 12,
    stops: [[-60, '#2a0a4a', 1], [-20, '#54278f', 1], [0, '#5a55b0', 1], [20, '#4a86c5', 1], [32, '#a6cfe3', 1], [33, '#e6efe0', 1], [50, '#f7eebd', 1], [65, '#fbc96f', 1], [80, '#ee8542', 1], [95, '#c23a26', 1], [110, '#7d0f22', 1], [130, '#3d0512', 1]], ticks: [-20, 0, 20, 32, 50, 65, 80, 95] },
  wind: { easy: 'Wind', nerd: 'Wind 10 m', kind: 'grid', units: 'mph', desc: 'Steady wind speed, not gusts', digits: 0, diff: 15,
    stops: [[0, '#f2f4e6', .25], [5, '#e4edcf', .7], [10, '#bcdcae', 1], [20, '#6fba9b', 1], [30, '#35898f', 1], [40, '#2c5b86', 1], [55, '#3a2f70', 1], [75, '#5d1552', 1], [100, '#2c0626', 1]], ticks: [5, 10, 20, 30, 40, 55] },
  cape: { easy: 'Storm energy', nerd: 'CAPE sfc', kind: 'grid', units: 'J/kg', desc: 'Fuel available for thunderstorms', digits: 0, diff: 1000, nerdOnly: true,
    stops: [[0, '#fff6cf', 0], [100, '#fdeeb0', .8], [500, '#fdcc6b', 1], [1000, '#f79a3e', 1], [2000, '#e0562b', 1], [3000, '#b01f2e', 1], [4500, '#6c0f3a', 1], [6000, '#2f0626', 1]], ticks: [100, 500, 1000, 2000, 3000, 4500] },
  satellite: { easy: 'Clouds', nerd: 'Satellite IR', kind: 'wms', live: true, nerdOnly: true, desc: 'Cloud tops seen from space, day and night', source: 'NOAA GOES longwave infrared, via nowCOAST', step: 20,
    wms: 'https://nowcoast.noaa.gov/geoserver/observations/satellite/ows', wmsLayer: 'goes_longwave_imagery', res: '2 km, about every 5 min' },
  spc: { easy: 'Severe storm outlook', nerd: 'SPC outlook', kind: 'spc', live: true, nerdOnly: true, desc: 'Where severe thunderstorms are possible', source: 'NOAA Storm Prediction Center' },
};
export const MODELS = {
  hrrr: { name: 'HRRR', full: 'High-Resolution Rapid Refresh', res: '3 km', range: '18 h hourly runs, 48 h at 00/06/12/18Z', sample: true, about: 'Fine detail, updated every hour. Best for the next day or so.' },
  gfs: { name: 'GFS', full: 'Global Forecast System', res: '0.25° (about 25 km)', range: '16 days, every 6 h', sample: true, about: 'Covers the whole globe. Smooths out small features.' },
  nbm: { name: 'NBM', full: 'National Blend of Models', res: '2.5 km', range: '11 days, every hour', sample: true, about: 'Blends many models and corrects known errors. Usually the steadiest single answer.' },
  rap: { name: 'RAP', full: 'Rapid Refresh', res: '13 km', range: '21 h, 51 h at 03/09/15/21Z', phase: 3 },
  rrfs: { name: 'RRFS', full: 'Rapid Refresh Forecast System', res: '3 km', range: '18 h, 84 h at 00/06/12/18Z', phase: 3 },
  refs: { name: 'REFS', full: 'RRFS Ensemble', res: '3 km', range: '60 h, every 6 h', phase: 3 },
  gefs: { name: 'GEFS', full: 'GFS Ensemble, 31 members', res: '0.25° / 0.5°', range: '10 / 16 days, every 6 h', phase: 3 },
  aigfs: { name: 'AIGFS', full: 'AI Global Forecast System', res: '0.25°', range: '16 days, every 6 h', phase: 3 },
  aigefs: { name: 'AIGEFS', full: 'AI GFS Ensemble, 31 members', res: '0.25°', range: '16 days, every 6 h', phase: 3 },
  hgefs: { name: 'HGEFS', full: 'Hybrid GEFS + AIGEFS Ensemble', res: '0.25°', range: '10 days, every 6 h', phase: 3 },
};
export const DIFF_STOPS = [[-1, '#5b2a86'], [-.5, '#a98bc7'], [-.12, '#e5deee', .7], [0, '#f6f6f4', .1], [.12, '#f8e3c2', .7], [.5, '#e59a3c'], [1, '#9a4d05']];

const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
function mix(stops, v) { let i = 0; while (i < stops.length - 2 && v > stops[i + 1][0]) i++; const [a, b] = [stops[i], stops[i + 1]], f = Math.min(1, Math.max(0, (v - a[0]) / (b[0] - a[0])));
  const A = hex(a[1]), B = hex(b[1]); return [...A.map((x, k) => x + (B[k] - x) * f), 255 * ((a[2] ?? 1) + ((b[2] ?? 1) - (a[2] ?? 1)) * f)]; }
export function lut(id, spec) { const o = new Uint8Array(1024), { stops } = LAYERS[id]; for (let c = 0; c < 256; c++) o.set(mix(stops, spec.vmin + (c / 255) ** spec.gamma * (spec.vmax - spec.vmin)), c * 4); return o; }
export function diffLut() { const o = new Uint8Array(1024); for (let c = 0; c < 256; c++) o.set(mix(DIFF_STOPS, c / 127.5 - 1), c * 4); return o; }
export const colorOf = (id, v) => { const [r, g, b] = mix(LAYERS[id].stops, v); return `rgb(${r | 0} ${g | 0} ${b | 0})`; };

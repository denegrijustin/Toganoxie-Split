import 'maplibre-gl/dist/maplibre-gl.css';
import './style.css';
import * as maplibregl from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import { style, WEATHER_BELOW } from './basemap.js';
import { LAYERS, MODELS, lut, diffLut } from './layers.js';
import * as G from './grid.js';
import { loadPlace, summarize, getJson } from './nws.js';
import * as P from './panels.js';

maplibregl.setWorkerUrl(workerUrl);
const $ = id => document.getElementById(id), H = 36e5, wide = matchMedia('(min-width:900px)');
const store = { get: () => { try { return JSON.parse(localStorage.wxproto ?? '{}'); } catch { return {}; } }, set: o => { try { localStorage.wxproto = JSON.stringify(o); } catch { /* private mode */ } } };
const saved = store.get();
const S = { mode: saved.mode === 'nerd' ? 'nerd' : 'easy', layer: LAYERS[saved.layer] ? saved.layer : 'radar', model: 'nbm', modelB: 'gfs', compare: 'off', t: Date.now(), place: saved.place ?? null,
  data: {}, sheet: 'hidden', panel: null, alertsOn: true, pressureOn: false, opacity: .8, playing: false };
const save = () => store.set({ mode: S.mode, layer: S.layer, place: S.place && { lng: S.place.lng, lat: S.place.lat, name: S.place.name, tz: S.place.tz } });

// ---------- time ----------
const tz = () => S.place?.tz ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
const fmts = new Map(); // building a formatter is slow, so keep each one
const dtf = o => { const k = tz() + JSON.stringify(o); if (!fmts.has(k)) fmts.set(k, new Intl.DateTimeFormat('en-US', { timeZone: tz(), ...o })); return fmts.get(k); };
const dayOf = t => dtf({ weekday: 'short' }).format(new Date(t));
const fmt = (t, o = {}) => dtf({ weekday: 'short', hour: 'numeric', minute: '2-digit', ...o }).format(new Date(t)).replace(':00', '').replace(',', '');
const zone = t => dtf({ timeZoneName: 'short' }).formatToParts(new Date(t)).find(p => p.type === 'timeZoneName').value;
const age = t => { const m = Math.round((Date.now() - t) / 6e4); return m < 1 ? 'just now' : m < 90 ? `${m} min old` : m < 2880 ? `${Math.round(m / 60)} h old` : `${Math.round(m / 1440)} days old`; };

// ---------- layer helpers ----------
let man, wms = {}, spc = null, notes = 0;
const def = () => LAYERS[S.layer], has = (m, v = S.layer) => !!man?.frames[v]?.[m];
function frames() {
  if (def().kind === 'grid') return (man?.frames[S.layer][S.model] ?? []).map(Date.parse);
  if (S.layer === 'spc') return (spc ?? []).map(d => d.t);
  return wms[S.layer] ?? [];
}
const nearest = (list, t) => list.reduce((a, b) => Math.abs(b - t) < Math.abs(a - t) ? b : a, list[0]);
const shownT = () => nearest(frames(), S.t);
const runOf = m => Date.parse(man.runs[m]);
function values(v = S.layer, t = shownT()) { // values under the tapped place for every saved model
  return ['hrrr', 'gfs', 'nbm'].map(m => { if (!has(m, v)) return { m, missing: true, v: null }; const key = G.keyOf(v, m, t), run = runOf(m);
    return { m, v: S.place ? G.valueAt(key, v, S.place.lng, S.place.lat) : null, run: new Date(run).toISOString().slice(11, 13) + 'Z', fh: 'f' + String((t - run) / H).padStart(3, '0') }; });
}
function say(msg, ms = 5000) { const n = ++notes; $('notice').textContent = msg; if (ms) setTimeout(() => n === notes && ($('notice').textContent = ''), ms); }

// ---------- map ----------
const HOME = { center: [-94.8191, 38.8814], zoom: 6.2 };
const map = new maplibregl.Map({ container: 'map', style, ...HOME, minZoom: 2.6, maxZoom: 14, dragRotate: false, pitchWithRotate: false, touchPitch: false, attributionControl: false, fadeDuration: 0, keyboard: true });
map.touchZoomRotate.disableRotation(); map.addControl(new maplibregl.AttributionControl({ compact: true }), 'top-right');
window.__wx = { map, S, G }; // for the measurement script
const pin = new maplibregl.Marker({ element: Object.assign(document.createElement('div'), { className: 'pin' }) });

const wmsUrl = (l, t) => `${l.wms}?service=WMS&version=1.1.1&request=GetMap&layers=${l.wmsLayer}&styles=&format=image/png&transparent=true&srs=EPSG:3857&width=512&height=512&time=${new Date(t).toISOString()}&bbox={bbox-epsg-3857}`;
const rasterId = (id, t) => `wms-${id}-${t}`;
const rasters = new Map(); let rasterShown = null;
function ensureRaster(id, t) {
  const rid = rasterId(id, t); if (rasters.has(rid)) return rid;
  map.addSource(rid, { type: 'raster', tiles: [wmsUrl(LAYERS[id], t)], tileSize: 512, maxzoom: 9 });
  map.addLayer({ id: rid, type: 'raster', source: rid, paint: { 'raster-opacity': 0, 'raster-fade-duration': 0 } }, WEATHER_BELOW); rasters.set(rid, { id, t }); return rid;
}
const ready = rid => new Promise(ok => { const f = () => map.getSource(rid) && map.isSourceLoaded(rid) ? (map.off('sourcedata', f), clearTimeout(z), ok()) : 0; const z = setTimeout(() => { map.off('sourcedata', f); ok(); }, 6000); map.on('sourcedata', f); f(); });
function setOpacity() { G.layer.opacity = S.opacity; if (rasterShown) map.setPaintProperty(rasterShown, 'raster-opacity', S.opacity); if (map.getLayer('spc-fill')) map.setPaintProperty('spc-fill', 'fill-opacity', S.opacity * .75); map.triggerRepaint(); }
function hideRasters(except) { for (const [r] of rasters) if (r !== except) map.setPaintProperty(r, 'raster-opacity', 0); rasterShown = except ?? null; }
function dropRasters(keep) { for (const [r] of rasters) if (!keep.includes(r)) { map.removeLayer(r); map.removeSource(r); rasters.delete(r); } }

let token = 0;
async function draw() { // the old frame stays up until the new one is ready
  const mine = ++token, l = def(), fs = frames(); paintDock(); if (!fs.length || !map.getLayer('grid')) return;
  const t = shownT(), i = fs.indexOf(t);
  if (l.kind === 'grid') {
    const cmp = S.compare !== 'off' && has(S.modelB) && S.modelB !== S.model, a = G.keyOf(S.layer, S.model, t), b = cmp ? G.keyOf(S.layer, S.modelB, t) : null, diff = cmp && S.compare === 'diff';
    const near = [1, -1, 2, 3].map(d => fs[i + d]).filter(Boolean).flatMap(x => [G.keyOf(S.layer, S.model, x), ...(cmp ? [G.keyOf(S.layer, S.modelB, x)] : [])]);
    G.cancelExcept([a, b, ...near]);
    try { if (!await G.layer.show({ a, b, mode: diff ? 2 : cmp ? 1 : 0, lut: diff ? diffLut() : lut(S.layer, man.variables[S.layer]), variable: S.layer, range: l.diff })) return; }
    catch (e) { if (mine === token && e.message !== 'cancelled') say(`${l.easy} did not load. The last image is still shown.`); return; }
    if (mine !== token) return; hideRasters(); showSpc(false); near.forEach(k => G.load(k).catch(() => {}));
  } else if (l.kind === 'wms') {
    const rid = ensureRaster(S.layer, t); await ready(rid); if (mine !== token) return;
    hideRasters(rid); setOpacity(); G.layer.hide(); showSpc(false);
    const near = [-1, 1, -2].map(d => fs[i + d]).filter(Boolean).map(x => ensureRaster(S.layer, x)); dropRasters([rid, ...near]);
  } else { showSpc(true, i); hideRasters(); G.layer.hide(); }
  window.__wx.drawn = performance.now(); if (S.pressureOn) drawPressure(); refreshPanel();
}

async function loadTimes(id) { // real image times, straight from the service
  const l = LAYERS[id]; if (wms[id]) return;
  try {
    const x = await (await fetch(`${l.wms}?service=WMS&version=1.3.0&request=GetCapabilities`, { signal: AbortSignal.timeout(12000) })).text(), doc = new DOMParser().parseFromString(x, 'text/xml');
    const lay = [...doc.querySelectorAll('Layer')].findLast(e => [...e.children].some(c => c.tagName === 'Name' && c.textContent === l.wmsLayer));
    const all = [...lay.querySelectorAll('Dimension')].find(d => d.getAttribute('name') === 'time').textContent.trim().split(',').map(Date.parse).filter(Boolean).sort((a, b) => a - b), end = all.at(-1);
    const pick = new Set(); for (let k = 0; k <= 120; k += l.step) pick.add(nearest(all, end - k * 6e4)); wms[id] = [...pick].sort((a, b) => a - b);
  } catch { say(`${l.easy} is not responding. NOAA may be delayed. Try again in a minute.`, 8000); }
}
async function loadSpc() {
  if (spc) return; const out = [];
  await Promise.all([1, 2, 3].map(async d => { try { const g = await getJson(`https://www.spc.noaa.gov/products/outlook/day${d}otlk_cat.nolyr.geojson`), p = g.features[0].properties; out.push({ d, g, t: Date.parse(p.VALID_ISO), end: Date.parse(p.EXPIRE_ISO), issued: Date.parse(p.ISSUE_ISO) }); } catch { say(`SPC Day ${d} outlook did not load, so it is left out.`, 8000); } }));
  if (out.length) spc = out.sort((a, b) => a.t - b.t);
}
function showSpc(on, i) {
  if (on) { const g = spc[i].g; if (map.getSource('spc')) map.getSource('spc').setData(g); else { map.addSource('spc', { type: 'geojson', data: g });
    map.addLayer({ id: 'spc-fill', type: 'fill', source: 'spc', paint: { 'fill-color': ['get', 'fill'], 'fill-opacity': .6 } }, WEATHER_BELOW); map.addLayer({ id: 'spc-line', type: 'line', source: 'spc', paint: { 'line-color': ['get', 'stroke'], 'line-width': 2 } }, WEATHER_BELOW); } }
  for (const k of ['spc-fill', 'spc-line']) if (map.getLayer(k)) map.setLayoutProperty(k, 'visibility', on ? 'visible' : 'none');
}
async function drawPressure() {
  const m = has(S.model, 'pressure') ? S.model : 'hrrr', list = man.frames.pressure[m].map(Date.parse), t = nearest(list, shownT());
  const g = await (await fetch(`/sample/${G.keyOf('pressure', m, t)}.json`)).json(); if (!S.pressureOn) return;
  if (map.getSource('pressure')) map.getSource('pressure').setData(g); else { map.addSource('pressure', { type: 'geojson', data: g });
    map.addLayer({ id: 'pr-line', type: 'line', source: 'pressure', filter: ['==', ['geometry-type'], 'LineString'], paint: { 'line-color': '#14262e', 'line-width': 1.3, 'line-opacity': .75 } }, 'p-village');
    map.addLayer({ id: 'pr-num', type: 'symbol', source: 'pressure', filter: ['==', ['geometry-type'], 'LineString'], layout: { 'symbol-placement': 'line', 'text-field': ['to-string', ['get', 'hpa']], 'text-font': ['Noto Sans Regular'], 'text-size': 11 }, paint: { 'text-color': '#14262e', 'text-halo-color': '#fff', 'text-halo-width': 1.5 } });
    map.addLayer({ id: 'pr-hl', type: 'symbol', source: 'pressure', filter: ['has', 'kind'], layout: { 'text-field': ['concat', ['get', 'kind'], '\n', ['to-string', ['get', 'hpa']]], 'text-font': ['Noto Sans Bold'], 'text-size': 19 }, paint: { 'text-color': ['match', ['get', 'kind'], 'H', '#1b4f8f', '#a3231b'], 'text-halo-color': '#fff', 'text-halo-width': 2 } }); }
  togglePressure();
}
const togglePressure = () => { for (const k of ['pr-line', 'pr-num', 'pr-hl']) if (map.getLayer(k)) map.setLayoutProperty(k, 'visibility', S.pressureOn ? 'visible' : 'none'); };
async function loadWarnings() {
  const u = "https://mapservices.weather.noaa.gov/eventdriven/rest/services/WWA/watch_warn_adv/MapServer/1/query?where=sig%3D%27W%27&outFields=prod_type,sig&returnGeometry=true&maxAllowableOffset=0.03&geometryPrecision=2&outSR=4326&f=geojson";
  try { const g = await getJson(u); if (!g.features) throw 0; map.addSource('warn', { type: 'geojson', data: g });
    map.addLayer({ id: 'warn-case', type: 'line', source: 'warn', paint: { 'line-color': '#fff', 'line-width': 3.6, 'line-opacity': .85 } }, 'p-village'); map.addLayer({ id: 'warn', type: 'line', source: 'warn', paint: { 'line-color': '#a3231b', 'line-width': 1.7 } }, 'p-village'); toggleWarn(); }
  catch { say('Warning outlines did not load. Tap a place to check its alerts, or go to weather.gov.', 8000); }
}
const toggleWarn = () => { for (const k of ['warn', 'warn-case']) if (map.getLayer(k)) map.setLayoutProperty(k, 'visibility', S.alertsOn ? 'visible' : 'none'); };

// ---------- dock ----------
function stampLong() { const l = def(), t = shownT(); return !t ? '' : l.window ? `the 6 hours ending ${fmt(t)} ${zone(t)}` : `${fmt(t)} ${zone(t)}`; }
function paintDock() {
  const l = def(), fs = frames(), t = fs.length ? shownT() : null, nerd = S.mode === 'nerd', cmp = S.compare !== 'off' && l.kind === 'grid' && has(S.modelB);
  document.body.dataset.mode = S.mode; for (const b of $('modes').querySelectorAll('[data-mode]')) b.setAttribute('aria-pressed', b.dataset.mode === S.mode);
  $('layerName').textContent = nerd ? l.nerd : l.easy; $('modelBtn').disabled = l.kind !== 'grid'; $('modelName').textContent = l.kind !== 'grid' ? 'Observed' : cmp ? `${MODELS[S.model].name} / ${MODELS[S.modelB].name}` : MODELS[S.model].name; if (S.layer === 'spc') $('modelName').textContent = 'SPC';
  $('when').textContent = t ? `${l.window ? '6 h to ' : ''}${fmt(t)} ${zone(t)}` : 'Loading';
  let src = ''; if (t) { if (l.kind === 'grid') { const r = runOf(S.model), z = new Date(r).toISOString(); src = nerd ? `Saved sample. ${MODELS[S.model].name} ${z.slice(5, 10)} ${z.slice(11, 13)}Z, f${String((t - r) / H).padStart(3, '0')}, run ${age(r)}` : `Saved sample, ${MODELS[S.model].name}, run ${fmt(r)}`; }
    else if (S.layer === 'spc') { const d = spc[fs.indexOf(t)]; src = `Live. SPC Day ${d.d}, issued ${fmt(d.issued)}`; } else src = nerd ? `Live. ${l.source}, ${age(t)}` : `Live, ${age(t)}`; }
  $('src').textContent = src; $('src').title = src;
  const r = $('range'); r.max = Math.max(0, fs.length - 1); r.value = t ? fs.indexOf(t) : 0; r.setAttribute('aria-valuetext', $('when').textContent);
  const lg = P.legendHtml(ctx(), S.layer === 'spc' && spc && t ? spc[fs.indexOf(t)].g.features : null); if ($('legend').ariaLabel !== lg.label) { $('legend').innerHTML = lg.html; $('legend').ariaLabel = lg.label; }
  $('divider').hidden = !(cmp && S.compare === 'swipe'); if (cmp) { $('divider').querySelector('.tagA').textContent = MODELS[S.model].name; $('divider').querySelector('.tagB').textContent = MODELS[S.modelB].name; }
  drawTicks(fs, t); const h = $('dock').offsetHeight; document.documentElement.style.setProperty('--dock', h + 'px');
}
function drawTicks(fs, t) {
  const c = $('ticks'), w = c.clientWidth, h = c.clientHeight, d = devicePixelRatio, g = c.getContext('2d'); c.width = w * d; c.height = h * d; g.scale(d, d); g.font = '600 12px "Public Sans Variable",sans-serif'; g.textAlign = 'center';
  if (!fs.length) return; const pad = 12, x = i => fs.length < 2 ? w / 2 : pad + (w - 2 * pad) * i / (fs.length - 1); g.fillStyle = '#d5dcdb'; g.fillRect(pad, 20, w - 2 * pad, 4); let last = -99;
  const days = fs.map(dayOf), dayAt = i => i > 0 && days[i] !== days[i - 1], nearDay = i => fs.some((_, k) => k !== i && dayAt(k) && Math.abs(x(k) - x(i)) < 40);
  fs.forEach((f, i) => { const day = dayAt(i); g.fillStyle = f <= Date.now() || day ? '#50646d' : '#94a5a9'; g.fillRect(x(i) - .75, day ? 13 : 16, 1.5, day ? 18 : 12);
    const lab = S.layer === 'spc' ? 'Day ' + spc[i].d : day ? days[i] : fmt(f, { weekday: undefined }).replace(/ ([AP])M/, '$1').toLowerCase(); if (day || x(i) - last > 46 && !nearDay(i) && !(i > fs.length - 3 && i < fs.length - 1 && fs.length > 8)) { g.fillStyle = '#50646d'; g.textAlign = i === 0 ? 'left' : i === fs.length - 1 ? 'right' : 'center'; g.fillText(lab, x(i) + (i === 0 ? -10 : i === fs.length - 1 ? 10 : 0), 41); last = x(i); } });
  const cx = x(fs.indexOf(t)); g.fillStyle = '#14262e'; g.beginPath(); g.arc(cx, 22, 10, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(cx, 22, 3.5, 0, 7); g.fill();
}
function setIndex(i) { const fs = frames(); if (!fs.length) return; const t = fs[Math.max(0, Math.min(fs.length - 1, i))]; if (t === shownT()) return; S.t = t; draw(); }
const scrub = $('scrub'); let rafX = null;
const scrubTo = e => { const b = scrub.getBoundingClientRect(), n = frames().length; if (rafX === null) requestAnimationFrame(() => { setIndex(Math.round((rafX - b.left - 12) / (b.width - 24) * (n - 1))); rafX = null; }); rafX = e.clientX; };
scrub.addEventListener('pointerdown', e => { stop(); scrub.setPointerCapture(e.pointerId); $('range').focus({ focusVisible: false, preventScroll: true }); scrubTo(e); });
scrub.addEventListener('pointermove', e => scrub.hasPointerCapture(e.pointerId) && scrubTo(e));
$('range').addEventListener('input', e => { stop(); setIndex(+e.target.value); });
let timer; const stop = () => { S.playing = false; clearTimeout(timer); $('play').classList.remove('on'); $('play').ariaLabel = 'Play'; };
$('play').onclick = () => { if (S.playing) return stop(); S.playing = true; $('play').classList.add('on'); $('play').ariaLabel = 'Pause'; const go = async () => { if (!S.playing) return; const fs = frames(), i = fs.indexOf(shownT()); S.t = fs[(i + 1) % fs.length]; await draw(); timer = setTimeout(go, i + 2 === fs.length ? 1100 : 420); }; go(); };

// ---------- choices + undo ----------
const undo = []; const snap = () => { undo.push({ layer: S.layer, model: S.model, modelB: S.modelB, compare: S.compare, t: S.t, place: S.place, cam: { center: map.getCenter(), zoom: map.getZoom() } }); if (undo.length > 20) undo.shift(); $('undo').hidden = false; };
$('undo').onclick = () => { const u = undo.pop(); $('undo').hidden = !undo.length; if (!u) return; const { cam, place, ...rest } = u; Object.assign(S, rest); map.easeTo(cam); if (place !== S.place) place ? setPlace(place, { quiet: true }) : clearPlace(); chooseLayer(S.layer, { quiet: true }); };
async function chooseLayer(id, { quiet } = {}) {
  if (!quiet) { snap(); stop(); } S.layer = id; const l = def(); save();
  if (l.kind === 'grid' && !has(S.model)) { const was = MODELS[S.model].name; S.model = 'nbm'; say(`${was} does not publish ${l.easy.toLowerCase()}, so this shows NBM.`); }
  if (l.kind === 'grid' && !has(S.modelB) && S.compare !== 'off') { S.compare = 'off'; say(`${MODELS[S.modelB].name} does not publish ${l.easy.toLowerCase()}. Compare is off.`); }
  paintDock(); refreshPanel(); if (l.kind === 'wms') await loadTimes(id); if (id === 'spc') await loadSpc(); if (S.layer === id) await draw(); loadPointFrames();
}
function setMode(m) { S.mode = m; save(); paintDock(); if (['place', 'layers', 'models', 'help'].includes(S.panel)) { if (m === 'easy' && S.panel === 'models') S.panel = 'layers'; refreshPanel(true); } loadPointFrames(); }

// ---------- place ----------
let ctl;
async function setPlace(pl, { quiet, fly } = {}) {
  ctl?.abort(); ctl = new AbortController(); S.place = { ...pl, name: pl.name ?? 'Selected place' }; S.data = {}; pin.setLngLat([pl.lng, pl.lat]).addTo(map); save();
  openPanel('place', S.sheet === 'hidden' ? 'half' : S.sheet); if (fly) map.flyTo({ center: [pl.lng, pl.lat], zoom: Math.max(map.getZoom(), 7.5), offset: offset(), duration: matchMedia('(prefers-reduced-motion:reduce)').matches ? 0 : 900 }); else if (!quiet) keepVisible();
  loadPointFrames(); const mine = S.place;
  await loadPlace(pl.lng, pl.lat, ctl.signal, d => { if (S.place !== mine) return; S.data = d; if (d.point) { const r = d.point.relativeLocation?.properties; if (mine.name === 'Selected place' && r) mine.name = `Near ${r.city}, ${r.state}`; if (d.point.timeZone && mine.tz !== d.point.timeZone) { mine.tz = d.point.timeZone; paintDock(); } save(); } refreshPanel(); });
}
function clearPlace() { ctl?.abort(); S.place = null; pin.remove(); save(); setSheet('hidden'); }
function loadPointFrames() { // values for the meteogram and the agreement line
  if (!S.place || !man) return; const want = [], wantT = nearest(man.frames.temp.nbm.map(Date.parse), Math.max(Date.now(), S.t)); ['hrrr', 'gfs', 'nbm'].forEach(m => want.push(G.keyOf('temp', m, wantT)));
  if (def().kind === 'grid') for (const m of ['hrrr', 'gfs', 'nbm']) if (has(m)) { if (S.mode === 'nerd') man.frames[S.layer][m].forEach(t => want.push(G.keyOf(S.layer, m, Date.parse(t)))); else want.push(G.keyOf(S.layer, m, shownT())); }
  let q; want.forEach(k => G.load(k, true).then(() => { clearTimeout(q); q = setTimeout(refreshPanel, 60); }).catch(() => {}));
}
const vh = () => innerHeight, dockH = () => $('dock').offsetHeight;
const offset = () => wide.matches ? [200, 0] : [0, -(dockH() + heightOf(S.sheet)) / 2 + 10];
function keepVisible() { if (!S.place) return; const p = map.project([S.place.lng, S.place.lat]), bottom = vh() - dockH() - heightOf(S.sheet) - 40; if (wide.matches ? p.x < 440 : p.y > bottom || p.y < 50) map.easeTo({ center: [S.place.lng, S.place.lat], offset: offset(), duration: 260 }); }

// A single tap picks a place, but waits a moment so double-tap zoom never drops a pin. The ring shows at once.
// On touch screens the browser drops the second click of a double-tap and only the zoom starts (up to 500 ms later),
// so a zoom right after a tap also takes back any pin that tap dropped.
let tap, first = null;
function cancelTap() { if (!first || performance.now() - first.at > 560) return; clearTimeout(tap); const f = first; first = null; if (!f.placed) return; undo.length = f.depth; $('undo').hidden = !undo.length; f.before ? setPlace(f.before, { quiet: true }) : clearPlace(); }
map.on('zoomstart', cancelTap);
map.on('click', e => { if (first && performance.now() - first.at < 500) return cancelTap(); const f = first = { at: performance.now(), before: S.place, depth: undo.length };
  const r = Object.assign(document.createElement('div'), { className: 'ring', style: `left:${e.point.x}px;top:${e.point.y}px` }); document.body.append(r); setTimeout(() => r.remove(), 500);
  tap = setTimeout(() => { f.placed = true; if (S.place) snap(); setPlace({ lng: e.lngLat.lng, lat: e.lngLat.lat }); }, 280); });
map.getCanvas().addEventListener('keydown', e => { if (e.key === 'Enter') { const c = map.getCenter(); setPlace({ lng: c.lng, lat: c.lat }); } });
$('locBtn').onclick = () => { if (!isSecureContext) return say('My location needs a secure page. It works on localhost, but not over your home network address. Use search instead.', 8000);
  say('Finding you', 0); navigator.geolocation.getCurrentPosition(p => { say(''); snap(); setPlace({ lng: p.coords.longitude, lat: p.coords.latitude }, { fly: true }); }, e => say(e.code === 1 ? 'Location is turned off for this page. Search for a place instead.' : 'Your location was not found. Search for a place instead.', 7000), { timeout: 10000, maximumAge: 3e5 }); };

// ---------- sheet ----------
const heightOf = p => ({ hidden: 0, peek: 82, half: Math.round((vh() - dockH()) * .5), full: vh() - dockH() - 110 })[p];
function setSheet(p) {
  S.sheet = p; const s = $('sheet'), full = heightOf('full'); s.dataset.pos = document.body.dataset.sheet = p; s.inert = p === 'hidden'; document.documentElement.style.setProperty('--full', full + 'px'); s.style.transform = p === 'hidden' ? '' : `translateY(${full - heightOf(p)}px)`;
  $('sheetBody').style.maxHeight = wide.matches ? '' : Math.max(0, heightOf(p) - 60) + 'px'; document.documentElement.style.setProperty('--lift', heightOf(p) + 'px'); $('gripBtn').ariaLabel = p === 'full' ? 'Shrink details' : 'Expand details'; $('helpBtn').setAttribute('aria-pressed', S.panel === 'help' && p !== 'hidden');
}
let lastFocus; function openPanel(name, pos = 'half') { if (S.sheet === 'hidden') lastFocus = document.activeElement; S.panel = name; setSheet(pos === 'peek' && name !== 'place' ? 'half' : pos); $('sheetBody').scrollTop = 0; refreshPanel(true); }
function closePanel() { if (S.panel !== 'place' && S.place) { S.panel = 'place'; setSheet('peek'); refreshPanel(true); } else { setSheet('hidden'); lastFocus?.focus?.({ preventScroll: true }); } }
$('close').onclick = closePanel; $('gripBtn').onclick = () => { if (!moved) { setSheet(S.sheet === 'peek' ? 'half' : S.sheet === 'half' ? 'full' : 'peek'); keepVisible(); } };
addEventListener('keydown', e => e.key === 'Escape' && S.sheet !== 'hidden' && closePanel());
let drag = null, moved = false; // handle drags the sheet; content drags it only from the very top
const startDrag = (e, fromBody) => { if (wide.matches || e.target.closest('#close')) return; moved = false; drag = { y: e.clientY, h: heightOf(S.sheet), v: 0, ly: e.clientY, lt: e.timeStamp, id: e.pointerId, fromBody, on: !fromBody }; };
const moveDrag = e => { if (!drag || e.pointerId !== drag.id) return; const dy = drag.y - e.clientY; if (Math.abs(dy) > 5) { moved = true; if (!$('grip').hasPointerCapture(e.pointerId)) $('grip').setPointerCapture(e.pointerId); } if (!moved) return; drag.v = (drag.ly - e.clientY) / Math.max(1, e.timeStamp - drag.lt); drag.ly = e.clientY; drag.lt = e.timeStamp;
  const full = heightOf('full'), h = Math.min(full, Math.max(40, drag.h + dy)); drag.now = h; $('sheet').classList.add('drag'); $('sheet').style.transform = `translateY(${full - h}px)`; $('sheetBody').style.maxHeight = Math.max(0, h - 60) + 'px'; };
const endDrag = () => { if (!drag) return; $('sheet').classList.remove('drag'); if (moved) { const h = drag.now + drag.v * 180, o = ['peek', 'half', 'full'], p = o.reduce((a, b) => Math.abs(heightOf(b) - h) < Math.abs(heightOf(a) - h) ? b : a); if (drag.now < 45) closePanel(); else { setSheet(p); keepVisible(); } setTimeout(() => moved = false, 0); } drag = null; };
$('grip').addEventListener('pointerdown', e => startDrag(e)); $('grip').addEventListener('pointermove', moveDrag); for (const n of ['pointerup', 'pointercancel']) $('grip').addEventListener(n, endDrag);

function ctx() { const l = def(), t = frames().length ? shownT() : null; const c = { ...S, layerDef: l, has: m => has(m), fmt, summary: p => summarize(p, x => fmt(x)), stampLong: stampLong(), values: l.kind === 'grid' && t && man ? values() : [] };
  if (l.kind === 'grid' && man) c.runText = `${new Date(runOf(S.model)).toISOString().slice(0, 13).replace('T', ' ')}Z, ${age(runOf(S.model))}`;
  if (S.place && man) { const ft = nearest(man.frames.temp.nbm.map(Date.parse), Math.max(Date.now(), S.t)), v = values('temp', ft); if (v.every(x => x.v !== undefined)) c.confidence = { t: ft, values: v, layerDef: LAYERS.temp }; } return c; }
function refreshPanel(force) {
  if (S.sheet === 'hidden' || S.panel === 'search' && !force) return; const c = ctx(), b = $('sheetBody'), act = document.activeElement?.id;
  const heads = { layers: ['Choose a layer', 'One main layer shows at a time'], models: ['Models and compare', def().nerd], help: ['Help Me Understand', 'About what is on screen now'], search: ['Find a place', 'City, state or ZIP code'] };
  let title, sub, hot = false; if (S.panel === 'place') { title = S.place.name; const a = S.data.alerts; const s = S.data.hourly && summarize(S.data, x => fmt(x)); if (a?.length) { sub = a[0].event + (a.length > 1 ? ` and ${a.length - 1} more` : ''); hot = true; } else sub = s ? `${s.now.temperature}°F. ${s.head}` : S.data.pointError ? 'Forecast not available' : 'Loading the NWS forecast'; } else [title, sub] = heads[S.panel];
  $('sheetHead').innerHTML = `<h2>${P.esc(title)}</h2><p${hot ? ' class="hot"' : ''}>${P.esc(sub)}</p>`;
  const html = S.panel === 'place' ? (S.mode === 'easy' ? P.easyPlace(S.data, c) : P.nerdPlace(S.data, c)) : S.panel === 'layers' ? P.layersPanel(c) : S.panel === 'models' ? P.modelsPanel(c) : S.panel === 'help' ? P.helpPanel(c) : '<label for="q" class="fine">City, state or ZIP code</label><input id="q" type="search" autocomplete="off" enterkeyhint="search" placeholder="Olathe or 66061"><div class="results"></div>';
  if (b.dataset.html !== html || force) { const open = new Set([...b.querySelectorAll('details[open] summary strong')].map(x => x.textContent)), top = b.scrollTop; b.innerHTML = html; b.dataset.html = ''; b._h = html; b.querySelectorAll('details').forEach(d => open.has(d.querySelector('strong').textContent) && (d.open = true)); b.scrollTop = top; if (act && act !== 'sheetBody') b.querySelector('#' + CSS.escape(act))?.focus({ preventScroll: true }); }
  if ($('meteo')) meteogram($('meteo'));
}
function meteogram(cv) {
  const w = cv.clientWidth, h = cv.clientHeight, d = devicePixelRatio, g = cv.getContext('2d'); cv.width = w * d; cv.height = h * d; g.scale(d, d); const l = def(), css = getComputedStyle(document.documentElement), ser = {}; let n = 0, all = 0;
  for (const m of ['hrrr', 'gfs', 'nbm']) if (has(m)) ser[m] = man.frames[S.layer][m].map(t => { const v = G.valueAt(G.keyOf(S.layer, m, Date.parse(t)), S.layer, S.place.lng, S.place.lat); all++; if (v !== undefined) n++; return [Date.parse(t), v ?? null]; });
  const ts = ser.nbm.map(x => x[0]); if (S.layer === 'temp' && S.data.hourly) ser.nws = S.data.hourly.periods.map(p => [Date.parse(p.startTime), p.temperature]).filter(p => p[0] >= ts[0] && p[0] <= ts.at(-1));
  const v = Object.values(ser).flat().map(x => x[1]).filter(x => x != null); g.font = '12px "Public Sans Variable",sans-serif'; g.fillStyle = '#50646d'; if (!v.length) return g.fillText(n < all ? 'Loading saved values' : 'No data at this place', 8, 24);
  let lo = Math.min(...v), hi = Math.max(...v); if (S.layer !== 'temp') lo = 0; const pad = Math.max((hi - lo) * .1, l.digits ? .02 : 2); hi += pad; if (S.layer === 'temp') lo -= pad; const L = 36, B = 22, X = t => L + (w - L - 8) * (t - ts[0]) / (ts.at(-1) - ts[0]), Y = y => 8 + (h - B - 8) * (1 - (y - lo) / (hi - lo));
  g.strokeStyle = '#d5dcdb'; g.lineWidth = 1; for (let i = 0; i < 4; i++) { const y = lo + (hi - lo) * i / 3; g.beginPath(); g.moveTo(L, Y(y)); g.lineTo(w - 8, Y(y)); g.stroke(); g.textAlign = 'right'; g.fillText(y.toFixed(l.digits), L - 6, Y(y) + 4); }
  g.textAlign = 'center'; ts.forEach((t, i) => { if (i % Math.ceil(ts.length / 4) === 0) { g.textAlign = i ? 'center' : 'left'; g.fillText(fmt(t), X(t), h - 4); } }); g.strokeStyle = '#14262e'; g.setLineDash([2, 3]); g.beginPath(); g.moveTo(X(shownT()), 4); g.lineTo(X(shownT()), h - B); g.stroke();
  const dash = { hrrr: [], gfs: [7, 4], nbm: [2, 3], nws: [] }; for (const [m, p] of Object.entries(ser)) { g.setLineDash(dash[m]); g.strokeStyle = m === 'nws' ? '#14262e' : css.getPropertyValue('--' + m); g.lineWidth = m === 'nws' ? 1.2 : 2.4; g.beginPath(); let pen = false; for (const [t, y] of p) { if (y == null) { pen = false; continue; } pen ? g.lineTo(X(t), Y(y)) : g.moveTo(X(t), Y(y)); pen = true; } g.stroke(); }
}
$('sheetBody').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.layer) { chooseLayer(d.layer); if (!wide.matches) closePanel(); } else if (d.model) { snap(); S.model = d.model; if (S.modelB === S.model) S.modelB = Object.keys(MODELS).find(m => m !== S.model && has(m)); draw(); refreshPanel(true); }
  else if (d.modelb) { S.modelB = d.modelb; draw(); refreshPanel(true); } else if (d.cmp) { snap(); S.compare = d.cmp; if (!has(S.modelB) || S.modelB === S.model) S.modelB = Object.keys(MODELS).find(m => m !== S.model && has(m)); if (d.cmp === 'swipe') setSplit(.5); draw(); refreshPanel(true); }
  else if (d.act === 'retry') setPlace(S.place, { quiet: true }); else if (d.act === 'layers') openPanel('layers'); else if (d.i) { const [name, st, la, lo] = found[d.i]; snap(); S.panel = 'place'; setSheet('half'); setPlace({ lng: lo, lat: la, name: st ? `${name}, ${st}` : `ZIP ${name}` }, { fly: true }); }
});
$('sheetBody').addEventListener('input', e => { const x = e.target; if (x.id === 'op') { S.opacity = x.value / 100; setOpacity(); } else if (x.dataset.top === 'alerts') { S.alertsOn = x.checked; toggleWarn(); } else if (x.dataset.top === 'pressure') { S.pressureOn = x.checked; x.checked ? drawPressure() : togglePressure(); } else if (x.id === 'q') search(x.value); });
$('sheetBody').addEventListener('keydown', e => { if (e.target.id === 'q' && e.key === 'Enter') $('sheetBody').querySelector('.results button')?.click(); });
$('layerBtn').onclick = () => openPanel('layers', 'full'); $('modelBtn').onclick = () => openPanel('models', 'full'); $('helpBtn').onclick = () => S.panel === 'help' && S.sheet !== 'hidden' ? closePanel() : (openPanel('help', 'half'), loadPointFrames());
$('modes').addEventListener('click', e => e.target.dataset.mode && setMode(e.target.dataset.mode));

// ---------- search (US Census place list, on the device) ----------
let places, found = []; const plain = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[.'’]/g, '').replace(/\bsaint\b/g, 'st');
const getPlaces = () => places ??= fetch('/places.json').then(r => r.json()).then(j => ({ ...j, keys: j.places.map(p => plain(p[0])) })).catch(e => { places = null; throw e; });
$('searchBtn').onclick = () => { openPanel('search', 'full'); $('q').focus(); getPlaces().catch(() => {}); };
async function search(q) {
  q = plain(q.trim()); const box = $('sheetBody').querySelector('.results'); if (q.length < 2) { box.innerHTML = ''; return; } let P0; try { P0 = await getPlaces(); } catch { box.innerHTML = '<p>The place list did not load. Tap the map instead.</p>'; return; } if (!$('q') || plain($('q').value.trim()) !== q) return;
  if (/^\d+$/.test(q)) found = P0.zips.filter(z => z[0].startsWith(q)).slice(0, 8).map(([z, a, o]) => [z, '', a, o]);
  else { const m = q.match(/^(.+?)[, ]+([a-z]{2})$/), hit = (n, st) => { const o = []; for (let i = 0; i < P0.keys.length && o.length < 8; i++) if (P0.keys[i].startsWith(n) && (!st || P0.places[i][1].toLowerCase() === st)) o.push(P0.places[i]); return o; }; found = m ? hit(m[1], m[2]) : []; if (!found.length) found = hit(q.replace(/,.*$/, '')); }
  box.innerHTML = found.map((p, i) => `<button data-i="${i}"><strong>${P.esc(p[0])}</strong><span>${P.esc(p[1])}</span></button>`).join('') || '<p>No match. Check the spelling, or tap the map.</p>';
}

// ---------- swipe divider ----------
function setSplit(f) { G.layer.split = Math.max(.04, Math.min(.96, f)); const d = $('divider'); d.style.left = G.layer.split * 100 + '%'; d.ariaValueNow = Math.round(G.layer.split * 100); map.triggerRepaint(); }
$('divider').addEventListener('pointerdown', e => $('divider').setPointerCapture(e.pointerId)); $('divider').addEventListener('pointermove', e => $('divider').hasPointerCapture(e.pointerId) && setSplit(e.clientX / innerWidth));
$('divider').addEventListener('keydown', e => { const k = { ArrowLeft: -.05, ArrowRight: .05 }[e.key]; if (k) setSplit(G.layer.split + k); }); setSplit(.5);

// ---------- start ----------
new ResizeObserver(() => { map.resize(); paintDock(); setSheet(S.sheet); }).observe(document.body);
paintDock(); const styled = new Promise(ok => map.once('style.load', ok));
 map.on('render', () => { if (!window.__wx.loaded && map.isStyleLoaded() !== undefined && map.getSource('omt') && map.isSourceLoaded('omt') && map.queryRenderedFeatures({ layers: ['state-line'] }).length) window.__wx.loaded = performance.now(); });
map.on('error', e => { if (/openfreemap/.test(e.error?.url ?? e.error?.message ?? '')) say('The background map is slow to respond. Weather still works.'); });
G.manifest().then(async m => { man = m; await styled; G.addGrid(map); if (S.place) { pin.setLngLat([S.place.lng, S.place.lat]).addTo(map); map.jumpTo({ center: [S.place.lng, S.place.lat] }); setPlace(S.place, { quiet: true }); setSheet('peek'); }
  await chooseLayer(S.layer, { quiet: true }); window.__wx.firstLayer = performance.now(); loadWarnings(); (window.requestIdleCallback ?? setTimeout)(() => getPlaces().catch(() => {})); });

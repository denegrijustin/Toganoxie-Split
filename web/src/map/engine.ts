import * as maplibregl from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import { feature } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import type { Feature, FeatureCollection } from 'geojson';
import { style, WEATHER_BELOW, OUTLINES_BELOW } from './style';
import { LAYERS, ALERT_STYLE, type LayerId } from '../lib/layers';
import { nextDensity, saveDensity, savedDensity } from '../lib/density';
import { get, subscribe, type State } from '../lib/store';

import { framesOf, shownTime, pickPoint, unpick, say } from '../lib/actions';
// The map lives outside React on purpose: panel updates can never reload, move or stutter it.
maplibregl.setWorkerUrl(workerUrl);
const HOME = { center: [-94.8191, 38.8814] as [number, number], zoom: 6.2 };
export let map: maplibregl.Map;
const pin = Object.assign(document.createElement('div'), { className: 'pin' }); let marker: maplibregl.Marker;

// ---- radar tiles are recolored in workers ----
const pool = [0, 1].map(() => new Worker(new URL('../lib/radar.worker.ts', import.meta.url), { type: 'module' })); let seq = 0;
const jobs = new Map<number, { ok: (b: ImageBitmap) => void; no: (e: Error) => void }>();
for (const w of pool) w.onmessage = (e: MessageEvent<{ id: number; bmp?: ImageBitmap; error?: string }>) => { const j = jobs.get(e.data.id); jobs.delete(e.data.id); if (e.data.bmp) j ? j.ok(e.data.bmp) : e.data.bmp.close(); else j?.no(new Error(e.data.error)); };
maplibregl.addProtocol('radar', (req, abort) => new Promise((ok, no) => {
  const id = ++seq, safe = req.url.startsWith('radar://safe'), low = /^radar:\/\/\w+low\//.test(req.url), url = 'https://' + req.url.replace(/^radar:\/\/\w+\//, ''); let h = 0; for (const c of url.slice(-60)) h = h * 31 + c.charCodeAt(0) | 0; const w = pool[h & 1];
  jobs.set(id, { ok: b => ok({ data: b }), no }); w.postMessage({ id, url, safe, low });
  abort.signal.addEventListener('abort', () => { w.postMessage({ id, cancel: true }); jobs.delete(id); no(new DOMException('Aborted', 'AbortError')); });
}));

// ---- timed image layers: the old frame stays until the new one is fully loaded ----
const rasters = new Map<string, number>(); let shown: string | null = null, token = 0, uses = 0;
// Radar comes in two versions made from one download: half detail while the map or the time moves, full detail once it settles.
const rasterKey = (id: LayerId, t: number, s: State, low: boolean) => `r-${id}-${id === 'radar' && s.noaaColors ? 'n' : 's'}-${t}${low ? '-low' : ''}`;
function ensureRaster(id: LayerId, t: number, s: State, low = id === 'radar') {
  const k = rasterKey(id, t, s, low), had = rasters.has(k); rasters.set(k, ++uses); if (had) return k;
  const w = LAYERS[id].wms!, u = `${w.url}?service=WMS&version=1.1.1&request=GetMap&layers=${w.layer}&styles=&format=image/png&transparent=true&srs=EPSG:3857&width=512&height=512&time=${new Date(t).toISOString()}&bbox={bbox-epsg-3857}`;
  // Radar pixels are about 1 km, so zoom 7 at 512 px already holds full detail. Deeper zooms reuse those tiles.
  map.addSource(k, { type: 'raster', tiles: [id === 'radar' ? u.replace('https://', `radar://${s.noaaColors ? 'noaa' : 'safe'}${low ? 'low' : ''}/`) : u], tileSize: 512, maxzoom: id === 'radar' ? 7 : 6, bounds: [-180, 5, -30, 73] });
  map.addLayer({ id: k, type: 'raster', source: k, paint: { 'raster-opacity': 0, 'raster-fade-duration': 0, 'raster-resampling': id === 'radar' ? 'nearest' : 'linear' } }, WEATHER_BELOW);
  return k;
}
const failed = new Set<string>();
const ready = (k: string) => new Promise<boolean>(ok => {
  const done = (v: boolean) => { map.off('sourcedata', f); map.off('error', f); clearTimeout(timer); ok(v); }, f = () => { if (!map.getSource(k) || failed.has(k)) done(false); else if (map.isSourceLoaded(k)) done(true); };
  const timer = setTimeout(() => done(false), 12000); map.on('sourcedata', f); map.on('error', f); f();
});
function trim(keep: string[]) { const extra = [...rasters].filter(([k]) => !keep.includes(k)).sort((a, b) => b[1] - a[1]).slice(3); for (const [k] of extra) { map.removeLayer(k); map.removeSource(k); rasters.delete(k); failed.delete(k); } }
let settle = 0, moving = false;
/** Swaps in full detail once nothing has moved for a moment. */
function sharpen() {
  clearTimeout(settle); settle = window.setTimeout(async () => {
    const s = get(), mine = token, t = shownTime(s); if (s.layer !== 'radar' || t === null || s.playing || moving) return;
    const low = rasterKey('radar', t, s, true), k = rasterKey('radar', t, s, false); if (shown !== low) return;
    ensureRaster('radar', t, s, false); vis(k, true); failed.delete(k);
    if (await ready(k) && mine === token && !moving && shown === low) { reveal(k); w.sharp = performance.now(); }
  }, 180);
}
function soften() { if (shown?.startsWith('r-radar') && !shown.endsWith('-low') && rasters.has(shown + '-low')) { const full = shown; reveal(full + '-low'); vis(full, false); } }
function reveal(k: string | null) { for (const r of rasters.keys()) map.setPaintProperty(r, 'raster-opacity', r === k ? get().opacity : 0); shown = k; }

/** Resolves once the wanted frame is on screen (or has failed). */
export async function draw(): Promise<void> {
  const s = get(), mine = ++token, l = LAYERS[s.layer], fs = framesOf(s), t = shownTime(s); if (!map?.getLayer(WEATHER_BELOW)) return;
  if (l.wms) {
    if (t === null) return; const k = ensureRaster(s.layer, t, s); failed.delete(k); const good = await ready(k); if (mine !== token) return;
    if (!good) { if (failed.has(k)) { map.removeLayer(k); map.removeSource(k); rasters.delete(k); failed.delete(k); } say(`${l.easy}: this image did not load. ${shown ? 'The last image is still shown.' : 'NOAA may be slow. Try Refresh in a minute.'}`); return; }
    const low = k.endsWith('-low'), sharp = k.slice(0, -4); reveal(low && shown === sharp && !moving ? sharp : k); flat(null); if (low) sharpen();
    // Preload neighbors only after this frame has been painted.
    requestAnimationFrame(() => setTimeout(() => { if (mine !== token) return; const i = fs.indexOf(t), near = (s.playing ? [1, 2, 3] : [-1, 1, -2]).map(d => fs[s.playing ? (i + d) % fs.length : i + d]).filter(x => x !== undefined).map(x => ensureRaster(s.layer, x, s)); trim([k, k.replace(/-low$/, ''), ...near]); }));
  } else {
    if (s.layer === 'outlook') { if (t === null) return; setData('outlook', s.outlooks[fs.indexOf(t)].data); } else if (!s.mapAlerts) return;
    flat(s.layer); reveal(null);
  }
  w.drawn = performance.now(); w.drawnKey = `${s.layer}/${t}`;
}
const setData = (id: string, d: FeatureCollection) => (map.getSource(id) as maplibregl.GeoJSONSource).setData(d);
const vis = (id: string, on: boolean) => map.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none');
function flat(id: LayerId | null) { const s = get(); vis('ol-fill', id === 'outlook'); vis('ol-line', id === 'outlook'); vis('al-fill', id === 'alerts'); vis('al-minor', id === 'alerts'); for (const k of ['al-case', 'al-warning', 'al-watch']) vis(k, id === 'alerts' || s.outlines); map.setPaintProperty('ol-fill', 'fill-opacity', s.opacity * .75); map.setPaintProperty('al-fill', 'fill-opacity', s.opacity * .5); }
function addFlat() {
  const empty: FeatureCollection = { type: 'FeatureCollection', features: [] }, is = (c: string): maplibregl.FilterSpecification => ['==', ['get', 'cls'], c], A = ALERT_STYLE;
  map.addSource('outlook', { type: 'geojson', data: empty }); map.addSource('alerts', { type: 'geojson', data: empty });
  map.addLayer({ id: 'ol-fill', type: 'fill', source: 'outlook', layout: { visibility: 'none' }, paint: { 'fill-color': ['coalesce', ['get', 'fill'], '#c1e9c1'] } }, WEATHER_BELOW);
  map.addLayer({ id: 'ol-line', type: 'line', source: 'outlook', layout: { visibility: 'none' }, paint: { 'line-color': ['coalesce', ['get', 'stroke'], '#55bb55'], 'line-width': 2 } }, WEATHER_BELOW);
  map.addLayer({ id: 'al-fill', type: 'fill', source: 'alerts', layout: { visibility: 'none', 'fill-sort-key': ['match', ['get', 'cls'], 'warning', 3, 'watch', 2, 1] }, paint: { 'fill-color': ['match', ['get', 'cls'], 'warning', A.warning.color, 'watch', A.watch.color, A.advisory.color] } }, WEATHER_BELOW);
  map.addLayer({ id: 'al-minor', type: 'line', source: 'alerts', layout: { visibility: 'none' }, filter: is('advisory'), paint: { 'line-color': A.advisory.color, 'line-width': 1 } }, OUTLINES_BELOW);
  map.addLayer({ id: 'al-watch', type: 'line', source: 'alerts', filter: is('watch'), paint: { 'line-color': '#8a5a00', 'line-width': 1.8, 'line-dasharray': [3, 2] } }, OUTLINES_BELOW);
  map.addLayer({ id: 'al-case', type: 'line', source: 'alerts', filter: is('warning'), paint: { 'line-color': '#fff', 'line-width': 3.6, 'line-opacity': .85 } }, OUTLINES_BELOW);
  map.addLayer({ id: 'al-warning', type: 'line', source: 'alerts', filter: is('warning'), paint: { 'line-color': A.warning.color, 'line-width': 1.8 } }, OUTLINES_BELOW);
}

// ---- camera ----
const wide = matchMedia('(min-width:900px)'), calm = matchMedia('(prefers-reduced-motion:reduce)');
let lift = 0; export const setLift = (px: number) => { lift = px; };
const dockH = () => document.getElementById('dock')?.offsetHeight ?? 200;
const offset = (): [number, number] => (wide.matches ? [200, 0] : [0, -(dockH() + lift) / 2 + 10]);
export function flyTo(lng: number, lat: number) { map.flyTo({ center: [lng, lat], zoom: Math.max(map.getZoom(), 7.5), offset: offset(), duration: calm.matches ? 0 : 900 }); }
export function keepVisible() { const p = get().place; if (!p) return; const q = map.project([p.lng, p.lat]), bottom = innerHeight - dockH() - lift - 40; if (wide.matches ? q.x < 440 : q.y > bottom || q.y < 50) map.easeTo({ center: [p.lng, p.lat], offset: offset(), duration: calm.matches ? 0 : 260 }); }
export const camera = () => { const c = map.getCenter(); return { center: [c.lng, c.lat] as [number, number], zoom: map.getZoom() }; };
export const moveTo = (c: { center: [number, number]; zoom: number }) => map.easeTo({ ...c, duration: calm.matches ? 0 : 300 });

export const w = ((window as unknown as { __wx: Record<string, unknown> }).__wx = { get } as Record<string, unknown>); // read by tools/check.mjs
export function start(el: HTMLElement) {
  if (map) return; const p = get().place;
  map = new maplibregl.Map({ container: el, style: style(location.origin), ...(p ? { center: [p.lng, p.lat] as [number, number], zoom: 7.5 } : HOME), minZoom: 2.6, maxZoom: 14, pixelRatio: density.ratio, dragRotate: false, pitchWithRotate: false, touchPitch: false, attributionControl: false, fadeDuration: 0 });
  map.touchZoomRotate.disableRotation(); map.keyboard.disableRotation(); map.addControl(new maplibregl.AttributionControl({ compact: true }), 'top-right'); marker = new maplibregl.Marker({ element: pin }); w.map = map;
  if (p) marker.setLngLat([p.lng, p.lat]).addTo(map);
  const base = fetch('/data/base.json').then(r => r.json()).then((t: Topology) => ({ type: 'FeatureCollection' as const, features: Object.keys(t.objects).flatMap(k => (feature(t, t.objects[k] as GeometryCollection) as FeatureCollection).features.map((f): Feature => ({ ...f, properties: { k } }))) }));
  map.once('style.load', async () => { addFlat(); draw(); const s = get(); if (s.mapAlerts) setData('alerts', s.mapAlerts.data); try { setData('base', await base); map.once('idle', () => { w.idle = performance.now(); }); const seen = () => { if (map.queryRenderedFeatures({ layers: ['base-land', 'land-close'] }).length && !w.usable) { w.usable = performance.now(); map.off('render', seen); } }; map.on('render', seen); } catch { say('The basemap did not load. Check your connection.'); } });
  map.on('error', e => { const id = (e as unknown as { sourceId?: string }).sourceId; if (id && rasters.has(id)) failed.add(id); else if (id === 'omt' && map.getZoom() >= 7) say('Street detail is not loading right now. Weather and state maps still work.'); });
  map.on('movestart', () => { moving = true; soften(); }); map.on('moveend', () => { moving = false; sharpen(); });
  watchSpeed();
  gestures();
  subscribe((s, b) => {
    if (b.playing && !s.playing) sharpen();
    if (s.place !== b.place) s.place ? marker.setLngLat([s.place.lng, s.place.lat]).addTo(map) : marker.remove();
    if (!map.getSource('alerts')) return;
    if (s.mapAlerts !== b.mapAlerts && s.mapAlerts) setData('alerts', s.mapAlerts.data);
    if (s.opacity !== b.opacity && shown) map.setPaintProperty(shown, 'raster-opacity', s.opacity);
    if (s.opacity !== b.opacity || s.outlines !== b.outlines) flat(LAYERS[s.layer].wms ? null : s.layer);
    if (s.layer !== b.layer || s.noaaColors !== b.noaaColors || shownTime(s) !== shownTime(b) || (s.layer === 'alerts' && s.mapAlerts !== b.mapAlerts) || (s.layer === 'outlook' && s.outlooks !== b.outlooks)) if (!s.playing) draw();
  });
}

// ---- measures every pan and zoom, and lowers the map's density if this phone is slow ----
let density = savedDensity(devicePixelRatio);
function watchSpeed() {
  let on = false, n = 0, start = 0, last = 0, worst = 0, touching = false, apply = 0; w.density = density.ratio;
  const el = map.getCanvasContainer(); for (const e of ['touchstart', 'touchend', 'touchcancel']) el.addEventListener(e, x => { touching = (x as TouchEvent).touches.length > 0; }, { passive: true });
  const tick = (t: number) => { if (!on) return; if (last) { n++; worst = Math.max(worst, t - last); } else start = t; last = t; requestAnimationFrame(tick); };
  const change = () => { // only while nothing moves, and redrawn at once so the map never flashes
    clearTimeout(apply); apply = window.setTimeout(() => { if (map.getPixelRatio() === density.ratio) return; if (moving || touching || map.isMoving()) return change(); map.setPixelRatio(density.ratio); map.redraw(); w.density = density.ratio; }, 400);
  };
  map.on('movestart', () => { if (!on) { on = true; n = last = worst = 0; requestAnimationFrame(tick); } });
  map.on('moveend', () => {
    on = false; const ms = last - start; if (ms < 350 || worst > 1500 || document.hidden || performance.now() < 4000) return; // too short, interrupted, or still loading
    const was = density; density = nextDensity(density, n / ms * 1000); if (density.ratio !== was.ratio || density.locked !== was.locked) { saveDensity(density); change(); }
  });
}

// ---- taps. A single tap picks a place after a short wait, so double-tap zoom never drops a pin. ----
// Touch browsers drop the second click of a double-tap and only the zoom starts (up to 500 ms later),
// so a zoom right after a tap also takes back any pin that tap dropped.
function gestures() {
  let first: { at: number; placed: boolean; back?: () => void } | null = null, timer = 0;
  // Times come from the touch itself, not from when the code runs, so a busy phone cannot turn a double-tap into two taps.
  const when = (e?: Event) => e?.timeStamp ?? performance.now();
  const cancel = (at: number) => { if (!first || at - first.at > 560) return; clearTimeout(timer); const f = first; first = null; if (f.placed) f.back?.(); };
  map.on('zoomstart', e => cancel(when(e.originalEvent)));
  map.on('click', e => {
    const at = when(e.originalEvent); if (first && at - first.at < 500) return cancel(at); const f: NonNullable<typeof first> = (first = { at, placed: false });
    const r = Object.assign(document.createElement('div'), { className: 'ring' }); r.style.left = e.point.x + 'px'; r.style.top = e.point.y + 'px'; document.body.append(r); setTimeout(() => r.remove(), 500);
    timer = window.setTimeout(() => { f.placed = true; f.back = unpick(); pickPoint(e.lngLat.lat, e.lngLat.lng); }, 280);
  });
  map.getCanvas().addEventListener('keydown', e => { if (e.key === 'Enter') { const c = map.getCenter(); unpick(); pickPoint(c.lat, c.lng); } });
}


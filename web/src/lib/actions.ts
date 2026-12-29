import { get, set, type State, type Place, type Panel, type CheckRow, type Mode, type MapAlerts, type Outlook } from './store';
import { LAYERS, type LayerId } from './layers';
import { loadPlace, loadAlerts, type PlaceData } from './nws';
import { getJson, get as fetchUrl } from './net';
import { nearest, pickFrames, deviceZone } from './time';
import * as engine from '../map/engine';
import type { FeatureCollection } from 'geojson';

// ---- what is on screen ----
const NOW_ONLY = [0], NONE: number[] = [];
export function framesOf(s: State): number[] { return s.layer === 'alerts' ? (s.mapAlerts ? NOW_ONLY : NONE) : s.frames[s.layer] ?? NONE; }
export function shownTime(s: State): number | null { const f = framesOf(s); return !f.length ? null : s.layer === 'outlook' && s.t === null ? f[0] : s.t === null ? f[f.length - 1] : nearest(f, s.t); }
export const zoneOf = (s: State) => s.place?.tz ?? deviceZone();
let noticeId = 0; export function say(notice: string, ms = 6000) { const n = ++noticeId; set({ notice }); if (ms) setTimeout(() => { if (n === noticeId) set({ notice: '' }); }, ms); }

// ---- sources ----
async function loadFrames(id: LayerId) {
  const w = LAYERS[id].wms!, x = await (await fetchUrl(`${w.url}?service=WMS&version=1.3.0&request=GetCapabilities`, { fresh: true })).text(), doc = new DOMParser().parseFromString(x, 'text/xml');
  const lay = [...doc.querySelectorAll('Layer')].findLast(e => [...e.children].some(c => c.tagName === 'Name' && c.textContent === w.layer));
  const dim = lay && [...lay.querySelectorAll('Dimension')].find(d => d.getAttribute('name') === 'time'), all = (dim?.textContent ?? '').split(',').map(t => Date.parse(t.trim())).filter(Number.isFinite);
  if (!all.length) throw new Error('No image times'); return pickFrames(all, w.step);
}
async function loadOutlooks(): Promise<Outlook[]> {
  type P = { VALID_ISO: string; EXPIRE_ISO: string; ISSUE_ISO: string };
  const r = await Promise.allSettled([1, 2, 3].map(async day => { const data = await getJson<FeatureCollection>(`https://www.spc.noaa.gov/products/outlook/day${day}otlk_cat.nolyr.geojson`, { fresh: true }), p = data.features[0]?.properties as P; return { day, data, valid: Date.parse(p.VALID_ISO), expires: Date.parse(p.EXPIRE_ISO), issued: Date.parse(p.ISSUE_ISO) }; }));
  const old = get().outlooks, out = r.map((x, i) => (x.status === 'fulfilled' ? x.value : old.find(o => o.day === i + 1))).filter(o => !!o).sort((a, b) => a.valid - b.valid);
  if (!r.some(x => x.status === 'fulfilled')) throw new Error('No outlook');
  const lost = r.flatMap((x, i) => (x.status === 'rejected' ? [i + 1] : [])); if (lost.length) say(`SPC Day ${lost.join(' and ')} did not load. ${old.length ? 'The last copy is shown.' : 'It is left out.'}`);
  return out;
}
let aw: Worker | null = null;
const loadMapAlerts = () => new Promise<MapAlerts>((ok, no) => { aw ??= new Worker(new URL('./alerts.worker.ts', import.meta.url), { type: 'module' }); const f = (e: MessageEvent<MapAlerts & { error?: string }>) => { aw!.removeEventListener('message', f); e.data.error ? no(new Error(e.data.error)) : ok(e.data); }; aw.addEventListener('message', f); aw.postMessage(0); });
let alertJob: Promise<void> | null = null;
export const refreshMapAlerts = () => (alertJob ??= loadMapAlerts().then(m => set({ mapAlerts: m, alertsFailed: false }), () => set({ alertsFailed: true })).finally(() => { alertJob = null; }));
const jobs = new Map<LayerId, Promise<void>>();
function ensure(id: LayerId) {
  const s = get(); if (id === 'alerts') return s.mapAlerts ? Promise.resolve() : refreshMapAlerts(); if (s.frames[id]?.length) return Promise.resolve();
  let j = jobs.get(id); if (!j) { j = fetchLayer(id).catch(() => { set({ lost: [...get().lost, id] }); say(navigator.onLine ? `${LAYERS[id].easy}: NOAA is not responding. Try Refresh in a minute.` : 'You are offline. Weather will load when you reconnect and tap Refresh.', 9000); }).finally(() => jobs.delete(id)); jobs.set(id, j); } return j;
}
async function fetchLayer(id: LayerId) {
  if (get().lost.includes(id)) set({ lost: get().lost.filter(x => x !== id) });
  if (id === 'outlook') { const outlooks = await loadOutlooks(); set({ outlooks, frames: { ...get().frames, outlook: outlooks.map(o => o.valid) } }); }
  else { const f = await loadFrames(id); set({ frames: { ...get().frames, [id]: f } }); }
}

// ---- refresh: one tap checks every source in use ----
const newestOf = (s: State, id: LayerId) => id === 'outlook' ? Math.max(0, ...s.outlooks.map(o => o.issued)) : s.frames[id]?.at(-1) ?? 0;
export async function refreshAll() {
  if (get().checking) return; const s = get(), rows: CheckRow[] = [], put = (i: number, r: Partial<CheckRow>) => { rows[i] = { ...rows[i], ...r }; set({ checks: [...rows] }); };
  if (s.playing) stopPlay();
  const run = (name: string, fn: () => Promise<Partial<CheckRow>>) => { const i = rows.push({ name, state: 'checking' }) - 1; return async () => { try { put(i, await fn()); } catch { put(i, { state: 'failed' }); } }; };
  const compare = (before: number | undefined, after: number, note?: string): Partial<CheckRow> => ({ state: after > (before ?? 0) ? 'new' : 'same', newest: after, note });
  const tasks = [
    ...(s.place ? [run(`Forecast for ${s.place.name}`, async () => { const was = s.data.hourly?.updateTime, d = await reloadPlace(true); if (!d?.hourly || d.errors.hourly) return d?.errors.point === 'not-covered' ? { state: 'none', note: 'NWS has no forecast here' } : { state: 'failed' }; return compare(was ? Date.parse(was) : 0, Date.parse(d.hourly.updateTime)); })] : []),
    run('Official alerts', async () => { const was = new Set(get().mapAlerts?.ids); await refreshMapAlerts(); const m = get().mapAlerts; if (!m || get().alertsFailed) return { state: 'failed' }; const n = m.ids.filter(i => !was.has(i)).length; return { state: n && was.size ? 'new' : was.size ? 'same' : 'new', newest: m.at, note: `${m.ids.length} active${was.size ? `, ${n} new` : ''}` }; }),
    ...(['radar', 'outlook', 'satellite'] as LayerId[]).map(id => run(LAYERS[id].easy, async () => { const was = newestOf(get(), id), atEnd = get().layer === id && (get().t === null || shownTime(get()) === framesOf(get()).at(-1)); await fetchLayer(id); if (atEnd && id !== 'outlook') set({ t: null }); return compare(was, newestOf(get(), id)); })),
  ];
  set({ checking: true, checks: [...rows] }); openPanel('refresh'); await Promise.all(tasks.map(t => t())); set({ checking: false });
}

// ---- place ----
let ctl: AbortController | null = null; const COPY = 'noaa-map-forecast';
const hasTime = (d: PlaceData) => !!d.hourly && Date.parse(d.hourly.periods.at(-1)!.endTime) > Date.now();
async function reloadPlace(fresh = false): Promise<PlaceData | undefined> {
  const p = get().place; if (!p) return; ctl?.abort(); const c = (ctl = new AbortController()), prev = get().data, keep = fresh ? prev : { errors: {} };
  const put = (d: PlaceData) => {
    if (c.signal.aborted || !get().place) return; let place = get().place!;
    if (d.point) { const r = d.point.relativeLocation?.properties; if (place.name === 'Selected place' && r) place = { ...place, name: `Near ${r.city}, ${r.state}` }; if (d.point.timeZone && place.tz !== d.point.timeZone) place = { ...place, tz: d.point.timeZone }; }
    set({ data: { ...keep, ...d }, ...(place !== get().place ? { place } : {}) });
  };
  let d = await loadPlace(p.lat, p.lng, c.signal, put, fresh); if (c.signal.aborted) return;
  if (d.hourly && d.point) { try { localStorage.setItem(COPY, JSON.stringify({ at: [p.lat, p.lng], d: { point: d.point, hourly: { ...d.hourly, periods: d.hourly.periods.slice(0, 72) }, forecast: d.forecast, fetchedAt: d.fetchedAt } })); } catch { /* full or private */ } }
  else if (d.errors.point === 'failed' || d.errors.hourly === 'failed') { // offline: show the last official forecast, clearly dated. Alerts are never shown from a saved copy.
    try { const x = JSON.parse(localStorage.getItem(COPY) ?? 'null'); if (x && x.at[0] === p.lat && x.at[1] === p.lng && hasTime(x.d)) { const e = { ...d.errors }; delete e.point; delete e.hourly; delete e.forecast; put({ ...x.d, alerts: d.alerts, alertsAt: d.alertsAt, saved: true, errors: e }); } } catch { /* no copy */ }
  }
  return d;
}
export function setPlace(p: Place, { fly = false, sheet = true } = {}) {
  set({ place: p, data: { errors: {} }, panel: 'place', sheet: !sheet ? get().sheet : get().sheet === 'hidden' || get().panel !== 'place' ? 'half' : get().sheet });
  requestAnimationFrame(() => { if (fly) engine.flyTo(p.lng, p.lat); else if (sheet) engine.keepVisible(); }); void reloadPlace();
}
export const pickPoint = (lat: number, lng: number) => setPlace({ lat, lng, name: 'Selected place' });
export const retry = () => void reloadPlace(true);
export const clearPlace = () => { ctl?.abort(); set({ place: null, data: { errors: {} }, panel: null, sheet: 'hidden' }); };
export function locate() {
  if (!isSecureContext) return say('My location needs a secure page (https or localhost). Use search instead.', 8000);
  say('Finding you', 0); navigator.geolocation.getCurrentPosition(p => { say(''); snap(); setPlace({ lat: p.coords.latitude, lng: p.coords.longitude, name: 'Selected place' }, { fly: true }); }, e => say(e.code === 1 ? 'Location is turned off for this page. Search for a place instead.' : 'Your location was not found. Search for a place instead.', 8000), { timeout: 10000, maximumAge: 3e5 });
}

// ---- undo ----
export function snap() { const s = get(), u = [...s.undo, { layer: s.layer, t: s.t, place: s.place, ...engine.camera() }]; set({ undo: u.slice(-20) }); }
export function undoLast() { const s = get(), u = s.undo.at(-1); if (!u) return; set({ undo: s.undo.slice(0, -1), layer: u.layer, t: u.t }); void ensure(u.layer); engine.moveTo(u); if (u.place !== s.place) u.place ? setPlace(u.place, { sheet: false }) : clearPlace(); }
/** Remembers the current place and returns a function that puts it back. */
export function unpick() { const s = get(), { place, data, undo, panel, sheet } = s; if (place) snap(); return () => { ctl?.abort(); set({ place, data, undo, panel, sheet }); if (place && !data.hourly) void reloadPlace(); }; }

// ---- controls ----
export function chooseLayer(id: LayerId) { stopPlay(); if (get().layer !== id) snap(); set({ layer: id, t: null }); void ensure(id); }
export const setMode = (mode: Mode) => set({ mode, ...(mode === 'easy' && get().panel === 'models' ? { panel: 'layers' as Panel } : {}) });
export function setIndex(i: number) { const s = get(), f = framesOf(s); if (!f.length) return; const t = f[Math.max(0, Math.min(f.length - 1, i))]; if (t !== shownTime(s)) set({ t }); }
let playId = 0; export function stopPlay() { playId++; if (get().playing) set({ playing: false }); }
export async function togglePlay() {
  if (get().playing) return stopPlay(); const id = ++playId; set({ playing: true });
  while (id === playId) { const s = get(), f = framesOf(s); if (f.length < 2) return stopPlay(); const i = f.indexOf(shownTime(s)!), n = (i + 1) % f.length; set({ t: f[n] }); const t0 = performance.now(); await engine.draw(); await new Promise(r => setTimeout(r, Math.max(60, (n === f.length - 1 ? 1200 : 380) - (performance.now() - t0)))); }
}
export function openPanel(panel: Panel) { const s = get(); set({ panel, sheet: s.sheet === 'hidden' || s.sheet === 'peek' ? 'half' : s.sheet }); }
export function closePanel() { const s = get(); if (s.panel !== 'place' && s.place) set({ panel: 'place', sheet: 'peek' }); else set({ sheet: 'hidden' }); }

// ---- start ----
export function boot() {
  const s = get(); void ensure(s.layer).then(() => refreshMapAlerts()); if (s.place) { set({ panel: 'place', sheet: 'peek' }); void reloadPlace(); }
  // Official alerts are safety information, so they alone are checked without a tap, and only while the app is on screen.
  const check = async () => { if (document.hidden) return; const p = get().place; if (p) try { const alerts = await loadAlerts(p.lat, p.lng); if (get().place?.lat === p.lat && get().place?.lng === p.lng) { const e = { ...get().data.errors }; delete e.alerts; set({ data: { ...get().data, alerts, alertsAt: Date.now(), errors: e } }); } } catch { /* the panel shows when alerts were last checked */ } };
  setInterval(check, 120000); setInterval(() => { if (!document.hidden) void refreshMapAlerts(); }, 300000);
  document.addEventListener('visibilitychange', () => { if (document.hidden) stopPlay(); else { void check(); if (Date.now() - (get().mapAlerts?.at ?? 0) > 300000) void refreshMapAlerts(); } });
}

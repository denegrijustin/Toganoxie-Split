// Live National Weather Service data for one point. Every part can fail on its own, and a failed part says so.
import { getJson, HttpError } from './net';
export const API = 'https://api.weather.gov';

export interface Qv { value: number | null; unitCode?: string }
export interface Alert { '@id'?: string; id: string; event: string; severity: string; status: string; headline: string | null; description: string | null; instruction: string | null; senderName: string; sent: string; ends: string | null; expires: string | null; onset: string | null; affectedZones: string[] }
export interface Period { name: string; startTime: string; endTime: string; isDaytime: boolean; temperature: number; probabilityOfPrecipitation?: Qv; windSpeed: string; windDirection: string; shortForecast: string; detailedForecast: string }
export interface Forecast { updateTime: string; periods: Period[] }
export interface Point { gridId: string; gridX: number; gridY: number; forecast: string; forecastHourly: string; observationStations: string; timeZone: string; radarStation: string; forecastZone: string; cwa: string; relativeLocation?: { properties: { city: string; state: string } } }
export interface Obs { station: string; name: string; timestamp: string; textDescription: string; temperature: Qv; dewpoint: Qv; windSpeed: Qv; windGust: Qv; barometricPressure: Qv; visibility: Qv }
export interface Discussion { issuanceTime: string; productText: string }
export type Fail = 'not-covered' | 'failed';
export interface PlaceData {
  alerts?: Alert[]; point?: Point; forecast?: Forecast; hourly?: Forecast; obs?: Obs; afd?: Discussion;
  errors: Partial<Record<'alerts' | 'point' | 'forecast' | 'hourly' | 'obs' | 'afd', Fail>>;
  alertsAt?: number; fetchedAt?: number; saved?: boolean;
}

// ---- units. NWS observations are metric; the app shows US units. ----
export const cToF = (c: number) => c * 9 / 5 + 32;
export const kmhToMph = (k: number) => k / 1.609344;
export const paToHpa = (p: number) => p / 100;
export const mToMiles = (m: number) => m / 1609.344;
export const windMph = (s: string) => Math.max(0, ...(s.match(/\d+/g) ?? []).map(Number)); // "10 to 15 mph" -> 15

export const pointKey = (lat: number, lng: number) => `${+lat.toFixed(4)},${+lng.toFixed(4)}`;
export async function loadAlerts(lat: number, lng: number, signal?: AbortSignal): Promise<Alert[]> {
  const g = await getJson<{ features: { properties: Alert }[] }>(`${API}/alerts/active?point=${pointKey(lat, lng)}`, { signal, fresh: true });
  return sortAlerts(g.features.map(f => f.properties).filter(a => a.status === 'Actual'));
}
const RANK: Record<string, number> = { Extreme: 0, Severe: 1, Moderate: 2, Minor: 3 };
export const alertClass = (event: string) => (/warning|emergency/i.test(event) ? 'warning' : /watch/i.test(event) ? 'watch' : 'advisory');
const CLASS = { warning: 0, watch: 1, advisory: 2 };
export const sortAlerts = (a: Alert[]) => [...a].sort((x, y) => CLASS[alertClass(x.event)] - CLASS[alertClass(y.event)] || (RANK[x.severity] ?? 4) - (RANK[y.severity] ?? 4));

export async function loadPlace(lat: number, lng: number, signal: AbortSignal, update: (d: PlaceData) => void, fresh = false) {
  const d: PlaceData = { errors: {} }, o = { signal, fresh };
  const part = async <K extends keyof PlaceData['errors']>(k: K, fn: () => Promise<PlaceData[K]>) => {
    try { d[k] = await fn(); } catch (e) { if (signal.aborted) return; d.errors[k] = e instanceof HttpError && e.status === 404 ? 'not-covered' : 'failed'; }
    if (!signal.aborted) { if (k === 'alerts' && d.alerts) d.alertsAt = Date.now(); if (k === 'hourly' && d.hourly) d.fetchedAt = Date.now(); update({ ...d, errors: { ...d.errors } }); }
  };
  const alerts = part('alerts', () => loadAlerts(lat, lng, signal));
  await part('point', async () => (await getJson<{ properties: Point }>(`${API}/points/${pointKey(lat, lng)}`, o)).properties);
  const p = d.point;
  if (p) await Promise.all([
    part('forecast', async () => (await getJson<{ properties: Forecast }>(p.forecast, o)).properties),
    part('hourly', async () => (await getJson<{ properties: Forecast }>(p.forecastHourly, o)).properties),
    part('obs', async () => {
      const s = await getJson<{ features: { properties: { stationIdentifier: string; name: string } }[] }>(`${p.observationStations}?limit=1`, o), st = s.features[0].properties;
      const r = await getJson<{ properties: Omit<Obs, 'station' | 'name'> }>(`${API}/stations/${st.stationIdentifier}/observations/latest`, o);
      return { ...r.properties, station: st.stationIdentifier, name: st.name } as Obs;
    }),
  ]);
  await alerts;
  return d;
}
/** The forecasters' own written reasoning, used in Nerd mode. */
export async function loadDiscussion(office: string, signal?: AbortSignal) {
  return getJson<Discussion>(`${API}/products/types/AFD/locations/${office}/latest`, { signal });
}

const KINDS: [RegExp, string][] = [[/thunder/i, 'thunderstorms'], [/freezing (rain|drizzle)|ice|sleet/i, 'ice or sleet'], [/snow|flurr|blizzard/i, 'snow'], [/rain|shower|drizzle/i, 'rain']];
export const kindOf = (s: string) => KINDS.find(([r]) => r.test(s))?.[1] ?? null;
export interface Summary { head: string; when: string; hi: number; lo: number; wind: number; peak: number; todo: string[]; now: Period; hours: Period[]; wet: boolean }

/** Plain-language summary built only from official NWS hourly values. It never makes a forecast of its own. */
export function summarize(d: Pick<PlaceData, 'hourly' | 'alerts'>, say: (t: string) => string, now = Date.now()): Summary | null {
  const h = (d.hourly?.periods ?? []).filter(x => Date.parse(x.endTime) > now).slice(0, 36);
  if (!h.length) return null;
  const rows = h.map((x, i) => ({ i, x, pop: x.probabilityOfPrecipitation?.value ?? 0, kind: kindOf(x.shortForecast) }));
  const top = rows.reduce((a, b) => (b.pop > a.pop ? b : a)), start = rows.find(r => r.pop >= Math.max(30, Math.min(50, top.pop)) && r.kind);
  const next = h.slice(0, 24), temps = next.map(x => x.temperature), hi = Math.max(...temps), lo = Math.min(...temps), wind = Math.max(...next.map(x => windMph(x.windSpeed)));
  const kind = start?.kind ?? top.kind ?? 'rain or snow', K = kind[0].toUpperCase() + kind.slice(1);
  let head: string, when: string;
  if (!start) { // NWS wording: under 15% goes unmentioned and about 20% is a slight chance. Never say "none".
    head = top.pop >= 15 ? `Slight chance of ${kind}` : 'Rain and snow are unlikely';
    when = `The highest chance in any of the next ${h.length} hours is ${top.pop}%${top.pop >= 15 ? `, around ${say(top.x.startTime)}` : ''}.`;
  } else {
    head = top.pop >= 70 ? `${K} likely` : top.pop >= 50 ? `${K} more likely than not` : `${K} possible`;
    when = `${start.i === 0 ? 'Starting now' : `Starting around ${say(start.x.startTime)}`}. The chance peaks at ${top.pop}% around ${say(top.x.startTime)}.`;
  }
  const todo: string[] = [], add = (s: string) => { if (todo.length < 3) todo.push(s); };
  if (d.alerts?.length) add('Read the official alert above and follow its instructions.');
  if (start && kind === 'thunderstorms') add('Plan to be indoors when storms arrive. If you hear thunder, go inside.');
  if (start && (kind === 'snow' || kind === 'ice or sleet')) add('Allow extra travel time and check roads before you leave.');
  if (start && kind === 'rain') add('Take a rain jacket or umbrella.');
  if (wind >= 25) add(`Secure loose items outside. Winds may reach ${wind} mph.`);
  if (lo <= 20) add(`Dress in warm layers. It drops to ${lo}°F.`); else if (lo <= 32) add(`Protect plants and watch for icy spots. It drops to ${lo}°F.`);
  if (hi >= 95) add(`Drink water and take breaks in the shade. It reaches ${hi}°F.`);
  if (!todo.length) add('No special preparation needed for the next day.');
  return { head, when, hi, lo, wind, peak: top.pop, todo, now: h[0], hours: h, wet: !!start };
}

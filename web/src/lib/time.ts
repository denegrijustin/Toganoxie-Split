// Every time shown to people goes through here, always in the time zone of the chosen place.
const cache = new Map<string, Intl.DateTimeFormat>(); // building a formatter is slow, so keep each one
function dtf(tz: string, o: Intl.DateTimeFormatOptions) {
  const k = tz + JSON.stringify(o);
  let f = cache.get(k);
  if (!f) cache.set(k, (f = new Intl.DateTimeFormat('en-US', { timeZone: tz, ...o })));
  return f;
}
export type When = number | string;
const ms = (t: When) => (typeof t === 'number' ? t : Date.parse(t));
export const deviceZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
export const dayTime = (t: When, tz: string) => dtf(tz, { weekday: 'short', hour: 'numeric', minute: '2-digit' }).format(ms(t));
export const clock = (t: When, tz: string) => dtf(tz, { hour: 'numeric', minute: '2-digit' }).format(ms(t));
export const hour = (t: When, tz: string) => dtf(tz, { hour: 'numeric' }).format(ms(t));
export const day = (t: When, tz: string) => dtf(tz, { weekday: 'short' }).format(ms(t));
export const zone = (t: When, tz: string) => dtf(tz, { timeZoneName: 'short' }).formatToParts(ms(t)).find(p => p.type === 'timeZoneName')!.value;
export const stamp = (t: When, tz: string) => `${dayTime(t, tz)} ${zone(t, tz)}`;
export function age(t: When, now = Date.now()) {
  const m = Math.round((now - ms(t)) / 6e4);
  return m < 1 ? 'just now' : m < 90 ? `${m} min old` : m < 2880 ? `${Math.round(m / 60)} h old` : `${Math.round(m / 1440)} days old`;
}
export const nearest = (list: number[], t: number) => list.reduce((a, b) => (Math.abs(b - t) < Math.abs(a - t) ? b : a), list[0]);
/** Picks frames about `step` minutes apart, counted back from the newest one. Only real published times are returned. */
export function pickFrames(all: number[], step: number, span = 120) {
  if (!all.length) return [];
  const s = [...all].sort((a, b) => a - b), end = s[s.length - 1], out = new Set<number>();
  for (let k = 0; k <= span; k += step) { const want = end - k * 6e4, t = nearest(s, want); if (Math.abs(t - want) <= step * 3e4) out.add(t); }
  return [...out].sort((a, b) => a - b);
}
/** Clear full form, such as "Monday, Dec 28, 2026, 7:34 PM CST". */
export const full = (t: When, tz: string) => `${dtf(tz, { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric' }).format(ms(t))}, ${clock(t, tz)} ${zone(t, tz)}`;

import { describe, expect, it } from 'vitest';
import { age, clock, dayTime, full, nearest, pickFrames, stamp } from '../src/lib/time';
import { alertClass, cToF, kmhToMph, mToMiles, paToHpa, sortAlerts, summarize, windMph, type Alert, type Period } from '../src/lib/nws';
import { colorToDbz, halve, recolor, safeColor, TABLE } from '../src/lib/ramp';
import { nextDensity, type Density } from '../src/lib/density';
import { search, type Row } from '../src/lib/search';
import cal from './radar-calibration.json';

describe('units', () => {
  it('converts NWS metric values', () => { expect(cToF(0)).toBe(32); expect(cToF(-40)).toBe(-40); expect(cToF(100)).toBe(212); expect(kmhToMph(100)).toBeCloseTo(62.137, 3); expect(paToHpa(101325)).toBe(1013.25); expect(mToMiles(16093.44)).toBeCloseTo(10, 6); });
  it('reads the top of a wind range', () => { expect(windMph('10 to 15 mph')).toBe(15); expect(windMph('5 mph')).toBe(5); expect(windMph('')).toBe(0); });
});
describe('time', () => {
  const t = '2026-12-29T01:34:00Z';
  it('shows the full date and a 12-hour time in the zone of the place', () => {
    expect(full(t, 'America/Chicago')).toBe('Monday, Dec 28, 2026, 7:34 PM CST'); expect(full(t, 'Pacific/Honolulu')).toBe('Monday, Dec 28, 2026, 3:34 PM HST');
    expect(full(t, 'America/New_York')).toBe('Monday, Dec 28, 2026, 8:34 PM EST'); expect(full('2026-12-29T06:00:00Z', 'America/Chicago')).toBe('Tuesday, Dec 29, 2026, 12:00 AM CST');
  });
  it('follows daylight saving changes, and Phoenix, which has none', () => {
    expect(stamp('2027-03-14T07:59:00Z', 'America/Chicago')).toBe('Sun 1:59 AM CST'); expect(stamp('2027-03-14T08:00:00Z', 'America/Chicago')).toBe('Sun 3:00 AM CDT');
    expect(stamp('2026-11-01T06:30:00Z', 'America/Chicago')).toBe('Sun 1:30 AM CDT'); expect(stamp('2026-11-01T07:30:00Z', 'America/Chicago')).toBe('Sun 1:30 AM CST'); expect(stamp('2027-07-01T19:00:00Z', 'America/Phoenix')).toBe('Thu 12:00 PM MST');
  });
  it('handles offsets in NWS timestamps', () => { expect(clock('2026-12-28T19:00:00-06:00', 'America/Chicago')).toBe('7:00 PM'); expect(dayTime('2026-12-28T23:00:00-08:00', 'America/New_York')).toBe('Tue 2:00 AM'); });
  it('describes age', () => { const n = Date.parse(t); expect(age(n - 2e4, n)).toBe('just now'); expect(age(n - 5 * 6e4, n)).toBe('5 min old'); expect(age(n - 3 * 36e5, n)).toBe('3 h old'); expect(age(n - 72 * 36e5, n)).toBe('3 days old'); });
  it('picks only real published frames and leaves gaps as gaps', () => {
    const n = 1e12, all = Array.from({ length: 61 }, (_, i) => n - i * 12e4), f = pickFrames(all, 10); expect(f).toHaveLength(13); expect(f.at(-1)).toBe(n); expect(f.every(x => all.includes(x))).toBe(true);
    expect(pickFrames(all.filter(x => x > n - 20 * 6e4 || x < n - 60 * 6e4), 10).some(x => x > n - 60 * 6e4 && x < n - 20 * 6e4)).toBe(false); expect(pickFrames([], 10)).toEqual([]); expect(nearest([1, 5, 9], 6)).toBe(5);
  });
});
const now = Date.parse('2026-12-28T18:00:00Z');
const hours = (f: (i: number) => Partial<Period> & { pop?: number }) => ({ updateTime: '', periods: Array.from({ length: 48 }, (_, i) => { const { pop = 0, ...o } = f(i); return { name: '', startTime: new Date(now + i * 36e5).toISOString(), endTime: new Date(now + (i + 1) * 36e5).toISOString(), isDaytime: true, temperature: 50, windSpeed: '5 mph', windDirection: 'S', shortForecast: 'Cloudy', detailedForecast: '', probabilityOfPrecipitation: { value: pop }, ...o }; }) });
const sum = (f: Parameters<typeof hours>[0]) => summarize({ hourly: hours(f) }, t => dayTime(t, 'America/Chicago'), now)!;
describe('plain summary', () => {
  it('never says there will be none', () => { for (const pop of [0, 5, 14]) { const s = sum(() => ({ pop })); expect(s.head).toBe('Rain and snow are unlikely'); expect(s.head + s.when + s.todo).not.toMatch(/\bno (rain|snow)\b/i); expect(s.when).toContain(`${pop}%`); } });
  it('uses NWS wording for a slight chance', () => expect(sum(i => (i === 6 ? { pop: 20, shortForecast: 'Slight Chance Rain Showers' } : {})).head).toBe('Slight chance of rain'));
  it('gives the start and the peak', () => { const s = sum(i => (i >= 3 && i < 8 ? { pop: i === 5 ? 90 : 60, shortForecast: 'Snow Likely' } : {})); expect(s.head).toBe('Snow likely'); expect(s.when).toBe('Starting around Mon 3:00 PM. The chance peaks at 90% around Mon 5:00 PM.'); });
  it('drops hours that have ended', () => expect(summarize({ hourly: hours(i => ({ temperature: i })) }, String, now + 5.5 * 36e5)!.now.temperature).toBe(5));
  it('returns nothing without data', () => expect(summarize({}, String, now)).toBeNull());
});
describe('alerts', () => {
  it('sorts warnings first', () => { const a = (event: string, severity: string) => ({ event, severity }) as Alert; expect(sortAlerts([a('Wind Advisory', 'Moderate'), a('Tornado Watch', 'Extreme'), a('Flood Warning', 'Severe'), a('Tornado Warning', 'Extreme')]).map(x => x.event)).toEqual(['Tornado Warning', 'Flood Warning', 'Tornado Watch', 'Wind Advisory']); });
  it('classifies names', () => { expect(alertClass('Tornado Emergency')).toBe('warning'); expect(alertClass('Flood Watch')).toBe('watch'); expect(alertClass('Special Weather Statement')).toBe('advisory'); });
});
describe('radar colors', () => {
  const rows = cal.rows as [string, number, number][];
  it('matches raw MRMS values within 1 dBZ, for colors with plenty of pixels', () => { const r = rows.filter(x => x[2] >= 1000 && x[1] >= 3); expect(r.length).toBeGreaterThan(40); for (const [c, dbz] of r) expect(Math.abs(colorToDbz(parseInt(c, 16)) - dbz), `${c} is ${dbz}`).toBeLessThanOrEqual(1); });
  it('stays in order through yellow, orange and red', () => { const v = ['ffe200', 'ffce00', 'ffb100', 'ff8e00', 'ff5900', 'ff2300'].map(c => colorToDbz(parseInt(c, 16))); expect(v).toEqual([...v].sort((a, b) => a - b)); expect(v[0]).toBe(40); expect(v[2]).toBe(45); });
  it('round-trips the table', () => { for (const t of TABLE.filter(x => x.dbz >= 0)) { const [r, g, b] = t.c.map(Math.round); expect(Math.abs(colorToDbz(r << 16 | g << 8 | b) - t.dbz)).toBeLessThanOrEqual(1.5); } });
  it('keeps the strongest echo at half detail, never a weaker one', () => { const abgr = (h: string) => (255 << 24 | parseInt(h.slice(4), 16) << 16 | parseInt(h.slice(2, 4), 16) << 8 | parseInt(h.slice(0, 2), 16)) >>> 0, weak = abgr('4b76ad'), strong = abgr('ff2300'); expect([...halve(new Uint32Array([weak, weak, 0, 0, strong, 0, 0, weak]), 4, 2)]).toEqual([strong, weak]); expect([...halve(new Uint32Array(4), 2, 2)]).toEqual([0]); });
  it('hides clear pixels and faint echoes, and keeps strong ones', () => { const abgr = (h: string, a = 255) => (a << 24 | parseInt(h.slice(4), 16) << 16 | parseInt(h.slice(2, 4), 16) << 8 | parseInt(h.slice(0, 2), 16)) >>> 0, px = new Uint32Array([abgr('ffffff', 0), abgr('9fa6b5'), abgr('ff2300')]); recolor(px); expect(px[0]).toBe(0); expect(px[1]).toBe(0); expect(px[2]).toBe(abgr(safeColor(47)!.slice(1))); });
});
describe('map density', () => {
  const run = (fps: number[], d: Density = { ratio: 2, slow: 0 }) => fps.reduce(nextDensity, d);
  it('stays sharp on fast phones and after one slow pan', () => { expect(run([60, 58, 60]).ratio).toBe(2); expect(run([20, 60, 20, 60]).ratio).toBe(2); });
  it('steps down while that keeps helping', () => { expect(run([20, 20]).ratio).toBe(1.5); expect(run([20, 20, 30, 30]).ratio).toBe(1); expect(run([20, 20, 30, 30, 40, 40, 40]).ratio).toBe(1); expect(run([20, 20, 58, 59, 60]).ratio).toBe(1.5); });
  it('goes back to sharp and stops if lowering did not help, such as in low-power mode', () => { const d = run([30, 30, 30, 30]); expect(d.ratio).toBe(2); expect(d.locked).toBe(true); expect(run([30, 30, 30], d).ratio).toBe(2); });
});
describe('search', () => {
  const P: Row[] = [['Kansas City', 'MO', 39, -94, 500000], ['Springfield', 'MO', 37, -93, 170000], ['Kansas City', 'KS', 39, -94, 150000], ['Olathe', 'KS', 38.9, -94.8, 145000], ['Springfield', 'IL', 39, -89, 110000], ['St. Louis', 'MO', 38, -90, 280000], ['Olathe', 'CO', 38.6, -108, 1800]];
  const f = (q: string) => search(q, P, [['66061', 38.8, -94.8]]).map(h => `${h.label} ${h.sub}`.trim());
  it('finds places the ways people type them', () => { expect(f('olathe')[0]).toBe('Olathe KS'); expect(f('olathe, co')).toEqual(['Olathe CO']); expect(f('kansas city ks')).toEqual(['Kansas City KS']); expect(f('springfield, illinois')).toEqual(['Springfield IL']); expect(f('saint louis')).toEqual(['St. Louis MO']); expect(f('660')).toEqual(['ZIP 66061']); expect(f('zzz')).toEqual([]); });
});

export type Row = [string, string, number, number, number]; export type Zip = [string, number, number]; export interface Hit { label: string; sub: string; lat: number; lng: number }
const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f.']/g, '').toLowerCase().replace(/^st /, 'saint ').replace(/\s+/g, ' ').trim();
const STATES = 'alabama AL alaska AK arizona AZ arkansas AR california CA colorado CO connecticut CT delaware DE florida FL georgia GA hawaii HI idaho ID illinois IL indiana IN iowa IA kansas KS kentucky KY louisiana LA maine ME maryland MD massachusetts MA michigan MI minnesota MN mississippi MS missouri MO montana MT nebraska NE nevada NV new_hampshire NH new_jersey NJ new_mexico NM new_york NY north_carolina NC north_dakota ND ohio OH oklahoma OK oregon OR pennsylvania PA rhode_island RI south_carolina SC south_dakota SD tennessee TN texas TX utah UT vermont VT virginia VA washington WA west_virginia WV wisconsin WI wyoming WY puerto_rico PR'.split(' ');
const abbr = (s: string) => { if (s.length === 2) return s.toUpperCase(); const i = STATES.findIndex((x, k) => k % 2 === 0 && x === s.replace(/ /g, '_')); return i < 0 ? null : STATES[i + 1]; };
/** Matches city, "city, state", "city state" or ZIP. The list is already sorted by population. */
export function search(q: string, places: Row[], zips: Zip[], max = 8): Hit[] {
  const s = q.trim(); if (/^\d{3,5}$/.test(s)) return zips.filter(z => z[0].startsWith(s)).slice(0, max).map(z => ({ label: `ZIP ${z[0]}`, sub: '', lat: z[1], lng: z[2] }));
  const text = plain(s.split(',')[0]); if (text.length < 2) return []; let name = text, st: string | null = null, partial = '';
  if (s.includes(',')) { const r = plain(s.split(',').slice(1).join(' ')); st = r ? abbr(r) : null; partial = st ? '' : r; }
  const run = (n: string, state: string | null) => { const hit = places.filter(p => (!state || p[1] === state) && (!partial || p[1].toLowerCase().startsWith(partial[0])) && plain(p[0]).startsWith(n)); return [...hit.filter(p => plain(p[0]) === n), ...hit.filter(p => plain(p[0]) !== n)]; };
  let out = run(name, st);
  if (!st && !out.length) { const w = name.split(' '); for (const k of [1, 2]) if (w.length > k) { const a = abbr(w.slice(-k).join(' ')); if (a) { out = run(w.slice(0, -k).join(' '), a); if (out.length) break; } } }
  return out.slice(0, max).map(p => ({ label: p[0], sub: p[1], lat: p[2], lng: p[3] }));
}
let data: Promise<{ places: Row[]; zips: Zip[] }> | null = null;
export const loadPlaces = () => { data ??= fetch('/data/places.json').then(r => { if (!r.ok) throw new Error('places'); return r.json(); }); data.catch(() => { data = null; }); return data; };

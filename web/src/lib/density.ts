// Chooses how densely the map is drawn. Phones start at 2x at most, and step down only after pans and zooms measure slow.
export const LEVELS = [2, 1.5, 1], SLOW = 45;
export interface Density { ratio: number; slow: number; from?: { ratio: number; fps: number }; locked?: boolean }
/** Takes the frame rate of one pan or zoom. Two slow ones in a row lower the density. If that did not help, it goes back and stays. */
export function nextDensity(d: Density, fps: number): Density {
  if (d.locked) return d;
  if (d.from && fps < d.from.fps * 1.15) return d.slow + 1 < 2 ? { ...d, slow: d.slow + 1 } : { ratio: d.from.ratio, slow: 0, locked: true };
  if (fps >= SLOW) return { ratio: d.ratio, slow: 0 };
  const low = LEVELS.find(l => l < d.ratio); if (!low) return { ratio: d.ratio, slow: 0 };
  // A step that did help is no longer in question, so only the count carries on.
  return d.slow + 1 < 2 ? { ...d, slow: d.slow + 1 } : { ratio: low, slow: 0, from: { ratio: d.ratio, fps } };
}
const KEY = 'noaa-map-density', WEEK = 7 * 864e5;
/** The level this phone settled on. Forgotten after a week, so one bad day does not blur the map for good. */
export function savedDensity(screen: number, now = Date.now()): Density {
  try { const x = JSON.parse(localStorage.getItem(KEY) ?? 'null'); if (x && now - x.at < WEEK && LEVELS.includes(x.ratio)) return { ratio: Math.min(screen, x.ratio), slow: 0, locked: !!x.locked }; } catch { /* storage is blocked */ }
  return { ratio: Math.min(screen, 2), slow: 0 };
}
export const saveDensity = (d: Density) => { try { localStorage.setItem(KEY, JSON.stringify({ ratio: d.ratio, locked: d.locked, at: Date.now() })); } catch { /* storage is blocked */ } };

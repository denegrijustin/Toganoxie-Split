// NOAA's radar images carry one flat color per half dBZ, so each color can be turned back into its value.
// Anchors were measured against the raw MRMS grid for the same minutes (tools/calibrate_radar.py).
// NOAA's printed legend reads about 2.5 dBZ low, so it is not used. Values of 50 and up follow NOAA's color order,
// because no storm that strong was available to measure against.
const ANCHORS: [number, string][] = [
  [-20, '958e5b'], [-12.5, 'c8caa5'], [-10, 'd2d4b4'], [-6.5, 'babfb4'], [-2, '9fa6b5'], [1.5, '8590b1'], [3.5, '7281ac'], [5.5, '6074a7'], [7.5, '536aa4'], [9.5, '4660a0'],
  [11.5, '4b76ad'], [13.5, '5695c1'], [15.5, '5db1cb'], [17.5, '58c2b9'], [19.5, '53d2a7'], [21.5, '3ed677'], [23.5, '22d63f'], [25.5, '0ece14'], [27.5, '0daf12'], [29.5, '0b880f'],
  [31, '0a7b0d'], [33, '0a6b0b'], [34.5, '0e6109'], [35, '226b08'], [37, '84a005'], [38.5, 'cec802'], [40, 'ffe200'], [45, 'ffb100'], [49.9, 'ff0400'],
  [50, 'ff0000'], [55, 'a21011'], [59.9, 'ae0303'], [60, 'ffffff'], [64, 'e474fc'], [69.9, 'fa75ff'], [70, 'ac00ff'], [75, '7900e2'],
];
const rgb = (h: string) => [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16));
export const TABLE = Array.from({ length: 191 }, (_, i) => {
  const d = -20 + i / 2, k = Math.max(1, ANCHORS.findIndex(a => a[0] >= d)), [d0, c0] = ANCHORS[k - 1], [d1, c1] = ANCHORS[k], f = Math.min(1, Math.max(0, (d - d0) / (d1 - d0))), a = rgb(c0), b = rgb(c1);
  return { dbz: d, c: a.map((x, j) => x + (b[j] - x) * f) };
});
const memo = new Map<number, number>();
/** dBZ for a NOAA radar color (0xRRGGBB). */
export function colorToDbz(code: number) {
  let v = memo.get(code);
  if (v === undefined) {
    const r = code >> 16 & 255, g = code >> 8 & 255, b = code & 255; let best = 1e9; v = -20;
    for (const t of TABLE) { const e = (t.c[0] - r) ** 2 + (t.c[1] - g) ** 2 + (t.c[2] - b) ** 2; if (e < best) { best = e; v = t.dbz; } }
    memo.set(code, v);
  }
  return v;
}
// Color-blind-safe scale: light to dark blue for ordinary rain and snow, then a jump to yellow, orange and dark red.
export const SAFE: { from: number; color: string; word: string }[] = [
  { from: 5, color: '#c3dcf0', word: 'Light' }, { from: 15, color: '#8dbbe3', word: '' }, { from: 25, color: '#4a8bc9', word: '' }, { from: 30, color: '#1f5a9e', word: 'Moderate' },
  { from: 40, color: '#ffe04a', word: 'Heavy' }, { from: 45, color: '#fba318', word: '' }, { from: 50, color: '#d8480e', word: 'Intense' }, { from: 55, color: '#94122a', word: '' }, { from: 60, color: '#4a0a2e', word: 'Extreme' },
];
export const safeColor = (dbz: number) => SAFE.findLast(s => dbz >= s.from)?.color ?? null;
const packed = new Map<number, number>();
/** Recolors RGBA pixels in place. Echoes under 5 dBZ are hidden, because they are mostly not rain or snow. */
export function recolor(px: Uint32Array) {
  for (let i = 0; i < px.length; i++) {
    const p = px[i]; if (p >>> 24 < 128) { px[i] = 0; continue; }
    let q = packed.get(p);
    if (q === undefined) { const h = safeColor(colorToDbz((p & 255) << 16 | p & 0xff00 | p >> 16 & 255)); if (h) { const [r, g, b] = rgb(h.slice(1)); q = (255 << 24 | b << 16 | g << 8 | r) >>> 0; } else q = 0; packed.set(p, q); }
    px[i] = q;
  }
}
/** Half the detail: one pixel for every 2x2 block. The strongest echo wins, so a storm never looks weaker than it is. */
export function halve(px: Uint32Array, width: number, height: number) {
  const w = width >> 1, h = height >> 1, out = new Uint32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = 2 * (y * width + x); let best = 0, top = -99;
    for (const p of [px[i], px[i + 1], px[i + width], px[i + width + 1]]) if (p >>> 24 >= 128) { if (p === best) continue; const d = colorToDbz((p & 255) << 16 | p & 0xff00 | p >> 16 & 255); if (d > top) { top = d; best = p; } }
    out[y * w + x] = best;
  }
  return out;
}

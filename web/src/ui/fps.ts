import { map } from '../map/engine';
// Open the app with ?fps to measure real pan and zoom smoothness on a phone. "Slowest" is the slowest half second.
const el = Object.assign(document.createElement('div'), { textContent: 'Pan and zoom the map to measure' }); el.style.cssText = 'position:absolute;z-index:9;left:10px;top:60px;background:#14262e;color:#fff;padding:8px 12px;border-radius:8px;font-weight:600;pointer-events:none'; document.body.append(el);
let on = false, frames: number[] = [], slow = Infinity, total = 0, time = 0;
const tick = (t: number) => { if (!on) return; frames.push(t); while (t - frames[0] > 500) frames.shift(); if (t - frames[0] > 400) slow = Math.min(slow, (frames.length - 1) / (t - frames[0]) * 1000); if (frames.length > 1) { total++; time += t - frames[frames.length - 2]; } requestAnimationFrame(tick); };
map.on('movestart', () => { if (!on) { on = true; frames = []; requestAnimationFrame(tick); } });
map.on('moveend', () => { on = false; if (time > 1000) el.textContent = `Average ${Math.round(total / time * 1000)} fps. Slowest ${slow === Infinity ? '-' : Math.round(slow)} fps. ${Math.round(time / 1000)} s measured. Density ${map.getPixelRatio()}x`; });

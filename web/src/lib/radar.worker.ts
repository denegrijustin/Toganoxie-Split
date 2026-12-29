import { recolor } from './ramp';
// Fetches NOAA radar images and recolors them away from the main thread. A radar image for a given minute never changes, so blobs are kept.
const blobs = new Map<string, Promise<Blob>>(), MAX = 160, aborts = new Map<number, AbortController>();
function blob(url: string, signal: AbortSignal) {
  const hit = blobs.get(url); if (hit) { blobs.delete(url); blobs.set(url, hit); return hit; }
  const once = async () => { const r = await fetch(url, { signal: AbortSignal.any([signal, AbortSignal.timeout(6000)]) }); if (!r.ok || !r.headers.get('content-type')?.startsWith('image/')) throw new Error('No radar image'); return r.blob(); };
  const p = once().catch(async e => { if (signal.aborted) throw e; await new Promise(r => setTimeout(r, 400)); return once(); });
  blobs.set(url, p); p.catch(() => blobs.delete(url)); if (blobs.size > MAX) blobs.delete(blobs.keys().next().value!);
  return p;
}
onmessage = async (e: MessageEvent<{ id: number; url?: string; safe?: boolean; cancel?: boolean }>) => {
  const { id, url, safe, cancel } = e.data; if (cancel) { aborts.get(id)?.abort(); return; }
  const ac = new AbortController(); aborts.set(id, ac);
  try {
    const b = await blob(url!, ac.signal); let bmp = await createImageBitmap(b, { colorSpaceConversion: 'none' });
    if (safe) { const c = new OffscreenCanvas(bmp.width, bmp.height), g = c.getContext('2d', { willReadFrequently: true })!; g.drawImage(bmp, 0, 0); bmp.close(); const d = g.getImageData(0, 0, c.width, c.height); recolor(new Uint32Array(d.data.buffer)); g.putImageData(d, 0, 0); bmp = c.transferToImageBitmap(); }
    postMessage({ id, bmp }, { transfer: [bmp] });
  } catch (x) { postMessage({ id, error: String(x) }); } finally { aborts.delete(id); }
};

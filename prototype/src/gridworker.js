// Fetch + decode value images off the main thread. Posts back [value, mask] byte pairs.
const live = new Map();
onmessage = async ({ data }) => {
  if (data.cancel) { live.get(data.cancel)?.abort(); return; }
  const { key, url, w, h } = data, ac = new AbortController(); live.set(key, ac);
  try {
    const r = await fetch(url, { signal: ac.signal }); if (!r.ok) throw new Error('HTTP ' + r.status);
    const bmp = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
    const c = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true }); c.drawImage(bmp, 0, 0);
    const s = c.getImageData(0, 0, w, h).data, rg = new Uint8Array(w * h * 2);
    for (let i = 0, j = 0; i < s.length; i += 4) { rg[j++] = s[i]; rg[j++] = s[i + 1]; }
    postMessage({ key, rg }, [rg.buffer]);
  } catch (e) { postMessage({ key, error: e.name === 'AbortError' ? 'cancelled' : e.message }); }
  live.delete(key);
};

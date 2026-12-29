// Prototype checks on an emulated phone. Needs Playwright with Chromium. Start `npx vite preview --port 5181` first.
import { createRequire } from 'node:module';
const req = createRequire(process.env.PLAYWRIGHT_FROM ?? import.meta.url), { chromium } = req('playwright');
const URL_ = process.env.URL_ ?? 'http://localhost:5181/', out = [], T = (n, ok, d = '') => out.push([ok === null ? 'INFO' : ok ? 'PASS' : 'FAIL', n, d]);
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
async function phone({ slow, block, nerd } = {}) {
  const c = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1, timezoneId: 'America/Chicago' }), p = await c.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  if (block) await p.route(block, r => r.abort()); const cdp = await c.newCDPSession(p);
  if (slow) { await cdp.send('Network.enable'); await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 165, downloadThroughput: 9e6 / 8, uploadThroughput: 1.5e6 / 8 }); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 }); }
  await p.goto(URL_); await p.waitForFunction(() => window.__wx?.firstLayer, null, { timeout: 30000 }); if (nerd) await p.click('[data-mode=nerd]');
  const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  p.drag = async (x1, y1, x2, y2, n = 12) => { await touch('touchStart', x1, y1); for (let i = 1; i <= n; i++) { await touch('touchMove', x1 + (x2 - x1) * i / n, y1 + (y2 - y1) * i / n); await p.waitForTimeout(16); } await touch('touchEnd'); };
  p.cam = () => p.evaluate(() => { const m = __wx.map, c = m.getCenter(); return [c.lng.toFixed(5), c.lat.toFixed(5), m.getZoom().toFixed(4)].join(); }); p.st = k => p.evaluate(k => __wx.S[k], k); return p;
}
const pick = async (p, l) => { await p.click('#layerBtn'); await p.click(`[data-layer=${l}]`); };
const jobs = {
  async gestures() {
    const p = await phone(); await pick(p, 'temp'); await p.waitForTimeout(1500); const cam = await p.cam(), t = await p.st('t');
    const s = await p.locator('#scrub').boundingBox(); await p.drag(s.x + 20, s.y + 22, s.x + s.width - 40, s.y + 22); await p.waitForTimeout(500);
    T('Time scrub changes time and never moves the map', await p.cam() === cam && await p.st('t') !== t); const t2 = await p.st('t'), lay = await p.st('layer');
    await p.click('[data-mode=nerd]'); await p.waitForTimeout(300); await p.click('[data-mode=easy]'); T('Mode switch keeps map, time and layer', await p.cam() === cam && await p.st('t') === t2 && await p.st('layer') === lay);
    await p.click('[data-mode=nerd]'); await p.waitForTimeout(700); const shot = await p.screenshot({ clip: { x: 60, y: 60, width: 1, height: 1 } }), blank = await p.evaluate(async b => { const i = await createImageBitmap(await (await fetch('data:image/png;base64,' + b)).blob()), c = new OffscreenCanvas(1, 1).getContext('2d'); c.drawImage(i, 0, 0); return [...c.getImageData(0, 0, 1, 1).data].slice(0, 3).join(); }, shot.toString('base64')); T('Map stays fully painted in Nerd mode', blank !== '200,213,218', blank); await p.click('[data-mode=easy]');
    await p.touchscreen.tap(200, 200); await p.waitForTimeout(90); await p.touchscreen.tap(200, 200); await p.waitForTimeout(900); T('Double-tap zooms and drops no pin', +(await p.cam()).split(',')[2] > +cam.split(',')[2] + .5 && !await p.st('place'), await p.cam());
    await p.touchscreen.tap(200, 200); await p.waitForTimeout(330); await p.touchscreen.tap(200, 200); await p.waitForTimeout(900); T('Slow double-tap (about 0.4 s) leaves no pin', !await p.st('place'));
    await p.touchscreen.tap(200, 200); await p.waitForTimeout(1800); T('Single tap opens the place sheet', await p.st('sheet') === 'half'); const c3 = await p.cam(), g = await p.locator('#grip').boundingBox();
    const pinY = () => p.evaluate(() => { const r = document.querySelector('.pin').getBoundingClientRect(), s = document.querySelector('#sheet').getBoundingClientRect(); return r.bottom < s.top && r.top > 0; }); T('Tapped place stays above the half sheet', await pinY());
    await p.drag(200, g.y + 8, 200, g.y + 200); await p.waitForTimeout(500); T('Sheet drags down to peek, map stays still', await p.st('sheet') === 'peek' && await p.cam() === c3, await p.st('sheet'));
    await p.click('#gripBtn', { force: true }); await p.click('#gripBtn', { force: true }); await p.waitForTimeout(800); T('Tapped place stays above the full sheet', await p.st('sheet') === 'full' && await pinY());
    const small = await p.evaluate(() => [...document.querySelectorAll('#dock button,#close,#undo,#sheetBody button,#sheetBody summary,#scrub')].filter(e => e.offsetParent && (e.offsetHeight < 44 || e.offsetWidth < 44)).map(e => e.id || e.className || e.textContent)); T('Touch targets are at least 44x44', !small.length, small.join());
    T('No script errors', !p.errs.length, p.errs.join('; '));
  },
  async failures() {
    const a = await phone({ block: /api\.weather\.gov/ }); await a.touchscreen.tap(200, 200); await a.waitForTimeout(3500); const x = await a.textContent('#sheetBody'); T('NWS outage: says alerts were not checked, invents nothing', /Alerts could not be checked/.test(x) && /did not load/.test(x));
    const b = await phone({ block: /opengeo/ }); await b.waitForTimeout(500); T('Radar outage: clear message', /not responding/.test(await b.textContent('#notice')));
    const c = await phone({ nerd: true }); await pick(c, 'temp'); await c.click('#modelBtn'); await c.click('[data-model=gfs]'); await c.click('#close'); await pick(c, 'snow'); await c.waitForTimeout(500); const n = await c.textContent('#notice'); T('Missing variable: GFS snow is announced, not swapped silently', /GFS does not publish snow/.test(n), n);
  },
  async speed() {
    const p = await phone({ slow: true }); const m = await p.evaluate(() => ({ first: __wx.loaded, layer: __wx.firstLayer, js: performance.getEntriesByType('resource').reduce((a, r) => a + r.transferSize, 0) }));
    T('Map usable under 3 s (4G, 4x slower CPU)', m.first < 3000, `all basemap tiles drawn at ${(m.first / 1000).toFixed(2)} s`); T('First weather layer on screen', null, `${(m.layer / 1000).toFixed(2)} s`);
    const timed = async f => { const s = await p.evaluate(() => { __wx.drawn = 0; return performance.now(); }); await f(); await p.waitForFunction(() => __wx.drawn > 0, null, { polling: 10, timeout: 15000 }); return Math.round(await p.evaluate(() => __wx.drawn) - s); };
    await p.waitForTimeout(6000); await p.click('#layerBtn'); const un = await timed(() => p.click('[data-layer=wind]')); T('Uncached layer under 1.5 s', un < 1500, `${un} ms`); await p.waitForTimeout(3000);
    const r = []; for (let i = 0; i < 3; i++) { r.push(await timed(() => p.evaluate(() => { const e = document.querySelector('#range'); e.value = +e.value + 1; e.dispatchEvent(new Event('input')); }))); await p.waitForTimeout(1500); } T('Cached time step under 100 ms', Math.max(...r) < 100, r.join(', ') + ' ms');
    const resp = await p.evaluate(async () => { const o = {}; for (const [n, sel] of [['mode', '[data-mode=nerd]'], ['layers', '#layerBtn'], ['help', '#helpBtn']]) { const s = performance.now(); document.querySelector(sel).click(); await new Promise(r => requestAnimationFrame(() => setTimeout(r))); o[n] = Math.round(performance.now() - s); await new Promise(r => setTimeout(r, 600)); } return o; }); T('Tap response under 100 ms', Math.max(...Object.values(resp)) < 100, JSON.stringify(resp));
    const fps = await p.evaluate(async () => { const m = __wx.map; let n = 0, on = true; const f = () => { n++; on && requestAnimationFrame(f); }; requestAnimationFrame(f); m.easeTo({ center: [-90, 38], zoom: 7, duration: 2500 }); await new Promise(r => setTimeout(r, 2500)); on = false; return Math.round(n / 2.5); }); T('Pan and zoom frame rate', null, `${fps} fps on a software renderer, so this is not a valid phone result`);
  },
};
const only = process.argv.slice(2); await Promise.all(Object.entries(jobs).filter(([k]) => !only.length || only.includes(k)).map(([k, f]) => f().catch(e => T(k + ' crashed', false, e.message.slice(0, 300)))));
for (const r of out) console.log(r.join(' | ')); await browser.close(); process.exit(out.some(r => r[0] === 'FAIL') ? 1 : 0);

import { memo, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { get, useStore, type State } from '../lib/store';
import { ALERT_STYLE, LAYERS } from '../lib/layers';
import { SAFE } from '../lib/ramp';
import { age, clock, day, stamp } from '../lib/time';
import { framesOf, locate, openPanel, refreshAll, setIndex, setMode, shownTime, stopPlay, togglePlay, zoneOf } from '../lib/actions';
import { Icon } from './icons';

export function Dock() {
  const mode = useStore(s => s.mode), layer = useStore(s => s.layer), l = LAYERS[layer], ref = useRef<HTMLElement>(null), helpOn = useStore(s => s.panel === 'help' && s.sheet !== 'hidden'), checking = useStore(s => s.checking);
  useLayoutEffect(() => { const o = new ResizeObserver(() => document.documentElement.style.setProperty('--dock', ref.current!.offsetHeight + 'px')); o.observe(ref.current!); return () => o.disconnect(); }, []);
  return <section id="dock" ref={ref} aria-label="Map controls">
    <div className="row tools">
      <button id="searchBtn" aria-label="Search for a place" onClick={() => openPanel('search')}><Icon n="search" /></button>
      <button id="locBtn" aria-label="Use my location" onClick={locate}><Icon n="locate" /></button>
      <button id="layerBtn" onClick={() => openPanel('layers')}><Icon n="layers" /><span id="layerName">{mode === 'easy' ? l.easy : l.nerd}</span></button>
      {mode === 'nerd' && <button id="modelBtn" onClick={() => openPanel('models')}>Models</button>}
      <button id="refreshBtn" aria-label="Refresh: check NOAA for new data" aria-busy={checking} onClick={refreshAll}><Icon n="refresh" /></button>
    </div>
    <Legend /><Time />
    <nav id="modes" aria-label="Mode">
      <button data-mode="easy" aria-pressed={mode === 'easy'} onClick={() => setMode('easy')}>Easy</button><button data-mode="nerd" aria-pressed={mode === 'nerd'} onClick={() => setMode('nerd')}>Nerd</button>
      <button id="helpBtn" aria-pressed={helpOn} onClick={() => openPanel('help')}>Help Me Understand</button>
    </nav>
  </section>;
}
const NOAA_BAR = 'linear-gradient(90deg,#8590b1 0%,#4660a0 12%,#5db1cb 20%,#3ed677 30%,#0a7b0d 45%,#0a6b0b 48%,#cec802 56%,#ffe200 58%,#ffb100 66%,#ff0400 74%,#a21011 82%,#ae0303 90%,#fff 91%,#fa75ff 100%)';
export const RISK: Record<string, string> = { TSTM: 'Thunderstorms', MRGL: '1 Marginal', SLGT: '2 Slight', ENH: '3 Enhanced', MDT: '4 Moderate', HIGH: '5 High' };
export const outlookShown = (s: State) => (s.layer === 'outlook' ? s.outlooks[framesOf(s).indexOf(shownTime(s)!)] : undefined);
export const risksOf = (o: ReturnType<typeof outlookShown>) => (o?.data.features ?? []).map(f => f.properties as { LABEL?: string; LABEL2?: string; fill?: string }).filter(p => p?.LABEL && RISK[p.LABEL]);
// Redrawn only when the layer, mode, colors or outlook day change, never while scrubbing radar.
function Legend() { const layer = useStore(s => s.layer), nerd = useStore(s => s.mode === 'nerd'), noaa = useStore(s => s.noaaColors), o = useStore(outlookShown); return <LegendBar layer={layer} nerd={nerd} noaa={noaa} o={o} />; }
const LegendBar = memo(function LegendBar({ layer, nerd, noaa, o }: { layer: State['layer']; nerd: boolean; noaa: boolean; o: ReturnType<typeof outlookShown> }) {
  const s = { layer, noaaColors: noaa };
  if (s.layer === 'radar') return s.noaaColors && nerd ? <div id="legend" role="img" aria-label="NOAA radar colors from 0 to 70 dBZ"><span className="u">dBZ</span><div className="bar" style={{ background: NOAA_BAR }}>{[10, 20, 30, 40, 50, 60].map(v => <em key={v} style={{ left: v / 68 * 100 + '%' }}>{v}</em>)}</div></div>
    : <div id="legend" role="img" aria-label="Radar strength. Light blue is light, dark blue is moderate, yellow and orange are heavy, dark red is extreme."><span className="u">{nerd ? 'dBZ' : ''}</span>{SAFE.map(b => <span key={b.from} className="b" style={{ background: b.color, color: b.from >= 25 && b.from < 40 || b.from >= 50 ? '#fff' : '#14262e', flex: nerd ? 1 : b.word ? Math.max(1, b.word.length * .23) : .5 }}>{nerd ? b.from : b.word}</span>)}</div>;
  if (s.layer === 'alerts') return <div id="legend" role="img" aria-label="Red is a warning, orange is a watch, blue is an advisory.">{Object.values(ALERT_STYLE).map(a => <span key={a.label} className="b mid" style={{ background: a.color, color: a.label === 'Watch' ? '#14262e' : '#fff' }}>{a.label}</span>)}</div>;
  if (s.layer === 'satellite') return <div id="legend" role="img" aria-label="Dark is clear sky or low cloud. White is high cloud."><span className="b mid" style={{ background: 'linear-gradient(90deg,#39474e,#6f7f86)', color: '#fff' }}>Clear or low cloud</span><span className="b mid" style={{ background: 'linear-gradient(90deg,#aab6ba,#eef2f3)' }}>High cloud</span></div>;
  const r = risksOf(o); return <div id="legend" role="img" aria-label={'Storm risk on this map: ' + (r.map(x => RISK[x.LABEL!]).join(', ') || 'no areas outlined')}>{r.length ? r.map(x => <span key={x.LABEL} className="b mid" style={{ background: x.fill }}>{r.length > 3 ? RISK[x.LABEL!].replace(/^\d /, '').replace('Thunderstorms', 'Storms') : RISK[x.LABEL!]}</span>) : <span className="b mid">No thunderstorm areas outlined</span>}</div>;
});
function Time() {
  const s = useStore(x => x), fs = framesOf(s), t = shownTime(s), tz = zoneOf(s), l = LAYERS[s.layer], o = outlookShown(s), i = t === null ? 0 : fs.indexOf(t);
  let when = 'Loading', src = ''; if (t === null && s.lost.includes(s.layer)) { when = 'Not loaded'; src = 'Tap Refresh to try again'; } const missing = s.layer === 'alerts' && s.alertsFailed && !s.mapAlerts;
  if (missing) { when = 'Alerts did not load'; src = 'Check weather.gov'; }
  else if (t !== null) {
    if (s.layer === 'alerts') { when = 'Active now'; src = `${s.mode === 'nerd' ? 'NWS, ' + s.mapAlerts!.data.features.length + ' alerts, ' : ''}checked ${clock(s.mapAlerts!.at, tz)}`; }
    else if (o) { when = `Day ${o.day}: until ${stamp(o.expires, tz)}`; src = s.mode === 'nerd' ? `NOAA SPC, issued ${stamp(o.issued, tz)}` : `Issued ${age(o.issued).replace(' old', ' ago')}`; }
    else { when = stamp(t, tz); src = s.mode === 'nerd' ? `${l.source}, ${age(t)}` : `Live, ${age(t)}`; }
  }
  const box = useRef<HTMLDivElement>(null), raf = useRef<number | null>(null), range = useRef<HTMLInputElement>(null);
  const move = (x: number) => { if (raf.current === null) requestAnimationFrame(() => { const b = box.current!.getBoundingClientRect(), n = framesOf(get()).length; setIndex(Math.round((raf.current! - b.left - 12) / (b.width - 24) * (n - 1))); raf.current = null; }); raf.current = x; };
  return <div className="row time">
    <button id="play" aria-label={s.playing ? 'Pause' : 'Play'} disabled={fs.length < 2} onClick={togglePlay}><Icon n={s.playing ? 'pause' : 'play'} /></button>
    <div className="timeCol"><div className="stamp"><strong id="when">{when}</strong><span id="src" title={src}>{src}</span></div>
      <div id="scrub" ref={box} onPointerDown={e => { if (fs.length < 2) return; stopPlay(); e.currentTarget.setPointerCapture(e.pointerId); range.current?.focus({ preventScroll: true }); move(e.clientX); }} onPointerMove={e => e.currentTarget.hasPointerCapture(e.pointerId) && move(e.clientX)}>
        <Ticks fs={fs} i={i} tz={tz} labels={s.layer === 'outlook' ? s.outlooks.map(x => 'Day ' + x.day) : s.layer === 'alerts' ? ['Now'] : undefined} />
        <input id="range" ref={range} type="range" min={0} max={Math.max(0, fs.length - 1)} step={1} value={i} disabled={fs.length < 2} aria-label="Time" aria-valuetext={when} onChange={e => { stopPlay(); setIndex(+e.target.value); }} />
      </div></div>
  </div>;
}
function Ticks({ fs, i, tz, labels }: { fs: number[]; i: number; tz: string; labels?: string[] }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => { const o = new ResizeObserver(e => setWidth(e[0].contentRect.width)); o.observe(ref.current!); return () => o.disconnect(); }, []);
  useEffect(() => {
    const c = ref.current!, draw = () => {
      const W = c.clientWidth, h = c.clientHeight, d = devicePixelRatio, g = c.getContext('2d')!; c.width = W * d; c.height = h * d; g.scale(d, d); g.font = '600 12px "Public Sans Variable",sans-serif'; if (!fs.length) return;
      const pad = 12, n = fs.length, x = (k: number) => (n < 2 ? pad : pad + (W - 2 * pad) * k / (n - 1)); g.fillStyle = '#d5dcdb'; g.fillRect(pad, 20, W - 2 * pad, 4);
      const text = fs.map((f, k) => labels?.[k] ?? clock(f, tz).replace(/ ([AP])M/, (_, p: string) => p.toLowerCase())), days = labels ? [] : fs.map(f => day(f, tz)); let last = -99;
      fs.forEach((_, k) => { g.fillStyle = '#50646d'; g.fillRect(x(k) - .75, 16, 1.5, 12); const end = k === n - 1; if (end && n > 1 ? true : x(k) - last > 50 && (n < 2 || x(n - 1) - x(k) > 54)) { g.textAlign = k === 0 ? 'left' : end ? 'right' : 'center'; g.fillText(days[k] && k && days[k] !== days[k - 1] && !end ? days[k] : text[k], x(k) + (k === 0 ? -10 : end ? 10 : 0), 41); last = x(k); } });
      g.fillStyle = '#14262e'; g.beginPath(); g.arc(x(i), 22, 10, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(x(i), 22, 3.5, 0, 7); g.fill();
    };
    draw();
  }, [fs, i, tz, width, labels?.join()]);
  return <canvas id="ticks" ref={ref} aria-hidden="true" />;
}

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { get, set, useStore, type SheetPos } from '../lib/store';
import { closePanel, zoneOf } from '../lib/actions';
import { setLift, keepVisible } from '../map/engine';
import { summarize } from '../lib/nws';
import { dayTime } from '../lib/time';
import { Icon } from './icons';
import { PlacePanel } from './Place';
import { LayersPanel, ModelsPanel, RefreshPanel, SearchPanel } from './Panels';
import { HelpPanel } from './Help';

const wide = matchMedia('(min-width:900px)');
const room = () => innerHeight - (document.getElementById('dock')?.offsetHeight ?? 200);
export const heightOf = (p: SheetPos) => ({ hidden: 0, peek: 82, half: Math.round(room() * .5), full: Math.max(200, room() - 110) })[p];
export function Sheet() {
  const pos = useStore(s => s.sheet), panel = useStore(s => s.panel), mode = useStore(s => s.mode), el = useRef<HTMLElement>(null), body = useRef<HTMLDivElement>(null), back = useRef<Element | null>(null), [, bump] = useState(0);
  const drag = useRef<{ y: number; h: number; now: number; v: number; ly: number; lt: number; id: number } | null>(null), moved = useRef(false);
  useLayoutEffect(() => {
    const full = heightOf('full'), h = heightOf(pos), s = el.current!; document.documentElement.style.setProperty('--full', full + 'px'); document.documentElement.style.setProperty('--lift', h + 'px');
    s.style.transform = pos === 'hidden' ? '' : `translateY(${full - h}px)`; body.current!.style.maxHeight = wide.matches ? '' : Math.max(0, h - 60) + 'px'; setLift(wide.matches ? 0 : h);
  });
  useEffect(() => { const f = () => bump(n => n + 1), k = (e: KeyboardEvent) => { if (e.key === 'Escape' && get().sheet !== 'hidden') closePanel(); }; addEventListener('resize', f); addEventListener('keydown', k); return () => { removeEventListener('resize', f); removeEventListener('keydown', k); }; }, []);
  useEffect(() => { body.current!.scrollTop = 0; }, [panel, mode]);
  useEffect(() => { if (pos !== 'hidden' && !back.current) back.current = document.activeElement; if (pos === 'hidden') { (back.current as HTMLElement | null)?.focus?.({ preventScroll: true }); back.current = null; } }, [pos]);
  const go = (sheet: SheetPos) => { set({ sheet }); requestAnimationFrame(keepVisible); };
  const end = () => {
    const d = drag.current; drag.current = null; if (!d) return; el.current!.classList.remove('drag');
    if (moved.current) { const h = d.now + d.v * 180, p = (['peek', 'half', 'full'] as SheetPos[]).reduce((a, b) => (Math.abs(heightOf(b) - h) < Math.abs(heightOf(a) - h) ? b : a)); if (d.now < 45) closePanel(); else { go(p); bump(n => n + 1); } setTimeout(() => { moved.current = false; }); }
  };
  return <section id="sheet" ref={el} aria-label="Details" data-pos={pos} inert={pos === 'hidden'}>
    <div id="grip" onPointerDown={e => { if (wide.matches || (e.target as Element).closest('#close')) return; moved.current = false; const h = heightOf(pos); drag.current = { y: e.clientY, h, now: h, v: 0, ly: e.clientY, lt: e.timeStamp, id: e.pointerId }; }}
      onPointerMove={e => {
        const d = drag.current; if (!d || d.id !== e.pointerId) return; const dy = d.y - e.clientY; if (Math.abs(dy) > 5 && !moved.current) { moved.current = true; e.currentTarget.setPointerCapture(e.pointerId); el.current!.classList.add('drag'); } if (!moved.current) return;
        d.v = (d.ly - e.clientY) / Math.max(1, e.timeStamp - d.lt); d.ly = e.clientY; d.lt = e.timeStamp; const full = heightOf('full'); d.now = Math.min(full, Math.max(40, d.h + dy)); el.current!.style.transform = `translateY(${full - d.now}px)`; body.current!.style.maxHeight = Math.max(0, d.now - 60) + 'px';
      }} onPointerUp={end} onPointerCancel={end}>
      <button id="gripBtn" aria-label={pos === 'full' ? 'Shrink details' : 'Expand details'} onClick={() => { if (!moved.current) go(pos === 'peek' ? 'half' : pos === 'half' ? 'full' : 'peek'); }}><i /></button>
      <Head /><button id="close" aria-label="Close details" onClick={closePanel}><Icon n="close" /></button>
    </div>
    <div id="sheetBody" ref={body} tabIndex={-1}>{panel === 'place' ? <PlacePanel /> : panel === 'layers' ? <LayersPanel /> : panel === 'models' ? <ModelsPanel /> : panel === 'help' ? <HelpPanel /> : panel === 'search' ? <SearchPanel /> : panel === 'refresh' ? <RefreshPanel /> : null}</div>
  </section>;
}
function Head() {
  const s = useStore(x => x), d = s.data; let title = '', sub = '', hot = false;
  if (s.panel === 'place') { title = s.place?.name ?? ''; const a = d.alerts, m = summarize(d, t => dayTime(t, zoneOf(s))); if (a?.length) { sub = a[0].event + (a.length > 1 ? ` and ${a.length - 1} more` : ''); hot = true; } else if (d.errors.alerts) { sub = 'Alerts could not be checked'; hot = true; } else sub = m ? `${m.now.temperature}°F. ${m.head}` : d.errors.point || d.errors.hourly ? 'Forecast not available' : 'Loading the NWS forecast'; }
  else [title, sub] = ({ layers: ['Choose a layer', 'One main layer shows at a time'], models: ['Models', 'Computer forecasts to compare'], help: ['Help Me Understand', 'About what is on screen now'], search: ['Find a place', 'City, state or ZIP code'], refresh: ['Refresh', s.checking ? 'Checking NOAA for new data' : s.checks.some(c => c.state === 'new') ? 'New data loaded' : s.checks.some(c => c.state === 'failed') ? 'Some sources did not answer' : 'No new data'] } as Record<string, [string, string]>)[s.panel ?? ''] ?? ['', ''];
  return <div id="sheetHead" aria-live={s.panel === 'refresh' ? 'polite' : undefined}><h2>{title}</h2><p className={hot ? 'hot' : ''}>{sub}</p></div>;
}

import { useEffect, useRef, useState } from 'react';
import { set, useStore } from '../lib/store';
import { LAYERS, MODELS, type LayerId } from '../lib/layers';
import { chooseLayer, closePanel, refreshAll, setPlace, snap, zoneOf } from '../lib/actions';
import { loadPlaces, search, type Hit } from '../lib/search';
import { full } from '../lib/time';
import { Legal } from './Place';
export function LayersPanel() {
  const s = useStore(x => x), nerd = s.mode === 'nerd';
  return <><div className="picks">{(Object.keys(LAYERS) as LayerId[]).map(id => <button key={id} className="pick" data-layer={id} aria-pressed={s.layer === id} onClick={() => { chooseLayer(id); if (innerWidth < 900) closePanel(); }}><i style={{ background: LAYERS[id].swatch }} /><span><strong>{nerd ? LAYERS[id].nerd : LAYERS[id].easy}</strong><small>{nerd ? LAYERS[id].source : LAYERS[id].desc}</small></span></button>)}</div>
    {nerd ? <><section><h3>On top</h3><label className="sw"><input type="checkbox" checked={s.outlines} onChange={e => set({ outlines: e.target.checked })} />Outline official warnings and watches</label></section>
      <section><h3>Radar colors</h3><div className="seg"><button aria-pressed={!s.noaaColors} onClick={() => set({ noaaColors: false })}>Color-blind safe</button><button aria-pressed={s.noaaColors} onClick={() => set({ noaaColors: true })}>NOAA original</button></div></section>
      <section><h3><label htmlFor="op">Layer strength</label></h3><input id="op" type="range" min={20} max={100} value={Math.round(s.opacity * 100)} onChange={e => set({ opacity: +e.target.value / 100 })} /></section></>
      : <p className="fine">Official warnings (red) and watches (dashed) are always outlined on the map.</p>}</>;
}
export const ModelsPanel = () => <><p>Model maps are not connected yet. When they are, you will pick a model, a run and a variable here, and compare two models side by side.</p><ul className="models">{MODELS.map(([n, d]) => <li key={n}><strong>{n}</strong><small>{d}</small><b className="tag">Not connected</b></li>)}</ul><p className="fine">NAM, SREF, HREF and HiresW are left out because NOAA retired them.</p></>;
const WORD = { checking: 'Checking', new: 'New data', same: 'No new data', failed: 'No answer', none: 'Not available' };
export function RefreshPanel() {
  const s = useStore(x => x), tz = zoneOf(s), nerd = s.mode === 'nerd';
  return <><ul className="checks">{s.checks.map(c => <li key={c.name} data-state={c.state}><div><strong>{c.name}</strong><b className="tag">{WORD[c.state]}</b></div><p>{c.state === 'checking' ? 'Asking NOAA' : c.state === 'failed' ? 'NOAA did not answer. What you had is still shown.' : c.newest ? `${c.name === 'Official alerts' ? 'Checked' : c.state === 'new' ? 'Newest data' : 'Latest is still'}: ${full(c.newest, tz)}` : ''}{c.note ? `${c.newest ? '. ' : ''}${c.note}.` : ''}</p></li>)}
    {nerd && !s.checking && <li data-state="none"><div><strong>Models</strong><b className="tag">Not connected</b></div><p>Each model will list its newest run here.</p></li>}</ul>
    {!s.checking && <button className="wide" onClick={refreshAll}>Check again</button>}<p className="fine">Official alerts are also checked on their own every few minutes while the app is open. Everything else updates when you tap Refresh.</p><Legal /></>;
}
export function SearchPanel() {
  const [q, setQ] = useState(''), [hits, setHits] = useState<Hit[]>([]), [bad, setBad] = useState(false), ref = useRef<HTMLInputElement>(null), n = useRef(0);
  useEffect(() => { ref.current?.focus({ preventScroll: true }); loadPlaces().catch(() => setBad(true)); }, []);
  useEffect(() => { const me = ++n.current; if (q.trim().length < 2) return setHits([]); loadPlaces().then(d => { if (me === n.current) { setBad(false); setHits(search(q, d.places, d.zips)); } }, () => setBad(true)); }, [q]);
  const go = (h: Hit) => { ref.current?.blur(); snap(); setPlace({ lat: h.lat, lng: h.lng, name: h.sub ? `${h.label}, ${h.sub}` : h.label }, { fly: true }); };
  return <form onSubmit={async e => { e.preventDefault(); const d = await loadPlaces().catch(() => null), h = d && search(q, d.places, d.zips)[0]; if (h) go(h); }}><input id="q" ref={ref} type="search" aria-label="City, state or ZIP code" autoComplete="off" enterKeyHint="search" placeholder="Olathe or 66061" value={q} onChange={e => setQ(e.target.value)} />
    <div className="results" role="status">{hits.map(h => <button type="button" key={h.label + h.sub + h.lat} onClick={() => go(h)}><strong>{h.label}</strong><span>{h.sub}</span></button>)}{bad ? <p>The place list did not load. Tap the map instead.</p> : q.trim().length > 1 && !hits.length ? <p>No match yet. Try the city and state, or a ZIP code.</p> : null}</div></form>;
}

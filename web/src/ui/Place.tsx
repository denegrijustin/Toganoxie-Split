import { useEffect, useState } from 'react';
import { useStore } from '../lib/store';
import { retry, zoneOf } from '../lib/actions';
import { alertClass, cToF, kmhToMph, loadDiscussion, mToMiles, paToHpa, summarize, type Alert, type Discussion, type Period, type PlaceData } from '../lib/nws';
import { age, clock, dayTime, full, hour, day } from '../lib/time';

export const Legal = () => <p className="fine legal">This app does not replace official NWS warnings. For life-safety decisions, use <a href="https://www.weather.gov/" target="_blank" rel="noopener">weather.gov</a> and local officials.</p>;
const Wait = ({ children }: { children: string }) => <p className="wait">{children}</p>;
const official = (a: Alert) => (/^https:\/\/api\.weather\.gov\//.test(a['@id'] ?? '') ? a['@id']! : `https://api.weather.gov/alerts/${encodeURIComponent(a.id)}`);

function Alerts({ d, tz }: { d: PlaceData; tz: string }) {
  const bad = d.errors.alerts, old = d.alertsAt && Date.now() - d.alertsAt > 6e5;
  if (bad || old) return <div className="alert bad"><strong>{bad ? 'Alerts could not be checked.' : `Alerts were last checked at ${clock(d.alertsAt!, tz)}.`}</strong> Go to <a href="https://www.weather.gov/" target="_blank" rel="noopener">weather.gov</a> before relying on this page.</div>;
  if (!d.alerts) return <Wait>Checking official alerts</Wait>;
  return <>{d.alerts.map(a => <details key={a.id} className={`alert ${alertClass(a.event)}`}><summary><strong>{a.event}</strong><span>{a.ends ?? a.expires ? `Until ${dayTime((a.ends ?? a.expires)!, tz)}` : ''}</span></summary>
    {a.headline && <p>{a.headline}</p>}{a.instruction && <p>{a.instruction}</p>}{a.description && <p className="pre">{a.description}</p>}
    <p>Issued by {a.senderName}. <a href={official(a)} target="_blank" rel="noopener">Official alert record</a></p></details>)}</>;
}
export function PlacePanel() {
  const d = useStore(s => s.data), place = useStore(s => s.place), mode = useStore(s => s.mode), tz = useStore(zoneOf); if (!place) return null;
  if (d.errors.point === 'not-covered') return <><Alerts d={d} tz={tz} /><p>The National Weather Service has no forecast for this spot. Pick a place in the United States.</p></>;
  if (d.errors.point || d.errors.hourly) return <><Alerts d={d} tz={tz} /><div className="alert bad"><strong>The NWS forecast did not load.</strong> Nothing here is filled in from another source. <button className="link" onClick={retry}>Try again</button></div></>;
  const sum = summarize(d, t => dayTime(t, tz)); if (!sum || !d.hourly || !d.point) return <><Alerts d={d} tz={tz} /><Wait>Getting the official forecast</Wait></>;
  const link = `https://forecast.weather.gov/MapClick.php?lat=${place.lat.toFixed(4)}&lon=${place.lng.toFixed(4)}`;
  const saved = d.saved && <div className="alert bad"><strong>Saved copy.</strong> The live forecast did not load. This one was downloaded {full(d.fetchedAt!, tz)}. <button className="link" onClick={retry}>Try again</button></div>;
  const source = <p className="fine">National Weather Service, {d.point.gridId} office. Updated {full(d.hourly.updateTime, tz)}. <a href={link} target="_blank" rel="noopener">See it on weather.gov</a></p>;
  const days = <section><h3>Official NWS forecast</h3>{d.forecast ? d.forecast.periods.slice(0, 14).map(p => <details className="period" key={p.startTime}><summary><strong>{p.name}</strong><span>{p.shortForecast}</span><b>{p.temperature}°</b></summary><p>{p.detailedForecast}</p></details>) : d.errors.forecast ? <p>The 7-day forecast did not load.</p> : <Wait>Loading</Wait>}{source}</section>;
  if (mode === 'easy') return <><Alerts d={d} tz={tz} />{saved}
    <section className="lead"><h2>{sum.head}</h2><p>{sum.when}</p><dl className="facts"><F t="Now">{sum.now.temperature}°</F><F t="High, 24 h">{sum.hi}°</F><F t="Low, 24 h">{sum.lo}°</F><F t="Top wind">{sum.wind} <small>mph</small></F></dl></section>
    <section><h3>Next 24 hours</h3><Hours h={sum.hours.slice(0, 24)} tz={tz} /></section>
    <section><h3>What to do</h3><ul>{sum.todo.map(x => <li key={x}>{x}</li>)}</ul></section>
    <section><h3>How sure is this?</h3><p>{sum.peak >= 15 ? `A ${sum.peak}% chance means that in 100 similar situations, about ${sum.peak} would bring rain or snow to a given spot in that hour.` : 'NWS gives rain and snow a low chance. Low is not the same as zero.'} Forecasts are most reliable for the next day or two and less so after about day 5.</p><p className="fine">This is one official forecast. How far the computer models agree is not shown yet.</p></section>
    {days}<Legal /></>;
  const o = d.obs, q = (v: { value: number | null } | undefined, f: (n: number) => number, digits = 0) => (v?.value == null ? '–' : f(v.value).toFixed(digits));
  return <><Alerts d={d} tz={tz} />{saved}
    <section><h3>NWS hourly, next 48 hours</h3><Meteogram h={d.hourly.periods.filter(p => Date.parse(p.endTime) > Date.now()).slice(0, 48)} tz={tz} /></section>
    <section><h3>Latest observation</h3>{o ? <><p>{o.name} ({o.station}), {dayTime(o.timestamp, tz)}, {age(o.timestamp)}{o.textDescription ? `. ${o.textDescription}` : ''}</p><dl className="facts three"><F t="Temp">{q(o.temperature, cToF)} <small>°F</small></F><F t="Dew point">{q(o.dewpoint, cToF)} <small>°F</small></F><F t="Wind">{q(o.windSpeed, kmhToMph)} <small>mph</small></F><F t="Pressure">{q(o.barometricPressure, paToHpa, 1)} <small>hPa</small></F><F t="Gust">{q(o.windGust, kmhToMph)} <small>mph</small></F><F t="Visibility">{q(o.visibility, mToMiles, 1)} <small>mi</small></F></dl></> : d.errors.obs ? <p>The nearest station did not respond.</p> : <Wait>Loading</Wait>}</section>
    <Afd office={d.point.cwa} tz={tz} />
    <section><h3>Forecast grid</h3><p>{d.point.gridId} {d.point.gridX},{d.point.gridY}. Radar {d.point.radarStation}. Zone {d.point.forecastZone?.split('/').pop()}. Time zone {tz}.</p></section>
    {days}<Legal /></>;
}
const F = ({ t, children }: { t: string; children: React.ReactNode }) => <div><dt>{t}</dt><dd>{children}</dd></div>;
const Hours = ({ h, tz }: { h: Period[]; tz: string }) => <ol className="hours" tabIndex={0} aria-label="Hourly forecast">{h.map((p, i) => <li key={p.startTime}><span>{i ? hour(p.startTime, tz) : 'Now'}</span><b>{p.temperature}°</b><i style={{ height: Math.max(2, (p.probabilityOfPrecipitation?.value ?? 0) * .3) }} aria-hidden="true" /><small>{p.probabilityOfPrecipitation?.value ?? 0}%</small></li>)}</ol>;
function Afd({ office, tz }: { office: string; tz: string }) {
  const [a, setA] = useState<Discussion | 'bad' | null>(null), [open, setOpen] = useState(false);
  useEffect(() => { setA(null); }, [office]);
  useEffect(() => { if (!open || a) return; const c = new AbortController(); loadDiscussion(office, c.signal).then(setA, () => { if (!c.signal.aborted) setA('bad'); }); return () => c.abort(); }, [open, office, a]);
  return <details className="period" onToggle={e => setOpen(e.currentTarget.open)}><summary><strong>Forecaster discussion</strong><span>What the {office} office thinks, in its own words</span></summary>{a === 'bad' ? <p>The discussion did not load.</p> : a ? <><p className="fine">Issued {full(a.issuanceTime, tz)}</p><pre>{a.productText.trim()}</pre></> : <Wait>Loading</Wait>}</details>;
}
function Meteogram({ h, tz }: { h: Period[]; tz: string }) {
  const W = 358, L = 30, X = (i: number) => L + (W - L - 6) * i / Math.max(1, h.length - 1), t = h.map(p => p.temperature), lo = Math.floor((Math.min(...t) - 2) / 5) * 5, hi = Math.ceil((Math.max(...t) + 2) / 5) * 5, Y = (v: number) => 14 + 92 * (1 - (v - lo) / (hi - lo));
  const ticks = h.flatMap((p, i) => (i % 12 === 0 ? [{ i, s: `${day(p.startTime, tz)} ${hour(p.startTime, tz)}` }] : [])), pop = h.map(p => p.probabilityOfPrecipitation?.value ?? 0), wind = h.map(p => Math.max(0, ...(p.windSpeed.match(/\d+/g) ?? []).map(Number))), wm = Math.max(20, ...wind);
  return <svg className="meteo" viewBox={`0 0 ${W} 272`} role="img" aria-label={`Temperature from ${Math.min(...t)} to ${Math.max(...t)} degrees. Highest hourly chance of rain or snow ${Math.max(...pop)} percent. Top wind ${Math.max(...wind)} miles per hour.`}>
    <text x="0" y="9" className="t">Temperature, °F</text>{[lo, (lo + hi) / 2, hi].map(v => <g key={v}><line x1={L} x2={W - 6} y1={Y(v)} y2={Y(v)} /><text x={L - 5} y={Y(v) + 4} textAnchor="end">{Math.round(v)}</text></g>)}<polyline points={t.map((v, i) => `${X(i)},${Y(v)}`).join(' ')} />
    <text x="0" y="126" className="t">Chance of rain or snow, %</text>{[0, 100].map(v => <g key={v}><line x1={L} x2={W - 6} y1={182 - v * .48} y2={182 - v * .48} /><text x={L - 5} y={186 - v * .48} textAnchor="end">{v}</text></g>)}{pop.map((v, i) => <rect key={i} x={X(i) - 2.4} width="4.8" y={182 - v * .48} height={v * .48} />)}
    <text x="0" y="202" className="t">Wind, mph</text>{[0, wm].map(v => <g key={v}><line x1={L} x2={W - 6} y1={250 - v / wm * 40} y2={250 - v / wm * 40} /><text x={L - 5} y={254 - v / wm * 40} textAnchor="end">{v}</text></g>)}<polyline className="w" points={wind.map((v, i) => `${X(i)},${250 - v / wm * 40}`).join(' ')} />
    {ticks.map(k => <text key={k.i} x={X(k.i)} y="268" textAnchor={k.i ? 'middle' : 'start'}>{k.s}</text>)}
  </svg>;
}

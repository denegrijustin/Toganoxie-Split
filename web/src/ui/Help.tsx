import { useStore } from '../lib/store';
import { ALERT_STYLE, LAYERS } from '../lib/layers';
import { SAFE } from '../lib/ramp';
import { framesOf, shownTime, zoneOf } from '../lib/actions';
import { summarize } from '../lib/nws';
import { age, dayTime, full } from '../lib/time';
import { outlookShown, risksOf, RISK } from './Dock';
import { Legal } from './Place';
// Written explanations filled only with what is on screen. Nothing here comes from outside the displayed data.
const Terms = ({ t }: { t: [string, string][] }) => <section><h3>Words on this screen</h3><dl className="terms">{t.map(([a, b]) => <div key={a}><dt>{a}</dt><dd>{b}</dd></div>)}</dl></section>;
const Key = ({ c, children }: { c: string; children: React.ReactNode }) => <li><i className="dot" style={{ background: c }} />{children}</li>;
export function HelpPanel() {
  const s = useStore(x => x), tz = zoneOf(s), t = shownTime(s), l = LAYERS[s.layer], nerd = s.mode === 'nerd', sum = s.place ? summarize(s.data, x => dayTime(x, tz)) : null, o = outlookShown(s), newest = framesOf(s).at(-1);
  return <>
    <section><h3>What you are looking at</h3>
      {t === null ? <p>{l.easy} is still loading.</p> : s.layer === 'radar' ? <p>Radar at <strong>{full(t, tz)}</strong>, {age(t)}. {t === newest ? 'This is the newest image the app has. ' : 'This is an earlier image, not the current one. '}Radar sends out radio waves and measures how strongly rain, snow or hail bounces them back.</p>
        : s.layer === 'satellite' ? <p>Clouds at <strong>{full(t, tz)}</strong>, {age(t)}. The satellite measures heat, so it works at night. White means cold, high cloud tops. Dark means warm ground or low cloud.</p>
        : s.layer === 'alerts' ? <p>{s.mapAlerts!.data.features.length} official National Weather Service alerts, checked {full(s.mapAlerts!.at, tz)}. Tap a place to read the ones that apply there.</p>
        : o ? <p>The Storm Prediction Center's outlook for severe thunderstorms on <strong>day {o.day}</strong>, from {full(o.valid, tz)} to {full(o.expires, tz)}. It is about severe storms, not ordinary rain or snow.</p> : null}</section>
    <section><h3>The colors</h3><ul className="plain">
      {s.layer === 'radar' ? s.noaaColors && nerd ? <li>These are NOAA's own colors. Blue and green are lighter, yellow and orange are heavier, red and purple are the strongest.</li> : SAFE.map((b, i) => <Key key={b.from} c={b.color}>{b.from}{SAFE[i + 1] ? ` to ${SAFE[i + 1].from}` : ' and up'} dBZ{b.word ? `: ${b.word.toLowerCase()}` : ''}</Key>)
        : s.layer === 'alerts' ? Object.values(ALERT_STYLE).map(a => <Key key={a.label} c={a.color}><strong>{a.label}.</strong> {a.means}</Key>)
        : s.layer === 'satellite' ? <><Key c="#eef2f3">High, cold cloud tops, such as storms or thin ice cloud</Key><Key c="#39474e">Clear sky or low, warm cloud</Key></>
        : risksOf(o).length ? risksOf(o).map(r => <Key key={r.LABEL} c={r.fill!}>{RISK[r.LABEL!]}{r.LABEL === 'TSTM' ? ': storms possible, severe ones not expected' : ' risk of severe storms, on a scale of 1 to 5'}</Key>) : <li>No thunderstorm areas are outlined for this day.</li>}
      {s.layer !== 'alerts' && s.outlines && <li>Red outlines are official warnings. Dashed outlines are watches.</li>}</ul></section>
    {sum && s.panel === 'help' && <section><h3>The forecast for {s.place!.name}</h3><p>{sum.head}. {sum.when} These numbers come from the official NWS forecast{s.data.alerts?.length ? `, which also has ${s.data.alerts.length} active alert${s.data.alerts.length > 1 ? 's' : ''} here` : ''}.</p></section>}
    <section><h3>What is uncertain</h3><p>{s.layer === 'radar' ? 'Radar cannot always tell rain from snow, and light snow or drizzle far from a radar site can be missed. It shows what has happened, not what comes next. Echoes under 5 dBZ are hidden in the color-blind-safe colors.' : s.layer === 'satellite' ? 'Cloud on this map does not mean rain or snow is reaching the ground. Compare it with radar.' : s.layer === 'alerts' ? 'Alerts can be issued, changed or ended at any minute. Areas are slightly simplified for the map, so near an edge, tap your place to check.' : 'An outlook gives the chance across a wide area. A higher number does not mean a storm will hit any one town, and a low number does not rule it out.'}</p></section>
    <Terms t={s.layer === 'radar' ? [['dBZ', 'The strength of the radar echo. Higher usually means heavier rain or snow, or hail.'], ...(nerd ? [['MRMS', 'NOAA system that blends many radars into one national picture.'], ['Base reflectivity', 'The echo from the lowest radar beam, closest to what reaches the ground.']] as [string, string][] : [])]
      : s.layer === 'alerts' ? [['NWS', 'National Weather Service, the official source of US weather warnings.']] : s.layer === 'satellite' ? [['Infrared', 'Heat given off by clouds and the ground.'], ['GOES', 'NOAA weather satellites that stay above the same spot on Earth.']] : [['Severe', 'A storm with a tornado, hail of 1 inch or more, or wind of 58 mph or more.'], ['SPC', 'NOAA Storm Prediction Center.']]} />
    <section><h3>Source</h3><p>{l.source}. <a href={l.link} target="_blank" rel="noopener">Compare with the official page</a></p></section><Legal />
  </>;
}

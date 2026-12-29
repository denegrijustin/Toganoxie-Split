import { LAYERS, MODELS, colorOf, DIFF_STOPS } from './layers.js';
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const safeUrl = u => /^https:\/\/([\w-]+\.)*(weather\.gov|noaa\.gov)\//.test(u ?? '') ? esc(u) : 'https://www.weather.gov/';
const spinner = t => `<p class="wait">${t}</p>`;
const sample = '<b class="tag">Saved sample</b>';
const num = (v, l) => l.kind === 'grid' && v != null ? `${+v.toFixed(l.digits)}${l.units === '°F' ? '°F' : ' ' + l.units}` : 'no data';
export { num };

export function alertsHtml(p, c) {
  if (p.alertsError) return `<div class="alert bad"><strong>Alerts could not be checked.</strong> Go to <a href="https://www.weather.gov/" target="_blank" rel="noopener">weather.gov</a> before relying on this page.</div>`;
  if (!p.alerts) return spinner('Checking official alerts');
  const rank = { Extreme: 0, Severe: 1, Moderate: 2, Minor: 3 };
  return [...p.alerts].sort((a, b) => (rank[a.severity] ?? 4) - (rank[b.severity] ?? 4)).map(a => `<details class="alert ${/Warning/.test(a.event) ? 'warn' : ''}"><summary><strong>${esc(a.event)}</strong><span>${a.ends || a.expires ? 'Until ' + c.fmt(a.ends ?? a.expires) : ''}</span></summary>
    <p>${esc(a.headline)}</p>${a.instruction ? `<p>${esc(a.instruction)}</p>` : ''}<p>Issued by ${esc(a.senderName)}. <a href="${safeUrl(a['@id'] ?? 'https://api.weather.gov/alerts/' + a.id)}" target="_blank" rel="noopener">Official alert record</a></p></details>`).join('');
}
const agree = (c) => { // compares saved model values on screen; not a forecast of our own
  const v = c.values.filter(x => x.v != null); if (v.length < 2) return null; const l = c.layerDef, a = v.map(x => x.v), lo = Math.min(...a), hi = Math.max(...a);
  const r = (hi - lo) / l.diff; return { v, lo, hi, level: r <= .35 ? 'agree closely' : r <= 1 ? 'partly agree' : 'disagree', n: r <= .35 ? 3 : r <= 1 ? 2 : 1 };
};
function sureHtml(c) {
  const g = c.confidence; if (!g) return `<section><h3>How sure is this?</h3>${spinner('Reading saved model values')}</section>`;
  const a = agree(g); if (!a) return `<section><h3>How sure is this?</h3><p>The saved model sample does not cover this place, so agreement cannot be shown.</p></section>`;
  return `<section><h3>How sure is this? ${sample}</h3><p class="sure s${a.n}"><i></i><i></i><i></i><strong>Models ${a.level}</strong></p>
    <p>For ${c.fmt(g.t)}, ${a.v.length} models put the temperature between ${num(a.lo, g.layerDef)} and ${num(a.hi, g.layerDef)}. ${a.n === 1 ? 'Check back, because the forecast may change.' : a.n === 2 ? 'The forecast may still shift a little.' : 'That is a good sign, but not a guarantee.'}</p>
    <p class="fine">The finished app will use live NBM and ensemble ranges here.</p></section>`;
}
export function easyPlace(p, c) {
  if (p.pointError === 'not-covered') return `${alertsHtml(p, c)}<p>The National Weather Service has no forecast for this spot. Pick a place in the United States.</p>`;
  if (p.pointError || p.hourlyError) return `${alertsHtml(p, c)}<div class="alert bad"><strong>The NWS forecast did not load.</strong> Nothing here is filled in from another source. <button class="link" data-act="retry">Try again</button></div>`;
  const s = p.hourly && c.summary(p); if (!s) return alertsHtml(p, c) + spinner('Getting the official forecast');
  const f = p.forecast?.periods ?? [];
  return `${alertsHtml(p, c)}
  <section class="lead"><h2>${esc(s.head)}</h2><p>${esc(s.when)}</p>
    <dl class="facts"><div><dt>Now</dt><dd>${s.now.temperature}°</dd></div><div><dt>High, 24 h</dt><dd>${s.hi}°</dd></div><div><dt>Low, 24 h</dt><dd>${s.lo}°</dd></div><div><dt>Top wind</dt><dd>${s.wind} <small>mph</small></dd></div></dl></section>
  <section><h3>What to do</h3><ul>${s.todo.map(x => `<li>${esc(x)}</li>`).join('')}</ul></section>
  ${sureHtml(c)}
  <section><h3>Official NWS forecast</h3>${f.slice(0, 6).map(x => `<details class="period"><summary><strong>${esc(x.name)}</strong><span>${esc(x.shortForecast)}</span><b>${x.temperature}°</b></summary><p>${esc(x.detailedForecast)}</p></details>`).join('') || spinner('Loading')}
  <p class="fine">National Weather Service, ${esc(p.point.gridId)} office. Updated ${c.fmt(p.hourly.updateTime)}. <a href="https://forecast.weather.gov/MapClick.php?lat=${c.place.lat.toFixed(4)}&lon=${c.place.lng.toFixed(4)}" target="_blank" rel="noopener">See it on weather.gov</a></p></section>${notice}`;
}
const notice = '<p class="fine legal">This app does not replace official NWS warnings. It is a prototype. Do not use it for safety decisions.</p>';

export function nerdPlace(p, c) {
  const l = c.layerDef, grid = l.kind === 'grid', a = grid && agree({ values: c.values, layerDef: l });
  const o = p.obs, C2F = v => v?.value == null ? '–' : Math.round(v.value * 9 / 5 + 32) + '°F', K2M = v => v?.value == null ? '–' : Math.round(v.value * .621371) + ' mph';
  return `${alertsHtml(p, c)}
  ${grid ? `<section><h3>${esc(l.nerd)} at this point ${sample}</h3><table><caption>${c.stampLong}</caption><thead><tr><th>Model</th><th>Run</th><th>Hour</th><th>Value</th></tr></thead><tbody>
    ${c.values.map(x => `<tr${x.m === c.model ? ' class="on"' : ''}><th><i class="ln ${x.m}"></i>${MODELS[x.m].name}</th><td>${x.run ?? '–'}</td><td>${x.fh ?? '–'}</td><td>${x.missing ? 'not published' : x.v === undefined ? '…' : num(x.v, l)}</td></tr>`).join('')}</tbody></table>
    ${a ? `<p>Range ${num(a.hi - a.lo, l)}. Models ${a.level}.</p>` : ''}</section>
  <section><h3>Meteogram</h3><canvas id="meteo" role="img" aria-label="Line chart of ${esc(l.nerd)} by model over the saved run"></canvas>
    <p class="keys"><span><i class="ln hrrr"></i>HRRR</span><span><i class="ln gfs"></i>GFS</span><span><i class="ln nbm"></i>NBM</span>${c.layer === 'temp' ? '<span><i class="ln nws"></i>NWS official, live</span>' : ''}</p></section>` : `<section><p>${esc(l.source)}. ${esc(l.res ?? '')} Pick a model layer to see values and a meteogram for this point.</p></section>`}
  <section><h3>Latest observation</h3>${o ? `<p>${esc(o.name)} (${esc(o.station)}), ${c.fmt(o.timestamp)}</p><dl class="facts"><div><dt>Temp</dt><dd>${C2F(o.temperature)}</dd></div><div><dt>Dew point</dt><dd>${C2F(o.dewpoint)}</dd></div><div><dt>Wind</dt><dd>${K2M(o.windSpeed)}</dd></div><div><dt>Pressure</dt><dd>${o.barometricPressure?.value ? (o.barometricPressure.value / 100).toFixed(1) : '–'} <small>hPa</small></dd></div></dl>` : p.obsError ? '<p>The nearest station did not respond.</p>' : spinner('Loading')}</section>
  <section><h3>NWS forecast grid</h3><p>${p.point ? `${esc(p.point.gridId)} ${p.point.gridX},${p.point.gridY}. Radar ${esc(p.point.radarStation)}. Zone ${esc(p.point.forecastZone?.split('/').pop())}.` : '…'} ${p.hourly ? 'Updated ' + c.fmt(p.hourly.updateTime) + '.' : ''}</p></section>
  <section><h3>Sounding</h3><p>Not in this prototype. HRRR, RAP, RRFS and GFS publish the levels needed, so it is planned for Phase 2.</p></section>${notice}`;
}
export function layersPanel(c) {
  const item = ([id, l]) => `<button class="pick" data-layer="${id}" aria-pressed="${id === c.layer}"><i style="background:${l.kind === 'grid' ? `linear-gradient(90deg,${l.stops.slice(1, -1).map(s => s[1])})` : id === 'radar' ? 'linear-gradient(90deg,#4f8fc4,#19c22c,#0c7a12,#f5d90a,#e02a12)' : id === 'spc' ? 'linear-gradient(90deg,#c1e9c1,#66a366,#ffe066,#ffa366,#e06666)' : 'linear-gradient(90deg,#39474e,#e9eef0)'}"></i><span><strong>${c.mode === 'easy' ? l.easy : l.nerd}</strong><small>${l.desc}</small></span>${l.live ? '<b class="tag live">Live</b>' : sample}</button>`;
  const list = Object.entries(LAYERS).filter(([, l]) => c.mode === 'nerd' || !l.nerdOnly);
  return `<div class="picks">${list.map(item).join('')}</div>${c.mode === 'nerd' ? `<section><h3>On top</h3><label class="sw"><input type="checkbox" data-top="alerts" ${c.alertsOn ? 'checked' : ''}>Official NWS warnings <b class="tag live">Live</b></label><label class="sw"><input type="checkbox" data-top="pressure" ${c.pressureOn ? 'checked' : ''}>Pressure lines, highs and lows ${sample}</label></section>
  <section><h3><label for="op">Layer strength</label></h3><input id="op" type="range" min="20" max="100" value="${Math.round(c.opacity * 100)}"></section>` : '<p class="fine">Official warnings are always outlined on the map.</p>'}`;
}
export function modelsPanel(c) {
  if (c.layerDef.kind !== 'grid') return `<p>${esc(c.layerDef.nerd)} is an observation or official product, so there is no model to choose. Pick a forecast layer first.</p><button class="wide" data-act="layers">Choose a layer</button>`;
  const btn = (m, sel, attr) => { const has = c.has(m); return `<button class="pick" ${attr}="${m}" aria-pressed="${m === sel}" ${has ? '' : 'disabled'}><span><strong>${MODELS[m].name}</strong><small>${MODELS[m].res}. ${MODELS[m].range}.${has ? '' : MODELS[m].sample ? ' Does not publish this variable.' : ' Planned for Phase 3.'}</small></span>${has ? sample : ''}</button>`; };
  const others = Object.keys(MODELS).filter(m => m !== c.model && c.has(m));
  return `<section><h3>Compare</h3><div class="seg" role="group" aria-label="Compare">${[['off', 'One model'], ['swipe', 'Swipe'], ['diff', 'Difference']].map(([k, n]) => `<button data-cmp="${k}" aria-pressed="${c.compare === k}">${n}</button>`).join('')}</div>
   ${c.compare !== 'off' ? `<p>${MODELS[c.model].name} ${c.compare === 'diff' ? 'minus' : 'against'}</p><div class="seg">${others.map(m => `<button data-modelb="${m}" aria-pressed="${m === c.modelB}">${MODELS[m].name}</button>`).join('')}</div>` : ''}</section>
  <section><h3>Model run</h3><p>${c.runText}. ${sample} Only this run is saved in the prototype.</p></section>
  <section><h3>Model</h3><div class="picks">${Object.keys(MODELS).map(m => btn(m, c.model, 'data-model')).join('')}</div></section>`;
}
const TERMS = {
  radar: [['dBZ', 'How strongly rain or snow bounces the radar signal back. Higher usually means heavier.']], satellite: [['Infrared', 'The satellite measures heat, not light, so it works at night. Colder cloud tops are higher.']],
  spc: [['Marginal to High', 'Five risk levels for severe storms. "General thunder" means ordinary thunderstorms are possible.']],
  precip: [['6-hour total', 'All rain and melted snow that falls in the six hours ending at the time shown.']], snow: [['Snowfall', 'New snow depth over six hours. It is harder to predict than rain because it depends on temperature.']],
  temp: [['2 m temperature', 'Air temperature about head height, not the ground.']], wind: [['10 m wind', 'Steady wind about 33 feet up. Gusts can be much stronger.']],
  cape: [['CAPE', 'Energy available to a rising bubble of air. High CAPE can feed storms, but storms still need a trigger.']],
};
export function helpPanel(c) {
  const l = c.layerDef, grid = l.kind === 'grid', a = grid && agree({ values: c.values, layerDef: l }), name = MODELS[c.model]?.name, loading = grid && c.place && c.values.some(x => x.v === undefined && !x.missing);
  const here = c.place && grid ? c.values.find(x => x.m === c.model) : null; const out = []; const sec = (h, b) => out.push(`<section><h3>${h}</h3>${b}</section>`);
  sec('What you are looking at', `<p>${grid ? `<strong>${esc(l.nerd)}</strong> from the ${name} model, for ${c.stampLong}. This is a saved model run, not current weather.` : c.layer === 'spc' ? `The Storm Prediction Center's severe storm outlook for ${c.stampLong}.` : `<strong>${esc(l.easy)}</strong> measured at ${c.stampLong}. This is an observation, not a forecast.`}</p>${grid ? `<p>${MODELS[c.model].about}</p>` : ''}${c.pressureOn ? '<p>The thin lines join places with equal air pressure. H marks high pressure, often calmer weather. L marks low pressure, often clouds and storms. Closer lines mean more wind.</p>' : ''}`);
  if (grid && c.compare === 'diff') sec('The colors', `<p>Orange means ${name} is higher than ${MODELS[c.modelB].name}. Purple means it is lower. Near-white means they almost match.</p>`);
  else if (grid) sec('The colors', `<p>${c.compare === 'swipe' ? `Left of the divider is ${name}. Right is ${MODELS[c.modelB].name}. Both use the same colors. ` : ''}Each color is a value in ${l.units}:</p><p class="chips">${l.ticks.map(t => `<span><i style="background:${colorOf(c.layer, t)}"></i>${t}</span>`).join('')}</p>`);
  else sec('The colors', `<p>${c.layer === 'radar' ? 'Blue and light green are light. Dark green and yellow are moderate. Red and purple are very heavy rain or hail. No color means nothing was detected.' : c.layer === 'satellite' ? 'Brighter areas are colder, higher cloud tops. Darker areas are low cloud or clear ground.' : 'The shading shows risk level. The colors are the ones the Storm Prediction Center publishes.'}</p>`);
  if (here && here.v != null) sec('At your place', `<p><i class="dot" style="background:${colorOf(c.layer, here.v)}"></i>${name} shows <strong>${num(here.v, l)}</strong> near ${esc(c.place.name)}.</p>`);
  else if (!c.place) sec('At your place', '<p>Tap the map to add the value where you are.</p>');
  if (loading) sec('Do the models agree?', spinner('Reading the other models'));
  else if (a) { const s = [...a.v].sort((x, y) => x.v - y.v), lo = s[0], hi = s.at(-1); sec('Do the models agree?', `<p>They <strong>${a.level}</strong> here. ${lo.v === hi.v ? `All show ${num(lo.v, l)}.` : `${MODELS[lo.m].name} is lowest at ${num(lo.v, l)}. ${MODELS[hi.m].name} is highest at ${num(hi.v, l)}.`}</p>${lo.v === hi.v ? '' : '<p>Models differ because they start from slightly different measurements and use different grid sizes. This screen cannot show which one is right.</p>'}`); }
  const miss = grid && c.values.filter(x => x.missing).map(x => MODELS[x.m].name); if (miss?.length) sec('What is missing', `<p>${miss.join(', ')} does not publish this variable, so it is left out.</p>`);
  sec('What is uncertain', `<p>${grid ? 'One model run is one possible outcome. Trust the general pattern more than exact edges or amounts, and trust it less the further ahead you look.' : c.layer === 'radar' ? 'Radar can miss low, light rain far from a station and can show echoes that never reach the ground.' : c.layer === 'satellite' ? 'Clouds on satellite do not always mean rain below.' : 'An outlook shows risk over a wide area. It does not say a storm will hit one town.'}</p>`);
  sec('Words on this screen', `<dl class="terms">${[...TERMS[c.layer], ...(grid ? [['Model run', 'The time the computer started its forecast. Newer runs use newer measurements.'], ['Valid time', 'The moment the map describes.']] : [])].map(([t, d]) => `<dt>${t}</dt><dd>${d}</dd>`).join('')}</dl>`);
  return out.join('') + notice;
}
export function legendHtml(c, spcFeatures) {
  const l = c.layerDef;
  if (l.kind === 'grid') { const diff = c.compare === 'diff', st = diff ? DIFF_STOPS.map(s => [s[0] * l.diff, s[1]]) : l.stops, tk = diff ? [-1, -.5, 0, .5, 1].map(x => x * l.diff) : l.ticks, n = tk.length;
    return { label: `${l.nerd} color scale in ${l.units}: ${tk.join(', ')}`, html: `<span class="u">${diff ? '±' : ''}${l.units}</span>${tk.map((t, i) => { const col = v => diff ? `color-mix(in srgb, ${st.findLast(s => s[0] <= v + 1e-9)[1]}, ${(st.find(s => s[0] >= v - 1e-9) ?? st.at(-1))[1]})` : colorOf(c.layer, v); return `<span class="b" style="background:linear-gradient(90deg,${col(t)},${col(tk[i + 1] ?? t)})"><em>${t > 0 && diff ? '+' : ''}${t}</em></span>`; }).join('')}` }; }
  if (c.layer === 'radar') return { label: 'Radar reflectivity scale from light to extreme', html: `<span class="u">dBZ</span><span class="b radar" style="background-image:url('${l.wms}?service=WMS&version=1.1.1&request=GetLegendGraphic&layer=${l.wmsLayer}&format=image/png')">${[0, 10, 20, 30, 40, 50, 60].map(v => `<em style="left:${(137 + v * 5) / 5}%">${v}</em>`).join('')}</span>` };
  if (c.layer === 'satellite') return { label: 'Darker is warmer and lower, brighter is colder and higher', html: `<span class="b" style="background:linear-gradient(90deg,#39474e,#e9eef0)"><em style="color:#fff">Low or clear</em></span><span class="b" style="background:#e9eef0"><em>High cloud</em></span>` };
  const f = (spcFeatures ?? []).filter(x => x.properties.LABEL2); return { label: 'SPC risk levels: ' + (f.map(x => x.properties.LABEL2).join(', ') || 'none'), html: f.length ? f.map(x => `<span class="b" style="background:${/^#[0-9a-f]{6}$/i.test(x.properties.fill) ? x.properties.fill : '#ccc'}"><em>${esc(x.properties.LABEL2.replace(/ Risks?$/, ''))}</em></span>`).join('') : '<span class="u">No risk areas in this outlook</span>' };
}

// Live National Weather Service data for one point. Every part can fail on its own.
const API = 'https://api.weather.gov';
export async function getJson(url, signal, tries = 2) {
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(url, { signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(15000)]) : AbortSignal.timeout(15000), headers: { accept: 'application/geo+json' } });
      if (!r.ok) throw Object.assign(new Error(`HTTP ${r.status}`), { status: r.status });
      return await r.json();
    } catch (e) { if (signal?.aborted || e.status === 404 || i >= tries) throw e; await new Promise(r => setTimeout(r, 600 * i)); }
  }
}
export async function loadPlace(lng, lat, signal, update) {
  const p = { }; const la = lat.toFixed(4), lo = lng.toFixed(4);
  const part = async (name, fn) => { try { p[name] = await fn(); } catch (e) { if (signal.aborted) return; p[name + 'Error'] = e.status === 404 ? 'not-covered' : 'failed'; } if (!signal.aborted) update(p); };
  const alerts = part('alerts', async () => (await getJson(`${API}/alerts/active?point=${la},${lo}`, signal)).features.map(f => f.properties));
  await part('point', async () => (await getJson(`${API}/points/${la},${lo}`, signal)).properties);
  if (p.point) await Promise.all([
    part('forecast', async () => (await getJson(p.point.forecast, signal)).properties),
    part('hourly', async () => (await getJson(p.point.forecastHourly, signal)).properties),
    part('obs', async () => { const s = await getJson(p.point.observationStations + '?limit=1', signal); const f = s.features[0]; const o = (await getJson(`${API}/stations/${f.properties.stationIdentifier}/observations/latest`, signal)).properties; return { ...o, station: f.properties.stationIdentifier, name: f.properties.name }; }),
  ]);
  await alerts; return p;
}

const kinds = [[/thunder/i, 'thunderstorms'], [/freezing|ice|sleet/i, 'ice or sleet'], [/snow|flurr|blizzard/i, 'snow'], [/rain|shower|drizzle/i, 'rain']];
export const kindOf = s => kinds.find(([r]) => r.test(s))?.[1] ?? null;
const mph = s => Math.max(...(String(s).match(/\d+/g) ?? [0]).map(Number));

// Plain-language summary built only from official NWS hourly values. No forecast of our own.
export function summarize(p, fmtHour) {
  const now = Date.now(), h = (p.hourly?.periods ?? []).filter(x => Date.parse(x.endTime) > now).slice(0, 36); if (!h.length) return null;
  const pop = x => x.probabilityOfPrecipitation?.value ?? 0, wet = h.map((x, i) => ({ i, x, pop: pop(x), kind: kindOf(x.shortForecast) }));
  const top = wet.reduce((a, b) => b.pop > a.pop ? b : a), start = wet.find(w => w.pop >= Math.max(30, Math.min(50, top.pop)) && w.kind);
  const day = h.slice(0, 24), t = day.map(x => x.temperature), hi = Math.max(...t), lo = Math.min(...t), wind = Math.max(...day.map(x => mph(x.windSpeed)));
  const kind = start?.kind ?? top.kind ?? 'rain or snow'; let head, when;
  if (!start) { // NWS wording: under 15% is unmentioned, about 20% is a slight chance. Never say "none".
    head = top.pop >= 15 ? `Slight chance of ${kind}` : 'Rain and snow are unlikely'; when = `The highest chance in any of the next ${h.length} hours is ${top.pop}%${top.pop >= 15 ? `, around ${fmtHour(top.x.startTime)}` : ''}.`; }
  else { const word = top.pop >= 70 ? 'likely' : top.pop >= 50 ? 'probably' : 'possible'; const K = kind[0].toUpperCase() + kind.slice(1);
    head = word === 'probably' ? `${K} more likely than not` : `${K} ${word}`;
    when = `${start.i === 0 ? 'Starting now' : 'Starting around ' + fmtHour(start.x.startTime)}. The chance peaks at ${top.pop}% around ${fmtHour(top.x.startTime)}.`; }
  const todo = []; const add = s => todo.length < 3 && todo.push(s);
  if (p.alerts?.length) add('Read the official alert above and follow its instructions.');
  if (start && kind === 'thunderstorms') add('Plan to be indoors when storms arrive. If you hear thunder, go inside.');
  if (start && (kind === 'snow' || kind === 'ice or sleet')) add('Allow extra travel time and check roads before you leave.');
  if (start && kind === 'rain') add('Take a rain jacket or umbrella.');
  if (wind >= 25) add(`Secure loose items outside. Winds may reach ${wind} mph.`);
  if (lo <= 20) add(`Dress in warm layers. It drops to ${lo}°F.`); else if (lo <= 32) add(`Protect plants and watch for icy spots. It drops to ${lo}°F.`);
  if (hi >= 95) add(`Drink water and take breaks in the shade. It reaches ${hi}°F.`);
  if (!todo.length) add('No special preparation needed for the next day.');
  return { head, when, hi, lo, wind, todo, now: h[0], hours: h };
}

import { merge } from 'topojson-client';
import type { Topology, GeometryCollection, Polygon as TP, MultiPolygon as TM } from 'topojson-specification';
import type { Feature, MultiPolygon, Polygon } from 'geojson';
// Joins every active NWS alert to its official zone shapes. The national list is about 4 MB, so it stays off the main thread.
type Zone = TP | TM; type Kind = 'forecast' | 'county' | 'fire';
const packs = new Map<Kind, Promise<{ t: Topology; by: Map<string, Zone> }>>();
const pack = (k: Kind) => { let p = packs.get(k); if (!p) { p = fetch(`/data/zones-${k}.json`).then(r => { if (!r.ok) throw new Error('zones'); return r.json(); }).then((t: Topology) => ({ t, by: new Map((Object.values(t.objects)[0] as GeometryCollection).geometries.map(g => [String(g.id), g as Zone])) })); packs.set(k, p); p.catch(() => packs.delete(k)); } return p; };
const cls = (e: string) => (/warning|emergency/i.test(e) ? 'warning' : /watch/i.test(e) ? 'watch' : 'advisory');
onmessage = async () => {
  try {
    const r = await fetch('https://api.weather.gov/alerts/active', { cache: 'no-cache', signal: AbortSignal.timeout(25000) }); if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const g = await r.json() as { updated?: string; features: { geometry: Polygon | MultiPolygon | null; properties: { id: string; event: string; status: string; affectedZones: string[] } }[] };
    const out: Feature[] = [], ids: string[] = []; let missing = 0;
    for (const f of g.features) {
      const p = f.properties; if (p.status !== 'Actual') continue; ids.push(p.id); let geometry: Polygon | MultiPolygon | null = f.geometry;
      if (!geometry) {
        const byKind = new Map<Kind, string[]>(); for (const u of p.affectedZones) { const [k, id] = u.split('/').slice(-2) as [Kind, string]; byKind.set(k, [...(byKind.get(k) ?? []), id]); }
        const coordinates: MultiPolygon['coordinates'] = [];
        for (const [k, list] of byKind) { if (!['forecast', 'county', 'fire'].includes(k)) { missing += list.length; continue; } const { t, by } = await pack(k), z = list.map(i => by.get(i)).filter(x => !!x); missing += list.length - z.length; if (z.length) coordinates.push(...merge(t, z as TP[]).coordinates); }
        if (!coordinates.length) continue; geometry = { type: 'MultiPolygon', coordinates };
      }
      out.push({ type: 'Feature', geometry, properties: { id: p.id, event: p.event, cls: cls(p.event) } });
    }
    postMessage({ data: { type: 'FeatureCollection', features: out }, ids, missing, at: Date.now() });
  } catch (e) { postMessage({ error: String(e) }); }
};

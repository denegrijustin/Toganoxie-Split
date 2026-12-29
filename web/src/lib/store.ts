import { useSyncExternalStore } from 'react';
import type { LayerId } from './layers';
import type { PlaceData } from './nws';
import type { FeatureCollection } from 'geojson';
export type Mode = 'easy' | 'nerd'; export type SheetPos = 'hidden' | 'peek' | 'half' | 'full'; export type Panel = 'place' | 'layers' | 'models' | 'help' | 'search' | 'refresh';
export interface Place { lat: number; lng: number; name: string; tz?: string }
export interface Outlook { day: number; data: FeatureCollection; valid: number; expires: number; issued: number }
export interface MapAlerts { data: FeatureCollection; ids: string[]; at: number; missing: number }
export interface CheckRow { name: string; state: 'checking' | 'new' | 'same' | 'failed' | 'none'; newest?: number; note?: string }
export interface Undo { layer: LayerId; t: number | null; place: Place | null; center: [number, number]; zoom: number }
export interface State {
  mode: Mode; layer: LayerId; t: number | null; place: Place | null; data: PlaceData; panel: Panel | null; sheet: SheetPos;
  frames: Partial<Record<LayerId, number[]>>; outlooks: Outlook[]; mapAlerts: MapAlerts | null; alertsFailed: boolean;
  outlines: boolean; opacity: number; noaaColors: boolean; playing: boolean; notice: string; lost: LayerId[]; checks: CheckRow[]; checking: boolean; undo: Undo[];
}
const KEY = 'noaa-map-1';
interface Saved { mode?: Mode; layer?: LayerId; place?: Place; opacity?: number; noaaColors?: boolean }
const saved: Saved = (() => { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}'); } catch { return {}; } })();
let s: State = {
  mode: saved.mode === 'nerd' ? 'nerd' : 'easy', layer: ['radar', 'alerts', 'satellite', 'outlook'].includes(saved.layer ?? '') ? saved.layer! : 'radar', t: null, place: saved.place ?? null, data: { errors: {} }, panel: null, sheet: 'hidden',
  frames: {}, outlooks: [], mapAlerts: null, alertsFailed: false, outlines: true, opacity: saved.opacity ?? .8, noaaColors: !!saved.noaaColors, playing: false, notice: '', lost: [], checks: [], checking: false, undo: [],
};
type Listener = (now: State, before: State) => void;
const subs = new Set<Listener>();
export const get = () => s;
export function set(p: Partial<State>) {
  const before = s; s = { ...s, ...p };
  if (s.mode !== before.mode || s.layer !== before.layer || s.place !== before.place || s.opacity !== before.opacity || s.noaaColors !== before.noaaColors)
    try { localStorage.setItem(KEY, JSON.stringify({ mode: s.mode, layer: s.layer, place: s.place ?? undefined, opacity: s.opacity, noaaColors: s.noaaColors } satisfies Saved)); } catch { /* private mode */ }
  subs.forEach(f => f(s, before));
}
export const subscribe = (f: Listener) => { subs.add(f); return () => { subs.delete(f); }; };
export function useStore<T>(pick: (s: State) => T): T { return useSyncExternalStore(subscribe as (f: () => void) => () => void, () => pick(s)); }

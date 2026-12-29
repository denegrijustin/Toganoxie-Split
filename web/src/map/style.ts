import type { ExpressionSpecification, FilterSpecification, LayerSpecification, StyleSpecification } from 'maplibre-gl';
// Quiet basemap. National and regional views use small files shipped with the app, so they never wait on another service.
// Closer views add OpenStreetMap detail from OpenFreeMap. Weather is drawn above land and below borders, roads and names.
const LAND = '#eceee8', WATER = '#c8d5da', INK = '#22323a', HALO = 'rgba(255,255,255,.92)', DETAIL = 7;
const z = (...s: number[]): ExpressionSpecification => ['interpolate', ['linear'], ['zoom'], ...s] as unknown as ExpressionSpecification;
const omt = (id: string, src: string, filter: FilterSpecification, color: string, width: ExpressionSpecification, minzoom = DETAIL): LayerSpecification => ({ id, type: 'line', source: 'omt', 'source-layer': src, minzoom, filter, paint: { 'line-color': color, 'line-width': width } });
const town = (id: string, cls: string, size: ExpressionSpecification | number, minzoom: number, font = 'Noto Sans Regular'): LayerSpecification => ({ id, type: 'symbol', source: 'omt', 'source-layer': 'place', minzoom, filter: ['==', ['get', 'class'], cls], layout: { 'text-field': ['coalesce', ['get', 'name_en'], ['get', 'name']], 'text-font': [font], 'text-size': size, 'text-max-width': 8, 'symbol-sort-key': ['get', 'rank'], 'text-padding': 6 }, paint: { 'text-color': INK, 'text-halo-color': HALO, 'text-halo-width': 1.6 } });
export const WEATHER_BELOW = 'base-state', OUTLINES_BELOW = 'p-village';
export const style = (origin: string): StyleSpecification => ({
  version: 8, glyphs: `${origin}/fonts/{fontstack}/{range}.pbf`,
  sources: { base: { type: 'geojson', data: { type: 'FeatureCollection', features: [] } }, cities: { type: 'geojson', data: `${origin}/data/cities.json` }, states: { type: 'geojson', data: `${origin}/data/states.json` }, omt: { type: 'vector', url: 'https://tiles.openfreemap.org/planet' } },
  layers: [
    { id: 'sea', type: 'background', paint: { 'background-color': WATER } },
    { id: 'base-land', type: 'fill', source: 'base', filter: ['==', ['get', 'k'], 'land'], paint: { 'fill-color': LAND, 'fill-antialias': false } },
    { id: 'base-lake', type: 'fill', source: 'base', maxzoom: DETAIL + 1, filter: ['==', ['get', 'k'], 'lake'], paint: { 'fill-color': WATER } },
    { id: 'land-close', type: 'background', minzoom: 8.6, paint: { 'background-color': LAND } },
    { id: 'water', type: 'fill', source: 'omt', 'source-layer': 'water', minzoom: DETAIL, paint: { 'fill-color': WATER } },
    { id: 'base-coast', type: 'line', source: 'base', maxzoom: 8.6, filter: ['==', ['get', 'k'], 'land'], paint: { 'line-color': 'rgba(34,50,58,.4)', 'line-width': .7 } },
    { id: 'base-state', type: 'line', source: 'base', maxzoom: 8.6, filter: ['==', ['get', 'k'], 'state'], paint: { 'line-color': 'rgba(34,50,58,.5)', 'line-width': z(3, .6, 8, 1.4) } },
    { id: 'base-border', type: 'line', source: 'base', filter: ['==', ['get', 'k'], 'border'], paint: { 'line-color': 'rgba(34,50,58,.7)', 'line-width': z(3, 1.1, 8, 2) } },
    { id: 'base-road', type: 'line', source: 'base', minzoom: 4.8, maxzoom: DETAIL, filter: ['==', ['get', 'k'], 'road'], paint: { 'line-color': 'rgba(34,50,58,.38)', 'line-width': z(5, .5, 7, 1.1) } },
    omt('state', 'boundary', ['all', ['==', ['get', 'admin_level'], 4], ['!=', ['get', 'maritime'], 1]], 'rgba(34,50,58,.5)', z(8, 1.4, 12, 2), 8.6),
    omt('coast', 'water', ['==', ['geometry-type'], 'Polygon'], 'rgba(34,50,58,.28)', z(7, .3, 9, .9)),
    omt('road-major', 'transportation', ['match', ['get', 'class'], ['trunk', 'primary'], true, false], 'rgba(34,50,58,.32)', z(7, .4, 12, 2)),
    omt('road-minor', 'transportation', ['match', ['get', 'class'], ['secondary', 'tertiary', 'minor'], true, false], 'rgba(34,50,58,.22)', z(10, .3, 14, 1.6), 10),
    omt('road-freeway', 'transportation', ['==', ['get', 'class'], 'motorway'], 'rgba(34,50,58,.5)', z(7, 1.1, 12, 3)),
    { id: 'shield', type: 'symbol', source: 'omt', 'source-layer': 'transportation_name', minzoom: 7.5, filter: ['==', ['get', 'class'], 'motorway'], layout: { 'symbol-placement': 'line', 'text-field': ['get', 'ref'], 'text-font': ['Noto Sans Bold'], 'text-size': 10, 'symbol-spacing': 320, 'text-rotation-alignment': 'viewport' }, paint: { 'text-color': '#3d525c', 'text-halo-color': HALO, 'text-halo-width': 1.6 } },
    town('p-village', 'village', 11.5, 10), town('p-town', 'town', z(8, 11, 12, 15), 8), town('p-city', 'city', z(8, 14, 10, 17), 8, 'Noto Sans Bold'),
    { id: 'p-us', type: 'symbol', source: 'cities', minzoom: 3, maxzoom: 8, filter: ['>=', ['get', 'p'], ['step', ['zoom'], 900000, 3.8, 380000, 4.5, 250000, 5.5, 120000, 6.5, 60000, 7.3, 20000]] as unknown as FilterSpecification, layout: { 'text-field': ['get', 'n'], 'text-font': ['Noto Sans Bold'], 'text-size': ['interpolate', ['linear'], ['get', 'p'], 20000, 11, 150000, 12.5, 1000000, 15], 'symbol-sort-key': ['-', 0, ['get', 'p']], 'text-padding': 5, 'text-max-width': 8 }, paint: { 'text-color': INK, 'text-halo-color': HALO, 'text-halo-width': 1.6 } },
    { id: 'p-state', type: 'symbol', source: 'states', minzoom: 3.2, maxzoom: 5.6, layout: { 'text-field': ['get', 'n'], 'text-font': ['Noto Sans Regular'], 'text-size': 10.5, 'text-transform': 'uppercase', 'text-letter-spacing': .1, 'text-max-width': 7 }, paint: { 'text-color': INK, 'text-halo-color': HALO, 'text-halo-width': 1.4 } },
  ],
});

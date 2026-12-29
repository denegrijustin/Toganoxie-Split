// Quiet basemap: weather goes above land and water, below borders, roads and names.
const land = '#eceee8', water = '#c8d5da', ink = '#22323a', halo = 'rgba(255,255,255,.92)';
const name = ['coalesce', ['get', 'name_en'], ['get', 'name']];
const line = (id, src, filter, color, width, extra = {}) => ({ id, type: 'line', source: 'omt', 'source-layer': src, filter, paint: { 'line-color': color, 'line-width': width }, ...extra });
const place = (id, cls, size, min, max, font = 'Noto Sans Regular', extra = {}) => ({
  id, type: 'symbol', source: 'omt', 'source-layer': 'place', minzoom: min, maxzoom: max, filter: ['==', ['get', 'class'], cls],
  layout: { 'text-field': name, 'text-font': [font], 'text-size': size, 'text-max-width': 8, 'symbol-sort-key': ['get', 'rank'], 'text-padding': 6, ...extra },
  paint: { 'text-color': ink, 'text-halo-color': halo, 'text-halo-width': 1.6 } });
const z = (...s) => ['interpolate', ['linear'], ['zoom'], ...s];

export const WEATHER_BELOW = 'state-line'; // weather layers are inserted before this layer
export const style = {
  version: 8,
  glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
  sources: { cities: { type: 'geojson', data: '/cities.json' }, omt: { type: 'vector', url: 'https://tiles.openfreemap.org/planet' } },
  layers: [
    { id: 'land', type: 'background', paint: { 'background-color': land } },
    { id: 'water', type: 'fill', source: 'omt', 'source-layer': 'water', paint: { 'fill-color': water } },
    line('state-line', 'boundary', ['all', ['==', ['get', 'admin_level'], 4], ['!=', ['get', 'maritime'], 1]], 'rgba(34,50,58,.45)', z(3, .6, 8, 1.4)),
    line('country-line', 'boundary', ['all', ['==', ['get', 'admin_level'], 2], ['!=', ['get', 'maritime'], 1]], 'rgba(34,50,58,.7)', z(3, 1, 8, 2)),
    line('coast', 'water', ['==', ['geometry-type'], 'Polygon'], 'rgba(34,50,58,.28)', z(4, .5, 6, .3, 9, .9)),
    line('road-major', 'transportation', ['match', ['get', 'class'], ['trunk', 'primary'], true, false], 'rgba(34,50,58,.32)', z(7, .4, 12, 2), { minzoom: 7 }),
    line('road-minor', 'transportation', ['match', ['get', 'class'], ['secondary', 'tertiary', 'minor'], true, false], 'rgba(34,50,58,.22)', z(10, .3, 14, 1.6), { minzoom: 10 }),
    line('road-freeway', 'transportation', ['==', ['get', 'class'], 'motorway'], 'rgba(34,50,58,.5)', z(5, .5, 12, 3), { minzoom: 5 }),
    { id: 'shield', type: 'symbol', source: 'omt', 'source-layer': 'transportation_name', minzoom: 7, filter: ['==', ['get', 'class'], 'motorway'],
      layout: { 'symbol-placement': 'line', 'text-field': ['get', 'ref'], 'text-font': ['Noto Sans Bold'], 'text-size': 10, 'symbol-spacing': 320, 'text-rotation-alignment': 'viewport' },
      paint: { 'text-color': '#3d525c', 'text-halo-color': halo, 'text-halo-width': 1.6 } },
    place('p-village', 'village', 11.5, 10, 24),
    place('p-town', 'town', z(7, 11, 12, 15), 7.5, 24),
    place('p-city', 'city', z(4, 11.5, 10, 17), 8, 24, 'Noto Sans Bold'),
    // Regional zooms use US Census cities: the basemap tiles drop large cities such as Kansas City there.
    { id: 'p-us', type: 'symbol', source: 'cities', minzoom: 3.6, maxzoom: 8, filter: ['>=', ['get', 'p'], ['step', ['zoom'], 380000, 4.5, 250000, 5.5, 120000, 6.5, 60000, 7.3, 20000]],
      layout: { 'text-field': ['get', 'n'], 'text-font': ['Noto Sans Bold'], 'text-size': ['interpolate', ['linear'], ['get', 'p'], 20000, 11, 150000, 12.5, 1000000, 15], 'symbol-sort-key': ['-', 0, ['get', 'p']], 'text-padding': 5, 'text-max-width': 8 },
      paint: { 'text-color': ink, 'text-halo-color': halo, 'text-halo-width': 1.6 } },
    place('p-state', 'state', 10.5, 3.4, 5.2, 'Noto Sans Regular', { 'text-transform': 'uppercase', 'text-letter-spacing': .1 }),
  ],
};

export type LayerId = 'radar' | 'alerts' | 'satellite' | 'outlook';
export interface LayerDef { easy: string; nerd: string; desc: string; source: string; swatch: string; wms?: { url: string; layer: string; step: number }; link: string }
export const LAYERS: Record<LayerId, LayerDef> = {
  radar: { easy: 'Radar', nerd: 'Radar', desc: 'Rain and snow falling now and over the last 2 hours', source: 'NOAA MRMS base reflectivity', swatch: 'linear-gradient(90deg,#c3dcf0,#4a8bc9,#1f5a9e 45%,#ffe04a 50%,#fba318,#d8480e,#4a0a2e)', link: 'https://radar.weather.gov/', wms: { url: 'https://opengeo.ncep.noaa.gov/geoserver/conus/conus_bref_qcd/ows', layer: 'conus_bref_qcd', step: 10 } },
  alerts: { easy: 'Alerts', nerd: 'NWS alerts', desc: 'Every official warning, watch and advisory', source: 'National Weather Service', swatch: 'linear-gradient(90deg,#a3231b 33%,#e39a12 33% 66%,#4a7fb5 66%)', link: 'https://www.weather.gov/' },
  satellite: { easy: 'Clouds', nerd: 'Satellite IR', desc: 'Clouds seen from space, day and night', source: 'NOAA GOES longwave infrared, via nowCOAST', swatch: 'linear-gradient(90deg,#39474e,#e9eef0)', link: 'https://www.star.nesdis.noaa.gov/goes/', wms: { url: 'https://nowcoast.noaa.gov/geoserver/observations/satellite/ows', layer: 'goes_longwave_imagery', step: 10 } },
  outlook: { easy: 'Storm risk', nerd: 'Outlook', desc: 'Severe thunderstorm risk for the next 3 days', source: 'NOAA Storm Prediction Center', swatch: 'linear-gradient(90deg,#c1e9c1,#66a366,#ffe066,#ffa366,#e06666)', link: 'https://www.spc.noaa.gov/products/outlook/' },
};
export const ALERT_STYLE = { warning: { color: '#a3231b', label: 'Warning', means: 'Dangerous weather is happening or about to. Act now.' }, watch: { color: '#e39a12', label: 'Watch', means: 'Dangerous weather is possible. Be ready.' }, advisory: { color: '#4a7fb5', label: 'Advisory', means: 'Weather may cause trouble. Be careful.' } } as const;
// Not connected in this version. Listed so nobody wonders whether a model was left out. Figures: docs/source-audit.md
export const MODELS: [string, string][] = [
  ['HRRR', '3 km, every hour, out to 18 or 48 h'], ['RAP', '13.5 km, every hour, out to 21 or 51 h'], ['RRFS', '3 km, every hour, out to 18 or 84 h'], ['REFS', '3 km ensemble, out to 60 h'], ['GFS', '0.25°, every 6 h, out to 16 days'],
  ['GEFS', '0.25° to 0.5° ensemble, 31 members, out to 16 days'], ['NBM', '2.5 km blend, every hour, out to 11 days'], ['AIGFS', '0.25° AI model, out to 16 days'], ['AIGEFS', '0.25° AI ensemble, 31 members, out to 16 days'], ['HGEFS', '0.25° combined ensemble, out to 10 days'],
];

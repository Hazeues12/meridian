// Optional rebuild: node tools/bake-places.mjs path/to/ne_10m_populated_places_simple.geojson
import { readFileSync, writeFileSync } from 'node:fs';
const input = process.argv[2];
if (!input) throw new Error('Specify a Natural Earth populated places GeoJSON file.');
const { features } = JSON.parse(readFileSync(input, 'utf8'));
const rows = [];
for (const { geometry, properties: p } of features) {
  if (geometry?.type !== 'Point' || !p.name) continue;
  const [lon, lat] = geometry.coordinates;
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) continue;
  const row = [p.name, p.adm1name || '', p.adm0name || p.sov0name || '', +lat.toFixed(5), +lon.toFixed(5), Math.max(0, p.pop_max || 0)];
  const aliases = [p.namealt, p.nameascii, p.namepar].filter(n => n && n !== p.name);
  if (aliases.length) row.push([...new Set(aliases)].join(' | '));
  rows.push(row);
}
if (rows.length < 7000) throw new Error('Unexpectedly incomplete source.');
writeFileSync(new URL('../src/data/world-places.json', import.meta.url), JSON.stringify(rows) + '\n');

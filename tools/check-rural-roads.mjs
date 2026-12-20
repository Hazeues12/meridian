import { readFileSync } from 'node:fs';
import corridors from '../src/data/rural-corridors.json' with { type: 'json' };
import { auditCorridor } from './road-corridor.mjs';

export function readCorridor(c) {
  const tiles = c.tiles.map(key => {
    const [x, y] = key.split('/').map(Number);
    return { bytes: readFileSync(new URL('../data/starter-map/vector/14/' + key + '.pbf', import.meta.url)), x, y };
  });
  return auditCorridor(tiles, { origin: { lat: c.town[0], lon: c.town[1] }, highway: c.highway, town: c.town, snap: 220 });
}
if (process.argv[1] && import.meta.url === new URL('file://' + process.argv[1]).href) {
  for (const c of corridors) {
    const result = readCorridor(c);
    console.log(JSON.stringify({ name: c.name, ...result }));
    if (result.status !== 'connected' || result.tileCount < 2) process.exitCode = 1;
  }
}

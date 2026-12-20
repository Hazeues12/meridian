import { PNG } from 'pngjs';
import { ElevationStream, decodeTerrarium } from '../src/world/elevation.js';
import { readFileSync } from 'node:fs';
import corridors from '../src/data/rural-corridors.json' with { type: 'json' };
import { auditCorridor } from './road-corridor.mjs';

export function readCorridor(c) {
  const tiles = c.tiles.map(key => {
    const [x, y] = key.split('/').map(Number);
    return { bytes: readFileSync(new URL('../data/starter-map/vector/14/' + key + '.pbf', import.meta.url)), x, y };
  });
  const elevation = new ElevationStream();
  for (const key of new Set(tiles.flatMap(({x,y})=>[12,9].map(z=>[z,x>>(14-z),y>>(14-z)].join('/'))))) {
    const png = PNG.sync.read(readFileSync(new URL('../data/starter-map/terrain/' + key + '.png', import.meta.url)));
    if (png.width !== 256 || png.height !== 256) throw new Error('Invalid terrain tile ' + key);
    elevation.tiles.set(key, {data:decodeTerrarium(png.data)});
  }
  const sampleGround=(lat,lon)=> {
    const height=elevation.sample(lat,lon);
    if (!Number.isFinite(height)) throw new Error('Missing bundled terrain at '+lat+','+lon);
    return height;
  };
  return auditCorridor(tiles, { sampleGround, origin: { lat: c.town[0], lon: c.town[1] }, highway: c.highway, town: c.town, snap: 220 });
}
if (process.argv[1] && import.meta.url === new URL('file://' + process.argv[1]).href) {
  for (const c of corridors) {
    const result = readCorridor(c);
    console.log(JSON.stringify({ name: c.name, ...result }));
    if (result.status !== 'connected' || result.tileCount < 2) process.exitCode = 1;
  }
}

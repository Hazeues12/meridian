// Downloads real map data into cache/ using curl (works through the agent proxy). Idempotent.
import { execFile, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { NYC, tileRange } from './region.mjs';

fs.mkdirSync('cache/v', { recursive: true });
fs.mkdirSync('cache/t13', { recursive: true });
fs.mkdirSync('cache/t4', { recursive: true });

function curl(url, out) {
  return new Promise((resolve) => {
    if (fs.existsSync(out)) return resolve(true);
    let tries = 0;
    const go = () => {
      tries++;
      execFile('curl', ['-s', '-f', '--compressed', '-m', '90', '-o', out + '.part', url], (err) => {
        if (!err) { fs.renameSync(out + '.part', out); return resolve(true); }
        if (fs.existsSync(out + '.part')) fs.rmSync(out + '.part');
        if (err.code === 22) { fs.writeFileSync(out, ''); return resolve(false); } // 404: empty tile
        if (tries < 4) return setTimeout(go, 800 * tries);
        console.error('FAILED', url, err.code); resolve(false);
      });
    };
    go();
  });
}

async function pool(jobs, n) {
  let i = 0, done = 0;
  const worker = async () => {
    while (i < jobs.length) {
      const j = jobs[i++]; await j();
      if (++done % 25 === 0) console.log(`  ${done}/${jobs.length}`);
    }
  };
  await Promise.all(Array.from({ length: n }, worker));
}

const tj = JSON.parse(execFileSync('curl', ['-s', '-m', '30', 'https://tiles.openfreemap.org/planet']).toString());
const vTemplate = tj.tiles[0];
console.log('vector template', vTemplate);

const jobs = [];
const r14 = tileRange(NYC.bbox, 14);
for (let x = r14.x0; x <= r14.x1; x++) for (let y = r14.y0; y <= r14.y1; y++) {
  jobs.push(() => curl(vTemplate.replace('{z}', 14).replace('{x}', x).replace('{y}', y), `cache/v/14_${x}_${y}.pbf`));
}
const r13 = tileRange(NYC.bbox, 13, 0.02);
for (let x = r13.x0; x <= r13.x1; x++) for (let y = r13.y0; y <= r13.y1; y++) {
  jobs.push(() => curl(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/13/${x}/${y}.png`, `cache/t13/13_${x}_${y}.png`));
}
for (let x = 0; x < 16; x++) for (let y = 0; y < 16; y++) {
  jobs.push(() => curl(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/4/${x}/${y}.png`, `cache/t4/4_${x}_${y}.png`));
}
jobs.push(() => curl('https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_populated_places_simple.geojson', 'cache/places50.geojson'));

console.log(`total ${jobs.length} downloads (z14 tiles ${(r14.x1 - r14.x0 + 1) * (r14.y1 - r14.y0 + 1)})`);
await pool(jobs, 8);
console.log('fetch complete');

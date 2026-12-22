// Where each species in src/data/ocean-species.js has really been recorded: OBIS occurrence counts on ~11° x 5.6° squares -> one bit per square.
import fs from 'node:fs'; import { SPECIES } from '../src/data/ocean-species.js';
const out = {}; let total = 0;
for (const [sci] of SPECIES) {
  let f = null; for (let t = 0; t < 4 && !f; t++) { try { const r = await fetch('https://api.obis.org/v3/occurrence/grid/2?scientificname=' + encodeURIComponent(sci)); if (!r.ok) throw Error(r.status); f = (await r.json()).features; } catch { await new Promise((q) => setTimeout(q, 1500)); } }
  if (!f) { console.log('FAILED', sci); continue; } const bits = new Uint8Array(128), all = f.reduce((a, c) => a + c.properties.n, 0); let n = 0, rec = 0;
  for (const c of f) { const [lon, lat] = c.geometry.coordinates[0][0]; if (c.properties.n < Math.max(5, all * 2e-5)) continue; const i = Math.round((lon + 180) / 11.25), j = Math.round((lat + 90) / 5.625), k = j * 32 + i; bits[k >> 3] |= 1 << (k & 7); n++; rec += c.properties.n; }
  out[sci] = Buffer.from(bits).toString('base64'); total += rec; console.log(sci, n, 'squares', rec, 'records');
}
fs.writeFileSync('src/data/local/ocean-ranges.json', JSON.stringify({ source: 'OBIS (2026) Ocean Biodiversity Information System. IOC-UNESCO. www.obis.org', records: total, ranges: out })); console.log(Object.keys(out).length, 'species', total, 'records');

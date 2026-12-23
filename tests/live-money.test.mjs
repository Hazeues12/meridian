import test from 'node:test';
import assert from 'node:assert/strict';
import { applyRates, currencyOf, money, loadRates, fx } from '../src/data/currency.js';
import { parseEonet, WAVE_OF } from '../src/data/liveearth.js';
test('real rates replace the typical ones, wild ones are refused', () => {
  const n = applyRates({ base_code: 'USD', rates: { JPY: 161.76, EUR: 0.9365, GBP: 50, KRW: 'x' }, time_last_update_utc: 'Wed, 23 Dec 2026 00:02:31 +0000' });
  assert.equal(n, 2); assert.equal(currencyOf(392).rate, 161.76); assert.equal(currencyOf(276).rate, 0.9365); assert.equal(currencyOf(826).rate, 0.77); assert.equal(fx.date, '23 Dec 2026'); assert.match(money(10, 392), /^¥1,6/);
  assert.equal(applyRates(null), 0); assert.equal(applyRates({ base_code: 'EUR', rates: { JPY: 170 } }), 0);
});
test('a day of rates is fetched once', async () => {
  const m = new Map(), store = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; let calls = 0; const get = async () => { calls++; return { ok: true, json: async () => ({ base_code: 'USD', rates: { JPY: 150 } }) }; };
  assert.ok(await loadRates(get, store, 1e12)); assert.ok(await loadRates(get, store, 1e12 + 3600e3)); assert.equal(calls, 1); await loadRates(get, store, 1e12 + 9e7); assert.equal(calls, 2);
  assert.equal(await loadRates(async () => { throw 1; }, null, 0), false);
});
test('NASA events: last position, no planned burns', () => {
  const now = Date.parse('2026-12-23T12:00:00Z'), ev = (id, cat, title, geometry) => ({ id, title, categories: [{ id: cat }], geometry });
  const P = (lon, lat, date = '2026-12-23T06:00:00Z') => ({ type: 'Point', coordinates: [lon, lat], date });
  const r = parseEonet({ events: [ev('1', 'severeStorms', 'Tropical Cyclone 08P', [P(1, 1), P(-148.6, -12.5)]), ev('2', 'wildfires', 'Prescribed Fire Rx Newton, Texas', [P(1, 1)]), ev('3', 'wildfires', 'Wildfire Marsh 2, Yuma, Arizona', [P(-114.4, 32.8)]), ev('4', 'volcanoes', 'Old', [P(0, 0, '2026-01-01T00:00:00Z')]), ev('5', 'wildfires', 'x', []), null] }, now);
  assert.deepEqual(r.map((e) => [e.kind, e.lat, e.title, e.place]), [['cyclone', -12.5, 'Tropical Cyclone 08P', 'at sea'], ['wildfire', 32.8, 'Wildfire Marsh 2', 'Yuma, Arizona']]); for (const e of r) assert.ok(WAVE_OF[e.kind]);
});
test('map releases come from the store, or from the catalog when that fails; never "null"', async () => {
  globalThis.self ??= { addEventListener() {}, postMessage() {} }; const { ovReleases } = await import('../src/data/tileworker.js');
  const xml = '<Prefix>tiles/2026-11-18.0/</Prefix><Prefix>tiles/2026-12-16.0/</Prefix>', R = (t, ok = true) => ({ ok, text: async () => t });
  assert.deepEqual(await ovReleases(async (u) => R(u.includes('list-type') ? xml : 'x')), ['2026-12-16.0', '2026-11-18.0']);
  assert.deepEqual(await ovReleases(async (u) => (u.includes('list-type') ? R('', false) : R('{"latest":"2026-12-16.0"}'))), ['2026-12-16.0']);
  assert.deepEqual(await ovReleases(async () => { throw 1; }), []);
});

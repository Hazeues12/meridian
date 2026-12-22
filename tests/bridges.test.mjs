import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { prepBridges, bridgeArrays } from '../src/data/bridge-prep.js';
import { layDecks, deckFloor, KnownBridges, fill, knownLift, carves } from '../src/world/bridge-deck.js';
import { tileWorks, spanClear } from '../src/world/bridge-works.js';
import { buildRibbons, halfWidth } from '../src/world/citygeo.js';
import { Frame } from '../src/core/geo.js';

const roadSet = (list) => { const r = { cls: [], flag: [], dir: [], walk: [], layer: [], form: [], lanes: [], surface: [], names: [], vstart: [0], v: [] }; for (const [cls, flag, layer, pts] of list) { r.cls.push(cls); r.flag.push(flag); r.dir.push(0); r.walk.push(0); r.layer.push(layer); r.form.push(0); r.lanes.push(2); r.surface.push(1); r.names.push('n' + cls); for (const p of pts) r.v.push(...p); r.vstart.push(r.v.length / 2); } return r; };
const tile = (list, extra) => { const r = prepBridges(roadSet(list), extra); return { r, arrays: { ...bridgeArrays(r), r_class: Uint8Array.from(r.cls), r_flag: Uint8Array.from(r.flag), r_dir: Int8Array.from(r.dir), r_layer: Int8Array.from(r.layer), r_form: Uint8Array.from(r.form), r_lanes: Uint8Array.from(r.lanes), r_surface: Uint8Array.from(r.surface), r_vstart: Uint32Array.from(r.vstart), r_v: Float32Array.from(r.v) } }; };
const box = (x0, z0, x1, z1) => ({ x0, z0, x1, z1, cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, r: 2000 });
const heightAt = (rec, x, z) => { let best = null, d = 6; const a = rec.tile.arrays; for (let v = 0; v < a.r_v.length / 2; v++) { const e = Math.hypot(a.r_v[2 * v] - x, a.r_v[2 * v + 1] - z); if (e < d) { d = e; best = rec.roadY[v]; } } return best; };

test('an overpass clears the road beneath it, and its streets climb to meet it', () => {
  const t = tile([[3, 1, 1, [[-20, 0], [20, 0]]], [3, 0, 0, [[-400, 0], [-20, 0]]], [3, 0, 0, [[20, 0], [400, 0]]], [1, 0, 0, [[0, -300], [0, 300]]], [5, 0, 0, [[-20, 0], [-20, 200]]]]), rec = { tile: t, b: box(-900, -900, 900, 900) };
  layDecks(rec, [rec], () => 5, []); assert.ok(heightAt(rec, 0, 0) >= 5 + 5.4, 'deck ' + heightAt(rec, 0, 0));
  const end = heightAt(rec, -20, 0); assert.ok(end > 9, 'junction rises ' + end); // the side street that meets the bridge comes up too
  const a = t.arrays; for (let p = 0; p < a.r_class.length; p++) for (const v of [a.r_vstart[p], a.r_vstart[p + 1] - 1]) for (let q = 0; q < a.r_class.length; q++) for (const w of [a.r_vstart[q], a.r_vstart[q + 1] - 1]) if (Math.hypot(a.r_v[2 * v] - a.r_v[2 * w], a.r_v[2 * v + 1] - a.r_v[2 * w + 1]) < 0.01) assert.ok(Math.abs(rec.roadY[v] - rec.roadY[w]) < 0.1, 'no step where roads join');
  for (let p = 0; p < a.r_class.length; p++) for (let v = a.r_vstart[p]; v + 1 < a.r_vstart[p + 1]; v++) { const d = Math.hypot(a.r_v[2 * v + 2] - a.r_v[2 * v], a.r_v[2 * v + 3] - a.r_v[2 * v + 1]); assert.ok(Math.abs(rec.roadY[v + 1] - rec.roadY[v]) <= d * 0.135 + 0.02, 'never steeper than 13%'); }
});
test('roads are only cut up, never lost or moved', () => {
  const list = [[3, 1, 1, [[-20, 0], [20, 0]]], [3, 0, 0, [[-400, 0], [-200, 30], [-20, 0]]], [3, 0, 0, [[20, 0], [400, 0]]], [1, 0, 0, [[0, -300], [0, 300]]]], len = (r) => { let L = 0; for (let p = 0; p < r.cls.length; p++) for (let v = r.vstart[p]; v + 1 < r.vstart[p + 1]; v++) L += Math.hypot(r.v[2 * v + 2] - r.v[2 * v], r.v[2 * v + 3] - r.v[2 * v + 1]); return L; };
  const r = prepBridges(roadSet(list)); assert.ok(Math.abs(len(r) - len(roadSet(list))) < 0.01); assert.equal(r.names.length, r.cls.length); assert.equal(r.vstart.length, r.cls.length + 1); assert.ok(r.bank.some((b) => b));
  const plain = roadSet([[3, 0, 0, [[0, 0], [9, 9]]]]); assert.deepEqual(prepBridges(plain).v, plain.v);
});
test('a bridge over a creek stays level with its road', () => { const t = tile([[4, 1, 1, [[-12, 0], [12, 0]]], [4, 0, 0, [[-300, 0], [-12, 0]]], [4, 0, 0, [[12, 0], [300, 0]]]], { line: [0, -50, 0, 50] }), rec = { tile: t, b: box(-900, -900, 900, 900) }; layDecks(rec, [rec], () => 5, []); assert.ok(heightAt(rec, 0, 0) < 6.4, String(heightAt(rec, 0, 0))); });
test('a long bridge cut by a tile edge is one deck: no dip at the edge', () => {
  const ground = (x) => (Math.abs(x) > 700 ? 6 : -4), A = { tile: tile([[2, 1, 1, [[-700, 0], [0, 0]]], [2, 0, 0, [[-900, 0], [-700, 0]]]]), b: box(-1000, -1000, 0, 1000) }, B = { tile: tile([[2, 1, 1, [[0, 0], [700, 0]]], [2, 0, 0, [[700, 0], [900, 0]]]]), b: box(0, -1000, 1000, 1000) }, recs = [A];
  layDecks(A, recs, ground, []); const alone = heightAt(A, 0, 0); recs.push(B); layDecks(B, recs, ground, []); assert.ok(alone > 5, 'even before its neighbour arrives ' + alone);
  assert.ok(Math.abs(heightAt(A, 0, 0) - heightAt(B, 0, 0)) < 0.01); assert.ok(heightAt(B, 0, 0) > 6); assert.ok(Math.abs(heightAt(B, 26, 0) - heightAt(B, 0, 0)) < 2);
});
test('you can stand on a deck, and fly up through it from below', () => { const t = tile([[3, 1, 1, [[-20, 0], [20, 0]]], [1, 0, 0, [[0, -300], [0, 300]]]]), rec = { tile: t, b: box(-900, -900, 900, 900) }; layDecks(rec, [rec], (x) => (Math.abs(x) > 15 ? 12 : 5), []); const y = heightAt(rec, 0, 0);
  assert.ok(Math.abs(deckFloor([rec], halfWidth, 0, 0, y + 3, y + 0.8) - y) < 0.3); assert.equal(deckFloor([rec], halfWidth, 0, 0, y - 3, y + 2), null); assert.equal(deckFloor([rec], halfWidth, 0, 40, y + 3, y + 0.8), null); });
test('real bridges: seven thousand records with the right kinds', () => {
  const k = new KnownBridges(), of = (n) => k.rows.find((r) => r.name === n); assert.ok(k.rows.length > 7000); assert.equal(of('Golden Gate Bridge').kind, 'suspension'); assert.equal(of('Golden Gate Bridge').span, 1280); assert.equal(of('Sunshine Skyway Bridge').kind, 'cable'); assert.equal(of('Forth Bridge').kind, 'cantilever');
  for (const r of k.rows) assert.ok(r.span > 0 && r.len >= r.span * 0.99 && Number.isFinite(r.cl), r.name); assert.ok(k.near(37.82, -122.479, 500).some((r) => r.name === 'Golden Gate Bridge')); const g = of('Golden Gate Bridge'); assert.ok(knownLift(g, 0) > 65 && knownLift(g, 5000) < 0);
});
test('every kind of bridge builds sound geometry with its deck where the map has it', () => {
  for (const kind of ['suspension', 'cable', 'through', 'arch', 'truss', 'lift', 'swing', 'bascule', 'cantilever', 'covered', 'viaduct']) for (const span of [18, 90, 420]) { const cls = kind === 'viaduct' ? 8 : 2, L = Math.max(40, span * 1.8), rec = { tile: tile([[cls, 1, 1, [[-L / 2, 0], [L / 2, 0]]], [cls, 0, 0, [[-L, 0], [-L / 2, 0]]], [cls, 0, 0, [[L / 2, 0], [L, 0]]]]), b: box(-1200, -1200, 1200, 1200) };
    const r = { ...fill({ id: 3, name: 'Test', kind, len: L, span, h: 0, cl: 0 }), x: 2, z: 3, base: 0, reach: 60 }; rec.known = [r]; const ground = (x) => (Math.abs(x) > L / 2 - 1 ? 9 : 0); layDecks(rec, [rec], ground, [r]); const w = tileWorks(rec, ground, null, (p) => halfWidth(rec.tile.arrays, p), true);
    assert.equal(w.sites.length, 1, kind + span); if (kind !== 'arch' || span > 40) assert.ok(w.idx.length > 100, `${kind} ${span} ${w.idx.length}`); for (const v of w.pos) assert.ok(Number.isFinite(v), kind); for (const i of w.idx) assert.ok(i < w.pos.length / 3); assert.ok(w.idx.length < 90000 * 3, kind + ' stays light'); }
  assert.equal(spanClear([{ kind: '', x: 0, z: 0, span: 9, len: 9 }]), null);
});
test('ramps and parapets are drawn, and a false hill under a bridge is carved out of the water', () => {
  const t = tile([[3, 1, 1, [[-20, 0], [20, 0]]], [3, 0, 0, [[-300, 0], [-20, 0]]], [1, 0, 0, [[0, -300], [0, 300]]]]), rec = { tile: t, b: box(-900, -900, 900, 900) }; layDecks(rec, [rec], () => 5, []); const segs = []; const a = t.arrays; for (let p = 0; p < a.r_class.length; p++) for (let v = a.r_vstart[p]; v + 1 < a.r_vstart[p + 1]; v++) segs.push(v);
  const g = buildRibbons(a, segs, { cx: 0, cz: 0, groundAt: () => 5, roadY: rec.roadY, detail: 0 }); assert.ok(g.deck.idx.length > 300); for (const v of g.deck.pos) assert.ok(Number.isFinite(v));
  const f = new Frame(40, -74), xz = [], s = [], ids = []; for (let i = 0; i <= 20; i++) { xz.push(i * 20 - 200, 0); s.push(i * 20); ids.push(i); } const hf = { mapWater: () => 2, heightAt: (la, lo) => (Math.abs(f.toLocal(la, lo).z) < 40 ? 30 : 1) }; const d = carves([{ len: 400, ids, xz, s }], f, hf); assert.ok(d.length > 7 && d.every((q) => q[3] === 1));
});
test('bridge data credits Wikidata', () => { assert.match(fs.readFileSync('README.md', 'utf8'), /Wikidata/); });

test('bridges that meet in mid-air share one height instead of dipping to the ground', () => {
  const t = tile([[2, 1, 1, [[-300, 0], [0, 0]]], [2, 1, 1, [[0, 0], [300, 0]]], [3, 1, 1, [[0, 0], [0, 260]]], [2, 0, 0, [[-500, 0], [-300, 0]]], [2, 0, 0, [[300, 0], [500, 0]]], [3, 0, 0, [[0, 260], [0, 500]]]]), rec = { tile: t, b: box(-900, -900, 900, 900) }; const { chains } = layDecks(rec, [rec], () => 5, []);
  const ys = chains.flatMap((c) => [0, c.ids.length - 1].filter((k) => Math.hypot(c.xz[2 * k], c.xz[2 * k + 1]) < 0.1).map((k) => c.y[k])); assert.equal(ys.length, 3); assert.ok(Math.min(...ys) > 11, ys.join()); assert.ok(Math.max(...ys) - Math.min(...ys) < 0.01);
});

import { failure, inZone } from '../src/world/bridge-break.js';
test('what a broken part brings down: a tower its whole span, a truss member the span, a beam only itself', () => {
  const site = (kind, span) => ({ r: { kind, span, len: span * 2 }, hw: 12, ux: 1, uz: 0, at: (s) => [s, 50, 0] }), el = (role, s, q) => ({ role, s, site: q, x: s, y: 50, z: 0, ux: 1, uz: 0, len: 20, w: 8 });
  const t = failure(el('tower', -200, site('suspension', 400))); assert.ok(t.hl * 2 > 480 && inZone(t, 0, 0, 50) && inZone(t, -300, 0, 50) && !inZone(t, 300, 0, 50)); const d = failure(el('deck', 40, site('suspension', 400))); assert.ok(d.hl < 11 && inZone(d, 40, 0, 50) && !inZone(d, 60, 0, 50));
  assert.ok(failure(el('deck', 10, site('truss', 90))).hl >= 45); assert.ok(failure({ ...el('pier', 0), site: null }).hl === 40); assert.ok(!inZone(d, 40, 0, 10), 'the street far below is left alone');
});

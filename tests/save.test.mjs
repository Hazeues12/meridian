import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultState, validate, migrate, saveToStorage, loadFromStorage, SAVE_KEY } from '../src/core/save.js';
import { selfCheck } from '../src/core/selfcheck.js';

const mem = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) }; };

test('default state validates clean', () => assert.deepEqual(validate(defaultState()), []));

test('NaN hero position migrates to default with a notice', () => {
  const bad = defaultState(); bad.hero.lat = NaN;
  const { state, notice } = migrate(bad);
  assert.deepEqual(validate(state), []);
  assert.ok(Number.isFinite(state.hero.lat));
  assert.ok(notice && /save/i.test(notice));
});

test('v0 / partial blob is upgraded, keeping valid fields', () => {
  const { state, notice } = migrate({ v: 0, hero: { lat: 48.85, lon: 2.35 }, stats: { saved: 7 } });
  assert.equal(state.hero.lat, 48.85);
  assert.equal(state.stats.saved, 7);
  assert.equal(state.v, 1);
  assert.deepEqual(validate(state), []);
  assert.ok(notice);
});

test('garbage input never throws', () => {
  for (const g of [null, undefined, 5, 'x', [], { v: 'nope' }, { v: 1, hero: 3 }]) {
    const { state } = migrate(g);
    assert.deepEqual(validate(state), []);
  }
});

test('out-of-range energy and lat are rejected, not trusted', () => {
  const s = defaultState(); s.hero.energy = -5; s.hero.lat = 120;
  assert.ok(validate(s).length >= 2);
});

test('storage that throws on setItem returns false; broken JSON loads default', () => {
  const bad = { setItem() { throw new Error('quota'); }, getItem: () => '{not json', removeItem() {} };
  assert.equal(saveToStorage(defaultState(), bad), false);
  const { state, notice } = loadFromStorage(bad);
  assert.deepEqual(validate(state), []);
  assert.ok(notice);
});

test('save then load round-trips', () => {
  const st = mem(), s = defaultState(); s.stats.saved = 12; s.rep.trust = 33;
  assert.equal(saveToStorage(s, st), true);
  assert.ok(st.getItem(SAVE_KEY));
  const out = loadFromStorage(st);
  assert.equal(out.state.stats.saved, 12);
  assert.equal(out.state.rep.trust, 33);
  assert.equal(out.notice, null);
  assert.equal(loadFromStorage(mem()).state.stats.saved, 0, 'empty storage → fresh game, no notice');
  assert.equal(loadFromStorage(mem()).notice, null);
});

test('selfCheck flags known bug classes', () => {
  const s = defaultState();
  assert.deepEqual(selfCheck(s), []);
  s.incidents.active.push({ id: 3 }, { id: 3 });
  s.hero.energy = -1;
  s.rep.memory.push({ incident: 99 });
  const probs = selfCheck(s).join('|');
  assert.match(probs, /duplicate incident/i);
  assert.match(probs, /energy/i);
  assert.match(probs, /orphan/i);
});

// Review Focus: a hand-edited or half-written save with wrong field types must load to a valid state, never throw.
test('corrupted save shapes always load to a valid state', () => {
  const base = () => JSON.parse(JSON.stringify(defaultState()));
  const cases = {
    'fortress.parts string': (s) => { s.fortress.parts = 'gym'; },
    'fortress.parts null': (s) => { s.fortress.parts = null; },
    'fortress.parts unknown id': (s) => { s.fortress.parts = ['nope', 'gym']; },
    'fortress null': (s) => { s.fortress = null; },
    'fortress.companion missing': (s) => { delete s.fortress.companion; },
    'life null': (s) => { s.life = null; },
    'life.cash NaN': (s) => { s.life.cash = NaN; },
    'life.job unknown': (s) => { s.life.job = 'astronaut'; },
    'world.crises object': (s) => { s.world.crises = {}; },
    'world.crises junk entries': (s) => { s.world.crises = [null, 5, 'x', { template: 'zzz' }]; },
    'world.tension huge': (s) => { s.world.tension = 1e9; },
    'world.flags null': (s) => { s.world.flags = null; },
    'world.destroyed string': (s) => { s.world.destroyed = 'abc'; },
    'incidents.active object': (s) => { s.incidents.active = {}; },
    'incidents.active junk': (s) => { s.incidents.active = [null, { type: 'nope' }, 7]; },
    'incidents.history null': (s) => { s.incidents.history = null; },
    'rep null': (s) => { s.rep = null; },
    'stats string': (s) => { s.stats = 'x'; },
    't negative': (s) => { s.t = -5; },
    't Infinity': (s) => { s.t = Infinity; },
    'flags null': (s) => { s.flags = null; },
    'hero.alt NaN': (s) => { s.hero.alt = NaN; },
    'seed string': (s) => { s.seed = 'abc'; },
  };
  for (const [name, mut] of Object.entries(cases)) {
    const s = base(); mut(s);
    const store = { getItem: () => JSON.stringify(s), setItem() {}, removeItem() {} };
    let res; assert.doesNotThrow(() => { res = loadFromStorage(store); }, name);
    const st = res?.state ?? res;
    assert.deepEqual(validate(st), [], name);
  }
});

test('a damaged primary recovers the previous valid save and never replaces the backup with garbage', async () => {
  const { SAVE_BACKUP_KEY } = await import('../src/core/save.js');
  const storage = mem(), first = defaultState(); first.stats.saved = 17; first.skills = { pyre: { level: 4 } };
  assert.ok(saveToStorage(first, storage));
  const next = structuredClone(first); next.stats.saved = 22;
  assert.ok(saveToStorage(next, storage));
  assert.equal(JSON.parse(storage.getItem(SAVE_BACKUP_KEY)).stats.saved, 17);
  storage.setItem(SAVE_KEY, '{broken');
  let r = loadFromStorage(storage);
  assert.equal(r.state.stats.saved, 17);
  assert.equal(r.state.skills.pyre.level, 4);
  assert.match(r.notice, /Recovered/);
  assert.ok(saveToStorage(r.state, storage));
  assert.equal(JSON.parse(storage.getItem(SAVE_BACKUP_KEY)).stats.saved, 17);
});

test('reset clears both copies, and write failure retains prior progress', async () => {
  const { SAVE_BACKUP_KEY, clearSaveStorage } = await import('../src/core/save.js');
  const storage = mem(), s = defaultState();
  s.stats.saved = 13; assert.ok(saveToStorage(s, storage));
  s.stats.saved = 24; assert.ok(saveToStorage(s, storage));
  const broken = {...storage, setItem(){throw new Error('quota')}};
  s.stats.saved = 80; assert.equal(saveToStorage(s, broken), false);
  assert.equal(loadFromStorage(storage).state.stats.saved, 24);
  assert.ok(clearSaveStorage(storage));
  assert.equal(storage.getItem(SAVE_KEY), null);
  assert.equal(storage.getItem(SAVE_BACKUP_KEY), null);
  assert.equal(loadFromStorage(storage).state.stats.saved, 0);
});

test('repairing known shapes preserves new subsystem progression', () => {
  const s = defaultState(); s.skills = { blink: { level: 5 } }; s.rep.districts = null;
  const result = migrate(s);
  assert.equal(result.state.skills.blink.level, 5);
  assert.deepEqual(result.state.rep.districts, {});
  assert.deepEqual(validate(result.state), []);
});

test('a missing character record is repaired instead of crashing boot', () => {
  const s = defaultState(); delete s.character;
  assert.ok(validate(s).length > 0);
  const r = migrate(s);
  assert.equal(r.state.character.archetype, 'paragon');
  assert.deepEqual(validate(r.state), []);
});

test('persisted malformed crisis entries cannot prevent startup or lose intact missions', async () => {
  const { CrisisBoard } = await import('../src/sim/crises.js');
  const s = defaultState(); s.stats.saved = 42;
  const intact = { id: 11, template: 'border', a: 'A', b: 'B', lat: 12, lon: 34, tension: 99.99, age: 10, resolved: false, outcome: null };
  s.world.crises = [null, 'junk', [], 7, intact];
  s.world.flags = null;
  const storage = mem(); storage.setItem(SAVE_KEY, JSON.stringify(s));
  const { state } = loadFromStorage(storage);
  const board = new CrisisBoard(state.world, () => 0.1, []);
  assert.deepEqual(state.world.crises, [intact]);
  assert.equal(board.seq, 12);
  assert.equal(state.stats.saved, 42);
  board.tick(1);
  assert.equal(board.world.crises[0].outcome, 'war');
  assert.equal(state.world.flags.wars, 1);
  assert.ok(saveToStorage(state, storage));
  assert.equal(loadFromStorage(storage).state.world.crises.length, 1);
});

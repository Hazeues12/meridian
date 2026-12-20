import test from 'node:test';
import assert from 'node:assert/strict';
import { FrameGuard, errorText } from '../src/core/guard.js';

test('a good frame returns true and resets the failure streak', () => {
  const g = new FrameGuard({ maxStreak: 3 });
  assert.equal(g.run(() => { throw new Error('x'); }), false);
  assert.equal(g.streak, 1);
  assert.equal(g.run(() => {}), true);
  assert.equal(g.streak, 0);
  assert.equal(g.total, 1);
});

test('a throwing frame never propagates and reports softly with the error', () => {
  const seen = [];
  const g = new FrameGuard({ onSoft: (e) => seen.push(e.message) });
  assert.doesNotThrow(() => g.run(() => { throw new Error('boom'); }));
  assert.deepEqual(seen, ['boom']);
  assert.equal(g.fatal, false);
});

test('maxStreak consecutive failures go fatal once, then the frame function is no longer called', () => {
  let fatalCalls = 0, runs = 0;
  const g = new FrameGuard({ maxStreak: 4, onFatal: () => { fatalCalls++; } });
  for (let i = 0; i < 10; i++) g.run(() => { runs++; throw new Error('persistent'); });
  assert.equal(g.fatal, true);
  assert.equal(fatalCalls, 1);
  assert.equal(runs, 4);
  assert.equal(g.run(() => { runs++; }), false);
  assert.equal(runs, 4);
});

test('intermittent failures (every other frame) never go fatal', () => {
  const g = new FrameGuard({ maxStreak: 3 });
  for (let i = 0; i < 200; i++) g.run(() => { if (i % 2) throw new Error('flaky'); });
  assert.equal(g.fatal, false);
  assert.equal(g.total, 100);
});

test('a reporter that throws cannot break the guard or hide a fatal state', () => {
  const g = new FrameGuard({ maxStreak: 2, onSoft: () => { throw new Error('reporter'); }, onFatal: () => { throw new Error('reporter2'); } });
  assert.doesNotThrow(() => { g.run(() => { throw new Error('a'); }); g.run(() => { throw new Error('b'); }); });
  assert.equal(g.fatal, true);
});

test('errorText copes with strings, non-errors, undefined and very long messages', () => {
  assert.equal(errorText(new Error('hi')), 'hi');
  assert.equal(errorText('plain'), 'plain');
  assert.equal(errorText(undefined), 'unknown error');
  assert.equal(errorText(null), 'unknown error');
  assert.equal(errorText(new Error('x'.repeat(1000))).length, 300);
});

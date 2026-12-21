import test from 'node:test';
import assert from 'node:assert/strict';
import { zoneOf, HEAT_SHELL } from '../src/world/armor.js';
import { penetration, VEHICLES } from '../src/sim/military.js';

test('hits land on the plate facing the attacker', () => {
  // hull faces north (yaw 0 → -z): attacker north is front, south is rear, east is side, overhead is top
  assert.equal(zoneOf(0, 0, 0, -20).zone, 'front');
  assert.equal(zoneOf(0, 0, 0, 20).zone, 'rear');
  assert.equal(zoneOf(0, 20, 0, 0).zone, 'side');
  assert.equal(zoneOf(0, 3, 40, 2).zone, 'top');
});

test('heat vision: useless on a heavy front, gets through a light side or any top', () => {
  const at = (kind, zone, slope) => penetration(HEAT_SHELL.pen, VEHICLES[kind].armor[zone], slope).penetrates;
  assert.ok(!at('heavy', 'front', zoneOf(0, 0, 0, -20).slope));
  assert.ok(at('light', 'side', zoneOf(0, 20, 0, 0).slope));
  assert.ok(at('heavy', 'top', zoneOf(0, 1, 40, 1).slope));
});

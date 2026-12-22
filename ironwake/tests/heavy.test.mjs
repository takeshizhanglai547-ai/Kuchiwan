// tests/heavy.test.mjs — HV-9 "BULWARK" tuning contracts (owner: enemy AI designer).
// The played proof (bot duels in the real game) is tools/heavy_duel.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HEAVY_AI, HEAVY_STATS, TELL_MIN } from '../src/enemies/heavy.js';
import { ENEMY_WEAPONS } from '../src/enemies/ai.js';

test('every attack is telegraphed for at least TELL_MIN seconds in both phases', () => {
  for (const k in HEAVY_AI.tell) for (const t of HEAVY_AI.tell[k]) assert.ok(t >= TELL_MIN, `${k}: ${t} s`);
});

test('armour rates: mantlet < hull < furnace door <= radiator, radiator = 1.8x hull', () => {
  const z = HEAVY_STATS.zones;
  assert.ok(z.shield[0] < z.hull[0] && z.hull[0] < z.furnace[0] && z.furnace[0] <= z.radiator[0]);
  assert.ok(Math.abs(z.radiator[0] / z.hull[0] - 1.8) < 1e-9);
  assert.ok(z.radiator[1] > z.hull[1]);
});

test('the answers exist: a jump clears the shock ring, a quick boost leaves lane and shell ring', () => {
  const jump = 32, apexV = 32;                                       // player gravity / rough jump speed (motor.js)
  const air = 2 * Math.sqrt(apexV * apexV - 2 * jump * HEAVY_AI.stomp.clear) / jump;
  assert.ok(HEAVY_AI.stomp.band / HEAVY_AI.stomp.speed < air * 0.5, 'ring passes well inside a jump');
  const qb = 105 * 0.3;                                              // m covered by one quick boost, roughly
  assert.ok(qb > HEAVY_AI.ram.half && qb > HEAVY_AI.mortar.radius);
});

test('no single attack kills or two-shots a fresh rig (10,000 AP)', () => {
  for (const d of [HEAVY_AI.ram.damage, HEAVY_AI.stomp.damage + HEAVY_AI.stomp.footDamage, HEAVY_AI.mortar.damage, ENEMY_WEAPONS.heavy_missile.damage * 12]) assert.ok(d < 5000, String(d));
});

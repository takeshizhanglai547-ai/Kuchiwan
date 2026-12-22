// tests/difficulty.test.mjs — difficulty table, damage scaling, armour bookkeeping (owner: stage lane).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DIFFICULTY, DIFFICULTIES, difficultyName, scaleTokens, setArmour, installDifficulty } from '../src/game/difficulty.js';
import { applyHit, AcsGauge } from '../src/game/damage.js';

test('names: any spelling works, nonsense is normal; the levels are ordered', () => {
  assert.deepEqual(DIFFICULTIES, ['easy', 'normal', 'hard']);
  assert.equal(difficultyName('HARD'), 'hard');
  for (const v of [undefined, null, false, '', 'toString', 7]) assert.equal(difficultyName(v), 'normal');
  const D = DIFFICULTY;
  assert.ok(D.easy.damage < D.normal.damage && D.normal.damage < D.hard.damage);
  assert.ok(D.easy.ap <= D.normal.ap && D.normal.ap <= D.hard.ap);
  assert.equal(D.normal.damage, 1); assert.equal(D.normal.ap, 1); assert.equal(D.normal.tokens, 0);
});

test('tokens: at least one attacker is always allowed, zero stays zero', () => {
  assert.deepEqual(scaleTokens({ mt: 2, drone: 1, dive: 0 }, DIFFICULTY.easy), { mt: 1, drone: 1, dive: 0 });
  assert.deepEqual(scaleTokens({ mt: 2, drone: 1 }, DIFFICULTY.hard), { mt: 3, drone: 2 });
});

test('damageMul scales AP damage, not impact; without it nothing changes', () => {
  const T = (mul) => ({ ap: 10000, acs: new AcsGauge({ max: 1000 }), damageMul: mul });
  const hit = { damage: 200, impact: 300, direct: true };
  const a = T(undefined), b = T(0.5), c = T(1.45);
  assert.equal(applyHit(a, hit).damage, 200); assert.equal(applyHit(b, hit).damage, 100); assert.equal(applyHit(c, hit).damage, 290);
  assert.equal(a.acs.value, 300); assert.equal(b.acs.value, 300);
});

test('setArmour: relative to the class value, repeatable on a pooled unit, zone bookkeeping follows', () => {
  const e = { apMax: 21000, ap: 21000, _apSeen: 21000 };
  setArmour(e, 1.15); setArmour(e, 1.15);
  assert.equal(e.apMax, 24150); assert.equal(e.ap, 24150); assert.equal(e._apSeen, 24150);
  setArmour(e, 1); assert.equal(e.apMax, 21000);
});

test('the hook: game.difficulty / game.setDifficulty, live on the player, read from params', () => {
  const game = { params: { difficulty: 'easy' }, player: {} };
  const d = installDifficulty(game);
  assert.equal(game.difficulty, 'easy'); d.apply(); assert.equal(game.player.damageMul, DIFFICULTY.easy.damage);
  assert.equal(game.setDifficulty('Hard'), 'hard'); assert.equal(game.player.damageMul, DIFFICULTY.hard.damage); assert.equal(d.cfg, DIFFICULTY.hard);
  game.setDifficulty('??'); assert.equal(game.difficulty, 'normal');
});

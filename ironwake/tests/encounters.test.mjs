// tests/encounters.test.mjs — encounter table + director (src/game/encounters.js) and the hazard
// site picker, checked against the real arena colliders.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ENCOUNTERS, EncounterDirector, pickSite } from '../src/game/encounters.js';
import { HAZARD, siteClear, canEscape, exits, onPlate, meltStep } from '../src/world/hazards.js';
import { LINK } from '../src/enemies/turret.js';
import { STAGES } from '../src/game/missionLogic.js';
import { loadArenaPhysics } from './arena_fixture.mjs';

const { physics, marks } = loadArenaPhysics();
/** Free space per type: [radius, height]. */
const SIZE = { mt: [3.2, 6], drone: [2.5, 4], heavy: [9, 16] };
const boxFree = (x, y0, z, r, y1) => physics.queryBox(x - r, y0, z - r, x + r, y1, z + r, []) === 0;
const units = [];
for (const act in ENCOUNTERS) for (const g of ENCOUNTERS[act].groups) g.sites.forEach((s, si) => s.forEach((u) => units.push({ act, g: g.id, si, u })));

test('every act has an encounter, a reachable objective count and a clear retry point', () => {
  for (const s of STAGES) {
    const E = ENCOUNTERS[s.id];
    assert.ok(E, s.id);
    // whatever site is picked, the act always brings exactly enough objective units
    let n = 0;
    for (const g of E.groups) {
      const c = g.sites.map((site) => site.filter((u) => u.type === s.target).length);
      assert.ok(c.every((v) => v === c[0]), `${s.id}/${g.id}: sites differ in objective units`);
      if (g.when.relaysDown === undefined && g.when.signal === undefined) n += c[0];
    }
    assert.ok(n >= s.count, `${s.id}: ${n} ${s.target} for an objective of ${s.count}`);
    assert.ok(boxFree(E.retry.x, 0.6, E.retry.z, 5, 14), `${s.id}: retry point is blocked`);
  }
});

test('spawn clearance: every unit lands on free ground, inside the arena, with a free way down', () => {
  const bad = [];
  const ok = (v, msg) => { if (!v) bad.push(msg); };
  for (const { act, g, si, u } of units) {
    if (u.x === undefined) continue;
    const [r, h] = SIZE[u.type], at = `${act}/${g}[${si}] ${u.type} (${u.x}, ${u.z})`;
    ok(Math.abs(u.x) < 232 && Math.abs(u.z) < 232, `${at} outside`);
    const y = u.y || 0;
    ok(boxFree(u.x, y + 0.6, u.z, r, y + h), `${at} is inside a collider`);
    if (u.entry === 'drop') ok(boxFree(u.x, 0.6, u.z, r, 70), `${at} drops through something`);
    if (u.entry === 'dive') ok(boxFree(u.x, 25, u.z, 4, y), `${at} dives through something`);
    if (u.y && u.type === 'mt') ok(!boxFree(u.x, y - 1, u.z, 1, y - 0.1), `${at} has no roof under it`);
    if (u.entry === 'vault') {
      // sample the ballistic arc (same maths as spawner.js) as a small box
      const [fx, fy, fz] = u.from, G = 30, d = Math.hypot(u.x - fx, u.z - fz), T = Math.max(1.5, d / 26);
      const vy = (0 - fy + 0.5 * G * T * T) / T;
      for (let t = 0.15; t < T; t += 0.05) {
        const k = t / T, yy = fy + vy * t - 0.5 * G * t * t;
        ok(boxFree(fx + (u.x - fx) * k, yy + 0.4, fz + (u.z - fz) * k, 2, yy + 5), `${at} hits something at t=${t.toFixed(2)} y=${yy.toFixed(1)}`);
      }
    }
  }
  assert.deepEqual(bad, []);
});

test('three relays, three fights; helpers never block an objective', () => {
  const A = ENCOUNTERS.relays.groups, all = A.flatMap((g) => g.sites.flat());
  assert.equal(all.filter((u) => u.spotter && u.sniper).length, 1, 'one spotter');
  const link = all.filter((u) => u.link !== undefined);
  assert.equal(link.length, 1, 'one shielded relay'); assert.ok(link[0].hold > 0, 'its walker stays near');
  assert.ok(LINK.mul > 0 && LINK.max <= 90, 'the barrier leaks and burns out: an unreachable walker is no soft lock');
  const R = marks[`relay_${link[0].link + 1}`];
  assert.ok(Math.hypot(R.x - link[0].x, R.z - link[0].z) < 40);
  // no group an objective needs may hang on a signal
  for (const s of STAGES) for (const g of ENCOUNTERS[s.id].groups) if (g.when.signal) assert.ok(!g.sites.flat().some((u) => u.type === s.target), `${s.id}/${g.id}`);
});

test('relay references and holds make sense', () => {
  for (const { u } of units) {
    if (u.relay !== undefined) assert.ok(marks[`relay_${u.relay + 1}`], `relay ${u.relay}`);
    if (u.sniper) assert.ok(u.hold > 0, 'a marksman holds its perch');
  }
});

test('units of one site do not land on each other', () => {
  for (const act in ENCOUNTERS) for (const g of ENCOUNTERS[act].groups) for (const s of g.sites) {
    for (let i = 0; i < s.length; i++) for (let j = i + 1; j < s.length; j++) {
      const a = s[i], b = s[j];
      if (a.x === undefined || b.x === undefined || a.type !== b.type) continue;
      assert.ok(Math.hypot(a.x - b.x, a.z - b.z) >= 12, `${act}/${g.id}: ${a.x},${a.z} vs ${b.x},${b.z}`);
    }
  }
});

test('pickSite: authored order inside the band, nearest-to-ideal otherwise, no-position groups pass', () => {
  const S = [[{ x: 0, z: 0 }], [{ x: 200, z: 0 }]];
  assert.equal(pickSite(S, 100, 0), 0, 'both fair: first wins');
  assert.equal(pickSite(S, 10, 0), 1, 'too close to the first');
  assert.equal(pickSite(S, -400, 0), 0, 'none in the band: closest to ideal');
  assert.equal(pickSite([[{ type: 'boss' }]], 0, 0), 0);
});

test('act 1 waves: contact, scouts once both fell, flank under a clear sky, leader, last stand on his call', () => {
  const d = new EncounterDirector(); d.start('mt_squad');
  const id = (i) => (i < 0 ? null : d.groups[i].id), G = (n) => d.groups.findIndex((g) => g.id === n);
  assert.equal(id(d.poll()), 'contact'); assert.equal(d.poll(), -1);
  d.tick(5); assert.equal(d.poll(), -1, 'nothing until a walker falls');
  d.onKill(0); d.tick(3); assert.equal(d.poll(), -1, 'the scouts wait for both');
  d.onKill(0); assert.equal(d.poll(), -1, 'delay'); d.tick(1.3); assert.equal(id(d.poll()), 'scouts');
  d.tick(3); assert.equal(d.poll(), -1, 'the flank waits for a clear sky');
  for (let i = 0; i < 3; i++) d.onKill(G('scouts')); assert.equal(d.poll(), -1); d.tick(1.6);
  assert.equal(id(d.poll()), 'silo_flank');
  d.onKill(G('silo_flank')); d.tick(4.5); assert.equal(d.poll(), -1, 'one of two');
  d.onKill(G('silo_flank')); assert.equal(d.poll(), -1); d.tick(4.1);
  assert.equal(id(d.poll()), 'leader'); assert.equal(d.poll(), -1);
  d.signal('leader:rally'); assert.equal(d.poll(), -1); d.tick(0.4);
  assert.equal(id(d.poll()), 'last_stand'); assert.equal(d.pending, false);
});

test('waves do not wait forever: `max` forces the next one in, whatever the player does', () => {
  const d = new EncounterDirector(); d.start('mt_squad');
  const got = [];
  for (let t = 0; t < 200; t++) { for (let i; (i = d.poll()) >= 0;) got.push(d.groups[i].id); d.tick(1); }
  assert.deepEqual(got, ['contact', 'scouts', 'silo_flank', 'leader'], 'all five walkers arrive without a single kill');
});

test('act 2: hive wakes by proximity, each fallen relay brings one counter-attack', () => {
  const d = new EncounterDirector(); d.start('relays'); d.tick(1);
  const got = []; for (let i; (i = d.poll([300, 300, 300])) >= 0;) got.push(d.groups[i].id);
  assert.deepEqual(got, ['relays', 'west_overwatch', 'east_guard']);
  assert.equal(d.groups[d.poll([300, 300, 100])].id, 'north_hive');
  assert.equal(d.groups[d.poll([100, 300, 300])].id, 'west_battery');
  d.onRelayDown(); assert.equal(d.poll([300, 300, 300]), -1); d.tick(3);
  assert.equal(d.groups[d.poll()].id, 'counter_1'); assert.equal(d.poll(), -1);
  d.onRelayDown(); assert.equal(d.poll(), -1); d.tick(3); assert.equal(d.groups[d.poll()].id, 'counter_2');
});

test('stop() silences the act; start() rewinds everything', () => {
  const d = new EncounterDirector(); d.start('mt_squad'); d.stop();
  d.tick(100); assert.equal(d.poll(), -1);
  d.start('mt_squad'); assert.equal(d.poll(), 0); assert.equal(d.t, 0);
});

test('open channels: a crossing is free, standing is warned and then burns, the plates are safe', () => {
  const M = HAZARD.melt, dt = 1 / 60, clock = () => ({ t: 0, bite: 0, say: 0, fx: 0 });
  const bites = (c, seconds, on = true) => { let n = 0; for (let t = 0; t < seconds; t += dt) if (meltStep(c, on, dt)) n++; return n; };
  assert.equal(bites(clock(), 5 / 20 + 0.1), 0, 'walking (20 m/s) across the 5 m channel costs nothing');
  assert.ok(M.grace - M.warnAt >= 0.4, 'the cue leads the first bite by a reaction time');
  const c = clock(); assert.equal(bites(c, M.grace - 0.05), 0);
  const perSecond = bites(c, 2) / 2 * M.damage;
  assert.ok(perSecond > 200 && perSecond < 450, `${perSecond} AP/s`);
  bites(c, 1, false); assert.equal(c.t, 0, 'the clock runs out after stepping off');
  for (const [x, z] of [[-20, -36], [40, -36], [80, -36], [13, -10], [13, 28]]) assert.ok(onPlate(x, z) && onPlate(x + 3, z + 3), `${x},${z}`);
  assert.equal(onPlate(0, -36), false); assert.equal(onPlate(13, 10), false);
});

test('hazards: long enough warning, rings only on open ground, never under a rig that cannot leave', () => {
  for (const k of ['slag', 'mortar']) assert.ok(HAZARD[k].warn >= 1.2, k);
  const rig = (x, z, o = {}) => ({ alive: true, staggered: false, pos: { x, y: 0, z }, motor: { disabled: false, mode: 'walk' }, ...o });
  const R = HAZARD.slag.radius;
  assert.ok(exits(physics, 0, -100, R) >= 6, 'open yard'); assert.ok(canEscape(physics, rig(0, -100), R));
  assert.equal(canEscape(physics, rig(0, -100, { staggered: true }), R), false);
  assert.equal(canEscape(physics, rig(0, -100, { alive: false }), R), false);
  // every ring centre the picker accepts is walkable ground with sky above; count over the pier
  let ok = 0, n = 0;
  for (let x = -230; x <= 230; x += 20) for (let z = -230; z <= 230; z += 20) {
    n++; if (!siteClear(physics, x, z, R)) continue;
    ok++; assert.ok(boxFree(x, 0.6, z, 2, 30), `${x},${z}`);
  }
  assert.ok(ok > n * 0.2 && ok < n, `${ok}/${n} usable`);
});

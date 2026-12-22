// tools/heavy_duel.mjs — bot duels against the siege walker HV-9 "BULWARK" (owner: enemy AI designer).
//   node tools/heavy_duel.mjs [--seeds 1,2,3] [--bots plain,skilled,close] [--god] [--native-ap] [--out dir] [--limit 240]
// Runs the real game headless (real weapons, lock-on, physics), act `heavy` only.
//   plain    keeps the reticle on it and strafes; no reaction to any telegraph (floor of play)
//   skilled  answers the tells the way the design intends: jumps the shock ring, quick-boosts off the
//            ram lane and through the gun curtain, keeps moving under shells, works round to the back
//   still    stands there and never fires (use --god): proves every attack CAN connect
//   close    the skilled bot fighting at 14-24 m (stomp range)
// Checks: beatable, never stuck, attacks avoidable, a replay of the same seed takes the same course.
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { start as startServer } from './serve.mjs';
import { CHROMIUM_ARGS } from './shoot.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const arg = (n, d) => { const i = argv.indexOf(n); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };
const SEEDS = arg('--seeds', '1,2,3,4').split(',').map(Number), BOTS = arg('--bots', 'plain,skilled,close').split(',');
const GOD = argv.includes('--god'), OUT = path.resolve(arg('--out', path.join(ROOT, '.shots'))), LIMIT = Number(arg('--limit', 240)), NATIVE = argv.includes('--native-ap');

function duel([seed, kind, god, limit, native]) {
  const iw = window.__iw, g = iw.game;
  iw.startMission({ seed }); iw.godmode(god); iw.step(2, { render: false });
  g.mission.forceStage('heavy');
  for (let i = 0; i < 600 && !g.enemies.heavy; i++) g.advance(1, { render: false });
  const b = g.enemies.heavy, p = g.player;
  if (!b) return { error: 'no heavy spawned' };
  for (let i = 0; i < 400 && b.state === 'intro'; i++) g.advance(1, { render: false });
  // the act may scale its AP (encounters.js `ap`); --native-ap fights the unit as heavy.js defines it
  if (native) { b.apMax = b.ap = b._apSeen = 34000; }
  const bossApMax = b.apMax, ap0 = p.ap, kits0 = p.repairKits, on = new Set(), shots = { R: 0, L: 0, LB: 0, RB: 0 };
  const off = g.events.on('weapon:fired', (e) => { if (e.owner === p) shots[e.slot]++; });
  const byWeapon = {}, off2 = g.events.on('actor:hit', (e) => { if (e.target === b) byWeapon[e.hit.weapon] = (byWeapon[e.hit.weapon] || 0) + (e.result ? e.result.damage : 0); });
  const want = (a, v) => { if (v && !on.has(a)) { iw.press(a); on.add(a); } else if (!v && on.has(a)) { iw.release(a); on.delete(a); } };
  let t = 0, side = 1, hover = 0, qbCd = 0, los = true, reactAt = -1, lastAtk = null, minAp = p.ap;
  const L0 = g.time, tick = { fire_lb: 0, fire_rb: 0, fire_l: 0, quick_boost: 0, repair: 0 };
  const tap = (a, every, cond = true) => { if (kind === 'still') return; if (tick[a] > 0) { if (--tick[a] === every - 2) iw.release(a); return; } if (cond) { iw.press(a); tick[a] = every; } };
  for (; t < limit * 60 && b.alive && g.mission.status === 'active'; t++) {
    const dx = b.pos.x - p.pos.x, dz = b.pos.z - p.pos.z, dist = Math.hypot(dx, dz);
    const aim = b.aimPoint(p.pos.clone());
    p.controller.aimAt(aim);
    if (t % 15 === 0) los = g.physics.lineOfSight(p.getAimOrigin(p.pos.clone()), aim);
    // where am I relative to its nose? (1 = in front of the mantlet)
    const front = -(dx * Math.sin(b.yaw) + dz * Math.cos(b.yaw)) / Math.max(dist, 1);
    const still = kind === 'still', smart = kind !== 'plain' && !still;
    if (smart) {
      if (b.atk !== lastAtk) { lastAtk = b.atk; reactAt = t + 14; }                 // ~0.23 s to read a new tell
      if (t % 40 === 0) { const s = dx * Math.cos(b.yaw) - dz * Math.sin(b.yaw); if (front > 0.2 && Math.abs(s) > 6) side = s > 0 ? 1 : -1; }
    } else if (t % 180 === 0) side = -side;
    const near = kind === 'close' ? 14 : smart ? 32 : 45, far = kind === 'close' ? 24 : smart ? 62 : 110;
    want('move_forward', dist > far || (!los && dist > 30));
    want('move_back', dist < near);
    want('move_left', side > 0); want('move_right', side < 0);
    want('boost', false);
    if (p.motor.contact.wall && t % 50 === 0) { side = -side; if (p.motor.grounded) hover = 50; }
    if (!los && t % 120 === 0 && p.motor.grounded) hover = 70;
    let jump = hover > 0; if (hover > 0) hover--;
    let qb = false; if (qbCd > 0) qbCd--;
    if (smart && t >= reactAt) {
      for (const w of b.waves) if (w.on && w.delay <= 0) { const d = Math.hypot(p.pos.x - w.x, p.pos.z - w.z) - w.r; if (d > -2 && d < 15) jump = true; }
      if (b.atk === 'ram' && ((b.atkStage === 'tell' && b.atkT > 0.75) || b.atkStage === 'charge')) {
        const s = dx * Math.cos(b.yaw) - dz * Math.sin(b.yaw);                       // lateral offset from the lane
        if (Math.abs(s) < 15 && front > 0.4) qb = true;
      }
      if (b.atk === 'sweep' && b.atkStage === 'fire') { const a = Math.atan2(-dx, -dz) - (b.sweepB + b.sweepA), o = Math.atan2(Math.sin(a), Math.cos(a)); if (Math.abs(o) < 0.2) qb = true; }
      for (let i = 0, A = g.projectiles.activeList(); i < g.projectiles.activeCount(); i++) if (A[i].kind === 'missile' && A[i].team !== p.team && A[i].pos.distanceTo(p.pos) < 34) { qb = true; break; }   // late dodge
      for (const s of b.shells) if (s.on && Math.hypot(p.pos.x - s.x, p.pos.z - s.z) < s.r + 4 && s.t > 1.0) qb = true;
    } else if (!smart && t % 150 === 0) qb = true;
    want('jump', jump);
    if (qb && !still && qbCd <= 0) { iw.press('quick_boost'); qbCd = 32; } else iw.release('quick_boost');
    want('fire_r', dist < 420);
    tap('fire_lb', 90, dist < 330); tap('fire_rb', 60, dist < 260 && (!smart || front < 0.35 || b.shieldGone || b.isOpen || b.staggered));
    tap('fire_l', 60, smart && dist < 46 && (front < -0.2 || b.staggered || b.shieldGone));
    tap('repair', 60, p.ap < p.apMax * 0.35 && p.repairKits > 0);
    if (still) for (const a of [...on]) want(a, false);
    g.advance(1, { render: false });
    if (p.ap < minAp) minAp = p.ap;
  }
  iw.releaseAll(); off(); off2();
  const apEnd = Math.round(p.ap), L = b.log, r = (x) => +x.toFixed(1), sum = (o) => Object.values(o).reduce((x, y) => x + y, 0);
  // the wreck must play out without errors
  const killed = !b.alive; for (let i = 0; i < 420; i++) g.advance(1, { render: false });
  return { seed, bot: kind, god, won: killed, bossApMax, seconds: r(L.time), bossAp: Math.round(b.ap), playerAp: apEnd, minAp: Math.round(minAp), kits: kits0 - p.repairKits, status: g.mission.status,
    shieldBrokenAt: L.shieldBrokenAt, phase2At: L.phase2At, staggers: L.staggers, crashes: L.crashes, stucks: L.stucks, maxStill: L.maxStill, walked: Math.round(L.walked), meanDist: Math.round(L.distSum / Math.max(1, L.steps)),
    attacks: L.attacks, connected: L.connected, dmgOnPlayer: Object.fromEntries(Object.entries(L.dmg).map(([k, v]) => [k, Math.round(v)])), avoidedPct: r(100 * (1 - sum(L.connected) / Math.max(1, sum(L.attacks)))),
    tell: L.tellLead, zone: Object.fromEntries(Object.entries(L.zone).map(([k, v]) => [k, Math.round(v)])), shots, byWeapon, apLost: ap0 - apEnd, sim: r(g.time - L0) };
}

const server = await startServer({ root: ROOT });
const browser = await chromium.launch({ args: CHROMIUM_ARGS });
const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push('pageerror: ' + (e.stack || e.message)));
const rows = [];
try {
  await page.goto(`${server.url}index.html?test=1&seed=1`, { waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction(() => window.__iw && window.__iw.ready === true, null, { timeout: 240000 });
  for (const kind of BOTS) for (const seed of SEEDS) { const r = await page.evaluate(duel, [seed, kind, GOD, LIMIT, NATIVE]); rows.push(r); console.log(JSON.stringify(r)); }
  // determinism: replay the first duel
  const again = await page.evaluate(duel, [SEEDS[0], BOTS[0], GOD, LIMIT, NATIVE]);
  // bullet-level drift of a few AP between replays exists in every act (also mt_squad, without this unit);
  // here the course of the fight has to match: same attacks, same outcome, time within 2 %
  const A = rows[0], exact = JSON.stringify(again) === JSON.stringify(A);
  const same = exact || (JSON.stringify(again.attacks) === JSON.stringify(A.attacks) && again.won === A.won && Math.abs(again.seconds - A.seconds) < 0.02 * A.seconds);
  console.log('replay of the first duel:', exact ? 'identical' : same ? 'same course, not bit-identical' : 'DIFFERS');
  if (!same) { console.log(JSON.stringify(again)); errors.push('replay differs'); }
  for (const k of BOTS) {
    const R = rows.filter((r) => r.bot === k && r.seconds), m = (f) => +(R.reduce((a, r) => a + f(r), 0) / R.length).toFixed(1);
    console.log(`${k}: won ${R.filter((r) => r.won).length}/${R.length}, ${m((r) => r.seconds)} s mean, AP left ${m((r) => r.playerAp)}, attacks avoided ${m((r) => r.avoidedPct)} %, stucks ${m((r) => r.stucks)}, longest standstill ${Math.max(...R.map((r) => r.maxStill))} s`);
  }
} catch (e) { errors.push(e.stack || e.message); } finally { await browser.close(); await server.stop(); }
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'heavy_duel.json'), JSON.stringify({ rows, errors }, null, 1));
if (errors.length) { console.log('ERRORS:\n' + errors.slice(0, 8).join('\n')); process.exit(1); }

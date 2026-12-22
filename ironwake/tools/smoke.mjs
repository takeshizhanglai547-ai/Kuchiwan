#!/usr/bin/env node
// tools/smoke.mjs — automated gameplay test in headless Chromium through the TEST API.
//
//   node tools/smoke.mjs [--dist] [--verbose] [--seed N] [--only <group>[,<group>...]]
//
// Plays the real game (fixed-step, no rendering except spot checks). Groups (each one only needs a
// booted page, so they can run in parallel processes with --only; default = all, in this order):
//   core        mission start · movement (walk, boost, quick boost, assault boost, jump/hover) ·
//               pause · LOSE (AP 0) -> results · restarts without leaks · determinism · render budget
//   mission     the FOUR ACTS cleared by a godmode AUTO-AIM BOT firing real weapons (falls back to
//               debug kills only if the bot times out, reported as such) · event order · WIN -> results
//   checkpoint  fail in act 3 -> RETRY FROM CHECKPOINT -> win with the rank capped at A
//   hazards     slag eruption: telegraph >= 1.2 s, hurts both teams, never under a pinned rig
//   balance     the same bot without godmode (information)
//   realtime    the RAF loop with real clicks, keys and mouse
// Boot and "no console errors" are checked in every group.
// Prints a PASS/FAIL table; exits non-zero on any failure.
//   --dist   run against dist/ironwake.html (file://) instead of the dev server
// Robustness under CPU load: every Playwright wait uses PAGE_TIMEOUT_MS (tools/shoot.mjs, 180 s)
// instead of the 30 s default, and the timing-based real-time check (RAF loop, clicks, keys) is
// retried ONCE with longer waits when it fails without console errors (a slow frame, not a bug).
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { start as startServer } from './serve.mjs';
import { CHROMIUM_ARGS, PAGE_TIMEOUT_MS, isHarnessError } from './shoot.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const DIST = argv.includes('--dist');
const VERBOSE = argv.includes('--verbose');
const SEED = Number((argv[argv.indexOf('--seed') + 1]) || 1337) || 1337;

const GROUPS = ['core', 'mission', 'checkpoint', 'hazards', 'balance', 'realtime'];
const onlyArg = argv.includes('--only') ? String(argv[argv.indexOf('--only') + 1] || '') : '';
const ONLY = onlyArg ? onlyArg.split(',') : GROUPS;
for (const g of ONLY) if (!GROUPS.includes(g)) { console.error(`unknown group "${g}" (${GROUPS.join(', ')})`); process.exit(2); }
const run = (g) => ONLY.includes(g);

const rows = [];
function record(name, pass, detail = '') {
  rows.push({ name, pass: !!pass, detail });
  if (VERBOSE) console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}  ${detail}`);
}

// ------------------------------------------------------------------ in-page helpers
// Installed once; everything here runs inside the page (no per-step round trips).
function installHelpers() {
  const iw = window.__iw, g = iw.game;
  const log = { stages: [], acts: [], relays: [], moods: [], staggers: 0, kills: {}, hits: 0, playerQB: 0 };
  g.events.on('mission:stage', (e) => { log.stages.push(e.def.id); if (g.env && g.env.mood) log.moods.push(g.env.mood); });
  g.events.on('mission:act', (e) => log.acts.push(e.id));
  g.events.on('mission:relay-down', (e) => log.relays.push(e.remaining));
  g.events.on('actor:stagger', () => { log.staggers++; });
  g.events.on('actor:killed', (e) => { log.kills[e.type] = (log.kills[e.type] || 0) + 1; });
  g.events.on('actor:hit', (e) => { if (e.target !== g.player) log.hits++; });
  window.__smoke = {
    log,
    trace: [],
    resetLog() { log.stages.length = log.acts.length = log.relays.length = log.moods.length = 0; log.staggers = 0; log.kills = {}; log.hits = 0; },
    steps(n) { g.advance(n, { render: false }); },
    /** Auto-aim bot: plays with real weapons while act `actId` lasts (null = to the end). Returns steps used. */
    /** `hands` = a slower pair of hands: 0.7 s to pick a new target, lagging aim, bursts, no spam. */
    bot(maxSteps, actId, hands = false) {
      const p = g.player, soft = p.pos.clone(); let last = null, seenT = 0;
      let t = 0, strafe = 1, hoverT = 0, los = true;
      const pressed = new Set();
      const want = (a, on) => { if (on && !pressed.has(a)) { iw.press(a); pressed.add(a); } else if (!on && pressed.has(a)) { iw.release(a); pressed.delete(a); } };
      for (; t < maxSteps; t++) {
        const m = g.mission;
        if (m.status !== 'active' || (actId && m.logic.current.id !== actId)) break;
        const cur = m.logic.current;
        let best = null, bd = Infinity;
        for (const e of g.enemies.list) {
          if (!e.alive || !e.targetable) continue;
          const d = Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z) + (cur && (e.missionType || e.type) === cur.target ? 0 : 500);
          if (d < bd) { bd = d; best = e; }
        }
        const dry = p.loadout.slots.R.ammo < 110 && m.supply && m.supply.state === 'ready';   // break off and rearm
        if (best && !dry) {
          const aim = best.aimPoint(p.pos.clone());
          if (hands) {
            if (best !== last) { last = best; seenT = 0; }
            if (++seenT > 42) soft.lerp(aim, 0.09);
            p.controller.aimAt(soft);
          } else p.controller.aimAt(aim);
          const slow = hands ? 3 : 1, dist = Math.hypot(best.pos.x - p.pos.x, best.pos.z - p.pos.z);
          if (t % 180 === 0 && !(hands && best.type === 'heavy')) strafe = -strafe;   // circle the siege walker: its back is soft
          if (t % 15 === 0) los = g.physics.lineOfSight(p.getAimOrigin(p.pos.clone()), aim);
          want('move_forward', dist > 110 || (!los && dist > 30));
          want('move_back', dist < 45);
          want('move_left', dist <= 110 && strafe > 0);
          want('move_right', dist <= 110 && strafe < 0);
          want('fire_r', hands ? seenT > 60 && t % 100 < 55 && dist < 230 : dist < 420);
          // hover over obstacles
          if (((p.motor.contact.wall) || (!los && t % 120 === 0)) && p.motor.grounded && hoverT <= 0) hoverT = 70;
          want('jump', hoverT > 0);
          if (hoverT > 0) hoverT--;
          const tap = (a, every, cond = true) => { if (cond && t % every === 0) iw.press(a); else if (t % every === 1) iw.release(a); };
          tap('fire_lb', 97 * slow, dist < 330);
          tap('fire_rb', 211 * slow, dist < 260);
          tap('fire_l', 61, dist < 50 && (best.type === 'boss' || best.type === 'heavy'));
          tap('quick_boost', 150, dist < 200);
          tap('repair', 30, p.ap < p.apMax * 0.3 && p.repairKits > 0);   // (enemies lane) a competent player patches up
        } else if (m.supply && m.supply.state === 'ready') {   // quiet: walk to the supply pod
          for (const a of ['move_back', 'move_left', 'move_right', 'fire_r', 'jump']) want(a, false);
          p.controller.aimAt(m.supply.pos); want('move_forward', true);
        } else {
          for (const a of ['move_forward', 'move_back', 'move_left', 'move_right', 'fire_r', 'jump']) want(a, false);
        }
        if (t % 600 === 0) {
          const e = best;
          this.trace.push(`t=${t} act=${m.logic.current.id} p=(${p.pos.x.toFixed(0)},${p.pos.y.toFixed(0)},${p.pos.z.toFixed(0)}) mode=${p.motor.mode} tgt=${e ? e.type + '@' + e.pos.x.toFixed(0) + ',' + e.pos.z.toFixed(0) + ' ap=' + e.ap : '-'} lock=${g.lockon.target ? g.lockon.target.type : '-'} los=${los} R=${p.loadout.slots.R.ammo}`);
        }
        g.advance(1, { render: false });
      }
      iw.releaseAll();
      return t;
    },
    counts() { return iw.counts(); },
  };
}

async function main() {
  let server = null, url;
  if (DIST) {
    const f = path.join(ROOT, 'dist', 'ironwake.html');
    if (!fs.existsSync(f)) { console.error('dist/ironwake.html missing — run npm run build'); process.exit(1); }
    url = `${pathToFileURL(f).href}?test=1&seed=${SEED}`;
  } else {
    server = await startServer({ root: ROOT });
    url = `${server.url}index.html?test=1&seed=${SEED}`;
  }
  const browser = await chromium.launch({ args: CHROMIUM_ARGS });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  page.setDefaultTimeout(PAGE_TIMEOUT_MS);
  const errors = [], warnings = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); else if (m.type() === 'warning') warnings.push(m.text()); });
  page.on('pageerror', (e) => errors.push('pageerror: ' + (e.stack || e.message)));
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const t0 = Date.now();

  try {
    // ---------------------------------------------------------------- boot
    await page.goto(url, { waitUntil: 'load', timeout: PAGE_TIMEOUT_MS });
    await page.waitForFunction(() => window.__iw && window.__iw.ready === true, null, { timeout: PAGE_TIMEOUT_MS + 60000 });
    const boot = await ev(() => ({ systems: window.__iw.systems(), state: window.__iw.getState() }));
    const faulted = boot.systems.filter((s) => s.faulted).map((s) => s.name);
    record('boot + all systems loaded', boot.state.failedSystems.length === 0 && faulted.length === 0 && boot.state.state === 'title',
      `${boot.systems.length} systems, state=${boot.state.state}${faulted.length ? ' faulted: ' + faulted : ''}${boot.state.failedSystems.length ? ' failed: ' + boot.state.failedSystems : ''}`);
    await ev(installHelpers);

    let s;
    if (run('core')) {
      // ---------------------------------------------------------------- mission start
      s = await ev(() => { window.__iw.startMission(); window.__iw.godmode(true); return window.__iw.step(2, { render: false }); });
      const mts = s.enemies.filter((e) => e.type === 'mt').length;
      record('start mission', s.state === 'playing' && s.mission.stageId === 'mt_squad' && s.mission.status === 'active' && mts === 2 && s.mission.count === 5,
        `state=${s.state} act=${s.mission.stageId} first wave: walkers=${mts} (of ${s.mission.count}) drones=${s.enemies.filter((e) => e.type === 'drone').length}`);

      // ---------------------------------------------------------------- movement
      // Isolated from enemy fire (stagger would block actions): clear the squad first; the
      // mission is restarted before the combat section.
      await ev(() => { window.__iw.game.mission.hold(); window.__iw.game.enemies.clear(); window.__iw.step(1, { render: false }); });
      // Walk (boost toggled off)
      s = await ev(() => {
        const iw = window.__iw; iw.setAim(Math.PI, 0); // face south, away from the squad, into the open pad
        iw.tap('boost_toggle');
        const a = iw.getState().player.pos;
        iw.press('move_forward'); const r = iw.step(60, { render: false }); iw.release('move_forward');
        const b = r.player.pos;
        iw.tap('boost_toggle'); iw.step(30, { render: false });
        return { d: Math.hypot(b[0] - a[0], b[2] - a[2]), speed: r.player.speed, mode: r.player.state, boostOn: r.player.boostOn, cfg: iw.game.player.motor.cfg };
      });
      const MOVE = s.cfg;
      record('walk (boost off)', s.d > 5 && Math.abs(s.speed - MOVE.walkSpeed) < 1.5 && s.boostOn === false, `moved ${s.d.toFixed(1)} m, speed ${s.speed.toFixed(1)} m/s (walkSpeed ${MOVE.walkSpeed}), mode ${s.mode}`);

      s = await ev(() => {
        const iw = window.__iw; iw.setAim(0, 0);
        const a = iw.getState().player.pos;
        iw.press('move_forward'); const r = iw.step(60, { render: false }); iw.release('move_forward');
        const b = r.player.pos; iw.step(60, { render: false });
        return { d: Math.hypot(b[0] - a[0], b[2] - a[2]), speed: r.player.speed, mode: r.player.state };
      });
      record('ground boost', s.speed > MOVE.boostSpeed * 0.9 && s.mode === 'boost', `moved ${s.d.toFixed(1)} m in 1 s, speed ${s.speed.toFixed(1)} m/s, mode ${s.mode}`);

      s = await ev(() => {
        const iw = window.__iw;
        iw.step(180, { render: false }); // let EN refill / stop
        const st0 = iw.getState().player;
        iw.press('move_right'); iw.press('quick_boost'); iw.step(1, { render: false }); iw.release('quick_boost');
        const st1 = iw.getState().player;
        iw.step(16, { render: false }); iw.release('move_right');
        const st2 = iw.getState().player;
        return { peak: st1.speed, mode: st1.state, enCost: st0.en - st1.en, d: Math.hypot(st2.pos[0] - st0.pos[0], st2.pos[2] - st0.pos[2]) };
      });
      record('quick boost', s.mode === 'qb' && s.peak >= MOVE.qbSpeed * 0.99 && s.d > MOVE.qbSpeed * 0.2 && Math.abs(s.enCost - MOVE.qbEnCost) < 0.01, `peak ${s.peak.toFixed(1)} m/s, displacement ${s.d.toFixed(1)} m in 17 steps, EN cost ${s.enCost.toFixed(1)}`);

      s = await ev(() => {
        const iw = window.__iw;
        const spawn = iw.game.arena.spawns.player;
        iw.teleport([spawn.pos.x, spawn.pos.y, spawn.pos.z], spawn.yaw);
        iw.step(120, { render: false });
        iw.setAim(spawn.yaw, 0.05);
        iw.tap('assault_boost');
        const r = iw.step(70, { render: false });
        const on = r.player.abActive, sp = r.player.speed, en = r.player.en;
        iw.tap('assault_boost');
        const r2 = iw.step(60, { render: false });
        return { on, sp, en, off: !r2.player.abActive };
      });
      record('assault boost', s.on && s.sp > MOVE.abSpeed * 0.8 && s.off, `speed ${s.sp.toFixed(1)} m/s, EN ${s.en.toFixed(0)}, toggled off=${s.off}`);

      s = await ev(() => {
        const iw = window.__iw;
        iw.step(120, { render: false });
        const y0 = iw.getState().player.pos[1];
        iw.press('jump'); const r1 = iw.step(12, { render: false });
        const r2 = iw.step(50, { render: false }); iw.release('jump');
        const r3 = iw.step(300, { render: false });
        return { y0, yJump: r1.player.pos[1], yHover: r2.player.pos[1], grounded: r3.player.grounded, yEnd: r3.player.pos[1] };
      });
      record('jump + hover + land', s.yJump > s.y0 + 2 && s.yHover > s.yJump && s.grounded, `y ${s.y0.toFixed(1)} -> jump ${s.yJump.toFixed(1)} -> hover ${s.yHover.toFixed(1)} -> landed ${s.yEnd.toFixed(1)}`);

      // ---------------------------------------------------------------- LOSE
      s = await ev(() => {
        const iw = window.__iw;
        iw.restart(); iw.godmode(false); iw.step(5, { render: false });
        iw.damagePlayer(4000);
        const mid = iw.getState();
        iw.damagePlayer(999999);
        const dead = iw.getState();
        for (let i = 0; i < 600 && iw.getState().state !== 'results'; i += 10) iw.step(10, { render: false });
        iw.render();
        return { midAp: mid.player.ap, deadAlive: dead.player.alive, status: dead.mission.status, st: iw.getState() };
      });
      const menuLose = await ev(() => document.querySelector('.menu-results .res-head').textContent);
      record('LOSE when AP reaches 0 -> results', s.midAp > 0 && !s.deadAlive && s.status === 'failed' && s.st.state === 'results' && menuLose === 'MISSION FAILED',
        `AP after 4000 dmg: ${s.midAp}, status ${s.status}, state ${s.st.state}`);

      // ---------------------------------------------------------------- pause / resume
      s = await ev(() => {
        const iw = window.__iw, g = iw.game;
        iw.restart(); iw.step(5, { render: false });
        g.events.emit('input:action', { action: 'pause', code: 'Escape', source: 'keyboard' });
        const paused = g.state, f0 = g.frame;
        iw.step(30, { render: false });
        const frozen = g.frame === f0;
        const menuShown = document.querySelector('.menu-pause').style.display !== 'none';
        g.events.emit('input:action', { action: 'pause', code: 'Escape', source: 'keyboard' });
        iw.step(5, { render: false });
        return { paused, frozen, menuShown, resumed: g.state, advanced: g.frame > f0 };
      });
      record('pause freezes sim, resume continues', s.paused === 'paused' && s.frozen && s.menuShown && s.resumed === 'playing' && s.advanced, JSON.stringify(s));

      // ---------------------------------------------------------------- restart leaks
      const counts = await ev(() => {
        const iw = window.__iw, out = [];
        for (let k = 0; k < 4; k++) {
          iw.restart(); iw.godmode(true);
          iw.press('fire_r'); iw.step(90, { render: false }); iw.release('fire_r');
          iw.tap('fire_lb'); iw.step(120, { render: false });
          iw.render();
          out.push(iw.counts());
        }
        return out;
      });
      const keys = ['sceneObjects', 'actors', 'bodies', 'colliders', 'listeners', 'geometries', 'textures', 'domNodes', 'enemies'];
      const grew = keys.filter((k) => counts[3][k] > counts[1][k]);
      record('3 restarts without leaks', grew.length === 0,
        grew.length ? `grew: ${grew.map((k) => `${k} ${counts[1][k]}->${counts[3][k]}`).join(', ')}` : keys.map((k) => `${k}=${counts[3][k]}`).join(' '));

      // ---------------------------------------------------------------- determinism
      s = await ev(async () => {
        const iw = window.__iw;
        const a = await iw.setShot('combat_missiles', { seed: 4242 });
        const b = await iw.setShot('combat_missiles', { seed: 4242 });
        const strip = (x) => JSON.stringify({ p: x.player, e: x.enemies.map((e) => [e.type, e.pos, e.ap]), fx: x.fx, pr: x.projectiles, f: x.frame });
        return { same: strip(a) === strip(b), fx: a.fx.active };
      });
      record('deterministic (same seed => same state)', s.same, `fx particles ${s.fx}`);

      // one rendered frame sanity check
      s = await ev(async () => { const st = await window.__iw.setShot('gameplay_chase'); return st.render; });
      record('render budget (gameplay_chase)', s.sceneCalls > 0 && s.sceneCalls <= 600 && s.sceneTriangles <= 3e6, `scene draw calls ${s.sceneCalls}, triangles ${s.sceneTriangles}`);
    }

    // ---------------------------------------------------------------- the four acts by the bot
    if (run('mission')) {
      await ev(() => { const iw = window.__iw; iw.restart(); iw.godmode(true); iw.step(2, { render: false }); window.__smoke.resetLog(); });
      const ACTS = [['mt_squad', 'mt', 9000, 'act 1 SLACK TIDE (squad)'], ['relays', 'turret', 16000, 'act 2 BLACKOUT (relay generators)'], ['heavy', 'heavy', 16000, 'act 3 BULWARK (siege walker)'], ['boss', 'boss', 18000, 'act 4 CINDERHOUND (boss)']];
      for (const [id, target, max, label] of ACTS) {
        s = await ev(([id, max]) => {
          const sm = window.__smoke, m = window.__iw.game.mission, t0 = m.logic.time, d0 = m.logic.damageTaken;
          const used = sm.bot(max, id), st = window.__iw.getState();
          return { used, st, hits: sm.log.hits, staggers: sm.log.staggers, kills: { ...sm.log.kills }, simT: m.logic.time - t0, over: st.mission.status !== 'active' || st.mission.stageId !== id };
        }, [id, max]);
        let how = `bot cleared it in ${s.simT.toFixed(1)} s, kills so far ${JSON.stringify(s.kills)}, rifle ${s.st.player.ammo.R.ammo}`;
        if (id === 'mt_squad') {
          record('weapons fire and damage enemies', s.hits > 20 && s.st.player.ammo.R.ammo < 540, `${s.hits} hits, rifle ammo left ${s.st.player.ammo.R.ammo}, missiles ${s.st.player.ammo.LB.ammo}, cannon ${s.st.player.ammo.RB.ammo}`);
          record('stagger triggers', s.staggers > 0, `${s.staggers} stagger event(s)`);
          record('act 1 arrives in waves and falls to real weapons', s.over && (s.kills.mt || 0) >= 5, how);
          if (!s.over) break;
          continue;
        }
        if (!s.over) {
          how = `bot timed out after ${s.used} steps -> debug kill fallback`;
          s.over = await ev(([id, target]) => {
            const iw = window.__iw, g = iw.game;
            for (let i = 0; i < 8 && g.mission.status === 'active' && g.mission.logic.current.id === id; i++) {
              for (const e of g.enemies.list) if (e.alive && (e.missionType || e.type) === target) { e.invulnerable = false; e.kill(null); break; }
              window.__smoke.steps(5);
            }
            return g.mission.status !== 'active' || g.mission.logic.current.id !== id;
          }, [id, target]);
        }
        record(label, s.over, how);
      }
      const order = await ev(() => ({ ...window.__smoke.log }));
      record('objectives advance in order', JSON.stringify(order.stages) === '["relays","heavy","boss"]', `stage events ${JSON.stringify(order.stages)}`);
      record('act titles, relay blackouts and moods', JSON.stringify(order.acts) === '["mt_squad","relays","heavy","boss"]' && JSON.stringify(order.relays) === '[2,1,0]' && (!order.moods.length || JSON.stringify(order.moods) === '["storm","night","furnace"]'),
        `acts ${JSON.stringify(order.acts)}, relays left ${JSON.stringify(order.relays)}, moods ${JSON.stringify(order.moods)}`);
      s = await ev(() => { for (let i = 0; i < 600 && window.__iw.getState().state !== 'results'; i += 10) window.__smoke.steps(10); window.__iw.render(); return window.__iw.getState(); });
      const menuWin = await ev(() => document.querySelector('.menu-results') && document.querySelector('.menu-results').style.display !== 'none' && document.querySelector('.menu-results .res-head').textContent);
      record('WIN -> results screen', s.state === 'results' && s.mission.status === 'complete' && /^[SABCD]$/.test(s.mission.result.rank) && menuWin === 'MISSION COMPLETE',
        `rank ${s.mission.result && s.mission.result.rank}, score ${s.mission.result && s.mission.result.score}, time ${s.mission.result && s.mission.result.time.toFixed(1)} s`);
    }

    // ---------------------------------------------------------------- checkpoint retry
    if (run('checkpoint')) {
      s = await ev(() => {
        const iw = window.__iw, g = iw.game, m = g.mission, P = g.player, steps = (n) => window.__smoke.steps(n);
        const toResults = () => { for (let i = 0; i < 600 && g.state !== 'results'; i += 10) steps(10); };
        const clearAct = (id) => {      // debug kills: only the act flow is under test here
          const target = m.logic.current.target;
          for (let i = 0; i < 400 && m.status === 'active' && m.logic.current.id === id; i++) {
            for (const e of g.enemies.list) if (e.alive && (e.missionType || e.type) === target) { e.invulnerable = false; e.kill(null); break; }
            steps(20);
          }
        };
        iw.restart(); steps(2);
        const first = m.checkpoint && m.checkpoint.stage;
        iw.godmode(true); clearAct('mt_squad'); clearAct('relays'); iw.godmode(false);
        const act3 = m.logic.current.id, cpT = m.logic.time;
        steps(700);
        P.repairKits = 0; P.loadout.slots.R.ammo = 3;
        iw.damagePlayer(999999); toResults();
        const lost = { state: g.state, status: m.status, cp: m.checkpoint && m.checkpoint.id };
        const used = g.retryCheckpoint(); steps(30);
        const back = { used, state: g.state, id: m.logic.current && m.logic.current.id, ap: P.ap / P.apMax, kits: P.repairKits, ammo: P.loadout.slots.R.ammo, t: m.logic.time - cpT, uses: m.logic.checkpoints, pos: [P.pos.x, P.pos.z], listeners: g.events.listenerCount() };
        iw.godmode(true); clearAct('heavy'); clearAct('boss'); toResults();
        const R = m.result;
        const end = { status: m.status, rank: R && R.rank, score: R && R.score, capped: R && R.rankCapped, uses: R && R.checkpointsUsed };
        iw.restart(); steps(2);
        const fresh = { id: m.logic.current.id, uses: m.logic.checkpoints, t: m.logic.time };
        return { first, act3, lost, back, end, fresh };
      });
      record('checkpoint: stored at every act start, survives MISSION FAILED', s.first === 0 && s.act3 === 'heavy' && s.lost.status === 'failed' && s.lost.state === 'results' && s.lost.cp === 'heavy', JSON.stringify(s.lost));
      record('RETRY FROM CHECKPOINT: same act, AP >= 60 %, ammo full, kit >= 1', s.back.used && s.back.state === 'playing' && s.back.id === 'heavy' && s.back.ap >= 0.6 && s.back.kits >= 1 && s.back.ammo === 540 && s.back.t < 1 && s.back.uses === 1, JSON.stringify(s.back));
      record('checkpoint run wins with the rank capped at A', s.end.status === 'complete' && s.end.rank !== 'S' && s.end.uses === 1, JSON.stringify(s.end));
      record('a full restart forgets the checkpoint', s.fresh.id === 'mt_squad' && s.fresh.uses === 0 && s.fresh.t < 0.2, JSON.stringify(s.fresh));
    }

    // ---------------------------------------------------------------- hazards
    if (run('hazards')) {
      s = await ev(() => {
        const iw = window.__iw, g = iw.game, P = g.player, H = g.hazards, V = P.pos.clone(), steps = (n) => window.__smoke.steps(n);
        const log = []; const off = [g.events.on('hazard:warn', (e) => log.push(['warn', g.time, e.kind])), g.events.on('hazard:erupt', (e) => log.push(['erupt', g.time, e.kind]))];
        iw.restart(); iw.godmode(false); g.mission.hold(); g.enemies.clear();
        const at = [20, -60];
        iw.teleport([at[0] + 6, 0, at[1]], 0);
        H.erupt(at[0] + 3, at[1]); steps(86);
        const mt = g.enemies.spawn('mt', { pos: V.set(at[0], 0, at[1]).clone(), yaw: 0 }), ap0 = P.ap, mt0 = mt.ap; steps(20);
        const both = { player: ap0 - P.ap, enemy: mt0 - mt.ap }, tell = log.length > 1 ? log[1][1] - log[0][1] : 0;
        // the duel: the ground keeps erupting, never closer than a ring to a pinned rig
        iw.restart(); iw.godmode(true); g.mission.forceStage('boss'); log.length = 0;
        for (let i = 0; i < 40 * 60 && log.filter((l) => l[0] === 'erupt').length < 5; i++) steps(1);
        const duel = log.filter((l) => l[0] === 'erupt').length;
        // pinned: staggered player -> no ring may cover it
        let worst = 99;
        P.godmode = true;
        for (let k = 0; k < 12; k++) {
          H.clear(); P.acs.staggerT = 1; H._burst(P, g.enemies.boss);
          for (const e of H.eruptions) if (e.state === 'warn') worst = Math.min(worst, Math.hypot(e.x - P.pos.x, e.z - P.pos.z) - e.r);
        }
        off.forEach((f) => f()); H.clear();
        return { both, tell, duel, worst };
      });
      record('slag eruption hurts both teams after a >= 1.2 s warning', s.both.player > 0 && s.both.enemy > 0 && s.tell >= 1.2, `player -${s.both.player}, walker -${s.both.enemy}, warning ${s.tell.toFixed(2)} s`);
      record('act 4 ground erupts on its own, never under a pinned rig', s.duel >= 5 && s.worst > 0, `${s.duel} eruptions, nearest ring edge to a staggered player ${s.worst.toFixed(1)} m`);
    }

    if (run('balance')) {
      // ---------------------------------------------------------------- balance probe (info)
      s = await ev(() => {
        const iw = window.__iw, sm = window.__smoke;
        iw.restart(); iw.godmode(false); iw.step(2, { render: false });
        const used = sm.bot(26000, null);
        const st = iw.getState();
        return { used, status: st.mission.status, stage: st.mission.stage, id: st.mission.stageId, ap: st.player.ap, dmg: st.mission.damageTaken };
      });
      record('balance probe: bot WITHOUT godmode (info)', true, `status ${s.status}, reached act ${s.stage + 1} (${s.id}), AP left ${s.ap}, damage taken ${s.dmg}, ${(s.used / 60).toFixed(0)} s`);
    }
    if (run('balance')) {
      s = await ev(() => {
        const iw = window.__iw, m = iw.game.mission, out = {};
        iw.restart(); iw.godmode(true); iw.step(2, { render: false });
        for (const id of ['mt_squad', 'relays', 'heavy', 'boss']) {
          if (m.status !== 'active' || m.logic.current.id !== id) break;
          const t0 = m.logic.time; window.__smoke.bot(26000, id, true); out[id] = Math.round(m.logic.time - t0);
        }
        return { out, status: m.status, time: Math.round(m.logic.time), dmg: m.logic.damageTaken, kills: { ...m.logic.kills } };
      });
      record('pacing probe: slow-handed bot, seconds per act (info)', true, `${JSON.stringify(s.out)} status ${s.status} at ${s.time} s, kills ${JSON.stringify(s.kills)}`);
    }
    if (VERBOSE) console.log((await ev(() => window.__smoke.trace)).join('\n'));
    // ---------------------------------------------------------------- real-time mode (no test API)
    // The actual player flow: RAF loop, menu clicks, keyboard, real mouse. Headless Chromium grants
    // Pointer Lock on the LAUNCH click; the check then REFUSES it (requestPointerLock stubbed to
    // reject, as Chrome does after Esc/Esc or in a sandboxed iframe) and asserts that the game
    // screen still takes the mouse: nothing covers the canvas, the 'CLICK TO AIM' chip shows, a
    // click fires the rifle and falls back to drag-look, a drag turns the aim; a later click
    // re-captures the mouse. Esc and a window blur both pause.
    if (run('realtime')) {
      // slow = 1 on the first try, 2.5 on the automatic retry (longer waits for a loaded CPU)
      const realtime = async (slow) => {
        const p2 = await browser.newPage({ viewport: { width: 1280, height: 720 } });
        p2.setDefaultTimeout(PAGE_TIMEOUT_MS);
        const errs2 = [];
        p2.on('console', (m) => { if (m.type() === 'error') errs2.push(m.text()); });
        p2.on('pageerror', (e) => errs2.push('pageerror: ' + e.message));
        try {
          await p2.goto(url.replace('test=1', 'test=0'), { waitUntil: 'load', timeout: PAGE_TIMEOUT_MS });
          await p2.waitForSelector('.menu-title .menu-btn.primary', { state: 'visible', timeout: PAGE_TIMEOUT_MS });
          await p2.click('.menu-title .menu-btn.primary');
          await p2.waitForSelector('.menu-briefing .menu-btn.primary', { state: 'visible' });
          await p2.click('.menu-briefing .menu-btn.primary');
          await p2.waitForTimeout(500 * slow);
          const st0 = await p2.evaluate(() => {
            const g = window.__game, c = { fired: 0, md: 0 };
            window.__rt = c;
            g.events.on('weapon:fired', (e) => { if (e.owner === g.player && e.slot === 'R') c.fired++; });
            g.canvas.addEventListener('mousedown', () => { c.md++; });
            const el = document.elementFromPoint(innerWidth / 2, innerHeight / 2);
            return { state: g.state, frame: g.frame, top: el === g.canvas ? 'canvas' : (el ? el.id || el.className : 'none') };
          });
          await p2.keyboard.down('KeyW'); await p2.mouse.move(640, 360); await p2.mouse.down();
          await p2.mouse.move(700, 350, { steps: 5 }); await p2.waitForTimeout(1500 * slow);
          await p2.mouse.up(); await p2.keyboard.up('KeyW');
          await p2.keyboard.press('ShiftLeft'); await p2.waitForTimeout(300 * slow);
          await p2.setViewportSize({ width: 1000, height: 640 }); await p2.waitForTimeout(300 * slow); // resize path
          await p2.keyboard.press('Escape'); await p2.waitForTimeout(200 * slow);
          const st1 = await p2.evaluate(() => ({ state: window.__game.state, frame: window.__game.frame, fired: window.__rt.fired }));
          // pointer lock refused on resume (Esc/Esc in Chrome, sandboxed iframe): the mouse must still work
          const st2 = await p2.evaluate(() => {
            const g = window.__game, c = g.canvas;
            window.__rlock = c.requestPointerLock;
            c.requestPointerLock = () => Promise.reject(new DOMException('refused (smoke)', 'SecurityError'));
            g.menus.resume();
            return { state: g.state, locked: g.input.pointerLocked };
          });
          // the chip appears after 0.6 s of wall time, at the next rendered frame (slow under SwiftShader)
          const waitFor = (fn, ms) => p2.waitForFunction(fn, null, { timeout: ms, polling: 100 }).then(() => true, () => false);
          await waitFor(() => window.__game.systems.get('hints').chip === 'click', 20000 * slow);
          const st3 = await p2.evaluate(() => {
            const g = window.__game, el = document.elementFromPoint(innerWidth / 2, innerHeight / 2);
            return { chip: g.systems.get('hints').chip, top: el === g.canvas ? 'canvas' : (el ? el.id || el.className : 'none'), fired: window.__rt.fired, md: window.__rt.md, yaw: g.player.controller.aimYaw };
          });
          await p2.mouse.move(500, 320); await p2.mouse.down();
          await p2.mouse.move(640, 320, { steps: 8 }); await p2.waitForTimeout(1200 * slow);
          await p2.mouse.up();
          await waitFor(() => window.__game.systems.get('hints').chip === 'drag', 20000 * slow);
          const st4 = await p2.evaluate(() => {
            const g = window.__game;
            return { state: g.state, chip: g.systems.get('hints').chip, drag: g.input.dragLook, fired: window.__rt.fired, md: window.__rt.md, yaw: g.player.controller.aimYaw };
          });
          // the lock is available again: one click re-captures the mouse
          await p2.evaluate(() => { window.__game.canvas.requestPointerLock = window.__rlock; });
          await p2.mouse.click(500, 320);
          await waitFor(() => window.__game.input.pointerLocked && window.__game.systems.get('hints').chip === '', 20000 * slow);
          const st5 = await p2.evaluate(() => ({ locked: window.__game.input.pointerLocked, drag: window.__game.input.dragLook, chip: window.__game.systems.get('hints').chip }));
          // focus loss pauses (alt-tab while the mouse is not captured)
          await p2.evaluate(() => { if (document.pointerLockElement) document.exitPointerLock(); });
          await waitFor(() => window.__game.state === 'paused', 10000 * slow); // lock lost -> paused
          await p2.evaluate(() => { const g = window.__game; if (g.state === 'paused') { g.canvas.requestPointerLock = () => Promise.reject(new DOMException('refused (smoke)', 'SecurityError')); g.menus.resume(); } });
          await p2.waitForTimeout(300 * slow);
          const st6 = await p2.evaluate(() => { const g = window.__game, before = g.state; window.dispatchEvent(new Event('blur')); return { before, after: g.state }; });
          const mouseOk = st0.top === 'canvas' && st3.top === 'canvas' && st2.state === 'playing' && !st2.locked && st3.chip === 'click'
            && st4.md > st3.md && st4.fired > st3.fired && st4.drag && st4.chip === 'drag' && Math.abs(st4.yaw - st3.yaw) > 0.05 && st4.state === 'playing';
          const pass = st0.state === 'playing' && st1.frame > st0.frame + 10 && st1.state === 'paused' && st1.fired > 0 && mouseOk
            && st5.locked && st5.chip === '' && st6.before === 'playing' && st6.after === 'paused' && errs2.length === 0;
          return { pass, errs2, detail: `state ${st0.state}->${st1.state}, ${st1.frame - st0.frame} steps, rifle ${st1.fired} rds (locked); lock refused: top=${st3.top}, chip ${st3.chip}->${st4.chip}, click+drag: canvas mousedown ${st4.md - st3.md}, rifle +${st4.fired - st3.fired}, aimYaw ${(st4.yaw - st3.yaw).toFixed(2)} rad; re-click locked=${st5.locked}; blur ${st6.before}->${st6.after}${errs2.length ? ' ERR ' + errs2.join(' | ').slice(0, 300) : ''}` };
        } catch (e) {
          if (!isHarnessError(e)) throw e;
          return { pass: false, errs2, detail: 'harness: ' + String(e.message).split('\n')[0].slice(0, 200) };
        } finally {
          await p2.close().catch(() => {});
        }
      };
      let rt = await realtime(1);
      if (!rt.pass && rt.errs2.length === 0) {
        console.log(`[smoke] real-time check failed (${rt.detail}); retrying once with longer waits`);
        rt = await realtime(2.5);
        rt.detail += rt.pass ? ' (passed on the automatic retry)' : ' (failed twice)';
      }
      record('real-time mode: menus -> play -> mouse (locked / refused / drag) -> pause (RAF, clicks, keys)', rt.pass, rt.detail);
    }
  } catch (e) {
    record('smoke harness', false, e.stack || e.message);
  } finally {
    record('no console errors', errors.length === 0, errors.length ? errors.slice(0, 5).map((e) => e.slice(0, 300)).join(' | ') : `${warnings.length} warning(s)`);
    await browser.close();
    if (server) await server.stop();
  }

  console.log(`\nSMOKE TEST ${ONLY.length < GROUPS.length ? `[${ONLY}] ` : ''}${DIST ? '(dist/ironwake.html)' : '(dev server)'} — ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  const w = Math.max(...rows.map((r) => r.name.length));
  for (const r of rows) console.log(`${r.pass ? 'PASS' : 'FAIL'}  ${r.name.padEnd(w)}  ${r.detail}`);
  const failed = rows.filter((r) => !r.pass).length;
  console.log(failed ? `\n${failed} FAILED` : '\nALL PASSED');
  process.exit(failed ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(1); });

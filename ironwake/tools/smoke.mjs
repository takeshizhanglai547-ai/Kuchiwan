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
//   hazards     slag eruption: telegraph >= 1.2 s, hurts both teams, never under a pinned rig; open channels
//               burn a rig that stands in them (cue first), not one that crosses, walks a plate, or outside act 4
//   fights      the act rules that are easy to break: spotter + mortars, relay barrier, leader's last stand,
//               BULWARK crash / radiator, CINDERHOUND fissure, difficulty
//   softlock    ways a mission could get stuck: lost or buried walkers, unreachable guard, act change while
//               units are on the way / the player is dying / paused, retry during an eruption, double kills
//   balance     whole missions WITHOUT godmode: the competent bot must win, the passive one must lose
//               (tools/bots.mjs; distributions over many seeds: tools/balance.mjs)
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
import { installBots } from './bots.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const DIST = argv.includes('--dist');
const VERBOSE = argv.includes('--verbose');
const SEED = Number((argv[argv.indexOf('--seed') + 1]) || 1337) || 1337;

const GROUPS = ['core', 'mission', 'checkpoint', 'hazards', 'fights', 'softlock', 'balance', 'realtime'];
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
    resetLog() { log.stages.length = log.acts.length = log.relays.length = log.moods.length = 0; log.staggers = 0; log.kills = {}; log.hits = 0; },
    steps(n) { g.advance(n, { render: false }); },
    /** Auto-aim bot (tools/bots.mjs) while act `actId` lasts (null = to the end). Returns steps used. */
    bot(maxSteps, actId, kind = 'perfect') { return window.__bots.play({ kind, act: actId, maxSteps }).steps; },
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
    await ev(installHelpers); await ev(installBots);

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
      record('RETRY FROM CHECKPOINT: same act, AP and ammo full, 2 kits or more', s.back.used && s.back.state === 'playing' && s.back.id === 'heavy' && s.back.ap === 1 && s.back.kits >= 2 && s.back.ammo === 540 && s.back.t < 1 && s.back.uses === 1, JSON.stringify(s.back));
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
        // open channels: hits by 'slag' only, the rival is parked out of the way
        iw.restart(); g.mission.forceStage('boss'); steps(30); iw.godmode(false); g.mission.spawner.reset();
        let burnt = 0, t0 = 0, first = 0; off.push(g.events.on('actor:hit', (e) => { if (e.target === P && e.hit.weapon === 'slag') { burnt += e.result.damage; first = first || g.time - t0; } }));
        const stand = (x, z) => { H.clear(); steps(60); iw.teleport([x, 0, z], 0); P.ap = P.apMax; burnt = first = 0; log.length = 0; t0 = g.time; steps(110); const w = log.find((l) => l[2] === 'melt'); return { burnt, first, cue: w ? w[1] - t0 : null }; };
        const melt = { channel: stand(0, -36), plate: stand(-20, -36), plateNS: stand(13, 28), yard: stand(0, -60) };
        iw.teleport([0, 0, -44], 0); burnt = 0; iw.press('move_forward'); steps(60); iw.releaseAll(); melt.crossing = burnt; melt.z = P.pos.z;
        g.mission.forceStage('heavy'); steps(60); melt.act3 = stand(0, -36).burnt;
        off.forEach((f) => f()); H.clear();
        return { both, tell, duel, worst, melt };
      });
      record('slag eruption hurts both teams after a >= 1.2 s warning', s.both.player > 0 && s.both.enemy > 0 && s.tell >= 1.2, `player -${s.both.player}, walker -${s.both.enemy}, warning ${s.tell.toFixed(2)} s`);
      record('act 4 ground erupts on its own, never under a pinned rig', s.duel >= 5 && s.worst > 0, `${s.duel} eruptions, nearest ring edge to a staggered player ${s.worst.toFixed(1)} m`);
      const M = s.melt;
      record('open slag channel: cue, then it burns a standing rig; crossing, plates and act 3 are safe', M.channel.burnt > 0 && M.channel.cue !== null && M.channel.first - M.channel.cue >= 0.4 && !M.plate.burnt && !M.plateNS.burnt && !M.yard.burnt && !M.crossing && M.z > -30 && !M.act3, JSON.stringify(M));
    }

    // ---------------------------------------------------------------- act rules
    if (run('fights')) {
      s = await ev(() => {
        const iw = window.__iw, g = iw.game, m = g.mission, P = g.player, V = P.pos.clone(), steps = (n) => window.__smoke.steps(n), out = {};
        const shoot = (t, dmg) => { const a0 = t.ap; const r = g.mission.testHit(t, dmg); return [a0 - t.ap, r]; };
        // ACT 1: the leader's last stand
        iw.restart(); iw.godmode(true); steps(2);
        for (let i = 0; i < 200 && !g.enemies.list.some((e) => e.alive && /LEADER/.test(e.name)); i++) { for (const e of g.enemies.list) if (e.alive && !/LEADER/.test(e.name)) { e.kill(null); break; } steps(20); }
        const boss1 = g.enemies.list.find((e) => e.alive && /LEADER/.test(e.name));
        steps(300); let shells = 0; const off = g.events.on('hazard:warn', (e) => { if (e.kind === 'mortar') shells++; });
        const d0 = g.enemies.count('drone'); boss1.ap = Math.round(boss1.apMax * 0.4);
        iw.teleport([0, 0, -120], 0); steps(420);
        out.stand = { shells, drones: g.enemies.count('drone') - d0, alive: boss1.alive, act: m.logic.current.id };
        // ACT 2 west: mortars until the spotter dies
        m.forceStage('relays'); steps(5); shells = 0;
        iw.teleport([-60, 0, 60], 0);
        for (let i = 0; i < 40 * 60 && shells < 4; i += 10) steps(10);
        const spot = m.spawner.spotter, before = shells;
        if (spot) spot.kill(null); steps(130); shells = 0; P.vel.set(0, 0, 0);
        let camped = 0; for (let i = 0; i < 12; i++) { steps(60); iw.teleport([-60 + (i % 2) * 40, 0, 60], 0); } camped = shells;
        out.spot = { before, after: camped, had: !!spot };
        // ACT 2 east: the barrier
        const relay = g.enemies.list.find((e) => e.type === 'turret' && e.relayIndex === 1), guard = relay.link;
        const a = shoot(relay, 1000)[0]; const up = relay.linkUp; guard.kill(null); steps(3); const b = shoot(relay, 1000)[0];
        out.link = { up, shielded: a, open: b, held: Math.hypot(guard.pos.x - 158, guard.pos.z + 92) };
        off();
        return out;
      });
      record('act 1: the leader at half armour calls mortars and gnats', s.stand.alive && s.stand.shells >= 3 && s.stand.drones > 0 && s.stand.act === 'mt_squad', JSON.stringify(s.stand));
      record('act 2 west: mortar fire until the spotter is dead', s.spot.had && s.spot.before >= 3 && s.spot.after === 0, JSON.stringify(s.spot));
      record('act 2 east: the barrier holds while its walker lives, then the relay is soft', s.link.up && s.link.shielded === 120 && s.link.open === 1000, JSON.stringify(s.link));
      s = await ev(() => {
        const iw = window.__iw, g = iw.game, m = g.mission, P = g.player, steps = (n) => window.__smoke.steps(n), out = {};
        // ACT 3: a crash opens the back; the zone books stay exact
        iw.restart(); iw.godmode(true); m.forceStage('heavy'); steps(260);
        const H = g.enemies.heavy, ap0 = H.apMax;
        const back = () => { const p = P.pos.clone(); p.set(H.pos.x - Math.sin(H.yaw) * 30, H.pos.y + 7, H.pos.z - Math.cos(H.yaw) * 30); return p; };
        const a0 = H.ap; g.mission.testHit(H, 1000, back()); const n = a0 - H.ap;
        H._crash(); const a1 = H.ap; g.mission.testHit(H, 1000, back()); const x = a1 - H.ap;
        out.heavy = { ap: ap0, normal: n, exposed: x, seen: H._apSeen === H.ap, shieldLeft: Math.round(H.shieldFrac * 100) };
        // P2: play on with the bot, count the backhand
        H.ap = H._apSeen = Math.round(H.apMax * 0.49); steps(200);
        // rams across the open yard, the player always 60 m ahead of it
        for (let k = 0; k < 14 && !H.log.timeline.some((e) => e[3] === 'backhand'); k++) {
          H.ap = H._apSeen = Math.round(H.apMax * 0.49); H._endAttack(); H.staggered && steps(240);
          H.pos.set(0, 0, k % 2 ? -160 : -60); H.yaw = k % 2 ? 0 : Math.PI; iw.teleport([24, 0, k % 2 ? -100 : -120], 0);
          steps(20); H._endAttack(); H._start('ram'); steps(85); iw.teleport([-22, 0, P.pos.z], 0); steps(215);   // he sidesteps the first ram
        }
        out.backhand = H.log.timeline.filter((e) => e[3] === 'backhand').length; out.rams = H.log.attacks.ram;
        // ACT 4: the fissure
        m.forceStage('boss'); steps(500); const B = g.enemies.boss; let slag = 0; const off = g.events.on('hazard:warn', () => { slag++; });
        B.ap = B._apSeen = Math.round(B.apMax * 0.45);
        let open = null;
        for (let i = 0; i < 90 * 60 && !open; i += 10) { if (B.ap < B.apMax * 0.3) B.ap = B._apSeen = Math.round(B.apMax * 0.45); if (i % 300 === 0) iw.teleport([0, 0, -60], 0); steps(10); open = B.log.timeline.find((e) => e[3] === 'fissure_open'); }
        const lead = (B.log.tellBy.fissure || [0])[0]; slag = 0; steps(90); off();
        out.fissure = { open: !!open, lead, n: B.log.attacks.fissure, rings: slag };
        return out;
      });
      record('act 3: ramming a wall exposes the radiator, zone damage stays exact', s.heavy.exposed > s.heavy.normal * 1.4 && s.heavy.seen && s.heavy.normal > 0, JSON.stringify(s.heavy));
      record('act 3 phase 2: the backhand ram', s.backhand > 0, `${s.backhand} in ${s.rams} rams`);
      record('act 4 phase 2: the fissure, told >= 0.7 s ahead', s.fissure.open && s.fissure.lead >= 0.7, JSON.stringify(s.fissure));
      s = await ev(() => {
        const iw = window.__iw, g = iw.game, P = g.player, out = {};
        for (const d of ['easy', 'normal', 'hard']) {
          g.setDifficulty(d); iw.restart(); iw.godmode(false); window.__smoke.steps(2); g.mission.hold();
          const mt = g.enemies.list.find((e) => e.type === 'mt'), a0 = P.ap; g.mission.testHit(P, 1000);
          out[d] = { name: g.difficulty, hit: a0 - P.ap, mt: mt.apMax, tokens: g.enemies.tokens.max.mt };
        }
        g.setDifficulty('normal'); return out;
      });
      record('difficulty: damage, armour and attackers', s.easy.hit < 1000 && s.normal.hit === 1000 && s.hard.hit > 1000 && s.easy.mt < s.normal.mt && s.hard.mt > s.normal.mt && s.easy.tokens < s.hard.tokens, JSON.stringify(s));
    }

    // ---------------------------------------------------------------- soft locks
    if (run('softlock')) {
      s = await ev(() => {
        const iw = window.__iw, g = iw.game, m = g.mission, P = g.player, B = g.physics.bounds, steps = (n) => window.__smoke.steps(n), out = {};
        const inside = (e) => e.pos.x > B.minX && e.pos.x < B.maxX && e.pos.z > B.minZ && e.pos.z < B.maxZ && e.pos.y > -1 && e.pos.y < 200;
        const foes = (type) => g.enemies.list.filter((e) => e.alive && (e.missionType || e.type) === type);
        const finish = (id, limit = 400) => { const target = m.logic.current.target; for (let i = 0; i < limit && m.status === 'active' && m.logic.current.id === id; i++) { const e = foes(target)[0]; if (e) { e.invulnerable = false; e.kill(null); } steps(20); } return m.status !== 'active' || m.logic.current.id !== id; };
        // 1. walkers thrown off the map, under the slab, to NaN-safe extremes
        iw.restart(); iw.godmode(true); steps(30);
        const [w0, w1] = foes('mt'); w0.pos.set(400, 0, 0); w1.pos.set(20, -60, 20); steps(90); const back = inside(w0) && inside(w1); w1.pos.set(-210, 1, 60); steps(240);
        out.lost = { ok: back && inside(w0) && inside(w1), at: [w1.pos.x, w1.pos.y, w1.pos.z].map(Math.round), rescues: m.spawner.rescues, done: finish('mt_squad') };
        // 2. nobody kills anything: every walker of act 1 still arrives (max timers)
        iw.restart(); iw.godmode(true); steps(2); const seen = new Set(foes('mt')); iw.teleport([0, 0, -205], 0);
        const o1 = g.events.on('enemy:spawned', (e) => { if (e.type === 'mt') seen.add(e.enemy); });
        steps(150 * 60); o1(); out.waves = { arrived: seen.size, alive: foes('mt').length };
        out.waves.inside = foes('mt').every(inside);
        // 3. an act ends while the last act's units are still on the way: they stay home, the books stay clean
        m.forceStage('relays'); steps(5);
        const T = foes('turret'); T[0].kill(null); T[1].kill(null); steps(60 * 3 + 5);     // counter-attacks 1 and 2 queued (drops, delays)
        const queued = m.spawner.queue.filter((q) => q.on).length; T[2].kill(null); steps(1);
        const act = m.logic.current.id; steps(60 * 6);
        out.queue = { queued, act, strangers: g.enemies.list.filter((e) => e.alive && e.encAct !== 'heavy').length, kills: m.encounters.kills.join(',') };
        // 4. barrier walker out of reach: the barrier burns out on its own
        m.forceStage('relays'); steps(5); const R = foes('turret').find((e) => e.relayIndex === 1), G = R.link;
        G.invulnerable = true; let t = 0;
        for (; t < 75 && R.linkUp; t++) { g.mission.testHit(R, 1); steps(60); }
        out.barrier = { seconds: t, down: !R.linkUp, guard: G.alive };
        // 5. the same actor cannot be counted twice
        const p0 = m.logic.progress; R.kill(null); R.kill(null); g.events.emit('actor:hit', { target: R, hit: { damage: 0 }, result: { damage: 0 } }); steps(2);
        out.twice = m.logic.progress - p0;
        return out;
      });
      record('lost or buried walkers come back to the pier and can be killed', s.lost.ok && s.lost.done, JSON.stringify(s.lost));
      record('act 1: all five walkers arrive even if nobody dies', s.waves.arrived === 5 && s.waves.inside, JSON.stringify(s.waves));
      record('act change with units still on the way: none of them arrives, no kill is misbooked', s.queue.queued > 0 && s.queue.act === 'heavy' && s.queue.strangers === 0 && /^0(,0)*$/.test(s.queue.kills), JSON.stringify(s.queue));
      record('the relay barrier burns out when its walker cannot be reached', s.barrier.down && s.barrier.guard && s.barrier.seconds <= 70, JSON.stringify(s.barrier));
      record('one relay killed twice counts once', s.twice === 1, `progress +${s.twice}`);
      s = await ev(() => {
        const iw = window.__iw, g = iw.game, m = g.mission, P = g.player, steps = (n) => window.__smoke.steps(n), out = {};
        const foe = (type) => g.enemies.list.find((e) => e.alive && (e.missionType || e.type) === type);
        const results = () => { for (let i = 0; i < 600 && g.state !== 'results'; i += 10) steps(10); return g.state; };
        // 6. the last relay and the player die in the same step, both orders
        const both = (playerFirst) => {
          iw.restart(); iw.godmode(false); m.forceStage('relays'); steps(5);
          for (const e of g.enemies.list.filter((x) => x.type === 'turret').slice(0, 2)) e.kill(null);
          const last = foe('turret'); P.godmode = false;
          if (playerFirst) { P.kill(null); last.kill(null); } else { last.kill(null); P.kill(null); }
          const st = results(), id = m.logic.current && m.logic.current.id, status = m.status, cp = m.checkpoint && m.checkpoint.id;
          const again = g.retryCheckpoint(); steps(400);
          return { st, id, status, cp, again, state: g.state, alive: P.alive, act: m.logic.current.id, target: !!foe(m.logic.current.target) || m.encounters.pending };
        };
        out.playerFirst = both(true); out.relayFirst = both(false);
        // 7. pause in the act change, then go on
        iw.restart(); iw.godmode(true); m.forceStage('relays'); steps(5);
        for (const e of g.enemies.list.filter((x) => x.type === 'turret')) e.kill(null);
        g.setState('paused'); steps(60); g.setState('playing'); steps(60 * 12);
        out.pause = { act: m.logic.current.id, bulwark: !!foe('heavy') };
        // 8. retry in the middle of an eruption: no ring survives, the act can be won
        iw.restart(); m.forceStage('boss'); m.checkpoint && (m.checkpoint.stage = 3, m.checkpoint.id = 'boss'); steps(60 * 8);
        for (let i = 0; i < 5; i++) g.hazards.erupt(P.pos.x + i * 25 - 50, P.pos.z, { delay: i * 0.2 });
        steps(80); P.godmode = false; P.kill(null); const during = g.hazards.activeCount(); results();
        const ok = g.retryCheckpoint(); const left = g.hazards.activeCount(); const ap = P.ap; steps(60 * 3);
        out.retry = { during, ok, left, act: m.logic.current && m.logic.current.id, unhurt: P.ap === ap };
        P.godmode = true; for (let i = 0; i < 60 && !foe('boss'); i++) steps(30);
        steps(300); const b = foe('boss'); if (b) { b.invulnerable = false; b.kill(null); } out.retry.end = results() + '/' + m.status;
        return out;
      });
      const bOK = (x, id) => x.st === 'results' && x.status === 'failed' && x.again && x.state === 'playing' && x.alive && x.act === id && x.target;
      record('player and last relay die in the same step: failed, and the retry is playable', bOK(s.playerFirst, 'relays') || bOK(s.playerFirst, 'mt_squad'), JSON.stringify(s.playerFirst));
      record('same, relay first: failed in the new act, and the retry is playable', bOK(s.relayFirst, 'heavy'), JSON.stringify(s.relayFirst));
      record('pause during the act change: act 3 goes on, BULWARK arrives', s.pause.act === 'heavy' && s.pause.bulwark, JSON.stringify(s.pause));
      record('retry in the middle of an eruption: clean ground, act 4 can be won', s.retry.during > 0 && s.retry.ok && s.retry.left === 0 && s.retry.act === 'boss' && s.retry.unhurt && s.retry.end === 'results/complete', JSON.stringify(s.retry));
    }

    if (run('balance')) {
      // ---------------------------------------------------------------- balance (no godmode)
      const mission = (kind, seed) => ev(([kind, seed]) => {
        const iw = window.__iw, g = iw.game, m = g.mission;
        g.params.seed = seed; iw.startMission({ seed }); iw.godmode(false); iw.step(2, { render: false });
        const out = [];
        for (const id of ['mt_squad', 'relays', 'heavy', 'boss']) {
          const r = window.__bots.play({ kind, act: id, maxSteps: 60 * 400 });
          out.push(`${id} ${r.seconds} s -${r.damage}`); if (m.status !== 'active') break;
        }
        return { status: m.status, out: out.join(' · '), dmg: Math.round(m.logic.damageTaken), kits: m.logic.kitsUsed, act: m.logic.current && m.logic.current.id };
      }, [kind, seed]);
      const won = []; for (const seed of [1, 2]) won.push(await mission('skilled', seed));
      record('a competent player wins without godmode (at least 1 of 2 seeds)', won.some((r) => r.status === 'complete'), won.map((r) => `${r.status}, damage ${r.dmg}, kits ${r.kits}: ${r.out}`).join('  |  '));
      // BULWARK has to matter: a rig that shoots well but never dodges pays for it, and it pays the siege walker, not the escorts
      const still = []; for (const seed of [1, 2, 3]) still.push(await ev((seed) => {
        const iw = window.__iw, g = iw.game, m = g.mission, p = g.player, by = { heavy: 0, rest: 0 };
        iw.releaseAll(); iw.startMission({ seed }); iw.godmode(false); iw.step(2, { render: false }); m.forceStage('heavy');
        const off = g.events.on('actor:hit', (e) => { if (e.target === p) by[(e.hit.weapon || '').startsWith('heavy') ? 'heavy' : 'rest'] += e.result.damage; });
        let t = 0, side = 1;
        for (; t < 60 * 150 && m.status === 'active' && m.logic.current.id === 'heavy'; t++) {
          const e = g.enemies.heavy;
          if (e && e.alive) {
            p.controller.aimAt(e.aimPoint(p.pos.clone())); iw.press('fire_r');
            if (t % 200 === 0) iw.press('fire_lb'); else if (t % 200 === 3) iw.release('fire_lb');
            if (t % 420 === 0) iw.press('fire_rb'); else if (t % 420 === 3) iw.release('fire_rb');
            if (t % 240 === 0) side = -side;
            iw.release(side > 0 ? 'move_right' : 'move_left'); iw.press(side > 0 ? 'move_left' : 'move_right');
            if (Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z) > 70) iw.press('move_forward'); else iw.release('move_forward');
          }
          g.advance(1, { render: false });
        }
        off(); iw.releaseAll();
        return { heavy: Math.round(by.heavy), rest: Math.round(by.rest), s: Math.round(t / 60) };
      }, seed));
      const mid = [...still].sort((a, b) => a.heavy - b.heavy)[1];
      record('BULWARK hurts a rig that never dodges (median 4,000-7,000 AP), escorts < 30 %', mid.heavy >= 4000 && mid.heavy <= 7000 && mid.rest < 0.3 * (mid.heavy + mid.rest), JSON.stringify(still));
      const lost = await mission('passive', 1);
      record('a player who only stands and shoots loses', lost.status === 'failed', `${lost.status} in ${lost.act}: ${lost.out}`);
    }
    if (VERBOSE) console.log((await ev(() => window.__bots.trace)).join('\n'));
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

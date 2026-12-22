// src/game/mission.js — mission system: runs the four acts (docs/OVERHAUL.md §2-3), their events
// (mood, power, slag, radio, title), checkpoints, and decides MISSION COMPLETE / FAILED before the
// results screen. Owner: stage lane.
//   missionLogic.js  objectives, books, rank (pure)      encounters.js  who arrives when/where (pure)
//   spawner.js       entrances and posts                 supply.js      the pod between acts
//   world/hazards.js slag eruptions / mortar rounds      difficulty.js  game.setDifficulty(name)
//
// game.mission API:
//   logic            MissionLogic (stage, current.id, progress, status, time...)
//   status           'active' | 'complete' | 'failed'
//   result           filled when the mission ends (see MissionLogic.result())
//   checkpoint       null | { stage, id, ... }   the act start that game.retryCheckpoint() returns to
//   live             true while the act's encounter is running (false in staged shots after hold())
//   forceStage(i|id) debug / shots: jump to an act at once (moods snap, no title card)
//   hold()           debug / shots: nothing more arrives on its own
//   testHit(t, n)    debug / smoke: n points of damage, no impact
// Events: 'mission:stage' {stage, def, checkpoint}, 'mission:act' {index, id, def},
//         'mission:relay-down' {index, pos, remaining}, 'mission:progress', 'mission:complete' {result},
//         'mission:failed' {result}, 'mission:end' {result} (after the outro delay).
import * as THREE from 'three';
import { MissionLogic, STAGES, stageIndex, radioCueForProgress } from './missionLogic.js';
import { ENCOUNTERS, EncounterDirector, pickSite } from './encounters.js';
import { Spawner } from './spawner.js';
import { SupplyPod } from './supply.js';
import { dealDamage } from './combat.js';
import { installDifficulty, scaleTokens } from './difficulty.js';

export { pickBossSpawn } from './spawner.js';

const OUTRO_DELAY = 3.2;                 // seconds between the end event and the results screen
const ACT_TITLE_AT = 0.7;                // s after the sortie starts: the first act title
const LOW_AMMO = { frac: 0.22, cooldown: 35, far: 110 };   // rifle share left that calls a pod in mid-fight
const RETRY = { ap: 0.6, kits: 1 };      // minimum AP fraction / repair kits after a checkpoint retry

/** What an act does to the world. mood = seconds of crossfade; slag 0..1; cues = [s, radio key]. */
const ACT_FX = {
  mt_squad: { mood: 4, slag: 0.25, dark: false, cues: [] },
  relays: { mood: 5, slag: 0.25, dark: false, cues: [[0.2, 'storm'], [0.3, 'relays']], lightning: [[1.6, 0.8], [3.4, 1], [3.75, 0.5]] },
  heavy: { mood: 5, slag: 0.4, dark: true, cues: [[3.2, 'heavy']] },
  boss: { mood: 5, slag: 1, dark: true, cues: [[0.2, 'heavy_down'], [0.4, 'furnace'], [8.7, 'boss']] },
};

export default function missionSystem(game) {
  /** Call an optional HUD method (the HUD may be the engine's no-op stub if it failed to load). */
  const hudCall = (name, a, b, c) => { const h = game.hud; if (h && typeof h[name] === 'function') h[name](a, b, c); };
  const logic = new MissionLogic();
  const dir = new EncounterDirector(ENCOUNTERS);
  let spawner = null, pod = null;
  let endT = -1, actT = 0, titleT = -1, supplied = false, cueI = 0, boltI = 0, resuming = null, baseTokens = null;
  let hazardStop = false, podCd = 0, diff = null;
  const fire = { on: false, t: 0, spec: null };      // spotted mortar fire (group.strikes with `every`)
  const relayDist = [Infinity, Infinity, Infinity];
  const relays = [null, null, null];     // the live generators by index
  // Radio beats that fire once per session (see src/ui/radio.js for the lines).
  const beats = { start: false, lowAp: false, bossHalf: false, bossStagger: false, heavyShield: false };

  /** The act title. The HUD's own title card (hud.actCard, driven by 'mission:act') wins; until it
   *  exists the plain objective banner carries the name and the order. */
  function announceAct() {
    const def = logic.current;
    game.events.emit('mission:act', { index: logic.stage, id: def.id, def });
    if (!(game.hud && game.hud.actCard)) hudCall('objectiveBanner', def.act, def.actJp, `${def.title}  ${def.jp}`, 3.4);
  }

  function setTokens(t) {
    const T = game.enemies && game.enemies.tokens;
    if (!T) return;
    if (!baseTokens) baseTokens = { ...T.max };
    T.max = scaleTokens({ ...baseTokens, ...t }, diff.cfg);
    for (const k in T.max) if (!(k in T.used)) T.used[k] = 0;
  }

  /** World state of an act: mood, floodlights, slag, hazards. `snap` = no crossfade. */
  function dress(id, snap) {
    const F = ACT_FX[id], def = STAGES[stageIndex(id)], A = game.arena;
    const s = snap ? 0 : F.mood;
    if (game.env && game.env.setMood) game.env.setMood(def.mood, s);
    if (A && A.setSlag) A.setSlag(F.slag, s);
    if (A && A.setPower && (snap || F.dark)) for (let k = 0; k < 3; k++) A.setPower(k, !F.dark);
    if (game.hazards) game.hazards.setAct(id, 2);
    hazardStop = false;
  }

  /** Enter the current act: checkpoint, world, encounter. */
  function beginAct({ snap = false, announce = true, keepCheckpoint = false } = {}) {
    const def = logic.current, i = logic.stage, E = ENCOUNTERS[def.id];
    actT = 0; supplied = false; cueI = 0; boltI = 0;
    relays.fill(null); relayDist.fill(Infinity);
    fire.on = false; diff.apply(); spawner.apMul = diff.cfg.ap;
    spawner.beginAct(def.id);
    if (!keepCheckpoint) {
      const p = game.player;
      api.checkpoint = { ...logic.snapshot(), id: def.id, ap: p ? p.ap : 0, kits: p ? p.repairKits : 0 };
    }
    dress(def.id, snap);
    dir.start(def.id);
    setTokens(E.tokens);
    game.events.emit('mission:stage', { stage: i, def, checkpoint: api.checkpoint });
    if (announce) announceAct();
    if (E.standDown && !snap) spawner.standDown(1.2);
    runGroups();
  }

  function runGroups() {
    for (let k; (k = dir.poll(relayDist)) >= 0;) {
      const G = dir.groups[k], p = game.player;
      const site = G.sites[pickSite(G.sites, p ? p.pos.x : 0, p ? p.pos.z : 0)];
      spawner.bring(site, k, dir.id);
      if (G.radio) hudCall('radio', G.radio);
      if (G.strikes && game.hazards && game.hazards.barrage) {
        if (G.strikes.every) { fire.on = true; fire.t = G.strikes.first || 0; fire.spec = G.strikes; } else game.hazards.barrage(G.strikes.salvo);
      }
      if (G.call) {
        hudCall('callout', G.call[0], G.call[1], 'warn', 2.6);
        const big = site[0] && (site[0].type === 'boss' || site[0].type === 'heavy');
        game.audio.play(big ? 'alarm' : 'lock_switch');
      }
    }
  }

  /** Mortar fire called in by a spotter: salvo after salvo until he is dead. */
  function spottedFire(dt) {
    if (!fire.on) return;
    fire.t -= dt;
    if (fire.t > 0) return;
    fire.t = fire.spec.every;
    const e = spawner.spotter, p = game.player;
    if (!e || !e.alive || !p || !p.alive) return;
    if (Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z) > fire.spec.range) return;
    game.hazards.barrage(fire.spec.salvo);
  }
  function spotterDown() {
    if (!fire.on) return;
    fire.on = false;
    if (game.hazards) game.hazards.ceaseFire();
    hudCall('callout', 'SPOTTER DOWN: MORTARS BLIND', '観測機撃破：迫撃砲沈黙', 'good', 2.6);
  }

  function handle(ev) {
    if (!ev) return;
    if (ev.type === 'progress') {
      game.events.emit('mission:progress', ev);
      game.audio.play('objective_tick');
      const cue = radioCueForProgress(ev);
      if (cue) hudCall('radio', cue);
    } else if (ev.type === 'stage') {
      beginAct();
      game.audio.play('objective');
    } else if (ev.type === 'complete' || ev.type === 'failed') {
      const ok = ev.type === 'complete', out = ev.reason === 'timeout';
      dir.stop();
      api.result = finalResult();
      game.events.emit(ok ? 'mission:complete' : 'mission:failed', { result: api.result });
      hudCall('endCard', ev.type, ok ? '作戦完了' : out ? '作戦失敗 — 時間切れ' : '作戦失敗 — 機体大破');
      hudCall('radio', ok ? 'complete' : out ? 'timeout' : 'failed');
      game.audio.play(ok ? 'mission_complete' : 'mission_failed');
      endT = OUTRO_DELAY;
    }
  }

  function finalResult() {
    const p = game.player;
    const r = logic.result(p ? p.apMax : 1);
    r.apRemaining = p ? Math.max(0, Math.ceil(p.ap)) : 0;
    r.checkpoint = api.checkpoint ? { stage: api.checkpoint.stage, id: api.checkpoint.id } : null;
    return r;
  }

  /** A generator falls: its sector goes dark. */
  function relayDown(a) {
    const k = a.relayIndex ?? relays.indexOf(a);
    dir.onRelayDown();
    const remaining = Math.max(0, logic.current.count - logic.progress - 1);
    if (k >= 0) { relays[k] = null; relayDist[k] = Infinity; if (game.arena.setPower) game.arena.setPower(k, false); }
    game.events.emit('mission:relay-down', { index: k, pos: a.pos.clone(), remaining });
  }

  function placeForRetry(p, id) {
    const R = ENCOUNTERS[id].retry, y = game.physics.groundHeight(R.x, R.z);
    const v = new THREE.Vector3(R.x, y, R.z);
    p.motor.reset(v, R.yaw); p.pos.copy(v); p.prevPos.copy(v); p.yaw = p.prevYaw = R.yaw;
    p.controller.reset(R.yaw);
    p.syncVisual(1);
  }

  const api = {
    name: 'mission',
    order: 600,
    logic,
    encounters: dir,
    result: null,
    checkpoint: null,
    get status() { return logic.status; },
    get stage() { return logic.stage; },
    get live() { return dir.running; },
    init(g) {
      diff = installDifficulty(g);
      spawner = new Spawner(g, { signal: (n) => dir.signal(n), spotterDown }); pod = new SupplyPod(g);
      api.spawner = spawner; api.supply = pod;
      g.mission = api;
      g.events.on('actor:killed', (e) => {
        if (e.team === 'player') { handle(logic.onPlayerDestroyed()); return; }
        const a = e.actor;
        if (a.uplinkLost) return;                         // powered down with the grid: nobody's kill
        if (a.encAct === dir.id && a.encGroup !== undefined) dir.onKill(a.encGroup);
        if (logic.is('relays') && e.type === 'turret' && logic.active) relayDown(a);
        handle(logic.onKill(a.missionType || e.type));
      });
      g.events.on('actor:hit', (e) => {
        if (e.target === g.player && e.result.damage > 0) logic.onDamageTaken(e.result.damage);
      });
      g.events.on('player:repair', () => logic.onRepairUsed());
      g.events.on('weapon:fired', (e) => { if (e.owner === g.player) logic.onShot(e.weapon); });
      g.events.on('actor:stagger', (e) => {
        if (e.target && e.target.type === 'boss' && !beats.bossStagger && logic.active) { beats.bossStagger = true; hudCall('radio', 'boss_stagger'); }
      });
      g.events.on('heavy:shield-break', () => { dir.signal('heavy:shield-break'); if (!beats.heavyShield && logic.active) { beats.heavyShield = true; hudCall('radio', 'heavy_shield'); } });
      g.events.on('heavy:phase', () => dir.signal('heavy:phase'));
    },
    /** Arm a checkpoint retry; the next reset() resumes there (engine.retryCheckpoint). */
    resume() { resuming = api.checkpoint; return !!resuming; },
    reset() {
      const cp = resuming; resuming = null;
      logic.restore(cp || null);
      api.result = null;
      endT = -1; titleT = -1;
      for (const k in beats) beats[k] = false;
      spawner.reset(); pod.reset(); podCd = 0;
      if (cp) {
        const p = game.player;
        api.checkpoint = { ...cp, checkpoints: logic.checkpoints };
        beats.start = cp.stage > 0;
        if (cp.stage > 0 && p) {
          placeForRetry(p, cp.id);
          p.ap = Math.max(Math.round(p.apMax * RETRY.ap), Math.min(p.apMax, Math.round(cp.ap)));
          p.repairKits = Math.max(RETRY.kits, cp.kits);
        }
      }
      beginAct({ snap: true, announce: false, keepCheckpoint: !!cp });
      titleT = ACT_TITLE_AT;
      api._retry = !!(cp && cp.stage > 0);
    },
    forceStage(which) {
      const i = stageIndex(which);
      if (!(i >= 0 && i < STAGES.length)) throw new Error(`[mission] unknown stage "${which}"`);
      game.enemies.clear();
      spawner.reset(); pod.reset();
      logic.stage = i; logic.progress = 0; logic.status = 'active';
      titleT = -1; endT = -1; api._retry = false;
      // keep the radio consistent with the forced act (the opening line never plays later)
      beats.start = true;
      beginAct({ snap: true, announce: false });
      dir.tick(ENCOUNTERS[logic.current.id].groups[0].when.t || 0);   // the act's main group comes at once
      cueI = ACT_FX[logic.current.id].cues.length; boltI = 99; supplied = true;
      if (i > 0) hudCall('radio', logic.current.id);
      runGroups();
    },
    /** debug / smoke: a plain hit without impact, from world point `from` (default: the target itself). */
    testHit(target, damage, from = null) {
      return dealDamage(game, target, { damage, impact: 0, direct: false, splashFrac: 1, point: from || target.pos.clone(), source: null, weapon: 'debug' });
    },
    hold() { dir.stop(); titleT = -1; beats.start = true; if (spawner) spawner.reset(); if (game.hazards) game.hazards.setAct(null); },
    update(dt) {
      if (game.state !== 'playing' && game.state !== 'results') return;
      const raw = game.rawDt;
      handle(logic.tick(raw));
      if (logic.active && game.state === 'playing') {
        const p = game.player, id = logic.current.id, F = ACT_FX[id];
        if (titleT >= 0) {
          titleT -= raw;
          if (titleT < 0) {
            announceAct();
            if (api._retry) { hudCall('radio', 'checkpoint'); cueI = Math.max(cueI, F.cues.length); }
          }
        }
        if (!beats.start && logic.time > 0.8) { beats.start = true; if (id === 'mt_squad') hudCall('radio', 'start'); }
        if (!beats.lowAp && p && p.alive && p.ap < p.apMax * 0.3) { beats.lowAp = true; hudCall('radio', 'low_ap'); }
        const boss = game.enemies && game.enemies.boss;
        if (!beats.bossHalf && id === 'boss' && boss && boss.alive && boss.ap < boss.apMax * 0.5) { beats.bossHalf = true; hudCall('radio', 'boss_half'); }

        if (dir.running) {
          actT += raw;
          while (!api._retry && cueI < F.cues.length && actT >= F.cues[cueI][0]) hudCall('radio', F.cues[cueI++][1]);
          const L = F.lightning;
          if (L && boltI < L.length && actT >= L[boltI][0]) { const b = L[boltI++]; if (game.env && game.env.lightning) game.env.lightning(b[1]); }
          const sup = ENCOUNTERS[id].supply;
          if (sup !== undefined && !supplied && !api._retry && actT >= sup) { supplied = true; pod.call(); }
          emergencyPod(p, raw);
          if (id === 'relays') watchRelays(p);
          dir.tick(raw);
          runGroups();
          spottedFire(raw);
        }
      }
      spawner.update(dt);
      pod.update(dt);
      if (!logic.active && !hazardStop) { hazardStop = true; if (game.hazards) game.hazards.setAct(null); }
      if (endT >= 0) {
        endT -= raw;
        if (endT < 0) {
          // the rig can still be destroyed after the win (same step as the boss kill, or a stray
          // round during the outro): the mission stays complete, but AP REMAINING shows the truth
          const p = game.player;
          if (api.result && p) api.result.apRemaining = p.alive ? Math.max(0, Math.ceil(p.ap)) : 0;
          game.setState('results');
          game.events.emit('mission:end', { result: api.result });
        }
      }
    },
    frame() { if (pod) pod.frame(); },
    dispose() { if (pod) pod.dispose(); },
  };

  /** Never a soft lock: a rig that runs dry in a long fight gets another pod. */
  function emergencyPod(p, dt) {
    if (podCd > 0) { podCd -= dt; return; }
    const R = p && p.alive ? p.loadout.slots.R : null;
    if (!R || !(R.ammo < R.def.ammo * LOW_AMMO.frac)) return;
    if (pod.state === 'fall' || (pod.state === 'ready' && Math.hypot(pod.pos.x - p.pos.x, pod.pos.z - p.pos.z) < LOW_AMMO.far)) return;
    podCd = pod.call() ? LOW_AMMO.cooldown : 1;
  }

  /** Player distance to each live relay (0 once it was shot at): wakes its defenders. */
  function watchRelays(p) {
    const L = game.enemies.list;
    for (let i = 0; i < L.length; i++) {
      const e = L[i];
      if (e.type !== 'turret' || !e.alive || !(e.relayIndex >= 0)) continue;
      relays[e.relayIndex] = e;
      relayDist[e.relayIndex] = !p ? Infinity : e.ap < e.apMax ? 0 : Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z);
    }
  }
  return api;
}

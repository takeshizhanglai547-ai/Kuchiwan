// src/audio/audio.js — WebAudio sound system (owner: audio designer).
//
// API (game.audio):
//   unlock()                            create/resume the AudioContext. Must run inside a user
//                                       gesture (menus call it on the first click / key). Until
//                                       then play() is a silent no-op (browser autoplay policy).
//   play(id, {pos?, volume?, pitch?})   one-shot. pos (any {x,y,z}) => 3D pan + distance model +
//                                       air absorption + distance reverb (+ speed-of-sound delay
//                                       for explosions) + line-of-sight OCCLUSION (raycast camera
//                                       -> source past 18 m: darker, quieter, wetter).
//                                       Ids: ARCHITECTURE §10 list + footstep(_steel), boost_ignite,
//                                       missile_lock, missile_alert, ap_warning, kill_confirm,
//                                       impact_metal/ground, ricochet, whiz, radio_open/close,
//                                       distant_clang (sfx.js).
//   loop(id, {volume?, pitch?})         looping variant -> {set({volume,pitch}), stop()}
//   radio(seconds, line?)               handler LEDGER comm transmission. `line` = RADIO key, a
//                                       line object {en} or its subtitle text; without it the line
//                                       is the briefing intel (state 'briefing') or the HUD's
//                                       current subtitle (.rd-en). Plays the recorded voice-over
//                                       (assets/audio/vo/radio_<key>.mp3, built offline by
//                                       assets/audio/build_vo.py: TTS + radio chain) through the
//                                       live comm dressing (static, squelch, RF crackle); a new
//                                       line cuts the previous one. Leaving the briefing / a
//                                       restart cuts it too. Unknown text -> procedural voice.
//   voDuration(line)                    seconds of the recorded line (0 if none) for subtitle sync
//   level()                             0..1 comm-voice level (for UI visualisers)
//   setVolume(0..1) / setMusicVolume(0..1) / setBusVolume("sfx"|"voice", 0..1) / stopAll()
//   unlocked (getter), debug()          state for tests / the debug overlay
// Driven automatically every frame (allocation-free): booster roar bed (pitch/filter by speed,
// AB flutter), servo whine from aim slew, footfalls on the rig's walk-cycle plants, boost
// ignition, the rival rig's own spatial booster, incoming-missile alarm, missile-lock pips,
// low-AP warning, Pier 7 ambience + distant foundry clangs, and the adaptive score (music.js:
// layers by game state / mission stage / boss / recent combat activity).
// From the projectile pool / events (no other lane has to call anything): bullet impacts on
// armour / ground / walls (+ ricochet whines), supersonic WHIZ-BYS of enemy rounds that pass
// the player's chest within 9 m, Doppler-shifted rocket-motor emitters on the nearest missiles,
// Doppler + air absorption + occlusion on the rival rig's boosters and enemy machinery loops.
// Acts and world (OVERHAUL §3): an ambience bed per env mood, thunder after env:lightning (delayed by
// distance / 343 m/s, near or far recording), slag / mortar telegraphs, blackouts, the BULWARK's engine and
// events, act title hits. Alternating variants, distance layers and the stereo canyon tails behind the
// player's own rifle bursts and cannon come from the rendered set.
// Mixer, voice limiting, ducking and reverb live in engine.js. Samples: sfx_table.js (rendered by
// assets/audio/sfx/build_sfx.py), manifest ids sfx_<id>_<variant>; the synth plays while one is missing.
import { AudioEngine, MIXER, airCutoff } from './engine.js';
import { makeRng } from './dsp.js';
import { jetTargets, makeJetTargets, dopplerRatio } from './beds.js';
import { makeHit } from '../core/physics.js';
import { VO_TABLE } from './vo_table.js';
import { COMM_BRIEF } from './voice.js';
import { STAGE_PRE } from './sfx.js';
import { SFX_TABLE } from './sfx_table.js';
import { DECODE_FIRST, LAZY, MOOD_AMB } from './sfx_mix.js';
import { TELL_SFX } from '../enemies/ai.js';

// subtitle text -> VO key (whitespace / case-insensitive, so a re-flowed line still matches)
const normText = (s) => String(s || '').toLowerCase().replace(/\s+/g, ' ').trim();
const VO_BY_TEXT = new Map(Object.keys(VO_TABLE).map((k) => [normText(VO_TABLE[k].en), k]));
const VO_WAIT_MS = 1500; // a line requested while its sample still decodes waits this long at most
const words = (s) => new Set(normText(s).replace(/[^a-z0-9' ]/g, ' ').split(' ').filter(Boolean));
const VO_WORDS = Object.keys(VO_TABLE).map((k) => [k, words(VO_TABLE[k].en)]);
/** Exact subtitle match, else the most similar recorded line (word Jaccard >= 0.5; a lightly
 *  edited subtitle keeps its voice until the VO is rebuilt), else null. */
function voByText(text) {
  const exact = VO_BY_TEXT.get(normText(text));
  if (exact) return exact;
  const w = words(text);
  let best = null, bestJ = 0.5;
  for (const [k, kw] of VO_WORDS) {
    let inter = 0;
    for (const x of w) if (kw.has(x)) inter++;
    const j = inter / (w.size + kw.size - inter || 1);
    if (j >= bestJ) { bestJ = j; best = k; }
  }
  return best;
}

/** Game-side tunables. */
export const AUDIO_GAME = {
  musicFade: { title: 3, briefing: 2.5, explore: 4, combat: 1.2, explore2: 4, combat2: 1.2, boss: 1.4, aftermath: 3, silent: 1 },
  activityHold: 9,            // s of no firing / hits before the score relaxes to 'explore'
  missileAlertEvery: 0.36,
  lowAp: { frac: 0.25, every: 2.8 },
  clangEvery: [5, 12],        // s between distant foundry clangs
  aftermathAfter: 5.5,        // s after complete/failed before the bed returns
  occlusion: { from: 18, lift: 1.5, stop: 3 }, // LOS test only past `from` m; target lifted / ray stopped short
  whiz: { radius: 9, minDist: 0.9 },           // enemy rounds passing within radius of the player's chest
  ricochetChance: 0.3,        // wall hits (not ground) that also whine off
  bossDoppler: [0.8, 1.3],
  thunder: { nearBelow: 1300, max: 7 },        // m: closer strikes use the near recording; longest wait (s)
  tails: { rifle: 0.34, rotary: 0.3 },         // s without a round before the burst's canyon tail answers
  mortar: { flight: 1.95, whistle: 1.62 },     // s: BULWARK shell flight (heavy.js HEAVY_AI.mortar), length of the whistle
  siren: { hold: 20, level: 1 },               // s of port siren when the grid dies (heavy act)
  decodeParallel: 4,          // the browser decodes in one queue: a longer one would hold up the score's pieces
  musicFirst: 800,            // ms the effects wait at most for the first piece of the title cue
  boostSettle: { from: 1.2, over: 1.4, to: 0.5 },   // steady thrust: full for `from` s, then down to `to`
  hush: { level: 0.3, down: 0.25, max: 4.6, maxAct: 2.4 }, // breath before an act card / a boss entrance
  voiceAfter: { act: 1.0, win: 2.0, loss: 1.1 },  // s: LEDGER waits for the act card's hit, the last blast, your own wreck
  enLow: { frac: 0.22, every: 0.55 }, magLow: 0.25,
  steelAbove: 0.6,            // m: rig feet above the ground slab -> steel-deck footfalls
};
/** Enemy telegraphs. ai.js names a cockpit sound per attack; here each class gets its own voice in space:
 *  kind -> [id, pitch, volume]. The cockpit's own beeps (lock, alarm, missile alert) mean the cockpit only. */
export const TELL_OF = {
  mt: ['tell_walker', 1, 1], drone: ['tell_drone', 1, 1], relay: ['tell_relay', 1, 1], sniper: ['tell_sniper', 1, 1], relay_call: ['tell_call', 1, 1],
  boss_rifle: ['tell_rifle', 1, 1], boss_missiles: ['tell_missiles', 1, 1], boss_barrage: ['tell_missiles', 0.84, 1], boss_blade: ['tell_blade', 1, 1],
  boss_charge: ['ab_start', 1.15, 1], boss_abBlade: ['tell_blade', 1.18, 1], boss_plunge: ['tell_drop', 1, 1], boss_fissure: ['tell_fissure', 1, 1], boss_posture: ['tell_rifle', 0.78, 1],
  heavy_mortar: ['tell_mortar', 1, 1], heavy_sweep: ['tell_sweep', 1, 1], heavy_ram: ['tell_ram', 1, 1], heavy_stomp: ['tell_stomp', 1, 1], heavy_swarm: ['tell_missiles', 0.76, 1],
};
const COCKPIT = new Set(['lock', 'lock_switch', 'missile_lock', 'missile_alert', 'alarm', 'objective_tick', 'ap_warning', 'en_depleted']);
/** Positional sounds re-voiced: id -> pitch -> [id, pitch, volume] | null (another cue covers it). */
const ROUTE = new Map([
  ['stagger', new Map([[1.2, ['barrier_down', 1, 1]]])],                                       // turret.js: the relay's screen fails
  ['impact_metal', new Map([[0.62, ['shield_hit', 0.8, 1]], [0.5, ['shield_hit', 0.66, 1]], [0.7, ['shield_hit', 1.1, 1]]])], // mantlet, broken mantlet, the CARACAL's gate shield
  ['alarm', new Map([[0.55, null], [0.6, null], [1.2, null]])],                                // BULWARK intro / phase 2, limiter release: they have their own stingers
]);
for (const k in TELL_SFX) {
  const [id, pitch] = TELL_SFX[k], to = TELL_OF[k];
  if (!to) continue;
  if (!ROUTE.has(id)) ROUTE.set(id, new Map());
  ROUTE.get(id).set(pitch, to);
}
const KILLED = { mt: 'walker_down', drone: 'drone_down', turret: 'relay_down', relay: 'relay_down' };
/** How each rig sounds from inside: jet and servo pitch, footfall [pitch, volume], boost level. */
export const RIG_VOICE = {
  ironwake: { jet: 1, servo: 1, step: [1, 1], boost: 1, under: 0 },
  nightjar: { jet: 1.14, servo: 1.22, step: [1.16, 0.82], boost: 0.94, under: 0 },
  caracal: { jet: 0.86, servo: 0.8, step: [0.8, 1.15], boost: 1.08, under: 0.3 },   // under: a siege-weight layer below the step
};
const ACT_HIT = { mt_squad: 'act_title', relays: 'act_title_g' }; // the act card's hit, tuned to the key of the cue it opens (D, G)
const HEAVY_HIT = 0.5;             // s: the horns enter in heavy_intro (recipes.py)
const RAY_OPTS = { ground: true }; // terrain occludes too

export default function audioSystem(game) {
  let ctx = null, E = null;
  const rng = makeRng(0x5EED);
  const jt = makeJetTargets(), bjt = makeJetTargets();
  const clangPos = { x: 0, y: 0, z: 0 };
  // scratch (allocation-free per frame / per play)
  const losHit = makeHit();
  const losO = { x: 0, y: 0, z: 0 }, losD = { x: 0, y: 0, z: 0 }, whizP = { x: 0, y: 0, z: 0 };
  const po = { pos: null, volume: undefined, pitch: undefined, occl: 0 }; // play() opts copy (callers reuse theirs)
  const pRec = new Map(); // projectile pool item -> {x,y,z, ox,oz, done} (created once per pool item)
  const nearR = new Array(MIXER.rockets).fill(null), nearRD = new Float32Array(MIXER.rockets);
  let occlSlot = 0;
  const mview = { mode: 'idle', speedH: 0, vy: 0, abCharging: false, abCharge: 0, skid: 0 }; // reused motor view
  let st = null;
  let visHandler = null, resumeOnShow = false;
  const FLAT = { volume: 1, pitch: 1 };   // reused opts of non-spatial plays
  const at3 = { x: 0, y: 0, z: 0 };
  let siren = null, engine = null, melt = null, lazyBusy = '';
  const shellSeen = new Map();            // heavy shell slot -> true while its whistle is scheduled
  const decoding = new Map(); // sample id -> decode promise (radio lines may arrive mid-decode)
  let radioToken = 0;

  function motorView(m) {
    mview.mode = m.mode; mview.speedH = m.speedH; mview.vy = m.vel ? m.vel.y : 0;
    mview.abCharging = !!m.abCharging; mview.abCharge = m.abCharge || 0; mview.skid = m.skid || 0;
    return mview;
  }
  function resetState() {
    st = {
      lastAimYaw: null, slew: 0, stepIdx: null, lastMode: 'idle', missileNext: 0, lockCount: 0, apNext: 0, bossOccl: 0,
      activity: -99, stage: 'mt_squad', ended: false, endT: 0, boss: null, heavy: null, rifleT: 0, rotaryT: ctx ? ctx.currentTime : 0, sirenEnd: 0, clangNext: ctx ? ctx.currentTime + 3 : 0, paused: false,
      thrustMode: '', thrustT: 0, hushEnd: 0, bigStage: false, voiceFrom: 0, dryR: false, enNext: 0, enLast: 1, magWas: 1, hitOf: null, hitKind: 0,
    };
  }
  resetState();
  const running = () => !!ctx && ctx.state === 'running';

  // ---------------------------------------------------------------- per-frame drivers
  function desiredMusic(now) {
    const s = game.state;
    if (s === 'title' || s === 'boot') return 'title';
    if (s === 'briefing') return 'briefing';
    if (st.ended || s === 'results') return now - st.endT > AUDIO_GAME.aftermathAfter ? 'aftermath' : 'silent';
    const busy = game.rawTime - st.activity < AUDIO_GAME.activityHold;
    const stage = game.mission && game.mission.logic && game.mission.logic.current ? game.mission.logic.current.id : st.stage;
    if (stage === 'boss' || stage === 'heavy') return 'boss';
    if (stage === 'relays') return busy ? 'combat2' : 'explore2';
    return busy ? 'combat' : 'explore';
  }

  /** Crossfade the score to the state the game is in (frame + every relevant event). */
  function syncMusic() {
    if (!E) return;
    const want = desiredMusic(ctx.currentTime);
    if (want !== E.music.state) E.music.setState(want, AUDIO_GAME.musicFade[want] || 2);
  }

  const THRUST = { boost: 1, hover: 1, ab: 1 }, MELT_ON = { volume: 1, fade: 0.05 };
  function silence(x) { x.roar = x.hiss = x.turb = x.whine = x.wind = x.rumble = 0; return x; }

  function updatePlayer(now, realDt) {
    const p = game.player;
    if (!(game.state === 'playing' && p && p.alive && p.motor)) {
      E.jet.set(silence(jt), now, game.state === 'paused' ? 0.05 : 0.25);
      E.servo.set(0, 0, now);
      st.stepIdx = null;
      return;
    }
    const m = p.motor;
    const V = RIG_VOICE[p.rigId] || RIG_VOICE.ironwake, B = AUDIO_GAME.boostSettle;
    jetTargets(motorView(m), jt);
    // the ignition is the event; steady thrust steps back and leaves its octave to the fight
    if (m.mode !== st.thrustMode) { if (!(THRUST[m.mode] && THRUST[st.thrustMode])) st.thrustT = now; st.thrustMode = m.mode; }
    const k = V.boost * (THRUST[m.mode] ? 1 - (1 - B.to) * Math.min(1, Math.max(0, (now - st.thrustT - B.from) / B.over)) : 1);
    jt.roar *= k; jt.boost *= k; jt.burn *= k; jt.hiss *= k; jt.turb *= k; jt.wind *= k;
    jt.turbF *= V.jet; jt.whineF *= V.jet; jt.rate *= V.jet;
    E.jet.set(jt, now, m.mode === 'qb' ? 0.03 : 0.08);
    // servo whine from the aim slew rate (rad/s), plus a little while walking
    const ctl = p.controller;
    if (ctl && typeof ctl.aimYaw === 'number') {
      if (st.lastAimYaw !== null && realDt > 0) {
        let d = ctl.aimYaw - st.lastAimYaw;
        d = Math.atan2(Math.sin(d), Math.cos(d));
        const w = Math.min(8, Math.abs(d) / Math.max(1 / 240, realDt));
        st.slew += (w - st.slew) * Math.min(1, realDt * 12);
      }
      st.lastAimYaw = ctl.aimYaw;
    }
    const walk = m.mode === 'walk' ? 0.35 : 0;
    E.servo.set(Math.min(1, st.slew / 3.5 + walk), Math.min(1, st.slew / 6 + walk * 0.4), now, V.servo);
    // footfalls: a foot plants every half walk cycle (rigmotion phase); fallback by speed
    const mo = p.rig && p.rig.motion;
    if (m.mode === 'walk' && m.grounded !== false) {
      const ph = mo && typeof mo.walkPhase === 'number' ? mo.walkPhase : game.rawTime * (m.speedH || 0) * 0.9;
      const idx = Math.floor(ph / Math.PI);
      if (st.stepIdx !== null && idx !== st.stepIdx) {
        po.pos = p.pos; po.occl = 0; po.pitch = V.step[0]; po.volume = V.step[1] * (0.65 + 0.35 * Math.min(1, (mo && mo.walkAmt) || 1));
        // standing on a structure (container stacks, gantry decks, the carrier) = steel, else slab
        E.play(p.pos.y > AUDIO_GAME.steelAbove ? 'footstep_steel' : 'footstep', po);
        if (V.under) { po.volume *= V.under; po.pitch = 1.3; E.play('heavy_stomp', po); }
      }
      st.stepIdx = idx;
    } else st.stepIdx = null;
    if (m.mode === 'boost' && (st.lastMode === 'walk' || st.lastMode === 'idle')) { po.pos = p.pos; po.occl = 0; po.volume = po.pitch = undefined; E.play('boost_ignite', po); }
    st.lastMode = m.mode;
    updateMachine(now, p, m);
  }
  /** Small state cues of the player's own machine: dead trigger, low magazine, energy nearly gone, standing in slag. */
  function updateMachine(now, p, m) {
    const s = p.loadout && p.loadout.slots && p.loadout.slots.R, tr = p.controller && p.controller.triggers;
    if (s && tr) {
      if (tr.R && !st.dryR && s.mag <= 0) flat('dry_fire', 1);
      st.dryR = !!tr.R;
      const f = s.magSize ? s.mag / s.magSize : 1;
      if (f > 0 && f <= AUDIO_GAME.magLow && st.magWas > AUDIO_GAME.magLow) flat('dry_fire', 0.7, 1.5);
      st.magWas = f;
    }
    const en = m.en;
    if (en && typeof en.frac === 'number') {
      const f = en.frac;
      if (f > 0 && f < AUDIO_GAME.enLow.frac && f < st.enLast && now >= st.enNext) { flat('en_low', 1); st.enNext = now + AUDIO_GAME.enLow.every; }
      st.enLast = f;
    }
    const H = game.hazards, c = H && H.meltContact ? H.meltContact(p) : 0;
    if (c > 0 && !melt) melt = E.loop('melt_loop', MELT_ON);
    else if (!(c > 0) && melt) { melt.stop(0.12); melt = null; }
  }

  // ---------------------------------------------------------------- occlusion
  /** 1 if static geometry blocks the camera -> p line (past AUDIO_GAME.occlusion.from), else 0. */
  function occlusionAt(p, d) {
    const O = AUDIO_GAME.occlusion;
    if (!game.physics || d < O.from) return 0;
    losO.x = E.lx; losO.y = E.ly; losO.z = E.lz;
    const dx = p.x - E.lx, dy = p.y + O.lift - E.ly, dz = p.z - E.lz;
    const len = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
    losD.x = dx / len; losD.y = dy / len; losD.z = dz / len;
    return game.physics.raycast(losO, losD, Math.max(0, len - O.stop), losHit, RAY_OPTS) ? 1 : 0;
  }
  /** play() with line-of-sight occlusion; never mutates the caller's (often reused) opts. */
  function playAt(id, opts) {
    if (!opts || !opts.pos) return E.play(id, opts);
    po.pos = opts.pos; po.volume = opts.volume; po.pitch = opts.pitch;
    let soft = 1;
    const R = ROUTE.get(id), to = R && R.get(opts.pitch);
    if (to) {
      id = to[0]; po.pitch = to[1]; po.volume = to[2];
      if (id === 'tell_blade' && !(st.boss && st.boss.alive)) id = 'tell_leader';   // mt.js: the squad leader's ram
      if (id !== 'shield_hit') soft = 0.4;          // a warning is worth hearing round a corner
    } else if (to === null) return false;
    else if (COCKPIT.has(id)) { id = 'tell_walker'; po.pitch = 0.8; po.volume = 1; soft = 0.4; }
    po.occl = occlusionAt(opts.pos, E.dist(opts.pos)) * soft;
    return E.play(id, po);
  }
  /** Distance + occlusion low-pass for a looping 3D emitter (occlusion re-tested round-robin). */
  function emitterLP(slot, p, now, test) {
    const d = E.dist(p);
    if (test) slot.occl = occlusionAt(p, d);
    slot.lp.frequency.setTargetAtTime(airCutoff(d, slot.occl || 0), now, 0.12);
  }

  // ---------------------------------------------------------------- bullet impacts
  function onImpact(e) {
    if (!running() || game.state !== 'playing') return;
    const d = e.def;
    if (!d || d.splashRadius) return;               // explosions are played by projectiles.js
    const pt = e.point, energy = d.projectile === 'energy';
    if (e.actor) {
      const onPlayer = e.actor === game.player;      // damage_taken already plays (player.js)
      const kind = st.hitOf === e.actor ? st.hitKind : 0; st.hitOf = null;   // 1 = a shield ate it, 2 = weak spot / staggered
      po.pos = pt; po.occl = 0; po.volume = onPlayer ? 0.55 : 1; po.pitch = energy && !kind ? 0.62 : undefined;
      E.play(kind === 1 ? 'shield_hit' : kind === 2 ? 'weak_hit' : 'impact_metal', po);
    } else {
      po.pos = pt; po.volume = 0.9; po.pitch = energy ? 1.35 : undefined;
      po.occl = occlusionAt(pt, E.dist(pt));
      E.play('impact_ground', po);
      if (!energy && pt.y > 1.5 && rng() < AUDIO_GAME.ricochetChance) { po.volume = 1; po.pitch = undefined; E.play('ricochet', po); }
    }
  }

  // ---------------------------------------------------------------- projectile scan
  // One pass over the live projectile pool per frame (allocation-free after warm-up):
  //  * enemy rounds crossing the plane through the player's chest within AUDIO_GAME.whiz.radius
  //    -> 'whiz' at the crossing point (supersonic snap + air tear)
  //  * the nearest missiles in flight -> pooled rocket emitters with Doppler
  function scanProjectiles(now) {
    const pr = game.projectiles, R = E.rockets, NR = R.length;
    for (let i = 0; i < NR; i++) { nearR[i] = null; nearRD[i] = 1e9; }
    const list = pr && pr.activeList && game.state === 'playing' ? pr.activeList() : null;
    const n = list ? pr.activeCount() : 0;
    const pl = game.player;
    const cx = pl ? pl.pos.x : 0, cy = pl ? pl.pos.y + (pl.aimHeight || 5) * 0.8 : 0, cz = pl ? pl.pos.z : 0;
    const W = AUDIO_GAME.whiz;
    for (let k = 0; k < n; k++) {
      const p = list[k];
      if (p.kind === 'missile') {
        const d = E.dist(p.pos);
        if (d < MIXER.rocketRange && d < nearRD[NR - 1]) {
          let j = NR - 1;
          while (j > 0 && nearRD[j - 1] > d) { nearRD[j] = nearRD[j - 1]; nearR[j] = nearR[j - 1]; j--; }
          nearRD[j] = d; nearR[j] = p;
        }
        continue;
      }
      if (!pl || !pl.alive || p.team === 'player' || (p.kind !== 'bullet' && p.kind !== 'energy')) continue;
      let r = pRec.get(p);
      if (!r) pRec.set(p, r = { x: 0, y: 0, z: 0, ox: NaN, oz: NaN, done: false }); // once per pool item
      if (r.ox !== p.origin.x || r.oz !== p.origin.z) { // a new life of this pool item
        r.ox = p.origin.x; r.oz = p.origin.z; r.done = false;
        r.x = p.origin.x; r.y = p.origin.y; r.z = p.origin.z;
      }
      if (!r.done) {
        const vx = p.vel.x, vy = p.vel.y, vz = p.vel.z, vl = Math.sqrt(vx * vx + vy * vy + vz * vz) || 1;
        const a0 = ((r.x - cx) * vx + (r.y - cy) * vy + (r.z - cz) * vz) / vl;
        const a1 = ((p.pos.x - cx) * vx + (p.pos.y - cy) * vy + (p.pos.z - cz) * vz) / vl;
        if (a0 < 0 && a1 >= 0) { // crossed the chest plane since the last frame
          const s = -a0 / (a1 - a0);
          whizP.x = r.x + (p.pos.x - r.x) * s; whizP.y = r.y + (p.pos.y - r.y) * s; whizP.z = r.z + (p.pos.z - r.z) * s;
          const dd = Math.hypot(whizP.x - cx, whizP.y - cy, whizP.z - cz);
          if (dd < W.radius && dd > W.minDist) {
            po.pos = whizP; po.occl = 0; po.volume = Math.sqrt(1 - dd / W.radius); po.pitch = p.kind === 'energy' ? 0.55 : undefined;
            E.play('whiz', po);
          }
          r.done = true;
        }
      }
      r.x = p.pos.x; r.y = p.pos.y; r.z = p.pos.z;
    }
    for (let i = 0; i < NR; i++) {
      const slot = R[i], p = nearR[i];
      if (!p) { if (slot.p) slot.rk.set(0, 1, now); slot.p = null; continue; }
      const jump = slot.p !== p;
      slot.p = p;
      AudioEngine.setPos(slot.pan, p.pos.x, p.pos.y, p.pos.z, jump ? null : now, 0.02);
      slot.rk.set(p.team === 'player' ? 0.8 : 1, dopplerRatio(p.pos.x, p.pos.y, p.pos.z, p.vel.x, p.vel.y, p.vel.z, E.lx, E.ly, E.lz), now);
      emitterLP(slot, p.pos, now, false);
    }
  }

  function updateBoss(now) {
    const b = st.boss;
    if (!(b && b.alive && b.motor && game.state === 'playing')) { E.bossJet.set(silence(bjt), now, 0.2); return; }
    jetTargets(motorView(b.motor), bjt);
    bjt.wind = 0;
    // Doppler on the rival rig's boosters (QB / AB passes), plus air absorption + occlusion
    const v = b.vel || b.motor.vel;
    if (v) {
      const lo = AUDIO_GAME.bossDoppler[0], hi = AUDIO_GAME.bossDoppler[1];
      const k = Math.min(hi, Math.max(lo, dopplerRatio(b.pos.x, b.pos.y, b.pos.z, v.x, v.y, v.z, E.lx, E.ly, E.lz)));
      bjt.turbF *= k; bjt.whineF *= k; bjt.roarCut *= k;
    }
    E.bossJet.set(bjt, now, 0.08);
    AudioEngine.setPos(E.bossPan, b.pos.x, b.pos.y + 5, b.pos.z, now);
    E.bossLP.frequency.setTargetAtTime(airCutoff(E.dist(b.pos), st.bossOccl), now, 0.12);
  }

  // nearest-N enemy machinery loops + walker footfalls (allocation-free selection)
  const MIXER_EMIT_RANGE = MIXER.emitRange;
  const near = new Array(MIXER.emitters).fill(null), nearD = new Float32Array(MIXER.emitters);
  const stride = new WeakMap(); // enemy -> {acc: metres walked since the last footfall}
  function updateEnemies(now, realDt) {
    const list = game.enemies && game.enemies.list;
    const N = E.emitters.length;
    for (let i = 0; i < N; i++) { near[i] = null; nearD[i] = 1e9; }
    if (list && game.state === 'playing') {
      for (let k = 0; k < list.length; k++) {
        const e = list[k];
        if (!e.alive || e.type === 'boss' || !e.pos) continue;
        const d = E.dist(e.pos);
        if (d > MIXER_EMIT_RANGE) continue;
        if (d < nearD[N - 1]) {
          let j = N - 1;
          while (j > 0 && nearD[j - 1] > d) { nearD[j] = nearD[j - 1]; near[j] = near[j - 1]; j--; }
          nearD[j] = d; near[j] = e;
        }
        // walker footfalls (5 m walkers: lighter, quicker steps than the rig)
        if (e.type === 'mt' && e.vel) {
          let w = stride.get(e);
          if (!w) stride.set(e, w = { acc: 0 }); // once per walker, updated in place
          const sp = Math.hypot(e.vel.x, e.vel.z);
          w.acc += sp * realDt;
          if (w.acc > 3.2) { w.acc = 0; if (sp > 2 && d < 90) { po.pos = e.pos; po.pitch = 1.35; po.volume = 0.6; po.occl = occlusionAt(e.pos, d); E.play('footstep', po); } }
        }
      }
    }
    for (let i = 0; i < N; i++) {
      const slot = E.emitters[i], e = near[i];
      if (!e) { slot.em.set(null, 0, 0, now); slot.actor = null; continue; }
      const jump = slot.actor !== e;
      slot.actor = e;
      AudioEngine.setPos(slot.pan, e.pos.x, e.pos.y + (e.type === 'drone' ? 0 : 3), e.pos.z, jump ? null : now);
      emitterLP(slot, e.pos, now, jump || occlSlot % N === i);
      const sp = e.vel ? Math.hypot(e.vel.x, e.vel.y, e.vel.z) : 0;
      slot.em.set(e.type === 'drone' || e.type === 'mt' || e.type === 'turret' ? e.type : null, e.type === 'mt' ? Math.min(1, 0.45 + sp / 25) : 1, sp, now);
    }
  }

  function updateAlerts(now) {
    if (game.state !== 'playing') return;
    const pr = game.projectiles;
    const inc = pr ? pr.incomingMissiles || 0 : 0;
    if (inc > 0 && now >= st.missileNext && game.player && game.player.alive) { E.play('missile_alert'); st.missileNext = now + AUDIO_GAME.missileAlertEvery * (inc > 2 ? 0.75 : 1); }
    const lk = game.lockon;
    const n = lk && lk.missileLocks ? lk.missileLocks.length : 0;
    if (n > st.lockCount) E.play('missile_lock');
    st.lockCount = n;
    const p = game.player;
    if (p && p.alive && p.apMax && p.ap / p.apMax < AUDIO_GAME.lowAp.frac && now >= st.apNext) {
      E.play('ap_warning'); st.apNext = now + AUDIO_GAME.lowAp.every;
    }
  }

  function updateAmbience(now) {
    const s = game.state;
    if ((s !== 'playing' && s !== 'title' && s !== 'briefing') || now < st.clangNext || !game.camera) return;
    const [a, b] = AUDIO_GAME.clangEvery;
    st.clangNext = now + a + rng() * (b - a);
    const e = game.camera.matrixWorld.elements;
    const ang = rng() * Math.PI * 2, d = 160 + rng() * 220;
    clangPos.x = e[12] + Math.cos(ang) * d; clangPos.y = 20 + rng() * 40; clangPos.z = e[14] + Math.sin(ang) * d;
    po.pos = clangPos; po.volume = 0.8; po.pitch = undefined; po.occl = 0;
    E.play('distant_clang', po);
  }

  // ---------------------------------------------------------------- acts, weather, the BULWARK
  /** Non-spatial one-shot with reused options. */
  function flat(id, volume = 1, pitch = 1, at) { FLAT.volume = volume; FLAT.pitch = pitch; return E.play(id, FLAT, at); }
  /** Fill the reused opts for a 3D one-shot at p (with occlusion). */
  function spot(p, volume, pitch) {
    at3.x = p.x; at3.y = p.y; at3.z = p.z;
    po.pos = at3; po.volume = volume; po.pitch = pitch; po.occl = occlusionAt(at3, E.dist(at3));
  }
  /** Shell whistle that ends exactly at impact time `at`. */
  function whistle(p, at) {
    const now = ctx.currentTime, W = AUDIO_GAME.mortar.whistle;
    spot(p, 1, Math.min(1.5, Math.max(1, W / Math.max(0.5, at - now)))); po.occl = 0;
    E.play('mortar_whistle', po, Math.max(now, at - W / po.pitch));
  }
  /** Ambience bed of the current mood; the bed is decoded on demand and the old one dropped. */
  function updateMood() {
    const name = (game.env && game.env.mood) || 'dusk', M = MOOD_AMB[name];
    if (!M || E.mood === name) return;
    if (E.setMood(name, E.mood ? 4 : 1.5)) { for (const id of LAZY) if (id !== M.loop) E.sets.delete(id); return; }
    if (lazyBusy === M.loop) return;
    lazyBusy = M.loop;                    // one attempt per change; the synth ambience keeps playing on failure
    decodeSet(M.loop);
  }
  function updateActs(now) {
    const playing = game.state === 'playing';
    // canyon answer once a burst stops
    if (st.rifleT && now - st.rifleT > AUDIO_GAME.tails.rifle) { st.rifleT = 0; if (playing) flat('rifle_tail', 1); }
    // BULWARK: engine loop, rotary wind-down, whistles of the mortar rounds in flight
    const h = st.heavy, on = !!(playing && h && h.alive && h.pos);
    if (on) {
      const d = E.dist(h.pos), v = h.vel ? Math.hypot(h.vel.x, h.vel.z) : 0;
      if (!engine) { spot(h.pos, 0, 1); engine = E.loop('heavy_engine', po); }
      if (engine) { LOOP_SET.volume = 0.7 + Math.min(0.5, v / 30); LOOP_SET.pitch = 0.92 + Math.min(0.4, v / 45); LOOP_SET.pos = h.pos; if (occlSlot % 8 === 3) LOOP_SET.occl = occlusionAt(h.pos, d); engine.set(LOOP_SET); }
      const n = E.lastPlay.get('heavy_rotary') || 0;
      if (n > st.rotaryT && now - n > AUDIO_GAME.tails.rotary) { st.rotaryT = n; spot(h.pos, 1, 1); E.play('rotary_tail', po); }
      if (Array.isArray(h.shells)) for (const s of h.shells) {
        if (!s.on) shellSeen.delete(s);
        else if (!shellSeen.has(s)) { shellSeen.set(s, true); at3.x = s.x; at3.y = s.y; at3.z = s.z; whistle(at3, now + AUDIO_GAME.mortar.flight - (s.t || 0)); }
      }
    } else if (engine) { engine.stop(0.3); engine = null; shellSeen.clear(); }
    // port siren while the grid dies
    const wantSiren = playing && now < st.sirenEnd;
    if (st.hushEnd && now > st.hushEnd) unhush(0.4);
    if (wantSiren && !siren) siren = E.loop('siren', SIREN_ON);
    else if (!wantSiren && siren) { siren.stop(1.6); siren = null; }
  }
  /** Hold the breath: beds, guns and music sink until the entrance (or `sec` s). */
  function hush(sec, level = AUDIO_GAME.hush.level) { E.setHush(level, AUDIO_GAME.hush.down); st.hushEnd = ctx.currentTime + sec; }
  function unhush(tau) { if (st.hushEnd) { st.hushEnd = 0; E.setHush(1, tau); } }
  /** The score cut to a climax (or to phase 2): the impact that carries it. H = where the hit lies in the sample (recipes.py). */
  function onCut(t, limiter) {
    if (!running()) return;
    if (limiter) flat('limiter', 1, 1, Math.max(ctx.currentTime, t - 1.55));
    else flat('cut_hit', 1, 1, Math.max(ctx.currentTime, t - 0.55));
  }
  const LOOP_SET = { volume: 1, pitch: 1, pos: null, occl: 0 }, SIREN_ON = { volume: AUDIO_GAME.siren.level, fade: 2 };

  // ---------------------------------------------------------------- rendered samples
  /** Fetch + decode every variant of one rendered id; resolves true when the set is playable. */
  async function decodeSet(id) {
    const one = async (k) => {
      try {
        const raw = await game.assets.arrayBuffer(`sfx_${id}_${k}`);
        return raw && ctx ? await ctx.decodeAudioData(raw.slice(0)) : null;
      } catch (e) { console.warn(`[audio] decode failed for ${id}_${k}; synth fallback.`, e && e.message); return null; }
    };
    const list = (await Promise.all(Array.from({ length: SFX_TABLE[id].n }, (_, k) => one(k + 1)))).filter(Boolean);
    if (!E || !list.length) return false;
    E.addSet(id, list);
    return true;
  }
  /** Decode everything (a few in parallel, most urgent first); returns the set of ids that failed. */
  async function decodeAll() {
    const man = (game.assets && game.assets.manifest) || {};
    const q = DECODE_FIRST.concat(Object.keys(SFX_TABLE).filter((id) => !DECODE_FIRST.includes(id) && !LAZY.has(id))).filter((id) => SFX_TABLE[id]);
    const failed = new Set();
    const work = async () => { for (let id; (id = q.shift());) if (!man[`sfx_${id}_1`] || !(await decodeSet(id))) failed.add(id); };
    await Promise.all(Array.from({ length: AUDIO_GAME.decodeParallel }, work));
    return failed;
  }

  // ---------------------------------------------------------------- comm voice-over
  /** VO_TABLE key for a radio request (see radio() in the header), or null. */
  function voKey(line) {
    if (line && typeof line === 'object') line = line.en;
    if (typeof line === 'string') return VO_TABLE[line] ? line : voByText(line);
    if (game.state === 'briefing') return VO_TABLE.brief ? 'brief' : null;
    const root = game.hud && game.hud.root;
    const el = root && root.querySelector ? root.querySelector('.rd-en') : null;
    return el ? voByText(el.textContent) : null;
  }
  function transmit(seconds, key) {
    const id = key ? VO_TABLE[key].id : null;
    const buf = id ? E.samples.get(id) || null : null;
    E.radio(seconds * 0.85, st.voiceFrom > ctx.currentTime ? st.voiceFrom : undefined, buf, key === 'brief' ? COMM_BRIEF : undefined);
  }

  // ---------------------------------------------------------------- system
  const api = {
    name: 'audio',
    order: 950,
    get unlocked() { return running(); },
    init(g) {
      g.audio = api;
      g.events.on('game:state', (e) => {
        st.paused = e.to === 'paused';
        if (!E) return;
        E.setPaused(st.paused);
        // the briefing intel belongs to the briefing screen; title / menus end any transmission
        if (e.from === 'briefing' || e.to === 'title' || e.to === 'briefing') { radioToken++; E.cutRadio(); }
        syncMusic();
      });
      g.events.on('session:start', () => resetState());
      g.events.on('mission:stage', (e) => {
        st.stage = e.def.id; st.activity = game.rawTime; syncMusic();
        if (!running()) return;
        st.bigStage = e.def.id === 'heavy' || e.def.id === 'boss';
        if (e.stage > 0) hush(st.bigStage ? AUDIO_GAME.hush.max : AUDIO_GAME.hush.maxAct);
        if (e.stage > 0 && e.checkpoint) flat('checkpoint', 1, 1, ctx.currentTime + 2.4);
      });
      g.events.on('mission:complete', () => {
        st.ended = true; st.endT = ctx ? ctx.currentTime : 0;
        if (running()) { unhush(0.05); st.voiceFrom = st.endT + AUDIO_GAME.voiceAfter.win; } // blast, breath, victory cue, then LEDGER
      });
      g.events.on('mission:failed', () => {
        st.ended = true; st.endT = ctx ? ctx.currentTime : 0;
        if (running()) st.voiceFrom = st.endT + AUDIO_GAME.voiceAfter.loss;
      });
      g.events.on('weapon:fired', (e) => {
        st.activity = game.rawTime;
        if (!running() || e.owner !== game.player) return;
        if (e.weapon === 'cannon_heavy') flat('cannon_tail', 1);
        else if (e.weapon === 'rifle_ar') st.rifleT = ctx.currentTime;
      });
      g.events.on('actor:hit', (e) => {
        st.activity = game.rawTime;
        const h = e.hit, r = e.result, t = e.target;
        if (!h || !r || !h.direct) return;
        st.hitOf = t;                                   // read by the 'projectile:impact' that follows in the same call
        st.hitKind = r.damage < h.damage * 0.6 ? 1 : t.weakHit === true || (r.wasStaggered && t !== game.player) ? 2 : 0;
      });
      g.events.on('player:resupply', () => { if (running()) { E.cut('repair'); flat('resupply', 1); } });
      g.events.on('enemy:spawned', (e) => { if (e && e.type === 'boss') st.boss = e.enemy; else if (e && e.type === 'heavy') st.heavy = e.enemy; });
      g.events.on('mission:act', (e) => {
        if (!running()) return;
        const now = ctx.currentTime;
        if (!st.bigStage) unhush(0.03);
        st.voiceFrom = now + (e.id === 'mt_squad' || e.id === 'relays' ? STAGE_PRE + AUDIO_GAME.voiceAfter.act : 0);
        // its hit lands on STAGE_PRE = the score's downbeat; the BULWARK and the ace bring their own stinger
        if (e.id !== 'heavy' && e.id !== 'boss') { flat(ACT_HIT[e.id] || 'act_title', 1, 1, now); E.music.jump(0, now + STAGE_PRE + 0.004); }
        if (e.id === 'heavy') st.sirenEnd = now + AUDIO_GAME.siren.hold;
      });
      g.events.on('mission:relay-down', (e) => {
        if (!running()) return;
        const now = ctx.currentTime;
        flat('power_down', 1, 1, now + 0.35);
        if (e.pos) { spot(e.pos, 1, 1); E.play('steel_collapse', po, now + 0.9); }
      });
      g.events.on('env:lightning', (e) => {
        if (!running()) return;
        const T = AUDIO_GAME.thunder, near = e.distance < T.nearBelow;
        const s = Math.min(1, 0.35 + 0.65 * (e.strength || 0));
        flat(near ? 'thunder_near' : 'thunder_far', s, 1, ctx.currentTime + Math.min(T.max, e.distance / 343));
      });
      g.events.on('hazard:warn', (e) => {
        if (!running() || !e.pos) return;
        const sec = e.seconds || 1.4, now = ctx.currentTime;
        if (e.kind === 'mortar') whistle(e.pos, now + sec);
        else if (e.kind === 'melt') return;           // standing in it: the sizzle loop says so (updateMachine)
        else { spot(e.pos, 1, Math.min(1.25, Math.max(0.7, 1.35 / sec))); E.play('slag_warn', po, now); }
      });
      g.events.on('hazard:erupt', (e) => {
        if (!running() || !e.pos) return;
        spot(e.pos, 1, 1); E.play(e.kind === 'mortar' ? 'explosion_large' : 'slag_erupt', po);
      });
      g.events.on('heavy:intro', (e) => {
        if (e.enemy) st.heavy = e.enemy;
        // the BULWARK's horns (HEAVY_HIT s into heavy_intro, tuned to C - Db - G) are the downbeat of act 3
        if (running()) { unhush(0.03); st.stage = 'heavy'; E.music.jump(0, ctx.currentTime + HEAVY_HIT + 0.004, 'act3'); }
      });
      g.events.on('heavy:shield-break', (e) => { if (running() && e.enemy) { spot(e.enemy.pos, 1, 1); E.play('shield_break', po); } });
      g.events.on('heavy:phase', (e) => { if (running() && e.enemy) { spot(e.enemy.pos, 0.8, 1.1); E.play('steel_collapse', po); } });
      g.events.on('boss:intro', (e) => {
        if (e && e.boss) st.boss = e.boss;
        // the boss stinger's hit (0.85 s) is the downbeat of section C (half-time drop, then the build)
        if (running()) { unhush(0.03); const now = ctx.currentTime; E.play('boss_stinger', null, now); E.music.jump(2, now + 0.85 + 0.004, 'act4'); }
      });
      g.events.on('weapon:reloaded', (e) => { if (running() && e.owner === game.player && game.player) { po.pos = game.player.pos; po.volume = po.pitch = undefined; po.occl = 0; E.play('reload', po); } });
      g.events.on('actor:killed', (e) => {
        if (!running()) return;
        if (e.actor === game.player) {                  // power gone: the world falls away behind the wreck
          flat('player_down', 1); hush(AUDIO_GAME.hush.max, 0.18);
          if (melt) { melt.stop(0.2); melt = null; }
          return;
        }
        if (e.team !== 'enemy') return;
        if (e.by === game.player) E.play('kill_confirm');
        const id = KILLED[e.type], a = e.actor, sp = game.mission && game.mission.spawner;
        if (id && a && a.pos) { spot(a.pos, 1, 1); E.play(id, po); }
        if (sp && sp.spotter && sp.spotter === a) flat('objective', 0.8, 1.26, ctx.currentTime + 0.35);   // the shelling stops
        if (e.type === 'boss') flat('boss_death', 1);
      });
      g.events.on('projectile:impact', onImpact);
      visHandler = () => {
        if (!ctx) return;
        if (document.hidden) { resumeOnShow = ctx.state === 'running'; if (resumeOnShow) ctx.suspend(); }
        else if (resumeOnShow) ctx.resume();
      };
      document.addEventListener('visibilitychange', visHandler);
    },
    reset() {
      resetState();
      shellSeen.clear();
      if (E) { E.stopAll(10); E.cutRadio(); } // keep the stingers, cut everything else on restart
      if (engine) { engine.stop(0.05); engine = null; }
      if (siren) { siren.stop(0.3); siren = null; }
      if (melt) { melt.stop(0.05); melt = null; }
      if (E) E.setHush(1, 0.05);
      radioToken++;
    },
    unlock() {
      try {
        if (!ctx) {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (!AC) return;
          ctx = new AC({ latencyHint: 'interactive' });
          E = new AudioEngine(ctx);
          if ('onCut' in E.music) E.music.onCut = onCut;
          if (E.music.bind) E.music.bind(game); // recorded score: assets + act / boss phase (score.js)
          st.clangNext = ctx.currentTime + 3;
          syncMusic();
          const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
          // rendered samples first; the synth bank is only rendered for ids whose samples did not decode
          const yieldUi = () => new Promise((res) => setTimeout(res, 0));
          Promise.race([E.music.decided, new Promise((res) => setTimeout(res, AUDIO_GAME.musicFirst))]).then(decodeAll).then((failed) => {
            if (E && OAC) return E.renderAll(OAC, yieldUi, 3, (id) => !!SFX_TABLE[id] && !failed.has(id));
          }).catch((err) => console.warn('[audio] offline render failed; live synthesis only:', err && err.message));
          const man = game.assets && game.assets.manifest;
          if (man) for (const id in man) {
            if (!id.startsWith('sfx_')) continue;
            const sid = id.slice(4);
            if (SFX_TABLE[sid.replace(/_\d+$/, '')]) continue;  // rendered effects: decodeAll()
            decoding.set(sid, game.assets.arrayBuffer(id).then((buf) => buf && ctx.decodeAudioData(buf.slice(0)))
              .then((ab) => { if (ab && E) E.samples.set(sid, ab); })
              .catch((e) => console.warn(`[audio] decode failed for ${id}`, e))
              .finally(() => decoding.delete(sid)));
          }
        }
        if (ctx.state === 'suspended') ctx.resume();
      } catch (err) {
        console.warn('[audio] unavailable:', err && err.message);
      }
    },
    play(id, opts) {
      if (!running()) return;
      // the outcome belongs to the score's own cue; without it the hit lands after the kill's detonation
      if (id === 'mission_complete' || id === 'mission_failed') {
        if (!E.music.table || E.music.synth) flat(id, 1, 1, ctx.currentTime + (id === 'mission_complete' ? 1.1 : 0));
        return;
      }
      if (id === 'alarm' && opts && opts.pos && opts.pitch === 1.2) {   // boss.js: limiter released; the score answers with onCut()
        if (!E.music.table || E.music.synth) flat('limiter', 1); else E.music.tick();
        return;
      }
      playAt(id, opts);
    },
    loop(id, opts) { return (running() && E.loop(id, opts)) || { set() {}, stop() {} }; },
    radio(seconds = 3, line) {
      if (!running()) return;
      const key = voKey(line);
      const id = key ? VO_TABLE[key].id : null;
      const tok = ++radioToken;
      if (id && !E.samples.has(id) && decoding.has(id)) {
        // first gesture -> briefing opens within milliseconds of unlock(): wait for the decode
        const st0 = game.state;
        Promise.race([decoding.get(id), new Promise((res) => setTimeout(res, VO_WAIT_MS))])
          .then(() => { if (tok === radioToken && E && running() && game.state === st0) transmit(seconds, key); });
        return;
      }
      transmit(seconds, key);
    },
    /** Seconds the subtitle has to stand: the recording plus the wait for an act hit still ringing. */
    voDuration(line) { const k = voKey(line); return k ? VO_TABLE[k].dur + (running() ? Math.max(0, st.voiceFrom - ctx.currentTime) : 0) : 0; },
    level() { return E ? E.level() : 0; },
    setVolume(v) { if (E) E.setVolume(v); },
    setMusicVolume(v) { if (E) E.setMusicVolume(v); },
    /** (UI lane, OPTIONS) 'sfx' | 'voice' user volume 0..1. */
    setBusVolume(kind, v) { if (E && E.setBusVolume) E.setBusVolume(kind, v); },
    setListener() { if (E && game.camera) E.setListenerMatrix(game.camera.matrixWorld.elements); },
    stopAll() { if (E) E.stopAll(); },
    debug() { return E ? E.debug() : { state: 'locked', voices: 0, bank: 0, musicLayers: 0 }; },

    frame(alpha, realDt) {
      if (!running()) return;
      const now = ctx.currentTime;
      // the camera system placed the camera this frame but the renderer refreshes matrixWorld
      // only after every system's frame(): refresh it so the listener is not a frame late
      if (game.camera) { game.camera.updateMatrixWorld(); E.setListenerMatrix(game.camera.matrixWorld.elements); }
      const pl = game.player;
      E.own.on = !!(pl && game.state === 'playing');
      if (E.own.on) { E.own.x = pl.pos.x; E.own.y = pl.pos.y + 4; E.own.z = pl.pos.z; }
      updatePlayer(now, realDt || 1 / 60);
      occlSlot++;
      if (st.boss && st.boss.alive && occlSlot % 8 === 0) st.bossOccl = occlusionAt(st.boss.pos, E.dist(st.boss.pos));
      updateBoss(now);
      updateEnemies(now, realDt || 1 / 60);
      scanProjectiles(now);
      updateAlerts(now);
      updateAmbience(now);
      updateMood();
      updateActs(now);
      syncMusic();
    },

    dispose() {
      if (visHandler) document.removeEventListener('visibilitychange', visHandler);
      if (E) E.dispose();
      if (ctx) ctx.close();
      pRec.clear();
      ctx = null; E = null; engine = siren = melt = null; shellSeen.clear();
    },
  };
  return api;
}

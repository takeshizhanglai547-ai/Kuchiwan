// src/audio/engine.js — the mixer / voice engine behind game.audio (owner: audio designer).
//
// AudioEngine works on ANY BaseAudioContext: the live AudioContext in the game, or an
// OfflineAudioContext in tools/audio_sheet.mjs (which renders a scripted combat scene through
// the exact same mixer to show ducking, spatialisation and reverb on the contact sheet).
//
// Mix graph
//   voice -> [air-absorption LP -> Panner(equalpower, inverse)] -> bus ; send -> Convolver
//   sfx bus + booster beds + ambience -- duckWorld -- hush -- dlgW --\
//   impact bus ------------------------------- dlgI ---------------- worldSum -> dlgEQ -> pauseLP -> pre
//   reverb return ------------------------------------------------/
//   music -> EQ (sub shelf, 2.8 kHz carve only while a UI cue sounds) -> dlgM -> duckMusic -> pre
//   ui / stinger / voice (+ analyser) --------------------------------------------> pre
//   pre (headroom) -> glue compressor -> brickwall limiter -> tanh soft clip -> master -> destination
// LEVELS. The mix aims at about -19 LUFS with the top 6 dB kept for the cannon, shield breaks and kills. In combat the
// music sits about 5 LU under the world (tools/audio_mix.mjs measures it over a played mission).
// DUCKS are short (floor 0.62 for a cannon round, 0.15 s): they open a hole for the transient, not for the fight.
// Only the big set-piece blows (priority 9 up) go deeper. A duck scales with what reaches the listener.
// DIALOGUE has its own gain stages (dlg*), so a comm line stays 9 dB clear whatever the ducks do meanwhile: sfx, beds
// and ambience step back, impacts lose a little and a dip opens in the speech band.
// OWN MACHINE. The camera hangs 37 m behind the rig, but its guns, jets and feet are yours: sounds within
// MIXER.own.radius of the player play as if heard from MIXER.own.dist metres, centred where the rig is on screen.
// BUDGET. Only MIXER.lowMax faint sounds of low priority run at once: a ricochet more is only haze.
// Voice limiting: global cap + per-id cap; the lowest-priority, then least audible voice is stolen.
// Sources: rendered samples (sets: id -> variants, sfx_table.js / sfx_mix.js) > synth bank > live synth.
import { SFX, PRERENDER_ORDER, renderSfx } from './sfx.js';
import { makeRng, hashStr, gain, filt, chain, shaper } from './dsp.js';
import { makeFoundryIR } from './reverb.js';
import { LAYER_NAMES } from './music.js';
import { createScore } from './score.js'; // recorded score, falls back to music.js
import { createJetBed, createServoBed, createAmbience, createEmitter, createRocket } from './beds.js';
import { speak, transmit } from './voice.js';
import { SFX_TABLE } from './sfx_table.js';
import { EXT, FAR, MOOD_AMB, metaOf, sampleGain } from './sfx_mix.js';

/** Mixer tunables (linear gains unless noted). */
export const MIXER = {
  master: 0.85,
  headroom: 0.72,             // gain into the bus compressor
  bus: { sfx: 0.72, impact: 0.86, ui: 0.6, stinger: 0.85, voice: 1.12, music: 0.62, bed: 0.25, amb: 0.24 },
  bedEQ: { hp: 42, shelfF: 140, shelfDb: -3.5 }, // keep the sub octave for impacts: booster roar is low-mid
  reverbReturn: 0.62,
  maxVoices: 44,
  cull: 0.01,                 // drop voices quieter than this after distance attenuation
  air: { d0: 60, pow: 1.1, near: 19000, min: 900 },   // cutoff = near / (1 + d/d0)^pow
  distSend: { from: 30, per100: 0.12, max: 0.45 },    // extra reverb send with distance
  delay: { from: 70, c: 343, max: 0.6 },              // speed-of-sound delay (s) for 'delay' sounds
  duckWorldShare: 0.72,       // sfx bus / beds duck by this fraction of the music duck depth
  duckFloor: 0.62, duckHold: 0.15, duckBig: 9,  // ducks below priority duckBig are no deeper / longer than this
  alertDuck: [0.7, 0.2, 0.4],    // music duck under alarms / missile alerts / low AP
  dialogue: { music: 0.5, world: 0.45, impact: 0.64, dip: -5, dipF: 1500, dipQ: 0.55, attack: 0.06, release: 0.3 }, // under the comm voice
  uiCarve: { f: 2800, q: 1.1, db: -6, hold: 0.12 }, // music dip while a cockpit cue sounds
  own: { radius: 14, dist: 7, trim: 0.7, send: 0.6 },
  lowMax: 7, lowPrio: 3,
  emitters: 4,                // spatial machinery loops for the nearest enemies
  emitRange: 160,             // m
  rockets: 3,                 // spatial rocket-motor loops for the nearest missiles in flight
  rocketRange: 170,           // m
  occlusion: { cut: 0.22, gain: 0.55, send: 0.3 }, // fully occluded: LP x cut, gain x, + reverb send
  sampleSend: 0.7,            // rendered samples carry their own early field: less live reverb
  mask: { duck: 0.5, level: 0.05, prio: 3 }, // while music is ducked below `duck`: skip plays of <= prio quieter than level
};

/** Air-absorption low-pass cutoff (Hz) for a source `d` metres away (x occlusion factor). */
export function airCutoff(d, occl = 0) {
  const A = MIXER.air;
  const f = Math.max(A.min, A.near / Math.pow(1 + d / A.d0, A.pow));
  return occl > 0 ? Math.max(A.min * 0.5, f * (1 - (1 - MIXER.occlusion.cut) * occl)) : f;
}

const NO_OPTS = {};
/** Sounds of the player's own machine when they start on it. */
const OWN = new Set(['rifle', 'cannon', 'missile_launch', 'blade', 'blade_hit', 'qb', 'jump', 'land', 'ab_start', 'reload', 'boost_ignite', 'footstep', 'footstep_steel', 'heavy_stomp']);

export class AudioEngine {
  constructor(ctx, { volume = 0.8, musicVolume = 1, seed = 0xA0D10 } = {}) {
    this.ctx = ctx;
    this.volume = volume; this.musicVolume = musicVolume;
    this.bank = new Map(); this.samples = new Map(); this.norm = new Map();
    this.sets = new Map();     // id -> [AudioBuffer] rendered variants (loops: one buffer)
    this.mood = null; this.moodLoop = null;
    this.lastPlay = new Map(); this.lastVariant = new Map();
    this.voices = [];
    this.rng = makeRng(seed);
    this.lx = 0; this.ly = 0; this.lz = 0;   // listener position (for culling / air absorption)
    this.own = { x: 0, y: 0, z: 0, on: false }; // the player's rig (audio.js)
    this.duckEnd = 0; this.duckTarget = 1;
    this.voiceEnd = 0;
    this.logIds = new Array(64).fill(''); this.logT = new Float32Array(64); this.logN = 0; // recent plays (debug)
    this.counts = {};
    this.occluded = 0; // plays that were line-of-sight occluded (debug)
    this._build();
  }

  // ---------------------------------------------------------------- graph
  _build() {
    const c = this.ctx, B = MIXER.bus;
    const pre = gain(c, MIXER.headroom);
    const glue = c.createDynamicsCompressor();
    glue.threshold.value = -14; glue.knee.value = 8; glue.ratio.value = 2; glue.attack.value = 0.006; glue.release.value = 0.22;
    const lim = c.createDynamicsCompressor();
    lim.threshold.value = -3; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.001; lim.release.value = 0.12;
    this.masterG = gain(c, this.volume * MIXER.master);
    chain(pre, glue, lim, shaper(c, 1.25, 0, '4x'), this.masterG, c.destination);

    const worldSum = gain(c, 1);
    this.pauseLP = filt(c, 'lowpass', 20000, 0.6);
    const Q = MIXER.dialogue;
    this.dlgEQ = filt(c, 'peaking', Q.dipF, Q.dipQ, 0);
    chain(worldSum, this.dlgEQ, this.pauseLP, pre);
    this.duckWorld = gain(c, 1); this.hush = gain(c, 1); this.dlgW = gain(c, 1); this.dlgI = gain(c, 1); this.dlgM = gain(c, 1);
    chain(this.duckWorld, this.hush, this.dlgW, worldSum); this.dlgI.connect(worldSum);
    this.duckMusic = gain(c, 1);
    const bus = this.bus = {
      sfx: gain(c, B.sfx), impact: gain(c, B.impact), ui: gain(c, B.ui), stinger: gain(c, B.stinger),
      voice: gain(c, B.voice), bed: gain(c, B.bed), amb: gain(c, B.amb), music: gain(c, B.music * this.musicVolume),
    };
    bus.sfx.connect(this.duckWorld);
    const BE = MIXER.bedEQ;
    chain(bus.bed, filt(c, 'highpass', BE.hp, 0.7), filt(c, 'lowshelf', BE.shelfF, 0.7, BE.shelfDb), this.duckWorld);
    bus.impact.connect(this.dlgI); bus.amb.connect(this.duckWorld);
    bus.ui.connect(pre); bus.stinger.connect(pre);
    this.meter = c.createAnalyser(); this.meter.fftSize = 512;
    this.meterBuf = new Float32Array(this.meter.fftSize);
    this.voiceHold = gain(c, 1);
    bus.voice.connect(this.meter); chain(bus.voice, this.voiceHold, pre);
    this.comm = null;
    this.commKind = 'off'; // 'vo' | 'synth' | 'squelch' (a cut line's closing squelch tail) - debug()
    this.carve = filt(c, 'peaking', MIXER.uiCarve.f, MIXER.uiCarve.q, 0);
    chain(bus.music, filt(c, 'lowshelf', 70, 0.7, -2.5), this.carve, this.dlgM, this.duckMusic, pre);
    this.reverbIn = gain(c, 1);
    const conv = c.createConvolver(); conv.normalize = true; conv.buffer = makeFoundryIR(c);
    this.reverbRet = gain(c, MIXER.reverbReturn);
    chain(this.reverbIn, filt(c, 'highpass', 90, 0.7), conv, this.reverbRet, this.dlgI);

    const r = makeRng(4242);
    this.jet = createJetBed(c, bus.bed, r);
    this.bossPan = this._panner(28);
    this.bossLP = filt(c, 'lowpass', 18000, 0.5);
    chain(this.bossLP, this.bossPan, bus.sfx);
    this.bossJet = createJetBed(c, this.bossLP, r, 0.85);
    this.servo = createServoBed(c, bus.bed);
    // pooled spatial emitters for enemy machinery (nearest N enemies)
    this.emitters = [];
    // (each: emitter -> air-absorption / occlusion LP -> panner -> sfx bus)
    for (let i = 0; i < MIXER.emitters; i++) {
      const pan = this._panner(18), lp = filt(c, 'lowpass', 18000, 0.5); chain(lp, pan, bus.sfx);
      this.emitters.push({ pan, lp, em: createEmitter(c, lp, r), actor: null, occl: 0 });
    }
    // pooled rocket-motor emitters for missiles in flight (Doppler-shifted)
    this.rockets = [];
    for (let i = 0; i < MIXER.rockets; i++) {
      const pan = this._panner(10), lp = filt(c, 'lowpass', 18000, 0.5); chain(lp, pan, bus.sfx);
      this.rockets.push({ pan, lp, rk: createRocket(c, lp, r), p: null });
    }
    this.amb = createAmbience(c, bus.amb, r);
    this.music = createScore(c, bus.music);
  }

  _panner(ref) {
    const p = this.ctx.createPanner();
    p.panningModel = 'equalpower'; p.distanceModel = 'inverse';
    p.refDistance = ref; p.rolloffFactor = 1; p.maxDistance = 5000;
    return p;
  }
  static setPos(p, x, y, z, t = null, tau = 0.03) {
    if (p.positionX) {
      if (t === null) { p.positionX.value = x; p.positionY.value = y; p.positionZ.value = z; }
      else { p.positionX.setTargetAtTime(x, t, tau); p.positionY.setTargetAtTime(y, t, tau); p.positionZ.setTargetAtTime(z, t, tau); }
    } else p.setPosition(x, y, z);
  }

  /** Listener from a camera matrixWorld.elements array (column-major 4x4). */
  setListenerMatrix(e) {
    const L = this.ctx.listener;
    this.lx = e[12]; this.ly = e[13]; this.lz = e[14];
    if (L.positionX) {
      L.positionX.value = e[12]; L.positionY.value = e[13]; L.positionZ.value = e[14];
      L.forwardX.value = -e[8]; L.forwardY.value = -e[9]; L.forwardZ.value = -e[10];
      L.upX.value = e[4]; L.upY.value = e[5]; L.upZ.value = e[6];
    } else if (L.setPosition) {
      L.setPosition(e[12], e[13], e[14]);
      L.setOrientation(-e[8], -e[9], -e[10], e[4], e[5], e[6]);
    }
  }
  dist(p) { const dx = p.x - this.lx, dy = p.y - this.ly, dz = p.z - this.lz; return Math.sqrt(dx * dx + dy * dy + dz * dz); }

  // ---------------------------------------------------------------- ducking
  /** Duck the music to `depth` (gain) and the world sfx bus by a share of it. */
  duck(depth, hold, release, at = this.ctx.currentTime, worldShare = MIXER.duckWorldShare) {
    if (at < this.duckEnd && depth >= this.duckTarget) return; // a deeper duck is running
    this.duckTarget = depth; this.duckEnd = at + hold + release * 0.5;
    const wd = 1 - (1 - depth) * worldShare;
    this._duckParam(this.duckMusic.gain, depth, at, 0.012, hold, release);
    this._duckParam(this.duckWorld.gain, wd, at, 0.012, hold, release);
  }
  duckMusicOnly(depth, hold, release, at = this.ctx.currentTime) {
    if (at < this.duckEnd && depth >= this.duckTarget) return;
    this.duckTarget = depth; this.duckEnd = at + hold + release * 0.5;
    this._duckParam(this.duckMusic.gain, depth, at, 0.04, hold, release);
  }
  _duckParam(p, v, at, attack, hold, release) {
    // hold whatever the automation is doing at `at` (also correct for scenes scheduled ahead)
    // (setTarget starts from the value at `at`, so no dependency on earlier event times)
    if (p.cancelAndHoldAtTime) p.cancelAndHoldAtTime(at);
    else p.cancelScheduledValues(at);
    p.setTargetAtTime(v, at, attack / 3);
    p.setTargetAtTime(1, at + attack + hold, release / 3);
  }
  /** Open / close the hole for the comm voice. */
  _dialogue(from, to) {
    const D = MIXER.dialogue, P = [[this.dlgM.gain, D.music, 1], [this.dlgW.gain, D.world, 1], [this.dlgI.gain, D.impact, 1], [this.dlgEQ.gain, D.dip, 0]];
    for (const [p, v, rest] of P) {
      if (from !== null) { p.cancelScheduledValues(from); p.setTargetAtTime(v, from, D.attack); } else p.cancelScheduledValues(this.ctx.currentTime);
      p.setTargetAtTime(rest, to, D.release);
    }
  }
  /** Hold the breath before an entrance: world (not impacts) and music sink to `v` until release. */
  setHush(v, tau) { const t = this.ctx.currentTime; this.hush.gain.setTargetAtTime(v, t, tau); if (this.music.setHush) this.music.setHush(v, tau); }

  // ---------------------------------------------------------------- voices
  _purge(now) { const V = this.voices; for (let i = V.length - 1; i >= 0; i--) if (V[i].end <= now) V.splice(i, 1); }
  _steal(v, now) {
    try { v.out.gain.cancelScheduledValues(now); v.out.gain.setTargetAtTime(0, now, 0.005); if (v.src) v.src.stop(now + 0.05); } catch (e) { /* stopped */ }
    v.end = now;
    const i = this.voices.indexOf(v); if (i >= 0) this.voices.splice(i, 1);
  }
  /** Room for one more faint low-priority sound? It has to beat the quietest one running. */
  _budget(aud, now) {
    this._purge(now);
    let n = 0, low = null;
    for (const v of this.voices) if (v.prio <= MIXER.lowPrio && v.spatial) { n++; if (!low || v.aud < low.aud) low = v; }
    if (n < MIXER.lowMax) return true;
    if (aud <= low.aud * 1.2) return false;
    this._steal(low, now);
    return true;
  }
  _acquire(D, id, now) {
    this._purge(now);
    let same = 0, oldest = null;
    for (const v of this.voices) if (v.id === id) { same++; if (!oldest || v.t0 < oldest.t0) oldest = v; }
    if (same >= (D.max || 4)) { this._steal(oldest, now); return true; }
    if (this.voices.length < MIXER.maxVoices) return true;
    let low = null;
    for (const v of this.voices) if (!low || v.prio < low.prio || (v.prio === low.prio && v.aud * (v.end - now) < low.aud * (low.end - now))) low = v;
    if (low && low.prio <= (D.prio || 0)) { this._steal(low, now); return true; }
    return false;
  }

  /**
   * One-shot. opts: {pos?, volume?, pitch?}. `at` = context time (default now; the sheet
   * schedules scenes ahead). Returns true if a voice started.
   */
  play(id, opts, at) {
    const ctx = this.ctx;
    const def = SFX[id], sample = this.samples.get(id), set = this.sets.get(id);
    if (!def && !sample && !set) {              // sample-only id that is not decoded (yet): nearest synth
      const alt = EXT[id] && EXT[id].alt;
      if (!alt) return false;
      return this.play(alt[0], { pos: opts && opts.pos, occl: opts && opts.occl, volume: ((opts && opts.volume) ?? 1) * alt[2], pitch: ((opts && opts.pitch) || 1) * alt[1] }, at);
    }
    const D = def || EXT[id] || { bus: 'sfx', prio: 5, max: 4, gap: 0.02, gain: 0.8, dur: sample.duration };
    const o = opts || NO_OPTS;
    const now = at ?? ctx.currentTime;
    if (now - (this.lastPlay.get(id) ?? -9) < (D.gap || 0)) return false;
    let vol = o.volume !== undefined ? o.volume : 1;
    if (vol <= 0) return false;
    const spatial = D.spatial !== false && !!o.pos;
    const occl = spatial && o.occl ? o.occl : 0; // 0..1 line-of-sight occlusion (audio.js raycasts)
    if (occl) { vol *= 1 - (1 - MIXER.occlusion.gain) * occl; this.occluded++; }
    const ref = D.ref || 20;
    let dist = 0, att = 1, own = false;
    if (spatial) {
      dist = this.dist(o.pos);
      const w = this.own, dx = o.pos.x - w.x, dy = o.pos.y - w.y, dz = o.pos.z - w.z, O = MIXER.own;
      if (w.on && dx * dx + dy * dy + dz * dz < O.radius * O.radius && OWN.has(id)) { own = true; dist = O.dist; vol *= O.trim; }
      att = dist <= ref ? 1 : ref / dist;
    }
    const G = set ? sampleGain(id) : D.gain || 1;
    // distance layer: hand over to the far recording (equal power) before the near one is started
    const F = spatial && set ? FAR[id] : null;
    if (F && dist > F.from && this.sets.has(F.id)) {
      const k = Math.min(1, (dist - F.from) / (F.to - F.from)) * Math.PI / 2;
      this.play(F.id, { pos: o.pos, occl: occl * 0.6, volume: (o.volume ?? 1) * F.vol * Math.sin(k), pitch: (o.pitch || 1) * F.pitch }, at);
      vol *= Math.cos(k);
    }
    const aud = vol * att * G;
    if (spatial && aud < MIXER.cull) return false;
    const M = MIXER.mask;
    if (aud < M.level && (D.prio || 0) <= M.prio && now < this.duckEnd && this.duckTarget < M.duck) return false;
    if ((D.prio || 0) <= MIXER.lowPrio && spatial && !this._budget(aud, now)) return false;
    if (!this._acquire(D, id, now)) return false;
    this.lastPlay.set(id, now);
    const rng = this.rng;
    const pitch = (o.pitch || 1) * (D.pv ? rng.cents(D.pv) : 1);
    if (D.vv) vol *= Math.pow(10, ((rng() * 2 - 1) * D.vv) / 20);
    // tiny per-play timing jitter on world sounds (no machine-gun phasing between overlaps)
    let t = now + 0.004 + (D.bus === 'ui' || D.bus === 'stinger' ? 0 : rng() * 0.004);
    if (spatial && D.delay && dist > MIXER.delay.from) t += Math.min(MIXER.delay.max, (dist - MIXER.delay.from) / MIXER.delay.c);

    const out = ctx.createGain();
    const nodes = [out];
    let tail = out, send = (D.send || 0) * (set ? MIXER.sampleSend : 1);
    if (spatial) {
      const lp = filt(ctx, 'lowpass', airCutoff(dist, occl), 0.5);
      const pan = this._panner(ref);
      if (own) {   // on the line to the rig, inside the full-volume radius
        const k = Math.min(1, (ref * 0.9) / Math.max(0.1, this.dist(o.pos)));
        AudioEngine.setPos(pan, this.lx + (o.pos.x - this.lx) * k, this.ly + (o.pos.y - this.ly) * k, this.lz + (o.pos.z - this.lz) * k);
        send *= MIXER.own.send;
      } else AudioEngine.setPos(pan, o.pos.x, o.pos.y, o.pos.z);
      chain(out, lp, pan, this.bus[D.bus] || this.bus.sfx);
      nodes.push(lp, pan);
      tail = lp;
      const S = MIXER.distSend;
      send = Math.min(1, send + Math.min(S.max, Math.max(0, dist - S.from) / 100 * S.per100) + occl * MIXER.occlusion.send);
      send *= Math.sqrt(att); // far sounds are wetter than dry, never louder
    } else out.connect(this.bus[D.bus] || this.bus.sfx);
    if (send > 0.001) { const sg = gain(ctx, send); chain(tail, sg, this.reverbIn); nodes.push(sg); }

    const vbuf = set || (sample ? [sample] : this.bank.get(id));
    let src, end;
    if (vbuf && vbuf.length) {
      let k = vbuf.length > 1 ? Math.floor(rng() * vbuf.length) : 0;
      if (vbuf.length > 1 && k === this.lastVariant.get(id)) k = (k + 1) % vbuf.length;
      this.lastVariant.set(id, k);
      src = ctx.createBufferSource(); src.buffer = vbuf[k]; src.playbackRate.value = pitch;
      out.gain.value = G * vol;
      if (SFX_TABLE[id] && SFX_TABLE[id].loop) {   // a loop asked for as a one-shot: swell in and out
        const T = vbuf[k].duration / pitch;
        out.gain.setValueAtTime(0, t); out.gain.linearRampToValueAtTime(G * vol, t + 0.12);
        out.gain.setValueAtTime(G * vol, t + T * 0.6); out.gain.linearRampToValueAtTime(0, t + T - 0.01);
      }
      src.connect(out); src.start(t);
      end = t + vbuf[k].duration / pitch;
    } else {
      // live fallback while the bank renders (no pitch variance: recipe times are absolute)
      const g = gain(ctx, 1); g.connect(out); nodes.push(g);
      out.gain.value = (D.gain || 1) * vol * (this.norm.get(id) ?? 0.8);
      def.render(ctx, g, t, makeRng(hashStr(id) + ((rng() * 1e6) | 0)));
      src = ctx.createConstantSource(); src.offset.value = 0; src.connect(g); src.start(t); src.stop(t + D.dur);
      end = t + D.dur;
    }
    src.onended = () => { for (const n of nodes) { try { n.disconnect(); } catch (e) { /* gone */ } } };
    this.voices.push({ id, prio: D.prio || 0, aud, spatial, t0: now, end, out, src });
    const li = this.logN++ & 63; this.logIds[li] = id; this.logT[li] = t;
    this.counts[id] = (this.counts[id] || 0) + 1;
    const big = (D.prio || 0) >= MIXER.duckBig && !own;
    if (D.duck) {
      const e = Math.min(1, vol * att * 1.15), d = big ? D.duck[0] : Math.max(MIXER.duckFloor, D.duck[0]);
      if (e > 0.12) this.duck(1 - (1 - d) * e, big ? D.duck[1] : Math.min(MIXER.duckHold, D.duck[1]), big ? D.duck[2] : Math.min(0.5, D.duck[2]), t);
    } else if (D.bus === 'ui' && (D.prio || 0) >= 8) this.duckMusicOnly(MIXER.alertDuck[0], MIXER.alertDuck[1], MIXER.alertDuck[2], t);
    if (D.bus === 'ui') { const U = MIXER.uiCarve, p = this.carve.gain; p.cancelScheduledValues(t); p.setTargetAtTime(U.db, t, 0.008); p.setTargetAtTime(0, Math.min(end, t + 0.4) + U.hold, 0.08); }
    return true;
  }

  /** Loop points of a rendered loop (padded with periodic material: codec delay never shows). */
  _loopSrc(id, buf, rate = 1) {
    const src = this.ctx.createBufferSource(), L = SFX_TABLE[id] && SFX_TABLE[id].loop;
    src.buffer = buf; src.loop = true; src.playbackRate.value = rate;
    if (L) { src.loopStart = L[0]; src.loopEnd = L[1]; }
    return src;
  }
  /** Looping sound: {set({volume, pitch, pos, occl}), stop(tau)}. opts.pos makes it a 3D source. */
  loop(id, opts) {
    const ctx = this.ctx, o = opts || NO_OPTS;
    const set = this.sets.get(id);
    const list = set || (this.samples.has(id) ? [this.samples.get(id)] : this.bank.get(id));
    if (!list || !list.length) return null;
    const D = metaOf(id) || {}, G = set ? sampleGain(id) : D.gain || 1;
    const src = this._loopSrc(id, list[0], o.pitch || 1);
    const g = gain(ctx, 0), bus = this.bus[D.bus] || this.bus.sfx;
    let lp = null, pan = null;
    if (o.pos) {
      pan = this._panner(D.ref || 20); lp = filt(ctx, 'lowpass', airCutoff(this.dist(o.pos), 0), 0.5);
      AudioEngine.setPos(pan, o.pos.x, o.pos.y, o.pos.z);
      chain(src, g, lp, pan, bus);
    } else chain(src, g, bus);
    g.gain.setTargetAtTime(G * (o.volume ?? 1), ctx.currentTime, o.fade ?? 0.02);
    // random phase, so two instances never line up
    src.start(ctx.currentTime, src.loopStart + this.rng() * Math.max(0, (src.loopEnd || list[0].duration) - src.loopStart - 0.05));
    src.onended = () => { for (const n of [src, g, lp, pan]) if (n) n.disconnect(); };
    const self = this;
    return {
      set(x) {
        const t = ctx.currentTime;
        if (x.volume !== undefined) g.gain.setTargetAtTime(G * x.volume, t, x.fade ?? 0.05);
        if (x.pitch) src.playbackRate.setTargetAtTime(x.pitch, t, 0.05);
        if (x.pos && pan) { AudioEngine.setPos(pan, x.pos.x, x.pos.y, x.pos.z, t); lp.frequency.setTargetAtTime(airCutoff(self.dist(x.pos), x.occl || 0), t, 0.12); }
      },
      stop(tau = 0.05) { const t = ctx.currentTime; g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0, t, tau); try { src.stop(t + tau * 6 + 0.05); } catch (e) { /* stopped */ } },
    };
  }

  // ---------------------------------------------------------------- rendered samples / mood beds
  /** Register the decoded variants of a rendered sound (audio.js decodes them from the manifest). */
  addSet(id, buffers) {
    this.sets.set(id, buffers);
    if (id === 'boost_loop' || id === 'ab_loop') {
      if (this.sets.has('boost_loop') && this.sets.has('ab_loop')) for (const j of [this.jet, this.bossJet]) j.attach(this._loopSrc('boost_loop', this.sets.get('boost_loop')[0]), this._loopSrc('ab_loop', this.sets.get('ab_loop')[0]));
    } else if (id === 'rocket_loop') for (const r of this.rockets) r.rk.attach(this._loopSrc(id, buffers[0]));
  }
  /**
   * Crossfade the ambience bed to an env mood. The bed's buffer must be in `sets` (audio.js decodes
   * it on demand); returns false if it is not, and the synth ambience carries on meanwhile.
   */
  setMood(name, seconds = 4) {
    const M = MOOD_AMB[name];
    if (!M || name === this.mood) return true;
    if (!this.sets.has(M.loop)) return false;
    const tau = Math.max(0.05, seconds / 3);
    if (this.moodLoop) this.moodLoop.stop(tau);
    this.moodLoop = this.loop(M.loop, { volume: 1, fade: tau });
    this.amb.out.gain.setTargetAtTime(M.synth, this.ctx.currentTime, tau);
    this.mood = name;
    return true;
  }

  /**
   * Comm transmission on ONE channel. With `buffer` (LEDGER voice-over sample) it plays the
   * recorded line through the live comm dressing and CUTS any transmission still running (the
   * handler talks over herself with a squelch, never two voices at once); without a buffer it
   * falls back to the procedural voice, which never interrupts (returns false if busy).
   */
  radio(seconds, at = this.ctx.currentTime + 0.03, buffer = null, comm = undefined) {
    if (buffer) {
      if (at < this.voiceEnd && this.comm) at = Math.max(at, this.cutRadio(at) - 0.12); // new squelch opens on the old tail
      this.comm = transmit(this.ctx, this.bus.voice, at, buffer, makeRng((this.rng() * 1e9) >>> 0), comm);
      this.commKind = 'vo';
      this.voiceEnd = this.comm.end;
    } else {
      if (at < this.voiceEnd) return false;
      this.comm = null;
      this.commKind = 'synth';
      this.voiceEnd = speak(this.ctx, this.bus.voice, at, Math.min(8, Math.max(0.8, seconds)), makeRng((this.rng() * 1e9) >>> 0));
    }
    this._dialogue(at, this.voiceEnd);
    return true;
  }
  /** Cut the running VO transmission (squelch close). Returns when the channel is free. */
  cutRadio(at = this.ctx.currentTime) {
    if (!this.comm || at >= this.voiceEnd) return at;
    this.voiceEnd = this.comm.stop(at);
    this.comm = null;
    this.commKind = 'squelch';
    this._dialogue(null, this.voiceEnd);
    return this.voiceEnd;
  }
  /** Comm channel level while paused (the pause LP does not reach the voice bus). */
  setVoiceHold(on) { this.voiceHold.gain.setTargetAtTime(on ? 0.3 : 1, this.ctx.currentTime, 0.06); }
  level() {
    this.meter.getFloatTimeDomainData(this.meterBuf);
    const b = this.meterBuf; let e = 0;
    for (let i = 0; i < b.length; i++) e += b[i] * b[i];
    return Math.min(1, Math.sqrt(e / b.length) * 6);
  }
  setVolume(v) { this.volume = v; this.masterG.gain.setTargetAtTime(v * MIXER.master, this.ctx.currentTime, 0.03); }
  setMusicVolume(v, factor = 1) { this.musicVolume = v; this.bus.music.gain.setTargetAtTime(MIXER.bus.music * v * factor, this.ctx.currentTime, 0.2); }
  /** (UI lane, OPTIONS) per-category user volume 0..1: 'sfx' = sfx + impact + beds + ambience buses, 'voice' = comm voice bus. */
  setBusVolume(kind, v) {
    const names = kind === 'voice' ? ['voice'] : kind === 'sfx' ? ['sfx', 'impact', 'bed', 'amb'] : [];
    for (const n of names) this.bus[n].gain.setTargetAtTime(MIXER.bus[n] * v, this.ctx.currentTime, 0.05);
  }
  setPaused(on) {
    this.pauseLP.frequency.setTargetAtTime(on ? 700 : 20000, this.ctx.currentTime, 0.08);
    this.setMusicVolume(this.musicVolume, on ? 0.5 : 1);
    this.setVoiceHold(on);
  }
  /** Fade out every running voice of one id. */
  cut(id) { const now = this.ctx.currentTime; for (const v of this.voices.slice()) if (v.id === id) this._steal(v, now); }
  stopAll(minPrio = 99) { const now = this.ctx.currentTime; for (const v of this.voices.slice()) if (v.prio < minPrio) this._steal(v, now); }

  // ---------------------------------------------------------------- async rendering
  /** Pre-render every synth SFX variant `skip(id)` does not exclude + the music layers, most urgent first. */
  async renderAll(OAC, yieldFn = () => Promise.resolve(), sections = 3, skip = null) {
    const sr = this.ctx.sampleRate;
    const renderIds = async (ids) => {
      for (const id of ids) {
        if (skip && skip(id)) continue;       // a rendered sample exists for it
        const def = SFX[id], list = [];
        for (let k = 0; k < (def.variants || 1); k++) {
          const { buffer, peak } = await renderSfx(OAC, id, k, sr);
          list.push(buffer);
          if (k === 0 && peak > 1e-6) this.norm.set(id, 0.9 / peak);
        }
        this.bank.set(id, list);
        await yieldFn();
      }
    };
    const P = PRERENDER_ORDER;
    await renderIds(P.slice(0, 2));
    await this.music.renderAll(OAC, ['bed'], yieldFn);
    await renderIds(P.slice(2, 18));
    await this.music.renderAll(OAC, ['pulse', 'drums'], yieldFn);
    await renderIds(P.slice(18));
    await this.music.renderAll(OAC, ['drive', 'boss'], yieldFn);
    // the B / C sections render last; the form stays on A until a section exists for all layers
    for (let sec = 1; sec < sections; sec++) await this.music.renderAll(OAC, LAYER_NAMES, yieldFn, sec);
  }
  debug() {
    return {
      state: this.ctx.state, sampleRate: this.ctx.sampleRate, voices: this.voices.length,
      bank: PRERENDER_ORDER.reduce((n, id) => n + (this.bank.has(id) || this.sets.has(id) ? 1 : 0), 0), bankTotal: PRERENDER_ORDER.length, sets: this.sets.size, mood: this.mood, musicLayers: this.music.ready, musicSections: this.music.sectionsReady, musicForm: this.music.form.join(''),
      musicState: this.music.state, score: this.music.info ? this.music.info() : null, time: +this.ctx.currentTime.toFixed(2), counts: { ...this.counts },
      radio: this.ctx.currentTime < this.voiceEnd, comm: this.ctx.currentTime < this.voiceEnd ? this.commKind : 'off', occluded: this.occluded,
      vo: [...this.samples.keys()].filter((k) => k.startsWith('radio_')).length,
      rockets: this.rockets.reduce((n, s) => n + (s.p ? 1 : 0), 0), emitters: this.emitters.reduce((n, s) => n + (s.actor ? 1 : 0), 0),
      recent: Array.from({ length: Math.min(12, this.logN) }, (_, k) => { const i = (this.logN - 1 - k) & 63; return `${this.logIds[i]}@${this.logT[i].toFixed(2)}`; }),
    };
  }
  dispose() { this.music.dispose(); }
}

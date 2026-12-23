// src/audio/score.js — runtime of the recorded score "PIER SEVEN" (owner: music).
//
// The cues are rendered offline (assets/audio/score/*.py) to Ogg Opus. Combat cues are three additive stems of
// identical length: base = the calm version, add = drums, bass and driving strings, lead = themes, brass, choir
// (full = base + add + lead), so every change of intensity is a gain move and can never drift.
//
// INTENSITY. `heat` (0..1) follows the fight: enemies alive and how near, hits dealt and taken in the last
// seconds, a staggered or nearly dead boss. add comes in first, lead on top of it; with nobody left alive the music is
// back to the calm stem within 3-4 s. A cut to a climax holds everything open.
//
// PLAN. The climax is not left to the clock: PLAN names the section each act cuts to (on a bar line, onto an impact)
// when its story gets there: the last two walkers, a relay falling, the mantlet breaking, a boss below a quarter AP.
// The rival's limiter release cuts the music dead; phase 2 opens on its downbeat when he comes back.
//
// STREAMING. Decoding a whole two-minute stem would cost 45 MB, so nothing is ever decoded whole: the
// Opus packets are cut into CHUNK-second pieces, re-wrapped as small Ogg files, decoded by
// decodeAudioData ahead of time and scheduled back to back with a 20 ms linear crossfade of IDENTICAL
// material. Decoded audio in memory stays below ~25 MB. Each piece starts PREROLL packets early so the
// decoder has converged, and the encoded file carries 0.5 s of wrapped audio before and after the loop,
// so the loop point is just another piece boundary. A browser that trims the codec delay differently
// shifts every piece by the same amount: harmless.
//
// NO SILENCE. A running cue is only ever stopped by a cue whose first piece is already decoded, at the
// moment that one starts. AHEAD seconds stay scheduled, and behind the last scheduled piece there is always a
// GUARD: the opening piece (a whole number of bars, so tempo and metre hold), looping without end on the audio
// thread. When the next piece is decoded in time it takes the guard's place before anyone hears it; when the
// decoder or the main thread stalls, for however long, the guard plays until the cue can rejoin on a piece boundary.
// Stingers are decoded whole, the results are scheduled together with the stinger, and the next act's opening
// is decoded long before it is due.
//
// CUES. The cue follows mission.logic.current.id (mt_squad / relays / heavy / boss) and the boss phase;
// changes land on a bar line of the running cue, or exactly at the time given to jump() (a stage
// stinger's hit). mission:complete / mission:failed play a stinger, then the results cue.
//
// FALLBACK. If the table or a file is missing or does not decode, the procedural MusicPlayer (music.js)
// takes over with the same interface.
import { MusicPlayer } from './music.js';
import { gain } from './dsp.js';

export const SCORE = {
  gain: 1.5,              // make-up: the cues are mastered at -18 LUFS, the synth score sat at about -14
  calmGain: 1.2,          // base stem while the others are out
  layer: { add: [0.16, 0.4], lead: [0.42, 0.68] },     // heat over which a stem opens
  rise: 0.35, fall: 2.2,  // s time constants of the heat
  climaxHold: 13,         // s all stems stay open after a cut
  cutLead: 0.6,           // minimum s between a trigger and its cut (the impact needs its swell)
  cutGap: 8,              // s between cuts
  nearCut: 4,             // s: a section that comes by itself this soon is not cut to
  winPause: 0.95,         // s the last blast rings alone before the victory cue
  release: 1.55,          // s from the rival's limiter release to the downbeat of phase 2 (boss.js transitionT)
  chunk: 6,               // s per decoded piece
  xfade: 0.02,            // s crossfade between pieces
  ahead: 16,              // s of audio kept scheduled
  late: 0.25,             // s a piece may be late and still join; later than that the guard plays on to the next boundary
  parallel: 3,            // pieces decoded at once while the ring fills
  entry: 10,              // s that an act waits for its boss's own stinger while the previous cue plays on
  preroll: 4,             // packets decoded and thrown away in front of a piece (80 ms)
  idle: 14,               // s without shots or hits before heavy / boss relax to the calm version
  lead: 0.3,              // minimum s between a cue request and the bar line it lands on
  actLead: 0.75,          // s before the first act opens: the act title's jump() can still place its downbeat
  menuFade: 1.6,          // s crossfade between menu cues
  resultsAt: 7.5,         // s into the stinger at which the results cue fades in
};
/** def.id -> cue. */
export const CUE_OF = { mt_squad: 'act1', relays: 'act2', heavy: 'act3', boss: 'act4' };
/** cue -> story beat -> section it cuts to. */
export const PLAN = {
  act1: { last: 'theme Fm' }, act2: { relay1: 'storm wall', relay2: 'theme Bbm' },
  act3: { shield: 'breach Ebm', phase: 'LIFT Cm', low: 'LIFT Cm' }, act4: { low: 'LIFT Gm' }, boss2: { low: 'LIFT Am' },
};
const NEXT = { title: 'briefing', briefing: 'act1', act1: 'act2', act2: 'act3', act3: 'act4', act4: 'boss2' };
const BY_STATE = { title: 'title', briefing: 'briefing', aftermath: 'results', explore: 'act1', combat: 'act1', explore2: 'act2', combat2: 'act2', boss: 'act4' };
const CALM = { explore: true, explore2: true };
const FRAME = 960;        // samples per 20 ms packet at 48 kHz

// ------------------------------------------------------------------ Ogg Opus surgery (pure functions)
let CRC = null;
function crc32(b) {
  if (!CRC) {
    CRC = new Uint32Array(256);
    for (let i = 0; i < 256; i++) { let r = i << 24; for (let k = 0; k < 8; k++) r = r & 0x80000000 ? (r << 1) ^ 0x04c11db7 : r << 1; CRC[i] = r >>> 0; }
  }
  let c = 0;
  for (let i = 0; i < b.length; i++) c = ((c << 8) ^ CRC[((c >>> 24) ^ b[i]) & 255]) >>> 0;
  return c;
}

/** Split an Ogg Opus file into its header and packets (views into the file, no copies). */
export function parseOpus(ab) {
  const u = new Uint8Array(ab), packets = [];
  let p = 0, part = null;
  while (p + 27 <= u.length) {
    if (u[p] !== 0x4f || u[p + 1] !== 0x67 || u[p + 2] !== 0x67 || u[p + 3] !== 0x53) throw new Error('not an Ogg page');
    const n = u[p + 26]; let q = p + 27 + n, from = q;
    for (let i = 0; i < n; i++) {
      const l = u[p + 27 + i]; q += l;
      if (l < 255) {
        let v = u.subarray(from, q);
        if (part) { const j = new Uint8Array(part.length + v.length); j.set(part); j.set(v, part.length); v = j; part = null; }
        packets.push(v); from = q;
      } else if (i === n - 1) part = u.slice(from, q); // packet continues on the next page
    }
    p = q;
  }
  const head = packets.shift(); packets.shift(); // OpusHead, OpusTags
  if (!head || String.fromCharCode(...head.subarray(0, 8)) !== 'OpusHead') throw new Error('not Opus');
  return { head, packets, preSkip: head[10] | (head[11] << 8), channels: head[9] };
}

/** A stand-alone Ogg Opus file holding packets [a, b). Pre-skip is zeroed: sample 0 = first decoder output. */
export function buildOgg(op, a, b) {
  const TAGS = [0x4f, 0x70, 0x75, 0x73, 0x54, 0x61, 0x67, 0x73, 2, 0, 0, 0, 0x69, 0x77, 0, 0, 0, 0];
  const head = op.head.slice(); head[10] = head[11] = 0;
  const pages = [];
  const page = (list, flags, gran) => {
    let size = 0, segs = 0;
    for (const x of list) { size += x.length; segs += Math.floor(x.length / 255) + 1; }
    const o = new Uint8Array(27 + segs + size), d = new DataView(o.buffer);
    o.set([0x4f, 0x67, 0x67, 0x53, 0, flags]);
    d.setUint32(6, gran, true); d.setUint32(14, 7, true); d.setUint32(18, pages.length, true); o[26] = segs;
    let s = 27, q = 27 + segs;
    for (const x of list) { let l = x.length; while (l >= 255) { o[s++] = 255; l -= 255; } o[s++] = l; o.set(x, q); q += x.length; }
    d.setUint32(22, crc32(o), true);
    pages.push(o);
  };
  page([head], 2, 0); page([new Uint8Array(TAGS)], 0, 0);
  let list = [], segs = 0;
  for (let i = a; i < b; i++) {
    const x = op.packets[i], s = Math.floor(x.length / 255) + 1;
    if (segs + s > 255) { page(list, 0, (i - a) * FRAME); list = []; segs = 0; }
    list.push(x); segs += s;
  }
  page(list, 4, (b - a) * FRAME);
  let n = 0; for (const x of pages) n += x.length;
  const out = new Uint8Array(n); n = 0;
  for (const x of pages) { out.set(x, n); n += x.length; }
  return out.buffer;
}

/** Packet range and read offset (s) for file time [t0, t0 + dur) of a parsed stream (t0 in s at 48 kHz). */
export function pieceRange(op, t0, dur, preroll = SCORE.preroll) {
  const s = t0 * 48000 + op.preSkip;
  const a = Math.max(0, Math.floor(s / FRAME + 1e-6) - preroll);
  const b = Math.min(op.packets.length, Math.ceil((s + dur * 48000) / FRAME - 1e-6) + 1);
  return { a, b, offset: (s - a * FRAME) / 48000 };
}

/** Loop time -> equal pieces [{a, b}] covering [0, D), about `chunk` s each; with `bars` every piece holds 1, 2, 4 or 8 whole bars. */
export function pieceGrid(D, chunk = SCORE.chunk, bars = 0) {
  let n = Math.max(1, Math.round(D / chunk)); const out = [];
  if (bars) {
    let best = Infinity;
    for (const b of [1, 2, 4, 8]) { const e = Math.abs(Math.log((D * b) / bars / chunk)); if (bars % b === 0 && e < best) { best = e; n = bars / b; } }
  }
  for (let i = 0; i < n; i++) out.push({ a: (D * i) / n, b: (D * (i + 1)) / n });
  return out;
}

/** The pieces of a cue: whole bars of a loop; a stinger is one piece. */
export const cueGrid = (cue) => pieceGrid(cue.samples / 48000, cue.loop ? SCORE.chunk : 1e9, cue.loop ? cue.bars || 0 : 0);

// ------------------------------------------------------------------ one playing cue
export class Voice {
  /** t0 = context time of the first sound, k0 = the piece it opens with. */
  constructor(pl, name, cue, streams, t0, fadeIn, k0 = 0) {
    this.pl = pl; this.name = name; this.cue = cue; this.streams = streams; this.start = t0;
    this.D = cue.samples / 48000; this.bar = (60 / cue.bpm) * cue.beatsPerBar;
    this.grid = cueGrid(cue); this.k0 = k0;
    this.t0 = t0 - this.grid[k0].a;                    // where bar 1 of the cue lies on the clock
    this.jobs = new Map();      // piece number -> decode in progress
    this.safe = null; this.guards = []; this.guardAt = Infinity; // opening piece kept for the guard; its sources; when it starts
    this.rescues = 0; this.prev = null; // times the guard was heard; the cue this one takes over from
    this.k = k0;                // next piece to schedule (counts on through the loops)
    this.busy = false; this.dead = false; this.stopAt = this.endAt = Infinity; this.live = [];
    this.g = gain(pl.ctx, fadeIn > 0 ? 0 : 1); this.g.connect(pl.out);
    if (fadeIn > 0) { this.g.gain.setValueAtTime(0, t0); this.g.gain.linearRampToValueAtTime(1, t0 + fadeIn); }
    this.stem = {};
    for (const k in streams) { const s = gain(pl.ctx, pl.stemGain(k, streams)); s.connect(this.g); this.stem[k] = s; }
  }
  /** Context time of piece k. */
  at(k) { const n = this.grid.length; return this.t0 + Math.floor(k / n) * this.D + this.grid[k % n].a; }
  async pump(now) {
    if (this.busy || this.dead) return;
    this.busy = true;
    try {
      while (!this.dead && this.at(this.k) < Math.min(this.endAt, this.pl.ctx.currentTime + SCORE.ahead)) {
        const n = this.grid.length;
        if (!this.cue.loop && this.k >= n) break;
        while (this.guards.length && this.at(this.k) + SCORE.late < this.pl.ctx.currentTime) this.k++; // missed: the guard has it
        const k = this.k, lim = Math.min(this.endAt, this.pl.ctx.currentTime + SCORE.ahead);
        for (const j of this.jobs.keys()) if (j < k) this.jobs.delete(j);
        for (let j = k; j < k + SCORE.parallel && (j === k || this.at(j) < lim) && (this.cue.loop || j < n); j++) {
          if (!this.jobs.has(j)) { const p = this.pl.piece(this.name, this.cue, this.streams, j % n); p.catch(() => {}); this.jobs.set(j, p); }
        }
        const bufs = await this.jobs.get(k);
        this.jobs.delete(k);
        if (this.dead) break;
        if (!this.safe && this.cue.loop) this.safe = bufs;
        if (this.guards.length && this.at(k) + SCORE.late < this.pl.ctx.currentTime) continue;
        const when = this._schedule(k, bufs); this.k = k + 1;
        this._guard(when);
      }
    } catch (e) { this.pl.fail(e); }
    this.busy = false;
  }
  /** Loop the opening piece from the end of the last scheduled piece on; the guard before it ends at `when`. */
  _guard(when = Infinity) {
    const ctx = this.pl.ctx, now = ctx.currentTime, X = SCORE.xfade;
    if (this.guardAt < now) this.rescues++;
    for (const r of this.guards) {
      const p = r.g.gain;
      if (this.guardAt > now) { r.src.stop(); this._free(r); } else { p.cancelScheduledValues(when); p.setValueAtTime(1, when); p.linearRampToValueAtTime(0, when + X); r.src.stop(when + X + 0.005); }
    }
    this.guards.length = 0; this.guardAt = Infinity;
    if (!this.safe || this.dead) return;
    const at = this.at(this.k), len = this.grid[0].b;
    for (const s in this.safe) {
      const { buf, offset } = this.safe[s], src = ctx.createBufferSource(), g = gain(ctx, 0);
      src.buffer = buf; src.loop = true; src.loopStart = offset; src.loopEnd = offset + len;
      g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(1, at + (this.k !== this.k0 ? X : 0.002));
      src.connect(g); g.connect(this.stem[s]); src.start(at, offset);
      this.guards.push(this._keep(src, g, 0));
    }
    this.guardAt = at;
  }
  _keep(src, g, bytes) {
    const rec = { src, g, bytes };
    this.live.push(rec); src.onended = () => this._free(rec);
    return rec;
  }
  _free(rec) {
    try { rec.g.disconnect(); } catch (e) { /* gone */ }
    rec.src.onended = null;
    const i = this.live.indexOf(rec); if (i >= 0) this.live.splice(i, 1);
  }
  /** Returns the context time at which the piece starts. */
  _schedule(k, bufs) {
    const ctx = this.pl.ctx, X = SCORE.xfade, p = this.grid[k % this.grid.length], now = ctx.currentTime;
    let when = this.at(k), late = 0; const len = p.b - p.a;
    if (when < now + 0.005) { late = now + 0.02 - when; when += late; if (late > len) return when; }
    for (const s in bufs) {
      const { buf, offset } = bufs[s];
      const src = ctx.createBufferSource(); src.buffer = buf;
      const g = gain(ctx, 0), f = k === this.k0 && !late ? 0.002 : X;
      g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(1, when + f);
      if (this.cue.loop || k < this.grid.length - 1) { g.gain.setValueAtTime(1, when + len - late); g.gain.linearRampToValueAtTime(0, when + len - late + X); }
      src.connect(g); g.connect(this.stem[s]);
      src.start(when, offset + late, len - late + X + 0.005);
      this._keep(src, g, buf.length * buf.numberOfChannels * 4);
    }
    return when;
  }
  /** Fade out from context time `at` over about `fade` s, then free everything. */
  stop(at, fade) {
    if (at >= this.stopAt) return;
    this.stopAt = at;
    const p = this.g.gain;
    if (p.cancelAndHoldAtTime) p.cancelAndHoldAtTime(at); else p.cancelScheduledValues(at);
    p.setTargetAtTime(0, at, Math.max(0.01, fade / 4));
    this.endAt = this.killAt = at + fade * 1.6 + 0.1;
  }
  /** The cue that was to take over at stopAt never sounded: play on and hand over at `at` instead. */
  resume(at, fade) {
    const now = this.pl.ctx.currentTime, p = this.g.gain;
    if (this.dead || now >= this.stopAt) return false;
    p.cancelScheduledValues(now); p.setTargetAtTime(1, now, 0.05);
    this.stopAt = this.endAt = Infinity; this.killAt = 0;
    this.stop(Math.max(at, now + 0.2), fade);
    return true;
  }
  kill() {
    this.dead = true; this.safe = this.prev = null; this.guards.length = 0; this.jobs.clear();
    for (const r of this.live) { try { r.src.stop(); } catch (e) { /* not started */ } }
    this.live.length = 0;
    try { this.g.disconnect(); } catch (e) { /* gone */ }
  }
}

// ------------------------------------------------------------------ player
/** Same interface as MusicPlayer (state, setState, jump, nextBar, ready, form, renderAll, dispose) + bind(game). */
export class ScorePlayer {
  constructor(ctx, dest) {
    this.ctx = ctx; this.dest = dest;
    this.out = gain(ctx, SCORE.gain); this.out.connect(dest);
    this.state = 'silent'; this.fade = 2;
    this.synth = null;            // procedural fallback, created only when needed
    this.table = null; this.game = null; this.boss = null;
    this.files = new Map();       // manifest id -> Promise<parsed Opus>
    this.primed = new Map();      // cue -> Promise of its first piece (decoded before it is needed)
    this.voices = []; this.cur = null; this.sting = null; this.stingT = -99;
    this.pending = 0;             // request token (a newer cue request wins)
    this.want = null;
    this.full = true; this.heat = 1; this.heatT = ctx.currentTime; this.mixed = -1;   // see _heatWanted
    this.activity = this.shots = this.hurt = -99;      // game time of the last hit / shot / hit taken
    this.beats = new Set(); this.cutT = -99; this.holdT = -99; this.cutId = 0;
    this.onCut = null;                                 // (time) => play the impact that covers a cut
    this.ended = false;           // mission over: only the stinger and the results may play
    this.entry = { act3: 0, act4: 0 };   // context time until which the act waits for its boss's stinger (0 = not asked yet)
    this.form = [];               // cue history (debug)
    this.disposed = false; this.offs = [];
    this._decide = null;
    this.decided = new Promise((r) => { this._decide = r; }); // -> true: recorded score, false: synth
    this.timer = setInterval(() => this.tick(), 200);
    this.bindBy = ctx.currentTime + 4;
  }

  /** Connect to the game: assets + mission / boss state. Called once after the engine is built. */
  bind(game) {
    this.game = game;
    const on = (n, f) => { const off = game.events.on(n, f); if (typeof off === 'function') this.offs.push(off); };
    const act = () => { this.activity = game.rawTime || 0; };
    on('weapon:fired', () => { this.shots = game.rawTime || 0; });
    on('actor:hit', (e) => { act(); if (e && e.target && e.target === game.player) this.hurt = this.activity; });
    on('mission:progress', (e) => { if (e.id === 'mt_squad' && e.progress >= e.count - 2) this.beat('last'); });
    on('mission:relay-down', (e) => { if (e.remaining === 2) this.beat('relay1'); else if (e.remaining === 1) this.beat('relay2'); });
    on('heavy:shield-break', () => this.beat('shield')); on('heavy:phase', () => this.beat('phase'));
    on('mission:stage', () => { this.ended = false; this.beats.clear(); this.holdT = -99; act(); }); on('mission:act', act);
    on('boss:intro', (e) => { if (e && e.boss) this.boss = e.boss; act(); });
    on('heavy:intro', act);
    on('enemy:spawned', (e) => { if (e && e.type === 'boss') this.boss = e.enemy; });
    on('session:start', () => { this.boss = null; this.ended = false; this.beats.clear(); this.hurt = this.shots = -99; this.entry.act3 = this.entry.act4 = 0; act(); }); // a stinger still ringing fades when the act's cue is ready (_goto)
    on('mission:complete', () => this._sting('victory'));
    on('mission:failed', () => this._sting('defeat'));
    this._load().catch((e) => this.fail(e));
  }
  async _load() {
    const raw = await this.game.assets.arrayBuffer('music_cues');
    if (!raw) throw new Error('no cue table');
    const T = JSON.parse(new TextDecoder().decode(raw));
    this.table = T;
    const first = this._wanted() || 'title';
    await this.prime(T[first] ? first : 'title');       // proves that this browser decodes the format
    if (this.disposed || this.synth) return;
    this._decide(true);
    this.tick();
  }
  /** Switch to the procedural score for the rest of the session. */
  fail(e) {
    if (this.disposed || this.synth) return;
    console.warn('[score] recorded score unavailable, using the synth score:', e && e.message);
    for (const v of this.voices) v.kill();
    this.voices.length = 0; this.cur = this.sting = null; this.primed.clear();
    this.synth = new MusicPlayer(this.ctx, this.dest);
    this.synth.setState(this.state, this.fade);
    this._decide(false);
  }

  // ---------------------------------------------------------------- data
  _stream(cue, stem) {
    const id = `music_${cue}${this.table[cue].files.add && this.table[cue].files.base ? '_' + stem : ''}`;
    if (!this.files.has(id)) {
      this.files.set(id, this.game.assets.arrayBuffer(id).then((ab) => { if (!ab) throw new Error('missing ' + id); return parseOpus(ab); }));
    }
    return this.files.get(id);
  }
  async _streams(cue) {
    const o = {}, ks = Object.keys(this.table[cue].files);
    const v = await Promise.all(ks.map((k) => this._stream(cue, k)));
    ks.forEach((k, i) => { o[k] = v[i]; });
    return o;
  }
  /** Piece i of every stem (the first one usually sits in `primed`). */
  async piece(name, cue, streams, i) {
    const key = i ? `${name}/${i}` : name, p = this.primed.get(key);
    if (p) { this.primed.delete(key); return (await p).bufs; }
    return this._decode(name, cue, streams, i);
  }
  async _decode(name, cue, streams, i) {
    const g = cueGrid(cue)[i], out = {}, t0 = cue.start / 48000 + g.a, dur = g.b - g.a + SCORE.xfade + 0.01;
    // both stems at once: a busy main thread then costs one event-loop turn per piece, not two
    await Promise.all(Object.keys(streams).map(async (k) => {
      const r = pieceRange(streams[k], t0, dur);
      const buf = await this.ctx.decodeAudioData(buildOgg(streams[k], r.a, r.b));
      if (cue.loop && buf.duration < r.offset + g.b - g.a) throw new Error(`short decode in ${name}`);
      out[k] = { buf, offset: r.offset };
    }));
    return out;
  }
  /** Load a cue and decode its first piece (or piece i) ahead of time. */
  prime(name, i = 0) {
    if (!this.table || !this.table[name]) return Promise.resolve(null);
    const key = i ? `${name}/${i}` : name;
    if (!this.primed.has(key)) {
      if (this.primed.size > 7) this.primed.delete(this.primed.keys().next().value);
      const job = (async () => { const streams = await this._streams(name); return { streams, bufs: await this._decode(name, this.table[name], streams, i) }; })();
      job.catch((e) => this.fail(e));
      this.primed.set(key, job);
    }
    return this.primed.get(key);
  }

  // ---------------------------------------------------------------- form
  _wanted() {
    const s = this.state;
    if (s === 'title' || s === 'briefing' || s === 'aftermath') return BY_STATE[s];
    if (this.ended) return this.want === 'results' ? 'results' : null; // the outcome stinger owns the moment, the results follow by themselves
    if (s === 'silent') return null;
    const g = this.game, L = g && g.mission && g.mission.logic, id = L && L.current && L.current.id;
    let cue = CUE_OF[id] || BY_STATE[s] || 'act1';
    if (cue === 'act4' && this.boss && (this.boss.phase >= 1 || this.boss.state === 'transition')) cue = 'boss2';
    // the act opens on its boss's stinger (jump()); until then the running act plays on, for `entry` s at most
    if (cue in this.entry && this.cur && this.cur.name !== cue && /^act/.test(this.cur.name)) {
      const now = this.ctx.currentTime;
      if (!this.entry[cue]) this.entry[cue] = now + SCORE.entry;
      if (now < this.entry[cue]) return this.want && /^act/.test(this.want) ? this.want : this.cur.name;
    }
    return cue;
  }
  /** 0..1: how hard the fight is right now. */
  _heatWanted() {
    const g = this.game, list = g && g.enemies && g.enemies.list, p = g && g.player, now = (g && g.rawTime) || 0;
    const quiet = Math.min(now - this.activity, now - this.shots + 2);  // shooting at nothing keeps the drums, not the themes
    if (CALM[this.state]) return 0;
    if (!list || !p) return this.state === 'boss' && quiet >= SCORE.idle ? 0 : 1;
    if (this.ctx.currentTime < this.holdT) return 1;
    let n = 0, near = 1e9, big = null;
    for (let i = 0; i < list.length; i++) {
      const e = list[i]; if (!e.alive || !e.pos) continue;
      n++; near = Math.min(near, Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z));
      if (e.type === 'boss' || e.type === 'heavy') big = e;
    }
    if (!n) return 0.05;
    let h = 0.26 + Math.min(0.16, 0.04 * n) + (near < 70 ? 0.18 : near < 130 ? 0.1 : 0) + (quiet < 1.5 ? 0.26 : quiet < 5 ? 0.16 : 0) + (now - this.hurt < 5 ? 0.08 : 0);
    if (big) {
      if (quiet >= SCORE.idle) return 0.1;
      if (big.staggered || big.ap < big.apMax * 0.25) return 1;
      h = Math.max(h, 0.5);
    }
    return Math.min(1, h);
  }
  /** Gain of a stem at the present heat. */
  stemGain(k, streams) {
    if (!streams.base || !streams.add) return 1;
    const L = SCORE.layer, r = (q) => { const x = Math.max(0, Math.min(1, (this.heat - q[0]) / (q[1] - q[0]))); return x * x * (3 - 2 * x); };
    return k === 'add' ? r(L.add) : k === 'lead' ? r(L.lead) : SCORE.calmGain + (1 - SCORE.calmGain) * r(L.add);
  }

  // ---------------------------------------------------------------- the plan
  /** A story beat: cut to its section of the running cue (once per act). */
  beat(id) {
    const v = this.cur, sec = v && PLAN[v.name] && PLAN[v.name][id];
    if (!sec || this.synth || this.ended || this.beats.has(id) || this.want !== v.name) return false;
    this.beats.add(id);
    const now = this.ctx.currentTime;
    if (now < v.start + 4 || now - this.cutT < SCORE.cutGap) return false;
    const S = v.cue.sections, i = S.findIndex((x) => x.name === sec); if (i < 0) return false;
    const from = S[i].bar * v.bar, to = (i + 1 < S.length ? S[i + 1].bar : v.cue.bars) * v.bar, pos = (now - v.t0) % v.D;
    this.holdT = now + SCORE.climaxHold;
    if (pos > from - SCORE.nearCut && pos < to - 2) return false;       // it is there, or as good as there
    this.cutT = now;
    this._goto(v.name, null, Math.round(from / v.grid[0].b));
    return true;
  }
  /** Piece of the first section this cue may have to cut to. */
  _planPiece(name) {
    const P = PLAN[name], c = this.table[name]; if (!P || !c) return 0;
    for (const id in P) if (!this.beats.has(id)) { const x = c.sections.find((y) => y.name === P[id]); return x ? Math.round((x.bar * 240 / c.bpm) / cueGrid(c)[0].b) : 0; }
    return 0;
  }

  /** Time of the first bar line of the running cue at or after `after`. */
  nextBar(after) {
    if (this.synth) return this.synth.nextBar(after);
    const v = this.cur; if (!v) return after;
    if (after <= v.start) return v.start;
    const pos = (after - v.t0) % v.D, bar = Math.ceil(pos / v.bar - 1e-4) * v.bar;
    return after - pos + Math.min(bar, v.D);
  }
  /** Start `name` at context time `at` (null = next bar line / right away), opening with piece `k0`. */
  async _goto(name, at = null, k0 = 0) {
    const tok = ++this.pending; this.want = name;
    if (!name) { if (this.cur) { this.cur.stop(this.ctx.currentTime + 0.02, Math.max(0.6, this.fade)); this.cur = null; } return; }
    let data;
    const same = this.cur;
    if (same && same.name === name && same.k0 === k0 && same.safe && !same.dead) data = { streams: same.streams, bufs: same.safe }; // re-timed: nothing to decode
    else try { data = await this.prime(name, k0); } catch (e) { return; }
    if (tok !== this.pending || this.disposed || this.synth || !data) return;
    const ctx = this.ctx, now = ctx.currentTime, old = this.cur, cue = this.table[name];
    const cut = !!old && old.name === name && k0 > 0, limiter = name === 'boss2' && !!old && old.name === 'act4';
    const menu = !/^(act|boss)/.test(name) || !old || !/^(act|boss)/.test(old.name);
    let t = at, fadeIn = 0;
    if (t === null || t < now + 0.02) {
      if (menu) { t = now + (old && /^act/.test(name) ? SCORE.actLead : 0.06); fadeIn = old || name === 'results' ? SCORE.menuFade : 0.4; } else if (limiter) t = now + SCORE.release; else t = this.nextBar(now + (cut ? SCORE.cutLead : SCORE.lead));
    }
    if (/^act|^boss/.test(name)) fadeIn = 0;           // the acts open on a hit
    if (name === 'results' && this.stingT > 0) t = Math.max(t, this.stingT + SCORE.resultsAt);
    const out = menu ? SCORE.menuFade : 0.35;
    let prev = old;
    if (old && old.start > now) {                       // re-timed before it was heard: the one before it plays on until t
      prev = old.prev; old.kill(); this.voices.splice(this.voices.indexOf(old), 1);
      if (prev && !prev.resume(t, out)) prev = null;
    } else if (old) old.stop(limiter ? now + 0.02 : t, limiter ? 0.5 : out);    // the limiter takes the music with it
    for (const s of this.voices) if (!s.cue.loop) s.stop(Math.max(now + 0.02, t), name === 'results' ? 4 : 0.8);
    if (name !== 'results') { this.sting = null; this.stingT = -99; }
    const v = new Voice(this, name, cue, data.streams, t, fadeIn, k0);
    v.prev = prev; v.safe = cue.loop ? data.bufs : null;
    this.primed.set(k0 ? `${name}/${k0}` : name, Promise.resolve(data));      // its first piece, consumed by the first pump
    v._guard();
    this.voices.push(v); this.cur = v;
    if ((cut || limiter) && this.onCut) this.onCut(t, limiter);
    this.form.push(cut ? `${name}/${k0}` : name); if (this.form.length > 24) this.form.shift();
    await v.pump(now);
    // decode the openings ahead: the next cue, both endings and what follows them
    for (const n of [NEXT[name], /^act|^boss/.test(name) && 'defeat', /^act|^boss/.test(name) && 'results', /^act4|^boss/.test(name) && 'victory']) if (n) this.prime(n);
    const pp = this._planPiece(name); if (pp && this.cur === v) this.prime(name, pp);
  }
  async _sting(name) {
    if (this.synth || !this.table || !this.table[name]) return;
    this.pending++; this.want = null; this.ended = true;
    const tok = this.pending, now = this.ctx.currentTime;
    this.stingT = now;
    this.prime('results');
    let data; try { data = await this.prime(name); } catch (e) { return; }
    if (this.disposed || this.synth || !data || tok !== this.pending) return;
    if (this.cur) { this.cur.stop(this.ctx.currentTime + 0.05, 0.7); this.cur = null; } // only now: the stinger is ready
    const v = new Voice(this, name, this.table[name], data.streams, this.ctx.currentTime + (name === 'victory' ? SCORE.winPause : 0.05), 0);
    this.stingT = v.t0;
    this.primed.set(name, Promise.resolve(data));
    this.voices.push(v); this.sting = v; this.form.push(name);
    v.pump(now);
    this._goto('results');                             // lands resultsAt s into the stinger, whatever the main thread does by then
  }
  _endSting(fade) { if (this.sting) { this.sting.stop(this.ctx.currentTime + 0.02, fade); this.sting = null; } if (fade < 1) this.stingT = -99; }

  /** Scheduler (200 ms): follow the game, keep the pieces coming, free finished cues. */
  tick() {
    if (this.disposed || this.synth) return;
    const now = this.ctx.currentTime;
    if (!this.table) { if (!this.game && now > this.bindBy) this.fail(new Error('not bound to a game')); return; }
    const w = this._wanted();
    if (w !== this.want && !(w === null && this.sting)) this._goto(w);
    this._follow(now);
    for (let i = this.voices.length - 1; i >= 0; i--) {
      const v = this.voices[i];
      if ((v.killAt && now > v.killAt) || (!v.cue.loop && now > v.start + v.D + 0.5)) { v.kill(); this.voices.splice(i, 1); if (this.sting === v) this.sting = null; } else v.pump(now);
    }
  }
  /** Heat and stem gains after the game, five times a second. */
  _follow(now) {
    const want = this._heatWanted(), dt = Math.max(0, Math.min(1, now - this.heatT)); this.heatT = now;
    this.heat += (want - this.heat) * (1 - Math.exp(-dt / (want > this.heat ? SCORE.rise : SCORE.fall)));
    this.full = this.heat >= SCORE.layer.add[1];
    const b = this.game && this.game.enemies && this.game.enemies.list && this.cur && (this.cur.name === 'act3' || this.cur.name === 'act4' || this.cur.name === 'boss2') ? this.game.enemies.list : null;
    if (b) for (let i = 0; i < b.length; i++) if (b[i].alive && (b[i].type === 'boss' || b[i].type === 'heavy') && b[i].ap < b[i].apMax * 0.25) this.beat('low');
    if (Math.abs(this.heat - this.mixed) > 0.01) this._mix(0.25);
  }
  _mix(tau) {
    const now = this.ctx.currentTime, v = this.cur; this.mixed = this.heat;
    if (!v || !v.stem.base || !v.stem.add) return;
    for (const k in v.stem) v.stem[k].gain.setTargetAtTime(this.stemGain(k, v.streams), now, tau);
  }

  /** Sink to `v` before an entrance (engine.setHush). */
  setHush(v, tau) { this.out.gain.setTargetAtTime(SCORE.gain * v, this.ctx.currentTime, tau); }

  // ---------------------------------------------------------------- MusicPlayer interface
  setState(state, fade = 2) {
    if (state === this.state) return;
    this.state = state; this.fade = fade;
    if (this.synth) { this.synth.setState(state, fade); return; }
    this.tick();
  }
  /** A stinger hits at time `at`: a cue change that is due lands exactly there (section index is for the synth score).
   *  `act` = the act cue whose boss has just made its entrance. */
  jump(sec, at, act = '') {
    if (this.synth) return this.synth.jump(sec, at);
    if (this.disposed || !this.table) return at;
    if (act) this.entry[act] = 1;                      // its boss is here: stop waiting
    const w = this._wanted();
    if (w && (w !== this.want || !this.cur || this.cur.name !== w || Math.abs(at - this.cur.start) < 12)) this._goto(w, at);
    return at;
  }
  /** Synth layers are rendered only if the recorded score turned out to be unusable. */
  async renderAll(OAC, order, between, sec = 0) {
    if (await this.decided) return;
    if (this.synth && !this.disposed) await this.synth.renderAll(OAC, order, between, sec);
  }
  add(name, buf, sec) { if (this.synth) this.synth.add(name, buf, sec); }
  get buffers() { return this.synth ? this.synth.buffers : {}; }
  get gains() { return this.synth ? this.synth.gains : {}; }
  get mode() { return this.synth ? 'synth' : this.table ? 'score' : 'loading'; }
  /** 5 / 3 = "everything is ready" in the units of the synth score (debug overlay, tools). */
  get ready() { return this.synth ? this.synth.ready : this.cur || this.primed.size ? 5 : 0; }
  get sectionsReady() { return this.synth ? this.synth.sectionsReady : this.ready ? 3 : 0; }
  /** Debug: what is playing, where, and how much decoded audio is alive. */
  info() {
    const v = this.cur, now = this.ctx.currentTime, on = v && now >= v.start; let bytes = 0;
    for (const x of this.voices) for (const r of x.live) bytes += r.bytes;
    return {
      mode: this.mode, cue: this.sting && !on ? this.sting.name : v ? v.name : null, full: this.full, heat: +this.heat.toFixed(2),
      section: on ? v.cue.sections.reduce((a, x) => (((now - v.t0) % v.D) / v.bar >= x.bar - 0.01 ? x.name : a), '') : '',
      bar: on ? Math.floor(((now - v.t0) % v.D) / v.bar) : -1, voices: this.voices.length,
      pieces: this.voices.reduce((n, x) => n + x.live.length, 0), decodedMB: +(bytes / 1e6).toFixed(1), form: this.form.join(' '), rescues: this.voices.reduce((n, x) => n + x.rescues + (x.guardAt < now ? 1 : 0), 0),
      ahead: v ? +(v.at(v.k) - now).toFixed(1) : 0, primed: [...this.primed.keys()].join(' '),
    };
  }
  dispose() {
    this.disposed = true;
    clearInterval(this.timer);
    for (const off of this.offs) off();
    for (const v of this.voices) v.kill();
    this.voices.length = 0; this.primed.clear(); this.files.clear();
    if (this.synth) this.synth.dispose();
    this._decide(true);
  }
}

/** The score for a mixer: recorded in the live game, procedural in offline renders (tools/audio_sheet.mjs). */
export function createScore(ctx, dest) {
  const offline = typeof ctx.startRendering === 'function' || typeof setInterval !== 'function' || !ctx.decodeAudioData;
  return offline ? new MusicPlayer(ctx, dest) : new ScorePlayer(ctx, dest);
}

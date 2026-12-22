// 曲の演奏機。AudioContext でも OfflineAudioContext でも同じコードで鳴る。
import { SR, rngFor } from './dsp.js';
import { renderNote } from './instruments.js';
import { compile } from './tracks.js';
const notes = new Map(); let bytes = 0; const CAP = 48e6;
const keyOf = (e, sec) => e.inst + '|' + e.m + '|' + (e.m ? sec.toFixed(2) : '');
export function noteBuffer(ctx, e, sec) {
  const k = keyOf(e, sec); let b = notes.get(k); if (b) { b.use = ++tick; return b.buf; }
  const x = renderNote(e.inst, e.m, sec, rngFor('n:' + k)); if (!x) return null;
  const buf = ctx.createBuffer(1, x.length, SR); buf.copyToChannel(x, 0); notes.set(k, { buf, use: ++tick, n: x.length * 4 }); bytes += x.length * 4;
  if (bytes > CAP) { const old = [...notes].sort((a, c) => a[1].use - c[1].use); for (const [kk, v] of old) { if (bytes < CAP * 0.7) break; if (kk === k) continue; notes.delete(kk); bytes -= v.n; } }
  return buf;
}
let tick = 0;
/** 曲ごとの音量合わせ（20秒の実測rmsから） */
const TRIM = { chase: 0.5, calm: 1.7, agri: 1.8, mission: 1.5, j_victory: 0.68, j_start: 1.6, j_collect: 1.8 };
export class Song {
  constructor(ctx, id, dest, { gain = 1, fadeIn = 0.02, layer = 0, from = 0, reverb = null } = {}) {
    this.ctx = ctx; this.id = id; this.c = compile(id); this.spb = 60 / this.c.bpm; this.out = ctx.createGain(); this.out.gain.value = 0; this.out.connect(dest); if (reverb) this.out.connect(reverb); this.gain = gain * (TRIM[id] ?? 1); this.fadeIn = fadeIn;
    this.layers = [0, 1, 2, 3].map((i) => { const g = ctx.createGain(); g.gain.value = i <= layer ? 1 : 0; g.connect(this.out); return g; }); this.level = layer;
    this.pans = new Map(); this.live = new Set(); this.i = 0; this.loop = 0; this.t0 = null; this.from = from; this.done = false; this.warmQ = null;
  }
  /** まだ作っていない音を msBudget だけ作る。true=準備済み */
  warm(ms = 4) {
    if (!this.warmQ) { const s = new Set(); this.warmQ = []; const b0 = this.from % this.c.len; for (const e of [...this.c.ev].sort((a, b) => ((a.b - b0 + this.c.len) % this.c.len) - ((b.b - b0 + this.c.len) % this.c.len))) { const k = keyOf(e, e.d * this.spb); if (!s.has(k)) { s.add(k); this.warmQ.push(e); } } this.warmN = this.warmQ.length; }
    const t = performance.now(); while (this.warmQ.length && performance.now() - t < ms) { const e = this.warmQ.shift(); noteBuffer(this.ctx, e, e.d * this.spb); }
    return this.warmN - this.warmQ.length >= Math.min(this.warmN, 14 + this.warmN * 0.2) || !this.warmQ.length;
  }
  start(at) {
    this.t0 = at - this.from * this.spb; this.i = 0; const L = this.c.len; this.loop = Math.floor(this.from / L); const b = this.from - this.loop * L; while (this.i < this.c.ev.length && this.c.ev[this.i].b < b - 1e-6) this.i++;
    const g = this.out.gain; g.setValueAtTime(0, at); g.linearRampToValueAtTime(this.gain, at + this.fadeIn);
  }
  setLevel(l) { if (l === this.level) return; this.level = l; const t = this.ctx.currentTime; this.layers.forEach((g, i) => { g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(i <= l ? 1 : 0, t, 0.35); }); }
  _dest(layer, pan) { const k = layer + '/' + pan; let d = this.pans.get(k); if (!d) { d = this.ctx.createStereoPanner(); d.pan.value = pan; d.connect(this.layers[layer]); this.pans.set(k, d); } return d; }
  /** until(秒, ctx時刻) までの音を予約する */
  pump(until) {
    if (this.t0 == null || this.done) return; const { ev, len, once } = this.c;
    for (;;) {
      if (this.i >= ev.length) { if (once) { if (until > this.t0 + len * this.spb + 1.5) { this.done = true; } return; } this.i = 0; this.loop++; }
      const e = ev[this.i], at = this.t0 + (this.loop * len + e.b) * this.spb; if (at > until) return; this.i++;
      if (e.layer > this.level && e.layer > 0 && !this.keepAll) continue;   // 鳴らない層は作らない
      if (at < this.ctx.currentTime - 0.05) continue; const buf = noteBuffer(this.ctx, e, e.d * this.spb); if (!buf) continue;
      const s = this.ctx.createBufferSource(), g = this.ctx.createGain(); s.buffer = buf; g.gain.value = e.v; s.connect(g); g.connect(this._dest(e.layer, e.pan)); s.start(Math.max(at, this.ctx.currentTime)); this.live.add(s); s.onended = () => { this.live.delete(s); g.disconnect(); };
    }
  }
  get seconds() { return this.c.len * this.spb; }
  stop(fade = 0.6) { if (this.stopped) return; this.stopped = this.done = true; const t = this.ctx.currentTime, g = this.out.gain; g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(0.0001, t + fade); for (const s of this.live) { try { s.stop(t + fade + 0.05); } catch { /* 済 */ } } setTimeout(() => this.out.disconnect(), (fade + 0.3) * 1000); }
}

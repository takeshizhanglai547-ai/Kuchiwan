// tools/audio_mix.mjs — the mix, measured over a played mission (owner: audio designer).
//
//   node tools/audio_mix.mjs [--seconds 420] [--seed 1] [--rig ironwake] [--act heavy] [--god] [--out DIR] [--strict]
//
// A skilled bot (tools/bots.mjs) plays the real game in Chromium while the real mixer renders into an
// OfflineAudioContext, frame by frame. Six channels are taped: 0/1 the output, 2 music (after ducking), 3 LEDGER,
// 4 world (all effects, beds, ambience, reverb), 5 cockpit + stingers. Then per act: loudness (BS.1770) of the output,
// music and world, short-term spread, how often the music is on top in 500-2000 Hz, and the speech-to-rest ratio of
// every radio line. --out keeps DIR/<tag>_<ch>.f32 (48 kHz mono) and <tag>.json (every play, event and cue change).
// --strict exits 1 when an act misses TARGET. About 1.5 x real time on 4 cores; needs ~1.2 MB of RAM per second.
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { start } from './serve.mjs';
import { CHROMIUM_ARGS } from './shoot.mjs';
import { installBots } from './bots.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i < 0 ? d : process.argv[i + 1]; }, has = (n) => process.argv.includes('--' + n);
const DUR = +arg('seconds', 420), SEED = +arg('seed', 1), RIG = arg('rig', 'ironwake'), ACT = arg('act', ''), OUT = arg('out', ''), TAG = arg('tag', `mix_${RIG}_${SEED}`);
export const TARGET = { mix: [-21.5, -16.5], under: [2, 8], onTop: 0.25, spread: 6, speech: 9 };

const SR = 48000;
/** BS.1770 K-weighting + mean square per 100 ms hop. */
function kblocks(x) {
  const f = (b0, b1, b2, a1, a2) => { let x1 = 0, x2 = 0, y1 = 0, y2 = 0; return (v) => { const y = b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = v; y2 = y1; y1 = y; return y; }; };
  const A = f(1.53512485958697, -2.69169618940638, 1.19839281085285, -1.69065929318241, 0.73248077421585), B = f(1, -2, 1, -1.99004745483398, 0.99007225036621);
  const H = SR / 10, out = new Float64Array(Math.floor(x.length / H));
  for (let i = 0; i < out.length; i++) { let e = 0; for (let k = i * H; k < (i + 1) * H; k++) { const y = B(A(x[k])); e += y * y; } out[i] = e / H; }
  return out;
}
const db = (p) => -0.691 + 10 * Math.log10(p + 1e-12);
function windows(b, n) { const o = []; for (let i = 0; i + n <= b.length; i++) { let e = 0; for (let k = 0; k < n; k++) e += b[i + k]; o.push(e / n); } return o; }
function integrated(b) {
  const w = windows(b, 4).filter((p) => db(p) > -70); if (!w.length) return -99;
  const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length, g = db(mean(w)) - 10;
  return db(mean(w.filter((p) => db(p) > g)));
}
const pct = (a, q) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(q * s.length))] : -99; };
/** Band-limited energy per 100 ms (4th-order band-pass from two biquads each side). */
function band(x, lo, hi) {
  const bq = (type, f0) => { const w = 2 * Math.PI * f0 / SR, c = Math.cos(w), al = Math.sin(w) / (2 * Math.SQRT1_2), a0 = 1 + al, k = type === 'lp' ? (1 - c) / 2 : (1 + c) / 2; const b0 = k / a0, b1 = (type === 'lp' ? 2 : -2) * k / a0, a1 = -2 * c / a0, a2 = (1 - al) / a0; let x1 = 0, x2 = 0, y1 = 0, y2 = 0; return (v) => { const y = b0 * v + b1 * x1 + b0 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = v; y2 = y1; y1 = y; return y; }; };
  const F = [bq('hp', lo), bq('hp', lo), bq('lp', hi), bq('lp', hi)], H = SR / 10, o = new Float64Array(Math.floor(x.length / H));
  for (let i = 0; i < o.length; i++) { let e = 0; for (let k = i * H; k < (i + 1) * H; k++) { let y = x[k]; for (const g of F) y = g(y); e += y * y; } o[i] = e / H + 1e-14; }
  return o;
}

const srv = await start({ root: ROOT, port: 0 });
const b = await chromium.launch({ args: CHROMIUM_ARGS });
const p = await b.newPage({ viewport: { width: 320, height: 240 } }); p.setDefaultTimeout(3e6);
p.on('console', (m) => { const t = m.text(); if (t.startsWith('CAP') || m.type() === 'error') console.log(t.slice(0, 300)); }); p.on('pageerror', (e) => console.log('pageerror ' + e.stack));
await p.addInitScript((DUR) => {
  for (const f of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'texSubImage2D', 'generateMipmap']) WebGL2RenderingContext.prototype[f] = () => {};
  const OAC = window.OfflineAudioContext;
  window.AudioContext = function () {
    const c = new OAC({ numberOfChannels: 6, length: DUR * 48000, sampleRate: 48000 });
    window.__ctx = c; window.__start = OAC.prototype.startRendering.bind(c); window.__susp = OAC.prototype.suspend.bind(c); window.__res = OAC.prototype.resume.bind(c);
    Object.defineProperty(c, 'startRendering', { value: undefined }); Object.defineProperty(c, 'state', { get: () => 'running' }); c.resume = () => Promise.resolve(); c.suspend = () => Promise.resolve();
    return c;
  };
}, DUR);
await p.goto(`${srv.url}index.html?test=1&seed=${SEED}&rig=${RIG}`);
await p.waitForFunction(() => window.__iw && window.__iw.ready === true);
await p.evaluate(`window.__botSrc = ${JSON.stringify(installBots.toString().replace('function play(', 'async function play(').replace('g.advance(1, { render: false });', 'await window.__tick();'))}`);
const r = await p.evaluate(async ([DUR, SEED, GOD, START]) => {
  const { AudioEngine } = await import('/src/audio/engine.js'), { ScorePlayer } = await import('/src/audio/score.js');
  const iw = window.__iw, g = iw.game, log = [], ev = [], mus = []; let S = null, E = null, ctx = null;
  const tick0 = ScorePlayer.prototype.tick; ScorePlayer.prototype.tick = function () { S = this; return tick0.call(this); };
  const b0 = AudioEngine.prototype._build; AudioEngine.prototype._build = function () {
    E = this; const c = this.ctx; c.destination.channelInterpretation = 'discrete'; b0.call(this);
    const m = c.createChannelMerger(6), mono = (n, i) => { const q = c.createGain(); q.channelCount = 1; q.channelCountMode = 'explicit'; n.connect(q); q.connect(m, 0, i); };
    mono(this.duckMusic, 2); mono(this.voiceHold, 3); mono(this.pauseLP, 4); mono(this.bus.ui, 5); mono(this.bus.stinger, 5); m.connect(c.destination);
  };
  const pl = AudioEngine.prototype.play; AudioEngine.prototype.play = function (id, o, at) { const x = pl.call(this, id, o, at), v = x ? this.voices[this.voices.length - 1] : null; log.push([+(at ?? this.ctx.currentTime).toFixed(3), id, x ? 1 : 0, o && o.pos ? +this.dist(o.pos).toFixed(0) : -1, v ? +v.aud.toFixed(3) : 0, o && o.pitch ? +o.pitch.toFixed(2) : 1, this.voices.length]); return x; };
  const rd = AudioEngine.prototype.radio; AudioEngine.prototype.radio = function (s, at, buf, c) { const now = this.ctx.currentTime, x = rd.call(this, s, at, buf, c); ev.push([+(at ?? now).toFixed(2), 'RADIO', buf ? +buf.duration.toFixed(2) : -1, +this.voiceEnd.toFixed(2)]); return x; };
  for (const n of ['mission:act', 'mission:stage', 'mission:progress', 'mission:relay-down', 'heavy:intro', 'heavy:shield-break', 'heavy:phase', 'heavy:down', 'boss:intro', 'boss:engage', 'mission:complete', 'mission:failed', 'actor:stagger', 'player:repair', 'player:resupply', 'actor:killed']) g.events.on(n, (e) => ev.push([ctx ? +ctx.currentTime.toFixed(2) : 0, n, (e && (e.id || (e.def && e.def.id) || e.type || e.kind)) || '']));
  (0, eval)('(' + window.__botSrc + ')')();
  g.audio.unlock(); ctx = window.__ctx; clearInterval(S && S.timer);
  const sleep = (ms) => new Promise((q) => setTimeout(q, ms));
  for (let i = 0, last = -1, same = 0; i < 90 && same < 4; i++) { await sleep(1000); same = E.sets.size === last && last > 0 ? same + 1 : 0; last = E.sets.size; }   // everything decodes at t = 0
  S = E.music;
  let bytes = 0; for (const l of E.sets.values()) for (const x of l) bytes += x.length * x.numberOfChannels * 4;
  console.log('CAP', E.sets.size, 'sets', (bytes / 1e6).toFixed(0) + ' MB decoded, score', S.mode);
  let n = 1, over = false; const s1 = window.__susp(1 / 60), done = window.__start().then((x) => { window.__buf = x; over = true; }); await s1;
  const wait = async () => { n++; if (n / 60 >= DUR - 0.1) { over = true; return; } await window.__susp(n / 60); };
  window.__tick = async () => {
    if (over) return;
    g.advance(1, { render: false }); g.systems.frame(1, 1 / 60);
    if (n % 12 === 0) { S.tick(); await sleep(0); for (let i = 0; i < 300 && S.voices.some((v) => v.busy); i++) await sleep(3); const f = S.info(); mus.push([+ctx.currentTime.toFixed(2), f.cue, f.section, f.heat, +E.duckMusic.gain.value.toFixed(2), g.state, f.bar]); }
    const s = wait(); window.__res(); await s;
  };
  iw.startMission({ seed: SEED }); g.params.seed = SEED; iw.godmode(GOD); if (START) g.mission.forceStage(START);
  const acts = [], all = ['mt_squad', 'relays', 'heavy', 'boss'];
  try { for (const id of all.slice(START ? all.indexOf(START) : 0)) { const q = await window.__bots.play({ kind: 'skilled', act: id, maxSteps: 60 * 400 }); acts.push([id, q.seconds, q.status, +ctx.currentTime.toFixed(1)]); console.log('CAP', JSON.stringify(acts[acts.length - 1])); if (over || g.mission.status !== 'active') break; } } catch (e) { console.log('CAP err ' + e.stack); }
  const end0 = n; while (!over && n < end0 + 60 * 14) await window.__tick();
  const T = n / 60; if (!over) window.__res(); await done;
  return { log, ev, mus, acts, T, counts: E.counts, scoreMB: S.info().mb };
}, [DUR, SEED, has('god'), ACT]);

const N = Math.floor(r.T * SR), X = [];
for (let c = 0; c < 6; c++) {
  const x = new Float32Array(N);
  for (let a = 0; a < N; a += SR * 30) {
    const s = await p.evaluate(([c, a, e]) => { const u = new Uint8Array(window.__buf.getChannelData(c).slice(a, e).buffer); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(s); }, [c, a, Math.min(N, a + SR * 30)]);
    const u = Buffer.from(s, 'base64'); x.set(new Float32Array(u.buffer.slice(u.byteOffset, u.byteOffset + u.length)), a);
  }
  X.push(x);
}
await b.close();
if (OUT) { fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(path.join(OUT, TAG + '.json'), JSON.stringify(r)); X.forEach((x, c) => fs.writeFileSync(path.join(OUT, `${TAG}_${c}.f32`), Buffer.from(x.buffer))); }

// ------------------------------------------------------------------ report
const KL = kblocks(X[0]), KR = kblocks(X[1]), K = KL.map((v, i) => v + KR[i]), KM = kblocks(X[2]), KW = kblocks(X[4]);
const other = X[4].map((v, i) => v + X[5][i]), rest = other.map((v, i) => v + X[2][i]);
const M5 = band(X[2], 500, 2000), W5 = band(other, 500, 2000), V = band(X[3], 300, 4000), Rn = band(rest, 300, 4000);
let peak = 0; for (let i = 0; i < N; i++) peak = Math.max(peak, Math.abs(X[0][i]), Math.abs(X[1][i]));
const stages = r.ev.filter((e) => e[1] === 'mission:stage').map((e) => [e[0], e[2]]), bad = [];
stages.push([r.T, 'end']);
console.log(`peak ${(20 * Math.log10(peak)).toFixed(1)} dBFS, acts ${JSON.stringify(r.acts)}`);
console.log('act         seconds  mix LUFS  3 s p10/p50/p90   spread  music  world  music-world  on top 500-2k');
for (let i = 0; i + 1 < stages.length; i++) {
  const a = Math.round(stages[i][0] * 10), z = Math.round(stages[i + 1][0] * 10); if (z - a < 80) continue;
  const mix = integrated(K.slice(a, z)), m = integrated(KM.slice(a, z)), w = integrated(KW.slice(a, z)), st = windows(K.slice(a, z), 30).map(db), sp = pct(st, 0.9) - pct(st, 0.1);
  let top = 0; for (let k = a; k < z; k++) top += M5[k] > W5[k] ? 1 : 0; top /= z - a;
  const f = (v) => v.toFixed(1).padStart(6);
  console.log(`${stages[i][1].padEnd(12)}${f((z - a) / 10)}  ${f(mix)}   ${f(pct(st, 0.1))}${f(pct(st, 0.5))}${f(pct(st, 0.9))}  ${f(sp)} ${f(m)} ${f(w)}   ${f(m - w)}        ${(top * 100).toFixed(0)} %`);
  if (mix < TARGET.mix[0] || mix > TARGET.mix[1]) bad.push(`${stages[i][1]} mix ${mix.toFixed(1)}`);
  if (w - m < TARGET.under[0] || w - m > TARGET.under[1]) bad.push(`${stages[i][1]} music ${(m - w).toFixed(1)} against the world`);
  if (top < TARGET.onTop) bad.push(`${stages[i][1]} music on top ${(top * 100).toFixed(0)} %`);
  if (sp < TARGET.spread) bad.push(`${stages[i][1]} spread ${sp.toFixed(1)}`);
}
for (const e of r.ev) if (e[1] === 'RADIO' && e[2] > 0) {
  const a = Math.round((e[0] + 0.12) * 10), z = Math.min(V.length, Math.round(e[3] * 10)); let mx = 0; for (let k = a; k < z; k++) mx = Math.max(mx, V[k]);
  const s = []; for (let k = a; k < z; k++) if (V[k] > mx * 0.02) s.push(10 * Math.log10(V[k] / Rn[k])); if (s.length < 5) continue;
  const q = pct(s, 0.5); console.log(`LEDGER at ${e[0].toFixed(1)} s, ${e[2]} s long: ${q.toFixed(1)} dB over the rest (worst tenth ${pct(s, 0.1).toFixed(1)})`); if (q < TARGET.speech) bad.push(`line at ${e[0]} s: ${q.toFixed(1)} dB`);
}
let last = ''; const cues = []; for (const m of r.mus) { const k = `${m[1]}:${m[2]}`; if (k !== last) { cues.push(`${m[0]} ${k}`); last = k; } } console.log('score: ' + cues.join(' | '));
console.log(bad.length ? 'MISSED: ' + bad.join('; ') : 'all targets met');
process.exit(has('strict') && bad.length ? 1 : 0);

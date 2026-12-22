#!/usr/bin/env node
// tools/sfx_mix.mjs — render the REAL mixer (src/audio/engine.js) offline with the shipped samples and
// measure what reaches the player's ears. Owner: audio designer.
//
//   node tools/sfx_mix.mjs [--out .shots/mix]
//
// Writes <out>/solo.json (every id alone through the master chain), <out>/scene_*.wav (a scripted fight
// per act: full mix, the same with the score muted, the score alone) and prints a loudness table.
// Headless Chromium + OfflineAudioContext; nobody listens, so everything is judged by numbers.
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { start as startServer } from './serve.mjs';
import { CHROMIUM_ARGS } from './shoot.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const oi = process.argv.indexOf('--out');
const OUT = path.resolve(ROOT, oi >= 0 ? process.argv[oi + 1] : '.shots/mix');
fs.mkdirSync(OUT, { recursive: true });

async function page() {
  const { AudioEngine, MIXER } = await import('/src/audio/engine.js');
  const { SFX_TABLE } = await import('/src/audio/sfx_table.js');
  const { MANIFEST } = await import('/src/manifest.js');
  const { SCORE } = await import('/src/audio/score.js').catch(() => ({ SCORE: null }));
  const { jetTargets, makeJetTargets } = await import('/src/audio/beds.js');
  const SR = 48000, dec = new OfflineAudioContext(1, 1, SR);
  const load = async (u) => dec.decodeAudioData(await (await fetch('/' + u)).arrayBuffer());
  const sets = {}, bad = [];
  for (const id in SFX_TABLE) {
    sets[id] = [];
    for (let k = 1; k <= SFX_TABLE[id].n; k++) {
      try {
        const b = await load(MANIFEST[`sfx_${id}_${k}`].url);
        sets[id].push(b);
        const d = b.duration - SFX_TABLE[id].dur - (SFX_TABLE[id].loop ? 0.2 : 0);
        if (d > 0.03 || b.numberOfChannels !== SFX_TABLE[id].ch) bad.push(`${id}_${k}: ${b.duration}s ${b.numberOfChannels} ch`);
      } catch (e) { bad.push(`${id}_${k}: ${e.message}`); }
    }
  }
  const engine = (T) => {
    const ac = new OfflineAudioContext(2, Math.ceil(T * SR), SR);
    const E = new AudioEngine(ac);
    for (const id in sets) E.addSet(id, sets[id]);
    return { ac, E };
  };
  const b64 = (buf) => {
    const n = buf.length, a = new Int16Array(n * 2), l = buf.getChannelData(0), r = buf.getChannelData(1);
    for (let i = 0; i < n; i++) { a[2 * i] = Math.max(-1, Math.min(1, l[i])) * 32767; a[2 * i + 1] = Math.max(-1, Math.min(1, r[i])) * 32767; }
    const u = new Uint8Array(a.buffer); let s = '';
    for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768));
    return btoa(s);
  };
  const out = { bad, solo: {}, scenes: {} };
  // every id alone at 12 m in front of the camera
  const ids = Object.keys(SFX_TABLE).filter((i) => !SFX_TABLE[i].loop);
  for (const id of ids) {
    const { ac, E } = engine(Math.min(9, SFX_TABLE[id].dur + 1));
    E.amb.out.gain.value = 0;
    E.play(id, { pos: { x: 0, y: 0, z: -12 } }, 0.05);
    out.solo[id] = b64(await ac.startRendering());
  }
  // scripted fights: same events, per act bed + score
  const ACTS = { mt_squad: ['dusk', 'act1'], relays: ['storm', 'act2'], heavy: ['night', 'act3'], boss: ['furnace', 'act4'] };
  for (const act in ACTS) {
    const [mood, cue] = ACTS[act];
    let stems = null;
    try { stems = [await load(`assets/audio/score/${cue}_base.ogg`), await load(`assets/audio/score/${cue}_add.ogg`)]; } catch (e) { /* cue not rendered yet */ }
    for (const mode of ['full', 'sfx', 'score']) {
      if (!stems && mode === 'score') continue;
      const T = 20, { ac, E } = engine(T);
      E.setMood(mood, 0);
      if (stems && mode !== 'sfx') for (const b of stems) { const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = b; g.gain.value = SCORE ? SCORE.gain : 1; s.connect(g); g.connect(E.bus.music); s.start(0, 24); }
      if (mode === 'score') { for (const b of ['sfx', 'impact', 'bed', 'amb', 'stinger', 'ui']) E.bus[b].gain.value = 0; }
      const P = (id, t, x = 0, z = -4, v, p) => E.play(id, { pos: { x, y: 2, z }, volume: v, pitch: p }, t);
      // booster under everything
      const jt = makeJetTargets(), m = { mode: 'boost', speedH: 60, vy: 0, abCharging: false, abCharge: 0, skid: 0 };
      for (let i = 0; i < T * 30; i++) {
        const t = i / 30; m.mode = t > 14 && t < 16.5 ? 'ab' : (t > 3 && t < 3.25) || (t > 9 && t < 9.25) ? 'qb' : t > 1 ? 'boost' : 'walk'; m.speedH = m.mode === 'ab' ? 125 : m.mode === 'walk' ? 8 : 62;
        E.jet.set(jetTargets(m, jt), t, 0.06);
      }
      const ev = [];
      for (let i = 0; i < 8; i++) ev.push(['rifle', 1.5 + i * 0.294, 1, -5]);
      ev.push(['rifle_tail', 3.9]); ev.push(['qb', 3]); ev.push(['qb', 9]);
      for (let i = 0; i < 5; i++) ev.push(['enemy_gun', 4.2 + i * 0.12, 60, -70], ['whiz', 4.35 + i * 0.12, 3, -3], ['impact_ground', 4.4 + i * 0.12, 6, -8]);
      ev.push(['cannon', 6, 1, -4], ['cannon_tail', 6], ['explosion_large', 6.5, -20, -90]);
      for (let i = 0; i < 6; i++) ev.push(['missile_launch', 8 + i * 0.07, -1, -3], ['explosion_small', 9.6 + i * 0.11, 10 + i, -80]);
      ev.push(['blade', 11, -2, -5], ['blade_hit', 11.18, 0, -9], ['damage_taken', 12.4], ['ab_start', 13.4], ['land', 17, 0, -5]);
      if (act === 'relays') ev.push(['thunder_near', 5.2], ['thunder_far', 15], ['power_down', 12], ['steel_collapse', 12.6, 30, -90]);
      if (act === 'heavy') { for (let i = 0; i < 6; i++) ev.push(['heavy_stomp', 1 + i * 1.1, 20, -60]); for (let i = 0; i < 20; i++) ev.push(['heavy_rotary', 9.8 + i * 0.09, 25, -60]); ev.push(['mortar_launch', 13, 20, -60], ['mortar_whistle', 14.1, 2, -12], ['explosion_large', 15.7, 2, -16], ['shield_break', 18, 20, -50]); }
      if (act === 'boss') ev.push(['slag_warn', 12.6, 10, -14], ['slag_erupt', 14, 10, -14]);
      // offline: duck automation needs events in time order
      ev.sort((a, b) => a[1] - b[1]);
      for (const e of ev) { E.lastPlay.delete(e[0]); P(e[0], e[1], e[2], e[3]); }
      out.scenes[`${act}_${mode}`] = b64(await ac.startRendering());
    }
  }
  return out;
}

const srv = await startServer({ port: 0, root: ROOT, quiet: true });
const url = srv.url || `http://localhost:${srv.port || srv.address().port}`;
const br = await chromium.launch({ args: CHROMIUM_ARGS });
const pg = await br.newPage();
pg.on('console', (m) => { if (['error', 'warning'].includes(m.type())) console.log('[page]', m.text()); });
pg.on('pageerror', (e) => console.log('[page error]', e.message));
await pg.route('**/__mix.html', (r) => r.fulfill({ contentType: 'text/html', body: fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8').match(/<script type="importmap">[\s\S]*?<\/script>/)?.[0] || '' }));
await pg.goto(`${url.replace(/\/$/, '')}/__mix.html`);
const res = await pg.evaluate(page);
await br.close();
(srv.close || srv.stop || (() => {})).call(srv);
const wav = (s) => { const d = Buffer.from(s, 'base64'), h = Buffer.alloc(44); h.write('RIFF', 0); h.writeUInt32LE(36 + d.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(2, 22); h.writeUInt32LE(48000, 24); h.writeUInt32LE(192000, 28); h.writeUInt16LE(4, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(d.length, 40); return Buffer.concat([h, d]); };
for (const k in res.solo) fs.writeFileSync(path.join(OUT, `solo_${k}.wav`), wav(res.solo[k]));
for (const k in res.scenes) fs.writeFileSync(path.join(OUT, `scene_${k}.wav`), wav(res.scenes[k]));
console.log(res.bad.length ? `DECODE PROBLEMS:\n${res.bad.join('\n')}` : `all samples decode with the expected length and channels`);
console.log(`${Object.keys(res.solo).length} solos, ${Object.keys(res.scenes).length} scenes -> ${OUT}`);
process.exit(res.bad.length ? 1 : 0);

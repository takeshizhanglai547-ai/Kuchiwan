// Recorded score: cue table, Ogg re-wrapping and the piece grid (src/audio/score.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MANIFEST } from '../src/manifest.js';
import { parseOpus, buildOgg, pieceRange, pieceGrid, CUE_OF, SCORE, PLAN, ScorePlayer } from '../src/audio/score.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (id) => { const b = fs.readFileSync(path.join(root, MANIFEST[id].url)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
const T = JSON.parse(Buffer.from(read('music_cues')).toString('utf8'));
const ids = (n) => Object.keys(T[n].files).map((k) => `music_${n}${Object.keys(T[n].files).length > 1 ? '_' + k : ''}`);

test('every cue exists, is in the manifest and covers its loop with wrapped audio on both sides', () => {
  for (const n of ['title', 'briefing', 'act1', 'act2', 'act3', 'act4', 'boss2', 'victory', 'defeat', 'results']) {
    const c = T[n]; assert.ok(c, `no cue ${n}`);
    for (const id of ids(n)) {
      assert.ok(MANIFEST[id], `manifest lacks ${id}`);
      const op = parseOpus(read(id));
      assert.equal(op.channels, 2);
      const have = op.packets.length * 960 - op.preSkip;
      assert.ok(have >= c.start + c.samples + (c.loop ? 12000 : 0), `${id}: ${have} samples`);
    }
    if (c.loop) assert.ok(Math.abs(c.samples - (c.bars * c.beatsPerBar * 60 / c.bpm) * 48000) < 1, `${n}: whole bars`);
  }
  for (const id of Object.values(CUE_OF)) assert.ok(T[id].files.base && T[id].files.add && T[id].files.lead, `${id} has calm, drive and lead stems`);
});

test('the score stays inside its 13 MB', () => {
  let n = 0; for (const id in MANIFEST) if (/^music_/.test(id)) n += fs.statSync(path.join(root, MANIFEST[id].url)).size;
  assert.ok(n < 13e6, `${(n / 1e6).toFixed(2)} MB`);
});

test('combat cues sit at -18 +-1 LUFS, true peak below -1 dBTP', () => {
  for (const n of ['act1', 'act2', 'act3', 'act4', 'boss2']) {
    assert.ok(Math.abs(T[n].lufs + 18) <= 1, `${n} ${T[n].lufs}`); assert.ok(T[n].truePeakDb <= -1, `${n} ${T[n].truePeakDb}`);
    if (T[n].calmLufs) assert.ok(T[n].calmLufs < T[n].lufs - 2, `${n}: calm is clearly quieter`);
  }
});

test('a re-wrapped piece is a valid Ogg stream with the same packets', () => {
  const op = parseOpus(read('music_act1_base')), g = pieceGrid(T.act1.samples / 48000);
  assert.ok(Math.abs(g[g.length - 1].b - T.act1.samples / 48000) < 1e-9); assert.ok(g.every((p, i) => !i || p.a === g[i - 1].b));
  const r = pieceRange(op, T.act1.start / 48000 + g[3].a, g[3].b - g[3].a + SCORE.xfade);
  assert.ok(r.offset >= 0.08 - 1e-9 && r.offset < 0.1 + 1e-9, `preroll ${r.offset}`);
  const q = parseOpus(buildOgg(op, r.a, r.b));
  assert.equal(q.preSkip, 0); assert.equal(q.packets.length, r.b - r.a);
  for (let i = 0; i < q.packets.length; i += 37) assert.deepEqual(q.packets[i], op.packets[r.a + i]);
});

// ------------------------------------------------------------------ the player, on a virtual clock
/** A fake AudioContext + a ScorePlayer whose decodes take `rig.delay` virtual seconds. */
function rigUp() {
  const P = () => ({ value: 1, setValueAtTime() {}, linearRampToValueAtTime() {}, setTargetAtTime() {}, cancelScheduledValues() {}, cancelAndHoldAtTime() {} });
  const rig = { t: 0, delay: 0.05, waits: [], frozen: false, double: 0 };
  const ctx = {
    get currentTime() { return rig.t; }, decodeAudioData() {},
    createGain: () => ({ gain: P(), connect() {}, disconnect() {} }),
    createBufferSource: () => { const s = { connect() {}, end: Infinity, stop(t = 0) { s.end = Math.min(s.end, t); }, start(when, off, dur) { s.when = when; if (!s.loop) s.end = Math.min(s.end, when + dur); } }; return s; },
  };
  const pl = new ScorePlayer(ctx, {}); clearInterval(pl.timer);
  const L = {};
  pl.game = { rawTime: 0, assets: {}, events: { on(n, f) { (L[n] ||= []).push(f); return () => {}; } }, mission: { logic: { current: { id: 'mt_squad' } } } };
  const load = pl._load; pl._load = async () => {}; pl.bind(pl.game); pl._load = load;
  pl.table = T; pl.synth = null; pl.fail = (e) => { throw e; };
  pl._streams = async (c) => Object.fromEntries(Object.keys(T[c].files).map((k) => [k, {}]));
  pl._decode = (name, cue, streams) => new Promise((res) => rig.waits.push({ at: rig.t + rig.delay, go: () => res(Object.fromEntries(Object.keys(streams).map((k) => [k, { buf: { length: 1, numberOfChannels: 2, tag: name }, offset: 0 }]))) }));
  rig.pl = pl; rig.emit = (n, e) => { for (const f of L[n] || []) f(e || {}); };
  /** Advance; returns the longest time without a playing, un-stopped voice. */
  rig.run = async (sec) => {
    let gap = 0, worst = 0;
    for (const end = rig.t + sec; rig.t < end;) {
      rig.t += 0.1; pl.game.rawTime = rig.t;
      if (!rig.frozen) {                                            // frozen = the main thread hangs, only the audio thread runs
        for (const w of rig.waits.splice(0)) if (w.at <= rig.t) w.go(); else rig.waits.push(w);
        for (let i = 0; i < 12; i++) await null;
        pl.tick();
        for (let i = 0; i < 12; i++) await null;
      }
      const sounding = (v) => v.live.filter((r) => rig.t >= r.src.when - 1e-6 && rig.t <= r.src.end).length / Object.keys(v.streams).length;
      const on = pl.voices.some((v) => !v.dead && rig.t < v.stopAt + 0.3 && sounding(v));
      if (pl.voices.some((v) => !v.dead && sounding(v) > 1)) { if (++rig.double > 1) assert.fail('guard and piece play together'); } else rig.double = 0;
      gap = on ? 0 : gap + 0.1; worst = Math.max(worst, gap);
    }
    return worst;
  };
  return rig;
}

test('pieces of the shipped cues hold whole bars', () => {
  for (const n in T) if (T[n].loop) { const g = pieceGrid(T[n].samples / 48000, SCORE.chunk, T[n].bars), b = (60 / T[n].bpm) * 4, k = g[0].b / b; assert.ok(Math.abs(k - Math.round(k)) < 1e-6 && g[0].b > 3 && g[0].b < 9, `${n} ${g[0].b}`); }
});

test('no silence: a late cue change, a stalled decoder, the outcome', async () => {
  const r = rigUp(), pl = r.pl;
  pl.setState('combat'); await r.run(3);
  assert.equal(pl.cur.name, 'act1');
  assert.ok(await r.run(130) < 0.15, 'across the loop point');
  r.delay = 6; pl.primed.clear();                                   // the next act is not decoded yet: act 1 plays on
  pl.game.mission.logic.current.id = 'relays'; r.emit('mission:stage'); pl.setState('combat2');
  assert.ok(await r.run(4) < 0.15); assert.equal(pl.cur.name, 'act1');
  r.delay = 0.05; assert.ok(await r.run(12) < 0.15, 'change of act'); assert.equal(pl.cur.name, 'act2');
  await r.run(20); r.delay = 45;                                    // decoder stalls for 45 s
  assert.ok(await r.run(44) < 0.15, 'stalled decoder'); assert.ok(pl.info().rescues > 0);
  r.delay = 0.05; assert.ok(await r.run(60) < 0.15, 'recovery');
  r.frozen = true; assert.ok(await r.run(90) < 0.15, 'main thread hangs for 90 s'); r.frozen = false;
  assert.ok(await r.run(20) < 0.15, 'back again'); assert.ok(pl.cur.guardAt > r.t + 5, 'the guard waits behind the ring again');
  pl.primed.clear(); r.delay = 3; r.emit('mission:failed'); pl.setState('silent');
  assert.ok(await r.run(5) < 0.15, 'outcome stinger'); assert.equal(pl.info().cue, 'defeat'); r.delay = 0.05;
  await r.run(0.3); r.frozen = true; assert.ok(await r.run(60) < 0.15, 'the results follow by themselves'); r.frozen = false;
  pl.setState('aftermath'); assert.ok(await r.run(30) < 0.15, 'results'); assert.equal(pl.info().cue, 'results');
  // a retry before the results have begun: the act opens, the stinger and the results go
  r.emit('session:start'); r.emit('mission:stage'); pl.setState('combat2'); assert.ok(await r.run(10) < 0.15); assert.equal(pl.cur.name, 'act2');
  r.emit('mission:failed'); pl.setState('silent'); await r.run(3); assert.equal(pl.info().cue, 'defeat');
  r.emit('session:start'); r.emit('mission:stage'); pl.setState('combat2'); assert.ok(await r.run(3) < 0.15, 'retry'); assert.equal(pl.info().cue, 'act2');
  await r.run(3); assert.equal(pl.voices.length, 1);
  pl.dispose();
});

test('act 3 waits for the BULWARK and drops exactly on its stinger, or comes in by itself', async () => {
  for (const intro of [true, false]) {
    const r = rigUp(), pl = r.pl;
    pl.game.mission.logic.current.id = 'relays'; pl.setState('combat2'); await r.run(20);
    pl.game.mission.logic.current.id = 'heavy'; r.emit('mission:stage'); pl.setState('boss');
    assert.ok(await r.run(5) < 0.15); assert.equal(pl.cur.name, 'act2');
    if (intro) {
      const at = r.t + 0.504; r.emit('heavy:intro'); pl.jump(0, at, 'act3');
      assert.ok(await r.run(4) < 0.15); assert.equal(pl.cur.name, 'act3'); assert.ok(Math.abs(pl.cur.t0 - at) < 1e-6);
      pl.jump(0, r.t + 0.8, 'act3'); assert.ok(await r.run(4) < 0.15, 're-timed');
    } else {
      let gap = 0;                                                  // it is due on the next bar line; a stinger then moves it
      while (pl.cur.name !== 'act3' && r.t < 60) gap = Math.max(gap, await r.run(0.1));
      const old = pl.cur.t0, at = old + 0.9; assert.ok(old > r.t && gap < 0.15);
      pl.jump(0, at, 'act3');
      assert.ok(await r.run(6) < 0.15, 'the cue before it plays on'); assert.ok(Math.abs(pl.cur.t0 - at) < 1e-6);
    }
    pl.dispose();
  }
});

test('every planned climax lies on the piece grid of its cue', () => {
  for (const cue in PLAN) for (const beat in PLAN[cue]) {
    const c = T[cue], sec = c.sections.find((x) => x.name === PLAN[cue][beat]); assert.ok(sec, `${cue}: no section ${PLAN[cue][beat]}`);
    const g = pieceGrid(c.samples / 48000, SCORE.chunk, c.bars), at = sec.bar * 240 / c.bpm;
    assert.ok(g.some((p) => Math.abs(p.a - at) < 1e-4), `${cue}/${beat} at bar ${sec.bar}`);
  }
});

test('the stems follow the fight and the climax lands on a bar line without a gap', async () => {
  const r = rigUp(), pl = r.pl, far = { alive: true, type: 'mt', pos: { x: 300, z: 0 } }, near = { alive: true, type: 'mt', pos: { x: 30, z: 0 } };
  pl.game.player = { pos: { x: 0, z: 0 } }; pl.game.enemies = { list: [] };
  const cuts = []; pl.onCut = (t) => cuts.push(t);
  pl.setState('combat'); await r.run(12);
  assert.ok(pl.heat < 0.15 && pl.stemGain('lead', pl.cur.streams) === 0 && pl.stemGain('add', pl.cur.streams) < 0.05, `calm ${pl.heat}`);
  pl.game.enemies.list.push(far); await r.run(6);
  assert.ok(pl.stemGain('add', pl.cur.streams) > 0.3 && pl.stemGain('lead', pl.cur.streams) < 0.2, `approach ${pl.heat}`);
  pl.game.enemies.list.push(near, near, near); for (let i = 0; i < 20; i++) { r.emit('actor:hit', { target: near }); await r.run(0.2); }
  assert.ok(pl.stemGain('lead', pl.cur.streams) > 0.9, `fight ${pl.heat}`);
  const v = pl.cur, sec = T.act1.sections.find((x) => x.name === PLAN.act1.last);
  r.emit('mission:progress', { id: 'mt_squad', progress: 6, count: 8 });
  assert.ok(await r.run(4) < 0.15, 'the cut has no gap');
  assert.equal(cuts.length, 1); assert.equal(pl.info().section, sec.name);
  const k = (cuts[0] - v.t0) / v.bar; assert.ok(Math.abs(k - Math.round(k)) < 1e-4, 'on a bar line');
  assert.ok(Math.abs(((cuts[0] - pl.cur.t0) % pl.cur.D) - sec.bar * v.bar) < 1e-4);
  r.emit('mission:progress', { id: 'mt_squad', progress: 7, count: 8 }); await r.run(2); assert.equal(cuts.length, 1, 'once per act');
  assert.ok(await r.run(120) < 0.15, 'and it loops from there');
  pl.game.enemies.list.length = 0; await r.run(4); assert.ok(pl.stemGain('lead', pl.cur.streams) < 0.05, `after the last one ${pl.heat}`);
  pl.dispose();
});

test('the limiter release cuts the music dead, phase 2 opens on its hit', async () => {
  const r = rigUp(), pl = r.pl, boss = { alive: true, type: 'boss', phase: 0, state: 'fight', ap: 1, apMax: 1, pos: { x: 30, z: 0 } };
  pl.game.player = { pos: { x: 0, z: 0 } }; pl.game.enemies = { list: [boss] }; pl.game.mission.logic.current.id = 'boss';
  let at = 0; pl.onCut = (t, limiter) => { if (limiter) at = t; };
  r.emit('boss:intro', { boss }); pl.setState('boss'); pl.jump(0, r.t + 0.9, 'act4'); await r.run(10); assert.equal(pl.cur.name, 'act4');
  boss.state = 'transition'; const t0 = r.t, gap = await r.run(3);
  assert.equal(pl.cur.name, 'boss2'); assert.ok(at > t0 + 1.4 && at < t0 + 2, `hit ${at - t0}`); assert.ok(gap > 0.5 && gap < 1.7, `hole ${gap}`);
  boss.phase = 1; boss.state = 'fight'; assert.ok(await r.run(20) < 0.15); pl.dispose();
});

// Recorded score: cue table, Ogg re-wrapping and the piece grid (src/audio/score.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MANIFEST } from '../src/manifest.js';
import { parseOpus, buildOgg, pieceRange, pieceGrid, CUE_OF, SCORE } from '../src/audio/score.js';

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
  for (const id of Object.values(CUE_OF)) assert.ok(T[id].files.base && T[id].files.add, `${id} has calm + full stems`);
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

// BasouWaves.h の突き合わせに使う「正しい答え」を、Web版の計算（src/world/hydro.js）そのもので作る。
// 使い方: node waves_ref.mjs <basou のフォルダ> <書き出すファイル>   （tests/test_waves.py が呼ぶ）
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const [, , root, out] = process.argv;
const load = (f) => import(pathToFileURL(path.join(root, 'src/world', f)).href);
const { HeightGrid } = await load('geom.js');
const { Hydro } = await load('hydro.js');
const file = (f) => { const b = readFileSync(path.join(root, 'data', f)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
const W = JSON.parse(readFileSync(path.join(root, 'data/world.json'), 'utf8')), hm = W.heightmap;
const H = HeightGrid.fromU16(new Uint16Array(file('heightmap.bin')), hm.min, hm.max, hm.size, hm.cell), hy = new Hydro(file('water.bin'), H);

// 毎回同じ点が出る乱数
let s = 20261224; const rnd = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const P = [], half = -H.o, sm = hy.sm;
// 川: 行と岸からの割合を選び、岸の外も少し混ぜる。段差のある行とその前後は必ず入れる
for (const r of hy.rivers) {
  const put = (i, n) => { const a = i * r.nn, b = a + r.nn - 1; P.push([r.x[a] + (r.x[b] - r.x[a]) * n + (rnd() - 0.5) * 0.8, r.z[a] + (r.z[b] - r.z[a]) * n + (rnd() - 0.5) * 0.8]); };
  for (let k = 0; k < 9000; k++) put(Math.min(r.ns - 1, rnd() * r.ns | 0), rnd() * 1.1 - 0.05);
  for (const row of [0, r.ns - 2, r.ns - 1, ...r.brk]) for (let k = 0; k < 60; k++) put(Math.max(0, Math.min(r.ns - 1, row + (rnd() * 5 | 0) - 2)), rnd());
}
// 海: 升目の中と外、沖の端の混ぜ合わせ、波打ち際
if (sm) {
  const x1 = sm.x0 + (sm.nx - 1) * sm.cell, z1 = sm.z0 + (sm.nz - 1) * sm.cell;
  for (let k = 0; k < 16000; k++) P.push([sm.x0 - 20 + rnd() * (x1 - sm.x0 + 40), sm.z0 - 10 + rnd() * (z1 - sm.z0 + 60)]);
  for (const [cx, cz] of W.sea?.coast || []) for (let k = 0; k < 14; k++) P.push([cx + (rnd() - 0.5) * 16, cz + (rnd() - 0.5) * 16]);
}
// そのほか、村のどこでも
for (let k = 0; k < 6000; k++) P.push([(rnd() * 2.2 - 1.1) * half, (rnd() * 2.2 - 1.1) * half]);

const T = [0, 0.37, 3.9, 12.25, 61.7, 743.11, 3600.5, 86399.75, 604800.125], F = 17, buf = new Float64Array(2 + P.length * T.length * F), f = { x: 0, z: 0 }, N = NaN;
buf[0] = F; buf[1] = P.length * T.length; let o = 2;
for (const t of T) for (const [x, z] of P) {
  hy.setTime(t); const g = H.at(x, z), r = hy.river(x, z), rv = r ? [r.y, r.u, r.v, r.sea, r.foam, r.fade] : [N, N, N, N, N, N]; hy.crest = N; const sea = hy.sea(x, z), cr = sea == null ? N : hy.crest;
  const y = hy.at(x, z), kind = y == null ? 0 : hy.kind === 'river' ? 1 : 2; hy.flow(x, z, f);
  buf.set([x, z, t, g, y ?? N, kind, f.x, f.z, sea ?? N, cr, ...rv, hy.ph[4]], o); o += F;
}
writeFileSync(out, Buffer.from(buf.buffer));
console.log(JSON.stringify({ points: P.length, times: T.length, rivers: hy.rivers.map((r) => r.id), sea: !!sm }));

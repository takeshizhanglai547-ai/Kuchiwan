// meshoptimizer による簡略化: node simp.mjs in.json (raw buffers) → 各LODの index
import fs from 'node:fs'; import { createRequire } from 'node:module';
const NM = process.env.NPM_DIR || '/tmp/claude-0/s/591176821164/scratchpad/npm/node_modules';
const { MeshoptSimplifier: S } = await import(NM + '/meshoptimizer/index.js'); await S.ready;
const f = process.argv[2], j = JSON.parse(fs.readFileSync(f, 'utf8'));
const buf = (n, T) => { const b = fs.readFileSync(n); return new T(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
const out = [];
for (const m of j) {
  const pos = buf(m.pos, Float32Array), idx = buf(m.idx, Uint32Array), at = buf(m.attr, Float32Array), lock = buf(m.lock, Uint8Array); const r = [];
  let cur = idx;
  for (const t of m.targets) {
    const n = Math.min(cur.length, Math.floor(t) * 3);
    let [res, err] = S.simplifyWithAttributes(cur, pos, 3, at, m.stride, m.weights, lock, n, 1e9, []);
    // 縫い目（UVの切れ目）で減らし切れない遠景は、切れ目をまたいで縮め、それでも多ければ粗い方式へ
    if (r.length && n && res.length > n * 1.08) { const q = S.simplifyWithAttributes(cur, pos, 3, at, m.stride, m.weights, null, n, 1e9, ['Permissive']); if (q[0].length < res.length) [res, err] = q; if (res.length > n * 1.25) { const z = S.simplifySloppy(cur, pos, 3, null, n, 1e9); if (z[0].length) [res, err] = z; } }
    r.push({ idx: Array.from(res), err }); cur = idx;
  }
  out.push(r);
}
fs.writeFileSync(f + '.out', JSON.stringify(out));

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
    const [res, err] = S.simplifyWithAttributes(cur, pos, 3, at, m.stride, m.weights, lock, n, 1e9, []);
    r.push({ idx: Array.from(res), err }); cur = idx;
  }
  out.push(r);
}
fs.writeFileSync(f + '.out', JSON.stringify(out));

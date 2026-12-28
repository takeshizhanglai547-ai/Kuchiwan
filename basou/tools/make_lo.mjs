#!/usr/bin/env node
// 画質「軽い」(スマホ)用: 配信GLB/画像のテクスチャだけを縮めた版を assets/lo/ に作る。形・ノード・骨は同じ。
//   node tools/make_lo.mjs [id ...]     (manifest で lo を持つもの。既定の上限 1024px、entry.loMax で個別指定)
import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path'; import { MANIFEST } from '../src/manifest.js';
const R = path.resolve(import.meta.dirname, '..'), NM = process.env.BASOU_NPM || '/tmp/claude-0/s/591176821164/scratchpad/npm/node_modules/', rq = createRequire(NM + 'x.js'), im = (p) => import(rq.resolve(p));
const { NodeIO } = await im('@gltf-transform/core'), { ALL_EXTENSIONS } = await im('@gltf-transform/extensions'), { MeshoptEncoder, MeshoptDecoder } = await im('meshoptimizer'), sharp = (await im('sharp')).default;
await MeshoptEncoder.ready; await MeshoptDecoder.ready; const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const only = process.argv.slice(2);
for (const [id, e] of Object.entries(MANIFEST)) {
  if (!e.lo || (only.length && !only.includes(id))) continue; if (id === 'buildings') { console.log('buildings は blender/world/lite.sh が別に作る(瓦と波板を絵にした軽い形)'); continue; } const src = path.join(R, e.url), dst = path.join(R, e.lo), max = e.loMax || 1024; if (!fs.existsSync(src)) { console.log('skip', id); continue; } fs.mkdirSync(path.dirname(dst), { recursive: true });
  const shrink = async (b, w) => { const m = await sharp(b).metadata(); const k = Math.min(1, w / Math.max(m.width, m.height)); return k < 1 ? sharp(b).resize({ width: Math.max(4, Math.round(m.width * k)), kernel: 'lanczos3' }).webp({ quality: 78, alphaQuality: 80, effort: 5, smartSubsample: true }).toBuffer() : b; };
  if (e.type === 'gltf') { const d = await io.read(src); for (const t of d.getRoot().listTextures()) { const o = Buffer.from(t.getImage()), n = await shrink(o, /base|col|skin|diff/i.test(t.getName()) ? max : /^char_/.test(id) && /^(c\d|head_c|hair)$/.test(t.getName()) ? (/_(ume|kiyo)$/.test(id) ? max : max * .75) : max / 2); if (n !== o) t.setImage(n).setMimeType('image/webp'); } await io.write(dst, d); }
  else fs.writeFileSync(dst, await shrink(fs.readFileSync(src), max));
  console.log(id, (fs.statSync(src).size / 1e6).toFixed(2), '->', (fs.statSync(dst).size / 1e6).toFixed(2), 'MB');
}

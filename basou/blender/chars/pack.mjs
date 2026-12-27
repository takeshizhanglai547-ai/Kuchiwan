// 非圧縮GLB → 実行用（WebP + 量子化 + meshopt）。 node pack.mjs <rawDir> <outDir> <npmDir> [id,...]
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { pathToFileURL } from 'node:url'; import zlib from 'node:zlib';
const [raw, out, npm, ids] = process.argv.slice(2), rq = createRequire(path.join(npm, 'x.js')), im = async (n) => import(pathToFileURL(rq.resolve(n)).href);
const { NodeIO } = await im('@gltf-transform/core'), { ALL_EXTENSIONS, EXTMeshoptCompression } = await im('@gltf-transform/extensions'), F = await im('@gltf-transform/functions'), { MeshoptEncoder, MeshoptDecoder } = await im('meshoptimizer'), sharp = (await im('sharp')).default;
const q0 = (n, h) => n === 'head_c' ? (h ? 82 : 78) : n === 'head_n' ? (h ? 72 : 66) : n === 'head_orm' ? 55 : n === 'hair' ? 80 : /^c/.test(n) ? (h ? 84 : 78) : n === 'n' ? (h ? 74 : 66) : 60;
await MeshoptEncoder.ready; await MeshoptDecoder.ready; const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
fs.mkdirSync(out, { recursive: true }); let tot = 0;
for (const f of fs.readdirSync(raw).filter((f) => f.endsWith('.glb') && (!ids || ids.split(',').includes(f.slice(0, -4))))) {
  const doc = await io.read(path.join(raw, f)), hero = /^(ume|kiyo)/.test(f), root = doc.getRoot();
  for (const t of root.listTextures()) { const n = t.getName(), q = q0(n, hero); t.setImage(await sharp(Buffer.from(t.getImage())).webp({ quality: q, alphaQuality: 70, effort: 6, smartSubsample: /^c|head_c/.test(n) }).toBuffer()).setMimeType('image/webp'); }
  if (root.listTextures().length) { const { EXTTextureWebP } = await im('@gltf-transform/extensions'); doc.createExtension(EXTTextureWebP).setRequired(true); }
  if (root.listMeshes().length) await doc.transform(F.reorder({ encoder: MeshoptEncoder }), F.quantize({ quantizationVolume: 'scene', quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 12, quantizeWeight: 8, cleanup: false }), F.prune({ propertyTypes: ['Accessor'], keepExtras: true, keepLeaves: true, keepAttributes: true, keepSolidTextures: true }));
  else for (const a of root.listAnimations()) for (const c of a.listChannels()) { const s = c.getSampler().getOutput(); if (c.getTargetPath() === 'rotation' && s.getComponentType() === 5126) { const A = s.getArray(), B = new Int16Array(A.length); for (let i = 0; i < A.length; i++) B[i] = Math.round(Math.max(-1, Math.min(1, A[i])) * 32767); s.setArray(B).setNormalized(true); } }
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
  const b = Buffer.from(await io.writeBinary(doc)), gz = zlib.gzipSync(b, { level: 9 }).length; tot += gz; fs.writeFileSync(path.join(out, f), b); console.log(f, b.length, 'gz', gz);
}
console.log('total gz', (tot / 1e6).toFixed(3), 'MB');

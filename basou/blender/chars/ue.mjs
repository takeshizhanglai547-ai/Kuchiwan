// UE取り込み用: 圧縮拡張なしのGLB（LOD0のみ・テクスチャはPNG/JPEG）。 node ue.mjs <rawDir> <outDir> <npmDir>
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { pathToFileURL } from 'node:url';
const [raw, out, npm] = process.argv.slice(2), rq = createRequire(path.join(npm, 'x.js')), im = async (n) => import(pathToFileURL(rq.resolve(n)).href);
const { NodeIO } = await im('@gltf-transform/core'), F = await im('@gltf-transform/functions'), sharp = (await im('sharp')).default, io = new NodeIO(); fs.mkdirSync(out, { recursive: true }); let tot = 0;
for (const f of fs.readdirSync(raw).filter((f) => f.endsWith('.glb'))) {
  const doc = await io.read(path.join(raw, f)), r = doc.getRoot(); for (const n of r.listNodes()) if (n.getName() === 'LOD1') { n.getMesh()?.dispose(); n.dispose(); }
  for (const t of r.listTextures()) { const s = sharp(Buffer.from(t.getImage())), a = (await s.stats()).isOpaque; if (a) t.setImage(await s.removeAlpha().jpeg({ quality: 93, chromaSubsampling: '4:4:4' }).toBuffer()).setMimeType('image/jpeg'); else t.setImage(await s.png({ compressionLevel: 9 }).toBuffer()).setMimeType('image/png'); }
  if (r.listMeshes().length) await doc.transform(F.prune({ keepExtras: true, keepLeaves: true, keepAttributes: true, keepSolidTextures: true }));
  const name = (f === 'anims.glb' ? 'A_basou_anims' : 'SK_' + f.slice(0, -4)) + '.glb', b = Buffer.from(await io.writeBinary(doc)); fs.writeFileSync(path.join(out, name), b); tot += b.length; console.log(name, b.length);
}
console.log('total MB', (tot / 1e6).toFixed(2));

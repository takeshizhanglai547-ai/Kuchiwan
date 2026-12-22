#!/usr/bin/env node
// Blender出力GLB → 配信用(meshopt+WebP+量子化)とUE用(無量子化+JPG)。 node pack.mjs <group> <in.glb> <out.glb> [ueout.glb]
import { createRequire } from 'node:module'; import fs from 'node:fs'; import zlib from 'node:zlib';
const NM = process.env.BASOU_NPM || '/tmp/claude-0/s/591176821164/scratchpad/npm/node_modules/'; const rq = createRequire(NM + 'x.js'); const im = async (p) => import(rq.resolve(p));
const { NodeIO, PropertyType } = await im('@gltf-transform/core'); const { ALL_EXTENSIONS } = await im('@gltf-transform/extensions'); const F = await im('@gltf-transform/functions'); const { MeshoptEncoder, MeshoptDecoder } = await im('meshoptimizer'); const sharp = (await im('sharp')).default;
const [, , g, inp, out, ue] = process.argv; await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
// テクスチャごとの解像度と品質
const T = { buildings: { trim_base: [2048, 52], trim_normal: [1024, 62], trim_orm: [512, 60], detail_base: [2048, 58] }, props: { trim_base: [1024, 64], trim_normal: [512, 74], trim_orm: [512, 60], detail_base: [1536, 70] }, vehicles: { detail_base: [1024, 72], trim_base: [1024, 64], trim_normal: [512, 74], trim_orm: [512, 60] }, nature: { leaf: [1024, 46, 50], bark: [512, 62], bill: [640, 50, 50] } }[g];
const doc = await io.read(inp), root = doc.getRoot();
for (const n of root.listNodes()) { const e = { ...n.getExtras() }; if (e.node) { n.setName(e.node); delete e.node; } n.setExtras(e); }
for (const m of root.listMeshes()) m.setName(''); for (const m of root.listMaterials()) m.setExtras({});
// 動く部品は量子化で原点がずれないよう、メッシュを子ノードへ移す
for (const n of root.listNodes()) { if (n.getMesh() && /^(WHEEL|STEER|DOOR|BLADE|BAR|SWING|NECK|HEAD|LEG|SHIN|TAIL|PEDAL|BOGIE|SIREN|TRACK)/.test(n.getName())) { const c = doc.createNode('m').setMesh(n.getMesh()); n.setMesh(null).addChild(c); } }
const key = (t) => (t.getName() || t.getURI() || '').replace(/\.\w+$/, '');
await doc.transform(F.dedup({ propertyTypes: [PropertyType.TEXTURE, PropertyType.MATERIAL, PropertyType.ACCESSOR] }), F.prune({ keepLeaves: true, keepAttributes: false, keepExtras: true }));
for (const m of root.listMeshes()) for (const p of m.listPrimitives()) for (const s of p.listSemantics()) if (/TANGENT|TEXCOORD_1|COLOR_1|_COL/.test(s)) p.setAttribute(s, null);
if (ue) { const d2 = F.cloneDocument(doc); for (const t of d2.getRoot().listTextures()) { const alpha = /leaf|bill/.test(key(t)); const im = sharp(Buffer.from(t.getImage())); t.setImage(alpha ? await im.png({ palette: true, quality: 90 }).toBuffer() : await im.jpeg({ quality: 90 }).toBuffer()).setMimeType(alpha ? 'image/png' : 'image/jpeg'); } await io.write(ue, d2); console.log(ue, (fs.statSync(ue).size / 1e6).toFixed(2), 'MB'); }
doc.createExtension(ALL_EXTENSIONS.find((e) => e.EXTENSION_NAME === 'EXT_texture_webp')).setRequired(true); let tb = 0;
for (const t of root.listTextures()) { const [w, q, aq = 80] = T[key(t)] || [1024, 70]; const b = await sharp(Buffer.from(t.getImage())).resize({ width: w, kernel: 'lanczos3', withoutEnlargement: true }).webp({ quality: q, effort: 6, alphaQuality: aq, smartSubsample: true }).toBuffer(); console.log('  tex', key(t), w, b.length); tb += b.length; t.setImage(b).setMimeType('image/webp').setURI(''); }
// 頂点色を目に見えない範囲で粗くして圧縮を効かせる(線形値: 暗部は細かく)
{ const seen = new Set(), st = (v) => { const k = v * 255, q = k < 24 ? 2 : k < 96 ? 4 : 6; return Math.min(1, Math.round(k / q) * q / 255); }; for (const m of root.listMeshes()) for (const p of m.listPrimitives()) { const a = p.getAttribute('COLOR_0'); if (!a || seen.has(a)) continue; seen.add(a); const e = []; for (let i = 0; i < a.getCount(); i++) { a.getElement(i, e); e[0] = st(e[0]); e[1] = st(e[1]); e[2] = st(e[2]); if (e.length > 3) e[3] = 1; a.setElement(i, e); } } }
await doc.transform(F.weld(), F.meshopt({ encoder: MeshoptEncoder, level: 'high', quantizePosition: g === 'buildings' ? 12 : 13, quantizeNormal: 8, quantizeTexcoord: g === 'nature' ? 13 : g === 'buildings' ? 11 : 12, quantizeColor: 8 }));
await io.write(out, doc); const b = fs.readFileSync(out); console.log(out, (b.length / 1e6).toFixed(3), 'MB  gz', (zlib.gzipSync(b, { level: 9 }).length / 1e6).toFixed(3), 'MB  tex', (tb / 1e6).toFixed(3), 'nodes', root.listNodes().length, 'mats', root.listMaterials().map((m) => m.getName()).join(','));

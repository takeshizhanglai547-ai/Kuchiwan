#!/usr/bin/env node
// 乗り物の仕上げ: OUT/v/<id>.glb を集める → 三角形数を上限まで見た目優先で間引く → 絵と塗りの設定を付ける → 配信用(meshopt+WebP)とUE用。
//   node carpack.mjs out.glb [ue.glb] [--ids=a,b] [--group=vehicles]      OLD_VEH=旧GLB で、まだ作り直していない車種を補う
import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto';
const NM = process.env.BASOU_NPM || '/tmp/claude-0/s/591176821164/scratchpad/npm/node_modules/'; const rq = createRequire(NM + 'x.js'); const im = async (p) => import(rq.resolve(p));
const { Document, NodeIO, PropertyType } = await im('@gltf-transform/core'), X = await im('@gltf-transform/extensions'), F = await im('@gltf-transform/functions'), { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier: MS } = await im('meshoptimizer'), sharp = (await im('sharp')).default;
await MeshoptEncoder.ready; await MeshoptDecoder.ready; await MS.ready;
const io = new NodeIO().registerExtensions(X.ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const S = process.env.BASOU_CARS || '/tmp/claude-0/s/591176821164/scratchpad/A2', O = S + '/out', CA = S + '/cache'; fs.mkdirSync(CA, { recursive: true });
const A = process.argv.slice(2), opt = Object.fromEntries(A.filter((a) => a.startsWith('--')).map((a) => a.slice(2).split('='))), [out, ue] = A.filter((a) => !a.startsWith('--'));
const AT = opt.atlas || 'car_atlas', BUDGET = +(opt.max || 29600), LODB = 2480, FINE = { bicycle: 12000, scooter: 14500, horse: 19000, combine: 21000, bulldozer: 21000, garbage: 23000, bus: 23000, train: 24000, tractor: 20000, sports: 23000 };
const TEX = { car_atlas_base: [2048, 82], car_atlas_normal: [2048, 76], car_atlas_orm: [1024, 68], car_tile_base: [1024, 80], car_tile_normal: [512, 84], car_tile_orm: [512, 72], car_decal: [1024, 74, 80], boat_base: [1024, 78], boat_normal: [1024, 72], boat_orm: [512, 64], boat_decal: [512, 74, 80], car_fur_base: [512, 72], car_fur_normal: [512, 76], detail_base: [1024, 72], trim_base: [1024, 64], trim_normal: [512, 74], trim_orm: [512, 60] };
const nm = (n) => n.getExtras().node || n.getName();
// ---- 集める
const doc = new Document(), root = doc.getRoot(), V = O + '/' + (opt.dir || 'v'), ids = opt.ids ? opt.ids.split(',') : fs.readdirSync(V).filter((f) => f.endsWith('.glb')).map((f) => f.slice(0, -4)).sort();
for (const id of ids) F.mergeDocuments(doc, await io.read(`${V}/${id}.glb`)); const have = new Set(ids);
if (process.env.OLD_VEH && !opt.ids) { const d = await io.read(process.env.OLD_VEH); for (const s of d.getRoot().listScenes()) for (const n of s.listChildren()) if (have.has(nm(n))) { n.traverse((c) => c.setMesh(null)); s.removeChild(n); } for (const m of d.getRoot().listMaterials()) m.setName('old:' + m.getName()); F.mergeDocuments(doc, d); }
{ const [a, ...r] = root.listScenes(); for (const s of r) { for (const n of s.listChildren()) { s.removeChild(n); a.addChild(n); } s.dispose(); } root.setDefaultScene(a); const [b, ...bs] = root.listBuffers(); for (const x of root.listAccessors()) x.setBuffer(b); for (const x of bs) x.dispose(); }
const scene = root.listScenes()[0];
// ---- 材質: 名前でまとめ、絵と塗りを付ける
{ const MATS = JSON.parse(fs.readFileSync(V + '/_mats.json')), ms = {}, tx = {}, TT = doc.createExtension(X.KHRTextureTransform), CC = doc.createExtension(X.KHRMaterialsClearcoat), IO = doc.createExtension(X.KHRMaterialsIOR);
  const tex = (f) => (tx[f] ||= doc.createTexture(f).setImage(fs.readFileSync(`${O}/${f}.png`)).setMimeType('image/png')), tile = (i) => i.setExtension('KHR_texture_transform', TT.createTransform().setScale([16, 16]));
  for (const m of root.listMaterials()) if (!m.getName().startsWith('old:')) ms[m.getName()] ||= m;
  for (const me of root.listMeshes()) for (const p of me.listPrimitives()) { const k = p.getMaterial(); if (k && !k.getName().startsWith('old:')) p.setMaterial(ms[k.getName()]); }
  for (const m of root.listMaterials()) if (!m.getName().startsWith('old:') && ms[m.getName()] !== m) m.dispose(); else if (m.getName().startsWith('old:')) m.setName(m.getName().slice(4));
  for (const [k, m] of Object.entries(ms)) { const d = MATS[k]; m.setMetallicFactor(0).setRoughnessFactor(d.rough ?? 1); const set = (pre, ns) => { m.setBaseColorTexture(tex(pre + '_base')).setNormalTexture(tex(pre + '_normal')).setNormalScale(ns); };
    if (d.tile) { set('car_tile', d.nscale); m.setMetallicRoughnessTexture(tex('car_tile_orm')); for (const i of [m.getBaseColorTextureInfo(), m.getNormalTextureInfo(), m.getMetallicRoughnessTextureInfo()]) tile(i); }
    if (d.atlas) { set(AT, 1); if (d.rough == null) m.setMetallicRoughnessTexture(tex(AT + '_orm')).setMetallicFactor(1); }
    if (d.fur) { set('car_fur', .8); for (const i of [m.getBaseColorTextureInfo(), m.getNormalTextureInfo()]) tile(i); }
    if (d.decal) m.setBaseColorTexture(tex(opt.atlas ? opt.atlas + '_decal' : 'car_decal')).setAlphaMode('BLEND');
    if (d.opacity) m.setBaseColorFactor([...d.color, d.opacity]).setAlphaMode('BLEND');
    if (d.coat) m.setExtension('KHR_materials_clearcoat', CC.createClearcoat().setClearcoatFactor(d.coat[0]).setClearcoatRoughnessFactor(d.coat[1]));
    if (d.ior) m.setExtension('KHR_materials_ior', IO.createIOR().setIOR(d.ior)); if (d.double) m.setDoubleSided(true); } }
// ---- 間引き: 位置のずれ(m)+法線・色・UVのずれを合わせた誤差が小さい所から。モデルごとに上限へ収まる最小の誤差を探す
const load = (p) => { const P = p.getAttribute('POSITION'), N = p.getAttribute('NORMAL'), C = p.getAttribute('COLOR_0'), U = p.getAttribute('TEXCOORD_0'), n = P.getCount(), pos = new Float32Array(n * 3), at = new Float32Array(n * 8), e = []; let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (let i = 0; i < n; i++) { P.getElement(i, e); for (let k = 0; k < 3; k++) { pos[i * 3 + k] = e[k]; lo[k] = Math.min(lo[k], e[k]); hi[k] = Math.max(hi[k], e[k]); } if (N) { N.getElement(i, e); at.set(e.slice(0, 3), i * 8); } if (C) { C.getElement(i, e); at.set(e.slice(0, 3).map(Math.sqrt), i * 8 + 3); } if (U) { U.getElement(i, e); at.set(e.slice(0, 2), i * 8 + 6); } }
  const x = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2], 1e-3), mt = p.getMaterial()?.getName() || '', wu = /paint|enamel|coat/.test(mt) ? .10 : /detail/.test(mt) ? .5 : .22; const lk = new Uint8Array(n); if (C && /paint|enamel/.test(mt)) { const M = new Map(); for (let i = 0; i < n; i++) { const k = [0, 1, 2].map((q) => Math.round(pos[i * 3 + q] * 2e3)).join(); const j = M.get(k); if (j == null) { M.set(k, i); continue; } const d = Math.abs(at[i * 8 + 3] - at[j * 8 + 3]) + Math.abs(at[i * 8 + 4] - at[j * 8 + 4]) + Math.abs(at[i * 8 + 5] - at[j * 8 + 5]); if (d > .35) lk[i] = lk[j] = 1; } }     // 塗り分けの境は動かさない
  return { p, lk, idx: new Uint32Array(p.getIndices().getArray()), pos, at, w: [.011, .011, .011, .010, .010, .010, wu, wu].map((v) => v / x), f: /detail/.test(mt) ? 0 : /lamp|tire/.test(mt) ? .7 : 1 }; };
const run = (q, e) => e <= 0 ? q.idx : MS.simplifyWithAttributes(q.idx, q.pos, 3, q.at, 8, q.w, q.lk, 0, e * q.f, ['ErrorAbsolute', 'Prune'])[0];
const store = (q, idx) => { const map = new Map(), ni = new Uint32Array(idx.length); for (let i = 0; i < idx.length; i++) { let k = map.get(idx[i]); if (k == null) map.set(idx[i], k = map.size); ni[i] = k; } const src = [...map.keys()];
  for (const s of q.p.listSemantics()) { const a = q.p.getAttribute(s), n = a.getElementSize(), o = a.getArray(), t = new o.constructor(src.length * n); src.forEach((v, i) => { for (let k = 0; k < n; k++) t[i * n + k] = o[v * n + k]; }); q.p.setAttribute(s, a.clone().setArray(t)); } q.p.setIndices(q.p.getIndices().clone().setArray(ni)); };
const fit = (prims, max, tag) => { const L = prims.map(load), T = (e) => L.reduce((a, q) => a + run(q, e).length / 3, 0), t0 = L.reduce((a, q) => a + q.idx.length / 3, 0); let e = 0; if (t0 > max) { let a = 0, b = .02; for (let i = 0; i < 9; i++) { const c = i ? (a + b) / 2 : .0008; if (T(c) > max) a = c; else b = c; if (!i && b === c) a = 0; } e = b; } else e = .00012; let t = 0; for (const q of L) { const r = run(q, e); t += r.length / 3; store(q, r); } if (tag) console.log(`  ${tag.padEnd(14)} ${t0} -> ${t}  誤差 ${(e * 1000).toFixed(2)}mm`); return t; };
const stat = {};
for (const r of scene.listChildren()) { const id = nm(r); if (!have.has(id)) continue; const a = [], b = []; const walk = (n, l) => { const k = n.getName(); if (/^COL/.test(k)) return; l ||= /^LOD1/.test(k); if (n.getMesh()) (l ? b : a).push(...n.getMesh().listPrimitives()); n.listChildren().forEach((c) => walk(c, l)); }; walk(r, false); stat[id] = { tris: fit(a, FINE[id] || BUDGET, id), lod1: fit(b, LODB) }; }
for (const id of ids) { const f = `${V}/${id}.json`, j = JSON.parse(fs.readFileSync(f)); Object.assign(j, stat[id]); fs.writeFileSync(f, JSON.stringify(j)); }
// ---- 節・名前の整理
for (const n of root.listNodes()) { const e = { ...n.getExtras() }; if (e.node) { n.setName(e.node); delete e.node; } n.setExtras(e); }
for (const m of root.listMeshes()) m.setName(''); for (const m of root.listMaterials()) m.setExtras({});
for (const n of root.listNodes()) { if (n.getMesh() && /^(WHEEL|STEER|DOOR|BLADE|BAR|SWING|NECK|HEAD|LEG|SHIN|TAIL|PEDAL|BOGIE|SIREN|TRACK)/.test(n.getName())) { const c = doc.createNode('m').setMesh(n.getMesh()); n.setMesh(null).addChild(c); } }   // 動く部品は量子化で原点がずれないよう子へ
await doc.transform(F.dedup({ propertyTypes: [PropertyType.TEXTURE, PropertyType.MATERIAL, PropertyType.ACCESSOR] }), F.prune({ keepLeaves: true, keepAttributes: false, keepExtras: true }));
for (const m of root.listMeshes()) for (const p of m.listPrimitives()) for (const s of p.listSemantics()) if (/TANGENT|TEXCOORD_1|COLOR_1|_COL/.test(s)) p.setAttribute(s, null);
const key = (t) => (t.getName() || t.getURI() || '').replace(/\.\w+$/, '');
const cached = async (b, tag, fn) => { const f = `${CA}/${crypto.createHash('sha1').update(b).update(tag).digest('hex')}`; if (!fs.existsSync(f)) fs.writeFileSync(f, await fn()); return fs.readFileSync(f); };
if (ue) { const d2 = F.cloneDocument(doc); for (const t of d2.getRoot().listTextures()) { const al = /decal/.test(key(t)), b = Buffer.from(t.getImage()); t.setImage(await cached(b, 'ue2' + al, () => al ? sharp(b).png({ palette: true, quality: 90 }).toBuffer() : sharp(b).jpeg({ quality: 90 }).toBuffer())).setMimeType(al ? 'image/png' : 'image/jpeg'); } await io.write(ue, d2); console.log(path.basename(ue), (fs.statSync(ue).size / 1e6).toFixed(2), 'MB'); }
doc.createExtension(X.EXTTextureWebP).setRequired(true); let tb = 0;
for (const t of root.listTextures()) { const [w, q, aq = 80] = TEX[key(t)] || [1024, 70], s = Buffer.from(t.getImage()), b = await cached(s, `w${w},${q},${aq}`, () => sharp(s).resize({ width: w, kernel: 'lanczos3', withoutEnlargement: true }).webp({ quality: q, effort: 6, alphaQuality: aq, smartSubsample: true }).toBuffer()); tb += b.length; t.setImage(b).setMimeType('image/webp').setURI(''); }
await doc.transform(F.weld(), F.meshopt({ encoder: MeshoptEncoder, level: 'high', quantizePosition: 14, quantizeNormal: 9, quantizeTexcoord: 13, quantizeColor: 8 }));
await io.write(out, doc); console.log(path.basename(out), (fs.statSync(out).size / 1e6).toFixed(3), 'MB  絵', (tb / 1e6).toFixed(3), 'MB  材質', root.listMaterials().map((m) => m.getName()).join(','));

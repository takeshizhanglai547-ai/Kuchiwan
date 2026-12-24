// 試験用: 圧縮GLBから骨と動きだけを読み、画面なしで Character をそのまま動かす
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import * as THREE from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const NC = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }, GET = { 5120: ['getInt8', 1, 127], 5121: ['getUint8', 1, 255], 5122: ['getInt16', 2, 32767], 5123: ['getUint16', 2, 65535], 5125: ['getUint32', 4, 1], 5126: ['getFloat32', 4, 1] };
export async function readGLB(f) {
  await MeshoptDecoder.ready; const b = fs.readFileSync(f), n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n)), bin = b.subarray(28 + n), views = new Map();
  const view = (i) => { if (!views.has(i)) { const v = j.bufferViews[i], x = v.extensions?.EXT_meshopt_compression, o = x || v, src = new Uint8Array(bin.subarray(o.byteOffset || 0, (o.byteOffset || 0) + o.byteLength)); let u = src; if (x) { u = new Uint8Array(x.count * x.byteStride); MeshoptDecoder.decodeGltfBuffer(u, x.count, x.byteStride, src, x.mode, x.filter); } views.set(i, new DataView(u.slice().buffer)); } return views.get(i); };
  const acc = (i) => { const a = j.accessors[i], v = j.bufferViews[a.bufferView], k = NC[a.type], [g, sz, m] = GET[a.componentType], st = v.byteStride || v.extensions?.EXT_meshopt_compression?.byteStride || sz * k, D = view(a.bufferView), o = new Float32Array(a.count * k); for (let e = 0; e < a.count; e++) for (let c = 0; c < k; c++) { const x = D[g]((a.byteOffset || 0) + e * st + c * sz, true); o[e * k + c] = a.normalized ? x / m : x; } return o; };
  return { j, acc };
}
const mat = () => { const t = () => new THREE.Texture(); return new THREE.MeshStandardMaterial({ map: t(), normalMap: t(), roughnessMap: t(), metalnessMap: t() }); };
/** GLB → GLTFLoader の戻り値に似せた物（骨・動き・空の形） */
async function fake(f) {
  const { j, acc } = await readGLB(f), scene = new THREE.Group(), N = j.nodes.map((n) => { const o = n.mesh != null ? null : new THREE.Bone(); if (o) { o.name = n.name; if (n.translation) o.position.fromArray(n.translation); } return o; }); j.nodes.forEach((n, i) => (n.children || []).forEach((c) => N[i] && N[c] && N[i].add(N[c]))); N.forEach((o) => { if (o && !o.parent) scene.add(o); }); scene.userData = j.scenes[0].extras || {}; scene.updateMatrixWorld(true);
  if (j.skins) { const bones = j.skins[0].joints.map((i) => N[i]), sk = new THREE.Skeleton(bones); for (const m of j.meshes) { const g = new THREE.BufferGeometry(), o = new THREE.SkinnedMesh(g, mat()); o.name = m.name; o.bind(sk, new THREE.Matrix4()); scene.add(o); } }
  const animations = (j.animations || []).map((a) => ({ name: a.name, duration: scene.userData.clips?.[a.name]?.dur || 1, tracks: a.channels.map((c) => ({ name: j.nodes[c.target.node].name + (c.target.path === 'rotation' ? '.quaternion' : '.position'), times: acc(a.samplers[c.sampler].input), values: acc(a.samplers[c.sampler].output) })) }));
  return { scene, animations, parser: { getDependency: async () => mat() } };
}
export function makeGame(dir = path.join(ROOT, 'assets/chars')) { const cache = new Map(); return { assets: { gltf(id) { const f = path.join(dir, id.replace(/^char_/, '') + '.glb'); if (!cache.has(id)) cache.set(id, fs.existsSync(f) ? fake(f) : fake(path.join(ROOT, 'assets/chars', path.basename(f)))); return cache.get(id); } }, scene: new THREE.Scene(), events: { emit() {} } }; }
const v = new THREE.Vector3();
/** 足の裏の3点（かかと・母指球・爪先）の世界位置。out: [左3点, 右3点] */
export function soles(c, out) {
  c.root.updateMatrixWorld(true); const R = c.rest, s = c.scale; let i = 0;
  for (const g of 'lr') { const f = c.bones[c.index['foot_' + g]], b = c.bones[c.index['ball_' + g]]; for (const [o, y, z] of [[f, -R['foot_' + g].y, -0.035], [b, -R['ball_' + g].y, 0], [b, -R['ball_' + g].y, 0.05]]) { v.set(0, y, z); o.localToWorld(v); (out[i] ||= new THREE.Vector3()).copy(v); i++; } } return out;
}

// GLB群 → モデル表。部品ごと・材質ごとに量子化を解いて統合する
import * as THREE from 'three';
const _v = new THREE.Vector3(), _n = new THREE.Vector3(), _m = new THREE.Matrix4(), _inv = new THREE.Matrix4(), _nm = new THREE.Matrix3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3();
/** [{mesh,matrix}] を1つの標準レイアウト(pos f32 / normal i8x4 / uv f32 / color u8x4)に */
export function bake(list) {
  let nv = 0, ni = 0; for (const { mesh } of list) { nv += mesh.geometry.attributes.position.count; ni += (mesh.geometry.index || mesh.geometry.attributes.position).count; }
  const P = new Float32Array(nv * 3), N = new Int8Array(nv * 4), U = new Float32Array(nv * 2), C = new Uint8Array(nv * 4).fill(255), I = new Uint32Array(ni); let v = 0, k = 0;
  for (const { mesh, matrix } of list) { const g = mesh.geometry, p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv, c = g.attributes.color; _nm.getNormalMatrix(matrix); const flip = matrix.determinant() < 0;
    for (let i = 0; i < p.count; i++) { const j = v + i; _v.fromBufferAttribute(p, i).applyMatrix4(matrix); P[j * 3] = _v.x; P[j * 3 + 1] = _v.y; P[j * 3 + 2] = _v.z; if (n) { _n.fromBufferAttribute(n, i).applyMatrix3(_nm).normalize(); N[j * 4] = _n.x * 127; N[j * 4 + 1] = _n.y * 127; N[j * 4 + 2] = _n.z * 127; } else N[j * 4 + 1] = 127; if (u) { U[j * 2] = u.getX(i); U[j * 2 + 1] = u.getY(i); } if (c) { C[j * 4] = c.getX(i) * 255; C[j * 4 + 1] = c.getY(i) * 255; C[j * 4 + 2] = c.getZ(i) * 255; } }
    const ix = g.index, m = ix ? ix.count : p.count; for (let i = 0; i < m; i += 3) { const a = ix ? ix.getX(i) : i, b = ix ? ix.getX(i + 1) : i + 1, d = ix ? ix.getX(i + 2) : i + 2; I[k++] = v + a; I[k++] = v + (flip ? d : b); I[k++] = v + (flip ? b : d); } v += p.count; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2)); g.setAttribute('color', new THREE.BufferAttribute(C, 4, true)); g.setIndex(new THREE.BufferAttribute(I, 1)); g.computeBoundingSphere(); g.computeBoundingBox(); return g;
}
/** 影を落とさない面(GLBの子ノード名 'n': 瓦・波板の表)を後ろへ並べ、影に使う索引の数を userData.cast に残す */
const bakeNs = (l) => { const a = l.filter((q) => !q.ns); if (a.length === l.length) return bake(l); const g = bake([...a, ...l.filter((q) => q.ns)]); let n = 0; for (const { mesh } of a) n += (mesh.geometry.index || mesh.geometry.attributes.position).count; g.userData.cast = n; return g; };
const nameOf = (o) => o.userData?.name || o.name;
/** モデル: {id, group, parts:[{name,kind,geos:[{mat,geo}],pivot,hinge,slide,box}], cols:[], colm:[], lights:[], spawns:[], box} */
export function parseGroup(gltf, group, out = new Map()) {
  gltf.scene.updateMatrixWorld(true);
  for (const root of gltf.scene.children) {
    const id = nameOf(root), M = { id, group, parts: [], cols: [], colm: [], lights: [], spawns: [], nodes: [], box: new THREE.Box3() }; _inv.copy(root.matrixWorld).invert(); const inv = _inv.clone();
    const visit = (node) => {
      const n = nameOf(node), rel = new THREE.Matrix4().multiplyMatrices(inv, node.matrixWorld);
      if (/^COL_/.test(n)) { rel.decompose(_p, _q, _s); const f = _v.set(0, 0, 1).applyQuaternion(_q); M.cols.push({ x: _p.x, y: _p.y, z: _p.z, hx: Math.abs(_s.x), hy: Math.abs(_s.y), hz: Math.abs(_s.z), ry: Math.atan2(f.x, f.z) }); return; }
      if (/^COLM_/.test(n)) { const l = []; node.traverse((o) => { if (o.isMesh) l.push({ mesh: o, matrix: _m.multiplyMatrices(inv, o.matrixWorld).clone() }); }); if (l.length) M.colm.push(bake(l)); return; }
      if (/^(LIGHT|SPAWN)_/.test(n)) { rel.decompose(_p, _q, _s); const f = _v.set(0, 0, 1).applyQuaternion(_q); (n[0] === 'L' ? M.lights : M.spawns).push({ name: n.slice(6), x: _p.x, y: _p.y, z: _p.z, ry: Math.atan2(f.x, f.z), ...node.userData }); return; }
      let hm = false; node.traverse((o) => { if (o.isMesh) hm = true; }); if (!hm) { rel.decompose(_p, _q, _s); M.nodes.push({ name: n, x: _p.x, y: _p.y, z: _p.z }); return; }
      const kind = /^LOD1/.test(n) ? 'lod' : /^DOOR_/.test(n) ? 'door' : /^BRK_/.test(n) ? 'brk' : /^INT_/.test(n) ? 'int' : 'main', by = new Map(), ud = node.userData || {}; const rot = new THREE.Quaternion(); rel.decompose(_p, rot, _s); const piv = new THREE.Vector3();
      if (kind === 'door') { // 量子化で失われた蝶番を、扉の回転系での端から復元
        const ri = new THREE.Matrix4().makeRotationFromQuaternion(rot).invert(), b = new THREE.Box3(); node.traverse((o) => { if (o.isMesh) { const mm = _m.multiplyMatrices(inv, o.matrixWorld).premultiply(ri), g = o.geometry.attributes.position; for (let i = 0; i < g.count; i++) b.expandByPoint(_v.fromBufferAttribute(g, i).applyMatrix4(mm)); } }); piv.set(ud.hingeX === 1 ? b.max.x : b.min.x, b.min.y, (b.min.z + b.max.z) / 2).applyQuaternion(rot); }
      const back = new THREE.Matrix4().makeTranslation(-piv.x, -piv.y, -piv.z); node.traverse((o) => { if (!o.isMesh) return; const k = o.material.name || 'M_none'; if (!by.has(k)) by.set(k, { mat: o.material, list: [] }); by.get(k).list.push({ ns: nameOf(o) === 'n' || nameOf(o.parent) === 'n', mesh: o, matrix: new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld).premultiply(back) }); });
      const geos = [...by].map(([k, b]) => ({ mat: k, src: b.mat, geo: bakeNs(b.list) })); if (!geos.length) return; const box = new THREE.Box3(); for (const g of geos) box.union(g.geo.boundingBox); if (kind !== 'lod') M.box.union(box.clone().translate(piv)); M.parts.push({ name: n, kind, geos, pivot: piv, hinge: ud.hinge, slide: ud.slide, brk: ud.brk || (kind === 'brk' ? n.split('_')[1] : null), box });
    };
    if (root.isMesh && !root.children.length) visit(root); else for (const c of root.children) visit(c); M.size = M.box.getSize(new THREE.Vector3()); out.set(id, M);
  }
  // <id>_LOD1 が独立ノードで来る形式にも対応
  for (const [id, m] of [...out]) if (/_LOD1$/.test(id)) { const b = out.get(id.slice(0, -5)); if (b && !b.parts.some((p) => p.kind === 'lod')) for (const p of m.parts) b.parts.push({ ...p, kind: 'lod' }); out.delete(id); }
  return out;
}
/** 未着モデルの代用品（寸法どおりの箱。樹木は幹＋葉塊） */
export function fallback(id, size = [1, 1, 1], tree = false) {
  const l = [], add = (g, y, col) => { const c = new THREE.Color(col), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); l.push({ mesh: { geometry: g }, matrix: new THREE.Matrix4().makeTranslation(0, y, 0) }); };
  const [w, h, d] = size; if (tree) { add(new THREE.CylinderGeometry(w * 0.03, w * 0.05, h * 0.5, 6), h * 0.25, '#4a3b2c'); if (id === 'sugi') add(new THREE.ConeGeometry(w * 0.5, h * 0.85, 8), h * 0.57, '#22381c'); else add(new THREE.IcosahedronGeometry(0.5, 1).scale(w, h * 0.65, d), h * 0.65, '#3b5a24'); } else add(new THREE.BoxGeometry(w, h, d), h / 2, '#8f8a80');
  const geo = bake(l), M = { id, group: 'fallback', parts: [{ name: 'MESH', kind: 'main', geos: [{ mat: 'M_fallback', src: null, geo }], pivot: new THREE.Vector3(), box: geo.boundingBox }], cols: tree ? [] : [{ x: 0, y: h / 2, z: 0, hx: w / 2, hy: h / 2, hz: d / 2, ry: 0 }], colm: [], lights: [], spawns: [], nodes: [], box: geo.boundingBox.clone(), missing: true }; M.size = M.box.getSize(new THREE.Vector3()); return M;
}

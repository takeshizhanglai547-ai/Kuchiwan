// 群GLB(assets/world/*.glb)からモデルIDのノードを取り出す。未完成の間は手続き生成の代用品。
import * as THREE from 'three';
const cache = new Map();   // file -> gltf|null
/** manifest から group(vehicles/props) のGLBを探して読む */
export async function loadGroup(game, group) {
  if (cache.has(group)) return cache.get(group);
  const m = game.assets?.manifest || {}; let id = null;
  for (const k in m) { const u = m[k].url0 || m[k].url; if (k === group || k === 'world_' + group || u.endsWith(`world/${group}.glb`)) { id = k; break; } }
  const g = id ? await game.assets.gltf(id) : null; cache.set(group, g); return g;
}
export function findModel(group, id) {
  const g = cache.get(group); if (!g?.scene) return null;
  for (const c of g.scene.children) if (c.name === id) return c;
  return g.scene.getObjectByName(id) || null;
}
/** GLTFLoader は群ファイル内の同名ノードに _1,_2… を付ける。元の名前は userData.name に残る */
const partRe = /^(WHEEL|LEG|SHIN|SEAT|STEER|SIREN|NECK|HEAD|TAIL|PEDAL|BLADE|CARGO|TRACK|LIGHT|LOD1|COL|COLM|SPAWN)/;
const hideRe = /^(COL_|COLM_|SPAWN_)/;
/** 複製して衝突用を外す。lod=true なら LOD1 を残す(呼び側が切替)。位置は原点に戻す */
export function cloneModel(src, lod = false) {
  const o = src.clone(true); const kill = []; o.traverse((n) => { const u = n.userData?.name; if (u && n !== o && partRe.test(u)) n.name = u; });
  o.traverse((n) => { if (n !== o && (hideRe.test(n.name) || (!lod && /^LOD1/.test(n.name)))) kill.push(n); if (n.isMesh) { n.castShadow = true; n.receiveShadow = true; } });
  for (const k of kill) k.parent?.remove(k);
  o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); return o;
}
const mats = {};
export const mat = (k, c, r = 0.6, m = 0, o = {}) => (mats[k] ||= new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, ...o }));
const box = (g, w, h, d, x, y, z, m, name) => { const e = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); e.position.set(x, y, z); e.castShadow = e.receiveShadow = true; if (name) e.name = name; g.add(e); return e; };
const wheelMesh = (r, w) => { const g = new THREE.Group(); const t = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w, 20), mat('tyre', '#17181a', 0.9)); t.rotation.z = Math.PI / 2; const h = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.58, r * 0.58, w * 1.05, 10), mat('hub', '#b9bcc0', 0.4, 0.7)); h.rotation.z = Math.PI / 2; t.castShadow = true; g.add(t, h); return g; };

export function placeholderVehicle(id, d) {
  const g = new THREE.Group(), [w, h, l] = d.dims, c = d.clearance, paint = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.35, metalness: 0.1, name: 'paint' }), glass = mat('glass', '#1c2730', 0.08, 0.2), dark = mat('dark', '#24262a', 0.8);
  const bikeW = d.style === 'bike';
  if (d.style === 'horse') {
    box(g, 0.5, 0.62, 1.35, 0, 1.25, 0, paint, 'BODY'); const n = box(g, 0.24, 0.8, 0.34, 0, 1.72, 0.78, paint, 'NECK'); n.rotation.x = 0.6; box(g, 0.2, 0.26, 0.58, 0, 2.05, 1.14, paint, 'HEAD'); box(g, 0.46, 0.07, 0.5, 0, 1.59, -0.08, dark);
    for (const [n2, x, z] of [['FL', -0.17, 0.5], ['FR', 0.17, 0.5], ['RL', -0.17, -0.5], ['RR', 0.17, -0.5]]) { const p = new THREE.Group(); p.name = 'LEG_' + n2; p.position.set(x, 1.0, z); box(p, 0.13, 1.0, 0.16, 0, -0.5, 0, paint); g.add(p); }
    return g;
  }
  if (bikeW) { box(g, 0.1, 0.35, l * 0.5, 0, 0.55, -0.1, paint); box(g, 0.24, 0.08, 0.3, 0, d.seats[0][1] - 0.05, d.seats[0][2], dark); box(g, 0.5, 0.05, 0.05, 0, 1.0, 0.45, dark); box(g, 0.07, 0.7, 0.07, 0, 0.7, 0.5, dark); }
  else if (/seniorcar/.test(id)) { box(g, w * 0.8, 0.1, l * 0.8, 0, 0.22, 0, paint); box(g, 0.44, 0.1, 0.42, 0, 0.56, -0.2, dark); box(g, 0.44, 0.45, 0.08, 0, 0.8, -0.42, dark); box(g, 0.16, 0.6, 0.12, 0, 0.5, 0.42, paint); box(g, 0.4, 0.22, 0.28, 0, 0.72, 0.56, dark); }
  else if (d.bed) { box(g, w, 0.42, l, 0, c + 0.28, 0, paint); box(g, w * 0.96, 0.95, 1.35, 0, 1.2, 0.92, paint); box(g, w * 0.88, 0.5, 1.38, 0, 1.36, 0.94, glass); box(g, 0.04, 0.28, 1.8, -w / 2, 0.82, -0.72, paint); box(g, 0.04, 0.28, 1.8, w / 2, 0.82, -0.72, paint); box(g, w, 0.28, 0.04, 0, 0.82, -1.64, paint); }
  else { const low = h < 1.6; box(g, w, (h - c) * 0.55, l, 0, c + (h - c) * 0.275, 0, paint); box(g, w * 0.9, (h - c) * 0.45, low ? l * 0.5 : l * 0.86, 0, c + (h - c) * 0.77, low ? -0.2 : 0, glass); box(g, w * 0.88, 0.05, low ? l * 0.44 : l * 0.84, 0, h, low ? -0.2 : 0, paint); }
  if (d.siren) box(g, 1.1, 0.12, 0.25, 0, h + 0.06, 0, mat('siren', '#d01818', 0.3, 0, { emissive: '#400' }), 'SIREN');
  const ws = d.wheels, zf = ws.zf ?? ws.base / 2, zr = ws.zr ?? -ws.base / 2, rr = ws.radiusR ?? ws.radius;
  const add = (n, x, r, z, ww) => { const m = wheelMesh(r, ww); m.name = n; m.position.set(x, r, z); g.add(m); };
  if (bikeW) { add('WHEEL_F', 0, ws.radius, zf, 0.06); add('WHEEL_R', 0, rr, zr, 0.06); }
  else { const ww = Math.min(0.5, 0.1 + ws.radius * 0.3); add('WHEEL_FL', ws.track / 2, ws.radius, zf, ww); add('WHEEL_FR', -ws.track / 2, ws.radius, zf, ww); add('WHEEL_RL', ws.track / 2, rr, zr, ww); add('WHEEL_RR', -ws.track / 2, rr, zr, ww); }
  return g;
}
const PROP = {
  cane: (g) => { const m = mat('woodL', '#7a4f2a', 0.6); const e = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.011, 0.82, 8), m); e.position.y = 0.41; g.add(e); const t = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.013, 8, 14, Math.PI), m); t.position.set(0, 0.82, 0.055); t.rotation.y = Math.PI / 2; g.add(t); },
  umbrella: (g) => { const e = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.045, 0.85, 12), mat('umb', '#4a3462', 0.8)); e.position.y = 0.45; g.add(e); },
  daikon: (g) => { const e = new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 0.38, 6, 14), mat('daikon', '#f1efe2', 0.55)); e.position.y = 0.25; g.add(e); box(g, 0.1, 0.24, 0.04, 0, 0.6, 0, mat('leafg', '#4d7d34', 0.8)); },
  kuwa: (g) => { const e = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 1.15, 8), mat('woodL', '#7a4f2a', 0.6)); e.position.y = 0.57; g.add(e); box(g, 0.14, 0.02, 0.3, 0, 1.12, 0.14, mat('iron', '#54585c', 0.45, 0.8)); },
  dentures: (g) => { const t = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.012, 8, 14, Math.PI), mat('gum', '#c7646a', 0.4)); t.rotation.x = Math.PI / 2; g.add(t); const u = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.007, 6, 14, Math.PI), mat('teeth', '#f6f1e2', 0.25)); u.rotation.x = Math.PI / 2; u.position.y = 0.013; g.add(u); },
  geta: (g) => { box(g, 0.1, 0.022, 0.24, 0, 0.05, 0, mat('woodG', '#b98a55', 0.7)); box(g, 0.1, 0.04, 0.025, 0, 0.02, 0.05, mat('woodG')); box(g, 0.1, 0.04, 0.025, 0, 0.02, -0.06, mat('woodG')); },
  soup: (g) => { const e = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.035, 0.06, 18), mat('urushi', '#4a0f0c', 0.25)); e.position.y = 0.03; g.add(e); const s = new THREE.Mesh(new THREE.CircleGeometry(0.056, 18), mat('miso', '#b98548', 0.3)); s.rotation.x = -Math.PI / 2; s.position.y = 0.055; g.add(s); },
  airgun: (g) => { box(g, 0.035, 0.05, 0.62, 0, 0, 0.35, mat('iron', '#2c2f33', 0.4, 0.8)); box(g, 0.04, 0.1, 0.4, 0, -0.04, -0.05, mat('woodL', '#7a4f2a')); },
  shotgun: (g) => { box(g, 0.05, 0.04, 0.72, 0, 0.01, 0.42, mat('iron', '#2c2f33', 0.4, 0.8)); box(g, 0.045, 0.11, 0.42, 0, -0.04, -0.08, mat('woodD', '#4e2d17')); },
  rocket: (g) => { const e = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.2, 10), mat('fw', '#c93a2a', 0.7)); e.rotation.x = Math.PI / 2; g.add(e); const s = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.6, 5), mat('woodG', '#b98a55')); s.rotation.x = Math.PI / 2; s.position.set(0, -0.02, -0.25); g.add(s); },
};
export function propModel(id) {
  const src = findModel('props', id); if (src) { const o = cloneModel(src); o.userData.asset = true; return o; }
  const g = new THREE.Group(); (PROP[id] || ((x) => box(x, 0.3, 0.3, 0.3, 0, 0.15, 0, mat('crate', '#9a7748', 0.85))))(g); g.traverse((n) => { if (n.isMesh) n.castShadow = true; }); return g;
}

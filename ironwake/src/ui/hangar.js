// src/ui/hangar.js — the service bay behind the rig select screen (owner: rig selection lane).
//
//   const h = createHangar(game)     built once at boot (hidden), so its shaders compile with everything else
//   h.show(spot, heading)            spot = rig position; `heading` = direction (yaw) from the rig to the camera
//   h.turn(angle)                    turns the deck under the rig
//   h.hide()
// All procedural boxes and tubes: 4 draw calls, about 11,000 triangles, no textures of its own. The static parts use the
// arena's own steel / concrete / lamp materials (same rust, same grime, no extra shader programs); the deck that
// turns has a plain material because the arena ones are painted in world space and would swim on a moving part.
// NO LIGHTS: the number of lights is part of every material's shader, one more would recompile the whole scene.
// The bay is open towards the evening sun, which is the key light.
import * as THREE from 'three';

const STEEL = [0.115, 0.135, 0.15], DARK = [0.035, 0.04, 0.046], PANEL = [0.2, 0.215, 0.22], SAFETY = [0.62, 0.3, 0.03], CONC = [0.55, 0.53, 0.5];
const LAMP = [1.0, 0.9, 0.74], AMBER = [1.0, 0.45, 0.1], COOL = [0.72, 0.9, 1.0];

/** Collects transformed primitives into one geometry with the arena vertex layout (position, normal, uv, tint). */
class Bin {
  constructor() { this.p = []; this.n = []; this.u = []; this.t = []; this.i = []; this.c = 0; }
  add(geo, m, tint, a = 0.3) {
    const P = geo.attributes.position, N = geo.attributes.normal, U = geo.attributes.uv, ix = geo.index;
    const v = Bin.v, nm = Bin.nm.getNormalMatrix(m);
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i).applyMatrix4(m); this.p.push(v.x, v.y, v.z);
      v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); this.n.push(v.x, v.y, v.z);
      this.u.push(U ? U.getX(i) : 0, U ? U.getY(i) : 0); this.t.push(tint[0], tint[1], tint[2], a);
    }
    for (let i = 0; i < ix.count; i++) this.i.push(ix.getX(i) + this.c);
    this.c += P.count;
    geo.dispose();
  }
  geometry(vertexColors = false) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    g.setAttribute('tint', new THREE.Float32BufferAttribute(this.t, 4));
    if (vertexColors) g.setAttribute('color', new THREE.Float32BufferAttribute(this.t.filter((_, k) => k % 4 !== 3), 3));
    g.setIndex(this.i);
    return g;
  }
}
Bin.v = new THREE.Vector3(); Bin.nm = new THREE.Matrix3();

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), _y = new THREE.Vector3(0, 1, 0), _d = new THREE.Vector3();
/** Box by centre and size, optional rotation (rad). */
function box(b, x, y, z, w, h, d, tint, a, rx = 0, ry = 0, rz = 0) {
  b.add(new THREE.BoxGeometry(w, h, d), _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _s), tint, a);
}
/** Square bar / tube between two points. */
function bar(b, A, B, r, tint, a, round = 0) {
  _d.set(B[0] - A[0], B[1] - A[1], B[2] - A[2]);
  const L = _d.length();
  _m.compose(_p.set((A[0] + B[0]) / 2, (A[1] + B[1]) / 2, (A[2] + B[2]) / 2), _q.setFromUnitVectors(_y, _d.multiplyScalar(1 / L)), _s);
  b.add(round ? new THREE.CylinderGeometry(r, r, L, round) : new THREE.BoxGeometry(r * 2, L, r * 2), _m, tint, a);
}
/** H-section column (flanges towards +-z). */
function column(b, x, z, h, w = 0.9, tint = STEEL, a = 0.4) {
  box(b, x, h / 2, z, w * 0.18, h, w * 0.8, tint, a);
  box(b, x, h / 2, z + w * 0.45, w, h, w * 0.14, tint, a); box(b, x, h / 2, z - w * 0.45, w, h, w * 0.14, tint, a);
  box(b, x, 0.25, z, w * 1.7, 0.5, w * 1.7, DARK, 0.5);
}
/** Lattice tower, `s` wide, from the deck to h. */
function tower(b, x, z, s, h) {
  const c = s / 2;
  for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) box(b, x + i * c, h / 2, z + j * c, 0.26, h, 0.26, STEEL, 0.45);
  const n = Math.round(h / 2.2), st = h / n;
  for (let k = 0; k <= n; k++) {
    const y = Math.min(h - 0.1, k * st + 0.1);
    for (const j of [-1, 1]) { box(b, x, y, z + j * c, s, 0.16, 0.16, STEEL, 0.4); box(b, x + j * c, y, z, 0.16, 0.16, s, STEEL, 0.4); }
    if (k === n) break;
    const f = k % 2 ? 1 : -1;
    for (const j of [-1, 1]) {
      bar(b, [x - c * f, y, z + j * c], [x + c * f, y + st, z + j * c], 0.06, STEEL, 0.55);
      bar(b, [x + j * c, y, z - c * f], [x + j * c, y + st, z + c * f], 0.06, STEEL, 0.55);
    }
  }
}
/** Walkway with grating edge, rail and stanchions along x. */
function walkway(b, x0, x1, y, z, d) {
  const w = x1 - x0, cx = (x0 + x1) / 2;
  box(b, cx, y, z, w, 0.14, d, DARK, 0.5);
  box(b, cx, y - 0.16, z + d / 2, w, 0.34, 0.1, SAFETY, 0.35);
  for (const h of [0.6, 1.15]) bar(b, [x0, y + h, z + d / 2], [x1, y + h, z + d / 2], 0.035, SAFETY, 0.3);
  const n = Math.max(1, Math.round(w / 1.6));
  for (let k = 0; k <= n; k++) bar(b, [x0 + w * k / n, y, z + d / 2], [x0 + w * k / n, y + 1.15, z + d / 2], 0.035, SAFETY, 0.3);
}
/** Slack cable from A to B. */
function cable(b, A, B, sag, r = 0.07) {
  let q = A;
  for (let k = 1; k <= 8; k++) {
    const t = k / 8, c = [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t - sag * 4 * t * (1 - t), A[2] + (B[2] - A[2]) * t];
    bar(b, q, c, r, DARK, 0.2, 6);
    q = c;
  }
}

function buildSteel(b) {
  const H = 21, Z = -14;
  // back wall: columns every 7 m, recessed panels with ribs, service duct, crane rail
  for (let i = -4; i <= 4; i++) column(b, i * 7, Z + 0.8, H, 1.0);
  for (let i = -4; i < 4; i++) {
    const cx = i * 7 + 3.5;
    for (let k = 0; k < 4; k++) {
      const y = 5.9 + k * 3.7;
      box(b, cx, y, Z, 5.9, 3.45, 0.25, PANEL, k === 0 ? 0.5 : 0.32);
      for (let r = -2; r <= 2; r++) box(b, cx + r * 1.15, y, Z + 0.17, 0.16, 3.2, 0.12, PANEL, 0.38);
    }
    box(b, cx, 4.05, Z + 0.5, 6.1, 0.4, 1.0, SAFETY, 0.45);
  }
  box(b, 0, 8.0, Z + 1.6, 57, 0.55, 0.35, STEEL, 0.4); box(b, 0, 15.4, Z + 1.6, 57, 0.9, 0.3, STEEL, 0.4);
  box(b, 0, 15.9, Z + 1.6, 57, 0.14, 0.9, STEEL, 0.4); box(b, 0, 14.9, Z + 1.6, 57, 0.14, 0.9, STEEL, 0.4);
  for (const [y, r] of [[12.2, 0.32], [11.4, 0.2], [10.95, 0.13]]) bar(b, [-28, y, Z + 1.7], [28, y, Z + 1.7], r, y > 12 ? SAFETY : STEEL, 0.45, 12);
  // roof girders running to the camera, cross beam with the hoist over the rig
  for (const x of [-14, 14]) {
    box(b, x, H, -4, 0.7, 1.1, 21, STEEL, 0.4); box(b, x, H - 0.6, -4, 1.2, 0.12, 21, STEEL, 0.4);
    bar(b, [x, H - 5, Z + 1], [x, H - 0.6, Z + 6], 0.2, STEEL, 0.4);
  }
  box(b, 0, H - 0.2, -3.5, 28, 1.3, 0.6, SAFETY, 0.35); box(b, 0, H + 0.45, -3.5, 28, 0.14, 1.3, SAFETY, 0.35); box(b, 0, H - 0.85, -3.5, 28, 0.14, 1.3, SAFETY, 0.35);
  box(b, -4.2, H - 1.5, -3.5, 2.6, 1.2, 1.9, DARK, 0.4);
  for (const o of [-0.25, 0.25]) bar(b, [-4.2 + o, H - 2, -3.5], [-4.2 + o, 16.6, -3.5], 0.04, DARK, 0.4, 5);
  box(b, -4.2, 16.4, -3.5, 0.9, 0.7, 0.6, SAFETY, 0.4); bar(b, [-4.2, 16, -3.5], [-4.2, 15.1, -3.5], 0.12, STEEL, 0.7, 8);
  // service towers left and right with their arms and walkways
  for (const s of [-1, 1]) {
    const x = s * 10.6, z = -6.2;
    tower(b, x, z, 2.4, 14.4);
    box(b, x, 14.6, z, 3.4, 0.35, 3.4, STEEL, 0.45);
    for (const y of [5.4, 10.2]) walkway(b, x - 2.6, x + 2.6, y, z + 1.9, 1.5);
    // folding arm: shoulder, elbow, clamp
    const a = [x - s * 1.2, 9.2, z + 0.4], e = [x - s * 3.2, 10.1, z + 0.6], c = [x - s * 5.0, 8.9, z + 1.6];
    bar(b, a, e, 0.28, SAFETY, 0.35); bar(b, e, c, 0.22, SAFETY, 0.35);
    bar(b, [e[0], e[1], e[2] - 0.5], [e[0], e[1], e[2] + 0.5], 0.42, DARK, 0.4, 14);
    box(b, c[0], c[1], c[2], 0.5, 1.3, 0.5, DARK, 0.4); box(b, c[0] - s * 0.35, c[1] + 0.5, c[2], 0.6, 0.22, 0.36, STEEL, 0.6); box(b, c[0] - s * 0.35, c[1] - 0.5, c[2], 0.6, 0.22, 0.36, STEEL, 0.6);
    // tool lockers and drums at the foot
    box(b, x + s * 3.2, 1.25, z + 1.2, 2.4, 2.5, 1.3, PANEL, 0.4); box(b, x + s * 3.2, 1.25, z + 1.87, 0.06, 2.2, 0.06, DARK, 0.4);
    for (let k = 0; k < 3; k++) bar(b, [x + s * (5.3 + k * 1.05), 0, z + 1.5 - (k % 2) * 0.7], [x + s * (5.3 + k * 1.05), 1.35, z + 1.5 - (k % 2) * 0.7], 0.45, k === 1 ? SAFETY : STEEL, 0.5, 14);
    cable(b, [x, 14.2, z + 1.2], [s * 4.5, 15.6, Z + 1.7], 2.2, 0.09); cable(b, [x - s * 1.2, 6.0, z + 1], [s * 7.2, 0.15, 0.6], 1.6, 0.08);
  }
  // deck: cover plates and rails flush in the pad
  for (const s of [-1, 1]) box(b, s * 9.9, 0.05, 2.5, 0.35, 0.12, 24, STEEL, 0.6);
  // light carriers
  for (const s of [-1, 1]) box(b, s * 5.9, 8.6, Z + 2.15, 0.75, 12.2, 0.4, DARK, 0.3);
  box(b, 0, H - 2.4, Z + 3, 16, 0.35, 0.8, DARK, 0.3);
}
function buildConcrete(b) {
  for (let i = -4; i < 4; i++) box(b, i * 7 + 3.5, 1.95, -13.9, 6.96, 3.9, 0.9, CONC, 0.35);
  for (const s of [-1, 1]) box(b, s * 10.6, 0.3, -6.2, 4.2, 0.6, 4.2, CONC, 0.4);
}
function buildGlow(b) {
  const Z = -14, L = (x, y, z, w, h, d, c, i) => box(b, x, y, z, w, h, d, c, i / 16);
  for (const s of [-1, 1]) {
    L(s * 5.9, 8.6, Z + 2.4, 0.3, 11.6, 0.16, COOL, 2.6);
    L(s * 10.6, 14.2, -4.95, 1.8, 0.14, 0.2, LAMP, 5);
    L(s * 21, 13.6, Z + 1.7, 5.2, 0.2, 0.2, LAMP, 2.6);
    for (const y of [5.15, 9.95]) L(s * 10.6, y, -4.0, 4.4, 0.07, 0.08, AMBER, 2.4);
    for (let k = 0; k < 6; k++) L(s * 9.9, 0.13, -8 + k * 4, 0.16, 0.05, 1.1, AMBER, 2.2);
  }
  L(0, 18.38, Z + 3, 15, 0.08, 0.5, LAMP, 4);
}
/** The deck that turns: rim, tread rings, chevrons, a lit gap around it. Centre = the rig. */
function buildDeck(b, g) {
  const M = new THREE.Matrix4(), R = 7.6, plate = [0.085, 0.09, 0.095], edge = [0.16, 0.165, 0.17];
  b.add(new THREE.CylinderGeometry(R, R, 0.3, 72), M.makeTranslation(0, -0.1, 0), plate);
  for (const [r, w] of [[R - 0.18, 0.34], [5.2, 0.12], [2.2, 0.1]]) b.add(new THREE.RingGeometry(r - w / 2, r + w / 2, 72).rotateX(-Math.PI / 2), M.makeTranslation(0, 0.058, 0), edge);
  for (let k = 0; k < 12; k++) {
    const a = k / 12 * Math.PI * 2, s = Math.sin(a), c = Math.cos(a);
    M.compose(_p.set(s * 3.7, 0.056, c * 3.7), _q.setFromAxisAngle(_y, a), _s); b.add(new THREE.BoxGeometry(0.07, 0.02, 2.8), M, edge);
    for (let j = -1; j <= 1; j++) {
      const q = a + j * 0.075;
      M.compose(_p.set(Math.sin(q) * 6.35, 0.056, Math.cos(q) * 6.35), _q.setFromAxisAngle(_y, q + 0.5), _s);
      b.add(new THREE.BoxGeometry(0.24, 0.02, 1.0), M, k % 3 ? [0.13, 0.13, 0.13] : [0.6, 0.27, 0.02]);
    }
  }
  g.add(new THREE.RingGeometry(R + 0.06, R + 0.2, 96).rotateX(-Math.PI / 2), M.makeTranslation(0, 0.03, 0), AMBER, 3 / 16);
}

export function createHangar(game) {
  const root = new THREE.Group();
  root.name = 'rig_bay'; root.visible = false;
  const mats = {};
  if (game.arena && game.arena.root) game.arena.root.traverse((o) => { const m = o.material; if (m && !Array.isArray(m) && !mats[m.name]) mats[m.name] = m; });
  const own = [];
  const mat = (n, make) => { if (mats[n]) return mats[n]; const m = make(); own.push(m); return m; };
  const add = (bin, m, parent = root) => { const o = new THREE.Mesh(bin.geometry(!!m.vertexColors), m); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; parent.add(o); return o; };
  const S = new Bin(), C = new Bin(), G = new Bin(), D = new Bin(), deck = new THREE.Group();
  buildSteel(S); buildConcrete(C); buildGlow(G); buildDeck(D, G);
  const plain = () => new THREE.MeshStandardMaterial({ color: 0x77797b, roughness: 0.7, metalness: 0.2 });
  add(S, mat('steel', plain)); add(C, mat('concrete', plain));
  add(G, mat('glow', () => new THREE.MeshBasicMaterial({ color: 0xffd9a0 }))).castShadow = false;
  const dm = new THREE.MeshStandardMaterial({ name: 'rig_deck', vertexColors: true, roughness: 0.52, metalness: 0.45 }); own.push(dm);
  add(D, dm, deck).castShadow = false;
  root.add(deck);
  game.scene.add(root);
  return {
    root,
    get visible() { return root.visible; },
    show(spot, heading) { root.position.copy(spot); root.rotation.y = heading; root.visible = true; },
    turn(a) { deck.rotation.y = a; },
    hide() { root.visible = false; },
    dispose() { game.scene.remove(root); root.traverse((o) => o.geometry && o.geometry.dispose()); for (const m of own) m.dispose(); },
  };
}

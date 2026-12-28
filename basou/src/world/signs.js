// 店の看板: 同じ型の店でも屋号を1軒ずつ変える。横看板と袖看板を1つのメッシュにまとめる（描画1回）。画像は blender/tex/build_signs.py
import * as THREE from 'three';
// 元の看板の面(x幅, 中心の高さ, 正面のz)と、袖看板の柱(x, z)。public.py の shotengai と対
const FACE = { shop_a: { w: 5.38, y: 3.19, z: 3.975, px: 2.85, pz: 3.9 }, shop_b: { w: 6.18, y: 3.19, z: 4.075, px: 3.1, pz: 3.95 } };
const SIDE = [0, 1, 2, 3, 4, 5, 6, 7, 8, 15, 15, 15, 14, 9, 15, 14, 10, 1, 13, 15, 15, 15, 15, 15, 15, 15, 15, 12, 0, 11, 15, 15, 14, 15, 14, 15]; // 横看板の商売に合う袖看板
const HN = 36, KEEP = 14; // KEEP=理容: 元の三色灯を残す
export function buildSigns(game, W, H) {
  const shops = W.plots.filter((p) => FACE[p.model]).sort((a, b) => a.x + a.z * 0.37 - b.x - b.z * 0.37); if (!shops.length) return null;
  const P = [], N = [], U = [], I = [], C = [];
  const quad = (o, a, b, c, d, n, u) => { const k = P.length / 3; for (const [q, t] of [[a, 0], [b, 1], [c, 2], [d, 3]]) { P.push(...o(q)); N.push(...n); U.push(...u[t]); C.push(1, 1, 1); } I.push(k, k + 1, k + 2, k, k + 2, k + 3); };
  shops.forEach((p, i) => {
    const F = FACE[p.model], s = Math.sin(p.heading), c = Math.cos(p.heading), y0 = p.y ?? H.at(p.x, p.z), o = ([x, y, z]) => [p.x + x * c + z * s, y0 + y, p.z - x * s + z * c], n = (x, z) => [x * c + z * s, 0, -x * s + z * c];
    let id = (i * 11 + 3) % HN; if (p.model === 'shop_b' && id === KEEP) id = (id + 17) % HN; const e = 0.0008, col = id % 3, row = Math.floor(id / 3), u0 = col * 584 / 2048 + e, u1 = (col + 1) * 584 / 2048 - e, v1 = 1 - row * 84 / 1024 - e, v0 = 1 - (row + 1) * 84 / 1024 + e, edge = [[u0, v0], [u0 + 0.004, v0], [u0 + 0.004, v1], [u0, v1]];
    const x = F.w / 2, a = F.y - 0.42, b = F.y + 0.42, z = F.z, k = z - 0.2;
    quad(o, [-x, a, z], [x, a, z], [x, b, z], [-x, b, z], n(0, 1), [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]); quad(o, [x, a, z], [x, a, k], [x, b, k], [x, b, z], n(1, 0), edge); quad(o, [-x, a, k], [-x, a, z], [-x, b, z], [-x, b, k], n(-1, 0), edge); quad(o, [-x, b, z], [x, b, z], [x, b, k], [-x, b, k], [0, 1, 0], edge); quad(o, [-x, a, k], [x, a, k], [x, a, z], [-x, a, z], [0, -1, 0], edge);
    if (id === KEEP) return;
    // 袖看板: 軒下の柱に付く縦長の箱（道の両方向から読める）
    const j = SIDE[id], U0 = (1752 + (j % 4) * 74) / 2048 + e, U1 = (1752 + (j % 4 + 1) * 74) / 2048 - e, V1 = 1 - Math.floor(j / 4) * 252 / 1024 - e, V0 = 1 - (Math.floor(j / 4) + 1) * 252 / 1024 + e, uv = [[U0, V0], [U1, V0], [U1, V1], [U0, V1]], sd = [[U0, V0], [U0 + 0.003, V0], [U0 + 0.003, V1], [U0, V1]], X = F.px, Z = F.pz, h = 0.2, t = p.model === 'shop_a' ? 0.16 : 0.09, A = 0.94, B = 2.24;
    quad(o, [X + t, A, Z + h], [X + t, A, Z - h], [X + t, B, Z - h], [X + t, B, Z + h], n(1, 0), uv); quad(o, [X - t, A, Z - h], [X - t, A, Z + h], [X - t, B, Z + h], [X - t, B, Z - h], n(-1, 0), uv); quad(o, [X - t, A, Z + h], [X + t, A, Z + h], [X + t, B, Z + h], [X - t, B, Z + h], n(0, 1), p.model === 'shop_a' ? uv : sd); quad(o, [X - t, B, Z + h], [X + t, B, Z + h], [X + t, B, Z - h], [X - t, B, Z - h], [0, 1, 0], sd);
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I);
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.72, metalness: 0, color: 0x6d675c }), m = new THREE.Mesh(g, mat); m.name = 'shop_signs'; m.receiveShadow = true; game.scene.add(m);
  const tex = game.assets.texture?.('tex_signs', { srgb: true }); if (tex?.then) tex.then((t) => { if (!t) return; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = game.settings.quality === 'low' ? 2 : 8; t.flipY = true; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true; mat.map = t; mat.color.set(0xffffff); mat.needsUpdate = true; });
  return m;
}

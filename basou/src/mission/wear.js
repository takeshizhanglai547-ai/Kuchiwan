// 帽子の見た目。骨 head に付ける簡素な形。衣装は character.setOutfit?.(名前) に任せ、無ければ小物で表す。
import * as THREE from 'three';
const M = (c, r = 0.9) => new THREE.MeshStandardMaterial({ color: c, roughness: r, side: THREE.DoubleSide });
const lathe = (pts, mat, seg = 28) => { const m = new THREE.Mesh(new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(p[0], p[1])), seg), mat); m.castShadow = true; return m; };
export function makeHat(kind) {
  const g = new THREE.Group(); g.name = 'hat_' + kind;
  if (kind === 'mugiwara') { g.add(lathe([[0, 0.125], [0.05, 0.122], [0.085, 0.105], [0.1, 0.07], [0.106, 0.0], [0.15, -0.012], [0.2, -0.006], [0.215, -0.018], [0.2, -0.012]], M(0xd9b869))); g.add(lathe([[0.107, 0.002], [0.109, 0.004], [0.107, 0.034], [0.104, 0.036]], M(0x8c2a24))); }
  else if (kind === 'helmet') { g.add(lathe([[0, 0.14], [0.05, 0.135], [0.09, 0.11], [0.115, 0.06], [0.12, 0], [0.135, -0.006], [0.12, -0.004]], M(0xf0c52c, 0.35))); const s = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.008, 0.06), M(0xf0c52c, 0.35)); s.position.set(0, -0.004, 0.135); g.add(s); const b = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.012, 0.2), M(0x2e7d3c, 0.4)); b.position.y = 0.138; g.add(b); }
  else if (kind === 'kasa') g.add(lathe([[0, 0.17], [0.04, 0.155], [0.16, 0.05], [0.27, -0.045], [0.268, -0.05], [0.16, 0.043], [0, 0.16]], M(0xbd9a56), 20));
  else if (kind === 'tenugui') { const m = new THREE.Mesh(new THREE.SphereGeometry(0.122, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.56), M(0xe9ecef)); m.scale.set(1, 1.02, 1.12); m.position.y = 0.012; m.castShadow = true; g.add(m); for (const y of [0.035, 0.075]) { const t = new THREE.Mesh(new THREE.TorusGeometry(0.115 - y * 0.35, 0.004, 5, 28), M(0x2b4f86)); t.rotation.x = Math.PI / 2; t.position.y = y; g.add(t); } const k = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), M(0xe9ecef)); k.position.set(0, -0.118, 0.085); g.add(k); }
  return g;
}
export class Wear {
  constructor(g) { this.g = g; this.hat = null; this.kind = null; }
  apply(w) {
    const g = this.g, c = g.player?.character, it = (id) => (id ? g.data.shops?.items?.[id]?.wear : null) || null; if (!c?.attach) return; const k = it(w?.hat);
    if (k !== this.kind || this.ch !== c) { if (this.hat) { this.ch?.detach?.(this.hat); this.hat.removeFromParent(); this.hat.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); this.hat = null; } this.kind = k; this.ch = c; if (k) { this.hat = makeHat(k); this.hat.position.set(0, 0.1, 0.012); if (k === 'mugiwara' || k === 'kasa') this.hat.position.y = 0.115; c.attach('head', this.hat); } }
    c.setOutfit?.(it(w?.wear));
  }
}

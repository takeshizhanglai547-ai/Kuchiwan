// 住民・警察の持ち物（手続き生成・材質共有）。原点=握り、+Y=先
import * as THREE from 'three';
export const JPF = 'BasouBold, "Noto Sans JP", "Hiragino Kaku Gothic ProN", "Yu Gothic", Meiryo, sans-serif';
const M = {}; const mat = (k, c, r = 0.7, m = 0, o = {}) => (M[k] ||= new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, ...o }));
const G = {}; const geo = (k, f) => (G[k] ||= f());
const add = (g, ge, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { const e = new THREE.Mesh(ge, m); e.position.set(x, y, z); e.rotation.set(rx, ry, rz); e.castShadow = true; g.add(e); return e; };
let label = null;
function policeLabel() { if (label) return label; const c = document.createElement('canvas'); c.width = 256; c.height = 64; const x = c.getContext('2d'); x.fillStyle = '#10233f'; x.fillRect(0, 0, 256, 64); x.fillStyle = '#f4f6f8'; x.font = `700 46px ${JPF}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('機 動 隊', 128, 34); label = new THREE.CanvasTexture(c); label.colorSpace = THREE.SRGBColorSpace; return label; }
const B = {
  phone(g) { add(g, geo('ph', () => new THREE.BoxGeometry(0.052, 0.12, 0.018)), mat('ph', '#5c1f2b', 0.35), 0, 0.05, 0.02); add(g, geo('ph2', () => new THREE.BoxGeometry(0.052, 0.1, 0.014)), mat('ph', '#5c1f2b'), 0, 0.145, 0.045, 0.45); },
  baton(g) { add(g, geo('bt', () => new THREE.CylinderGeometry(0.014, 0.017, 0.62, 10)), mat('bt', '#17181b', 0.5), 0, 0.22, 0); },
  broom(g) { add(g, geo('br', () => new THREE.CylinderGeometry(0.013, 0.013, 1.25, 8)), mat('bamboo', '#b9a25c', 0.6), 0, 0.3, 0); add(g, geo('br2', () => new THREE.CylinderGeometry(0.03, 0.13, 0.42, 12, 1)), mat('twig', '#6e5638', 1), 0, 1.05, 0, Math.PI); },
  mallet(g) { add(g, geo('ml', () => new THREE.CylinderGeometry(0.011, 0.011, 0.82, 8)), mat('stick', '#caa36a', 0.5), 0, 0.3, 0); add(g, geo('ml2', () => new THREE.CylinderGeometry(0.03, 0.03, 0.2, 14)), mat('mred', '#a3262a', 0.4), 0, 0.72, 0, Math.PI / 2); },
  shield(g) {
    add(g, geo('sh', () => { const p = new THREE.CylinderGeometry(0.75, 0.75, 1.18, 14, 1, true, -0.38, 0.76); p.translate(0, 0, -0.68); return p; }), mat('sh', '#cfe0ea', 0.12, 0, { transparent: true, opacity: 0.34, side: THREE.DoubleSide, depthWrite: false }), 0, 0.1, 0.14);
    add(g, geo('sh2', () => { const p = new THREE.CylinderGeometry(0.757, 0.757, 0.17, 14, 1, true, -0.34, 0.68); p.translate(0, 0, -0.68); return p; }), (M.shl ||= new THREE.MeshStandardMaterial({ map: policeLabel(), roughness: 0.4, side: THREE.DoubleSide })), 0, 0.36, 0.146);
    for (const y of [-0.49, 0.69]) add(g, geo('sh3', () => { const p = new THREE.CylinderGeometry(0.757, 0.757, 0.03, 14, 1, true, -0.38, 0.76); p.translate(0, 0, -0.68); return p; }), mat('shr', '#22262c', 0.5, 0, { side: THREE.DoubleSide }), 0, y, 0.142);
  },
  net(g) { add(g, geo('nt', () => new THREE.CylinderGeometry(0.045, 0.045, 0.7, 12)), mat('nt', '#3b4a35', 0.7), 0, 0.12, 0.05, Math.PI / 2); add(g, geo('nt2', () => new THREE.CylinderGeometry(0.075, 0.05, 0.16, 12)), mat('bt', '#17181b'), 0, 0.12, 0.42, Math.PI / 2); },
  megaphone(g) { add(g, geo('mg', () => new THREE.CylinderGeometry(0.1, 0.03, 0.26, 16, 1, true)), mat('mg', '#e8e6dd', 0.5, 0, { side: THREE.DoubleSide }), 0, 0.12, 0.12, Math.PI / 2); add(g, geo('mg2', () => new THREE.BoxGeometry(0.03, 0.12, 0.04)), mat('mred', '#a3262a'), 0, 0.04, 0.02); },
};
export const npcProp = (id) => { if (!B[id]) return null; const g = new THREE.Group(); B[id](g); return g; };
/** 投網（地面に広がる網） */
export function netMesh() {
  const g = new THREE.CircleGeometry(1.5, 20), c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); x.strokeStyle = '#d9dccb'; x.lineWidth = 3; for (let i = -128; i < 256; i += 16) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i + 128, 128); x.moveTo(i + 128, 0); x.lineTo(i, 128); x.stroke(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, 2); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const r = Math.hypot(p.getX(i), p.getY(i)); p.setZ(i, 0.75 * Math.exp(-r * r * 1.4)); } g.rotateX(-Math.PI / 2); g.computeVertexNormals();
  return new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: t, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.9 }));
}

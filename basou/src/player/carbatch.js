// 車の部品の一括描画。色を塗り替えない材質(樹脂・灯具・ガラス・文字・琺瑯)を、全部の車ぶん材質ごとに1回の描画へまとめる。
// 部品のノードは車の中に残し(姿勢・行列の元)、描画だけをこちらが受け持つ。へこみ・炎上で形や材質が変わる部品は release() で個別の描画へ戻す。
import * as THREE from 'three';
const OK = /^M_(plastic|lamp|glass|carglass|detail|enamel)/, SKIP = /detail|lamp|glass/i;
class CarBatch extends THREE.BatchedMesh {
  /** 影: 最も近い段だけ描く。遠い段は render.js が LOD1 へ差し替えるので、ここでは何も出さない */
  onBeforeShadow(r, o, cam, sc, g, m) { if (this.low || sc.right - sc.left > 45) { this._multiDrawCount = 0; return; } super.onBeforeShadow(r, o, cam, sc, g, m); }
}
export function createCarBatches(game) {
  const map = new Map(); let ready = false;   // 材質 -> { mesh, geo: Map(geometry->id) }
  const each = (root, fn) => { for (const c of root.children) if (!/^(LOD1|COL)/.test(c.userData?.name || c.name)) c.traverse((n) => { if (n.isMesh && !Array.isArray(n.material) && OK.test(n.material?.name || '')) fn(n); }); };
  const api = {
    /** 群GLBの全車種の部品を材質ごとに集める */
    init(scene) {
      for (const m of scene?.children || []) { if (!m.children.some((c) => /^LOD1/.test(c.userData?.name || c.name))) continue; each(m, (n) => { let e = map.get(n.material); if (!e) map.set(n.material, e = { set: new Set(), geo: new Map(), mesh: null }); e.set.add(n.geometry); }); }
      for (const [mat, e] of map) {
        let nv = 0, ni = 0; for (const g of e.set) { nv += g.attributes.position.count; ni += g.index ? g.index.count : 0; }
        const b = e.mesh = new CarBatch(160, nv, ni, mat); b.name = 'cars_' + mat.name; b.low = game.settings.quality === 'low'; b.frustumCulled = false; b.sortObjects = !!mat.transparent; b.castShadow = !SKIP.test(mat.name); b.receiveShadow = true; b.matrixAutoUpdate = false; b.visible = false; b.raycast = () => {};
        for (const g of e.set) { try { e.geo.set(g, b.addGeometry(g)); } catch (x) { console.warn('[carbatch]', mat.name, x?.message || x); } } e.set = null; e.n = 0; game.scene.add(b);
      }
      ready = map.size > 0;
    },
    /** 1台ぶんを登録し、部品の一覧を返す */
    add(model) { const L = []; if (!ready) return L; each(model, (n) => { const e = map.get(n.material), g = e?.geo.get(n.geometry); if (g == null) return; if (e.mesh.instanceCount >= e.mesh.maxInstanceCount) e.mesh.setInstanceCount(e.mesh.maxInstanceCount * 2); const id = e.mesh.addInstance(g); e.mesh.setVisibleAt(id, false); n.layers.disableAll(); e.n++; L.push({ n, e, id, on: false }); }); return L; },
    /** 車の表示の有無と姿勢を写す */
    sync(L, on) { for (let i = 0; i < L.length; i++) { const p = L[i]; if (p.on !== on) { p.on = on; p.e.mesh.setVisibleAt(p.id, on); } if (on) p.e.mesh.setMatrixAt(p.id, p.n.matrixWorld); } },
    release(L, node = null) { for (let i = L.length - 1; i >= 0; i--) { const p = L[i]; if (node && p.n !== node) continue; p.e.mesh.deleteInstance(p.id); p.e.n--; p.n.layers.set(0); L.splice(i, 1); } },
    frame() { for (const e of map.values()) { let v = false; if (e.n) { const I = e.mesh._instanceInfo; for (let i = 0; i < I.length && !v; i++) v = I[i].active && I[i].visible; } e.mesh.visible = v; } },
  };
  return api;
}

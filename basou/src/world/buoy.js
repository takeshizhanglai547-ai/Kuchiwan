// 浮き沈み: 落ちた小物・破片・倒れた人（ラグドール）は水に浮いて流れ、石や鉄は沈む。係留した船とブイは波で上下する
import * as THREE from 'three';
const SINK = /jizo|lantern|rock|boulder|tetrapod|bollard|safe|goldbar|lpgas|jihanki|post$|bell|tire|barricade|guardrail|drum|weir|curve_mirror|blockwall|saisen/;
export function createBuoy(game, I, Wt) {
  const P = game.physics, hy = Wt.hydro, B = P.G.BITS, f = { x: 0, z: 0 }, v3 = { x: 0, y: 0, z: 0 }; let boats = null; const m = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(), n = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), qy = new THREE.Quaternion();
  let splash = 0, dtc = 1 / 60; const act = [], push = (b) => { act.push(b); };
  const each = (b) => {
    if (!b.isDynamic?.() || b.numColliders() < 1) return; const c = b.collider(0), g = c.collisionGroups() >>> 16; if (g & B.VEHICLE) return; const t = b.translation(), y = Wt.heightAt(t.x, t.z); if (y == null) return; const d = P.userData(c), rag = g & B.RAGDOLL, sink = d?.id && SINK.test(d.id), r = rag ? 0.16 : 0.14, sub = Math.min(1, Math.max(0, (y - t.y + r) / (2 * r))); if (sub <= 0) return; const kind = Wt.kind; if (kind === 'paddy' || kind === 'ditch') return;
    const lv = b.linvel(), k = 1 - Math.exp(-dtc * (rag ? 2.6 : 3) * sub); if (lv.y < -2.5 && sub < 0.8 && splash <= 0) { splash = 0.12; p.set(t.x, y, t.z); game.fx?.burst?.('water', p, { scale: Math.min(1.2, -lv.y / 7) }); game.audio?.play?.('splash', { pos: { x: t.x, y, z: t.z }, vol: 0.4 }); }
    Wt.flowAt(t.x, t.z, f); v3.x = lv.x + (f.x - lv.x) * k; v3.z = lv.z + (f.z - lv.z) * k; v3.y = lv.y * Math.exp(-dtc * 2.4 * sub) + 9.81 * dtc * sub * (sink ? 0.45 : rag ? 1.55 : 1.9); b.setLinvel(v3, true); const w = b.angvel(), e = Math.exp(-dtc * 1.6 * sub); w.x *= e; w.y *= e; w.z *= e; b.setAngvel(w, true);
  };
  return {
    update(dt) { if (dt <= 0) return; dtc = dt; splash -= dt; act.length = 0; P.world.forEachActiveRigidBody(push); for (const b of act) each(b); },
    frame(cam) {
      if (!hy?.sm) return; boats ||= I.items.filter((o) => /^boat_|^buoy/.test(o.id) && o.z > 300 && hy.at(o.x, o.z) != null); const c = cam.position; for (const o of boats) {
        if (!o.on || (o.x - c.x) ** 2 + (o.z - c.z) ** 2 > 260 * 260) continue; const e = o.id === 'buoy' ? 0.5 : 1.6, h = hy.sea(o.x, o.z); if (h == null) continue; const hx = hy.sea(o.x + e, o.z) ?? h, hz = hy.sea(o.x, o.z + e) ?? h, k = o.id === 'buoy' ? 0.9 : 0.75; n.set((h - hx) / e * k, 1, (h - hz) / e * k).normalize(); q.setFromUnitVectors(Y, n).multiply(qy.setFromAxisAngle(Y, o.ry)); m.compose(p.set(o.x, o.y + (h - hy.sm.level) * k, o.z), q, s.setScalar(o.s)); for (const a of o.parts) if (a.v) a.b.setMatrixAt(a.i, m); }
    },
  };
}

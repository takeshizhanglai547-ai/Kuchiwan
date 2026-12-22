// 樹の幹（1.8万本の円柱）と屋外の小物の箱（生垣・塀・柵・電柱…約2700個）の当たりを、人や車の近くの区画だけ物理世界に置く。
// Rapier の world.step は眠っていても・setEnabled(false)でも全コライダー数に比例して遅くなる（1.8万本で約10ms/歩）。
// 建物・橋・扉・地形・三角形メッシュは床になるので常設のまま。世界側が自前で間引けば対象が見つからず何もしない。
const CELL = 24, IN = 56, OUT = 80, CYL = 10, BOX = 1;   // ShapeType
const KEEP = /^(building|door|bridge|ground|bound|terrain|crossing|rail$|train|static|vehicle|grandstand|bench|goal_gate)/;   // 床や足場・任務で参照するもの
export function streamStatics(P, minCount = 64) {
  const { R, world, G } = P, cells = new Map(), live = new Set(), old = []; let trunks = 0, boxes = 0;
  world.forEachCollider((c) => {
    if (c.parent()) return; const u = P.userData(c), s = c.shapeType(); if (!u?.tag) return; if (s === CYL && u.tag === 'tree') trunks++; else if (s === BOX && !KEEP.test(u.tag) && c.collisionGroups() === G.WORLD) {
      if (u.item && !(u.item.cols?.includes(c))) return; if (!u.item && u.tag !== 'race_rail') return; boxes++;   // 持ち主が分からない箱には触らない
    } else return; old.push(c);
  });
  if (old.length < minCount) return null;
  for (const c of old) {
    const p = c.translation(), u = P.userData(c), i = Math.floor(p.x / CELL), j = Math.floor(p.z / CELL), k = i * 4096 + j; let e = cells.get(k); if (!e) cells.set(k, e = { x: (i + 0.5) * CELL, z: (j + 0.5) * CELL, l: [], on: false });
    const it = u.item || null, n = it ? it.cols.indexOf(c) : -1; let d;
    if (c.shapeType() === CYL) d = R.ColliderDesc.cylinder(c.halfHeight(), c.radius()).setTranslation(p.x, p.y, p.z); else { const h = c.halfExtents(); d = R.ColliderDesc.cuboid(h.x, h.y, h.z).setTranslation(p.x, p.y, p.z).setRotation(c.rotation()); }
    e.l.push({ d: d.setFriction(c.friction()).setCollisionGroups(G.WORLD), u, it, n, c: null }); P.data.delete(c.handle); if (it) it.cols[n] = null;
  }
  for (const c of old) world.removeCollider(c, false);
  const load = (e) => { e.on = true; live.add(e); for (const o of e.l) { if (o.it) { if (o.it.on === false || !o.it.cols || o.it.cols[o.n]) continue; } o.c = P.setData(world.createCollider(o.d), o.u); if (o.it) o.it.cols[o.n] = o.c; } };
  const drop = (e) => { e.on = false; live.delete(e); for (const o of e.l) { const c = o.c; o.c = null; if (!c) continue; if (o.it) { if (o.it.cols?.[o.n] !== c) continue; o.it.cols[o.n] = null; } P.data.delete(c.handle); world.removeCollider(c, false); } };   // 壊されて世界側が外したものは触らない
  const far = (e, pts, m) => { for (let i = 0; i < m; i++) if (Math.max(Math.abs(pts[i].x - e.x), Math.abs(pts[i].z - e.z)) < OUT) return false; return true; };
  return {
    trunks, boxes, total: trunks + boxes, live, get count() { let s = 0; for (const e of live) for (const o of e.l) if (o.c) s++; return s; },
    /** pts: 位置の配列（先頭m件）。必要な区画を足し、離れた区画を外す */
    update(pts, m = pts.length) {
      for (const e of live) if (far(e, pts, m)) drop(e);
      for (let a = 0; a < m; a++) { const p = pts[a]; for (let i = Math.floor((p.x - IN) / CELL); i <= Math.floor((p.x + IN) / CELL); i++) for (let j = Math.floor((p.z - IN) / CELL); j <= Math.floor((p.z + IN) / CELL); j++) { const e = cells.get(i * 4096 + j); if (e && !e.on) load(e); } }
    },
  };
}

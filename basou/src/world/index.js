// 八重咲村。game.world
import * as THREE from 'three';
import './atmos.js';
import { noise2D, waterNormals } from './noise3d.js';
import { createTerrain } from './terrain.js';
import { createRain } from '../fx/rain.js';
import { createRoads } from './roads.js';
import { createWater } from './water.js';
import { createVeg } from './veg.js';
import { createInstances } from './inst.js';
import { createTrees } from './trees.js';
import { createLine } from './line.js';
import { createBuoy } from './buoy.js';
import { trackPoint, nearestOnLine, inPoly } from './geom.js';
const opt = async (f) => { try { return await f(); } catch (e) { console.error('[world]', e); return null; } };
export default (game) => {
  const fr = new THREE.Frustum(), pm = new THREE.Matrix4(); let D = null, R = null, Wt = null, I = null, L = null, Bu = null; const parts = [];
  /** 道路脇の安全な地点（建物・水・急斜面を除く） */
  function roadside() { const o = [], pl = game.data.world?.plots || []; for (const r of game.data.world?.roads || []) for (let i = 4; i < r.pts.length - 4; i += 4) for (const s of [-1, 1]) { const a = r.pts[i], b = r.pts[i + 1], l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, k = r.width / 2 + 0.5, x = a[0] - (b[2] - a[2]) / l * s * k, z = a[2] + (b[0] - a[0]) / l * s * k; if (Math.max(Math.abs(x), Math.abs(z)) > 455 || R.deckY(x, z) != null || Wt.heightAt(x, z) != null) continue; const y = D.H.at(x, z); if (Math.abs(D.H.at(x + 0.6, z) - y) + Math.abs(D.H.at(x, z + 0.6) - y) > 0.4) continue; if (pl.some((p) => Math.abs((x - p.x) * Math.cos(p.heading) - (z - p.z) * Math.sin(p.heading)) < p.w / 2 + 0.8 && Math.abs((x - p.x) * Math.sin(p.heading) + (z - p.z) * Math.cos(p.heading)) < p.d / 2 + 0.8)) continue; o.push({ x, z, road: r.id, heading: Math.atan2(b[0] - a[0], b[2] - a[2]) + (s > 0 ? Math.PI : 0) }); } return o; }
  const near = []; let rsp = null;
  const S = {
    name: 'world', order: 10, doors: [], breakables: [], interiors: [], pois: {}, dynamicProps: [], ready: false,
    async init() {
      game.world = S; for (const p of game.data.pois?.pois || []) S.pois[p.id] = p;
      const r = game.rng.stream('worldgen'); S.noise2 = noise2D(r); S.waterN = waterNormals(r); game.renderer.shadowMap.type = THREE.PCFShadowMap;
      D = S.ground = await createTerrain(game); R = S.roads = createRoads(game, D); S.roadGraph = R.graph; Wt = S.water = await createWater(game, D, R); parts.push(Wt); S.rainFx = createRain(game); parts.push(S.veg = createVeg(game, D, Wt));
      I = S.inst = await createInstances(game, D, S); parts.push(I); S.veg.setCrops?.(I); parts.push(S.trees = createTrees(game, D, I));
      Bu = createBuoy(game, I, Wt); L = S.line = createLine(game, D, I, S); parts.push(L); S.train = L.train; S._side = roadside();
      S.doors = I.doors; S.interiors = I.interiors; S.breakables = I.breakables; S.dynamicProps = I.dyn; S.spawns = I.spawns; S.models = I.models;
      S.ready = true;
    },
    // ---- 問い合わせ
    heightAt(x, z, y = null) { const d = R?.deckY?.(x, z); if (d != null && (y == null || y > d - 1.2)) return d; return D ? D.H.at(x, z) : 0; },
    normalAt(x, z, o = new THREE.Vector3()) { if (R?.deckY?.(x, z) != null) return o.set(0, 1, 0); return D.H.normal(x, z, o, 0.8); },
    surfaceAt(x, z) { if (!D) return 'grass'; const d = R?.deckY?.(x, z); return d != null ? 'asphalt' : D.surfaceAt(x, z); },
    waterHeightAt: (x, z) => Wt?.heightAt?.(x, z) ?? null,
    waterKindAt: (x, z) => Wt?.kindAt?.(x, z) ?? (Wt?.heightAt?.(x, z) != null ? 'river' : null), waterFlowAt(x, z, o = { x: 0, z: 0 }) { o.x = o.z = 0; return Wt?.flowAt?.(x, z, o) ?? o; }, wetAt: (x, z) => Wt?.wetAt?.(x, z) ?? 0, get sea() { return game.data.world?.sea || null; },
    onTier() { Wt?.onTier?.(); },
    fieldAt: (x, z) => Wt?.fieldAt?.(x, z) ?? null,
    reflectLevel: (p) => Wt?.reflectLevel?.(p) ?? null,
    beforeReflect(on) { if (Wt?.mesh) Wt.mesh.visible = !on; if (Wt?.aqua?.root) Wt.aqua.root.visible = !on; },
    trackPoint: (s, lane = 0) => trackPoint(game.data.world.racetrack, s, lane), get racetrack() { return game.data.world?.racetrack; },
    isIndoors: (p) => !!(p && I?.isIndoors(p)), interiorAt: (p) => I?.isIndoors(p) || null,
    harvestAt: (x, z, r, by) => S.veg?.harvestAt?.(x, z, r, by) ?? 0,
    breakAt: (p, r, f, by) => I?.breakAt(p, r, f, by) ?? 0, addDynamicProp: (id, o) => I?.addDynamicProp(id, o) ?? null,
    update(dt) { Wt?.setTime?.(game.time.t); Bu?.update(dt); I?.update(dt); L?.update?.(dt); },
    spawnPointNear(x, z, minR = 20, maxR = 80) { rsp ||= game.rng.stream('spawnpt'); near.length = 0; for (const p of S._side || []) { const d = Math.hypot(p.x - x, p.z - z); if (d >= minR && d <= maxR) near.push(p); } return near.length ? near[Math.floor(rsp.next() * near.length) % near.length] : null; },
    postReflect() { S.rainFx?.frame(game.camera, game.sky?.rain || 0, !!game.renderSys?.under); Wt?.aqua?.frame(game.camera, game.renderSys); if (Wt?.uni) { const u = Wt.uni, rs = game.renderSys; u.uTm.value = game.time.t; u.tRefl.value = rs?.reflTex || null; u.uRL.value.set(rs?.reflLevel ?? 0, rs?.reflTex && rs.reflOK ? 1 : 0, game.sky?.rain || 0, 0); if (rs?.reflMat) u.uRM.value = rs.reflMat; } },
    preRender(cam, full, fn) { pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); fr.setFromProjectionMatrix(pm); D.cull(cam, fr, full); for (const p of parts) p.preRender?.(cam, fr, full, fn); Bu?.frame(cam); },
  };
  void nearestOnLine; void inPoly; void opt;
  return S;
};

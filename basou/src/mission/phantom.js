// 相手モジュールが無い・モデルが無いときの代役。actor として叩ける・見えるだけの簡素な物体。
import * as THREE from 'three';
import { groundY } from './util.js';
import { buildProp } from './propart.js';
import { floorAt } from '../player/util.js';
const geo = {}, mat = {};
const G = (k, f) => (geo[k] ??= Object.assign(f(), { userData: { shared: true } }));
const M = (c, r = 0.85) => (mat[c] ??= Object.assign(new THREE.MeshStandardMaterial({ color: c, roughness: r }), { userData: { shared: true } }));
export function phantomActor(game, { kind = 'npc', name = '', pos, heading = 0, hp = 60, radius = 0.4, height = 1.55, color = 0x6b5a4a, visible = true, object = null }) {
  const o = object || new THREE.Group();
  if (!object && visible) { const b = new THREE.Mesh(G('cap', () => new THREE.CapsuleGeometry(0.24, 0.8, 4, 10)), M(color)); b.position.y = 0.7; b.castShadow = true; const h = new THREE.Mesh(G('hd', () => new THREE.SphereGeometry(0.13, 12, 10)), M(0xd8a888)); h.position.y = 1.42; h.castShadow = true; o.add(b, h); }
  if (!object) { o.position.set(pos.x, pos.y, pos.z); o.rotation.y = heading; game.scene?.add?.(o); }
  const actor = { kind, name, pos: new THREE.Vector3(pos.x, pos.y, pos.z), vel: new THREE.Vector3(), heading, radius, height, hp, maxHp: hp, alive: true, down: false, faction: 'mission' };
  const ph = { actor, object: o, name, phantom: true, remove() { game.actors?.remove?.(actor); if (o.parent) o.parent.remove(o); } };
  actor.owner = ph;
  actor.takeHit = (hit) => { if (actor.down) return; actor.hp -= hit?.dmg || 10; game.events.emit('actor:hit', { actor, hit }); game.fx?.burst?.('dust', actor.pos, { scale: 0.6 }); if (actor.hp <= 0) { actor.down = true; if (!object) o.rotation.x = -Math.PI / 2; game.events.emit('actor:down', { actor, by: hit?.from || null, weapon: hit?.weapon }); ph.onDown?.(hit); } };
  game.actors?.add?.(actor); return ph;
}
/** 小物を置く。world が用意した模型を優先し、無ければ単純な形 */
export function makeProp(game, model, q, { scale = 1, dynamic = false, mass = 8, ry } = {}) {
  const y0 = q.y ?? groundY(game, q.x, q.z), y = game.physics?.world ? floorAt(game, q.x, y0, q.z, 1.3, 3) : y0;   // 床や机の上に載せる
  if (!game.data.models?.[model]) { const o = buildProp(model); if (o) { o.position.set(q.x, y, q.z); o.rotation.y = ry ?? q.heading ?? 0; o.scale.setScalar(scale); game.scene?.add?.(o); return { object: o, body: null, remove() { o.removeFromParent(); } }; } }
  try { const p = game.world?.addDynamicProp?.(model, { x: q.x, y, z: q.z, ry: ry ?? q.heading ?? 0, dynamic, mass }); if (p?.object) { if (scale !== 1) p.object.scale.multiplyScalar(scale); return p; } } catch (e) { console.warn('[mission] prop', model, e.message); }
  const S = { kairanban: [0.24, 0.02, 0.33, 0x3f6b4a], gomi_bag: [0.45, 0.42, 0.4, 0xdfe6e2], vase: [0.24, 0.4, 0.24, 0x35506e], painting: [0.8, 0.6, 0.05, 0x9c6b3c], goldbar: [0.18, 0.07, 0.08, 0xd8a628], barricade: [1.6, 0.9, 0.3, 0xd98a24], drum: [0.58, 0.88, 0.58, 0x2d5f8a], jizo: [0.32, 0.72, 0.28, 0x8d8d86], signboard: [1.8, 1.5, 0.08, 0xe8e6de], goal_gate: [0.24, 0.2, 0.03, 0xf2f2f2], speaker: [0.6, 1.1, 0.5, 0x222428] }[model] || [0.35, 0.35, 0.35, 0xb39a6e];
  const m = new THREE.Mesh(G('box' + model, () => new THREE.BoxGeometry(S[0], S[1], S[2])), M(S[3])); m.position.set(q.x, y + S[1] * scale / 2, q.z); m.rotation.y = ry ?? q.heading ?? 0; m.scale.setScalar(scale); m.castShadow = m.receiveShadow = true; game.scene?.add?.(m);
  return { object: m, body: null, placeholder: true, remove() { m.parent?.remove(m); } };
}

// 本物の systems/physics を node 上で動かすための偽ゲーム
import './P_helper.mjs'; import * as THREE from 'three'; import { DEFS, WEAPONS, ROOT } from './P_helper.mjs'; import fs from 'node:fs';
const { Physics } = await import('../src/core/physics.js'), { EventBus } = await import('../src/core/events.js'), { Rng } = await import('../src/core/rng.js'), { SystemRegistry } = await import('../src/core/systems.js');
globalThis.location ??= { search: '' }; globalThis.window ??= globalThis;
export async function makeGame({ world = null, realChar = false } = {}) {
  const g = { scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 2000), events: new EventBus(), rng: new Rng(1), assets: { manifest: {}, gltf: async () => null, texture: async () => null, json: async () => null }, data: { vehicles: DEFS, weapons: WEAPONS, pois: JSON.parse(fs.readFileSync(ROOT + '/data/pois.json', 'utf8')), roads: JSON.parse(fs.readFileSync(ROOT + '/data/roads.json', 'utf8')) }, params: { test: true }, settings: { quality: 'high', shake: 1 }, time: { t: 0, frame: 0 }, timeScale: 1, state: 'play', isTouch: false, log: [] };
  const cur = new Set(), prv = new Set(), ax = {}; g.input = { ax, hold: cur, down: (a) => cur.has(a), pressed: (a) => cur.has(a) && !prv.has(a), released: (a) => !cur.has(a) && prv.has(a), axis: (n) => (n === 'throttle' ? Math.max(0, ax.moveY || 0) : n === 'brake' ? Math.max(0, -(ax.moveY || 0)) : ax[n] || 0), consumeLook: (o) => { o.x = o.y = 0; } };
  if (world) g.world = world; const emit = g.events.emit.bind(g.events); g.events.emit = (n, p) => { g.log.push([n, p]); emit(n, p); };
  g.physics = new Physics(g); await g.physics.init(); g.systems = new SystemRegistry(g); g.systems.loadAll.bind(g.systems);
  const mods = [['actors', '../src/core/actors.js'], ['vehicles', '../src/player/vehicles.js'], ['player', '../src/player/player.js'], ['combat', '../src/player/combat.js'], ['fx', '../src/fx/fx.js'], ['camera', '../src/player/camera.js']]; void realChar;
  await g.systems.loadAll(mods.map(([name, f]) => ({ name, load: () => import(f) }))); g.systems.reset();
  g.step = (n = 1, each = null) => { for (let i = 0; i < n; i++) { const dt = g.timeScale / 60; g.time.t += dt; g.time.frame++; g.systems.update(dt); g.physics.step(dt); g.systems.lateUpdate(dt); g.systems.frame(0, 1 / 60); prv.clear(); for (const a of cur) prv.add(a); each?.(i); } };
  g.tap = (a, n = 1) => { cur.add(a); g.step(n); cur.delete(a); g.step(1); };
  g.bot = (x, z, o = {}) => { const a = { kind: 'npc', pos: new THREE.Vector3(x, 0, z), vel: new THREE.Vector3(), heading: 0, radius: 0.28, height: 1.65, hp: 100, alive: true, down: false, faction: 'village', hits: [], takeHit(h) { a.hits.push(h); a.hp -= h.dmg; }, ...o }; return g.actors.add(a); };
  g.faults = () => g.systems.describe().filter((s) => s.faulted).map((s) => s.name).concat(g.systems.failed); return g;
}

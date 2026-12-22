// src/game/supply.js — LEDGER's resupply pod (owner: stage lane). One pooled pod per game: it falls
// near the player in the quiet seconds between acts, marks itself with a blue-white beam and refills
// every magazine (+ a field repair) when the rig walks up to it. Gives the breather a purpose.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { pointFree } from '../enemies/ai.js';

export const SUPPLY = { from: 90, speed: 62, reach: 9.5, repair: 0.25, beam: 46, dist: [34, 62] };

const _p = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3();
const _sfx = { pos: null, pitch: 1, volume: 1 };

function paint(g, r, gr, b) {
  const n = g.attributes.position.count, c = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { c[i * 3] = r; c[i * 3 + 1] = gr; c[i * 3 + 2] = b; }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
}
const at = (g, x, y, z, ry = 0, rz = 0) => { if (rz) g.rotateZ(rz); if (ry) g.rotateY(ry); g.translate(x, y, z); return g; };

/** Armoured ammunition canister: octagonal body, collars, four splayed fins, lamp slots (separate). */
function podGeometry() {
  const S = [0.16, 0.17, 0.18], D = [0.05, 0.052, 0.056], O = [0.62, 0.24, 0.05];
  const parts = [
    paint(at(new THREE.CylinderGeometry(1.15, 1.3, 2.6, 8), 0, 1.7, 0), ...S),
    paint(at(new THREE.CylinderGeometry(1.4, 1.4, 0.3, 8), 0, 0.55, 0), ...D),
    paint(at(new THREE.CylinderGeometry(1.28, 1.28, 0.24, 8), 0, 2.2, 0), ...O),
    paint(at(new THREE.CylinderGeometry(0.62, 1.15, 0.55, 8), 0, 3.26, 0), ...D),
    paint(at(new THREE.CylinderGeometry(0.1, 0.1, 1.3, 6), 0.32, 3.9, 0), ...D),
  ];
  for (let k = 0; k < 4; k++) {
    const a = k * Math.PI / 2 + Math.PI / 8;
    const fin = new THREE.BoxGeometry(0.16, 2.3, 0.9); fin.translate(0, 0, 0.35); fin.rotateX(-0.28);
    parts.push(paint(at(fin, Math.sin(a) * 1.35, 1.1, Math.cos(a) * 1.35, 0), ...D));
    parts.push(paint(at(new THREE.BoxGeometry(0.75, 0.16, 0.75), Math.sin(a) * 1.75, 0.08, Math.cos(a) * 1.75, a), ...S));
  }
  const flat = parts.map((g) => (g.index ? g.toNonIndexed() : g));
  const out = mergeGeometries(flat);
  parts.forEach((g) => g.dispose()); flat.forEach((g) => g.dispose());
  out.computeVertexNormals();
  return out;
}

const BEAM_VS = /* glsl */`
varying vec2 vUv; varying float vF;
#include <fog_pars_vertex>
void main() {
  vUv = uv;
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  vF = abs(normalize(normalMatrix * normal).z);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const BEAM_FS = /* glsl */`
uniform float uTime; uniform float uK;
varying vec2 vUv; varying float vF;
#include <fog_pars_fragment>
void main() {
  float a = pow(vF, 2.5) * pow(1.0 - vUv.y, 1.7) * uK;
  a *= 0.8 + 0.2 * sin(vUv.y * 60.0 - uTime * 9.0);
  float f = 1.0;
  #ifdef USE_FOG
    #ifdef FOG_EXP2
      f = exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
    #endif
  #endif
  gl_FragColor = vec4(vec3(0.16, 0.46, 0.8) * a * f, 1.0);
}`;

export class SupplyPod {
  constructor(game) {
    this.game = game;
    this.state = 'idle';                 // idle | fall | ready
    this.t = 0; this.fxT = 0; this.vy = 0;
    this.pos = new THREE.Vector3();
    this.root = new THREE.Group(); this.root.name = 'supply_pod'; this.root.visible = false;
    this.body = new THREE.Mesh(podGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.55 }));
    this.body.castShadow = true; this.body.receiveShadow = true;
    const lamp = new THREE.CylinderGeometry(1.19, 1.21, 0.14, 8, 1, true); lamp.translate(0, 2.75, 0);
    this.lamp = new THREE.Mesh(lamp, new THREE.MeshBasicMaterial({ color: new THREE.Color(1.2, 3.2, 4.6) }));
    const beam = new THREE.CylinderGeometry(1.5, 1.1, SUPPLY.beam, 16, 1, true); beam.translate(0, SUPPLY.beam / 2 + 5.4, 0);
    this.uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTime: { value: 0 }, uK: { value: 0 } }]);
    this.beam = new THREE.Mesh(beam, new THREE.ShaderMaterial({
      name: 'supply_beam', uniforms: this.uniforms, vertexShader: BEAM_VS, fragmentShader: BEAM_FS, fog: true,
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    }));
    this.beam.renderOrder = 6;
    this.body.scale.setScalar(1.6); this.lamp.scale.setScalar(1.6);
    this.root.add(this.body, this.lamp, this.beam);
    game.scene.add(this.root);
  }

  reset() { this.state = 'idle'; this.root.visible = false; }

  /** Drop beside the player's line of sight, on open ground it can see. */
  call() {
    const g = this.game, p = g.player, ph = g.physics;
    if (!p) return false;
    const aim = p.controller ? p.controller.aimYaw : p.yaw, [d0, d1] = SUPPLY.dist;
    let found = false;
    for (let i = 0; i < 32 && !found; i++) {
      const a = aim + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.2 + 0.24, d = i % 3 === 0 ? d0 : i % 3 === 1 ? (d0 + d1) / 2 : d1;
      const x = p.pos.x + Math.sin(a) * d, z = p.pos.z + Math.cos(a) * d;
      if ((g.arena.meltAt && g.arena.meltAt(x, z) > 0) || !pointFree(ph, x, z, 4) || ph.queryBox(x - 2, 4, z - 2, x + 2, SUPPLY.from, z + 2, _c) > 0) continue;
      this.pos.set(x, ph.groundHeight(x, z), z);
      _a.set(p.pos.x, p.pos.y + 7, p.pos.z); _b.set(x, this.pos.y + 3, z);
      found = ph.lineOfSight(_a, _b);
    }
    if (!found) return false;
    this.state = 'fall'; this.t = 0; this.fxT = 0;
    this.root.visible = true; this.beam.visible = false;
    this.root.rotation.y = aim;
    g.hud.callout('SUPPLY POD INBOUND', '補給ポッド投下', 'info', 2.6);
    return true;
  }

  get y() { return this.state === 'fall' ? Math.max(0, SUPPLY.from - SUPPLY.speed * this.t) : 0; }

  update(dt) {
    if (this.state === 'idle') return;
    const g = this.game, p = g.player;
    this.t += dt; this.fxT -= dt;
    if (this.state === 'fall') {
      const h = this.y;
      _p.set(this.pos.x, this.pos.y + h, this.pos.z);
      if (this.fxT <= 0) { this.fxT = 0.03; _p.y += 3; g.fx.spawn('shell_trail', _p, _up, 1.4); _p.y -= 3; }
      if (h <= 0) {
        this.state = 'ready'; this.t = 0; this.beam.visible = true;
        g.fx.spawn('dust_kick', this.pos, null, 2.6); g.fx.spawn('impact_ground', this.pos, null, 2.4);
        _sfx.pos = this.pos; _sfx.pitch = 0.7; g.audio.play('land', _sfx);
        const d = p ? p.pos.distanceTo(this.pos) : 999;
        if (d < 100) g.cam.shake(0.3 * (1 - d / 100));
      }
      return;
    }
    if (!p || !p.alive || Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) > SUPPLY.reach || p.pos.y > this.pos.y + 14) return;
    p.loadout.reset();
    p.ap = Math.min(p.apMax, Math.round(p.ap + p.apMax * SUPPLY.repair));
    this.reset();
    _p.copy(this.pos); _p.y += 2;
    g.fx.spawn('impact_energy', _p, null, 1.6);
    g.audio.play('repair');
    g.hud.callout('RESUPPLIED', '補給完了 — 弾薬全回復', 'info', 2.4);
    g.events.emit('player:resupply', { ap: p.ap });
  }

  frame(alpha) {
    if (this.state === 'idle') return;
    this.root.position.set(this.pos.x, this.pos.y + this.y, this.pos.z);
    this.uniforms.uTime.value = this.game.time;
    this.uniforms.uK.value = Math.min(1, this.t / 0.5);
  }

  dispose() {
    this.game.scene.remove(this.root);
    for (const m of [this.body, this.lamp, this.beam]) { m.geometry.dispose(); m.material.dispose(); }
  }
}
const _c = [];
const _up = new THREE.Vector3(0, 1, 0);

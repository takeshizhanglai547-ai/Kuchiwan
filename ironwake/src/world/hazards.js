// src/world/hazards.js — the pier itself fights back (owner: stage lane).
//
//   SLAG ERUPTIONS  act 4 (`boss`): the tapped furnace overloads the runners under the deck. A ring
//                   lights up, fills with molten light for 1.5 s, then a column of slag blows out.
//   MORTAR ROUNDS   act 2 (`relays`): standing still draws one ranged shell (same ring, red, closing in).
//                   It never fires at a moving rig, so it is a lesson and not noise.
//   OPEN CHANNELS   whenever the slag runs (arena.meltAt): a rig STANDING in the melt is warned at once
//                   and burns after a short grace. Crossing it at any speed is free, so are the crossing plates.
// All of it hurts EVERY rig in reach, enemies included: baiting CINDERHOUND onto a ring is a tactic.
//
// FAIRNESS (pure helpers below, tests/encounters.test.mjs): a warning lasts >= 1.2 s, the ring is
// never placed under a rig that cannot leave it (staggered, or boxed in by walls), rings of one burst
// never overlap, and a player staggered inside a ring gets a short extension once.
//
// API (game.hazards):  setAct(id | null, seconds)  ·  erupt(x, z, {kind, warn}) -> slot | null
//                      barrage({n, every, spread}) walking mortar fire on the player  ·  ceaseFire()
//                      fire(x, z, seconds, source)  a crater that keeps burning (siege mortar): ground denial, no warning ring
//                      eruptions (pool)  ·  activeCount()  ·  clear()
//                      meltContact(actor) seconds of contact with a channel
// Events: 'hazard:warn' / 'hazard:erupt' { pos, radius, kind 'slag'|'mortar', seconds } (payloads reused);
//         'hazard:warn' with kind 'melt' while a rig of the player's team stands in a channel
// Two draw calls (instanced ground rings + instanced columns), no lights of its own (fx pool).
import * as THREE from 'three';
import { dealDamage } from '../game/combat.js';
import { pointFree } from '../enemies/ai.js';

export const HAZARD = {
  pool: 8,
  slag: { radius: 9, warn: 1.5, active: 1.0, cool: 6, height: 26, damage: 850, impact: 620, enemyMul: 0.85, burst: 'hz_slag_burst', warnFx: 'hz_slag_warn' },
  mortar: { radius: 8, warn: 1.6, active: 0.1, cool: 0.4, height: 10, damage: 700, impact: 520, enemyMul: 0.6, burst: 'explosion_large', warnFx: null },
  // burning crater after a siege round: walking through costs a little, standing in it costs a lot; hovering over is free
  fire: { radius: 6.5, cool: 2.6, active: 0, height: 3, damage: 95, impact: 20, every: 0.3, grace: 0.25 },
  // boss act: seconds between bursts, rings per burst, spacing inside a burst; phase 2 runs hotter
  boss: { first: 5, every: [6, 8.5], count: [2, 3], stagger: 0.38, phase2: 0.72, lead: 0.85, near: 30, far: 105 },
  // standing-still trap: movement below `move` m over `time` s
  camp: { time: 3.6, move: 14, cooldown: 7, range: 260 },
  minGap: 2.15,                   // ring centres of one burst, in radii
  // open channels: seconds of contact before it hurts, one bite of `damage` AP every `every` s (~320 AP/s for
  // the player), contact drains `cool` x faster than it builds, `warnAt` skips the cue for a quick crossing
  melt: { grace: 0.6, warnAt: 0.12, rewarn: 1.1, every: 0.28, damage: 90, impact: 30, cool: 2, enemyMul: 0.6, height: 1.5, radius: 4 },
  // crossing plates over the channels (blender/arena/build_arena.py melt_channel: 8 x 10 m each): x, z, half x, half z
  plates: [[-20, -36, 4, 5], [40, -36, 4, 5], [80, -36, 4, 5], [13, -10, 5, 4], [13, 28, 5, 4]],
};

/** Free, open ground for a ring of radius r (nothing on it, nothing hanging low over it)? */
export function siteClear(physics, x, z, r) {
  return pointFree(physics, x, z, r * 0.6, r + 8) && physics.queryBox(x - 3, 4, z - 3, x + 3, 30, z + 3, _cand) === 0;
}
/** Of 8 ground directions, how many lead out of a ring (radius r) centred on the rig? */
export function exits(physics, x, z, r) {
  let n = 0;
  for (let k = 0; k < 8; k++) {
    const a = k * Math.PI / 4, s = Math.sin(a), c = Math.cos(a);
    let ok = true;
    for (let d = 5; d <= r + 6 && ok; d += 5) ok = pointFree(physics, x + s * d, z + c * d, 2, 4);
    if (ok) n++;
  }
  return n;
}
/** May a ring be placed on this rig right now? */
export function canEscape(physics, rig, r) {
  if (!rig || !rig.alive || rig.staggered) return false;
  if (rig.motor && (rig.motor.disabled || rig.motor.mode === 'stagger')) return false;
  return exits(physics, rig.pos.x, rig.pos.z, r) >= 4;
}

/** Is this ground point on one of the steel plates that bridge the channels? */
export function onPlate(x, z) {
  for (let i = 0; i < HAZARD.plates.length; i++) {
    const p = HAZARD.plates[i];
    if (Math.abs(x - p[0]) <= p[2] && Math.abs(z - p[1]) <= p[3]) return true;
  }
  return false;
}
/** Contact clock of one rig, `on` = standing in the melt. Returns true when a bite of damage is due. */
export function meltStep(c, on, dt) {
  const M = HAZARD.melt;
  if (c.say > 0) c.say -= dt;
  if (!on) { c.t = Math.max(0, c.t - dt * M.cool); c.bite = 0; return false; }
  c.t = Math.min(M.grace + 0.4, c.t + dt);
  if (c.t < M.grace) return false;
  c.bite -= dt;
  if (c.bite > 0) return false;
  c.bite += M.every;
  return true;
}

const _cand = [];
const _p = new THREE.Vector3(), _m = new THREE.Matrix4(), _up = new THREE.Vector3(0, 1, 0);
const _hit = { damage: 0, impact: 0, direct: false, splashFrac: undefined, point: new THREE.Vector3(), dir: null, source: null, weapon: 'hazard' };
const _evt = { pos: new THREE.Vector3(), radius: 0, kind: '', seconds: 0 };
const _opts = { scale: 1, vel: null };

const FX = {
  hz_slag_warn: [   // while the ring fills: spit and fume through the cracks
    { shape: 'spark', count: [2, 4], life: [0.3, 0.7], speed: [8, 20], dirMode: 'up', cone: 28, jitter: 5, size: [0.16, 0.05], sizeVar: 0.5, stretch: 0.03, color0: [6, 3, 0.9], color1: [1.6, 0.3, 0.05], heat: [1, 0.3], gravity: 24, collide: true, bounce: 0.3 },
    { shape: 'puff', count: [1, 1], life: [0.9, 1.6], speed: [3, 7], dirMode: 'up', cone: 20, jitter: 5, size: [1, 4.5], sizePow: 1.7, color0: [0.2, 0.17, 0.15], alpha: [0.3, 0], fadeIn: 0.1, heat: [0.45, 0], coolPow: 2, erode: [0.1, 0.7], drag: 1, rise: 3, turb: 1.4, lit: true },
  ],
  hz_slag_burst: [  // the column: gouts on gravity arcs, a spark crown, black fume, then dying embers
    { shape: 'glow', count: [2, 3], life: [0.04, 0.05], size: [11, 6], color0: [4.6, 2.4, 0.8], alpha: [0.8, 0.2], heat: [1, 1], jitter: 2, nosoft: true },
    { shape: 'glow', count: [44, 54], life: [0.9, 1.8], speed: [20, 48], dirMode: 'up', cone: 24, jitter: 2.4, size: [0.85, 0.3], sizeVar: 0.6, stretch: 0.03, color0: [5.4, 2.5, 0.6], color1: [1.8, 0.35, 0.04], alpha: [1, 0.2], heat: [1, 0.35], gravity: 30, drag: 0.25, collide: true, bounce: 0.12 },
    { shape: 'spark', count: [34, 44], life: [0.6, 1.2], speed: [26, 58], dirMode: 'up', cone: 38, size: [0.2, 0.06], sizeVar: 0.6, stretch: 0.032, color0: [6, 3.4, 1.2], color1: [1.6, 0.35, 0.06], heat: [1, 0.3], gravity: 26, drag: 0.6, collide: true, bounce: 0.3 },
    { shape: 'puff', count: [14, 18], life: [1.1, 2.0], speed: [16, 28], dirMode: 'ring', size: [2, 7], sizePow: 2.2, sizeVar: 0.4, stretch: 0.02, color0: [0.26, 0.21, 0.18], alpha: [0.3, 0], fadeIn: 0.04, heat: [0.25, 0], coolPow: 4, erode: [0.16, 0.72], drag: 3.2, rise: 1.2, turb: 1.2, lit: true },
    { shape: 'puff', count: [4, 5], life: [2.6, 4.0], speed: [12, 20], dirMode: 'up', cone: 14, size: [7, 20], sizePow: 1.2, sizeVar: 0.3, color0: [0.075, 0.068, 0.064], alpha: [0.42, 0], alphaPow: 1.5, fadeIn: 0.25, heat: [0.3, 0], coolPow: 3, erode: [0.2, 0.9], drag: 0.9, rise: 4, turb: 1.6, delay: [0.7, 1.2], lit: true },
    { kind: 'chunks', count: 5, speed: [18, 40], size: [0.25, 0.6], hot: 1 },
    { kind: 'decal', size: [13, 16], life: 30, glow: 1, ground: 6 },
    { kind: 'pool', size: 46, life: 1.0, intensity: 1.1, ground: 6 },
    { kind: 'distort', shape: 'puff', size: [6, 18], life: 0.9, strength: 0.4, speed: 14, offset: 4 },
    { kind: 'light', color: [1, 0.46, 0.14], intensity: 900, range: 110, dur: 0.5, linger: 0.4, decay: 1.2 },
    { kind: 'shake', amount: 0.6, range: 130 },
  ],
};

// ------------------------------------------------------------------------------ shaders
const NOISE = /* glsl */`
float hz21(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
float hzN(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hz21(i), hz21(i + vec2(1, 0)), f.x), mix(hz21(i + vec2(0, 1)), hz21(i + vec2(1, 1)), f.x), f.y);
}
float hzF(vec2 p) { return hzN(p) * 0.55 + hzN(p * 2.1 + 7.3) * 0.3 + hzN(p * 4.3 + 1.7) * 0.15; }
vec3 hzMelt(float t) {   // soot -> deep red -> orange -> #FFD27A -> near white
  vec3 c = mix(vec3(0.0), vec3(0.55, 0.035, 0.004), smoothstep(0.05, 0.35, t));
  c = mix(c, vec3(2.6, 0.5, 0.05), smoothstep(0.3, 0.62, t));
  c = mix(c, vec3(5.0, 2.3, 0.6), smoothstep(0.58, 0.88, t));
  return mix(c, vec3(7.0, 5.2, 2.8), smoothstep(0.88, 1.1, t));
}
float hzFog() {
  #ifdef USE_FOG
    #ifdef FOG_EXP2
      return exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
    #else
      return 1.0 - smoothstep(fogNear, fogFar, vFogDepth);
    #endif
  #else
    return 1.0;
  #endif
}`;

const GROUND_VS = /* glsl */`
attribute vec4 iHz;      // mode (0 slag warning, 1 cooling, 2 mortar), k 0..1, seed, alpha
varying vec2 vUv; varying vec4 vHz;
#include <fog_pars_vertex>
void main() {
  vUv = uv * 2.0 - 1.0; vHz = iHz;
  vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const GROUND_FS = /* glsl */`
uniform float uTime;
varying vec2 vUv; varying vec4 vHz;
#include <fog_pars_fragment>
${NOISE}
void main() {
  vec2 q = vUv * 1.18;                      // the quad is 1.18 x the ring radius (outer glow)
  float r = length(q), k = vHz.y, s = vHz.z * 37.0;
  float aa = fwidth(r) * 1.3;
  vec3 col = vec3(0.0); float a = 0.0;
  if (vHz.x < 1.5) {
    // cracks: ridged noise, warped; they open from the centre outwards as k rises
    vec2 w = q * 3.2 + s;
    w += (vec2(hzF(w * 0.9 + 3.1), hzF(w * 0.9 + 9.7)) - 0.5) * 1.5;
    float ridge = 1.0 - abs(hzF(w) * 2.0 - 1.0);
    float inside = 1.0 - smoothstep(0.93, 1.0, r);
    if (vHz.x < 0.5) {
      float open = smoothstep(0.0, 0.25, k * 1.25 - r * 0.85);
      float crack = smoothstep(mix(0.97, 0.72, k), 1.0, ridge) * open;
      float flood = smoothstep(0.55, 1.0, k) * (0.35 + 0.65 * hzF(w * 1.4 - uTime * 0.7));
      float t = max(crack * (0.55 + 0.5 * k), flood * (1.0 - 0.45 * r)) * inside;
      col = hzMelt(t) * (0.7 + 0.5 * k);
      a = clamp(t * 1.2 + 0.35 * k * inside, 0.0, 0.8);
      // the edge the player reads: a hard hot line + a sweep that closes the circle with the timer
      float edge = 1.0 - smoothstep(0.022 + aa, 0.04 + aa * 2.0, abs(r - 0.97));
      float halo = exp(-abs(r - 0.97) * 16.0);
      float pulse = 0.75 + 0.25 * sin(k * k * 60.0);
      float ang = atan(q.x, q.y) / 6.2831853 + 0.5;
      float sweep = smoothstep(0.0, 0.01, k * 1.08 - ang);
      col += (vec3(5.0, 1.5, 0.25) * edge * mix(0.35, 1.0, sweep) + vec3(1.3, 0.24, 0.03) * halo * (0.4 + 0.6 * k)) * pulse;
      a = max(a, edge * 0.7);
    } else {
      // cooling crust: plates darken first, the seams stay hot
      float heat = pow(1.0 - k, 1.6);
      float body = 1.0 - smoothstep(0.55, 0.95, r + (hzF(w * 0.6) - 0.5) * 0.5);
      float t = body * (heat * (0.45 + 0.55 * hzF(w * 1.2)) + 0.75 * heat * smoothstep(0.8, 1.0, ridge));
      col = hzMelt(t);
      a = body * 0.85 * (1.0 - smoothstep(0.7, 1.0, k));
    }
  } else {
    // mortar: cold red ring, a second ring closing on the centre = time to impact
    float o = 1.0 - smoothstep(0.02 + aa, 0.035 + aa * 2.0, abs(r - 0.97));
    float c = 1.0 - smoothstep(0.02 + aa, 0.035 + aa * 2.0, abs(r - 0.97 * (1.0 - k)));
    float tick = (1.0 - smoothstep(0.012 + aa, 0.022 + aa * 2.0, min(abs(q.x), abs(q.y)))) * step(0.72, r) * step(r, 0.97);
    float v = max(max(o, tick * 0.8), c);
    col = vec3(4.6, 0.32, 0.18) * v + vec3(0.6, 0.02, 0.01) * (1.0 - smoothstep(0.0, 1.0, r)) * (0.3 + k);
    a = v * 0.6;
  }
  float f = hzFog();
  gl_FragColor = vec4(col * f, a * f) * vHz.w;
}`;

const COL_VS = /* glsl */`
attribute vec4 iHz;      // height 0..1, life 0..1, seed, alpha
uniform float uTime;
varying vec2 vUv; varying vec4 vHz; varying vec3 vN; varying vec3 vV; varying float vY;
#include <fog_pars_vertex>
void main() {
  vUv = uv; vHz = iHz;
  float y = position.y, s = iHz.z * 40.0;
  float a = atan(position.x, position.z);
  // root flare, tight throat, ragged crown that opens as the column falls back
  float prof = 0.34 + 0.5 * exp(-y * 9.0) + 0.22 * y * y + iHz.y * y * 0.35;
  float wob = sin(a * 3.0 + s + y * 9.0 - uTime * 17.0) * 0.10 + sin(a * 5.0 - s + y * 17.0 - uTime * 29.0) * 0.07;
  prof *= 1.0 + wob * (0.5 + 1.6 * y);
  float top = iHz.x * (1.0 + 0.16 * sin(a * 4.0 + s * 2.0) + 0.1 * sin(a * 7.0 + uTime * 11.0));
  vec3 p = vec3(sin(a) * prof, y * top, cos(a) * prof);
  p.xz += vec2(sin(y * 4.0 + s + uTime * 3.0), cos(y * 3.4 + s)) * 0.10 * y;
  vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(p, 1.0);
  vN = normalize(normalMatrix * vec3(sin(a), 0.12, cos(a)));
  vV = normalize(-mvPosition.xyz); vY = y;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const COL_FS = /* glsl */`
uniform float uTime;
varying vec2 vUv; varying vec4 vHz; varying vec3 vN; varying vec3 vV; varying float vY;
#include <fog_pars_fragment>
${NOISE}
void main() {
  float face = clamp(dot(normalize(vN), normalize(vV)), 0.0, 1.0);
  vec2 uv = vec2(vUv.x * 9.0 + vHz.z * 13.0, vY * 5.0 - uTime * 5.5);
  float n = hzF(uv) , strands = hzF(vec2(vUv.x * 16.0, vY * 2.4 - uTime * 4.0));
  float rope = 1.0 - abs(strands * 2.0 - 1.0);
  float t = 0.34 + 0.42 * face + 0.42 * rope + (n - 0.5) * 0.6 - vY * 0.3 - vHz.y * 0.45;
  // torn away from the top down; the rim dissolves so there is no cylinder outline
  float cut = smoothstep(0.02, 0.32, face * 0.9 + (n - 0.45) * 0.7) * (1.0 - smoothstep(0.55, 0.95, vY + (strands - 0.5) * 1.1 + vHz.y * 0.55));
  cut *= mix(1.0, smoothstep(0.3, 0.55, rope + (n - 0.5) * 0.5), smoothstep(0.15, 0.6, vY));
  float a = cut * vHz.w;
  if (a < 0.01) discard;
  float f = hzFog();
  gl_FragColor = vec4(hzMelt(t) * a * f, min(1.0, a * 0.9) * f);
}`;

const COL_SEG = 20, COL_ROWS = 14;
function columnGeometry() {
  const g = new THREE.CylinderGeometry(1, 1, 1, COL_SEG, COL_ROWS, true);
  g.translate(0, 0.5, 0);
  return g;
}

export default function hazardsSystem(game) {
  const N = HAZARD.pool;
  const slots = [];
  for (let i = 0; i < N; i++) slots.push({ state: 'idle', kind: 'slag', x: 0, y: 0, z: 0, r: 9, t: 0, warn: 1.5, delay: 0, seed: 0, grace: false, fxT: 0, bite: 0, cool: 6, src: null, hits: [], pos: new THREE.Vector3() });
  let ground = null, cols = null, gA = null, cA = null;
  const uniforms = [];
  let act = null, rng = null, timer = 0, ramp = 0;
  let campT = 0, campCd = 0;
  const fire = { left: 0, t: 0, every: 0.8, spread: 12 };
  const campPos = new THREE.Vector3();
  const contact = [];                 // one clock per rig: 0 the player, 1 the rival / siege walker
  for (let i = 0; i < 2; i++) contact.push({ t: 0, bite: 0, say: 0, fx: 0 });

  function makeMesh(geo, vs, fs, name) {
    const u = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTime: { value: 0 } }]);
    uniforms.push(u);
    const attr = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('iHz', attr);
    const mat = new THREE.ShaderMaterial({
      name, uniforms: u, vertexShader: vs, fragmentShader: fs, fog: true, transparent: true, depthWrite: false,
      side: name === 'hz_ground' ? THREE.FrontSide : THREE.DoubleSide,
      polygonOffset: name === 'hz_ground', polygonOffsetFactor: -5, polygonOffsetUnits: -10,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    });
    const mesh = new THREE.InstancedMesh(geo, mat, N);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.name = name; mesh.count = 0; mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = false;
    game.scene.add(mesh);
    return mesh;
  }

  function emit(name, s, seconds) {
    _evt.pos.copy(s.pos); _evt.radius = s.r; _evt.kind = s.kind; _evt.seconds = seconds;
    game.events.emit(name, _evt);
  }

  /** Everyone whose hull is in the ring (and not flying over the column) is hit once per eruption. */
  function burn(s) {
    const D = HAZARD[s.kind], L = game.actors;
    for (let i = L.length - 1; i >= 0; i--) {
      const a = L[i];
      if (!a.alive || s.hits.includes(a) || a.pos.y > s.y + D.height * 0.8) continue;
      const d = Math.hypot(a.pos.x - s.x, a.pos.z - s.z);
      if (d > s.r + a.radius * 0.4) continue;
      s.hits.push(a);
      const k = a.team === 'player' ? 1 : D.enemyMul;
      _hit.damage = D.damage * k; _hit.impact = D.impact * (a.team === 'player' ? 1 : 1.2);
      _hit.point.set(s.x, s.y + 1, s.z); _hit.weapon = s.kind === 'slag' ? 'slag' : 'mortar';
      dealDamage(game, a, _hit);
    }
  }

  function step(s, dt) {
    const D = HAZARD[s.kind];
    if (s.delay > 0) {
      s.delay -= dt;
      if (s.delay > 0) return;
      s.t = 0; emit('hazard:warn', s, s.warn);
    }
    s.t += dt;
    if (s.state === 'warn') {
      s.fxT -= dt;
      if (D.warnFx && s.fxT <= 0) { s.fxT = 0.11; _opts.scale = 0.7 + 0.5 * (s.t / s.warn); game.fx.spawn(D.warnFx, s.pos, null, _opts); }
      if (s.kind === 'mortar' && s.warn - s.t < 0.5) {      // the round itself, coming down
        _p.set(s.x - 14 * (s.warn - s.t), s.y + 240 * (s.warn - s.t), s.z);
        game.fx.spawn('shell_trail', _p, _up, 1.6);
      }
      if (s.t >= s.warn) {
        const p = game.player;
        if (!s.grace && p && p.alive && p.staggered && Math.hypot(p.pos.x - s.x, p.pos.z - s.z) < s.r + 3) { s.grace = true; s.t -= 0.6; return; }
        s.state = 'erupt'; s.t = 0; s.hits.length = 0;
        game.fx.spawn(D.burst, s.pos, null, s.kind === 'mortar' ? 0.8 : 1);
        emit('hazard:erupt', s, D.active);
        burn(s);
      }
    } else if (s.state === 'erupt') {
      burn(s);
      if (s.t >= D.active) { s.state = 'cool'; s.t = 0; s.hits.length = 0; }
    } else {
      if (s.kind === 'fire') smoulder(s, dt);
      if (s.t >= s.cool) { s.state = 'idle'; s.src = null; }
    }
  }
  /** A burning crater bites the player (nobody else walks into his own side's fire). */
  function smoulder(s, dt) {
    const D = HAZARD.fire, p = game.player;
    s.fxT -= dt;
    if (s.fxT <= 0 && s.t < s.cool - 0.5) { s.fxT = 0.13; const a = rng.range(0, 6.2832), d = rng.range(0, s.r * 0.75); _p.set(s.x + Math.sin(a) * d, s.y + 0.2, s.z + Math.cos(a) * d); game.fx.spawn('fire_lick', _p, null, 1.5); }
    s.bite -= dt;
    if (s.bite > 0 || s.t < D.grace || s.t > s.cool - 0.3 || !p || !p.alive || p.staggered) return;
    if (p.pos.y > s.y + D.height || Math.hypot(p.pos.x - s.x, p.pos.z - s.z) > s.r + 1) return;
    s.bite = D.every;
    _hit.damage = D.damage; _hit.impact = D.impact; _hit.weapon = 'heavy_fire'; _hit.source = s.src;
    _hit.point.set(p.pos.x, p.pos.y + 0.5, p.pos.z);
    dealDamage(game, p, _hit);
    _hit.source = null;
  }

  const near = (x, z, gap) => { for (const s of slots) if ((s.state === 'warn' || s.state === 'erupt') && Math.hypot(s.x - x, s.z - z) < gap) return true; return false; };

  const api = {
    name: 'hazards',
    order: 500,
    eruptions: slots,
    get act() { return act; },
    init(g) {
      const pg = new THREE.PlaneGeometry(2, 2); pg.rotateX(-Math.PI / 2);
      ground = makeMesh(pg, GROUND_VS, GROUND_FS, 'hz_ground'); ground.renderOrder = 3; gA = ground.geometry.attributes.iHz;
      cols = makeMesh(columnGeometry(), COL_VS, COL_FS, 'hz_column'); cols.renderOrder = 6; cA = cols.geometry.attributes.iHz;
      g.hazards = api;
      rng = g.rng.stream('hazards');
    },
    reset(g) {
      rng = g.rng.stream('hazards');
      if (g.fx.register) for (const k in FX) g.fx.register(k, FX[k]);
      api.clear();
      act = null;
    },
    clear() {
      for (const s of slots) { s.state = 'idle'; s.hits.length = 0; s.delay = 0; }
      campT = 0; campCd = 3; timer = 0; fire.left = 0;
      for (const c of contact) { c.t = 0; c.bite = 0; c.say = 0; c.fx = 0; }
    },
    meltContact(a) { return contact[a === game.player ? 0 : 1].t; },
    /** One rig against the open channels. */
    _melt(c, a, dt) {
      const M = HAZARD.melt, A = game.arena;
      const on = !!a && a.alive && a.pos.y < M.height && !!A && !!A.meltAt && !onPlate(a.pos.x, a.pos.z) && A.meltAt(a.pos.x, a.pos.z) > 0;
      const bite = meltStep(c, on, dt), mine = a === game.player;
      if (!on) return;
      c.fx -= dt;
      if (c.fx <= 0) { c.fx = 0.09; _p.set(a.pos.x, a.pos.y + 0.3, a.pos.z); _opts.scale = c.t < M.grace ? 0.55 : 0.95; game.fx.spawn('hz_slag_warn', _p, null, _opts); }
      if (mine && c.t >= M.warnAt && c.say <= 0) {
        c.say = M.rewarn;
        _evt.pos.set(a.pos.x, 0.2, a.pos.z); _evt.radius = M.radius; _evt.kind = 'melt'; _evt.seconds = M.rewarn;
        game.events.emit('hazard:warn', _evt);
      }
      if (!bite || (mine && a.staggered)) return;        // a rig that cannot move is not cooked
      _hit.damage = M.damage * (mine ? 1 : M.enemyMul); _hit.impact = M.impact; _hit.weapon = 'slag';
      _hit.point.set(a.pos.x, a.pos.y + 0.5, a.pos.z);
      dealDamage(game, a, _hit);
    },
    /** Called-in mortar fire: `n` rounds, one every `every` s, each near where the player will be. */
    barrage({ n = 4, every = 0.8, spread = 12 } = {}) { fire.left = n; fire.t = 0; fire.every = every; fire.spread = spread; },
    ceaseFire() { fire.left = 0; },
    _fire(dt, p) {
      fire.t -= dt;
      if (fire.t > 0) return;
      fire.t = fire.every; fire.left--;
      const R = HAZARD.mortar.radius, ph = game.physics;
      if (!canEscape(ph, p, R)) return;                    // the round is lost, not saved up
      for (let i = 0; i < 5; i++) {
        const lead = HAZARD.mortar.warn * rng.range(0.1, 0.7);
        const x = p.pos.x + p.vel.x * lead + rng.sym(fire.spread), z = p.pos.z + p.vel.z * lead + rng.sym(fire.spread);
        if (siteClear(ph, x, z, 4) && !near(x, z, R * 1.5) && api.erupt(x, z, { kind: 'mortar' })) return;
      }
    },
    /** Select the hazards of an act; `seconds` = how long before the first one may appear. */
    setAct(id, seconds = 0) {
      act = id || null; ramp = seconds; campT = 0; campCd = 3; fire.left = 0;
      timer = HAZARD.boss.first;
    },
    activeCount() { let n = 0; for (const s of slots) if (s.state !== 'idle') n++; return n; },
    /** Stage one hazard at (x, z). Returns its slot, or null when the pool is busy. */
    erupt(x, z, { kind = 'slag', warn = HAZARD[kind].warn, delay = 0 } = {}) {
      const s = slots.find((e) => e.state === 'idle') || slots.find((e) => e.state === 'cool');
      if (!s) return null;
      const y = game.physics.groundHeight(x, z);
      s.state = 'warn'; s.kind = kind; s.x = x; s.y = y; s.z = z; s.pos.set(x, y + 0.2, z);
      s.r = HAZARD[kind].radius; s.t = 0; s.warn = Math.max(1.2, warn); s.delay = delay; s.fxT = 0; s.grace = false; s.hits.length = 0;
      s.seed = rng.next(); s.cool = HAZARD[kind].cool; s.src = null;
      if (delay <= 0) emit('hazard:warn', s, s.warn);
      return s;
    },

    /** A crater that keeps burning for `seconds` (no ring: the round that made it was the warning). */
    fire(x, z, seconds = HAZARD.fire.cool, source = null) {
      let s = null;
      for (let i = 0; i < N && !s; i++) if (slots[i].state === 'idle') s = slots[i];
      if (!s) return null;
      const y = game.physics.groundHeight(x, z);
      s.state = 'cool'; s.kind = 'fire'; s.x = x; s.y = y; s.z = z; s.pos.set(x, y + 0.2, z);
      s.r = HAZARD.fire.radius; s.t = 0; s.cool = seconds; s.delay = 0; s.fxT = 0; s.bite = 0; s.hits.length = 0; s.src = source; s.seed = rng.next();
      return s;
    },

    /** One burst for the duel: a ring on the player's path, one on the rival's, one in the open. */
    _burst(p, boss) {
      const B = HAZARD.boss, R = HAZARD.slag.radius, gap = R * HAZARD.minGap, ph = game.physics;
      const free = canEscape(ph, p, R);
      const n = rng.int(B.count[0], B.count[1]);
      let made = 0;
      const place = (x, z) => {
        if (!siteClear(ph, x, z, R) || near(x, z, gap)) return false;
        if (!free && Math.hypot(x - p.pos.x, z - p.pos.z) < R + 12) return false;   // hands off a pinned rig
        if (!api.erupt(x, z, { delay: made * B.stagger })) return false;
        made++; return true;
      };
      if (free) for (let i = 0; i < 4; i++) { const j = 2 + i * 4; if (place(p.pos.x + p.vel.x * B.lead + rng.sym(j), p.pos.z + p.vel.z * B.lead + rng.sym(j))) break; }
      if (boss) for (let i = 0; i < 4; i++) { const j = 4 + i * 4; if (place(boss.pos.x + boss.vel.x * B.lead + rng.sym(j), boss.pos.z + boss.vel.z * B.lead + rng.sym(j))) break; }
      for (let i = 0; i < 14 && made < n; i++) {
        const a = rng.range(0, Math.PI * 2), d = rng.range(B.near, B.far);
        place(p.pos.x + Math.sin(a) * d, p.pos.z + Math.cos(a) * d);
      }
      return made;
    },

    _camp(dt, p) {
      const C = HAZARD.camp;
      if (campCd > 0) campCd -= dt;
      if (Math.hypot(p.pos.x - campPos.x, p.pos.z - campPos.z) > C.move) { campPos.copy(p.pos); campT = 0; }
      campT += dt;
      if (campT < C.time || campCd > 0) return;
      campT = 0;
      let seen = false;                                   // somebody has to call the shot in
      for (const e of game.enemies ? game.enemies.list : []) if (e.alive && e.alerted && e.distanceToTarget() < C.range) { seen = true; break; }
      const ph = game.physics;
      if (!seen || p.pos.y > ph.groundHeight(p.pos.x, p.pos.z) + 6) return;
      if (!canEscape(ph, p, HAZARD.mortar.radius) || !siteClear(ph, p.pos.x, p.pos.z, 4)) return;
      if (api.erupt(p.pos.x, p.pos.z, { kind: 'mortar' })) campCd = C.cooldown;
    },

    update(dt) {
      for (let i = 0; i < N; i++) if (slots[i].state !== 'idle') step(slots[i], dt);
      const p = game.player, m = game.mission;
      if (!act || game.state !== 'playing' || !p || !p.alive || !m || !m.logic.active || !m.live) return;
      const E = game.enemies;
      api._melt(contact[0], p, dt);
      if (E) api._melt(contact[1], act === 'boss' ? E.boss : E.heavy, dt);
      if (!p.alive || !m.logic.active) return;
      if (fire.left > 0) api._fire(dt, p);
      if (ramp > 0) { ramp -= dt; return; }
      if (act === 'boss') {
        const b = game.enemies && game.enemies.boss;
        if (!b || !b.alive || b.state === 'intro') return;
        timer -= dt;
        if (timer <= 0) {
          const B = HAZARD.boss;
          timer = rng.range(B.every[0], B.every[1]) * (b.phase >= 1 ? B.phase2 : 1);
          api._burst(p, b);
        }
      } else if (act === 'relays') api._camp(dt, p);
    },

    frame() {
      for (const u of uniforms) u.uTime.value = game.time;
      let ng = 0, nc = 0;
      for (let i = 0; i < N; i++) {
        const s = slots[i];
        if (s.state === 'idle' || s.delay > 0) continue;
        const D = HAZARD[s.kind], mortar = s.kind === 'mortar';
        const warn = s.state === 'warn', erupt = s.state === 'erupt';
        if (warn || !mortar) {
          const q = s.r * 1.18;
          _m.makeScale(q, 1, q); _m.setPosition(s.x, s.y + 0.09, s.z);
          ground.setMatrixAt(ng, _m);
          const k = warn ? Math.min(1, s.t / s.warn) : erupt ? 0 : s.kind === 'fire' ? 0.1 + 0.9 * (s.t / s.cool) ** 2 : s.t / s.cool;
          gA.setXYZW(ng, mortar ? 2 : warn ? 0 : 1, k, s.seed, warn ? Math.min(1, s.t / 0.12) : 1);
          ng++;
        }
        // the column outlives the damage window by 0.35 s while it falls back
        const ct = erupt ? s.t : s.state === 'cool' ? D.active + s.t : -1, total = D.active + 0.35;
        if (s.kind === 'slag' && ct >= 0 && ct < total) {
          const life = ct / total;
          const h = Math.min(1, ct / 0.16), rise = 1 - (1 - h) * (1 - h), fall = 1 - Math.pow(Math.max(0, (life - 0.45) / 0.55), 2) * 0.85;
          _m.makeScale(s.r, D.height, s.r); _m.setPosition(s.x, s.y - 0.3, s.z);
          cols.setMatrixAt(nc, _m);
          cA.setXYZW(nc, rise * fall, life, s.seed, 1 - Math.pow(life, 6));
          nc++;
        }
      }
      ground.count = ng; cols.count = nc;
      ground.visible = ng > 0; cols.visible = nc > 0;
      if (ng) { ground.instanceMatrix.needsUpdate = true; gA.needsUpdate = true; }
      if (nc) { cols.instanceMatrix.needsUpdate = true; cA.needsUpdate = true; }
    },

    dispose() {
      for (const m of [ground, cols]) if (m) { game.scene.remove(m); m.geometry.dispose(); m.material.dispose(); m.dispose(); }
    },
  };
  return api;
}

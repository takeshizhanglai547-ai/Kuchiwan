// src/enemies/heavyfx.js — ground telegraphs, shockwave walls and searchlight beams of the HV-9
// "BULWARK" siege walker (owner: enemy AI designer). Three pooled draw calls, created once at boot
// (so nothing compiles mid-fight), no real lights: the beams are additive cones + ground pools.
//
//   const f = new HeavyFx(game)            one per session, game.enemies.heavyFx
//   f.begin()                              start of the owner's step: forget last step's marks
//   f.mark(mode, x, y, z, sx, sz, yaw, k, alpha)   one ground quad this step (half sizes in m)
//   f.wave(x, y, z, r, height, alpha)      one travelling shock wall this step
//   f.beam(i, from, to, radius, alpha)     searchlight i = 0 | 1
//   f.reset() / f.dispose()
import * as THREE from 'three';

/** Ground mark modes. */
export const MARK = { shell: 0, slam: 1, ring: 2, lane: 3, pool: 4 };
const N = 24, WAVES = 4, BEAMS = 2;

const FOG = /* glsl */`
float hvFog() {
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
const VS = /* glsl */`
attribute vec4 iA;                   // mode, k 0..1, alpha, aspect (length / width)
varying vec2 vUv; varying vec4 vA;
#include <fog_pars_vertex>
void main() {
  vUv = uv * 2.0 - 1.0; vA = iA;
  vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const FS = /* glsl */`
uniform float uTime;
varying vec2 vUv; varying vec4 vA;
#include <fog_pars_fragment>
${FOG}
float band(float d, float w, float aa) { return 1.0 - smoothstep(w, w + aa * 2.0, abs(d)); }
void main() {
  vec3 col = vec3(0.0); float a = 0.0;
  float k = vA.y, r = length(vUv), aa = fwidth(r);
  vec3 RED = vec3(4.8, 0.36, 0.16), HOT = vec3(6.0, 2.1, 0.5);
  if (vA.x < 0.5) {                  // siege shell: outer ring, closing ring, cross ticks, filling core
    float o = band(r - 0.95, 0.025, aa), c = band(r - 0.95 * (1.0 - k), 0.02, aa);
    float tick = (1.0 - smoothstep(0.02, 0.02 + aa * 2.0, min(abs(vUv.x), abs(vUv.y)))) * step(0.66, r) * step(r, 0.95);
    float v = max(max(o, tick), c);
    float blink = k > 0.72 ? 0.6 + 0.4 * step(0.5, fract(uTime * 9.0)) : 1.0;
    col = mix(RED, HOT, k * k) * v * blink + vec3(0.9, 0.05, 0.02) * step(r, 0.95) * (0.12 + 0.5 * k * k);
    a = v * 0.7 + step(r, 0.95) * 0.22;
  } else if (vA.x < 1.5) {           // stomp footprint: disc filling from the centre + outward chevrons
    float disc = step(r, 0.97);
    float fill = 1.0 - smoothstep(k - 0.02, k + 0.02, r);
    float ch = smoothstep(0.55, 0.75, fract(r * 5.0 - uTime * 2.6));
    float o = band(r - 0.95, 0.018, aa);
    col = RED * o + vec3(2.2, 0.35, 0.06) * disc * (0.16 + 0.34 * fill + 0.4 * ch * fill);
    a = o * 0.7 + disc * (0.18 + 0.22 * fill);
  } else if (vA.x < 2.5) {           // shock ring on the slab: hot front edge, dust-lit tail
    float w = vA.w;                  // tail width as a fraction of the radius
    float t = clamp((r - (1.0 - w)) / w, 0.0, 1.0) * step(r, 0.985);
    float edge = band(r - 0.965, 0.008, aa);
    col = HOT * edge * 0.9 + vec3(1.8, 0.62, 0.16) * t * t * t;
    a = edge * 0.6 + t * t * 0.3;
  } else if (vA.x < 3.5) {           // ram lane: two rails + chevrons running at the target
    float asp = vA.w, x = vUv.x, y = vUv.y * 0.5 + 0.5;
    float ax = fwidth(x);
    float rail = 1.0 - smoothstep(0.03, 0.03 + ax * 2.0, abs(abs(x) - 0.95));
    float ch = fract(y * asp * 1.1 - abs(x) * 0.55 - uTime * 2.4);
    float chev = smoothstep(0.62, 0.68, ch) * (1.0 - smoothstep(0.9, 0.96, ch)) * step(abs(x), 0.78);
    float grow = 1.0 - smoothstep(k * 1.25 - 0.03, k * 1.25, y);
    float tail = 1.0 - smoothstep(0.82, 1.0, y);
    col = (RED * (rail * 0.8 + chev * 0.75) + vec3(0.7, 0.05, 0.02) * step(abs(x), 0.95)) * grow * tail;
    a = (rail * 0.6 + chev * 0.45 + 0.14 * step(abs(x), 0.95)) * grow * tail;
  } else {                           // searchlight pool
    float g = exp(-r * r * 3.4) * (1.0 - smoothstep(0.8, 1.0, r));
    float rim = exp(-pow((r - 0.52) * 9.0, 2.0)) * 0.22;
    col = vec3(0.62, 0.68, 0.74) * (g + rim * (1.0 - smoothstep(0.8, 1.0, r)));
    a = 0.0;
  }
  float f = hvFog();
  gl_FragColor = vec4(col * f, a * f) * vA.z;
}`;
const WAVE_VS = /* glsl */`
attribute vec4 iA;                   // -, -, alpha, seed
varying float vY; varying float vAng; varying float vK;
#include <fog_pars_vertex>
void main() {
  vY = position.y; vAng = atan(position.x, position.z); vK = iA.z;
  vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(position.x * (1.0 - 0.05 * position.y), position.y, position.z * (1.0 - 0.05 * position.y), 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const WAVE_FS = /* glsl */`
uniform float uTime;
varying float vY; varying float vAng; varying float vK;
#include <fog_pars_fragment>
${FOG}
float h1(float n) { return fract(sin(n * 127.1) * 43758.5453); }
float n1(float x) { float i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(h1(i), h1(i + 1.0), f); }
void main() {
  // ragged crest: the wall is a curtain of dust and sparks, highest where the noise peaks
  float n = n1(vAng * 24.0 + uTime * 5.0) * 0.6 + n1(vAng * 63.0 - uTime * 9.0) * 0.4;
  float top = 0.45 + 0.55 * n;
  float v = (1.0 - smoothstep(top * 0.4, top, vY)) * vK;
  float hot = exp(-vY * 7.0);
  vec3 c = mix(vec3(0.42, 0.24, 0.13), vec3(5.0, 1.9, 0.45), hot) * v;
  float f = hvFog();
  gl_FragColor = vec4(c * f, v * 0.34 * f);
}`;
const BEAM_VS = /* glsl */`
attribute float iB;
varying vec3 vN; varying vec3 vV; varying float vT; varying float vA;
void main() {
  vT = position.z; vA = iB;
  vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  vN = normalize(mat3(modelViewMatrix) * mat3(instanceMatrix) * vec3(normal.xy, 0.0));
  vV = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;
const BEAM_FS = /* glsl */`
varying vec3 vN; varying vec3 vV; varying float vT; varying float vA;
void main() {
  float face = abs(dot(normalize(vN), normalize(vV)));
  float body = pow(face, 2.2);                             // soft edges, dense core
  float fall = pow(1.0 - vT, 1.7) * smoothstep(0.0, 0.015, vT) * 0.85 + 0.35 * exp(-vT * 26.0);
  gl_FragColor = vec4(vec3(0.62, 0.7, 0.78) * body * fall * vA, 0.0);
}`;

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
const _z = new THREE.Vector3(0, 0, 1), _y = new THREE.Vector3(0, 1, 0), _d = new THREE.Vector3();

export class HeavyFx {
  constructor(game) {
    this.game = game;
    const fogU = () => THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTime: { value: 0 } }]);
    const premul = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor };
    const pg = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);   // uv.y = 1 at -Z: the lane matrix flips it
    this.gu = fogU(); this.wu = fogU();
    this.ground = this._mesh(pg, new THREE.ShaderMaterial({ name: 'hv_ground', uniforms: this.gu, vertexShader: VS, fragmentShader: FS, fog: true, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -10, side: THREE.DoubleSide, ...premul }), N, 3);
    const wall = new THREE.CylinderGeometry(1, 1, 1, 96, 1, true).translate(0, 0.5, 0);
    this.walls = this._mesh(wall, new THREE.ShaderMaterial({ name: 'hv_wave', uniforms: this.wu, vertexShader: WAVE_VS, fragmentShader: WAVE_FS, fog: true, side: THREE.DoubleSide, ...premul }), WAVES, 5);
    const cone = new THREE.CylinderGeometry(1, 0.05, 1, 40, 12, true).translate(0, 0.5, 0).rotateX(Math.PI / 2);   // lamp at z = 0, mouth at z = 1
    this.beams = this._mesh(cone, new THREE.ShaderMaterial({ name: 'hv_beam', vertexShader: BEAM_VS, fragmentShader: BEAM_FS, side: THREE.DoubleSide, ...premul }), BEAMS, 7, 1);
    this.reset();
  }
  _mesh(geo, mat, n, order, item = 4) {
    const attr = new THREE.InstancedBufferAttribute(new Float32Array(n * item), item).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute(item === 1 ? 'iB' : 'iA', attr);
    const m = new THREE.InstancedMesh(geo, mat, n);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.name = mat.name; m.count = 0; m.frustumCulled = false; m.renderOrder = order;
    m.userData.attr = attr;
    this.game.scene.add(m);
    return m;
  }
  _put(mesh, i) {
    mesh.setMatrixAt(i, _m);
    mesh.instanceMatrix.needsUpdate = true; mesh.userData.attr.needsUpdate = true;
  }
  begin() { this.ground.count = 0; this.walls.count = 0; this.gu.uTime.value = this.wu.uTime.value = this.game.time % 600; }
  mark(mode, x, y, z, sx, sz, yaw, k, alpha, w = 1) {
    const g = this.ground, i = g.count;
    if (i >= N || alpha <= 0.004) return;
    // local -Z of the quad is uv.y = 1: turn it so that uv.y runs along `yaw`
    _m.compose(_p.set(x, y + 0.14, z), _q.setFromAxisAngle(_y, yaw + Math.PI), _s.set(sx, 1, sz));
    g.count = i + 1;
    const A = g.userData.attr.array;
    A[i * 4] = mode; A[i * 4 + 1] = k; A[i * 4 + 2] = alpha; A[i * 4 + 3] = w;
    this._put(g, i);
  }
  wave(x, y, z, r, h, alpha) {
    const g = this.walls, i = g.count;
    if (i >= WAVES || alpha <= 0.004) return;
    _m.compose(_p.set(x, y, z), _q.identity(), _s.set(r, h, r));
    g.count = i + 1;
    g.userData.attr.array[i * 4 + 2] = alpha;
    this._put(g, i);
  }
  beam(i, from, to, radius, alpha) {
    const g = this.beams;
    _d.subVectors(to, from);
    const l = Math.max(1, _d.length());
    _m.compose(from, _q.setFromUnitVectors(_z, _d.multiplyScalar(1 / l)), _s.set(radius, radius, l * 1.04));
    g.userData.attr.array[i] = alpha;
    g.count = alpha > 0.004 ? BEAMS : g.count;
    this._put(g, i);
  }
  beamsOff() { this.beams.count = 0; this.beams.userData.attr.array.fill(0); }
  reset() { this.ground.count = 0; this.walls.count = 0; this.beamsOff(); }
  dispose() {
    for (const m of [this.ground, this.walls, this.beams]) { this.game.scene.remove(m); m.geometry.dispose(); m.material.dispose(); m.dispose(); }
  }
}

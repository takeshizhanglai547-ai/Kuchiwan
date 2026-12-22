// src/world/slagworks.js — falling molten metal at the tapped furnaces (owner: arena).
//
//   createPours(list, W) -> { mesh, uniforms, dispose() }     list: [{x, y1, z, y0, r}] (FX_pour markers)
// Two draw calls: the streams (merged tubes, emissive, opaque) and one additive batch of billboards
// (halo + splash glow + ballistic sparks). All motion is in the vertex shader from uTime; uPour (0..1,
// worldstate.js) is how far the stream front has fallen, so both vanish with the taphole closed.
import * as THREE from 'three';

const SEG = 14, ROWS = 22, SPARKS = 110;

const FOG = /* glsl */`
float iwT() {
  #ifdef USE_FOG
    return exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
  #else
    return 1.0;
  #endif
}`;

const TUBE_VS = /* glsl */`
attribute vec4 aPour;     // x, y1, z, height
attribute vec2 aPar;      // radius, seed
uniform float uTime, uPour;
varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying float vS; varying float vH;
#include <fog_pars_vertex>
void main() {
  float t = position.y, a = position.x, s = aPar.y;
  float front = uPour * uPour;                          // gravity: the front accelerates
  float k = min(t, front);
  float r = aPar.x * (1.0 - 0.42 * sqrt(k)) * (1.0 + 0.10 * sin(a * 3.0 + k * 9.0 - uTime * 11.0 + s) + 0.07 * sin(a * 5.0 - k * 17.0 - uTime * 19.0));
  r *= 1.0 + 0.9 * smoothstep(0.93, 1.0, k);            // it spreads where it hits
  r *= sqrt(clamp(k * aPour.w / aPar.x * 0.9 + 0.05, 0.0, 1.0));      // it rolls over the spout lip
  if (uPour < 0.01) r = 0.0;
  vec3 p = vec3(aPour.x, aPour.y - k * aPour.w, aPour.z - aPar.x * 1.5 * sqrt(k));
  p.x += sin(k * 5.0 + uTime * 1.3 + s) * 0.12 * aPar.x * k;
  p += vec3(sin(a), 0.0, cos(a)) * r;
  vUv = vec2(a / 6.2831853, t); vS = s; vH = aPour.w;
  vec4 mvPosition = viewMatrix * vec4(p, 1.0);
  vN = mat3(viewMatrix) * vec3(sin(a), 0.0, cos(a)); vV = -mvPosition.xyz;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const TUBE_FS = /* glsl */`
uniform sampler2D uNoise; uniform float uTime;
varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying float vS; varying float vH;
#include <fog_pars_fragment>
${FOG}
void main() {
  float f = clamp(dot(normalize(vN), normalize(vV)), 0.0, 1.0);
  float fall = sqrt(vUv.y) * 1.5 - uTime * 1.15;         // texture stretches as the metal accelerates
  float n = texture2D(uNoise, vec2(vUv.x * 3.0 + vS, fall * 0.35)).r;
  float n2 = texture2D(uNoise, vec2(vUv.x * 7.0 - vS, fall * 0.8)).g;
  float t = 0.22 + 0.52 * f + (n - 0.5) * 1.1 + (n2 - 0.5) * 0.6 - vUv.y * 0.14;
  vec3 c = mix(vec3(1.5, 0.16, 0.012), vec3(4.6, 1.35, 0.2), smoothstep(0.25, 0.6, t));
  c = mix(c, vec3(7.0, 4.0, 1.5), smoothstep(0.6, 0.98, t));
  float T = iwT();
  gl_FragColor = vec4(c, 1.0);
  #ifdef USE_FOG
    gl_FragColor.rgb = mix(c * 0.75, c, T) * T + fogColor * (1.0 - T);
  #endif
}`;

const FX_VS = /* glsl */`
attribute vec4 aPour; attribute vec2 aPar;
attribute vec4 aSeed;     // kind (0 spark, 1 halo, 2 splash), 3 randoms
uniform float uTime, uPour;
varying vec2 vUv; varying float vK; varying float vA; varying float vR;
#include <fog_pars_vertex>
void main() {
  vUv = position.xy; vK = aSeed.x; vR = aSeed.y;
  float r = aPar.x, land = smoothstep(0.93, 1.0, uPour);
  vec3 foot = vec3(aPour.x, aPour.y - aPour.w, aPour.z - r * 1.5);
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec3 p;
  if (aSeed.x < 0.5) {
    float rate = 0.55 + 0.5 * aSeed.z, t = fract(uTime * rate + aSeed.y), T = t / rate;
    float id = floor(uTime * rate + aSeed.y);
    float an = (aSeed.w + fract(sin(id * 12.99 + aSeed.y * 78.2) * 43758.5)) * 6.2831853;
    float v = (5.0 + 10.0 * aSeed.z) * sqrt(r);
    vec3 vel = vec3(sin(an) * v * 0.55, v * (0.7 + 0.6 * aSeed.w), cos(an) * v * 0.55);
    p = foot + vel * T + vec3(0.0, -8.0 * T * T, 0.0);
    vec3 dir = vel + vec3(0.0, -16.0 * T, 0.0);
    vec2 sd = vec2(dot(dir, right), dot(dir, up)); sd = normalize(sd + 1e-4);
    float len = (0.18 + 0.022 * length(dir)) * sqrt(r), w = 0.055 * r + 0.0006 * length(p - cameraPosition);
    vec2 q = sd * position.y * len + vec2(-sd.y, sd.x) * position.x * w;
    p += right * q.x + up * q.y;
    vA = land * (1.0 - t) * step(foot.y - 0.3, p.y);
  } else if (aSeed.x < 1.5) {        // halo along the stream: hot dust around the metal
    float h = aPour.w * uPour * uPour;
    p = vec3(aPour.x, aPour.y - h * 0.5, aPour.z - r) + right * position.x * (r * 5.5) + up * position.y * (h * 0.5 + r * 5.0);
    vA = smoothstep(0.0, 0.4, uPour) * 0.34;
  } else {
    float z = r * (7.0 + 1.0 * sin(uTime * 7.0 + aSeed.y * 9.0));
    p = foot + vec3(0.0, r * 1.2, 0.0) + right * position.x * z + up * position.y * z * 0.62;
    vA = land * (0.85 + 0.15 * sin(uTime * 11.0 + aSeed.y * 20.0));
  }
  vec4 mvPosition = viewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  if (vA <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  #include <fog_vertex>
}`;
const FX_FS = /* glsl */`
varying vec2 vUv; varying float vK; varying float vA; varying float vR;
#include <fog_pars_fragment>
${FOG}
void main() {
  float d = length(vUv);
  vec3 c;
  if (vK < 0.5) c = mix(vec3(3.2, 0.9, 0.12), vec3(6.0, 3.2, 1.0), vR) * (1.0 - smoothstep(0.3, 1.0, d)) * vA * 1.6;
  else { float g = max(0.0, 1.0 - d); c = mix(vec3(0.9, 0.2, 0.025), vec3(1.7, 0.62, 0.13), g) * g * g * vA * (vK < 1.5 ? 0.8 : 1.5); }
  gl_FragColor = vec4(c * iwT(), 0.0);
}`;

export function createPours(list, W, noise) {
  const nT = list.length, vN = (SEG + 1) * (ROWS + 1);
  const pos = new Float32Array(nT * vN * 3), ap = new Float32Array(nT * vN * 4), ar = new Float32Array(nT * vN * 2), idx = [];
  list.forEach((p, i) => {
    for (let y = 0; y <= ROWS; y++) for (let s = 0; s <= SEG; s++) {
      const k = i * vN + y * (SEG + 1) + s;
      pos[k * 3] = s / SEG * Math.PI * 2; pos[k * 3 + 1] = Math.pow(y / ROWS, 1.7);
      ap.set([p.x, p.y1, p.z, p.y1 - p.y0], k * 4); ar.set([p.r, i * 2.7], k * 2);
      if (y < ROWS && s < SEG) idx.push(k, k + SEG + 1, k + 1, k + 1, k + SEG + 1, k + SEG + 2);
    }
  });
  const per = SPARKS + 2, m = nT * per;
  const fp = new Float32Array(m * 12), fa = new Float32Array(m * 16), fr = new Float32Array(m * 8), fs = new Float32Array(m * 16), fi = [];
  let h = 0x51a6;
  const rnd = () => { h = (Math.imul(h, 1103515245) + 12345) & 0x7fffffff; return h / 0x7fffffff; };
  const C = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  for (let i = 0, q = 0; i < nT; i++) for (let j = 0; j < per; j++, q++) {
    const p = list[i], sd = [j < SPARKS ? 0 : j - SPARKS + 1, rnd(), rnd(), rnd()];
    for (let v = 0; v < 4; v++) {
      const k = q * 4 + v;
      fp[k * 3] = C[v][0]; fp[k * 3 + 1] = C[v][1];
      fa.set([p.x, p.y1, p.z, p.y1 - p.y0], k * 4); fr.set([p.r, i * 2.7], k * 2); fs.set(sd, k * 4);
    }
    fi.push(q * 4, q * 4 + 1, q * 4 + 2, q * 4, q * 4 + 2, q * 4 + 3);
  }
  const make = (P, A, R, S, I) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(P, 3));
    g.setAttribute('aPour', new THREE.BufferAttribute(A, 4));
    g.setAttribute('aPar', new THREE.BufferAttribute(R, 2));
    if (S) g.setAttribute('aSeed', new THREE.BufferAttribute(S, 4));
    g.setIndex(I);
    return g;
  };
  const uTime = { value: 0 };
  const uni = () => Object.assign(THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {}]), { uTime, uPour: W.uniforms.uPour, uNoise: { value: noise } });
  const tubeG = make(pos, ap, ar, null, idx), fxG = make(fp, fa, fr, fs, fi);
  const tubeM = new THREE.ShaderMaterial({ name: 'pour', uniforms: uni(), vertexShader: TUBE_VS, fragmentShader: TUBE_FS, fog: true, side: THREE.DoubleSide });
  const fxM = new THREE.ShaderMaterial({ name: 'pourfx', uniforms: uni(), vertexShader: FX_VS, fragmentShader: FX_FS, fog: true, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });
  const mesh = new THREE.Group();
  mesh.name = 'arena_pours';
  for (const [g, mat, o] of [[tubeG, tubeM, 0], [fxG, fxM, 6]]) {
    const k = new THREE.Mesh(g, mat);
    k.name = 'arena_' + mat.name; k.frustumCulled = false; k.renderOrder = o; k.castShadow = k.receiveShadow = false;
    mesh.add(k);
  }
  return {
    mesh, uniforms: { uTime },
    /** Nothing to draw while the taphole is shut. */
    sync() { mesh.visible = W.uniforms.uPour.value > 0.005; },
    dispose() { tubeG.dispose(); fxG.dispose(); tubeM.dispose(); fxM.dispose(); },
  };
}

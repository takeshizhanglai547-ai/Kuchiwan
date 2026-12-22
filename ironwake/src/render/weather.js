// src/render/weather.js — wind-driven falling ash + embers around the camera
// (owner: render engineer). ONE instanced draw call, animated entirely in the vertex shader.
//
//   createWeather(count, noiseTex) -> { mesh, uniforms, update(camera, time, camVel), setCount(n), dispose() }
//   (setCount draws the first n <= count flakes: quality changes at runtime, same seeds)
//
// Two nested camera-relative wrap boxes (dense near layer 44x26x44 m, sparse far layer
// 150x70x150 m). Each flake is a billboard stretched along its velocity RELATIVE to the camera
// over a 1/60 s shutter, so hard boosts streak the ash (speed read) while hovering shows slow
// tumbling flakes. The mood (applyMood) sets wind, fall speed, share of embers and a minimum
// streak length: storm = fast horizontal streaks, furnace = rising embers. Wind and fall are
// INTEGRATED offsets (updated in the sim step), so a crossfade never makes the flakes jump.
// Flakes are lit by the dusk sun (translucent forward-scatter when looking
// toward it), fogged with the shared atmosphere; ~1.4 % are hot embers (HDR, they bloom).
import * as THREE from 'three';
import { RandomStream } from '../core/rng.js';

const VS = /* glsl */`
attribute vec2 corner;
attribute vec4 aSeed;          // xyz in [0,1) box position, w random (w < NEAR_FRAC => near layer)
uniform float uTime;
uniform vec3 uBoxNear, uBoxFar;
uniform vec3 uCenter;          // box centre (camera + forward offset)
uniform vec3 uWind;            // wind velocity (m/s); y = fall speed scale
uniform vec4 uOfs;             // integrated wind xz, fall, ember rise (m)
uniform vec4 uKind;            // ember share, ember rise scale, min streak (0..1), alpha
uniform float uSize;
uniform vec3 uFlash;           // lightning radiance
uniform vec3 uCamVel;
uniform float uShutter;
uniform vec3 uSunDir;
uniform vec3 uSunCol;
uniform vec3 uAmb;
uniform float uPxPerM;         // drawing-buffer pixels per metre at 1 m view depth
uniform float uMaxPx;          // max flake radius on screen (px): ash never reads as lens dirt
varying vec2 vUv;
varying float vA;
varying vec3 vCol;
varying float vStretch;
#include <fog_pars_vertex>
void main() {
  float r = aSeed.w;
  bool nearL = r < 0.62;
  vec3 box = nearL ? uBoxNear : uBoxFar;
  float r2 = fract(r * 7.13), r3 = fract(r * 13.71), r4 = fract(r * 29.3);
  bool ember = r4 > 1.0 - uKind.x;
  float fv = mix(0.7, 2.2, r2), wv = mix(0.75, 1.3, r3);
  vec3 vel = vec3(uWind.x * wv, ember ? fv * uKind.y : -fv * uWind.y, uWind.z * wv);   // embers rise on the heat
  vec3 drift = vec3(uOfs.x * wv, ember ? fv * uOfs.w : -fv * uOfs.z, uOfs.y * wv);
  float ph = r * 91.0;
  vec3 turb = vec3(sin(uTime * (0.9 + r2) + ph), 0.55 * sin(uTime * (0.7 + r3) + ph * 1.7), cos(uTime * (0.8 + r4) + ph * 0.7)) * (nearL ? 0.9 : 2.5);
  vec3 p = aSeed.xyz * box + drift + turb;
  vec3 rel = mod(p - uCenter + box * 0.5, box) - box * 0.5;
  vec3 w = uCenter + rel;
  vec3 e = abs(rel) / (box * 0.5);
  float edge = 1.0 - smoothstep(0.72, 1.0, max(max(e.x, e.y), e.z));

  float size = nearL ? mix(0.02, 0.06, r3 * r3) : mix(0.07, 0.2, r3);
  size *= uSize;
  if (ember) size *= mix(0.7, 1.05, r2 * r2);
  vec4 mv = viewMatrix * vec4(w, 1.0);
  // screen-size cap: a flake is at most uMaxPx in radius (plus streak length) at any depth
  size = min(size, uMaxPx * max(-mv.z, 0.1) / uPxPerM);
  // streak along the projected camera-relative velocity (shutter 1/60 s)
  vec3 vv = mat3(viewMatrix) * (vel - uCamVel) * uShutter;
  float depth = max(-mv.z, 0.1);
  vec2 s = vv.xy;
  // dead zone: the wind drift alone (~5 m/s -> 9 cm per 1/60 s) keeps the flakes round motes
  // (horizontal dashes on the sky read as scratch noise); camera boosts still streak them
  // (storm: uKind.z lets the wind itself draw streaks, two shutter lengths long)
  float sl = min(max(length(s) - 0.14, 0.0) + (ember ? 0.4 : 1.0) * uKind.z * length(s) * 2.0, depth * 0.08);
  vec2 ay = sl > 1e-5 ? s / length(s) : vec2(0.0, 1.0);
  vec2 ax = vec2(ay.y, -ay.x);
  float halfLen = size + sl * 0.5;
  mv.xy += ax * corner.x * size + ay * corner.y * halfLen;
  vStretch = size / halfLen;
  vUv = corner * 0.5 + 0.5;

  float d = length(w - cameraPosition);
  float nearFade = smoothstep(3.0, 7.0, d);   // no flake right in front of the lens
  vA = edge * nearFade * mix(vStretch, 1.0, uKind.z * 0.45) * uKind.w;
  // lighting: dark ash, back-lit translucency toward the sun, cool sky fill
  vec3 vdir = (w - cameraPosition) / max(d, 1e-3);
  float mu = dot(vdir, uSunDir);
  float fwd = pow(max(mu, 0.0), 5.0);
  // dark grey-brown ash (#6E6660 .. #8A8580 lit), never near-white: sky fill + a modest
  // forward-scatter glow when back-lit by the sun
  // (side-lit flakes stay darker than the storm sky: dark motes, not light scratches)
  vec3 ash = vec3(0.17, 0.16, 0.15) * (uAmb * 0.8 + uSunCol * (0.12 + 1.2 * fwd));
  vCol = ember ? vec3(5.5, 1.6, 0.35) * mix(0.5, 1.4, fract(r * 57.0 + uTime * 0.7)) : ash;
  if (!ember) vCol += uFlash * 0.25;
  vA *= ember ? 1.0 : (nearL ? 0.9 : 0.38);
  gl_Position = projectionMatrix * mv;
  vec4 mvPosition = mv;
  #include <fog_vertex>
}`;

const FS = /* glsl */`
varying vec2 vUv;
varying float vA;
varying vec3 vCol;
varying float vStretch;
#include <fog_pars_fragment>
void main() {
  vec2 q = vUv * 2.0 - 1.0;
  q.y *= mix(1.0, 0.55, 1.0 - vStretch);
  float a = (1.0 - smoothstep(0.2, 1.0, length(q))) * vA;
  if (a < 0.004) discard;
  gl_FragColor = vec4(vCol, a);
  #include <fog_fragment>
}`;

export function createWeather(count, { sunDir }) {
  const r = new RandomStream(4242);
  const seeds = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    seeds[i * 4] = r.next(); seeds[i * 4 + 1] = r.next(); seeds[i * 4 + 2] = r.next(); seeds[i * 4 + 3] = r.next();
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(12), 3));
  g.setAttribute('corner', new THREE.BufferAttribute(new Float32Array([-1, -1, 1, -1, 1, 1, -1, 1]), 2));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 4));
  g.instanceCount = count;
  const uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
    uTime: { value: 0 },
    uBoxNear: { value: new THREE.Vector3(44, 26, 44) },
    uBoxFar: { value: new THREE.Vector3(150, 70, 150) },
    uCenter: { value: new THREE.Vector3() },
    uWind: { value: new THREE.Vector3(4.6, 1, 2.7) }, uOfs: { value: new THREE.Vector4() },
    uKind: { value: new THREE.Vector4(0.014, 0.25, 0, 1) }, uSize: { value: 1 }, uFlash: { value: new THREE.Color(0, 0, 0) },
    uCamVel: { value: new THREE.Vector3() },
    uShutter: { value: 1 / 60 },
    uSunDir: { value: new THREE.Vector3() },
    uSunCol: { value: new THREE.Color() },
    uAmb: { value: new THREE.Color() },
    uPxPerM: { value: 600 },
    uMaxPx: { value: 3.5 },
  }]);
  uniforms.uSunDir.value.copy(sunDir);
  const mat = new THREE.ShaderMaterial({
    name: 'iw_weather_ash', uniforms, vertexShader: VS, fragmentShader: FS,
    transparent: true, depthWrite: false, fog: true,
  });
  const mesh = new THREE.Mesh(g, mat);
  mesh.name = 'weather_ash';
  mesh.frustumCulled = false;
  mesh.renderOrder = 7;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  const _f = new THREE.Vector3();
  let budget = count, share = 1;
  const draw = () => { g.instanceCount = Math.max(0, Math.min(count, Math.round(budget * share))); };
  return {
    mesh, uniforms,
    /** Write a mood state (moods.js) into the uniforms. */
    applyMood(S) {
      const u = uniforms;
      u.uWind.value.set(S.get('windX'), S.get('fall'), S.get('windZ'));
      u.uKind.value.set(S.get('ember'), S.get('emberRise'), S.get('streak'), S.get('flakeA'));
      u.uSize.value = S.get('flakeSize');
      S.color('flakeSun', u.uSunCol.value, S.get('flakeSunI'));
      S.color('flakeAmb', u.uAmb.value, S.get('flakeAmbI'));
      share = S.get('flakes'); draw();
    },
    /** Fixed sim step: integrate wind and fall (kept small: the shader wraps by box size anyway). */
    step(dt) {
      const o = uniforms.uOfs.value, w = uniforms.uWind.value;
      o.x += w.x * dt; o.y += w.z * dt; o.z += w.y * dt; o.w += uniforms.uKind.value.y * dt;
    },
    reset() { uniforms.uOfs.value.set(0, 0, 0, 0); },
    /** Per rendered frame: centre the boxes slightly ahead of the camera. */
    update(camera, time, camVel, viewHeightPx) {
      uniforms.uTime.value = time;
      // pixels per metre at 1 m: P[1][1] * H / 2 (zoom/fov changes included)
      if (viewHeightPx) uniforms.uPxPerM.value = camera.projectionMatrix.elements[5] * viewHeightPx * 0.5;
      uniforms.uMaxPx.value = 4.0 * Math.max(0.6, (viewHeightPx || 1080) / 1080);
      camera.getWorldDirection(_f);
      uniforms.uCenter.value.copy(camera.position).addScaledVector(_f, 10);
      uniforms.uCamVel.value.copy(camVel);
    },
    setCount(n) { budget = n; draw(); },
    dispose() { g.dispose(); mat.dispose(); },
  };
}

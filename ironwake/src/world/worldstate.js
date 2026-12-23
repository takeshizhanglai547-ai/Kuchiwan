// src/world/worldstate.js — the arena's two act controls: POWER per sector and SLAG level (owner: arena).
//
//   const W = createWorldState()
//   W.setPower(sector 0-2 | -1 = all, on, snap)   floodlights, windows, conveyor lamps of a sector. Losing it: 1.5 s of
//                                       individual flicker, then the red emergency beacons take over
//   W.setSlag(level 0..1, seconds)      molten metal: glow, open melt, flow speed; streams pour above ~0.55
//   W.setMelt(list)                     line lights of the analytic melt glow [{a, b, range, power}]
//   W.update(dt), W.reset()             fixed step / session start; allocation-free
//   W.uniforms                          shared uniform objects bound by materials.js, fxworld.js, slagworks.js
//   W.setRelays(list), W.setField(tex)  relay positions (lamps die outward from them) / lamp field (lampfield.js)
//   litShader(shader, gain, opts)       adds LIT_GLSL (melt + floodlights + searchlight) to a lit rig / enemy material,
//                                       plus the ACTOR BACK LIGHT (ACTOR_LIGHT, set by render/pipeline.js from the mood)
//
// The slag level is LOGICAL (missions use 0.25 / 0.4 / 1); what is drawn is slagLook(level): the channels stay
// crusted black until the act 4 tapping, whose front then runs down every channel (uTap, metres from the taphole).
//
// Sectors follow the relays (game.arena.spawns.relay): 0 west, 1 east, 2 north. SECTOR_GLSL and sectorOf()
// are the same function; everything beyond ~345 m belongs to the port behind and only browns out.
import * as THREE from 'three';

export const MELT_N = 14;
const FAR = 345;

export const SECTOR_GLSL = /* glsl */`
uniform vec4 uPower;      // sectors 0-2, port behind
uniform vec4 uEmerg;
float iwSect(vec3 p, vec4 s) {
  if (max(abs(p.x), abs(p.z)) > ${FAR}.0) return s.w;
  return (p.z > 92.0 && p.x > -75.0) ? s.z : (p.x < 20.0 ? s.x : s.y);
}
// every lamp has its own trip point (ph 0..1): a failing sector drops lamp by lamp, not as one switch
// near the relay first, so the dark runs outward; a surge (power > 1) over-drives the lamps before they go
uniform vec4 uRelayA;     // xz of relay 0, xz of relay 1
uniform vec4 uRelayB;     // xz of relay 2
float iwLampOn(vec3 p, float ph) {
  float v = iwSect(p, uPower);
  vec2 c = (p.z > 92.0 && p.x > -75.0) ? uRelayB.xy : (p.x < 20.0 ? uRelayA.xy : uRelayA.zw);
  ph = mix(ph, 1.0 - min(1.0, distance(p.xz, c) / 170.0), 0.8);
  return smoothstep(ph * 0.7, ph * 0.7 + 0.28, v) * max(1.0, v);
}
`;

/** Analytic glow of the molten metal: E = sum over line lights, linear RGB irradiance / pi (multiply by albedo). */
export const MELT_GLSL = /* glsl */`
uniform vec4 uMeltA[${MELT_N}];   // xyz start, w range (m)
uniform vec4 uMeltB[${MELT_N}];   // xyz end, w power
uniform float uSlag;
uniform float uTap;         // m the metal has run from the taphole
uniform vec4 uMeltS[${MELT_N}];   // distance of the line's start from its taphole, its length
vec3 iwMelt(vec3 p, vec3 n) {
  if (uSlag < 0.02) return vec3(0.0);
  float e = 0.0, h = 0.0;
  for (int i = 0; i < ${MELT_N}; i++) {
    float R = uMeltA[i].w;
    if (R <= 0.0) break;
    vec3 a = uMeltA[i].xyz, ab = uMeltB[i].xyz - a;
    vec3 d = a + ab * clamp(dot(p - a, ab) / dot(ab, ab), 0.0, 1.0) - p;
    float q = dot(d, d) / (R * R);
    if (q > 30.0) continue;
    float w = 1.0 - q / 30.0;
    float nl = max(0.0, 0.42 + 0.58 * dot(n, d) / sqrt(dot(d, d) + 0.01));
    float c = uMeltB[i].w * clamp((uTap - uMeltS[i].x) / uMeltS[i].y, 0.03, 1.0) * nl * w * w / (1.0 + q * 1.6);
    e += c; h = max(h, c);
  }
  float s = uSlag * uSlag;
  return (vec3(1.0, 0.27, 0.045) * e + vec3(1.0, 0.62, 0.2) * h * h * 0.35) * (0.05 + 3.4 * s);
}
`;

/** Everything the world shines on a surface: melt + floodlight masts + the BULWARK's searchlight. Linear, x albedo. */
export const LAMP_H = 30, SHADOW_N = 7;
export const LIT_GLSL = SECTOR_GLSL + MELT_GLSL + /* glsl */`
uniform sampler2D tField;     // 512 m: xz offset to the nearest mast, its light here (occluded), height of the static geometry
uniform vec4 uBeamP;          // searchlight lamp xyz, reach (m); 0 = off
uniform vec4 uBeamD;          // axis, tan(half angle)
uniform vec4 uShA[${SHADOW_N}]; uniform vec4 uShB[${SHADOW_N}];   // capsules of the player's rig (a.xyz + radius, b.xyz)
vec4 iwField(vec2 xz) { return texture2D(tField, (xz + 256.0) / 512.0); }
vec3 iwLamps(vec3 p, vec3 n, float wet) {
  vec4 f = iwField(p.xz);
  if (f.b < 0.004 || p.y > ${LAMP_H}.0) return vec3(0.0);
  vec3 d = vec3(f.r, ${LAMP_H}.0 - p.y, f.g);
  float nl = max(0.0, 0.12 + 0.88 * dot(n, normalize(d)));
  return vec3(1.0, 0.53, 0.17) * (f.b * nl * (0.5 + 3.6 * wet) * iwLampOn(vec3(p.x + f.r, 0.0, p.z + f.g), 0.4));
}
float iwCapsule(vec3 p, vec3 l, vec3 a, vec3 b, float r) {   // how much of the lamp a capsule hides from p
  vec3 u = l - p, v = b - a, w = p - a;
  float A = dot(u, u), B = dot(u, v), C = max(dot(v, v), 1e-3), D = dot(u, w), E = dot(v, w), den = max(A * C - B * B, 1e-3);
  float s = clamp((B * E - C * D) / den, 0.0, 1.0);
  float t = clamp((B * s + E) / C, 0.0, 1.0);
  s = clamp((B * t - D) / A, 0.0, 1.0);
  float d = length(w + u * s - v * t);
  return (1.0 - smoothstep(r * 0.7, r * 1.15, d)) * step(0.004, s);
}
float iwBeamAt(vec3 p) {     // cone profile without surface terms: hot core, soft edge, reach
  if (uBeamP.w <= 0.0) return 0.0;
  vec3 v = p - uBeamP.xyz; float z = dot(v, uBeamD.xyz);
  if (z < 1.0 || z > uBeamP.w) return 0.0;
  float r = length(v - uBeamD.xyz * z) / (z * uBeamD.w);
  if (r > 1.0) return 0.0;
  return (0.45 * (1.0 - smoothstep(0.72, 1.0, r)) + 0.55 * exp(-r * r * 5.0)) * (1.0 - smoothstep(uBeamP.w - 3.0, uBeamP.w, z));
}
vec3 iwBeam(vec3 p, vec3 n, bool shadow) {
  float k = iwBeamAt(p);
  if (k <= 0.0) return vec3(0.0);
  k *= max(0.0, dot(n, normalize(uBeamP.xyz - p)));
  if (shadow) for (int i = 0; i < ${SHADOW_N}; i++) k *= 1.0 - iwCapsule(p, uBeamP.xyz, uShA[i].xyz, uShB[i].xyz, uShA[i].w);
  return vec3(0.86, 0.95, 1.05) * k * 2.6;
}
`;

// one set for the process: rigs and enemies are built by other lanes and bind the same objects
const vecs = (n) => { const a = []; for (let i = 0; i < n; i++) a.push(new THREE.Vector4()); return a; };
const blank = new THREE.DataTexture(new Float32Array([0, 0, 0, -20]), 1, 1, THREE.RGBAFormat, THREE.FloatType);
blank.needsUpdate = true; blank.userData.shared = true;
const LIT_U = {
  uPower: { value: new THREE.Vector4(1, 1, 1, 1) }, uEmerg: { value: new THREE.Vector4(0, 0, 0, 0) },
  uRelayA: { value: new THREE.Vector4(-165, 150, 165, 165) }, uRelayB: { value: new THREE.Vector4(0, 222, 0, 0) },
  uSlag: { value: 0.05 }, uTap: { value: 0 }, uMeltA: { value: vecs(MELT_N) }, uMeltB: { value: vecs(MELT_N) }, uMeltS: { value: vecs(MELT_N) },
  tField: { value: blank }, uBeamP: { value: new THREE.Vector4() }, uBeamD: { value: new THREE.Vector4(0, -1, 0, 0.1) },
  uShA: { value: vecs(SHADOW_N) }, uShB: { value: vecs(SHADOW_N) },
};

/** ACTOR BACK LIGHT: a virtual key-side light standing BEHIND every unit as seen by the camera. It is shaded with the
 *  real normals, so only plates that turn toward it catch it: form light, never a closed contour. dir = towards the
 *  light (world), color = linear radiance (0 = off). */
export const ACTOR_LIGHT = { uActLD: { value: new THREE.Vector3(0, 1, 0) }, uActLC: { value: new THREE.Color(0, 0, 0) } };

/** Patch a lit three.js material's shader (call it inside onBeforeCompile, after your own edits). */
export function litShader(sh, gain = 1, rim = 1) {
  for (const k in LIT_U) sh.uniforms[k] = LIT_U[k];
  for (const k in ACTOR_LIGHT) sh.uniforms[k] = ACTOR_LIGHT[k];
  sh.vertexShader = sh.vertexShader.replace('void main() {', 'varying vec3 vIwLP;\nvoid main() {')
    .replace('#include <project_vertex>', '#include <project_vertex>\n\tvIwLP = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;');
  sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'varying vec3 vIwLP;\nuniform vec3 uActLD;\nuniform vec3 uActLC;\n' + LIT_GLSL + 'void main() {')
    .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  { vec3 iwWn = inverseTransformDirection( normal, viewMatrix );
    float iwWetL = 0.0;
    #ifdef USE_FOG
    iwWetL = IW_WET;
    #endif
    vec3 iwE = iwMelt( vIwLP, iwWn ) + iwLamps( vIwLP, iwWn, iwWetL ) + iwBeam( vIwLP, iwWn, false );
    // molten yard (act 4): the whole ground glows back at the undersides and flanks of a machine
    iwE += vec3( 1.0, 0.3, 0.055 ) * ( 0.42 * uSlag * uSlag * ( 0.62 - 0.38 * iwWn.y ) * exp( -max( vIwLP.y, 0.0 ) * 0.05 ) );
    totalEmissiveRadiance += ( diffuseColor.rgb * 0.85 + 0.05 ) * iwE * ${gain.toFixed(2)};
    float iwBk = dot( iwWn, uActLD );
    totalEmissiveRadiance += uActLC * ( smoothstep( 0.1, 0.8, iwBk ) * ( 0.25 + 0.75 * pow( 1.0 - abs( dot( iwWn, normalize( cameraPosition - vIwLP ) ) ), 1.5 ) )
      * ${rim.toFixed(2)} ) * ( diffuseColor.rgb * 1.4 + 0.05 ); }`);
}

/** Logical slag level -> what the shaders draw (see the header). */
export function slagLook(v) { return v <= 0.25 ? v * 0.16 : v <= 0.4 ? 0.04 + (v - 0.25) * 0.4 : 0.1 + (v - 0.4) * 1.5; }
const TAP_SPEED = 38;         // m/s of the metal front down a channel

export function sectorOf(x, z) {
  if (Math.max(Math.abs(x), Math.abs(z)) > FAR) return 3;
  return z > 92 && x > -75 ? 2 : x < 20 ? 0 : 1;
}

/** Deterministic flicker: 1/16 s cells of on / sag / off. */
const cell = (k, seed) => { const v = Math.sin(k * 127.1 + seed * 311.7) * 43758.5453; return v - Math.floor(v); };
const LOSS = 1.5, STRIKE = 1.1, SURGE = 1.05;   // the relay overloads for SURGE s (fx/setpieces.js: core blast at 1.1 s), then its sector dies

export function createWorldState() {
  const uniforms = { ...LIT_U, uFlow: { value: 0 }, uPour: { value: 0 }, uPourT: { value: 0 } };
  const sec = [0, 1, 2].map((id) => ({ id, on: true, t: 99, v: 1, e: 0 }));
  const slag = { v: 0.25, from: 0.25, to: 0.25, t: 1, dur: 0 };
  let flow = 0, pour = 0, tap = 0;

  function level(s) {
    if (s.on) {
      if (s.t >= STRIKE) return 1;
      const k = s.t / STRIKE;
      return cell(Math.floor(s.t * 14), s.id + 3) > 0.45 - 0.45 * k ? k : k * 0.25;
    }
    if (s.t < SURGE) return cell(Math.floor(s.t * 15), s.id) > 0.3 ? 1 + 0.9 * s.t / SURGE : 0.55;
    const t = s.t - SURGE;
    if (t < 0.07) return 2.2;
    if (t >= LOSS) return 0;
    const k = 1 - t / LOSS;
    return cell(Math.floor(t * 16), s.id) > 0.3 ? k : 0.7 * k;
  }
  function push() {
    const P = uniforms.uPower.value, E = uniforms.uEmerg.value;
    for (const s of sec) {
      s.v = level(s);
      s.e = s.on ? 0 : Math.min(1, Math.max(0, (s.t - SURGE - LOSS - 0.35) / 0.4));
    }
    P.set(sec[0].v, sec[1].v, sec[2].v, 0.3 + 0.7 * Math.min(1, (sec[0].v + sec[1].v + sec[2].v) / 3));
    E.set(sec[0].e, sec[1].e, sec[2].e, 0);
    uniforms.uSlag.value = slagLook(slag.v); uniforms.uTap.value = tap; uniforms.uFlow.value = flow; uniforms.uPour.value = pour;
  }

  const api = {
    uniforms,
    get slag() { return slag.v; },
    powered: (k) => !!(sec[k] && sec[k].on),
    setPower(k, on, snap = false) {
      if (k < 0) { for (let i = 0; i < 3; i++) api.setPower(i, on, snap); return; }
      const s = sec[k];
      if (!s) return;
      on = !!on;
      if (s.on !== on) { s.on = on; s.t = 0; }
      if (snap) s.t = 99;
      push();
    },
    setSlag(v, seconds = 0) {
      slag.from = slag.v; slag.to = Math.min(1, Math.max(0, v)); slag.dur = Math.max(0, seconds || 0); slag.t = 0;
      if (!slag.dur) { slag.v = slag.to; slag.t = 1; pour = slag.v > 0.55 ? 1 : 0; tap = pour * 999; push(); }
    },
    setMelt(list) {
      const A = uniforms.uMeltA.value, B = uniforms.uMeltB.value;
      // path distance from the taphole: a line that starts where another ends continues it
      const joins = (o, m) => o !== m && o.b.y <= 2 && o.b.distanceTo(m.a) < 17 && o.a.distanceTo(m.a) > 12;
      for (const m of list) { m.len = Math.max(1, m.a.distanceTo(m.b)); m.s0 = list.some((o) => joins(o, m)) ? Infinity : 0; }
      for (let r = 0; r < 5; r++) for (const m of list) for (const o of list) if (joins(o, m)) m.s0 = Math.min(m.s0, o.s0 + o.len);
      for (const m of list) if (m.s0 === Infinity) m.s0 = 0;
      const S = uniforms.uMeltS.value;
      for (let i = 0; i < MELT_N; i++) {
        const m = list[i];
        if (m) S[i].set(m.s0, m.len, 0, 0);
        if (m) { A[i].set(m.a.x, m.a.y, m.a.z, m.range); B[i].set(m.b.x, m.b.y, m.b.z, m.power); } else { A[i].set(0, 0, 0, 0); B[i].set(0, 0, 0, 0); }
      }
    },
    setRelays(r) { uniforms.uRelayA.value.set(r[0].x, r[0].z, r[1].x, r[1].z); uniforms.uRelayB.value.set(r[2].x, r[2].z, 0, 0); },
    setField(tex) { uniforms.tField.value = tex || blank; },
    /** Has the melt front reached this channel (setMelt entry)? */
    tapped: (m) => tap > m.s0 + m.len * 0.5,
    update(dt) {
      for (let i = 0; i < 3; i++) if (sec[i].t < 99) sec[i].t += dt;
      if (slag.t < 1) {
        slag.t = Math.min(1, slag.t + dt / slag.dur);
        const k = slag.t * slag.t * (3 - 2 * slag.t);
        slag.v = slag.from + (slag.to - slag.from) * k;
      }
      // the taphole opens late in the rise and the stream front needs ~1.4 s to reach the basin
      const goal = slag.v > 0.55 ? 1 : 0;
      pour = goal > pour ? Math.min(1, pour + dt / 1.4) : Math.max(0, pour - dt / 0.8);
      tap = goal ? Math.min(999, tap + dt * TAP_SPEED * pour) : Math.max(0, tap - dt * 400);
      flow += dt * (0.12 + 1.3 * slag.v * slag.v);
      push();
    },
    reset() {
      for (const s of sec) { s.on = true; s.t = 99; }
      slag.v = slag.from = slag.to = 0.25; slag.t = 1; flow = 0; pour = 0; tap = 0;
      uniforms.uBeamP.value.w = 0;
      push();
    },
  };
  return api;
}

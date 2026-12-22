// src/world/worldstate.js — the arena's two act controls: POWER per sector and SLAG level (owner: arena).
//
//   const W = createWorldState()
//   W.setPower(sector 0-2 | -1 = all, on, snap)   floodlights, windows, conveyor lamps of a sector. Losing it: 1.5 s of
//                                       individual flicker, then the red emergency beacons take over
//   W.setSlag(level 0..1, seconds)      molten metal: glow, open melt, flow speed; streams pour above ~0.55
//   W.setMelt(list)                     line lights of the analytic melt glow [{a, b, range, power}]
//   W.update(dt), W.reset()             fixed step / session start; allocation-free
//   W.uniforms                          shared uniform objects bound by materials.js, fxworld.js, slagworks.js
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
float iwLampOn(vec3 p, float ph) { return smoothstep(ph * 0.7, ph * 0.7 + 0.28, iwSect(p, uPower)); }
`;

/** Analytic glow of the molten metal: E = sum over line lights, linear RGB irradiance / pi (multiply by albedo). */
export const MELT_GLSL = /* glsl */`
uniform vec4 uMeltA[${MELT_N}];   // xyz start, w range (m)
uniform vec4 uMeltB[${MELT_N}];   // xyz end, w power
uniform float uSlag;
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
    float c = uMeltB[i].w * nl * w * w / (1.0 + q * 1.6);
    e += c; h = max(h, c);
  }
  float s = uSlag * uSlag;
  return (vec3(1.0, 0.27, 0.045) * e + vec3(1.0, 0.62, 0.2) * h * h * 0.35) * (0.05 + 3.4 * s);
}
`;

export function sectorOf(x, z) {
  if (Math.max(Math.abs(x), Math.abs(z)) > FAR) return 3;
  return z > 92 && x > -75 ? 2 : x < 20 ? 0 : 1;
}

/** Deterministic flicker: 1/16 s cells of on / sag / off. */
const cell = (k, seed) => { const v = Math.sin(k * 127.1 + seed * 311.7) * 43758.5453; return v - Math.floor(v); };
const LOSS = 1.5, STRIKE = 1.1;

export function createWorldState() {
  const vecs = () => { const a = []; for (let i = 0; i < MELT_N; i++) a.push(new THREE.Vector4()); return a; };
  const uniforms = {
    uPower: { value: new THREE.Vector4(1, 1, 1, 1) }, uEmerg: { value: new THREE.Vector4(0, 0, 0, 0) },
    uSlag: { value: 0.25 }, uFlow: { value: 0 }, uPour: { value: 0 }, uPourT: { value: 0 },
    uMeltA: { value: vecs() }, uMeltB: { value: vecs() },
  };
  const sec = [0, 1, 2].map((id) => ({ id, on: true, t: 99, v: 1, e: 0 }));
  const slag = { v: 0.25, from: 0.25, to: 0.25, t: 1, dur: 0 };
  let flow = 0, pour = 0;

  function level(s) {
    if (s.on) {
      if (s.t >= STRIKE) return 1;
      const k = s.t / STRIKE;
      return cell(Math.floor(s.t * 14), s.id + 3) > 0.45 - 0.45 * k ? k : k * 0.25;
    }
    if (s.t < 0.08) return 1;
    if (s.t >= LOSS) return 0;
    const k = 1 - s.t / LOSS;
    return cell(Math.floor(s.t * 16), s.id) > 0.35 ? 0.35 + 0.65 * k : 0.12 * k;
  }
  function push() {
    const P = uniforms.uPower.value, E = uniforms.uEmerg.value;
    for (const s of sec) {
      s.v = level(s);
      s.e = s.on ? 0 : Math.min(1, Math.max(0, (s.t - LOSS - 0.35) / 0.4));
    }
    P.set(sec[0].v, sec[1].v, sec[2].v, 0.3 + 0.7 * (sec[0].v + sec[1].v + sec[2].v) / 3);
    E.set(sec[0].e, sec[1].e, sec[2].e, 0);
    uniforms.uSlag.value = slag.v; uniforms.uFlow.value = flow; uniforms.uPour.value = pour;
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
      if (!slag.dur) { slag.v = slag.to; slag.t = 1; pour = slag.v > 0.55 ? 1 : 0; push(); }
    },
    setMelt(list) {
      const A = uniforms.uMeltA.value, B = uniforms.uMeltB.value;
      for (let i = 0; i < MELT_N; i++) {
        const m = list[i];
        if (m) { A[i].set(m.a.x, m.a.y, m.a.z, m.range); B[i].set(m.b.x, m.b.y, m.b.z, m.power); } else { A[i].set(0, 0, 0, 0); B[i].set(0, 0, 0, 0); }
      }
    },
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
      flow += dt * (0.12 + 1.3 * slag.v * slag.v);
      push();
    },
    reset() {
      for (const s of sec) { s.on = true; s.t = 99; }
      slag.v = slag.from = slag.to = 0.25; slag.t = 1; flow = 0; pour = 0;
      push();
    },
  };
  return api;
}

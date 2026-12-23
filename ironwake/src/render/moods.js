// src/render/moods.js — the four art-directed moods (OVERHAUL §3-4) as flat data, and the
// crossfade state machine (owner: render engineer). No THREE objects are created per frame.
//
//   MOODS[name]            flat { key: value } tables. Colours are sRGB hex, everything else numbers.
//   createMoodState(name)  { cur, name, set(name, s), step(dt), get(key), color(key, out), ... }
//
// Every mood is compiled ONCE into a Float32Array (colours in linear working space), so a
// crossfade is one lerp over ~150 floats. environment.js pushes `cur` into lights, fog, sky and
// weather uniforms; pipeline.js reads the grade / bloom / volume part.
// The sun DIRECTION is not a mood parameter (the far shadow cascade is baked once).
// Rule for every table: one dominant hue + ONE complementary accent (sky gap, shadow tint, lamps).
import * as THREE from 'three';

const DUSK = {
  // ---- key light / fill / IBL
  sun: '#FFB070', sunI: 19.0, shadow: 1.0,
  hemiSky: '#5C6E84', hemiGround: '#33302E', hemiI: 0.95,
  envI: 0.92,                      // multiplier baked into the live IBL atlas (scene.environmentIntensity stays constant)
  // ---- haze (see atmosphere.js for the model)
  fogDensity: 0.0017, fogFalloff: 1 / 60, fogHigh: 0.3,
  fogNear: '#5A6068', fogFar: '#94826E', fogCool: '#50606F',
  fogStorm: 1.2, fogSunDens: 0.55, fogPatch: 0.5, fogCap: 0.8, fogWater: 0.8, fogSkyHaze: 0.12,
  fogAmb: 0.6,
  hglow: '#F0A050', hglowI: 2.0,
  scatter: '#E8904A', scatterI: 1.15, scatterG: 0.8,
  wash: '#D0986A', washI: 0.8,
  iso: '#FFBE8C', isoI: 0.12,
  sunStart: 1400, sunFloor: 0.05, sunGround: 1.6,
  band: '#7FA0B4', bandI: 0.35, bandK: 7.0,      // haze band at the horizon, every azimuth
  // ---- sky dome
  zenith: '#26323F', mid: '#53697C', horizon: '#B4C6CC', horizonSun: '#FFC27C',
  glow: '#D8803C', glowHot: '#F0A050', ground: '#24262A', bounce: '#4C4A48',
  cloudDark: '#14181E', cloudLit: '#4B5661', cloudWarm: '#7A5A44',
  under: '#C06A34', underI: 0.16, underK: 3.2, underSide: 0.95,   // deck lit from below (Side: 1 = sun azimuth only)
  gap: 0.27, gapSoft: 0.16, gapI: 2.0,            // clear strip between the horizon and the storm deck
  cover: 0.62, disc: '#FFC27A', discI: 30, stars: 0.0,
  cloudU: 0.0022, cloudV: 0.0013,
  // ---- weather
  windX: 4.6, windZ: 2.7, fall: 1.0, flakes: 0.75, streak: 0.0, flakeA: 1.0, flakeSize: 1.0,
  ember: 0.014, emberRise: 0.25, flakeSun: '#FFB878', flakeSunI: 1.7, flakeAmb: '#4E5A66', flakeAmbI: 1.4,
  // ---- camera / grade
  exposure: 1.3, aeKey: 0.088, aeUp: 0.2, aeDown: 1.0,
  contrast: 1.3, sat: 1.06, lift: '#141B24', liftAmt: 0.62, shadowTint: '#152536', shadowAmt: 0.5, shadowDesat: 0.3,
  gain: '#FFCF94', gainAmt: 0.14, hiLift: 0.5, vignette: 0.26, aerial: 0.25,
  bloomT: 1.35, bloomI: 0.26, streakI: 0.05, streakTint: '#FFC890',
  shaftI: 2.4, shaftTint: '#FFB27A', dust: 0.017, volLit: 0.3, volOcc: 1.0,
  // actor separation (composite): gain on the unit's own pixels
  actorGain: 1.9, rim: '#FFD0A0', rimI: 1.1,          // rim = back light shaded in the units' materials (linear radiance)
  // the player's rig: own value (< 1 = held darker than the ground around it); rival: fixed value of CINDERHOUND (0 = none)
  actorPlayer: 1.3, actorRival: 0.0,
  // haze taken off units; soft pool of lit dust behind them where the background is too dark for their silhouette
  actorDefog: 0.35, hazeCol: '#FFB070', hazeI: 0.0,
  // units in front of a background brighter than actorFlip are held at actorDown: a dark shape in the haze
  actorDown: 0.75, actorFlip: 0.26,
  wet: 0.0, lightning: 0.0,
  // level of baked-colour 'lit' shaders (smoke, steam): IW_SCENE_LIGHT, 1 = dusk
  sceneLight: '#FFFFFF',
  sceneLightI: 1.0,
};

const STORM = {
  ...DUSK,
  sun: '#9FB4C8', sunI: 6.0, shadow: 0.8,
  hemiSky: '#6F7E8A', hemiGround: '#3C444C', hemiI: 0.9,
  envI: 1.0,
  fogDensity: 0.0038, fogFalloff: 1 / 85, fogHigh: 0.42,
  fogNear: '#38424A', fogFar: '#8293A0', fogCool: '#606F7B',
  fogStorm: 1.15, fogSunDens: 0.85, fogPatch: 0.8, fogCap: 0.93, fogWater: 0.85, fogSkyHaze: 0.3,
  fogAmb: 0.92,
  hglow: '#C4D6DE', hglowI: 0.8,
  scatter: '#B0C2CA', scatterI: 0.35, scatterG: 0.7,
  wash: '#A2B2BA', washI: 0.35,
  iso: '#9FB4C8', isoI: 0.10,
  sunGround: 0.8,
  band: '#C2D2D8', bandI: 0.3, bandK: 6.0,
  zenith: '#1C2732', mid: '#3A454E', horizon: '#8E9DA6', horizonSun: '#B8C6CA',
  glow: '#7E98A8', glowHot: '#A6BECB', ground: '#1C232B', bounce: '#3A434C',
  cloudDark: '#090D12', cloudLit: '#4C5963', cloudWarm: '#5E6A72',
  under: '#5E7C90', underI: 0.10, underK: 3.0, underSide: 0.3,
  gap: 0.1, gapSoft: 0.14, gapI: 1.3,
  cover: 0.95, disc: '#C8DAE4', discI: 1.5,
  cloudU: 0.0085, cloudV: 0.0048,
  windX: 26.0, windZ: 15.0, fall: 5.0, flakes: 1.0, streak: 0.55, flakeA: 0.8, flakeSize: 0.85,
  ember: 0.004, flakeSun: '#B8CCDA', flakeSunI: 1.0, flakeAmb: '#8CA4B6', flakeAmbI: 2.2,
  exposure: 1.35, aeKey: 0.075, aeUp: 0.3, aeDown: 0.7,
  contrast: 1.42, sat: 0.92, lift: '#101A24', liftAmt: 0.6, shadowTint: '#142433', shadowAmt: 0.35, shadowDesat: 0.2,
  gain: '#E6EEF2', gainAmt: 0.1, hiLift: 0.55, vignette: 0.32, aerial: 0.3,
  bloomT: 1.25, bloomI: 0.32, streakI: 0.09, streakTint: '#FFC070',
  shaftI: 0.8, shaftTint: '#BFD4E0', dust: 0.012, volLit: 0.3, volOcc: 0.8,
  actorGain: 2.0, rim: '#D6E8F4', rimI: 0.8,
  actorPlayer: 0.6, actorDefog: 0.35, hazeCol: '#8FA8B8', hazeI: 0.1, actorDown: 0.24, actorFlip: 0.026,
  wet: 0.75, lightning: 1.0,
  sceneLight: '#C8DCEC',
  sceneLightI: 0.9,
};

const NIGHT = {
  ...DUSK,
  sun: '#7F98B8', sunI: 4.2, shadow: 1.0,
  hemiSky: '#2A3644', hemiGround: '#1A222C', hemiI: 0.85,
  envI: 1.0,
  fogDensity: 0.0021, fogFalloff: 1 / 34, fogHigh: 0.2,
  fogNear: '#0B1118', fogFar: '#2C3A46', fogCool: '#1C2832',
  fogStorm: 1.1, fogSunDens: 0.8, fogPatch: 0.7, fogCap: 0.85, fogWater: 0.6, fogSkyHaze: 0.15,
  fogAmb: 0.85,
  hglow: '#6C8CA8', hglowI: 0.4,
  scatter: '#7E9CC0', scatterI: 0.3, scatterG: 0.82,
  wash: '#5E7C9C', washI: 0.22,
  iso: '#6F8FB8', isoI: 0.10,
  sunGround: 1.0,
  band: '#54707E', bandI: 0.6, bandK: 8.0,
  zenith: '#05080D', mid: '#121B24', horizon: '#48626E', horizonSun: '#5E7884',
  glow: '#2A4258', glowHot: '#4E6C8C', ground: '#070A0E', bounce: '#141A20',
  cloudDark: '#04060A', cloudLit: '#121B25', cloudWarm: '#1E2C3A',
  under: '#8A3420', underI: 0.05, underK: 6.0, underSide: 0.0,
  gap: 0.18, gapSoft: 0.18, gapI: 1.2,
  cover: 0.55, disc: '#DCE8F4', discI: 5.0, stars: 1.0,
  cloudU: 0.0016, cloudV: 0.0010,
  windX: 2.6, windZ: 1.5, fall: 0.8, flakes: 0.35, streak: 0.0, flakeA: 0.8,
  ember: 0.03, flakeSun: '#8FB0D0', flakeSunI: 0.9, flakeAmb: '#2A3A4A', flakeAmbI: 1.2,
  exposure: 1.65, aeKey: 0.030, aeUp: 0.45, aeDown: 0.8,
  contrast: 1.3, sat: 1.0, lift: '#0A1119', liftAmt: 0.75, shadowTint: '#16242F', shadowAmt: 0.4, shadowDesat: 0.15,
  gain: '#EAF2F8', gainAmt: 0.08, hiLift: 0.6, vignette: 0.34, aerial: 0.2,
  bloomT: 1.1, bloomI: 0.36, streakI: 0.11, streakTint: '#DCE8F0',
  shaftI: 1.0, shaftTint: '#9FBCDC', dust: 0.02, volLit: 0.4, volOcc: 0.9,
  actorGain: 1.8, rim: '#A8CCF4', rimI: 0.9,
  actorPlayer: 1.5, actorDefog: 0.3, hazeCol: '#5F7F9C', hazeI: 0.1,
  wet: 0.35, lightning: 0.0,
  sceneLight: '#8FB0D0',
  sceneLightI: 0.16,
};

const FURNACE = {
  ...DUSK,
  sun: '#FF7A34', sunI: 14.5, shadow: 1.0,
  hemiSky: '#3E5A68', hemiGround: '#4A2214', hemiI: 1.0,
  envI: 1.0,
  fogDensity: 0.0027, fogFalloff: 1 / 26, fogHigh: 0.16,
  fogNear: '#17181A', fogFar: '#8E4020', fogCool: '#26343A',
  fogStorm: 1.0, fogSunDens: 0.7, fogPatch: 0.9, fogCap: 0.85, fogWater: 0.7, fogSkyHaze: 0.1,
  fogAmb: 0.7,
  hglow: '#FF8A30', hglowI: 2.4,
  scatter: '#FF8A36', scatterI: 1.3, scatterG: 0.76,
  wash: '#D85A2A', washI: 0.7,
  iso: '#FF6A2A', isoI: 0.1,
  sunGround: 0.5,
  band: '#FF5A1A', bandI: 0.95, bandK: 9.0,
  zenith: '#081016', mid: '#142A33', horizon: '#8A3A1C', horizonSun: '#FFB050',
  glow: '#E05A1E', glowHot: '#FF9A40', ground: '#140A08', bounce: '#38221A',
  cloudDark: '#0A1419', cloudLit: '#22363F', cloudWarm: '#3A241C',
  under: '#FF5218', underI: 1.25, underK: 4.6, underSide: 0.55,
  gap: 0.09, gapSoft: 0.12, gapI: 1.6,
  cover: 0.8, disc: '#FFB060', discI: 14.0, stars: 0.0,
  cloudU: 0.0040, cloudV: 0.0024,
  windX: 6.5, windZ: 3.8, fall: 0.5, flakes: 0.8, streak: 0.0, flakeA: 0.9,
  ember: 0.1, emberRise: 1.4, flakeSun: '#FF8A48', flakeSunI: 1.4, flakeAmb: '#30363A', flakeAmbI: 1.2,
  exposure: 1.3, aeKey: 0.06, aeUp: 0.2, aeDown: 0.9,
  contrast: 1.4, sat: 1.1, lift: '#0A1014', liftAmt: 0.6, shadowTint: '#0F2C36', shadowAmt: 0.7, shadowDesat: 0.4,
  gain: '#FFD27A', gainAmt: 0.16, hiLift: 0.6, vignette: 0.34, aerial: 0.15,
  bloomT: 1.2, bloomI: 0.34, streakI: 0.09, streakTint: '#FFB870',
  shaftI: 2.4, shaftTint: '#FF7A3A', dust: 0.022, volLit: 0.4, volOcc: 1.0,
  actorGain: 1.7, rim: '#FF9A50', rimI: 1.3,
  actorPlayer: 0.85, actorRival: 0.35, actorDefog: 0.6, hazeCol: '#FF7A34', hazeI: 0.22,
  wet: 0.2, lightning: 0.0,
  sceneLight: '#FF8A58',
  sceneLightI: 0.42,
};

export const MOODS = { dusk: DUSK, storm: STORM, night: NIGHT, furnace: FURNACE };
export const MOOD_NAMES = Object.keys(MOODS);

// ------------------------------------------------------------------ compiled layout
const OFF = {};
let SIZE = 0;
for (const k of Object.keys(DUSK)) { OFF[k] = SIZE; SIZE += typeof DUSK[k] === 'string' ? 3 : 1; }

function compile(t) {
  const a = new Float32Array(SIZE), c = new THREE.Color();
  for (const k in OFF) {
    const v = t[k], o = OFF[k];
    if (typeof v === 'string') { c.set(v); a[o] = c.r; a[o + 1] = c.g; a[o + 2] = c.b; } else a[o] = v;
  }
  return a;
}

/** Dev only: "storm.fogDensity:0.004,night.sun:6F8FB8" overrides table entries before compiling. */
export function applyMoodOverrides(str) {
  for (const kv of String(str || '').split(',').filter(Boolean)) {
    const [path, val] = kv.split(':'), [m, k] = path.split('.');
    if (!MOODS[m] || !(k in OFF)) continue;
    if (typeof DUSK[k] === 'string') MOODS[m][k] = '#' + val; else if (Number.isFinite(Number(val))) MOODS[m][k] = Number(val);
  }
}

/** Crossfade state: `cur` moves from a snapshot to the target table with a smoothstep. */
export function createMoodState(initial = 'dusk') {
  const T = {};
  for (const n of MOOD_NAMES) T[n] = compile(MOODS[n]);
  const cur = T[initial].slice(), from = cur.slice();
  let name = initial, t = 1, dur = 0;
  return {
    cur, tables: T,
    get name() { return name; },
    /** 0..1 smoothstepped crossfade position (1 = settled). */
    get k() { return t * t * (3 - 2 * t); },
    get fading() { return t < 1; },
    has(n) { return Object.prototype.hasOwnProperty.call(T, n); },
    set(n, seconds) {
      name = n;
      if (!(seconds > 0)) { cur.set(T[n]); t = 1; dur = 0; return; }
      from.set(cur); t = 0; dur = seconds;
    },
    /** Advance the fade. Returns true while `cur` changed. */
    step(dt) {
      if (t >= 1) return false;
      t = Math.min(1, t + dt / dur);
      const k = t * t * (3 - 2 * t), b = T[name];
      for (let i = 0; i < SIZE; i++) cur[i] = from[i] + (b[i] - from[i]) * k;
      return true;
    },
    get(key) { return cur[OFF[key]]; },
    color(key, out, s = 1) { const o = OFF[key]; return out.setRGB(cur[o] * s, cur[o + 1] * s, cur[o + 2] * s); },
  };
}

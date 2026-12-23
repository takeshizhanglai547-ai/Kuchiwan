// src/enemies/ai.js — shared combat-AI helpers for every enemy class (owner: enemy AI designer).
//
//   AI_FX            telegraph / feedback effects registered on game.fx (names prefixed `iw_`)
//   TELL_SFX         sound id + pitch per telegraph kind (existing synth ids, see src/audio)
//   ENEMY_WEAPONS    enemy-only weapon defs added to WEAPONS (guarded: an entry the weapons
//                    lane already defines wins)
//   leadAim()        imperfect lead: uses the SMOOTHED target velocity the shooter perceived
//                    (a quick boost breaks the prediction, which is what rewards evasion) and
//                    optionally its smoothed acceleration (second-order lead, walkers)
//   Tokens           attack tokens: caps how many units of a group may fire at once
//   pointFree()      clearance test for a candidate ground position
//   losFrom()        line of sight from a ground point at a given height to a world point
// Everything is allocation-free per step (module scratch vectors).
import * as THREE from 'three';
import { WEAPONS } from '../weapons/weapons.js';

// ------------------------------------------------------------------------------ telegraph FX
// Linear HDR colours. Grauwerk sensor red #FF2A2A, combustion palette from docs/AC6_BENCHMARK §5.
const RED = [6.5, 0.9, 0.55], RED_D = [1.6, 0.12, 0.06];
const WHITE_HOT = [7, 5.6, 4.2], ORANGE = [4.4, 1.7, 0.45];
export const AI_FX = {
  // small muzzle glint 0.15 s before an MT / relay / drone burst (lens star + anamorphic streak)
  iw_glint: [
    { shape: 'star', count: [1, 1], life: [0.1, 0.12], size: [2.4, 3.2], color0: RED, alpha: [1, 0.2], variant: [0, 3], inherit: 1, nosoft: true, legible: true },
    { shape: 'flare', count: [1, 1], life: [0.11, 0.13], size: [10, 7], color0: [2.6, 0.45, 0.25], alpha: [0.85, 0], inherit: 1, nosoft: true, legible: true },
    { shape: 'glow', count: [1, 1], life: [0.12, 0.14], size: [1.6, 2.4], color0: RED_D, alpha: [0.9, 0], inherit: 1, nosoft: true },
  ],
  // laser-sight impact dot (one step long, re-spawned every step while a sight is on)
  iw_sight_dot: [
    { shape: 'glow', count: [1, 1], life: [0.02, 0.02], size: [0.9, 0.9], color0: [6, 0.6, 0.35], alpha: [0.9, 0.9], nosoft: true, legible: true },
    { shape: 'glow', count: [1, 1], life: [0.02, 0.02], size: [2.6, 2.6], color0: [1.4, 0.1, 0.05], alpha: [0.5, 0.5], nosoft: true },
  ],
  // big-attack tell on the rival rig (blade / missiles / charge / plunge): hot core star + orange
  // anamorphic flare + red halo. Sized to mark the WEAPON, not to blank the silhouette: growth with
  // camera distance is damped (legible < 1) so at 80 m it is still smaller than the torso.
  // r3: ~30 % tighter (critic: at 50-60 m the pulsing tell + hit sparks blanked the whole torso)
  iw_glint_big: [
    { shape: 'star', count: [1, 1], life: [0.1, 0.12], size: [1.4, 2.1], color0: WHITE_HOT, alpha: [1, 0.3], variant: [0, 3], inherit: 1, nosoft: true, legible: 0.75 },
    { shape: 'flare', count: [1, 1], life: [0.1, 0.12], size: [7, 3.2], color0: ORANGE, alpha: [0.7, 0], inherit: 1, nosoft: true, legible: 0.65 },
    { shape: 'glow', count: [1, 1], life: [0.1, 0.12], size: [1.0, 1.6], color0: [3.4, 0.7, 0.25], alpha: [0.7, 0], inherit: 1, nosoft: true },
  ],
  // sensor flare when a rig commits (intro posture, phase change): tight red star + wide red flare
  iw_eye_flare: [
    { shape: 'star', count: [1, 1], life: [0.22, 0.28], size: [3, 4.5], color0: RED, alpha: [1, 0], variant: [0, 3], inherit: 1, nosoft: true, legible: true },
    { shape: 'flare', count: [1, 1], life: [0.2, 0.26], size: [7, 4.5], color0: [3.2, 0.4, 0.2], alpha: [0.5, 0], inherit: 1, nosoft: true, legible: true },
  ],
  // limiter release: coolant vents + heat shimmer + spark spit from the back of the rig
  iw_vent: [
    { shape: 'puff', count: [7, 9], life: [1.0, 1.8], speed: [14, 30], dirMode: 'dir', cone: 38, size: [1.4, 7.5], sizePow: 2.2, color0: [0.62, 0.6, 0.57], alpha: [0.55, 0], fadeIn: 0.04, erode: [0.02, 0.62], drag: 3, rise: 2.4, turb: 2, lit: true, spin: [-1.2, 1.2] },
    { shape: 'spark', count: [16, 22], life: [0.25, 0.6], speed: [30, 80], dirMode: 'dir', cone: 40, size: [0.25, 0.08], stretch: 0.03, color0: [5, 2.4, 0.8], color1: [1.4, 0.3, 0.05], heat: [1, 0.3], gravity: 22, drag: 1.4, collide: true, bounce: 0.3 },
    { shape: 'glow', count: [1, 1], life: [0.08, 0.12], size: [1.8, 3], color0: [2.0, 0.9, 0.3], alpha: [0.5, 0], heat: [1, 1], nosoft: true },
    { kind: 'distort', shape: 'puff', size: [3, 9], life: 0.6, strength: 0.35, speed: 16, offset: 2 },
    { kind: 'light', color: [1, 0.55, 0.28], intensity: 70, range: 22, dur: 0.2 },
  ],
  // r4 LIMITER RELEASE (critic: "a ~450x350 px pink-white starburst blanks the boss"): the sensor
  // flare WITHOUT distance growth (Boss._eyeFlare scales it to a fixed 60-90 px screen radius) ...
  iw_eye_flare_c: [
    { shape: 'star', count: [1, 1], life: [0.22, 0.28], size: [3, 4.2], color0: RED, alpha: [1, 0], variant: [0, 3], inherit: 1, nosoft: true },
    { shape: 'flare', count: [1, 1], life: [0.2, 0.26], size: [7, 4.5], color0: [2.6, 0.32, 0.16], alpha: [0.45, 0], inherit: 1, nosoft: true },
  ],
  // ... and world-scaled COOLANT JETS from the booster nozzles (Boss._coolant, per step for 1.2 s):
  // a tight white core streaming 6-9 m out of each bell, cooling to #9FB3BA steam that billows up.
  // Lit puffs (alpha-blended): they never add light over the rig, so the silhouette + red sensor stay.
  iw_coolant: [
    { shape: 'puff', count: [1, 1], life: [0.24, 0.32], speed: [26, 32], dirMode: 'dir', cone: 3, size: [0.45, 1.7], sizePow: 1, stretch: 0.07, color0: [0.95, 0.97, 1.0], color1: [0.62, 0.7, 0.73], alpha: [0.5, 0], fadeIn: 0.02, erode: [0.0, 0.22], drag: 0.8, rise: 0.3, turb: 0.3, lit: true, inherit: 0.4 },
  ],
  iw_coolant_billow: [
    { shape: 'puff', count: [1, 1], life: [1.0, 1.6], speed: [4, 9], dirMode: 'dir', cone: 18, size: [1.4, 4.6], sizePow: 1.8, color0: [0.72, 0.79, 0.82], color1: [0.5, 0.57, 0.6], alpha: [0.24, 0], fadeIn: 0.06, erode: [0.04, 0.5], drag: 2.4, rise: 2.2, turb: 1.0, lit: true, offset: 5, spin: [-0.8, 0.8] },
  ],
  // relay launch tube: drone kicked out of the mast (hot puff + ring)
  iw_launch: [
    { shape: 'glow', count: [1, 1], life: [0.08, 0.1], size: [3, 1.5], color0: [4, 2, 0.6], alpha: [1, 0], heat: [1, 1], nosoft: true },
    { shape: 'puff', count: [4, 6], life: [0.9, 1.6], speed: [6, 16], dirMode: 'up', cone: 35, size: [1, 4.2], sizePow: 2.2, color0: [0.46, 0.44, 0.41], alpha: [0.45, 0], fadeIn: 0.05, erode: [0.02, 0.62], drag: 2.6, rise: 1.4, turb: 1.2, lit: true, spin: [-1, 1] },
    { shape: 'ring', count: [1, 1], life: [0.16, 0.16], size: [1, 7], sizePow: 2, color0: [1.4, 1.0, 0.7], alpha: [0.45, 0], add: [1, 1], orient: 'up', erode: [0.5, 0.5], scaleCount: false },
    { kind: 'light', color: [1, 0.6, 0.3], intensity: 80, range: 20, dur: 0.1 },
  ],
  // rival-rig STAGGER discharge at the chest (r3: no flat ring here; the ground ring is separate).
  // Sized for a 10 m frame at scale 1: a tight blue-white flash that does not blank the torso, a
  // camera-facing shock ring (reads round from any angle), electric + hot spark sprays, haze.
  iw_boss_overload: [
    { shape: 'glow', count: [1, 1], life: [0.06, 0.08], size: [4.5, 2.6], color0: [1.5, 2.4, 4.2], alpha: [0.7, 0], heat: [0.8, 0.8], nosoft: true },
    // r4 (critic: "the stagger burst is a uniform starburst of straight needles"): no needle star;
    // electric sparks with streak length varied 0.4-1.6x (speed / shutter / size spread) and ~30 %
    // heavy molten sparks on gravity arcs; the branching bolts (Boss._bolts) carry the read
    { shape: 'ring', count: [1, 1], life: [0.22, 0.22], size: [2.5, 8], sizePow: 1.6, color0: [0.7, 1.5, 3.0], alpha: [0.13, 0], add: [1, 1], erode: [0.75, 0.75], scaleCount: false, nosoft: true },
    { shape: 'spark', count: [9, 12], life: [0.1, 0.32], speed: [8, 26], dirMode: 'sphere', size: [0.13, 0.04], sizeVar: 0.6, stretch: 0.012, color0: [4, 5.5, 8], color1: [0.7, 1.4, 3], heat: [1, 0.3], gravity: 18, drag: 2.6, collide: true, bounce: 0.35 },
    { shape: 'spark', count: [7, 9], life: [0.18, 0.5], speed: [16, 42], dirMode: 'sphere', size: [0.18, 0.05], sizeVar: 0.5, stretch: 0.018, color0: [4, 5.5, 8], color1: [0.7, 1.4, 3], heat: [1, 0.3], gravity: 22, drag: 1.8, collide: true, bounce: 0.35 },
    { shape: 'spark', count: [7, 9], life: [0.5, 0.95], speed: [9, 22], dirMode: 'hemi', size: [0.2, 0.07], sizeVar: 0.4, stretch: 0.04, color0: [5.4, 3.0, 1.1], color1: [1.4, 0.35, 0.06], heat: [1, 0.3], gravity: 34, drag: 0.6, collide: true, bounce: 0.35 },
    { shape: 'puff', count: [3, 4], life: [0.9, 1.5], speed: [2, 6], dirMode: 'up', cone: 60, size: [1.5, 5], sizePow: 2, color0: [0.18, 0.18, 0.19], alpha: [0.24, 0], fadeIn: 0.1, erode: [0.12, 0.7], drag: 2, rise: 1.5, turb: 1.4, lit: true, spin: [-1, 1] },
    { kind: 'distort', shape: 'ring', size: [2, 12], life: 0.3, strength: 0.45 },
    { kind: 'light', color: [0.5, 0.75, 1], intensity: 380, range: 30, dur: 0.26 },
  ],
  // r4: feet scraping the slab while a staggered rig slides (Boss._feedback): short molten sparks on
  // gravity arcs + a little grit (the generic impact_sparks ricochet needles read as a starburst)
  iw_skid: [
    { shape: 'spark', count: [3, 5], life: [0.15, 0.4], speed: [8, 22], dirMode: 'hemi', cone: 50, size: [0.13, 0.04], sizeVar: 0.5, stretch: 0.018, color0: [5, 2.6, 0.8], color1: [1.4, 0.3, 0.05], heat: [1, 0.3], gravity: 30, drag: 1.2, collide: true, bounce: 0.3 },
    { shape: 'chunk', count: [1, 2], life: [0.4, 0.7], speed: [4, 10], dirMode: 'hemi', size: [0.16, 0.12], color0: [0.2, 0.19, 0.17], variant: [0, 11], gravity: 30, collide: true, bounce: 0.3, spin: [-15, 15] },
  ],
  // ground shock under a staggered rig: a flat ring ON the slab (an ellipse from any chase angle,
  // never an edge-on band) + a low dust skirt. Spawn at feet height + 0.3 m.
  iw_ground_shock: [
    { shape: 'ring', count: [1, 1], life: [0.3, 0.3], size: [1.5, 6], sizePow: 1.5, color0: [0.75, 1.3, 2.4], alpha: [0.12, 0], add: [1, 1], orient: 'up', erode: [0.7, 0.7], scaleCount: false },
    { shape: 'puff', count: [6, 8], life: [0.7, 1.3], speed: [10, 20], dirMode: 'ring', size: [1.2, 3.6], sizePow: 1.6, color0: [0.42, 0.4, 0.37], alpha: [0.32, 0], fadeIn: 0.05, erode: [0.08, 0.66], drag: 3.2, rise: 0.6, turb: 1.2, lit: true, spin: [-1, 1], variant: [4, 7] },
  ],
  // stagger overload: the hot point where an arc grounds on the plating (one re-seed long)
  iw_arc_contact: [
    { shape: 'glow', count: [1, 1], life: [0.036, 0.036], size: [0.8, 0.8], color0: [1.8, 2.8, 5.5], alpha: [0.85, 0.4], nosoft: true },
    { shape: 'glow', count: [1, 1], life: [0.036, 0.036], size: [2.2, 2.2], color0: [0.35, 0.6, 1.4], alpha: [0.3, 0], nosoft: true },
  ],
  // rival-rig sensor seen from 35-150 m (Boss._eyeSprite: distance-scaled, min ~0.35 m)
  iw_boss_eye: [
    { shape: 'glow', count: [1, 1], life: [0.025, 0.025], size: [1, 1], color0: [6.5, 0.18, 0.12], alpha: [0.95, 0.95], nosoft: true },
    { shape: 'glow', count: [1, 1], life: [0.025, 0.025], size: [2.2, 1.1], color0: [1.2, 0.05, 0.03], alpha: [0.2, 0.2], nosoft: true },
  ],
  // BULWARK mantlet shrugging a round off: a short white-hot fan, no bloom core (reads as "no effect")
  hv_deflect: [
    { shape: 'spark', count: [4, 7], life: [0.12, 0.3], speed: [18, 46], dirMode: 'hemi', size: [0.16, 0.05], sizeVar: 0.5, stretch: 0.02, color0: [5, 4.4, 3.2], color1: [1.6, 0.8, 0.3], heat: [1, 0.4], gravity: 26, drag: 1.4, collide: true, bounce: 0.3 },
    { shape: 'puff', count: [1, 1], life: [0.25, 0.45], speed: [2, 5], dirMode: 'hemi', size: [0.5, 1.9], color0: [0.42, 0.4, 0.37], alpha: [0.3, 0], erode: [0.1, 0.7], drag: 3, lit: true },
  ],
  // weak point struck: molten spatter + steam out of the radiator cores
  hv_core_hit: [
    { shape: 'glow', count: [1, 1], life: [0.05, 0.07], size: [2.4, 1.2], color0: [5, 2.0, 0.5], alpha: [0.9, 0], heat: [1, 1], nosoft: true },
    { shape: 'spark', count: [8, 12], life: [0.3, 0.8], speed: [10, 34], dirMode: 'hemi', size: [0.26, 0.08], sizeVar: 0.6, stretch: 0.024, color0: [6, 2.8, 0.7], color1: [1.8, 0.35, 0.05], heat: [1, 0.3], gravity: 28, drag: 0.8, collide: true, bounce: 0.3 },
    { shape: 'puff', count: [2, 3], life: [0.5, 1.0], speed: [6, 14], dirMode: 'hemi', size: [0.7, 3.4], sizePow: 1.6, color0: [0.72, 0.7, 0.67], alpha: [0.42, 0], fadeIn: 0.04, erode: [0.05, 0.64], drag: 2.6, rise: 3, turb: 1.6, lit: true },
  ],
  // hydraulics / furnace steam (small, repeated)
  hv_steam: [
    { shape: 'puff', count: [1, 2], life: [0.6, 1.2], speed: [7, 14], dirMode: 'dir', cone: 14, size: [0.5, 3.0], sizePow: 1.5, color0: [0.66, 0.64, 0.61], alpha: [0.34, 0], fadeIn: 0.05, erode: [0.05, 0.64], drag: 2.4, rise: 2.6, turb: 1.4, lit: true, inherit: 0.5 },
  ],
  // white-hot furnace breath out of the opened mantlet
  hv_furnace: [
    { shape: 'spark', count: [1, 3], life: [0.4, 0.9], speed: [5, 16], dirMode: 'dir', cone: 40, jitter: 1.6, size: [0.18, 0.05], sizeVar: 0.5, stretch: 0.02, color0: [6, 2.8, 0.8], color1: [1.6, 0.3, 0.05], heat: [1, 0.3], gravity: 6, drag: 0.8, turb: 5 },
    { shape: 'puff', count: [1, 1], life: [0.5, 0.9], speed: [3, 7], dirMode: 'dir', cone: 26, jitter: 1.4, size: [1, 3.6], color0: [0.14, 0.12, 0.11], alpha: [0.28, 0], heat: [0.5, 0], coolPow: 2, erode: [0.1, 0.7], drag: 1.4, rise: 4, turb: 1.6, lit: true },
  ],
  // siege tube report: long tongue, side blast, thick white smoke that hangs over the roof
  hv_mortar_blast: [
    { shape: 'glow', count: [1, 1], life: [0.06, 0.08], size: [8, 4], color0: [5, 2.8, 1.0], alpha: [0.9, 0], heat: [1, 1], nosoft: true },
    { shape: 'fire', count: [4, 5], life: [0.24, 0.42], speed: [26, 52], dirMode: 'dir', cone: 9, size: [2, 5.4], color0: [0.1, 0.09, 0.08], alpha: [1, 0], heat: [1.15, 0.8], add: [0.7, 0.2], erode: [0.0, 0.5], drag: 4, nosoft: true },
    { shape: 'spark', count: [12, 16], life: [0.3, 0.8], speed: [30, 80], dirMode: 'dir', cone: 22, size: [0.24, 0.07], stretch: 0.022, color0: [6, 3.2, 1.0], color1: [1.6, 0.35, 0.05], heat: [1, 0.3], gravity: 24, drag: 1.2 },
    { shape: 'puff', count: [7, 9], life: [1.4, 2.6], speed: [8, 26], dirMode: 'dir', cone: 34, size: [1.6, 8.5], sizePow: 1.8, sizeVar: 0.4, color0: [0.52, 0.5, 0.47], alpha: [0.5, 0], fadeIn: 0.03, heat: [0.25, 0], coolPow: 4, erode: [0.03, 0.66], drag: 2.8, rise: 2, turb: 1.8, lit: true },
    { kind: 'light', color: [1, 0.6, 0.28], intensity: 420, range: 70, dur: 0.16 },
    { kind: 'shake', amount: 0.22, range: 120 },
  ],
  // a 90-ton foot or the whole front of the hull landing on the slab
  hv_slam: [
    { shape: 'puff', count: [18, 22], life: [0.9, 1.9], speed: [18, 40], dirMode: 'ring', size: [2, 7.5], sizePow: 1.8, sizeVar: 0.4, color0: [0.36, 0.33, 0.29], alpha: [0.42, 0], fadeIn: 0.04, erode: [0.08, 0.7], drag: 2.6, rise: 1.2, turb: 1.4, lit: true },
    { shape: 'spark', count: [16, 22], life: [0.3, 0.8], speed: [18, 50], dirMode: 'ring', size: [0.24, 0.07], stretch: 0.022, color0: [6, 3.0, 0.9], color1: [1.6, 0.35, 0.05], heat: [1, 0.3], gravity: 30, drag: 1, collide: true, bounce: 0.3 },
    { shape: 'chunk', count: [14, 18], life: [1.0, 1.9], speed: [12, 30], dirMode: 'hemi', size: [0.7, 0.55], sizeVar: 0.6, color0: [0.2, 0.19, 0.17], variant: [0, 11], gravity: 30, collide: true, bounce: 0.3, spin: [-10, 10] },
    { kind: 'chunks', count: 5, speed: [14, 28], size: [0.4, 1.0], hot: 0 },
    { kind: 'decal', size: [14, 17], life: 30, glow: 0.4, ground: 6 },
    { kind: 'distort', shape: 'ring', size: [4, 34], life: 0.5, strength: 0.5 },
    { kind: 'shake', amount: 0.75, range: 150 },
  ],
  // falling drone: oily smoke + cinders streaming off the wreck
  iw_wreck_smoke: [
    { shape: 'puff', count: [1, 1], life: [0.9, 1.6], speed: [0.5, 2], dirMode: 'sphere', size: [0.6, 2.6], sizePow: 1.8, color0: [0.07, 0.066, 0.064], alpha: [0.75, 0], fadeIn: 0.05, erode: [0.05, 0.64], drag: 1, rise: 1.5, turb: 1.4, lit: true, heat: [0.6, 0], coolPow: 5, spin: [-1.5, 1.5] },
    { shape: 'spark', count: [0, 1], life: [0.2, 0.4], speed: [4, 10], dirMode: 'sphere', size: [0.14, 0.05], stretch: 0.03, color0: [5, 2.2, 0.6], color1: [1.2, 0.25, 0.04], heat: [1, 0.3], gravity: 14 },
  ],
};

/** Telegraph sounds: [id, pitch, volume]. Ids are the existing synth ids (src/audio/audio.js). */
export const TELL_SFX = {
  mt: ['lock', 0.5, 0.8],
  drone: ['enemy_laser', 0.42, 0.7],
  relay: ['lock_switch', 0.45, 0.9],
  sniper: ['missile_lock', 0.55, 1],
  relay_call: ['objective_tick', 0.5, 1],
  boss_rifle: ['lock', 1.6, 0.35],
  boss_missiles: ['lock', 1.25, 1],
  boss_barrage: ['alarm', 1.6, 0.6],
  boss_blade: ['blade', 0.5, 1],
  boss_charge: ['ab_start', 1.15, 1],
  boss_abBlade: ['blade', 0.62, 1],
  boss_plunge: ['alarm', 0.85, 0.9],
  boss_fissure: ['alarm', 0.62, 1],
  boss_posture: ['lock_switch', 0.6, 1],
  heavy_mortar: ['alarm', 0.72, 0.9],
  heavy_sweep: ['lock', 0.62, 1],
  heavy_ram: ['alarm', 0.5, 1],
  heavy_stomp: ['lock_switch', 0.35, 1],
  heavy_swarm: ['missile_alert', 0.9, 0.9],
};

export function playTell(game, kind, pos) {
  const s = TELL_SFX[kind];
  if (!s) return;
  _sfxOpts.pos = pos; _sfxOpts.pitch = s[1]; _sfxOpts.volume = s[2];
  game.audio.play(s[0], _sfxOpts);
}
const _sfxOpts = { pos: null, pitch: 1, volume: 1 };

/** Register the AI effects on the live fx system (idempotent; the stub has no register()). */
export function registerAiFx(game) {
  const fx = game.fx;
  if (!fx || typeof fx.register !== 'function') return;
  for (const k in AI_FX) fx.register(k, AI_FX[k]);
}

// ------------------------------------------------------------------------------ weapons
// Enemy-only weapons (numbers: docs/AC6_BENCHMARK §3.6 a2). Tracer colours follow the
// palette: energy = white core / #7FD8FF rim, kinetic = #FFD27A-ish hot orange for enemies.
export const ENEMY_WEAPONS = {
  // CINDERHOUND right arm: laser rifle, 3-shot bursts
  boss_laser: {
    id: 'boss_laser', name: 'LR-3 SCORCHLINE', type: 'ballistic', damage: 76, impact: 80, directHitMul: 1.5,
    speed: 640, range: 460, spread: 0.55, auto: true, fireInterval: 0.9, burst: 3, burstInterval: 0.11,
    ammo: Infinity, projectile: 'energy', tracerColor: [2.2, 3.8, 7], tracerWidth: 0.6, tracerLength: 22,
    muzzleFx: 'muzzle_energy', muzzleScale: 1.5, impactFx: 'impact_energy', sound: 'enemy_laser', recoil: 0.4,
  },
  // CINDERHOUND phase-2 back unit: vertical missile barrage (8 cells)
  boss_barrage: {
    id: 'boss_barrage', name: 'VM-8 CINDERFALL', type: 'missile', damage: 170, impact: 140, splashRadius: 7, splashMul: 0.5,
    count: 8, launchInterval: 0.06, maxTargets: 1, speed: 45, maxSpeed: 200, accel: 340, turnRate: 3.4,   // r4: 2.7 -> 3.4 (0 hits)
    homingDelay: 0.45, life: 6, reloadTime: 6, ammo: Infinity, magSize: 8,
    projectile: 'missile', bodyColor: [0.26, 0.24, 0.23], glowColor: [7, 2.2, 0.9],
    muzzleFx: 'muzzle_missile', impactFx: 'explosion_small', trailFx: 'missile_trail', trailEvery: 0.05, trailStyle: 'missile', sound: 'missile_launch',
  },
  // CINDERHOUND shoulder pods (r4, critic: "boss missiles never connect: 0 hits over 6 salvos"):
  // the stock 'boss_missile' (turn 2.6 rad/s = a 77 m turning circle at 200 m/s) could not follow
  // a strafing rig at all. Tighter airframe (turn 3.9 rad/s), a slightly wider blast, 8 cells
  // fired as TWO 4-cell salvos (left pod, then the right pod 0.4 s later with a 25 deg fan, see
  // Boss._runAttack 'missiles'), so a single sidestep no longer shakes the whole volley.
  cinder_missile: {
    id: 'cinder_missile', name: 'SM-4 EMBERLINE', type: 'missile', damage: 135, impact: 150, splashRadius: 6.5, splashMul: 0.5,
    count: 4, launchInterval: 0.08, maxTargets: 1, speed: 70, maxSpeed: 215, accel: 460, turnRate: 3.9,
    homingDelay: 0.2, life: 4.5, reloadTime: 6, ammo: Infinity, magSize: 8,
    projectile: 'missile', bodyColor: [0.26, 0.24, 0.23], glowColor: [7, 2.2, 0.9],
    muzzleFx: 'muzzle_missile', impactFx: 'explosion_small', trailFx: 'missile_trail', trailEvery: 0.045, trailStep: 1.8, trailStyle: 'missile', sound: 'missile_launch',
  },
  // GNAT pulse gun (r4, critic: "GNATs fire 2 shots in the whole squad stage"): a 6-round burst
  // from the orbit every ~2.5 s, behind a 0.5 s laser-sight tell (DRONE_AI.fire)
  gnat_pulse: {
    id: 'gnat_pulse', name: 'GNAT PULSE', type: 'ballistic', damage: 34, impact: 16,
    speed: 190, range: 300, spread: 0.9, auto: true, fireInterval: 2.0, burst: 6, burstInterval: 0.085,
    ammo: Infinity, projectile: 'energy', tracerColor: [0.9, 2.8, 6], tracerWidth: 0.6, tracerLength: 5,
    muzzleFx: 'muzzle_energy', impactFx: 'impact_energy', sound: 'enemy_laser',
  },
  // PK-2 PICKET autocannon (r3, critic: "the squad lost its bite": 1 hit in 21 rounds). Same round
  // as the generic MT cannon but a tighter group (spread 1.0 deg) and slightly faster rounds; the
  // walker brackets the predicted point across the burst (MT.getAimPoint), so a steadily boosting
  // target is caught while a quick boost at the right moment still slips the burst.
  pk2_autocannon: {
    id: 'pk2_autocannon', name: 'PK-2 AUTOCANNON', type: 'ballistic', damage: 70, impact: 40,
    speed: 600, range: 380, spread: 1.0, auto: true, fireInterval: 2.6, burst: 5, burstInterval: 0.12,
    ammo: Infinity, projectile: 'bullet', tracerColor: [5, 1.5, 0.45], tracerWidth: 0.34, tracerLength: 12,
    muzzleFx: 'muzzle', impactFx: 'impact_sparks', impactScale: 0.9, sound: 'enemy_gun',
  },
  // BULWARK rotary guns (fired round by round along the barrels, Heavy._gun)
  heavy_rotary: {
    id: 'heavy_rotary', name: 'RC-6 GRINDER', type: 'ballistic', damage: 150, impact: 46,
    speed: 430, range: 360, spread: 0.7, auto: true, fireInterval: 0.09, burst: 1, burstInterval: 0.09,
    ammo: Infinity, projectile: 'bullet', tracerColor: [6, 1.9, 0.5], tracerWidth: 0.42, tracerLength: 13,
    muzzleFx: 'muzzle', muzzleScale: 1.7, impactFx: 'impact_sparks', impactScale: 1.1, sound: 'heavy_rotary',
  },
  // BULWARK phase 2: twelve cells popped off both shoulder boxes, steep climb, then a wide-turning dive
  heavy_missile: {
    id: 'heavy_missile', name: 'VM-12 HAILSTORM', type: 'missile', damage: 170, impact: 110, splashRadius: 6, splashMul: 0.5,
    count: 12, launchInterval: 0.075, maxTargets: 1, speed: 40, maxSpeed: 150, accel: 210, turnRate: 2.2,
    homingDelay: 0.55, life: 5.5, reloadTime: 1, ammo: Infinity, magSize: 12,
    projectile: 'missile', bodyColor: [0.26, 0.24, 0.23], glowColor: [7, 2.2, 0.9],
    muzzleFx: 'muzzle_missile', impactFx: 'explosion_small', trailFx: 'missile_trail', trailEvery: 0.05, trailStep: 2.2, trailStyle: 'missile', sound: 'missile_launch',
  },
  // BULWARK against a rig that hangs high: fewer, faster cells with a wide proximity burst. Terrain or a
  // quick boost across them shakes them off, drifting does not
  heavy_flak: {
    id: 'heavy_flak', name: 'VM-12 AIRBURST', type: 'missile', damage: 210, impact: 190, splashRadius: 11, splashMul: 0.8,
    count: 8, launchInterval: 0.11, maxTargets: 1, speed: 90, maxSpeed: 230, accel: 260, turnRate: 3.4,
    homingDelay: 0.3, life: 4, reloadTime: 1, ammo: Infinity, magSize: 8,
    projectile: 'missile', bodyColor: [0.26, 0.24, 0.23], glowColor: [7, 3.4, 1.4],
    muzzleFx: 'muzzle_missile', impactFx: 'explosion_small', trailFx: 'missile_trail', trailEvery: 0.05, trailStep: 2.2, trailStyle: 'missile', sound: 'missile_launch',
  },
  // relay suppressor: long, wide, walking burst (area denial, not precision)
  relay_suppressor: {
    id: 'relay_suppressor', name: 'RELAY SUPPRESSOR', type: 'ballistic', damage: 45, impact: 28,
    speed: 420, range: 360, spread: 2.2, auto: true, fireInterval: 4.2, burst: 14, burstInterval: 0.075,
    ammo: Infinity, projectile: 'bullet', tracerColor: [5, 1.6, 0.5], tracerWidth: 0.34, tracerLength: 12,
    muzzleFx: 'muzzle', impactFx: 'impact_sparks', impactScale: 0.8, sound: 'enemy_gun',
  },
};
// CINDERHOUND's blade: weapons.js boss_blade with less damage (it alone cost the competent bot half its armour);
// same id, so tells, hit logs and sounds do not change
ENEMY_WEAPONS.cinder_blade = { ...WEAPONS.boss_blade, damage: 800 };          // phase 1: a lesson
ENEMY_WEAPONS.cinder_blade_p2 = { ...WEAPONS.boss_blade, damage: 1000 };       // limiter released
for (const k in ENEMY_WEAPONS) if (!WEAPONS[k]) WEAPONS[k] = ENEMY_WEAPONS[k];

// ------------------------------------------------------------------------------ aiming
/**
 * Lead the target imperfectly: `vel` is the velocity the shooter PERCEIVES (smoothed), scaled
 * by `leadFactor` (< 1 under-leads). Two fixed-point iterations of the intercept time.
 */
export function leadAim(from, aimPt, vel, speed, leadFactor, out, acc = null, accK = 0) {
  out.copy(aimPt);
  if (!(speed > 0)) return out;
  let t = from.distanceTo(aimPt) / speed;
  for (let i = 0; i < 3; i++) {
    out.copy(aimPt).addScaledVector(vel, t * leadFactor);
    // second-order lead (r3): the perceived ACCELERATION too (a hop's gravity arc, a boost
    // ramping up), so an airborne / accelerating target is not always missed behind its curve
    if (acc && accK) out.addScaledVector(acc, 0.5 * t * t * accK);
    t = from.distanceTo(out) / speed;
  }
  if (t > 3) out.copy(aimPt).addScaledVector(vel, 3 * leadFactor);
  return out;
}

/** Attack tokens: at most `max[group]` holders at once (AAA "fair fire" pacing). */
export class Tokens {
  constructor(max) { this.max = max; this.used = {}; for (const k in max) this.used[k] = 0; }
  reset() { for (const k in this.used) this.used[k] = 0; }
  take(group) {
    if (!(group in this.max)) return true;
    if (this.used[group] >= this.max[group]) return false;
    this.used[group]++;
    return true;
  }
  give(group) { if (group in this.used && this.used[group] > 0) this.used[group]--; }
}

// ------------------------------------------------------------------------------ space queries
const _a = new THREE.Vector3(), _b = new THREE.Vector3();
const _cands = [];

/** True when a ground point is inside the arena (margin) and has `r` m of clearance up to 4 m. */
export function pointFree(physics, x, z, r = 4, margin = 18) {
  const B = physics.bounds;
  if (x < B.minX + margin || x > B.maxX - margin || z < B.minZ + margin || z > B.maxZ - margin) return false;
  const gy = physics.groundHeight(x, z);
  return physics.queryBox(x - r, gy + 0.6, z - r, x + r, gy + 4, z + r, _cands) === 0;
}

/** Line of sight from ground point (x,z) at height h to world point p. */
export function losFrom(physics, x, z, h, p) {
  _a.set(x, physics.groundHeight(x, z) + h, z);
  return physics.lineOfSight(_a, p);
}

/** Line of sight between two ground points at height h (a crude "walkable straight" test). */
export function pathClear(physics, ax, az, bx, bz, h = 2.2) {
  _a.set(ax, physics.groundHeight(ax, az) + h, az);
  _b.set(bx, physics.groundHeight(bx, bz) + h, bz);
  return physics.lineOfSight(_a, _b);
}

/** Shortest signed angle. */
export function wrapAngle(a) { return Math.atan2(Math.sin(a), Math.cos(a)); }

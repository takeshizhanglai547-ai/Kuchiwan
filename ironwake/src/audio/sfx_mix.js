// src/audio/sfx_mix.js — mix data for the RENDERED sound effects (owner: audio designer).
//
// The samples (assets/audio/sfx, built by build_sfx.py, listed in sfx_table.js) replace the live
// synth of sfx.js id by id. sfx.js keeps the voice metadata (bus, distance, priority, duck) and
// the synth recipe that plays while a sample is missing. This file adds what only exists as a sample:
//   EXT       metadata of the new ids; `alt` = [existing id, pitch, volume] played when the sample is absent
//   LOUD      target loudness (max momentary LUFS at the source, before the bus). The gain follows from
//             the measured loudness in sfx_table.js, so re-rendering a sound never moves the mix
//   FAR       distance layers: past `from` m the near sample hands over to a far one (equal power)
//   MOOD_AMB  ambience bed per env mood: [loop id, level dB], plus how much synth ambience stays under it
import { SFX } from './sfx.js';
import { SFX_TABLE } from './sfx_table.js';

const TWO_D = { spatial: false, stereo: true, pv: 0, vv: 0 };
export const EXT = {
  // 2D stereo canyon answers for the player's own weapons
  rifle_tail: { ...TWO_D, bus: 'sfx', prio: 3, max: 1, gap: 0.5, pv: 40, vv: 1, dur: 2.6 },
  cannon_tail: { ...TWO_D, bus: 'impact', prio: 7, max: 2, gap: 0.5, pv: 30, dur: 4.6 },
  // far layers
  enemy_gun_far: { bus: 'sfx', ref: 60, send: 0.3, prio: 2, max: 4, gap: 0.05, pv: 90, vv: 2, dur: 1.5 },
  explosion_far: { bus: 'impact', ref: 90, send: 0.3, prio: 6, max: 3, gap: 0.08, pv: 120, vv: 1.5, delay: true, dur: 3.4 },
  // weather / world
  thunder_near: { ...TWO_D, bus: 'impact', prio: 7, max: 1, gap: 0.6, pv: 80, vv: 1, duck: [0.62, 0.5, 1.6], dur: 4.6, alt: ['explosion_large', 0.55, 0.7] },
  thunder_far: { ...TWO_D, bus: 'sfx', prio: 4, max: 2, gap: 0.6, pv: 120, vv: 2, dur: 5.4, alt: ['explosion_large', 0.42, 0.25] },
  slag_warn: { bus: 'sfx', ref: 30, send: 0.25, prio: 8, max: 3, gap: 0.1, pv: 0, vv: 0, dur: 1.5, alt: ['boost_ignite', 0.5, 1] },
  slag_erupt: { bus: 'impact', ref: 34, send: 0.35, prio: 8, max: 3, gap: 0.1, pv: 80, vv: 1, duck: [0.55, 0.2, 0.8], dur: 2.7, alt: ['explosion_large', 1.25, 0.7] },
  power_down: { ...TWO_D, bus: 'impact', prio: 8, max: 1, gap: 1, duck: [0.5, 0.9, 1.4], dur: 3.4, alt: ['en_depleted', 0.55, 1] },
  steel_collapse: { bus: 'impact', ref: 45, send: 0.4, prio: 7, max: 2, gap: 0.4, pv: 60, vv: 1, duck: [0.6, 0.6, 1], dur: 4.4, alt: ['stagger', 0.6, 1] },
  // HV-9 BULWARK
  heavy_intro: { ...TWO_D, bus: 'stinger', prio: 10, max: 1, gap: 4, send: 0.2, duck: [0.35, 2.2, 1.4], dur: 4.8, alt: ['boss_stinger', 0.8, 1] },
  heavy_stomp: { bus: 'impact', ref: 38, send: 0.35, prio: 7, max: 4, gap: 0.12, pv: 60, vv: 1, duck: [0.72, 0.08, 0.4], dur: 2, alt: ['land', 0.62, 1] },
  mortar_launch: { bus: 'impact', ref: 40, send: 0.4, prio: 7, max: 4, gap: 0.05, pv: 60, vv: 1, duck: [0.6, 0.15, 0.6], delay: true, dur: 2.1, alt: ['cannon', 0.8, 0.8] },
  mortar_whistle: { bus: 'sfx', ref: 40, send: 0.3, prio: 8, max: 3, gap: 0.06, pv: 90, vv: 1, dur: 1.7, alt: ['whiz', 0.4, 1] },
  shield_break: { bus: 'impact', ref: 55, send: 0.4, prio: 10, max: 1, gap: 0.6, pv: 0, vv: 0, duck: [0.3, 0.5, 1.2], dur: 2.8, alt: ['explosion_large', 1.4, 1] },
  heavy_ram: { bus: 'impact', ref: 38, send: 0.35, prio: 9, max: 2, gap: 0.3, pv: 50, vv: 1, duck: [0.42, 0.25, 0.9], dur: 2.2, alt: ['stagger', 0.7, 1] },
  heavy_rotary: { bus: 'sfx', ref: 34, send: 0.28, prio: 5, max: 8, gap: 0.035, pv: 50, vv: 1.2, dur: 0.42, alt: ['enemy_gun', 0.72, 1] },
  rotary_tail: { bus: 'sfx', ref: 40, send: 0.3, prio: 3, max: 1, gap: 0.4, pv: 40, vv: 1, dur: 2.2 },
  heavy_death: { ...TWO_D, bus: 'impact', prio: 10, max: 1, gap: 4, duck: [0.2, 4.4, 2.2], dur: 8.2, alt: ['explosion_large', 0.6, 1] },
  boss_death: { ...TWO_D, bus: 'impact', prio: 10, max: 1, gap: 4, duck: [0.2, 1.8, 2], dur: 5.6, alt: ['explosion_large', 0.75, 1] },
  // mission
  act_title: { ...TWO_D, bus: 'stinger', prio: 10, max: 1, gap: 2, send: 0.15, duck: [0.55, 0.9, 1.4], dur: 5.2, alt: ['stage_stinger', 1, 1] },
  act_title_g: { ...TWO_D, bus: 'stinger', prio: 10, max: 1, gap: 2, send: 0.15, duck: [0.55, 0.9, 1.4], dur: 5.2, alt: ['stage_stinger', 1.33, 1] }, // same hit on G (act 2)
  checkpoint: { ...TWO_D, bus: 'ui', prio: 6, max: 1, gap: 1, dur: 1.9, alt: ['objective', 1.25, 0.6] },
  // loops (E.loop / beds)
  siren: { bus: 'amb', prio: 3 }, heavy_engine: { bus: 'sfx', ref: 30, prio: 3 },
  amb_dusk: { bus: 'amb' }, amb_storm: { bus: 'amb' }, amb_night: { bus: 'amb' }, amb_furnace: { bus: 'amb' },
};
export const metaOf = (id) => SFX[id] || EXT[id] || null;

/** Loudness ranking, loudest first. The cannon and the big blasts own the top; a rifle round sits
 *  ~7 dB under them, incoming fire ~3 dB under the rifle, UI ticks are quiet but alone in their band. */
export const LOUD = {
  heavy_death: -14.5, explosion_large: -15, boss_death: -15, cannon: -15, shield_break: -15.5, act_title: -16, act_title_g: -16, boss_stinger: -16,
  heavy_ram: -16, blade_hit: -16.5, heavy_intro: -16.5, mortar_launch: -17, heavy_stomp: -17, slag_erupt: -17, steel_collapse: -18, thunder_near: -18,
  mission_complete: -18, mission_failed: -18, ab_start: -18, qb: -18.5, cannon_tail: -19, blade: -19, stagger: -18.5, explosion_small: -19, power_down: -18.5,
  land: -20.5, explosion_far: -20, rifle: -21.5, jump: -22.5, damage_taken: -21, missile_launch: -21.5, slag_warn: -20, mortar_whistle: -20.5,
  heavy_rotary: -23, enemy_gun: -24.5, enemy_laser: -24.5, enemy_gun_far: -25, rotary_tail: -25, rifle_tail: -26, boost_ignite: -24.5,
  footstep: -24.5, footstep_steel: -24, impact_metal: -26, impact_ground: -27, ricochet: -27.5, whiz: -26, reload: -27.5, thunder_far: -25, distant_clang: -25,
  alarm: -23, missile_alert: -22, ap_warning: -25, en_depleted: -22.5, repair: -23.5, objective: -24, kill_confirm: -27.5, lock: -29, lock_switch: -31, missile_lock: -31,
  hit_confirm: -34, objective_tick: -31, checkpoint: -24, ui_confirm: -27, ui_select: -40, radio_open: -31, radio_close: -31,
  siren: -19, heavy_engine: -26, amb_dusk: -20, amb_storm: -16.5, amb_night: -22, amb_furnace: -18.5,
};
const GAIN = {};
/** Playback gain of a rendered sample (falls back to the synth's mix gain for unlisted ids). */
export function sampleGain(id) {
  if (GAIN[id] === undefined) {
    const T = SFX_TABLE[id], D = metaOf(id);
    GAIN[id] = T && LOUD[id] !== undefined ? Math.min(1.25, Math.pow(10, (LOUD[id] - T.lufs) / 20)) : (D && D.gain) || 0.7;
  }
  return GAIN[id];
}

export const FAR = {
  explosion_large: { id: 'explosion_far', from: 110, to: 260, vol: 1, pitch: 1 },
  explosion_small: { id: 'explosion_far', from: 120, to: 240, vol: 0.5, pitch: 1.35 },
  mortar_launch: { id: 'explosion_far', from: 130, to: 260, vol: 0.6, pitch: 1.2 },
  enemy_gun: { id: 'enemy_gun_far', from: 90, to: 210, vol: 1, pitch: 1 },
  heavy_rotary: { id: 'enemy_gun_far', from: 110, to: 240, vol: 0.9, pitch: 0.8 },
};

export const MOOD_AMB = {
  dusk: { loop: 'amb_dusk', synth: 0.25 },
  storm: { loop: 'amb_storm', synth: 0 },
  night: { loop: 'amb_night', synth: 0.15 },
  furnace: { loop: 'amb_furnace', synth: 0.1 },
};

/** Decode order: what the player hears first; everything not listed follows in table order. */
export const DECODE_FIRST = ['ui_confirm', 'ui_select', 'rifle', 'qb', 'boost_ignite', 'boost_loop', 'ab_loop', 'footstep', 'land', 'jump', 'enemy_gun',
  'hit_confirm', 'impact_metal', 'impact_ground', 'explosion_small', 'missile_launch', 'cannon', 'cannon_tail', 'explosion_large', 'act_title', 'act_title_g', 'whiz', 'rifle_tail'];
/** Long mood beds are decoded on demand and dropped afterwards (decoded-audio memory budget). */
export const LAZY = new Set(Object.values(MOOD_AMB).map((m) => m.loop));

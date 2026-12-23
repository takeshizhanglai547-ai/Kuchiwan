// src/audio/sfx_mix.js — mix data for the RENDERED sound effects (owner: audio designer).
//
// The samples (assets/audio/sfx, built by build_sfx.py, listed in sfx_table.js) replace the live
// synth of sfx.js id by id. sfx.js keeps the voice metadata (bus, distance, priority, duck) and
// the synth recipe that plays while a sample is missing. This file adds what only exists as a sample:
//   EXT       metadata of the new ids; `alt` = [existing id, pitch, volume] played when the sample is absent
//   LOUD      target loudness (max momentary LUFS at the source, before the bus). The gain follows from
//             the measured loudness in sfx_table.js, so re-rendering a sound never moves the mix
//   FAR       distance layers: past `from` m the near sample hands over to a far one (equal power)
//   META      corrections of sfx.js metadata (distances for the chase camera)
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
  boss_death: { ...TWO_D, bus: 'impact', prio: 10, max: 1, gap: 4, duck: [0.2, 0.6, 0.6], dur: 5.6, alt: ['explosion_large', 0.75, 1] },
  // mission
  act_title: { ...TWO_D, bus: 'stinger', prio: 10, max: 1, gap: 2, send: 0.15, duck: [0.55, 0.9, 1.4], dur: 5.2, alt: ['stage_stinger', 1, 1] },
  act_title_g: { ...TWO_D, bus: 'stinger', prio: 10, max: 1, gap: 2, send: 0.15, duck: [0.55, 0.9, 1.4], dur: 5.2, alt: ['stage_stinger', 1.33, 1] }, // same hit on G (act 2)
  checkpoint: { ...TWO_D, bus: 'ui', prio: 6, max: 1, gap: 1, dur: 1.9, alt: ['objective', 1.25, 0.6] },
  // loops (E.loop / beds)
  siren: { bus: 'amb', prio: 3 }, heavy_engine: { bus: 'sfx', ref: 30, prio: 3 },
  amb_dusk: { bus: 'amb' }, amb_storm: { bus: 'amb' }, amb_night: { bus: 'amb' }, amb_furnace: { bus: 'amb' },
};
/** Enemy telegraphs: one voice per attack class, in space, audible across the pier (gentle curve), never on the UI bus. */
const tell = (o) => ({ bus: 'sfx', ref: 70, send: 0.18, prio: 8, max: 3, gap: 0.06, pv: 25, vv: 0.5, dur: 1, ...o });
Object.assign(EXT, {
  tell_walker: tell({ max: 3, ref: 60, prio: 7, pv: 60, alt: ['lock', 0.5, 0.8] }), tell_sniper: tell({ ref: 95, max: 2, alt: ['missile_lock', 0.55, 1] }),
  tell_leader: tell({ ref: 80, alt: ['blade', 0.5, 1] }), tell_drone: tell({ max: 3, prio: 6, ref: 50, pv: 60, alt: ['enemy_laser', 0.42, 0.7] }),
  tell_relay: tell({ alt: ['lock_switch', 0.45, 0.9] }), tell_call: tell({ ref: 90, max: 1, alt: ['objective_tick', 0.5, 1] }),
  tell_rifle: tell({ max: 2, alt: ['lock', 1.6, 0.35] }), tell_missiles: tell({ alt: ['lock', 1.25, 1] }), tell_blade: tell({ prio: 9, ref: 80, alt: ['blade', 0.5, 1] }),
  tell_drop: tell({ prio: 9, ref: 90, alt: ['ab_start', 1.15, 1] }), tell_fissure: tell({ prio: 9, ref: 80, alt: ['ab_start', 0.8, 1] }),
  tell_mortar: tell({ ref: 90, max: 2, alt: ['reload', 0.6, 1] }), tell_sweep: tell({ ref: 80, max: 1, alt: ['ab_start', 0.8, 0.7] }),
  tell_ram: tell({ prio: 9, ref: 95, max: 1, alt: ['stagger', 0.6, 0.8] }), tell_stomp: tell({ ref: 60, max: 2, alt: ['stagger', 0.8, 0.6] }),
  // what a round did: eaten by a shield, gone into a weak spot
  shield_hit: { bus: 'sfx', ref: 40, send: 0.15, prio: 5, max: 3, gap: 0.05, pv: 90, vv: 1.5, dur: 0.45, alt: ['impact_metal', 0.6, 1] },
  weak_hit: { bus: 'sfx', ref: 45, send: 0.2, prio: 6, max: 3, gap: 0.06, pv: 80, vv: 1, dur: 0.75, alt: ['impact_metal', 0.85, 1.2] },
  // deaths
  walker_down: { bus: 'impact', ref: 45, send: 0.3, prio: 7, max: 3, gap: 0.08, pv: 80, vv: 1, dur: 1.7, alt: ['stagger', 1, 0.6] },
  drone_down: { bus: 'sfx', ref: 45, send: 0.25, prio: 6, max: 3, gap: 0.05, pv: 120, vv: 1, dur: 1.1, alt: ['ricochet', 0.6, 1] },
  relay_down: { bus: 'impact', ref: 70, send: 0.35, prio: 8, max: 2, gap: 0.3, pv: 0, vv: 0, duck: [0.5, 0.4, 0.9], dur: 2.2, alt: ['stagger', 0.8, 1] },
  barrier_down: { bus: 'impact', ref: 70, send: 0.35, prio: 9, max: 2, gap: 0.2, pv: 0, vv: 0, duck: [0.62, 0.15, 0.5], dur: 1.3, alt: ['stagger', 1.2, 1] },
  player_down: { ...TWO_D, bus: 'impact', prio: 10, max: 1, gap: 3, duck: [0.12, 3.2, 1.5], dur: 4.2, alt: ['explosion_large', 0.8, 1] },
  // your own machine
  dry_fire: { ...TWO_D, bus: 'ui', prio: 5, max: 1, gap: 0.22, dur: 0.22, alt: ['lock_switch', 0.6, 1] },
  en_low: { ...TWO_D, bus: 'ui', prio: 5, max: 1, gap: 0.4, dur: 0.24, alt: ['lock_switch', 0.7, 1] },
  resupply: { ...TWO_D, bus: 'ui', prio: 6, max: 1, gap: 1, dur: 1.7, alt: ['repair', 1, 1] },
  melt_loop: { bus: 'sfx', prio: 6 },
  // score impacts
  cut_hit: { ...TWO_D, bus: 'stinger', prio: 9, max: 1, gap: 1, send: 0.1, dur: 2.8, alt: ['stage_stinger', 1, 0.6] },
  limiter: { ...TWO_D, bus: 'stinger', prio: 10, max: 1, gap: 3, duck: [0.3, 1.2, 0.3], dur: 3.4, alt: ['boss_stinger', 1.1, 1] },
});
/** Mix-side corrections of the synth metadata, for the camera that hangs 37 m behind the rig. */
export const META = { whiz: { ref: 44, prio: 6 }, impact_metal: { ref: 24 }, impact_ground: { ref: 22, max: 3 }, ricochet: { ref: 24 } };
export const metaOf = (id) => SFX[id] || EXT[id] || null;

/** Loudness ranking, loudest first. The cannon and the big blasts own the top; a rifle round sits
 *  ~7 dB under them, incoming fire ~3 dB under the rifle, UI ticks are quiet but alone in their band. */
export const LOUD = {
  heavy_death: -14.5, explosion_large: -15, boss_death: -15, cannon: -15, shield_break: -15.5, act_title: -16, act_title_g: -16, boss_stinger: -16,
  heavy_ram: -16, blade_hit: -16.5, heavy_intro: -16.5, mortar_launch: -17, heavy_stomp: -17, slag_erupt: -17, steel_collapse: -18, thunder_near: -18,
  mission_complete: -18, mission_failed: -18, ab_start: -18, qb: -18.5, cannon_tail: -19, blade: -19, stagger: -18.5, explosion_small: -20.5, power_down: -18.5,
  land: -20.5, explosion_far: -23, rifle: -22, jump: -22.5, damage_taken: -21, missile_launch: -21.5, slag_warn: -20, mortar_whistle: -20.5,
  heavy_rotary: -23, enemy_gun: -25.5, enemy_laser: -25.5, enemy_gun_far: -28, rotary_tail: -26, rifle_tail: -28, boost_ignite: -24.5,
  footstep: -24.5, footstep_steel: -24, impact_metal: -29, impact_ground: -31, ricochet: -31, whiz: -26, reload: -27.5, thunder_far: -25, distant_clang: -25,
  alarm: -23, missile_alert: -22, ap_warning: -25, en_depleted: -22.5, repair: -23.5, objective: -24, kill_confirm: -27.5, lock: -29, lock_switch: -31, missile_lock: -31,
  hit_confirm: -34, objective_tick: -31, checkpoint: -24, ui_confirm: -27, ui_select: -40, radio_open: -31, radio_close: -31,
  tell_walker: -23, tell_sniper: -20, tell_leader: -18.5, tell_drone: -24, tell_relay: -20.5, tell_call: -21, tell_rifle: -23.5, tell_missiles: -20, tell_blade: -18.5,
  tell_drop: -18.5, tell_fissure: -18.5, tell_mortar: -19.5, tell_sweep: -19.5, tell_ram: -17, tell_stomp: -19.5,
  shield_hit: -25, weak_hit: -23.5, walker_down: -20.5, drone_down: -23.5, relay_down: -17, barrier_down: -17, player_down: -14.5,
  dry_fire: -29, en_low: -31, resupply: -22, melt_loop: -23, cut_hit: -16.5, limiter: -14.5,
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
  'hit_confirm', 'impact_metal', 'impact_ground', 'explosion_small', 'missile_launch', 'cannon', 'cannon_tail', 'explosion_large', 'act_title', 'act_title_g', 'whiz', 'rifle_tail',
  'tell_walker', 'tell_sniper', 'tell_leader', 'shield_hit', 'weak_hit', 'walker_down', 'drone_down', 'cut_hit', 'explosion_far', 'enemy_gun_far'];
/** Long mood beds are decoded on demand and dropped afterwards (decoded-audio memory budget). */
export const LAZY = new Set(Object.values(MOOD_AMB).map((m) => m.loop));
for (const id in META) if (SFX[id]) Object.assign(SFX[id], META[id]);

// src/player/rigs.js — the playable rigs, as data (owner: rig selection lane).
//
//   RIGS[id]            'nightjar' (default) | 'ironwake' | 'caracal'
//   rigId(v)            any spelling (URL, save) -> a valid id, or `fallback`
//   rigMove(id)         MechMotor config: MOVE itself for ironwake, a frozen variant otherwise
//   rigLoadout(id)      {R, L, LB, RB} weapon defs for weapons.js Loadout
//   rigBars(id)         numbers + 0..1 fractions for the comparison bars of the rig select screen
// Everything a rig changes is listed here; sizes are NOT: camera height, aim height and the hit capsule follow
// the model (fit.js). Names, roles and descriptions in both languages: src/ui/text.js RIG_TEXT.
//
// RIG-07 is the reference: its entry repeats today's numbers and resolves to the very same MOVE / WEAPONS
// objects, so a RIG-07 run is step-for-step what it was before rigs existed (tests/rigs.test.mjs).
// A weapon variant keeps the ID of its class (rifle_ar, cannon_heavy ...): sounds, effects, ammo cost and the
// enemies' armour rules key on it; only `name` and the numbers listed differ.
import { MOVE, AIM } from './tuning.js';
import { WEAPONS } from '../weapons/weapons.js';

export const DEFAULT_RIG = 'nightjar';
/** Staged captures and tests without ?rig= keep the reference rig (their baselines were taken with it). */
export const TEST_RIG = 'ironwake';

const BASE = {
  repairKits: 3, repairAmount: 0.38,       // share of the rig's OWN maximum AP
  radius: MOVE.radius,                     // m, collision capsule (its height follows the model, fit.js)
  missileLockTime: AIM.missileLockTime,
  move: null, weapons: {}, shield: null,
};

export const RIGS = {
  nightjar: {
    ...BASE, id: 'nightjar', code: 'RIG-13', name: 'NIGHTJAR', asset: 'mech_nightjar', color: '#e0342b',
    ap: 8500,
    acs: { max: 1550, decayDelay: 0.45, decayRate: 0.46, staggerTime: 1.15 },
    missileLockTime: 0.42,
    // ground and boost speed +11 %; the quick boost comes round sooner and costs a little less
    move: {
      walkSpeed: 22.2, boostSpeed: 94.4, boostAccel: 380, airSpeed: 83.3, airAccel: 156,
      qbSpeed: 112, qbCooldown: 0.46, qbEnCost: 15.5, abSpeed: 141, abLaunchSpeed: 118, abIgnition: 0.52, lungeSpeed: 130, turnRate: 13.5,
    },
    weapons: {
      R: { name: 'RF-31 QUILL' },
      L: { name: 'PB-9 SHRIKE', windup: 0.08, cooldown: 2.1 },
      LB: { name: 'ML-3 VESPER' },
      RB: { name: 'HC-41 LONGNIGHT' },
    },
  },
  ironwake: {
    ...BASE, id: 'ironwake', code: 'RIG-07', name: 'IRONWAKE', asset: 'mech_player', color: '#ff8a24',
    ap: 10000,
    acs: { max: 1700, decayDelay: 0.5, decayRate: 0.42, staggerTime: 1.2 },
  },
  caracal: {
    ...BASE, id: 'caracal', code: 'RIG-21', name: 'CARACAL', asset: 'mech_caracal', color: '#d9b06a',
    ap: 12500, radius: 2.8,
    acs: { max: 2300, decayDelay: 0.45, decayRate: 0.46, staggerTime: 1.1 },
    move: {
      walkSpeed: 18, boostSpeed: 76.5, boostTau: 0.15, airSpeed: 67.5,
      qbSpeed: 98, qbCooldown: 0.6, abSpeed: 119, abLaunchSpeed: 102, turnRate: 11,
    },
    weapons: {
      R: { name: 'RF-21 DUNEHAMMER' },
      L: { name: 'PB-7 GATECUTTER' },
      LB: { name: 'DR-6 CISTERN' },
      RB: { name: 'HZ-105 STUMP', damage: 1540, impact: 1650 },
    },
    // gate shield on the left arm: up whenever no weapon has fired for `lower` s and the rig is not staggered.
    // Hits from the front `arc` (half angle, deg, around the rig's heading) lose `damage` of their AP damage
    // and `impact` of their stagger. Floor hazards and hits from inside the rig's own footprint ignore it.
    shield: { name: 'GP-3 GATEKEEPER', arc: 60, damage: 0.35, impact: 0.5, lower: 0.7 },
  },
};
export const RIG_IDS = Object.keys(RIGS);

export const fullName = (r) => `${r.code} ${r.name}`;

/** 'NIGHTJAR', 'rig-13', '13', 'nightjar' -> 'nightjar'; anything unknown -> fallback. */
export function rigId(v, fallback = DEFAULT_RIG) {
  const k = String(v ?? '').trim().toLowerCase();
  if (!k) return fallback;
  if (Object.hasOwn(RIGS, k)) return k;
  for (const id of RIG_IDS) { const c = RIGS[id].code.toLowerCase(); if (k === c || `rig-${k}` === c || `rig-0${k}` === c) return id; }
  return fallback;
}

const moves = {}, kits = {};
export function rigMove(id) {
  const r = RIGS[id];
  if (!r.move && r.radius === MOVE.radius) return MOVE;
  return moves[id] || (moves[id] = Object.freeze({ ...MOVE, ...r.move, radius: r.radius, en: MOVE.en }));
}
export const SLOT_BASE = { R: 'rifle_ar', L: 'blade_pulse', LB: 'missile_pod', RB: 'cannon_heavy' };
export function rigLoadout(id) {
  if (kits[id]) return kits[id];
  const out = {}, W = RIGS[id].weapons;
  for (const s in SLOT_BASE) out[s] = W[s] ? Object.freeze({ ...WEAPONS[SLOT_BASE[s]], ...W[s] }) : WEAPONS[SLOT_BASE[s]];
  return (kits[id] = out);
}

/**
 * Comparison bars. `v` = the number shown, `k` = 0..1 of the bar, `base` = the same for RIG-07 (tick mark).
 * Every number is computed from the tables above: nothing on the select screen can drift from the game.
 */
const STATS = [
  ['armor', (r) => r.ap, 4000, 13500, 'AP'],
  ['speed', (r, m) => m.boostSpeed * 3.6, 180, 360, 'km/h'],
  ['evasion', (r, m) => 60 / m.qbCooldown, 60, 140, '/min'],                       // quick boosts per minute (cooldown)
  ['stability', (r) => r.acs.max, 900, 2500, ''],                                  // impact a rig takes before it staggers
  ['power', (r, m, w) => dps(w), 0, 0, ''],
];
/** Sustained damage per second of all four weapons, reloads included, before stagger bonuses. */
function dps(w) {
  const R = w.R, mag = R.magSize * R.fireInterval + R.reloadTime;
  return R.magSize * R.damage / mag + w.L.damage / (w.L.cooldown + w.L.windup + w.L.lungeTime + 0.35) +
    w.LB.damage * w.LB.count / w.LB.reloadTime + w.RB.damage / w.RB.reloadTime;
}
export function rigBars(id) {
  const ref = 'ironwake', of = (k, f) => f(RIGS[k], rigMove(k), rigLoadout(k));
  return STATS.map(([key, f, lo, hi, unit]) => {
    const a = lo || of(ref, f) * 0.62, b = hi || of(ref, f) * 1.18, n = (v) => Math.max(0.04, Math.min(1, (v - a) / (b - a)));
    const v = of(id, f), v0 = of(ref, f);
    return { key, v: Math.round(v), unit, k: n(v), base: n(v0), diff: Math.round((v / v0 - 1) * 100) };
  });
}

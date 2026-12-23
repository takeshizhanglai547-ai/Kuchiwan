// src/game/missionLogic.js — the mission's objective state machine + rank. Pure (no DOM /
// three.js); unit-tested in tests/mission.test.mjs. Owner: stage / mission lane.
//
// "OPERATION IRONWAKE" — Halvard Deep Foundry, Pier 7: one arena, FOUR ACTS (docs/OVERHAUL.md §2):
//   mt_squad  SLACK TIDE   kill 5 'mt'      relays  BLACKOUT     kill 3 'turret'
//   heavy     BULWARK      kill 1 'heavy'   boss    CINDERHOUND  kill 1 'boss' -> MISSION COMPLETE
//   Player AP 0 -> MISSION FAILED ('destroyed'); time limit -> FAILED ('timeout').
// Compare acts by `def.id`, never by number. What spawns when: encounters.js.
//
// CHECKPOINT: snapshot() at an act start keeps the run's books (time, damage, kits, shots);
// restore(snap) resumes there and counts the use, which caps the rank (CHECKPOINT_RANK_CAP).

/** def = {id, act, title, jp, objective, objectiveJp, mood, target, count}; title/jp = objective line. */
export const STAGES = [
  {
    id: 'mt_squad', act: 'SLACK TIDE', actJp: '凪', mood: 'dusk', target: 'mt', count: 5,
    title: 'DESTROY THE PICKET SQUAD', jp: 'ピケット部隊を撃破せよ',
    objective: 'DESTROY THE PICKET SQUAD', objectiveJp: 'ピケット部隊を撃破せよ',
  },
  {
    id: 'relays', act: 'BLACKOUT', actJp: '灯火管制', mood: 'storm', target: 'turret', count: 3,
    title: 'DESTROY RELAY GENERATORS', jp: '中継ジェネレーターを破壊せよ',
    objective: 'DESTROY RELAY GENERATORS', objectiveJp: '中継ジェネレーターを破壊せよ',
  },
  {
    id: 'heavy', act: 'BULWARK', actJp: '城塞', mood: 'night', target: 'heavy', count: 1,
    title: 'DESTROY SIEGE WALKER "BULWARK"', jp: '攻城機「バルワーク」を撃破せよ',
    objective: 'DESTROY SIEGE WALKER "BULWARK"', objectiveJp: '攻城機「バルワーク」を撃破せよ',
  },
  {
    id: 'boss', act: 'CINDERHOUND', actJp: '燼の猟犬', mood: 'furnace', target: 'boss', count: 1,
    title: 'DESTROY RIVAL RIG "CINDERHOUND"', jp: '敵リグ「シンダーハウンド」を撃破せよ',
    objective: 'DESTROY RIVAL RIG "CINDERHOUND"', objectiveJp: '敵リグ「シンダーハウンド」を撃破せよ',
  },
];

export const PAR_TIME = 420, TIME_LIMIT = 1200;

/** Index of an act by id (or pass a number through). -1 = unknown. */
export function stageIndex(idOrIndex, stages = STAGES) {
  return typeof idOrIndex === 'number' ? idOrIndex : stages.findIndex((s) => s.id === idOrIndex);
}

/** Radio cue (src/ui/radio.js key) for an objective progress event, or null. */
export function radioCueForProgress(ev) {
  if (!ev || ev.type !== 'progress') return null;
  if (ev.id === 'mt_squad' && ev.progress === 3) return 'mt_half';
  if (ev.id === 'relays') return ev.progress === ev.count - 1 ? 'relay_last' : ev.progress === 1 ? 'relay_first' : null;
  return null;
}

export const RANK_TABLE = [['S', 85], ['A', 70], ['B', 55], ['C', 40], ['D', 0]];
/** Best rank a run can earn after RETRY FROM CHECKPOINT. */
export const CHECKPOINT_RANK_CAP = 'A';
/** Damage (x max AP) at which the damage score reaches 0: four acts, not three. */
const DAMAGE_ZERO = 2;
/**
 * Each act is marked on its own (a hard last act no longer eats the credit of three clean ones):
 *   par    share of the par time       zero   damage at which the act's 40 damage points are gone
 */
export const ACT_MARKS = {
  mt_squad: { par: 0.18, zero: 4000 }, relays: { par: 0.27, zero: 7000 },
  heavy: { par: 0.25, zero: 9000 }, boss: { par: 0.3, zero: 14000 },
};
/** `zero` above is for a rig with this much AP; computeActRank scales it to the rig that was flown. */
export const MARKS_AP = 10000;
/** Aggressive play earns damage points back: per enemy staggered, per 1,000 AP into a weak spot, per drone. */
export const CREDIT = { stagger: 0.25, weak: 0.2, drone: 0.1, max: 6 };

/**
 * Score 0..100 from clear time, damage taken, repair kits used.
 *   time:   40 pts at <= parTime, linearly down to 0 at 3 * parTime
 *   damage: 40 pts at 0 damage, 0 at >= 2 * apMax
 *   kits:   20 pts minus 7 per kit used
 * `checkpoints` = times the run resumed from a checkpoint: > 0 caps the letter at A (score untouched).
 */
export function computeRank({ time, damageTaken, apMax, kitsUsed, parTime = PAR_TIME, checkpoints = 0 }) {
  const t = Math.max(0, Math.min(1, (time - parTime) / (2 * parTime)));
  const timeScore = 40 * (1 - t);
  const dmgScore = 40 * (1 - Math.max(0, Math.min(1, damageTaken / (DAMAGE_ZERO * apMax))));
  const kitScore = Math.max(0, 20 - 7 * kitsUsed);
  const score = Math.round(timeScore + dmgScore + kitScore);
  let rank = 'D';
  for (const [r, min] of RANK_TABLE) if (score >= min) { rank = r; break; }
  let capped = false;
  if (checkpoints > 0) {
    const order = RANK_TABLE.map((r) => r[0]), cap = order.indexOf(CHECKPOINT_RANK_CAP);
    if (order.indexOf(rank) < cap) { rank = CHECKPOINT_RANK_CAP; capped = true; }
  }
  return { score, rank, timeScore, dmgScore, kitScore, capped };
}

/**
 * Marks of a whole run, act by act. `acts` = [{ id, time, damage, kits }]; same 40 / 40 / 20 split and
 * letters as computeRank, `perAct` carries every act's own score and letter for the results screen.
 */
export function computeActRank({ acts, kitsUsed, parTime = PAR_TIME, checkpoints = 0, staggers = 0, weakDamage = 0, drones = 0, apMax = MARKS_AP }) {
  const perAct = [], armour = apMax / MARKS_AP;
  let time = 0, dmg = 0;
  for (const a of acts) {
    const M = ACT_MARKS[a.id] || { par: 1 / acts.length, zero: 10000 }, par = parTime * M.par;
    const timeScore = 40 * (1 - Math.max(0, Math.min(1, (a.time - par) / (2 * par))));
    const dmgScore = 40 * (1 - Math.max(0, Math.min(1, a.damage / (M.zero * armour))));
    const score = Math.round(timeScore + dmgScore + Math.max(0, 20 - 7 * a.kits));
    perAct.push({ id: a.id, time: a.time, damage: a.damage, kits: a.kits, score, rank: letter(score) });
    time += timeScore / acts.length; dmg += dmgScore / acts.length;
  }
  const creditScore = Math.min(CREDIT.max, 40 - dmg, staggers * CREDIT.stagger + (weakDamage / 1000) * CREDIT.weak + drones * CREDIT.drone);
  const kitScore = Math.max(0, 20 - 7 * kitsUsed), dmgScore = dmg + creditScore;
  const score = Math.round(time + dmgScore + kitScore);
  const capped = checkpoints > 0 && letter(score) === 'S';
  return { score, rank: capped ? CHECKPOINT_RANK_CAP : letter(score), timeScore: time, dmgScore, kitScore, creditScore, capped, perAct };
}
function letter(score) { for (const [r, min] of RANK_TABLE) if (score >= min) return r; return 'D'; }

/** Contract economics shown on the results screen (credits, "CR"). */
export const PAYOUT = { reward: 760000, repairPerAp: 12, ammo: { rifle_ar: 45, missile_pod: 380, cannon_heavy: 2600 } };

/** Reward, repair cost (per AP of damage), ammo cost (per round fired) and the net payout. */
export function computePayout({ complete, damageTaken = 0, shots = {} }) {
  const reward = complete ? PAYOUT.reward : 0;
  const repair = Math.round(damageTaken * PAYOUT.repairPerAp);
  let ammo = 0;
  for (const id in shots) ammo += (PAYOUT.ammo[id] || 0) * shots[id];
  return { reward, repair, ammo, net: reward - repair - ammo };
}

export class MissionLogic {
  constructor({ stages = STAGES, timeLimit = TIME_LIMIT, parTime = PAR_TIME } = {}) {
    this.stages = stages;
    this.timeLimit = timeLimit; // seconds; 0 = none
    this.parTime = parTime;
    this.reset();
  }

  reset() {
    this.stage = 0;
    this.progress = 0;
    this.status = 'active';      // 'active' | 'complete' | 'failed'
    this.failReason = '';
    this.time = 0;
    this.damageTaken = 0;
    this.kitsUsed = 0;
    this.kills = {};
    this.shots = {};
    this.checkpoints = 0;        // times this run resumed from a checkpoint
    this.acts = this.stages.map((s) => ({ id: s.id, time: 0, damage: 0, kits: 0 }));
    this.staggers = 0; this.weakDamage = 0;
  }

  /** The run's books at an act start (plain data, detached from the live counters). */
  snapshot() {
    return {
      stage: this.stage, time: this.time, damageTaken: this.damageTaken, kitsUsed: this.kitsUsed,
      kills: { ...this.kills }, shots: { ...this.shots }, checkpoints: this.checkpoints,
      acts: this.acts.map((a) => ({ ...a })), staggers: this.staggers, weakDamage: this.weakDamage,
    };
  }

  /** Resume at a snapshot's act start. The opening act is a plain restart, so it is not counted. */
  restore(snap) {
    this.reset();
    if (!snap || !(snap.stage >= 0 && snap.stage < this.stages.length)) return;
    this.stage = snap.stage;
    this.time = snap.time; this.damageTaken = snap.damageTaken; this.kitsUsed = snap.kitsUsed;
    this.kills = { ...snap.kills }; this.shots = { ...snap.shots };
    this.checkpoints = snap.checkpoints + (snap.stage > 0 ? 1 : 0);
    if (snap.acts) this.acts = snap.acts.map((a) => ({ ...a }));
    this.staggers = snap.staggers || 0; this.weakDamage = snap.weakDamage || 0;
  }

  get current() { return this.stages[this.stage] || null; }
  get active() { return this.status === 'active'; }

  tick(dt) {
    if (!this.active) return null;
    this.time += dt; this.acts[this.stage].time += dt;
    if (this.timeLimit > 0 && this.time >= this.timeLimit) return this.fail('timeout');
    return null;
  }

  /** Record a kill. Returns an event {type:'progress'|'stage'|'complete', ...} or null. */
  onKill(type) {
    this.kills[type] = (this.kills[type] || 0) + 1;
    if (!this.active) return null;
    const cur = this.current;
    if (!cur || cur.target !== type) return null;
    this.progress++;
    if (this.progress < cur.count) return { type: 'progress', stage: this.stage, id: cur.id, progress: this.progress, count: cur.count };
    this.stage++;
    this.progress = 0;
    if (this.stage >= this.stages.length) {
      this.status = 'complete';
      return { type: 'complete' };
    }
    return { type: 'stage', stage: this.stage, def: this.current };
  }

  is(id) { const c = this.current; return !!c && c.id === id; }

  onPlayerDestroyed() { return this.fail('destroyed'); }
  onDamageTaken(n) { if (this.active) { this.damageTaken += n; this.acts[this.stage].damage += n; } }
  onRepairUsed() { if (this.active) { this.kitsUsed++; this.acts[this.stage].kits++; } }
  onStagger() { if (this.active) this.staggers++; }
  onWeakHit(n) { if (this.active) this.weakDamage += n; }
  onShot(weaponId) { if (this.active) this.shots[weaponId] = (this.shots[weaponId] || 0) + 1; }

  fail(reason) {
    if (!this.active) return null;
    this.status = 'failed';
    this.failReason = reason;
    return { type: 'failed', reason };
  }

  objective() {
    const c = this.current;
    if (!c) return { title: '', jp: '', progress: 0, count: 0 };
    return { title: c.title, jp: c.jp, progress: this.progress, count: c.count };
  }

  result(apMax = MARKS_AP) {
    const r = computeActRank({ acts: this.acts, kitsUsed: this.kitsUsed, parTime: this.parTime, checkpoints: this.checkpoints, staggers: this.staggers, weakDamage: this.weakDamage, drones: this.kills.drone || 0, apMax });
    return {
      status: this.status, reason: this.failReason, time: this.time, damageTaken: this.damageTaken,
      kitsUsed: this.kitsUsed, kills: { ...this.kills },
      stage: this.stage, stageId: this.current ? this.current.id : null, progress: this.progress,
      checkpointsUsed: this.checkpoints, rankCapped: this.status === 'complete' && r.capped, parTime: this.parTime, timeLimit: this.timeLimit,
      shots: { ...this.shots },
      payout: computePayout({ complete: this.status === 'complete', damageTaken: this.damageTaken, shots: this.shots }),
      score: this.status === 'complete' ? r.score : 0,
      rank: this.status === 'complete' ? r.rank : '-',
      breakdown: r, acts: r.perAct, staggers: this.staggers, weakDamage: Math.round(this.weakDamage),
    };
  }
}

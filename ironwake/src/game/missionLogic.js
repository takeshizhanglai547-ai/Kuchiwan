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
  }

  /** The run's books at an act start (plain data, detached from the live counters). */
  snapshot() {
    return {
      stage: this.stage, time: this.time, damageTaken: this.damageTaken, kitsUsed: this.kitsUsed,
      kills: { ...this.kills }, shots: { ...this.shots }, checkpoints: this.checkpoints,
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
  }

  get current() { return this.stages[this.stage] || null; }
  get active() { return this.status === 'active'; }

  tick(dt) {
    if (!this.active) return null;
    this.time += dt;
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
  onDamageTaken(n) { if (this.active) this.damageTaken += n; }
  onRepairUsed() { if (this.active) this.kitsUsed++; }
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

  result(apMax) {
    const r = computeRank({ time: this.time, damageTaken: this.damageTaken, apMax, kitsUsed: this.kitsUsed, parTime: this.parTime, checkpoints: this.checkpoints });
    return {
      status: this.status, reason: this.failReason, time: this.time, damageTaken: this.damageTaken,
      kitsUsed: this.kitsUsed, kills: { ...this.kills },
      stage: this.stage, stageId: this.current ? this.current.id : null, progress: this.progress,
      checkpointsUsed: this.checkpoints, rankCapped: this.status === 'complete' && r.capped, parTime: this.parTime, timeLimit: this.timeLimit,
      shots: { ...this.shots },
      payout: computePayout({ complete: this.status === 'complete', damageTaken: this.damageTaken, shots: this.shots }),
      score: this.status === 'complete' ? r.score : 0,
      rank: this.status === 'complete' ? r.rank : '-',
      breakdown: r,
    };
  }
}

// 手配度の純ロジック（three非依存・テスト対象）
export const THRESH = [0, 8, 30, 64, 110, 165];       // 各★に必要な熱量
export const HEAT = [0, 9, 17, 28, 44, 64];           // severity 1..5 → 熱量
export const SEARCH_NEED = [0, 11, 17, 25, 34, 44];   // 見失ってから逃げ切るまで(秒)
export const SEARCH_R = [0, 45, 70, 100, 130, 165];   // 捜索円の半径
export const MAX_HEAT = 210;
export const levelOf = (h) => { let l = 0; for (let i = 1; i <= 5; i++) if (h >= THRESH[i]) l = i; return l; };

export class WantedCore {
  constructor() { this.last = { x: 0, z: 0, known: false }; this.clear(); }
  clear() { this.heat = 0; this.level = 0; this.seen = false; this.searchT = 0; this.last.known = false; this.arrestT = 0; }
  /** 熱を足す。一度に上がる★は最大2。戻り値=新レベル */
  add(heat, x, z) {
    const before = this.level; let h = Math.min(MAX_HEAT, this.heat + heat); const cap = Math.min(5, before + 2);
    if (levelOf(h) > cap) h = THRESH[cap + 1] - 1;
    this.heat = h; this.level = Math.max(this.level, levelOf(h));
    if (x != null) { this.last.x = x; this.last.z = z; this.last.known = true; } this.searchT = 0; return this.level;
  }
  report(severity, x, z) { return this.add(HEAT[Math.max(1, Math.min(5, severity | 0))], x, z); }
  set(level, x, z) { level = Math.max(0, Math.min(5, level | 0)); if (!level) { this.clear(); return 0; } this.level = level; this.heat = Math.max(THRESH[level], Math.min(this.heat, level < 5 ? THRESH[level + 1] - 1 : MAX_HEAT)); if (x != null) { this.last.x = x; this.last.z = z; this.last.known = true; } this.searchT = 0; return level; }
  get need() { return SEARCH_NEED[this.level]; }
  get radius() { return SEARCH_R[this.level]; }
  get progress() { return this.level ? Math.min(1, this.searchT / this.need) : 0; }
  /** 毎tick。seen=警察が視認。hide=隠れ具合0..1。戻り値 'lost' で逃げ切り */
  tick(dt, seen, x, z, hide = 0) {
    this.seen = seen && this.level > 0; if (!this.level) return null;
    if (this.seen) { this.searchT = Math.max(0, this.searchT - dt * 4); this.last.x = x; this.last.z = z; this.last.known = true; return 'seen'; }
    const out = this.last.known && (x - this.last.x) ** 2 + (z - this.last.z) ** 2 > this.radius ** 2;
    this.searchT += dt * (1 + hide * 1.4 + (out ? 0.8 : 0));
    if (this.searchT >= this.need) { this.clear(); return 'lost'; }
    return 'search';
  }
  /** 逮捕ゲージ。近くに警官 n 人、相手が動いているか、抵抗中か */
  arrestTick(dt, n, speed, resisting) {
    if (n > 0 && !resisting) this.arrestT += dt * (0.55 + 0.25 * Math.min(3, n)) * (speed > 3 ? 0.35 : speed > 1 ? 0.7 : 1); else this.arrestT = Math.max(0, this.arrestT - dt * 1.6);
    return this.arrestT >= 1.7;
  }
}

/** 目撃者の反応。trait: {brave,phone,strong,nosy}（0..1） */
export function witnessDecision(trait, crime, dist, roll) {
  const sev = crime.severity || 1, brave = trait.brave ?? 0.3, phone = trait.phone ?? 0.5, nosy = trait.nosy ?? 0.3;
  if (trait.strong && brave > 0.6 && dist < 14 && sev <= 3 && roll < brave * 0.55) return 'fight';
  if (sev === 1 && roll > phone * 0.9) return nosy > 0.5 ? 'stare' : 'ignore';
  if (sev >= 4 && dist < 12 && roll > 0.35 + brave * 0.4) return roll > 0.8 ? 'cower' : 'flee';
  if (roll < phone * (0.55 + sev * 0.1)) return 'report';
  return dist < 10 || sev >= 3 ? (roll > 0.85 ? 'cower' : 'flee') : 'stare';
}

/** 通報の進行。倒されたり脅されたら stop() */
export class Report {
  constructor() { this.active = false; }
  start(sev, x, z, speed = 1) { this.active = true; this.t = 0; this.need = (6.4 - sev * 0.55) / speed; this.sev = sev; this.x = x; this.z = z; return this; }
  bump(sev, x, z) { this.sev = Math.min(5, Math.max(this.sev, sev) + 0); this.x = x; this.z = z; }
  tick(dt) { if (!this.active) return false; this.t += dt; if (this.t >= this.need) { this.active = false; return true; } return false; }
  stop() { this.active = false; }
  get progress() { return this.active ? this.t / this.need : 0; }
}

/** 重複crime除去: 同種・近接・0.6秒以内 */
export class CrimeDedup { constructor() { this.r = []; } ok(c, t) { this.r = this.r.filter((q) => t - q.t < 0.6); if (this.r.some((q) => q.type === c.type && (q.x - c.pos.x) ** 2 + (q.z - c.pos.z) ** 2 < 16)) return false; this.r.push({ type: c.type, x: c.pos.x, z: c.pos.z, t }); return true; } }

/** ★ごとの出動編成 */
export const RESPONSE = [
  { foot: 0, bike: 0, cars: 0, vans: 0, blocks: 0, heli: 0, bus: 0 },
  { foot: 0, bike: 1, cars: 0, vans: 0, blocks: 0, heli: 0, bus: 0 },
  { foot: 0, bike: 1, cars: 1, vans: 0, blocks: 0, heli: 0, bus: 0 },
  { foot: 0, bike: 1, cars: 3, vans: 0, blocks: 1, heli: 0, bus: 0 },
  { foot: 0, bike: 0, cars: 3, vans: 1, blocks: 1, heli: 0, bus: 0 },
  { foot: 0, bike: 0, cars: 3, vans: 2, blocks: 2, heli: 1, bus: 1 },
];

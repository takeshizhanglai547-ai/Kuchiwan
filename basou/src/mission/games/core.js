// 遊びの計算部分（純粋関数。three・DOM に依存しない。node:test 対象）
import { clamp } from '../util.js';

// ==== 草競馬 ====
export const RACE_DT = 0.1;
export const trackLen = (tr) => 4 * tr.straight + Math.PI * 2 * tr.r;
/** 出走表 → 走行状態。noise は rng.next() を持つもの */
export function newRace(horses, rng, { rig = -1, scale = 1 } = {}) {
  return { t: 0, done: 0, rig, R: horses.map((h, i) => ({ i, h, s: 0, ps: 0, v: 0, form: (rng.next() + rng.next() + rng.next() - 1.5) * 1.05, w: 0, lane: (i - (horses.length - 1) / 2) * 1.75, fin: 0, place: 0, scale, eat: 0 })) };
}
export function stepRace(race, L, rng, dt = RACE_DT) {
  race.t += dt;
  for (const r of race.R) {
    r.ps = r.s; if (r.fin) { r.v += (6 - r.v) * dt * 0.5; r.s += r.v * dt; continue; } const q = r.s / L; r.w += (-r.w * 0.55 + (rng.next() - 0.5) * 3.4) * dt * 2.2;
    // style 0=逃げ 1=追込: 前半と終盤の配分を変える（総合力は同じ）
    const pace = (0.5 - r.h.style) * 0.9 * (q < 0.5 ? 1 : -1), top = (15.1 + r.h.ability * 1.35 + r.form * 0.62 + r.w * 0.55 + pace) * r.scale;
    if (race.rig === r.i && q > 0.86) { r.eat = 1; r.v += (0 - r.v) * dt * 2.4; } else r.v += Math.min(5 * dt, (top - r.v) * dt * 1.8);
    r.s += r.v * dt; if (r.s >= L) { r.fin = race.t - (r.s - L) / Math.max(r.v, 1); r.pend = true; }
  }
  const f = race.R.filter((r) => r.pend).sort((a, b) => a.fin - b.fin); for (const r of f) { r.pend = false; r.place = ++race.done; }
  return race;
}
export function runRace(horses, L, rng, opt) { const r = newRace(horses, rng, opt); const n = opt?.rig >= 0 ? horses.length - 1 : horses.length; while (r.done < n && r.t < 120) stepRace(r, L, rng); return r; }
/** 試走して勝率を出し、控除率をかけた配当にする。実際の抽選と同じ計算なので本物のオッズ */
export function oddsFor(horses, L, rng, { n = 360, takeout = 0.2 } = {}) {
  const w = horses.map(() => 0); for (let k = 0; k < n; k++) { const r = runRace(horses, L, rng); w[r.R.find((x) => x.place === 1).i]++; }
  return w.map((c) => { const p = (c + 0.012 * n) / (n + 0.012 * n * horses.length); return { p, odds: clamp(Math.floor((1 - takeout) / p * 10) / 10, 1.1, 99.9) }; });
}
/** 位置 → コース一周の割合(0..1)と中心線からのずれ。trackPoint の逆算 */
export function trackProject(tr, x, z) {
  const L = trackLen(tr), dx = x - tr.cx, dz = z - tr.cz, hs = tr.straight; let d, off;
  if (dz < -hs) { const a = Math.atan2(-(dz + hs), dx); d = 2 * hs + clamp(a, 0, Math.PI) * tr.r; off = Math.hypot(dx, dz + hs) - tr.r; }
  else if (dz > hs) { const a = Math.atan2(dz - hs, -dx); d = 4 * hs + Math.PI * tr.r + clamp(a, 0, Math.PI) * tr.r; off = Math.hypot(dx, dz - hs) - tr.r; }
  else if (dx >= 0) { d = hs - dz; off = dx - tr.r; } else { d = 2 * hs + Math.PI * tr.r + (dz + hs); off = -dx - tr.r; }
  return { s: (d / L) % 1, off };
}

// ==== ゲートボール ====
export function newBalls(cfg) { return [{ x: cfg.start.x, z: cfg.start.z, vx: 0, vz: 0, gate: 0, pts: 0, out: false }, { x: cfg.start.x + 1.2, z: cfg.start.z, vx: 0, vz: 0, gate: 0, pts: 0, out: false }]; }
export const strike = (b, ang, v) => { b.vx = Math.sin(ang) * v; b.vz = Math.cos(ang) * v; };
export const BALL_FR = 1.7, MAXV = 9;
/** 1手分を進める。戻り値: 起きたこと [{type:'gate'|'pole'|'spark'|'wall', ball, n}] */
export function stepBalls(balls, cfg, dt, who = 0) {
  const ev = [];
  for (let i = 0; i < balls.length; i++) {
    const b = balls[i], v = Math.hypot(b.vx, b.vz); if (v < 0.02) { b.vx = b.vz = 0; continue; } if (b.out) continue;
    const nv = Math.max(0, v - BALL_FR * dt), ox = b.x, oz = b.z; b.vx *= nv / v; b.vz *= nv / v; b.x += b.vx * dt; b.z += b.vz * dt;
    if (Math.abs(b.x - cfg.x) > cfg.halfX) { b.x = cfg.x + Math.sign(b.x - cfg.x) * cfg.halfX; b.vx *= -0.45; ev.push({ type: 'wall', ball: i }); } if (Math.abs(b.z - cfg.z) > cfg.halfZ) { b.z = cfg.z + Math.sign(b.z - cfg.z) * cfg.halfZ; b.vz *= -0.45; ev.push({ type: 'wall', ball: i }); }
    const g = cfg.gates[b.gate];
    if (g) { const nx = Math.sin(g.ry), nz = Math.cos(g.ry), d0 = (ox - g.x) * nx + (oz - g.z) * nz, d1 = (b.x - g.x) * nx + (b.z - g.z) * nz; if (d0 * d1 <= 0 && d0 !== d1) { const t = d0 / (d0 - d1), px = ox + (b.x - ox) * t - g.x, pz = oz + (b.z - oz) * t - g.z; if (Math.abs(px * nz - pz * nx) < cfg.width / 2) { b.gate++; b.pts++; ev.push({ type: 'gate', ball: i, n: b.gate }); } } }
    else if (Math.hypot(b.x - cfg.pole.x, b.z - cfg.pole.z) < 0.34) { b.out = true; b.vx = b.vz = 0; b.pts += 2; ev.push({ type: 'pole', ball: i }); }
  }
  const [a, b] = balls; if (!a.out && !b.out) { const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || 1e-6; if (d < 0.2) { const nx = dx / d, nz = dz / d, rv = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz; if (rv > 0.05) { a.vx -= rv * nx * 0.92; a.vz -= rv * nz * 0.92; b.vx += rv * nx * 0.92; b.vz += rv * nz * 0.92; ev.push({ type: 'spark', ball: who }); } const p = (0.2 - d) / 2; a.x -= nx * p; a.z -= nz * p; b.x += nx * p; b.z += nz * p; } }
  return ev;
}
export const moving = (balls) => balls.some((b) => !b.out && (b.vx || b.vz));
/** 次に狙うべき方向と強さ（相手AI・自動操作用）。skill 1=正確 */
export function aimFor(b, cfg, rng, skill = 1) {
  const g = cfg.gates[b.gate]; let tx, tz, over;
  if (g) { const nx = Math.sin(g.ry), nz = Math.cos(g.ry), s = Math.sign((b.x - g.x) * nx + (b.z - g.z) * nz) || 1, D = Math.hypot(b.x - g.x, b.z - g.z) || 1, c = Math.abs((b.x - g.x) * nx + (b.z - g.z) * nz) / D; if (c > 0.42 || D < 0.4) { tx = g.x; tz = g.z; over = 1.6; } else { tx = clamp(g.x + nx * s * 2.6, cfg.x - cfg.halfX + 0.4, cfg.x + cfg.halfX - 0.4); tz = clamp(g.z + nz * s * 2.6, cfg.z - cfg.halfZ + 0.4, cfg.z + cfg.halfZ - 0.4); over = 0; } }
  else { tx = cfg.pole.x; tz = cfg.pole.z; over = 0.8; }
  const d = Math.hypot(tx - b.x, tz - b.z) + over, e = (1 - skill) * 0.34, n = () => (rng ? rng.next() + rng.next() - 1 : 0); return { ang: Math.atan2(tx - b.x, tz - b.z) + n() * e, v: Math.min(MAXV, Math.sqrt(2 * BALL_FR * d)) * (1 + n() * e * 0.8) };
}

// ==== 拍子合わせ ====
export function chartNotes(song, lead = 2.4) { const beat = 60 / song.bpm / 2, out = []; let k = 0; for (const c of song.chart.replace(/\|/g, '')) { if (c !== '.') out.push({ t: lead + k * beat, k: c, hit: 0 }); k++; } return { notes: out, end: lead + k * beat + 1, beat: beat * 2, lead }; }
export const WIN = [[0.075, 1, '見事'], [0.14, 0.7, 'よし'], [0.21, 0.35, 'おしい']];
export function judge(notes, key, t) { let b = null, bd = 9; for (const n of notes) { if (n.hit || n.k !== key) continue; const d = Math.abs(n.t - t); if (d < bd) { bd = d; b = n; } } if (!b || bd > WIN[2][0]) return null; const w = WIN.find((x) => bd <= x[0]); b.hit = w[1]; return { gain: w[1], text: w[2], note: b }; }
export const rhythmScore = (notes) => Math.round(10000 * notes.reduce((s, n) => s + Math.max(0, n.hit), 0) / Math.max(1, notes.length));

// ==== 釣り ====
export function pickFish(table, rng, rare = false) { const T = table.map(([id, w, p]) => [id, rare && p > 0.7 ? w * 3 : w, p]); let r = rng.next() * T.reduce((s, x) => s + x[1], 0); for (const x of T) { r -= x[1]; if (r <= 0) return { id: x[0], power: x[2] }; } return { id: T[0][0], power: T[0][2] }; }
/** 引き合い。reel=巻いているか。tension>1で糸切れ、prog>=1で釣り上げ */
export function stepFight(f, reel, dt, rng) { f.t = (f.t || 0) + dt; f.phase = (f.phase || 0) + dt * (1.1 + f.power); const pull = Math.max(0, Math.sin(f.phase * 1.9)) * (0.35 + f.power * 0.9) + (rng.next() - 0.5) * 0.1; f.tension = clamp((f.tension ?? 0.35) + (reel ? 0.42 + pull * 0.75 : -0.85 + pull * 0.35) * dt, 0, 1.05); f.prog = clamp((f.prog ?? 0.25) + (reel ? 0.2 - f.power * 0.07 : -0.05 - f.power * 0.04) * dt, 0, 1); return f.tension > 1 ? 'snap' : f.prog >= 1 ? 'catch' : f.prog <= 0 ? 'escape' : null; }

// ==== 大ジャンプ判定 ====
export function airTracker() { let t = 0, x = 0, z = 0, top = 0, on = true; return { step(px, py, pz, ground, dt) { const h = py - ground; if (h > 0.75) { if (on) { on = false; t = 0; x = px; z = pz; top = h; } t += dt; top = Math.max(top, h); return null; } if (!on) { on = true; const d = Math.hypot(px - x, pz - z); return { time: t, dist: d, height: top }; } return null; }, reset() { on = true; t = 0; } }; }

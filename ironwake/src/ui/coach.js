// src/ui/coach.js — first-sortie prompts: one short line with the button to press, shown the moment it is
// useful and gone as soon as the player does it (owner: UI lane). Driven by hud.frame() on the sim clock.
//
//   Each lesson is learned once per browser (localStorage) — also silently, when the player already does it
//   unasked. One that is ignored comes back a little later, at most TRIES times.
//   OPTIONS > PLAY PROMPTS turns them off; switching them on again (or RESET DEFAULTS) starts over.
//   Live play only: staged captures and tests show none unless coach.force(id) asks for one.
import { bi, keyCap } from './text.js';

const KEY = 'ironwake.coach.v1';
const SHOW = { in: 0.18, out: 0.25, ok: 0.9, max: 10, gap: 2.2, again: 16 }, TRIES = 3;

/** Lessons in priority order: urgent ones first. when / done read the context filled by hud.frame(). */
export const LESSONS = [
  { id: 'repair', keys: ['repair'], en: 'AP is low: use a repair kit', jp: 'APが減っている：修復キットを使え', when: (c) => c.ap < 0.5 && c.kits > 0, done: (c) => c.kitsUsed },
  { id: 'strike', keys: ['fire_l', 'fire_rb'], en: 'Enemy staggered: blade or cannon, now', jp: '敵の体勢が崩れた：ブレードかキャノンを叩き込め', when: (c) => c.staggered, done: (c) => c.heavyHit },
  { id: 'dodge', keys: ['quick_boost'], en: 'Red laser: quick boost sideways', jp: '赤いレーザーが来たら横へクイックブースト', when: (c) => c.aimedAt && c.t > 3, done: (c) => c.qb },
  { id: 'energy', keys: [], en: 'EN is empty: stop boosting for a moment', jp: 'EN切れ：少しの間ブーストを止めれば回復する', when: (c) => c.redline, done: () => false, once: 5 },
  { id: 'move', keys: ['move', 'aim'], en: 'Move and aim', jp: '移動と照準', when: () => true, done: (c) => c.moved > 14 },
  { id: 'fire', keys: ['fire_r'], en: 'Hold to fire the rifle at the framed enemy', jp: '枠に入れた敵を長押しでライフル射撃', when: (c) => c.target, done: (c) => c.fired },
  { id: 'missile', keys: ['fire_lb'], en: 'Corners turned amber: launch the missiles', jp: '枠の角が琥珀色になったらミサイル発射', when: (c) => c.locks > 0, done: (c) => c.missile },
  { id: 'assault', keys: ['assault_boost'], en: 'The target is far: assault boost', jp: '目標が遠い：アサルトブーストで一気に接近', when: (c) => c.far && c.en > 0.6, done: (c) => c.ab },
];

export function createCoach(game, parent) {
  const box = document.createElement('div');
  box.className = 'hud-coach';
  box.innerHTML = '<span class="co-keys"></span><span class="co-text"></span><i class="co-ok"></i>';
  box.style.display = 'none';
  parent.appendChild(box);
  const keysEl = box.firstChild, textEl = keysEl.nextSibling;
  const learned = new Set(), tries = {};
  const ctx = { t: 0, ap: 1, kits: 0, kitsUsed: false, staggered: false, heavyHit: false, aimedAt: false, qb: false, redline: false, moved: 0, target: false, fired: false, locks: 0, missile: false, far: false, en: 1, ab: false };
  let on = true, cur = null, t0 = -9, okT = -1, nextT = 0, pad = false, forced = null, lastOp = -1;

  try { if (!game.params.test) for (const id of JSON.parse(window.localStorage.getItem(KEY) || '[]')) learned.add(id); } catch (e) { /* storage blocked */ }
  function save() {
    if (game.params.test) return;
    try { window.localStorage.setItem(KEY, JSON.stringify([...learned])); } catch (e) { /* storage blocked */ }
  }
  function learn(L) { if (!learned.has(L.id)) { learned.add(L.id); save(); } }
  function paint(L) {
    let k = '';
    for (const a of L.keys) k += keyCap(a, pad);
    keysEl.innerHTML = k; keysEl.style.display = k ? '' : 'none';
    textEl.innerHTML = bi(L.en, L.jp);
  }
  function opacity(a) {
    const q = Math.round(Math.max(0, Math.min(1, a)) * 20);
    if (q === lastOp) return;
    lastOp = q; box.style.display = q ? '' : 'none'; box.style.opacity = q >= 20 ? '' : (q / 20).toFixed(2);
  }

  return {
    ctx,
    get current() { return cur ? cur.id : ''; },
    get learned() { return [...learned]; },
    setOn(v) { on = !!v; if (!on) { cur = null; opacity(0); } },
    setPad(v) { if (pad === v) return; pad = v; if (cur) paint(cur); },
    forget() { learned.clear(); for (const k in tries) delete tries[k]; save(); },
    /** Captures: show one lesson (null = back to normal). */
    force(id) { forced = LESSONS.find((l) => l.id === id) || null; if (forced) { cur = forced; paint(cur); opacity(1); box.classList.remove('ok'); } else { cur = null; opacity(0); } },
    reset() {
      cur = null; t0 = -9; okT = -1; nextT = 0; forced = null; opacity(0);
      ctx.t = 0; ctx.moved = 0; ctx.kitsUsed = ctx.heavyHit = ctx.qb = ctx.fired = ctx.missile = ctx.ab = false;
    },
    /** `quiet` = something bigger has the screen (act card, end card). */
    frame(now, quiet) {
      if (forced) return;
      if (!on || game.manual || game.params.test) { if (cur) { cur = null; } opacity(0); return; }
      for (let i = 0; i < LESSONS.length; i++) { const L = LESSONS[i]; if (L !== cur && !learned.has(L.id) && L.done(ctx)) learn(L); }
      const R = LESSONS[0];   // low AP interrupts any other prompt
      if (cur && cur !== R && okT < 0 && !quiet && !learned.has(R.id) && !(tries[R.id] && now < nextT) && R.when(ctx)) cur = null;
      if (cur) {
        const age = now - t0, max = cur.once || SHOW.max;
        if (okT < 0 && cur.done(ctx)) { okT = now; learn(cur); box.classList.add('ok'); }
        const end = okT >= 0 ? okT + SHOW.ok : quiet ? now : t0 + max;
        if (now >= end) {
          const a = 1 - (now - end) / SHOW.out;
          if (a > 0 && !quiet) { opacity(a); return; }
          if (okT < 0) { if (cur.once) learn(cur); else if (!quiet && (tries[cur.id] = (tries[cur.id] || 0) + 1) >= TRIES) learn(cur); }
          nextT = now + (okT >= 0 || quiet ? SHOW.gap : SHOW.again); cur = null; okT = -1; opacity(0);
        } else opacity(age / SHOW.in);
        return;
      }
      if (quiet || ctx.t < 1.5) return;
      for (let i = 0; i < LESSONS.length; i++) {
        const L = LESSONS[i];
        if (learned.has(L.id) || !L.when(ctx) || (now < nextT && i > 3)) continue;   // the first four are urgent: no waiting
        if (tries[L.id] && now < nextT) continue;
        cur = L; t0 = now; okT = -1; box.classList.remove('ok'); paint(L); opacity(0.05);
        return;
      }
    },
  };
}

// src/ui/hud.js — HTML overlay HUD (owner: UI lane). Styles: css/ui.css.
//
// INSTRUMENT GRID (design px at 1280x720; every size is rem, 1rem = 10 design px, layout.js uiScale):
//   the middle of the screen belongs to the rig and the enemy. Everything else sits on the frame:
//   top left      .hud-objective  act 1-4 progress, order EN/JP, target pips, clock; .hud-log kills
//   top centre    .hud-compass    heading tape, enemy blips, objective bearing
//                 .hud-boss       BULWARK / CINDERHOUND: AP (+ ghost), STAGGER, MANTLET, phase tag
//   top right     .hud-toast      checkpoint saved
//   bottom left   .hud-radio      LEDGER subtitles (EN + JP)
//   bottom centre .hud-vitals     UNDER the rig's feet: AP number + bar, STAGGER, EN (redline, QB
//                                 sweep), .hud-spd / .hud-alt / .hud-kits in its head row
//   bottom right  .hud-weapons > .hud-weapon[data-slot=LB|RB|L|R]  2x2, laid out like the rig:
//                                 back weapons above, arms below, left on the left
//   screen centre .hud-center     reticle, hit marker, damage arcs, hazard arcs. The reticle carries
//                                 only: aim, lead pip (.hud-lead), and ammo cues WHEN critical
//                                 (.rt-arc / .rt-cue: rifle magazine <= 25 %, reload, empty)
//   .hud-inst     wrapper of all fixed instruments: it lags the rig's lateral speed by a few px,
//                 kicks when the rig is hit and tears for an instant in the ash storm (setMotion)
//   .hud-act      act title card (event 'mission:act'; hud.actCard tells the mission it exists). It lies UNDER
//                 the instruments and shrinks to one line (.small) as soon as a warning is up. While
//                 it is up .hud-objective and .hud-target are faded out (cardHold)
//   .hud-markers  pooled enemy markers (.mk; .locked, .locking, .missile, .obj, .boss, .heavy).
//                 One symbol per state: hostile = red chevron; missile lock = 4 amber corner ticks
//                 that fill clockwise (.mk-lk.n0..n4) + lock order digit; FCS target = white corner
//                 brackets whose corners turn amber with the missile lock (.mk-brk.n0..n4)
//   .hud-target   readout beside the lock (name, range, AP, STAGGER). layout.js placeReadout: 8
//                 slots, HARD obstacles = own bracket + digit, other markers, reticle; SOFT = own rig
//                 and the instruments (their real boxes, measure()). Docks under the compass.
//   .hud-leader   1 px dog-leg leader from the readout to its own bracket
//   .hud-arrows   off-screen threat arrows
//   .hud-warnings 3 FIXED slots: STAGGERED / EN DEPLETED | MISSILE ALERT / LOCK WARNING / hazard |
//                 AP CRITICAL. Fade 80 / 150 ms; only frames and chevrons blink, never the text
//   .hud-banner   callouts; warn/bad between hazard rules. Held back while the act card is up
//   .pri          priority marks: spotter, shield walker, supply pod (also on the compass)
//   .hud-coach    first-sortie prompts (coach.js), above the radio
//   .hud-end      MISSION COMPLETE / FAILED end card
//
// API (game.hud): setVisible(bool|null), callout(text, jp, kind = 'info'|'warn'|'good'|'bad',
//   seconds), damageFrom(worldPoint), radio(key | {en, jp, hold}), endCard(status, jp), toast(en, jp),
//   setLang('ja'|'en'|'both'), setPrompts(bool), coach, actCard, skipActCard(), setOpacity(0.5..1), setSubtitles('off'|'s'|'m'|'l'), setMotion(0..1).
// All animation is driven by the sim clock (game.rawTime) in frame(), never by CSS keyframes,
// so staged captures are deterministic. DOM writes happen only when a value changes.
import * as THREE from 'three';
import { RADIO, SPEAKER } from './radio.js';
import { bi as two, word, pick, uiLang, setUiLang, callout as gloss, unitJp, BIG_JP, KIND_JP, actJp, orderJp, keyCap } from './text.js';
import { createCoach } from './coach.js';
import { onPlate, HAZARD } from '../world/hazards.js';
import { loadFonts } from './fonts.js';
import { stencilSVG, W_ICON } from './glyphs.js';
import { STAGES } from '../game/missionLogic.js';
import { uiLayout, placeReadout, readoutHold, readoutCandidate, readoutLeader, overlap, jpWrap, READOUT_DOCK } from './layout.js';

const _v = new THREE.Vector3(), _p = new THREE.Vector3(), _d = new THREE.Vector3(), _hd = new THREE.Vector3();
const _rv = new THREE.Vector3();
const SLOTS = ['LB', 'RB', 'L', 'R'];
const DEG = 180 / Math.PI;
const CMP = { ppd: 3.1, half: 210, span: 64 }; // compass: design px per degree, half width
const MARKERS = 24, ARROWS = 8, BLIPS = 16, LOG = 4, DMG = 4;
const THREAT_RANGE = 240;                   // off-screen arrows for enemies closer than this
const HAZ = 6, HAZ_NEAR = 34;               // tracked hazard warnings; cue when the rim is closer than this (m)
const LK_CLS = ['mk-lk n0', 'mk-lk n1', 'mk-lk n2', 'mk-lk n3', 'mk-lk n4'];
const BRK_CLS = ['mk-brk n0', 'mk-brk n1', 'mk-brk n2', 'mk-brk n3', 'mk-brk n4'];
// Target readout placement (design px = rem * 10). Marker keep-out half size, readout size,
// candidate offsets from the target centre, fixed HUD blocks (centre-relative rects).
const TG = {
  w: 124, h: 50,                  // readout box (css .hud-target: 12.4rem x 5rem, border-box)
  wBoss: 60, hBoss: 20,           // boss: range tag only (name + bars live in the boss panel)
  keep: 24,                       // half size of any other marker's keep-out box (ticks + digit)
  brk: 24, pad: 6,                // own bracket half size (css .mk-brk 4.8rem) + keep-out pad
  idx: [26, 10, 36, 27],          // own lock-order digit box rel. to the target (css .mk.locked .mk-idx)
  idxBoss: [34, 18, 45, 35],      // ...on the 1.35x boss bracket
  d: 10, e: 12,                   // slot offsets = leader dog-leg: 45-degree run d, then e straight
  far: 160, step: 6,              // side-away scoring: distance cap, preference step per slot
  leaderMax: 60,                  // longest leader drawn (design px)
  // reticle ink (screen centre): ring box, side ticks bar, bottom tick (css .reticle svg)
  reticle: [[-17, -17, 17, 17], [-31, -2, 31, 2], [-2, 0, 2, 28]],
  cue: [24, -12, 92, 12],         // ammo cue beside the reticle (hard, only while shown)
  heavyK: 2.2, bossK: 1.35,       // bracket scale of the two big units (css .mk.heavy / .mk.boss)
  idxHeavy: [54, 38, 68, 56],
  margin: 0.04,                   // safe area
  snap: 0.05,                     // dt above which chips snap instead of fading
  gap: 0.099,                     // dt at/above which the readout re-evaluates at once (capture / stall)
  hold: 0.35,                     // keep a slot that turned soft-blocked this long (sim s)
  fadeOut: 0.08, fadeIn: 0.12,    // slot change: fade out, jump, fade in (never glide over the target)
  rigPad: 8,                      // keep-out padding around the player's projected rig box
  dockY: 82, dockW: 276,          // docked slot under the compass (60% of the boss panel width)
  dockYBoss: 142,                 // ...below the boss panel while it is shown
};
const ST_FIXED = 4, ST_ALL = 8;   // measured instrument boxes: vitals, weapons, objective, compass | radio, boss, warnings, banner / act card
const NAME_SHOW = 2.0;            // weapon model names: seconds shown after a reload / at sortie
const WN_FADE = { in: 0.08, out: 0.15 };
const RADIO_BARS = 7;
const BOOT = { delay: 0.15, step: 0.06, fade: 0.28, total: 1.2 }; // sortie boot-in (s of mission time)
// Callouts replaced by a persistent warning chip (their state is shown continuously).
const PERSISTENT = new Set(['EN DEPLETED', 'STAGGERED']);
const MK_MODS = ['locked', 'locking', 'missile', 'obj', 'boss', 'far', 'stagger', 'occl', 'heavy'];
const W_MODS = ['busy', 'empty', 'fire', 'locked', 'named', 'low'];
const LOW_MAG = 0.25;                       // rifle magazine share that raises the ammo cue
const ACT = { in: 0.3, hold: 3.6, out: 0.45, after: 0.35 }; // act title card (s); `after` = objective box + target plate fade back in
const TOAST = { in: 0.2, hold: 3.4, out: 0.4 };
/** Readout name: a long one drops its model code ("PK-2S MARKSMAN" -> "MARKSMAN") to stay beside the range. */
const shortNames = new Map();
function shortName(n) {
  let v = shortNames.get(n);
  if (v === undefined) { v = n.length > 11 && n.includes(' ') ? n.slice(n.indexOf(' ') + 1) : n; shortNames.set(n, v); }
  return v;
}

/** Action that fires each slot (its key / pad button is shown in the weapon cell, text.js keyCap). */
const W_ACT = { R: 'fire_r', L: 'fire_l', LB: 'fire_lb', RB: 'fire_rb' };
/** Priority marks: what a tactical callout just named, marked in the world and on the compass while it lives. */
const PRI = { spotter: ['SPOTTER', '観測機'], link: ['SHIELD WALKER', '防壁機'], supply: ['SUPPLY', '補給'] };
const PRI_CLS = { spotter: 'pri kill', link: 'pri kill', supply: 'pri sup' };
const PRI_N = 3, PRI_W = 54, PRI_H = 17;    // pool; half width / height of the label (design px) for the readout placement
const PHASE_TAG = { heavy: ['CORE OVERLOAD', '炉心過負荷'], boss: ['LIMITER OFF', 'リミッター解除'] };
const BOSS_INTRO = 1.6;                     // s the freshly opened boss panel is emphasised (it replaces the name card)
const BLIP_MODS = ['boss', 'obj'];
const ARW_MODS = ['boss', 'near'];
const TG_MODS = ['side-l', 'stagger', 'boss', 'dock'];

function el(tag, cls, parent, html) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html !== undefined) e.innerHTML = html;
  if (parent) parent.appendChild(e);
  return e;
}

export function fmtClock(t) {
  t = Math.max(0, t);
  const m = Math.floor(t / 60), s = Math.floor(t % 60), cs = Math.floor((t * 100) % 100);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
}
// Formatters for num(): hoisted so the per-frame path creates no closures.
const RT_MODS = ['locked', 'merged', 'cue', 'low'];
const F = {
  spd: (n) => String(n),
  low: (n) => (n < 0 ? '' : String(n).padStart(2, '0')),
  mmss: (n) => fmtClock(n).slice(0, 5),
  limit: (n) => (n > 0 ? `/ ${fmtClock(n).slice(0, 5)}` : ''),
  phase: (n) => (n ? `ACT ${n % 100}/${(n / 100) | 0}` : ''),
  count: (n) => (n < 0 ? '' : `${(n / 100) | 0} / ${n % 100}`),
  pad3: (n) => String(n).padStart(3, ' '),
  head: (n) => String(n).padStart(3, '0'),
  mag: (n) => (n < 0 ? 'INF' : String(n).padStart(2, '0')),
  res: (n) => (n < 0 ? '' : String(n).padStart(3, '0')),
  lock: (n) => (n ? `LOCK ${n}` : 'NO LOCK'),
  times: (n) => `×${n}`,
  idx: (n) => (n > 0 ? String(n) : ''),
  dist: (n) => (n < 0 ? '' : `${n}`),
  m: (n) => `${n}m`,
  m2: (n) => `${n} m`,
};
const fmtInt = (n) => String(Math.max(0, Math.round(n))).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
/** Deterministic 0..1 noise for the interference flavour (cosmetic; no RNG stream is touched). */
const hash1 = (n) => { const x = Math.sin(n * 127.1 + 3.7) * 43758.5453; return x - Math.floor(x); };
const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const px05 = (v) => (Math.round(v) + 0.5).toFixed(1);
/** Append rect [x0, y0, x1, y1] at slot n of `arr`; returns n + 1 (no closure per frame). */
function pushRect(arr, n, x0, y0, x1, y1) { const q = n * 4; arr[q] = x0; arr[q + 1] = y0; arr[q + 2] = x1; arr[q + 3] = y1; return n + 1; }

/**
 * Voice visualiser bar levels (HUD radio + briefing comm panel). With audio running, the bars
 * follow the comm-voice level (game.audio.level(), the voice bus analyser) spread over the bars
 * with a speech-band hump; without audio (tests, muted) a deterministic speech-like envelope.
 * Attack 30 ms, release 120 ms; bars rest at 0.1. Writes `out` in place (no allocation).
 */
export function voiceLevels(out, level, live, talking, now, dt) {
  const n = out.length;
  for (let i = 0; i < n; i++) {
    const shape = 0.5 + 0.5 * Math.sin(((i + 0.5) / n) * Math.PI);
    const wob = Math.abs(Math.sin(now * (7 + i * 2.3) + i * 1.7) * Math.sin(now * 3.1 + i));
    let target = live ? Math.min(1, level * shape * (0.7 + 0.6 * wob)) : talking ? shape * (0.3 + 0.7 * wob) : 0;
    if (target < 0.1) target = 0.1;
    const tau = target > out[i] ? 0.03 : 0.12;
    out[i] = dt >= 0.05 || dt <= 0 ? target : out[i] + (target - out[i]) * (1 - Math.exp(-dt / tau));
  }
  return out;
}

export default function hudSystem(game) {
  let root, E = {};
  const cache = new Map();             // element -> {key: last written value}
  const markers = [], arrows = [], blips = [], logs = [], dmg = [];
  const bars = [];                     // ghost-bar state objects
  const banners = [];                  // callout queue
  let banner = null, bannerT = -1;
  let visible = true, forced = null;
  let W = 1280, H = 720, U = 1;
  let lastNow = 0;
  let coach = null, pad = false, spotMark = false, bossT = -9, foeDown = false, objFar = false;
  const statics = [];                  // [element, English word] pairs re-written on a language change
  const pris = [], priBlips = [];      // priority marks (world + compass)
  const melt = { t1: -9, on: false, was: false, ang: 0, next: 0 }; // standing in molten slag: bearing of the nearest safe ground
  const hitFx = { t: -9, kill: false };
  const hurt = { t: -9, amt: 0 };
  const radio = { line: null, t: -9, queue: [] };
  const end = { status: '', t: -9, jp: '' };
  const objFx = { t: -9, stage: -1 };
  const wpnFlash = { LB: -9, RB: -9, L: -9, R: -9 };
  const nameT = { LB: -9, RB: -9, L: -9, R: -9 };  // weapon model name shown until nameT + NAME_SHOW
  const rig = { x0: 0, y0: 0, x1: 0, y1: 0, on: false }; // player's projected rig box (px)
  // target readout placement (see layout.js); obstacle rects are rebuilt every frame
  const tgRects = new Float32Array(4 * (MARKERS + ST_ALL + 6 + PRI_N));
  const stRect = new Float32Array(4 * ST_ALL);      // instrument boxes (px), see measure()
  let stDirty = true;
  const L_ = { U: 1, w: 1280, h: 720 };             // layout class of the window (layout.js uiLayout)
  const act = { t: -9, on: false, small: false, end: -9, wait: -9, held: false }; // act title card; end = when it left, wait = one is due until then
  const toast = { t: -9 };
  const haz = [];                                   // hazard warnings {x, z, r, t0, t1, kind}
  for (let i = 0; i < HAZ; i++) haz.push({ x: 0, z: 0, r: 0, t0: -9, t1: -9, kind: '' });
  const inst = { x: 0, y: 0 };                      // instrument inertia (px)
  const tear = { t: -9, k: 0 };                     // storm interference burst
  let rtMerged = false, motion = 1, bossPrev = '', cueOn = false;
  const tgOthers = new Float32Array(MARKERS * 2);
  const tgView = { x0: 0, y0: 0, x1: 0, y1: 0 };
  const tgGeo = { k: 24, d: 10, e: 12, far: 160, step: 6 };
  const tgOut = { x: 0, y: 0, side: -1, score: 0, prevHard: false, prevSoft: false, px: 0, py: 0 };
  const tgHold = { side: -1, t: 0 };                // committed slot + soft-collision timer (layout.js)
  const tgPos = { x: 0, y: 0, side: -1, actor: null, shown: false, alpha: 1 }; // displayed slot + fade
  const tgC = { x: 0, y: 0 };
  const tgLd = { x0: 0, y0: 0, x1: 0, y1: 0, x2: 0, y2: 0, len: 0 };
  const mkXY = new Float32Array(MARKERS * 2);
  const mkR = new Float32Array(MARKERS * 4);        // each marker's visible box (chevron / ticks + digit)
  const tgDbg = { n: 0, nHard: 0, tx: 0, ty: 0 };   // last placement inputs (debug / probes)
  const rdLv = new Float32Array(RADIO_BARS);   // radio visualiser bar levels (attack/release)
  let acsVis = 0;                              // own STAGGER row emphasis (sim-clock fade)
  const mode = { boost: false, ab: false, t: -9, init: false }; // transient boost-mode tag

  function set(elm, key, value) {
    let c = cache.get(elm);
    if (!c) { c = {}; cache.set(elm, c); }
    if (c[key] === value) return false;
    c[key] = value;
    if (key === 'st') return true;                   // private state, no DOM
    if (key === 'text') elm.textContent = value;
    else if (key === 'class') elm.className = value;
    else if (key === 'html') elm.innerHTML = value;
    else if (key.charCodeAt(0) === 64) elm.setAttribute(key.slice(1), value); // '@attr'
    else elm.style[key] = value;
    return true;
  }
  /** scaleX a bar fill; quantised so tiny changes don't rewrite the DOM. */
  function fill(elm, frac, axis = 'X') {
    const q = Math.round(clamp01(frac) * 1000);
    let c = cache.get(elm);
    if (!c) { c = {}; cache.set(elm, c); }
    if (c.q === q) return;
    c.q = q;
    elm.style.transform = axis === 'X' ? `scaleX(${q / 1000})` : `scaleY(${q / 1000})`;
  }
  /** A fixed word that follows the language. */
  function stat(elm, en) { statics.push([elm, en]); elm.textContent = word(en); return elm; }
  function num(elm, n, fmt) { // text from a number, formatted only when it changed
    let c = cache.get(elm);
    if (!c) { c = {}; cache.set(elm, c); }
    if (c.n === n) return;
    c.n = n;
    elm.textContent = fmt ? fmt(n) : String(n);
  }
  function show(elm, on) { set(elm, 'display', on ? '' : 'none'); }
  /** className from a bitmask of modifier classes; the string is built only when the mask changes. */
  function mods(elm, base, names, mask) {
    let c = cache.get(elm);
    if (!c) { c = {}; cache.set(elm, c); }
    if (c.m === mask) return;
    c.m = mask;
    let str = base;
    for (let i = 0; i < names.length; i++) if (mask & (1 << i)) str += ' ' + names[i];
    elm.className = str;
  }
  function flag(elm, cls, on) {
    let c = cache.get(elm);
    if (!c) { c = {}; cache.set(elm, c); }
    const k = 'c:' + cls;
    if (c[k] === on) return;
    c[k] = on;
    elm.classList.toggle(cls, on);
  }

  /** Bar with a lagging "damage ghost": .bar > i.ghost + i.fill (+ optional ticks). */
  function makeBar(parent, cls, ticks = 0, withGhost = true) {
    const b = el('div', `bar ${cls}`, parent);
    const ghost = withGhost ? el('i', 'ghost', b) : null, f = el('i', 'fill', b);
    if (ticks) el('i', `ticks t${ticks}`, b);
    const st = { el: b, ghost, fill: f, g: -1, v: 1, drop: -9 };
    bars.push(st);
    return st;
  }
  function barSet(st, frac, now, dt) {
    frac = clamp01(frac);
    fill(st.fill, frac);
    if (!st.ghost) return;
    if (st.g < 0) st.g = frac; // first value after a reset: no ghost
    if (frac < st.v - 1e-4) st.drop = now;
    st.v = frac;
    if (frac >= st.g) st.g = frac;
    else if (now - st.drop > 0.45) st.g = Math.max(frac, st.g - dt * 0.9);
    fill(st.ghost, st.g);
  }

  // ------------------------------------------------------------------------------ build
  function build(parent) {
    root = el('div', 'hud', parent);
    root.id = 'hud';
    el('div', 'hud-scrim', root);
    E.hurt = el('div', 'hud-hurt', root);
    // world-locked layers first (markers, leader, arrows, centre), the instruments above them
    E.markers = el('div', 'hud-markers', root);
    E.world = el('div', 'hud-world', root);
    E.act = el('div', 'hud-act', root);           // under the instruments: a warning always draws over the card
    const I = E.inst = el('div', 'hud-inst', root);

    // compass
    const cmp = el('div', 'hud-compass', I);
    E.cmp = cmp;
    const win = el('div', 'cmp-window', cmp);
    E.cmpStrip = el('div', 'cmp-strip', win);
    const names = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
    let strip = '';
    for (let d = -180; d <= 540; d += 5) {
      const n = ((d % 360) + 360) % 360;
      const x = ((d + 180) * CMP.ppd / 10).toFixed(2); // rem (1rem = 10 design px)
      const major = n % 15 === 0;
      strip += `<i class="${names[n] !== undefined ? 'card' : major ? 'maj' : 'min'}" style="left:${x}rem"></i>`;
      if (names[n] !== undefined) strip += `<b class="${n % 90 ? 'ic' : 'c'}" style="left:${x}rem">${names[n]}</b>`;
      else if (n % 30 === 0) strip += `<b class="n" style="left:${x}rem">${String(n).padStart(3, '0')}</b>`;
    }
    E.cmpStrip.innerHTML = strip;
    E.cmpBlips = el('div', 'cmp-blips', win);
    for (let i = 0; i < BLIPS; i++) { const b = el('i', 'blip', E.cmpBlips); b.style.display = 'none'; blips.push(b); }
    for (let i = 0; i < PRI_N; i++) { const b = el('i', 'blip pr', E.cmpBlips); b.style.display = 'none'; priBlips.push(b); }
    E.cmpObj = el('div', 'cmp-obj', win, '<i></i><span></span>');
    E.cmpObjDist = E.cmpObj.querySelector('span');
    el('div', 'cmp-caret', cmp);
    E.cmpHead = el('div', 'cmp-heading', cmp);

    // boss
    // hierarchy: [name  JP ........ AP value] / AP bar / [STAGGER label ... state] / STAGGER bar;
    // the phase tag (LIMITER OFF) sits at the end of the STAGGER row: the panel never changes height
    E.boss = el('div', 'hud-boss', I);
    const bh = el('div', 'bs-head', E.boss);
    E.bsName = el('span', 'bs-name', bh);
    E.bsJp = el('span', 'bs-jp', bh);
    const bn = el('span', 'bs-ap-val', bh, '<b class="lbl">AP</b>');
    E.bsApNum = el('span', 'bs-apnum', bn);
    E.bsAp = makeBar(E.boss, 'bs-ap', 10);
    el('i', 'half', E.bsAp.el);                   // both big units change phase at half AP
    const bf = el('div', 'bs-sub', E.boss);
    const b1 = el('div', 'bs-cell', bf);
    E.bsLbl = el('span', 'bs-lbl', b1, two('STAGGER', '体勢'));
    E.bsAcs = makeBar(b1, 'bs-acs', 0, false);
    E.bsShield = el('div', 'bs-cell shield', bf);
    E.bsShLbl = el('span', 'bs-lbl', E.bsShield, two('FRONT PLATE', '前面装甲'));
    E.bsSh = makeBar(E.bsShield, 'bs-sh', 0, true);
    E.bsTag = el('span', 'bs-tag', bf);
    E.boss.style.display = 'none';

    // objective + kill log share one top-left column (the log always sits under the plate)
    const tl = el('div', 'hud-tl', I);
    E.tl = tl;
    E.obj = el('div', 'hud-objective', tl);
    const oh = el('div', 'obj-head', E.obj);
    const oa = el('span', 'obj-acts', oh);
    E.objActs = STAGES.map(() => el('i', '', oa));
    E.objPhase = el('span', 'obj-phase', oh);
    E.objAct = el('b', 'obj-act', oh);
    E.objTitle = el('div', 'obj-title', E.obj);
    E.objJp = el('div', 'obj-jp', E.obj);
    const op = el('div', 'obj-prog', E.obj);
    E.objPips = el('div', 'obj-pips', op);
    E.objCount = el('span', 'obj-count', op);
    const oc = el('div', 'obj-clock', op);
    E.clock = el('span', 'clk', oc);
    E.clockLim = el('span', 'lim', oc);

    // kill log
    E.log = el('div', 'hud-log', tl);
    for (let i = 0; i < LOG; i++) {
      const l = el('div', 'log-line', E.log, '<b></b><span></span>');
      l.style.display = 'none';
      logs.push({ el: l, name: l.querySelector('b'), jp: l.querySelector('span'), t: -9 });
    }

    // markers (under the centre cluster)
    for (let i = 0; i < MARKERS; i++) {
      const m = el('div', 'mk', E.markers,
        '<i class="mk-dia"></i><div class="mk-lk n0"><i></i><i></i><i></i><i></i></div>' +
        '<div class="mk-brk"><i></i><i></i><i></i><i></i></div><b class="mk-idx"></b><span class="mk-dist"></span>');
      m.style.display = 'none';
      markers.push({ el: m, dia: m.querySelector('.mk-dia'), lk: m.querySelector('.mk-lk'), brk: m.querySelector('.mk-brk'), idx: m.querySelector('.mk-idx'), dist: m.querySelector('.mk-dist') });
    }
    // readout: [name .... range] / AP bar + value / STAGGER bar (60% thickness, same edges) + state
    E.target = el('div', 'hud-target', E.world);
    const th = el('div', 'tg-head', E.target);
    E.tgName = el('span', 'tg-name', th);
    E.tgDist = el('span', 'tg-dist', th);
    const ta = el('div', 'tg-row', E.target);
    E.tgAp = makeBar(ta, 'tg-ap');
    E.tgApNum = el('span', 'tg-apnum', ta);
    const ts = el('div', 'tg-row acs', E.target);
    E.tgAcs = makeBar(ts, 'tg-acs', 0, false);
    E.tgState = el('span', 'tg-state', ts);
    E.target.style.display = 'none';
    // leader from the readout to its own bracket (1 px dog-leg, layout.js readoutLeader)
    E.leader = el('div', 'hud-leader', E.world, '<svg><path></path></svg>');
    E.leaderPath = E.leader.querySelector('path');
    E.leader.style.display = 'none';

    E.arrows = el('div', 'hud-arrows', E.world);
    E.lead = el('div', 'hud-lead', E.world, '<i></i>');
    E.lead.style.display = 'none';
    for (let i = 0; i < ARROWS; i++) { const a = el('div', 'arw', E.arrows, '<i></i>'); a.style.display = 'none'; arrows.push(a); }

    // priority marks: spotter, shield walker, supply pod (label + distance, pinned to the frame edge when off screen)
    for (let i = 0; i < PRI_N; i++) {
      const m = el('div', 'pri', E.markers, '<i></i><div><b></b><span></span></div>');
      m.style.display = 'none';
      pris.push({ el: m, ico: m.firstChild, name: m.querySelector('b'), dist: m.querySelector('span'), x: 0, y: 0, on: false });
    }
    // centre cluster
    const c = el('div', 'hud-center', E.world);
    E.center = c;
    E.fcs = el('div', 'fcs-frame', c, '<i class="tl"></i><i class="tr"></i><i class="bl"></i><i class="br"></i>');
    E.reticle = el('div', 'reticle', c,
      '<svg viewBox="-40 -40 80 80"><g class="under"><circle class="ring" r="15"></circle><path class="tick" d="M-29 0H-20M20 0H29M0 20V26"></path></g>' +
      '<circle class="ring" r="15"></circle><path class="tick" d="M-29 0H-20M20 0H29M0 20V26"></path><circle class="dot" r="1.5"></circle>' +
      '<path class="rt-arc bg" d="M13.5 -19.3A23.5 23.5 0 0 1 13.5 19.3"></path><path class="rt-arc v" pathLength="100" d="M13.5 19.3A23.5 23.5 0 0 0 13.5 -19.3"></path></svg>');
    E.rtArc = E.reticle.querySelector('.rt-arc.v');
    E.rtCue = el('div', 'rt-cue', c, '<b></b><span></span>');
    E.rtCueT = E.rtCue.querySelector('b'); E.rtCueN = E.rtCue.querySelector('span');
    E.rtCue.style.display = 'none';
    E.hzArc = el('div', 'hud-hazard', c, '<svg viewBox="-150 -150 300 300"><path class="plate" d="M-41.4 -99.9A108.2 108.2 0 0 1 41.4 -99.9"></path><path class="hz" d="M-41.4 -99.9A108.2 108.2 0 0 1 41.4 -99.9"></path><path class="tip" d="M0 -128L9 -116H-9Z"></path></svg>');
    E.hzArc.style.display = 'none';
    E.hit = el('div', 'hitmark', c, '<i></i><i></i><i></i><i></i>');
    E.damage = el('div', 'hud-damage', c);
    for (let i = 0; i < DMG; i++) {
      const d = el('div', 'dmg', E.damage, '<svg viewBox="-150 -150 300 300"><path class="glow" d="M-52.6 -112.8A124.5 124.5 0 0 1 52.6 -112.8"></path><path class="core" d="M-52.6 -112.8A124.5 124.5 0 0 1 52.6 -112.8"></path></svg>');
      d.style.opacity = '0';
      dmg.push({ el: d, t: -9, angle: 0 });
    }

    // weapon blocks: 2x2, mirrored like the rig (LB RB / L R)
    E.wpn = {};
    E.wpns = el('div', 'hud-weapons', I);
    const sys = el('div', 'hud-sys', E.wpns);
    E.sysAssist = el('span', 'chip', sys, two('TARGET ASSIST', 'ターゲットアシスト'));
    for (const s of SLOTS) {
      const w = el('div', 'hud-weapon', E.wpns);
      w.dataset.slot = s;
      const o = { box: w };
      const hd = el('div', 'w-head', w);
      o.key = el('span', 'w-key', hd, keyCap(W_ACT[s]));
      o.label = el('span', 'w-label', hd);
      o.name = el('span', 'w-name', hd);
      if (s === 'LB') {
        const lk = el('span', 'w-locks', hd);
        o.pips = [];
        for (let i = 0; i < 4; i++) o.pips.push(el('i', '', lk));
      }
      const am = el('div', 'w-ammo', w, `<svg class="w-ico" viewBox="0 0 64 24"><path fill-rule="evenodd" d="${W_ICON[s]}"></path></svg>`);
      o.state = el('span', 'w-state', am);
      o.mag = el('span', 'w-mag', am);
      o.res = el('span', 'w-res', am);
      o.bar = makeBar(w, 'w-bar', 0, false);
      E.wpn[s] = o;
    }

    // vitals: ONE grid [label | bar], bottom centre UNDER the rig's feet. Head row: AP number, speed,
    // altitude, repair kits. AP, STAGGER and EN share both edges. The STAGGER row is always drawn
    // (dim track + 60% label) and brightens while the gauge holds something. QB cooldown = a sweep
    // inside the EN bar; boost mode changes show as one transient tag above the cluster.
    const vt = el('div', 'hud-vitals', I);
    E.vitals = vt;
    const vh = el('div', 'v-head', vt);
    E.apNum = el('span', 'ap-num', vh);
    const spd = el('span', 'hud-spd', vh);
    E.spdBox = spd;
    E.spd = el('span', 'val', spd);
    el('span', 'unit', spd, 'km/h');
    const alt = el('span', 'hud-alt', vh);
    E.altBox = alt;
    E.alt = el('span', 'val', alt);
    stat(el('span', 'unit', alt), 'm ALT');
    const kits = el('span', 'hud-kits', vh);
    E.kits = kits;
    el('span', 'lbl', kits, two('REPAIR', '修復'));
    E.kitPips = el('span', 'pips', kits);
    E.kitKey = el('span', 'k', kits, keyCap('repair'));
    E.vTag = el('span', 'v-tag', vt);
    el('span', 'lbl v-l-ap', vt, 'AP');
    E.apBar = makeBar(vt, 'ap-bar', 10);
    E.acsLbl = el('span', 'lbl v-l-acs', vt);
    stat(E.acsLbl, 'STAGGER');
    E.acsBar = makeBar(vt, 'acs-bar', 0, false);
    E.enLbl = el('span', 'lbl v-l-en', vt, 'EN');
    E.enBar = makeBar(vt, 'en-bar', 20, false);
    E.enQB = el('i', 'qb', E.enBar.el);

    // warnings
    // three FIXED slots (each 24rem; an empty slot keeps its width), chips centred in their slot
    E.warn = el('div', 'hud-warnings', I);
    const wl = el('div', 'wn-slot l', E.warn), wm = el('div', 'wn-slot m', E.warn), wr = el('div', 'wn-slot r', E.warn);
    const W_DEF = [ // [key, EN, JP, slot]; within a slot the later entry has priority
      ['en', 'EN DEPLETED', 'エネルギー切れ', wl],
      ['stagger', 'STAGGERED', '体勢崩壊', wl],
      ['hazard', 'ERUPTION', '噴出警報', wm],
      ['lockwarn', 'LOCK WARNING', '被ロック警報', wm],
      ['missile', 'MISSILE ALERT', 'ミサイル接近', wm],
      ['ap', 'AP CRITICAL', '機体大破寸前', wr],
    ];
    E.wn = {};
    for (const [k, en, jp, cell] of W_DEF) {
      const w = el('div', `wn wn-${k}`, cell, `<i class="l"></i><b>${en}</b><em>${jp}</em><span class="n"></span><i class="r"></i>`);
      w.style.visibility = 'hidden'; w.style.opacity = '0';
      E.wn[k] = { el: w, n: w.querySelector('.n'), a: 0, on: false };
      if (k === 'hazard') { E.wn[k].en = w.querySelector('b'); E.wn[k].jp = w.querySelector('em'); }
    }

    // callout banner + end card
    E.banner = el('div', 'hud-banner', root, '<div class="bn-rule"></div><div class="bn-plate"><i class="bn-chev l"></i><div class="bn-text"></div><div class="bn-jp"></div><div class="bn-sub"></div><i class="bn-chev r"></i></div><div class="bn-rule"></div>');
    E.bnText = E.banner.querySelector('.bn-text');
    E.bnJp = E.banner.querySelector('.bn-jp');
    E.bnSub = E.banner.querySelector('.bn-sub');
    E.banner.style.opacity = '0';
    E.act.innerHTML = '<div class="ac-head"><span class="ac-no"></span><span class="ac-pips"></span></div><div class="ac-title"></div><div class="ac-seam"></div><div class="ac-foot"><b class="ac-jp"></b><span class="ac-obj"></span><em class="ac-objjp"></em></div>';
    E.acNo = E.act.querySelector('.ac-no'); E.acTitle = E.act.querySelector('.ac-title'); E.acJp = E.act.querySelector('.ac-jp');
    E.acObj = E.act.querySelector('.ac-obj'); E.acObjJp = E.act.querySelector('.ac-objjp'); E.acSeam = E.act.querySelector('.ac-seam');
    E.acPips = STAGES.map(() => el('i', '', E.act.querySelector('.ac-pips')));
    E.act.style.display = 'none';
    E.toast = el('div', 'hud-toast', I, '<i class="ts-mark"><i></i></i><div><b></b><em></em></div>');
    E.tsEn = E.toast.querySelector('b'); E.tsJp = E.toast.querySelector('em'); E.tsMark = E.toast.querySelector('.ts-mark i');
    E.toast.style.display = 'none';
    E.tear = el('div', 'hud-tear', root);
    E.tear.style.display = 'none';
    E.end = el('div', 'hud-end', root, '<div class="end-text"></div><div class="end-seam"></div><div class="end-jp"></div>');
    E.endSeam = E.end.querySelector('.end-seam');
    E.endText = E.end.querySelector('.end-text');
    E.endJp = E.end.querySelector('.end-jp');
    E.end.style.display = 'none';

    // radio
    E.radio = el('div', 'hud-radio', I);
    const rh = el('div', 'rd-head', E.radio);
    E.rdWave = el('span', 'rd-wave', rh, '<i></i>'.repeat(RADIO_BARS));
    E.rdBars = [...E.rdWave.children];
    el('span', 'rd-name', rh, `${two(SPEAKER.en, SPEAKER.jp)}`);
    stat(el('span', 'rd-tag', rh), SPEAKER.tag);
    E.rdEn = el('div', 'rd-en', E.radio);
    E.rdJp = el('div', 'rd-jp', E.radio);
    E.radio.style.opacity = '0';

    coach = createCoach(game, I);

    // boot-in order at sortie: frame first, then the outer blocks, then the vitals (hud.frame)
    E.boot = [E.center, E.cmp, E.tl, E.wpn.LB, E.wpn.RB, E.wpn.L, E.wpn.R, E.vitals].map((o) => (o && o.box) || o);
    E.fixed = [E.vitals, E.wpns, E.obj, E.cmp, E.radio, E.boss, E.warn];
  }

  /** Boxes (px) of the instruments for the readout placement and marker fading. Reads the layout, so
   *  it only runs after something that can change a box: resize, first frame, new radio line, boss. */
  function measure() {
    stDirty = false;
    for (let i = 0; i < E.fixed.length; i++) {
      const r = E.fixed[i].getBoundingClientRect(), q = i * 4;
      stRect[q] = r.left; stRect[q + 1] = r.top; stRect[q + 2] = r.right; stRect[q + 3] = r.bottom;
    }
    const r = (act.on ? E.act : E.banner).getBoundingClientRect(), q = 28;
    stRect[q] = r.left; stRect[q + 1] = r.top; stRect[q + 2] = r.right; stRect[q + 3] = r.bottom;
  }

  // ------------------------------------------------------------------------------ helpers
  function logKill(a) {
    let slot = logs[0];
    for (const l of logs) if (l.t < slot.t) slot = l;
    slot.t = game.rawTime;
    // units that drop when the port grid dies are nobody's kill (mission.js uplinkLost)
    slot.name.textContent = `${a.name} ${a.uplinkLost ? 'OFFLINE' : 'DESTROYED'}`;
    slot.jp.textContent = a.uplinkLost ? `${unitJp(a.name, a.type)}が機能停止` : `${unitJp(a.name, a.type)}を撃破`;
    slot.el.style.order = String(Math.round(-slot.t * 100));
  }

  /** Alert chip in its fixed slot: fade in 80 ms / out 150 ms on the sim clock (snaps after a
   *  frame gap, so captures are exact); `dim` = blink phase (frame + chevrons only). */
  function warnChip(w, on, dim, dt) {
    if (dt >= TG.snap) w.a = on ? 1 : 0;
    else w.a = on ? Math.min(1, w.a + dt / WN_FADE.in) : Math.max(0, w.a - dt / WN_FADE.out);
    const q = Math.round(w.a * 20) / 20;
    set(w.el, 'opacity', q >= 1 ? '1' : q.toFixed(2));
    set(w.el, 'visibility', q > 0 ? 'visible' : 'hidden');
    flag(w.el, 'dim', on && dim);
  }

  /** Player rig's projected screen box (px) into `rig`, padded; false when off-screen/behind. */
  function projectRig(p, cam) {
    rig.on = false;
    if (!p || !p.alive || !p.root || !p.root.visible) return false;
    const o = p.root.position, r = Math.max(2.6, (p.radius || 2) * 1.5), h = p.height || 10;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i < 8; i++) {
      _rv.set(o.x + (i & 1 ? r : -r), o.y + (i & 2 ? h : 0), o.z + (i & 4 ? r : -r)).applyMatrix4(cam.matrixWorldInverse);
      if (_rv.z > -0.5) return false;
      _rv.applyMatrix4(cam.projectionMatrix);
      const x = (_rv.x * 0.5 + 0.5) * W, y = (-_rv.y * 0.5 + 0.5) * H;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    const pad = TG.rigPad * U;
    rig.x0 = x0 - pad; rig.y0 = y0 - pad; rig.x1 = x1 + pad; rig.y1 = y1 + pad; rig.on = true;
    return true;
  }

  function radioBars(barEls, lv, talking, now, dt) {
    const au = game.audio;
    const live = !!(au && au.unlocked && au.level);
    voiceLevels(lv, live ? au.level() : 0, live, talking, now, dt);
    for (let i = 0; i < barEls.length; i++) fill(barEls[i], lv[i], 'Y');
  }

  let bannerEnd = -9, radioEnd = -9;
  function nextBanner(now) {
    banner = banners.shift() || null;
    if (!banner) return;
    // Starts when it was queued (sim clock) unless another banner was still showing.
    bannerT = Math.min(now, Math.max(banner.t, bannerEnd));
    E.bnText.textContent = banner.text;
    E.bnJp.textContent = banner.jp;
    E.bnSub.textContent = banner.sub || '';
    E.banner.className = `hud-banner ${banner.kind}`;
    cache.delete(E.banner);
    stDirty = true;
  }

  function nextRadio(now) {
    const line = radio.queue.shift();
    if (!line) { radio.line = null; return; }
    radio.line = line; radio.t = Math.min(now, Math.max(line._t, radioEnd));
    E.rdEn.textContent = line.en;
    E.rdJp.textContent = jpWrap(line.jp);
    stDirty = true;
    if (game.audio.radio) game.audio.radio(line.hold, line); // LEDGER comm voice-over (audio lane; matched by line.en)
  }

  /** 1 = the act card has the screen: the objective box and the target plate step aside (the card carries
   *  the order itself, and stands where the first enemy's plate would open); 0 = both fully back. */
  function cardHold(now) {
    const over = act.t + ACT.hold + ACT.out;
    if (act.on) return now < over ? (act.held ? 1 : clamp01((now - act.t) / 0.2)) : 1 - clamp01((now - over) / ACT.after);
    if (now < act.wait) return 1;            // sortie: the first card opens 0.7 s in, no flash of the box before it
    return 1 - clamp01((now - act.end) / ACT.after);
  }

  /** Act title card: built once per 'mission:act' (stencil word + molten seam), animated in frame(). */
  function showAct(e) {
    const d = e.def, i = e.index;
    E.acNo.textContent = `ACT ${i + 1}`;
    E.acTitle.innerHTML = stencilSVG(d.act, { cls: 'act-svg', title: d.act, track: 11 });
    E.acJp.textContent = actJp(d);
    E.acObj.textContent = d.objective || d.title;
    E.acObjJp.textContent = jpWrap(orderJp(d));
    E.acPips.forEach((p, k) => { p.className = k < i ? 'done' : k === i ? 'on' : ''; });
    act.small = false; act.held = cardHold(game.rawTime) > 0; act.t = game.rawTime; act.on = true; act.wait = -9; stDirty = true;
  }

  /** Instruments as a physical panel: inertia against the rig's lateral speed, a kick on every hit,
   *  a short tear when lightning strikes (storm) or, rarely and weaker, on its own (storm, night). */
  function instFrame(now, dt, p, cam) {
    let x = 0, y = 0, op = 1, tearA = 0;
    if (motion > 0) {
      if (p) {
        const v = p.motor.vel, e = cam.matrixWorld.elements;
        const lat = v.x * e[0] + v.z * e[2];
        const wx = Math.max(-7, Math.min(7, -lat * 0.1)) * U, wy = Math.max(-5, Math.min(5, v.y * 0.09)) * U;
        const k = dt >= TG.snap ? 1 : 1 - Math.exp(-dt / 0.13);
        inst.x += (wx - inst.x) * k; inst.y += (wy - inst.y) * k;
        x = inst.x; y = inst.y;
      }
      const ha = now - hurt.t;
      if (ha >= 0 && ha < 0.4) { const k = (1 - ha / 0.4) * (1 - ha / 0.4) * hurt.amt * 8 * U; x += Math.sin(ha * 92) * k; y += Math.cos(ha * 71) * k * 0.7; }
      const mood = game.env && game.env.mood, storm = mood === 'storm';
      let k = 0;
      const ta = now - tear.t;
      if (ta >= 0 && ta < 0.3) k = tear.k * (1 - ta / 0.3);
      else if (storm || mood === 'night') {
        const per = storm ? 5.3 : 9.7, c = Math.floor(now / per), f = now - c * per;
        if (f < 0.14 && hash1(c) > 0.35) k = storm ? 0.5 : 0.3;
      }
      if (k > 0) {
        const n = Math.floor(now * 30);
        x += (hash1(n) - 0.5) * 9 * k * U; op = 1 - 0.22 * k * hash1(n + 91);
        tearA = 0.5 * k;
        set(E.tear, 'transform', `translateY(${(hash1(n + 17) * H * 0.9).toFixed(0)}px)`);
      }
      x *= motion; y *= motion; tearA *= motion;
    }
    set(E.inst, 'transform', Math.abs(x) < 0.25 && Math.abs(y) < 0.25 ? 'none' : `translate(${(Math.round(x * 2) / 2)}px,${(Math.round(y * 2) / 2)}px)`);
    set(E.inst, 'opacity', op >= 0.99 ? '' : op.toFixed(2));
    show(E.tear, tearA > 0.01);
    if (tearA > 0.01) set(E.tear, 'opacity', tearA.toFixed(2));
  }

  /** Nearest telegraphed eruption / shell that concerns the rig: arc on the reticle + warning chip. */
  let hzOn = false, hzIn = false, hzKind = '';
  const safeAt = (A, x, z) => !(A.meltAt(x, z) > 0) || onPlate(x, z);
  /** Bearing of the nearest ground that is not molten (16 directions, 1.5 m steps). */
  function safeBearing(A, x, z) {
    for (let d = 1.5; d <= 24; d += 1.5) for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      if (safeAt(A, x + Math.sin(a) * d, z + Math.cos(a) * d) && safeAt(A, x + Math.sin(a) * (d + 1.5), z + Math.cos(a) * (d + 1.5))) return a;
    }
    return melt.ang;
  }
  function hazardFrame(now, p) {
    // standing in a molten channel: the arrow turns blue and points to safe ground; gone the moment the rig is out
    const A = game.arena;
    melt.on = now < melt.t1 && p.alive && p.pos.y < HAZARD.melt.height && !!A && !!A.meltAt && !safeAt(A, p.pos.x, p.pos.z);
    if (melt.was && !melt.on) E.wn.hazard.a = 0;       // out of the melt: the chip goes at once, no fade
    melt.was = melt.on;
    flag(E.hzArc, 'safe', melt.on);
    if (melt.on) {
      if (now >= melt.next || now < melt.next - 1) { melt.next = now + 0.1; melt.ang = safeBearing(A, p.pos.x, p.pos.z); }
      hzOn = hzIn = true; hzKind = 'melt';
      show(E.hzArc, true);
      const rel = melt.ang - Math.atan2(_d.x, _d.z);
      set(E.hzArc, 'transform', `rotate(${(-Math.atan2(Math.sin(rel), Math.cos(rel))).toFixed(2)}rad)`);
      set(E.hzArc, 'opacity', '1');
      flag(E.hzArc, 'in', false);
      return;
    }
    let best = null, bd = Infinity;
    for (const h of haz) {
      if (now < h.t0 || now > h.t1) continue;
      const d = Math.hypot(h.x - p.pos.x, h.z - p.pos.z) - h.r;
      if (d < bd) { bd = d; best = h; }
    }
    hzOn = !!best && p.alive && bd < HAZ_NEAR;
    hzIn = hzOn && bd < 1.5;
    show(E.hzArc, hzOn);
    if (!hzOn) return;
    hzKind = best.kind;
    const dx = best.x - p.pos.x, dz = best.z - p.pos.z;
    const rel = Math.atan2(dx, dz) - Math.atan2(_d.x, _d.z);
    set(E.hzArc, 'transform', `rotate(${(-Math.atan2(Math.sin(rel), Math.cos(rel))).toFixed(2)}rad)`);
    set(E.hzArc, 'opacity', (hzIn ? 1 : 0.45 + 0.5 * clamp01(1 - bd / HAZ_NEAR)).toFixed(1));
    flag(E.hzArc, 'in', hzIn);
  }

  /** The arrival banner of this unit is up (or next): its panel opens when the banner has gone, never both. */
  function announcing(sid, now) {
    if (act.on) return false;
    if (banner && banner.unit === sid && now - bannerT < banner.seconds) return true;
    for (let i = 0; i < banners.length; i++) if (banners[i].unit === sid && now - banners[i].t < banners[i].seconds) return true;
    return false;
  }
  /** One priority mark at world position `at` + `up`: over the unit, or pinned to the frame edge with an arrow. */
  function priMark(i, kind, on, at, up, cam, heading, ppx, ppz) {
    const q = pris[i], b = priBlips[i];
    q.on = on;
    show(q.el, on);
    if (!on) { show(b, false); return; }
    set(q.el, 'class', PRI_CLS[kind]);
    set(q.name, 'text', pick(PRI[kind][0], PRI[kind][1]));
    num(q.dist, Math.round(Math.hypot(at.x - ppx, at.z - ppz)), F.m2);
    _v.set(at.x, at.y + up, at.z).applyMatrix4(cam.matrixWorldInverse);
    const behind = _v.z > -0.5, vx = _v.x, vz = _v.z;
    if (!behind) _v.applyMatrix4(cam.projectionMatrix);
    let x = (_v.x * 0.5 + 0.5) * W, y = (-_v.y * 0.5 + 0.5) * H - 22 * U;
    const out = behind || x < W * 0.08 || x > W * 0.92 || y < H * 0.2 || y > H * 0.7;
    if (out) {
      const a = behind ? Math.atan2(vx, -vz * 0.5) : Math.atan2(x - W * 0.5, H * 0.45 - y);
      x = W * 0.5 + Math.sin(a) * W * 0.3; y = H * 0.45 - Math.cos(a) * H * 0.24;
      set(q.ico, 'transform', `translate(${(Math.sin(a) * 6.4).toFixed(1)}rem,${(-Math.cos(a) * 2.4).toFixed(1)}rem) rotate(${a.toFixed(2)}rad)`);
    } else set(q.ico, 'transform', 'none');
    flag(q.el, 'edge', out);
    q.x = x; q.y = y;
    set(q.el, 'transform', `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`);
    let rel = Math.atan2(at.x - ppx, -(at.z - ppz)) * DEG - heading;
    rel = ((rel + 540) % 360) - 180;
    show(b, true);
    set(b, 'class', kind === 'supply' ? 'blip pr sup' : 'blip pr');
    set(b, 'transform', `translateX(${((CMP.half + Math.max(-CMP.span, Math.min(CMP.span, rel)) * CMP.ppd) * U).toFixed(1)}px)`);
  }

  const api = {
    name: 'hud',
    /** The act title card exists: mission.js then skips its plain-banner fallback. */
    actCard: true,
    order: 900,
    get root() { return root; },
    /** Debug / probe: last target-readout placement inputs and result (px). */
    get _readout() { return { ...tgDbg, rects: Array.from(tgRects.subarray(0, tgDbg.n * 4)), out: { ...tgOut }, hold: { ...tgHold }, pos: { ...tgPos, actor: undefined }, U, W, H }; },
    async init(g) {
      await loadFonts(g);
      build(g.overlay);
      g.hud = api;
      forced = g.params.hud; // null = automatic
      const ui = g.overlay;
      const resize = () => {
        W = window.innerWidth || 1280; H = window.innerHeight || 720;
        uiLayout(W, H, L_); U = L_.U;
        ui.classList.toggle('ui-narrow', L_.narrow); ui.classList.toggle('ui-mid', L_.mid); ui.classList.toggle('ui-wide', L_.wide);
        ui.classList.toggle('mn-mid', L_.menuMid); ui.classList.toggle('mn-wide', L_.menuWide);
        ui.style.setProperty('--menu-zoom', L_.zoom.toFixed(3));
        stDirty = true;
      };
      resize();
      const still = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
      if (still && still.matches) motion = 0;
      g.events.on('game:resize', resize);
      g.events.on('game:state', () => api._applyVisibility());
      g.events.on('actor:hit', (e) => {
        const p = g.player;
        if (!p) return;
        if (e.target === p) {
          if (e.result && e.result.damage > 0) { hurt.t = g.rawTime; hurt.amt = Math.min(1, 0.35 + e.result.damage / 900); }
        } else if (e.hit && e.hit.source === p && e.result && e.result.damage > 0) {
          hitFx.t = g.rawTime; hitFx.kill = !!e.result.killed;
        }
      });
      g.events.on('actor:killed', (e) => { if (e.team === 'enemy' && e.actor) logKill(e.actor); });
      g.events.on('input:action', (e) => api._device(e.source === 'gamepad'));
      g.events.on('player:repair', () => { coach.ctx.kitsUsed = true; });
      g.events.on('weapon:fired', (e) => { if (e.owner === g.player && wpnFlash[e.slot] !== undefined) { wpnFlash[e.slot] = g.rawTime; if (e.slot === 'R') coach.ctx.fired = true; else if (e.slot === 'LB') coach.ctx.missile = true; else if (e.slot === 'RB') coach.ctx.heavyHit = true; } });
      // the weapon's model name only shows briefly after a reload (combat view: slot + ammo + bar)
      g.events.on('weapon:reloaded', (e) => { if (e.owner === g.player && nameT[e.slot] !== undefined) nameT[e.slot] = g.rawTime; });
      g.events.on('mission:stage', (e) => {
        objFx.t = g.rawTime; objFx.stage = e.stage;
        for (const h of haz) h.t1 = -9;
        // the act start is saved (never for the opening act: that is just the mission start)
        if (e.stage > 0 && e.checkpoint && g.state === 'playing') { const k = g.mission && g.mission._retry; if (!k) api.toast('CHECKPOINT SAVED', 'チェックポイント記録'); }
        // A new phase supersedes older radio traffic (the mission queues the phase's own line
        // right after this event), so subtitles always match the current fight.
        radio.queue.length = 0;
        if (radio.line) { radio.line = null; radioEnd = g.rawTime; set(E.radio, 'opacity', '0'); }
      });
      g.events.on('mission:act', showAct);
      g.events.on('env:lightning', (e) => { tear.t = g.rawTime; tear.k = Math.min(1, 0.4 + 0.6 * ((e && e.strength) || 0)); });
      g.events.on('hazard:warn', (e) => {
        if (e.kind === 'melt') { melt.t1 = g.rawTime + (e.seconds || 1) + 0.15; return; }
        let s = haz[0];
        for (const h of haz) if (h.t1 < s.t1) s = h;
        s.x = e.pos.x; s.z = e.pos.z; s.r = e.radius || 8; s.kind = e.kind || 'slag'; // (the payload object is reused)
        s.t0 = g.rawTime; s.t1 = g.rawTime + (e.seconds || 1.5) + (s.kind === 'slag' ? 0.9 : 0.1);
      });
      g.events.on('mission:progress', () => { objFx.t = g.rawTime; });
      api._applyVisibility();
    },
    reset() {
      banners.length = 0; banner = null; bannerT = -1; bannerEnd = -9; radioEnd = -9;
      radio.queue.length = 0; radio.line = null; radio.t = -9;
      end.status = ''; end.t = -9;
      hitFx.t = -9; hurt.t = -9; objFx.t = -9; lastNow = 0;
      for (const k in wpnFlash) wpnFlash[k] = -9;
      // live sortie: names show during the boot-in; staged captures show the settled combat HUD
      for (const k in nameT) nameT[k] = game.manual ? -9 : game.rawTime + 0.6;
      for (const k in E.wn) { const w = E.wn[k]; w.a = 0; w.on = false; w.el.style.opacity = '0'; w.el.style.visibility = 'hidden'; }
      rig.on = false;
      for (const l of logs) { l.t = -9; l.el.style.display = 'none'; }
      for (const d of dmg) { d.t = -9; d.el.style.opacity = '0'; }
      for (const b of bars) { b.g = -1; b.v = 1; b.drop = -9; }
      tgPos.side = -1; tgPos.actor = null; tgPos.shown = false; tgPos.alpha = 1; tgHold.side = -1; tgHold.t = 0;
      act.t = -9; act.on = false; act.end = -9; act.wait = game.manual ? -9 : game.rawTime + 1; E.act.style.display = 'none'; toast.t = -9; tear.t = -9; inst.x = inst.y = 0; stDirty = true; bossPrev = '';
      for (const h of haz) { h.t0 = -9; h.t1 = -9; }
      melt.t1 = -9; melt.on = false; spotMark = false; bossT = -9; foeDown = objFar = false; coach.reset();
      rdLv.fill(0); acsVis = 0; mode.init = false; mode.t = -9;
      cache.clear();
      E.banner.style.opacity = '0'; E.radio.style.opacity = '0'; E.end.style.display = 'none';
    },
    /** OPTIONS: interface language 'ja' | 'en' | 'both' (text.js; the class on #ui does the rest). */
    setLang(v) {
      setUiLang(v);
      for (const l of ['ja', 'en', 'both']) game.overlay.classList.toggle(`ui-${l}`, l === uiLang());
      for (const s of statics) s[0].textContent = word(s[1]);
      cache.clear(); stDirty = true;
    },
    /** OPTIONS: first-sortie prompts on / off (coach.js). */
    setPrompts(v) { coach.setOn(v); },
    get coach() { return coach; },
    /** Key caps follow the device that was used last. */
    _device(isPad) {
      if (pad === isPad) return;
      pad = isPad;
      for (const s of SLOTS) E.wpn[s].key.innerHTML = keyCap(W_ACT[s], pad);
      E.kitKey.innerHTML = keyCap('repair', pad);
      coach.setPad(pad);
      game.overlay.classList.toggle('ui-pad', pad);
    },
    setVisible(v) { forced = v; api._applyVisibility(); },
    /** OPTIONS: HUD movement (inertia, hit kick, interference) follows CAMERA SHAKE, 0..1. */
    setMotion(v) { motion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : Math.max(0, Math.min(1, v)); },
    /** Short note in the top right corner (checkpoint saved). */
    toast(en, jp) { E.tsEn.textContent = en; E.tsJp.textContent = jp; toast.t = game.rawTime; },
    /** Staged shots: drop the act title card (it would cover the state being shown). */
    skipActCard() { act.on = false; act.end = -9; show(E.act, false); stDirty = true; },
    /** OPTIONS: overall HUD opacity (0.5..1). */
    setOpacity(v) { if (root) root.style.opacity = v >= 0.999 ? '' : String(Math.max(0.5, Math.min(1, v))); },
    /** OPTIONS: radio subtitles 'off' | 's' | 'm' | 'l' (the speaker tag + visualiser stay). */
    setSubtitles(mode) { if (E.radio) E.radio.className = `hud-radio sub-${mode === 'off' || mode === 's' || mode === 'l' ? mode : 'm'}`; stDirty = true; },
    _applyVisibility() {
      const st = game.state;
      const auto = st === 'playing'; // pause / results screens cover the view
      visible = forced === null || forced === undefined ? auto : forced;
      root.style.display = visible ? '' : 'none';
      stDirty = true;
    },
    callout(text, jp = '', kind = 'info', seconds = 2.2) {
      if (PERSISTENT.has(text)) return; // shown by the warning chips
      const c = gloss(text, jp, kind, seconds);
      if (c.mark === 'spotter') spotMark = true;
      if (c.card) { bossT = game.rawTime; return; }   // no name card: the unit's panel opens with it and takes the emphasis
      banners.push({ text: c.text, jp: c.jp, kind: c.kind, seconds: c.seconds, sub: '', t: game.rawTime, unit: c.unit });
      if (banners.length > 4) banners.shift();
    },
    /** Objective banner with the new objective as a sub-line. */
    objectiveBanner(title, jp, sub, seconds = 3) {
      banners.push({ text: title, jp, kind: 'info', seconds, sub, t: game.rawTime });
    },
    radio(key) {
      const line = typeof key === 'string' ? RADIO[key] : key;
      if (!line) return;
      // (audio lane) hold the subtitle at least as long as LEDGER's recorded line + squelch tail
      const vo = game.audio.voDuration ? game.audio.voDuration(line) : 0;
      radio.queue.push({ en: line.en, jp: line.jp, hold: Math.max(line.hold, vo ? vo + 0.35 : 0), _t: game.rawTime });
      if (radio.queue.length > 3) radio.queue.shift();
    },
    endCard(status, jp) { end.status = status; end.jp = jp; end.t = game.rawTime; },
    damageFrom(point) {
      const p = game.player;
      if (!p) return;
      // Bearing relative to the aim (sim rate; the render camera may be stale between frames).
      if (p.getAimDir) p.getAimDir(_d); else game.camera.getWorldDirection(_d);
      const camYaw = Math.atan2(_d.x, _d.z);
      const hitYaw = Math.atan2(point.x - p.pos.x, point.z - p.pos.z);
      let rel = hitYaw - camYaw;
      rel = Math.atan2(Math.sin(rel), Math.cos(rel));
      let slot = dmg[0];
      for (const d of dmg) if (d.t < slot.t) slot = d;
      slot.t = game.rawTime;
      slot.angle = -rel; // screen: clockwise positive
      hurt.t = game.rawTime; hurt.amt = Math.max(hurt.amt, 0.5);
    },

    frame() {
      if (!visible || !root) return;
      const g = game, p = g.player;
      const now = g.rawTime;
      const dt = Math.min(0.1, Math.max(0, now - lastNow));
      lastNow = now;
      const blink = ((now * 5) | 0) % 2 === 0;
      const fast = ((now * 8) | 0) % 2 === 0;
      const cx = W * 0.5, cy = H * 0.5;
      const m = g.mission;
      const lock = g.lockon;
      const tgt = lock && lock.target && lock.target.alive ? lock.target : null;
      let warnOn = false;
      const hold = cardHold(now);

      // ---- objective
      let objType = null;
      if (m) {
        const L = m.logic, o = L.objective();
        const active = m.status === 'active';
        objType = active && L.current ? L.current.target : null;
        set(E.objTitle, 'text', m.status === 'complete' ? 'MISSION COMPLETE' : m.status === 'failed' ? 'MISSION FAILED' : o.title);
        set(E.objJp, 'text', m.status === 'complete' ? '作戦完了' : m.status === 'failed' ? '作戦失敗' : orderJp(L.current) || o.jp);
        num(E.objPhase, L.stages.length * 100 + Math.min(L.stage, L.stages.length - 1) + 1, F.phase);
        const cur = L.current;
        set(E.objAct, 'text', cur ? cur.act : '');
        for (let i = 0; i < E.objActs.length; i++) set(E.objActs[i], 'class', i < L.stage ? 'done' : i === L.stage && active ? 'on' : '');
        if (active && o.count > 1) {
          const key = o.progress * 100 + o.count;
          let c = cache.get(E.objPips); if (!c) { c = {}; cache.set(E.objPips, c); }
          if (c.h !== key) { c.h = key; E.objPips.innerHTML = '<i class="on"></i>'.repeat(o.progress) + '<i></i>'.repeat(Math.max(0, o.count - o.progress)); }
          num(E.objCount, key, F.count);
        } else {
          const key = active ? -1 : -2;
          let c = cache.get(E.objPips); if (!c) { c = {}; cache.set(E.objPips, c); }
          if (c.h !== key) { c.h = key; E.objPips.innerHTML = ''; }
          num(E.objCount, key, F.count);
        }
        num(E.clock, Math.floor(L.time), F.mmss);
        const left = L.timeLimit > 0 ? L.timeLimit - L.time : Infinity;
        num(E.clockLim, left < 180 ? L.timeLimit : 0, F.limit);   // the limit only matters near the end
        flag(E.obj, 'flash', now - objFx.t < 0.9 && blink);
        set(E.obj, 'opacity', hold > 0 ? (1 - Math.round(hold * 20) / 20).toFixed(2) : '');
        flag(E.obj, 'late', L.timeLimit > 0 && L.timeLimit - L.time < 60);
      }

      // ---- HUD boot-in at sortie (live play only: staged captures always show the settled HUD)
      if (m && !g.manual) {
        const t = m.logic.time;
        if (t < BOOT.total + 0.2) {
          for (let i = 0; i < E.boot.length; i++) {
            const k = clamp01((t - BOOT.delay - i * BOOT.step) / BOOT.fade);
            set(E.boot[i], 'opacity', k >= 1 ? '' : (((k * 20) | 0) / 20).toFixed(2));
          }
        }
      }

      // ---- kill log
      for (const l of logs) {
        const age = now - l.t;
        const on = age >= 0 && age < 4.5;
        show(l.el, on);
        if (on) set(l.el, 'opacity', String(age < 3.8 ? 1 : Math.max(0, (4.5 - age) / 0.7).toFixed(2)));
      }

      if (p) {
        const mo = p.motor;
        // ---- vitals
        const apF = p.ap / p.apMax;
        num(E.apNum, Math.ceil(p.ap), fmtInt);
        barSet(E.apBar, apF, now, dt);
        flag(E.vitals, 'ap-low', apF < 0.3);
        flag(E.vitals, 'ap-pulse', apF < 0.3 && blink);
        barSet(E.acsBar, p.acs.frac, now, dt);
        // own STAGGER row: always drawn; the label brightens 60% -> 100% (0.15 s) while it holds
        const acsOn = p.acs.frac > 0.01 || p.acs.staggered;
        if (dt >= TG.snap) acsVis = acsOn ? 1 : 0; // first frame after a gap (captures): no half fade
        else acsVis = acsOn ? Math.min(1, acsVis + dt / 0.15) : Math.max(0, acsVis - dt / 0.6);
        set(E.acsLbl, 'opacity', (0.6 + 0.4 * acsVis).toFixed(2));
        flag(E.vitals, 'acs-on', acsOn);
        flag(E.vitals, 'stagger', p.acs.staggered);
        barSet(E.enBar, mo.en.frac, now, dt);
        flag(E.vitals, 'redline', mo.en.redline);
        flag(E.vitals, 'redline-blink', mo.en.redline && fast);
        // QB cooldown sweep inside the EN bar (full right after a quick boost, gone when ready)
        const qbCd = mo.cfg.qbCooldown || 0.5;
        fill(E.enQB, clamp01(mo.qbCooldown / qbCd));
        // boost mode tag: only on a change (BOOST on / off, ASSAULT BOOST), 1.5 s envelope
        if (!mode.init) { mode.init = true; mode.boost = mo.boostOn; mode.ab = mo.abActive; }
        if (mo.abActive !== mode.ab || mo.boostOn !== mode.boost) {
          const txt = mo.abActive && !mode.ab ? 'ASSAULT BOOST' : mo.boostOn !== mode.boost ? (mo.boostOn ? 'BOOST' : 'BOOST OFF') : '';
          mode.ab = mo.abActive; mode.boost = mo.boostOn;
          if (txt) { set(E.vTag, 'text', word(txt)); mode.t = now; }
        }
        { const ta = now - mode.t;
          const k = ta < 0 || ta >= 1.5 ? 0 : ta < 0.15 ? ta / 0.15 : ta > 1.1 ? (1.5 - ta) / 0.4 : 1;
          set(E.vTag, 'opacity', (Math.round(k * 20) / 20).toFixed(2)); }
        // speed / altitude
        num(E.spd, Math.round(Math.hypot(mo.vel.x, mo.vel.y, mo.vel.z) * 3.6), F.spd);
        flag(E.vitals, 'boosting', mo.abActive);
        num(E.alt, Math.max(0, Math.round(p.pos.y - g.physics.groundHeight(p.pos.x, p.pos.z))), F.spd);

        // ---- weapons
        let cue = 0, cueF = 0, cueN = -1;      // 1 low, 2 reload, 3 empty (rifle only)
        for (const s of SLOTS) {
          const slot = p.loadout.slots[s], o = E.wpn[s];
          if (!slot) continue;
          const d = slot.def;
          set(o.label, 'text', word(d.label));
          set(o.name, 'text', d.name);
          let state = '', wmask = 0;
          if (d.type === 'blade') {
            set(o.mag, 'text', '');
            set(o.res, 'text', '');
            if (slot.bladePhase) { state = 'ACTIVE'; wmask = 1; coach.ctx.heavyHit = true; }
            else if (slot.cooldownT > 0) { state = 'CHARGING'; wmask = 1; }
            else state = 'READY';
          } else {
            num(o.mag, slot.mag === Infinity ? -1 : slot.mag, F.mag);
            num(o.res, slot.ammo === Infinity ? -1 : slot.ammo, F.res);
            if (slot.ammo <= 0 && !(slot.mag > 0)) { state = 'EMPTY'; wmask = 2; }
            else if (slot.reloadT > 0) { state = 'RELOAD'; wmask = 1; }
            else if (d.magSize > 4 && slot.mag <= d.magSize * LOW_MAG) wmask = 32;
            if (s === 'R') {
              if (slot.ammo <= 0 && !(slot.mag > 0)) cue = 3;
              else if (slot.reloadT > 0) { cue = 2; cueF = slot.readyFrac; }
              else if (wmask & 32) { cue = 1; cueF = slot.mag / d.magSize; cueN = slot.mag; }
            }
          }
          set(o.state, 'text', state && word(state));
          const frac = slot.readyFrac;
          fill(o.bar.fill, frac);
          let locks = 0;
          if (o.pips) {
            locks = lock ? lock.missileLocks.length : 0;
            for (let i = 0; i < 4; i++) flag(o.pips[i], 'on', i < locks);
          }
          const named = now - nameT[s] < NAME_SHOW && now >= nameT[s];
          mods(o.box, 'hud-weapon', W_MODS, wmask | (now - wpnFlash[s] < 0.09 ? 4 : 0) | (locks ? 8 : 0) | (named ? 16 : 0));
        }

        // ammo cue at the reticle: nothing at all until the rifle needs attention
        cueOn = cue > 0;
        show(E.rtCue, cueOn);
        mods(E.reticle, 'reticle', RT_MODS, (tgt ? 1 : 0) | (rtMerged ? 2 : 0) | (cueOn ? 4 : 0) | (cue === 1 || cue === 3 ? 8 : 0));
        if (cueOn) {
          set(E.rtCue, 'class', cue === 2 ? 'rt-cue busy' : 'rt-cue low');
          set(E.rtCueT, 'text', word(cue === 1 ? 'LOW' : cue === 2 ? 'RELOAD' : 'EMPTY'));
          num(E.rtCueN, cueN, F.low);
          set(E.rtArc, 'strokeDashoffset', String(100 - Math.round(clamp01(cueF) * 100)));
        }

        // ---- warnings (fixed slots; only frames / chevrons blink, the text never dims)
        // Missile alert from LAUNCH at any range: every enemy missile whose target is the player
        // (projectiles.incomingMissiles only counts them after the homing delay within 260 m).
        let inc = 0;
        const pr = g.projectiles;
        if (pr) {
          if (pr.activeList && pr.activeCount) {
            const L = pr.activeList(), nP = pr.activeCount();
            for (let i = 0; i < nP; i++) { const q = L[i]; if (q.kind === 'missile' && q.target === p && q.team !== 'player') inc++; }
          }
          if (pr.incomingMissiles > inc) inc = pr.incomingMissiles;
        }
        // pre-alert during the rival rig's missile tell (shoulder glint, ~0.7 s before the salvo)
        const bs = g.enemies && g.enemies.boss;
        const lockWarn = inc === 0 && !!(bs && bs.alive && bs.atk === 'missiles' && bs.atkStage === 'tell');
        hazardFrame(now, p);
        const hzChip = hzOn && inc === 0 && !lockWarn;
        if (hzChip) {
          const hot = hzKind === 'melt';
          set(E.wn.hazard.en, 'text', hot ? 'MOLTEN SLAG' : hzIn ? 'EVACUATE' : hzKind === 'mortar' ? 'SHELLS INCOMING' : 'ERUPTION');
          set(E.wn.hazard.jp, 'text', hot ? '溶融スラグ：矢印の方へ離れろ' : hzIn ? '退避せよ' : hzKind === 'mortar' ? '砲撃警報' : '噴出警報');
        }
        warnChip(E.wn.hazard, hzChip, !fast, dt);
        const apCrit = p.alive && apF < 0.25;
        if (inc > 0) num(E.wn.missile.n, inc, F.times);
        warnChip(E.wn.missile, inc > 0, !fast, dt);
        warnChip(E.wn.lockwarn, lockWarn, !fast, dt);
        warnChip(E.wn.stagger, p.acs.staggered, !blink, dt);
        warnChip(E.wn.en, mo.en.redline && !p.acs.staggered, !blink, dt);
        warnChip(E.wn.ap, apCrit, !blink, dt);
        warnOn = inc > 0 || lockWarn || p.acs.staggered || mo.en.redline || apCrit || hzChip;

        // ---- kits / system
        { let c = cache.get(E.kitPips); if (!c) { c = {}; cache.set(E.kitPips, c); }
          if (c.k !== p.repairKits) { c.k = p.repairKits; E.kitPips.innerHTML = '<i class="on"></i>'.repeat(p.repairKits) + '<i></i>'.repeat(Math.max(0, 3 - p.repairKits)); } }
        flag(E.kits, 'none', p.repairKits <= 0);
        flag(E.sysAssist, 'on', !!(p.controller && p.controller.hardLock));

        // ---- damage vignette
        const ha = now - hurt.t;
        const hurtA = ha < 0.6 ? hurt.amt * (1 - ha / 0.6) : 0;
        const lowA = p.alive && apF < 0.3 ? 0.18 + 0.12 * Math.sin(now * 5) : 0;
        set(E.hurt, 'opacity', Math.max(hurtA, lowA).toFixed(2));
      }

      // ---- boss panel
      const sid = m && m.logic.current ? m.logic.current.id : '';
      const boss = !g.enemies ? null : sid === 'boss' ? g.enemies.boss : sid === 'heavy' ? g.enemies.heavy : null;
      const bossOn = !!(boss && boss.alive && boss.spawned !== false) && (bossPrev === sid || !announcing(sid, now));
      if (bossOn && !bossPrev) bossT = now;
      const bkey = bossOn ? sid : '';
      if (bkey !== bossPrev) { bossPrev = bkey; stDirty = true; E.bsAp.g = E.bsSh.g = -1; }
      show(E.boss, bossOn);
      if (bossOn) {
        const heavy = sid === 'heavy';
        set(E.bsName, 'text', boss.name);
        set(E.bsJp, 'text', uiLang() === 'ja' ? BIG_JP[sid] : KIND_JP[sid]);
        flag(E.boss, 'intro', now - bossT < BOSS_INTRO);
        const tag = boss.phase >= 1 ? PHASE_TAG[sid] : null;
        show(E.bsTag, !!tag);
        if (tag && E.bsTag.dataset.k !== sid) { E.bsTag.dataset.k = sid; E.bsTag.innerHTML = two(tag[0], tag[1]); }
        barSet(E.bsAp, boss.ap / boss.apMax, now, dt);
        barSet(E.bsAcs, boss.acs.frac, now, dt);
        num(E.bsApNum, Math.ceil(boss.ap), fmtInt);
        flag(E.boss, 'stagger', boss.acs.staggered);
        flag(E.boss, 'blink', boss.acs.staggered && !fast);
        if (cache.get(E.bsLbl)?.st !== boss.acs.staggered) {
          set(E.bsLbl, 'st', boss.acs.staggered);
          E.bsLbl.innerHTML = boss.acs.staggered ? two('STAGGERED', '体勢崩壊') : two('STAGGER', '体勢');
        }
        flag(E.boss, 'heavy', heavy);
        show(E.bsShield, heavy && !tag && boss.shieldFrac !== undefined);   // the plate is gone once the core overloads
        if (heavy && boss.shieldFrac !== undefined) {
          barSet(E.bsSh, boss.shieldFrac, now, dt);
          flag(E.bsShield, 'down', !boss.shieldUp);
        }
      }

      // ---- markers, target readout, compass blips, threat arrows
      const cam = g.camera;
      cam.updateMatrixWorld(); // camera placed this frame; renderer refreshes matrices later
      cam.getWorldDirection(_d);
      const heading = ((Math.atan2(_d.x, -_d.z) * DEG) + 360) % 360;
      set(E.cmpStrip, 'transform', `translateX(${((CMP.half - (heading + 180) * CMP.ppd) * U).toFixed(1)}px)`);
      num(E.cmpHead, Math.round(heading) % 360, F.head);

      instFrame(now, dt, p, cam);
      if (stDirty) measure();

      let mi = 0, ai = 0, bi = 0, tgtIdx = -1;
      let tgtX = 0, tgtY = 0, tgtOn = false, tgtMIdx = -1;
      let objBest = null, objDist = Infinity, link = null; foeDown = false;
      const ppx = p ? p.pos.x : 0, ppz = p ? p.pos.z : 0;
      for (const a of g.actors) {
        if (a === p || !a.alive || !a.targetable || a.team === 'player') continue;
        const dx = a.pos.x - ppx, dz = a.pos.z - ppz;
        const dist = Math.hypot(dx, dz);
        const isObj = objType !== null && (a.missionType || a.type) === objType;
        if (isObj && dist < objDist) { objDist = dist; objBest = a; }
        if (a.linkSaid && a.linkUp) link = a.link;                       // a relay that just refused the shot names its keeper
        if (dist < 110 && a.type !== 'drone' && a.acs && a.acs.staggered) foeDown = true;
        // compass blip
        if (bi < BLIPS && dist < 420) {
          let rel = Math.atan2(dx, -dz) * DEG - heading;
          rel = ((rel + 540) % 360) - 180;
          if (Math.abs(rel) < CMP.span) {
            const b = blips[bi++];
            show(b, true);
            set(b, 'transform', `translateX(${((CMP.half + rel * CMP.ppd) * U).toFixed(1)}px)`);
            mods(b, 'blip', BLIP_MODS, a.type === 'boss' || a.type === 'heavy' ? 1 : isObj ? 2 : 0);
          }
        }
        a.aimPoint(_p);
        _v.copy(_p).applyMatrix4(cam.matrixWorldInverse);
        const vz = _v.z;
        _v.copy(_p).project(cam);
        const onScreen = vz < -0.5 && _v.x > -1 && _v.x < 1 && _v.y > -1 && _v.y < 1;
        if (onScreen) {
          if (mi >= MARKERS) continue;
          const mk = markers[mi];
          const x = (_v.x * 0.5 + 0.5) * W, y = (-_v.y * 0.5 + 0.5) * H;
          mkXY[mi * 2] = x; mkXY[mi * 2 + 1] = y;
          const mr = mi * 4;
          if (a === tgt) tgtIdx = mi;
          mi++;
          show(mk.el, true);
          set(mk.el, 'transform', `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`);
          const lp = a.lockProgress || 0;
          const mIdx = lock ? lock.missileLocks.indexOf(a) : -1;
          const far = dist > 360;
          let occl = false;
          if (a === tgt) { tgtOn = true; tgtX = x; tgtY = y; tgtMIdx = mIdx; }
          else {
            // (enemy-ai r3, critic S: diamonds centred on 15-30 px walkers hid them) the non-locked
            // chevron floats ~8 px above the unit's screen-space head, never on the body
            _hd.set(a.pos.x, a.pos.y + (a.markerTop !== undefined ? a.markerTop : (a.height || 4)), a.pos.z).project(cam);
            const hy = (-_hd.y * 0.5 + 0.5) * H;
            const mt = Math.max(-140, Math.min(-6, hy - y - 8 * U));
            set(mk.dia, 'marginTop', `${mt.toFixed(0)}px`);
            // visible box for the readout placement: lock ticks + digit, or chevron down to the unit
            const kp = TG.keep * U;
            mkR[mr] = x - kp; mkR[mr + 2] = x + kp; mkR[mr + 3] = y + kp;
            mkR[mr + 1] = lp > 0.01 || mIdx >= 0 ? y - kp : Math.min(y - kp, y + mt - 10 * U);
            // a marker inside a fixed HUD block (weapon plates, SPD/ALT, vitals) fades to 35% and
            // drops its range text, so it never fights the block's own text
            const lockR = lp > 0.01 || mIdx >= 0 ? 14 * U : 0, my = lockR ? y : y + mt, r = lockR || 6 * U;
            for (let j = 0; j < (radio.line ? ST_FIXED + 1 : ST_FIXED) && !occl; j++) {
              const s = j * 4;
              occl = overlap(x - r, my - r, x + r, my + r, stRect[s], stRect[s + 1], stRect[s + 2], stRect[s + 3]) > 0;
            }
          }
          mods(mk.el, 'mk', MK_MODS, (a === tgt ? 1 : 0) | (lp > 0.01 ? 2 : 0) | (mIdx >= 0 ? 4 : 0) | (isObj ? 8 : 0) | (a.type === 'boss' ? 16 : 0) | (far ? 32 : 0) | (a.acs && a.acs.staggered ? 64 : 0) | (occl ? 128 : 0) | (a.type === 'heavy' ? 256 : 0));
          // missile lock: 4 corner ticks light up clockwise with the lock progress
          // (on the FCS target the bracket corners carry the same count instead: one symbol)
          const lkN = mIdx >= 0 ? 4 : Math.min(4, Math.floor(lp * 4 + 1e-3));
          if (a === tgt) set(mk.brk, 'class', BRK_CLS[lkN]);
          else set(mk.lk, 'class', LK_CLS[lkN]);
          num(mk.idx, mIdx + 1, F.idx);
          num(mk.dist, a === tgt || occl ? -1 : Math.round(dist), F.dist);
        } else if (ai < ARROWS && dist < THREAT_RANGE) {
          // off-screen threat arrow on an ellipse around the reticle
          _v.copy(_p).applyMatrix4(cam.matrixWorldInverse);
          let ang = Math.atan2(_v.x, _v.y);
          if (vz > 0 && Math.abs(_v.x) < 1e-3 && Math.abs(_v.y) < 1e-3) ang = Math.PI;
          const ar = arrows[ai++];
          const ex = cx + Math.sin(ang) * W * 0.36, ey = cy - Math.cos(ang) * H * 0.38;
          show(ar, true);
          set(ar, 'transform', `translate3d(${ex.toFixed(1)}px,${ey.toFixed(1)}px,0) rotate(${ang.toFixed(3)}rad)`);
          mods(ar, 'arw', ARW_MODS, (a.type === 'boss' || a.type === 'heavy' ? 1 : 0) | (dist < 90 ? 2 : 0));
        }
      }
      for (let i = mi; i < MARKERS; i++) show(markers[i].el, false);
      for (let i = ai; i < ARROWS; i++) show(arrows[i], false);
      for (let i = bi; i < BLIPS; i++) show(blips[i], false);

      // ---- priority marks: the thing a tactical callout just named
      {
        const sp = spotMark && m && m.spawner ? m.spawner.spotter : null, pod = m ? m.supply : null;
        priMark(0, 'spotter', !!(sp && sp.alive), sp ? sp.pos : null, sp ? sp.markerTop || 9 : 0, cam, heading, ppx, ppz);
        priMark(1, 'link', !!link, link ? link.pos : null, link ? link.markerTop || 9 : 0, cam, heading, ppx, ppz);
        priMark(2, 'supply', !!(pod && pod.state !== 'idle'), pod ? pod.pos : null, 8, cam, heading, ppx, ppz);
      }
      objFar = objDist > 150 && objDist < 1e6;

      // objective bearing on the compass
      if (objBest) {
        let rel = Math.atan2(objBest.pos.x - ppx, -(objBest.pos.z - ppz)) * DEG - heading;
        rel = ((rel + 540) % 360) - 180;
        const clampRel = Math.max(-CMP.span, Math.min(CMP.span, rel));
        show(E.cmpObj, true);
        set(E.cmpObj, 'transform', `translateX(${((CMP.half + clampRel * CMP.ppd) * U).toFixed(1)}px)`);
        flag(E.cmpObj, 'edge', clampRel !== rel);
        num(E.cmpObjDist, Math.round(objDist), F.m);
      } else show(E.cmpObj, false);

      // target readout beside the lock brackets: collision-tested placement + slot hysteresis
      // (layout.js); a slot change fades out, jumps and fades in (never glides over the target)
      let tgShow = tgtOn && hold < 1, ldOn = false;
      if (tgtOn) {
        const isHeavy = tgt.type === 'heavy', isBoss = isHeavy || tgt.type === 'boss';
        const tw = (isBoss ? TG.wBoss : TG.w) * U, th = (isBoss ? TG.hBoss : TG.h) * U;
        const k = TG.brk * U * (isHeavy ? TG.heavyK : isBoss ? TG.bossK : 1), pad = TG.pad * U;
        let n = 0, no = 0;
        // HARD: own bracket (+ pad), own lock-order digit, every other marker, the reticle
        n = pushRect(tgRects, n, tgtX - k - pad, tgtY - k - pad, tgtX + k + pad, tgtY + k + pad);
        if (tgtMIdx >= 0) { const q = isHeavy ? TG.idxHeavy : isBoss ? TG.idxBoss : TG.idx; n = pushRect(tgRects, n, tgtX + q[0] * U, tgtY + q[1] * U, tgtX + q[2] * U, tgtY + q[3] * U); }
        for (let i = 0; i < mi; i++) {
          if (i === tgtIdx) continue;
          n = pushRect(tgRects, n, mkR[i * 4], mkR[i * 4 + 1], mkR[i * 4 + 2], mkR[i * 4 + 3]);
          tgOthers[no * 2] = mkXY[i * 2]; tgOthers[no * 2 + 1] = mkXY[i * 2 + 1]; no++;
        }
        for (let j = 0; j < TG.reticle.length; j++) { const r = TG.reticle[j]; n = pushRect(tgRects, n, cx + r[0] * U, cy + r[1] * U, cx + r[2] * U, cy + r[3] * U); }
        if (cueOn) { const r = TG.cue; n = pushRect(tgRects, n, cx + r[0] * U, cy + r[1] * U, cx + r[2] * U, cy + r[3] * U); }
        for (let i = 0; i < PRI_N; i++) { const q = pris[i]; if (q.on) n = pushRect(tgRects, n, q.x - PRI_W * U, q.y - PRI_H * U, q.x + PRI_W * U, q.y + PRI_H * U); }
        const nHard = n;
        tgDbg.nHard = nHard;
        // SOFT: the player's own rig, the fixed HUD blocks (+ warning row / banner while shown)
        if (projectRig(p, cam)) n = pushRect(tgRects, n, rig.x0, rig.y0, rig.x1, rig.y1);
        for (let j = 0; j < ST_ALL; j++) {
          if ((j === 4 && !radio.line) || (j === 5 && !bossOn) || (j === 6 && !warnOn) || (j === 7 && !banner && !act.on)) continue; // hidden blocks
          const q = j * 4;
          n = pushRect(tgRects, n, stRect[q], stRect[q + 1], stRect[q + 2], stRect[q + 3]);
        }
        tgView.x0 = W * TG.margin; tgView.y0 = H * TG.margin; tgView.x1 = W * (1 - TG.margin); tgView.y1 = H * (1 - TG.margin);
        tgGeo.k = k; tgGeo.d = TG.d * U; tgGeo.e = TG.e * U; tgGeo.far = TG.far * U; tgGeo.step = TG.step * U;
        const same = tgPos.shown && tgPos.actor === tgt, gap = dt >= TG.gap;
        if (!same) { tgHold.side = -1; tgHold.t = 0; }
        tgDbg.n = n; tgDbg.tx = tgtX; tgDbg.ty = tgtY;
        placeReadout(tgtX, tgtY, tw, th, tgGeo, tgRects, n, nHard, tgOthers, no, tgView, tgHold.side, tgOut);
        const want = readoutHold(tgHold, tgOut, dt, gap ? 0 : TG.hold);
        if (!same || gap) { tgPos.side = want; tgPos.alpha = 1; }
        else if (want !== tgPos.side) {
          tgPos.alpha -= dt / TG.fadeOut;                       // fade out at the old slot...
          if (tgPos.alpha <= 0) { tgPos.alpha = 0; tgPos.side = want; } // ...then jump
        } else if (tgPos.alpha < 1) tgPos.alpha = Math.min(1, tgPos.alpha + dt / TG.fadeIn);
        const side = tgPos.side, dock = side === READOUT_DOCK;
        if (dock) {
          // every slot beside the brackets is taken: fixed slot under the compass (the boss panel
          // owns that slot during the duel, so the boss range tag just hides instead)
          if (isBoss) tgShow = false;
          tgPos.x = cx - TG.dockW * 0.5 * U; tgPos.y = (bossOn ? TG.dockYBoss : TG.dockY) * U;
        } else {
          readoutCandidate(side, tgtX, tgtY, tw, th, k, tgGeo.d, tgGeo.e, tgC);
          tgPos.x = Math.min(tgView.x1 - tw, Math.max(tgView.x0, tgC.x));
          tgPos.y = Math.min(tgView.y1 - th, Math.max(tgView.y0, tgC.y));
          readoutLeader(side, tgtX, tgtY, k, tgPos.x, tgPos.y, tw, th, tgLd);
          ldOn = tgShow && tgLd.len > 2 * U && tgLd.len <= TG.leaderMax * U && tgPos.alpha > 0.05;
          if (ldOn) {
            const r = px05;  // hairline on the pixel grid
            set(E.leaderPath, '@d', `M${r(tgLd.x0)} ${r(tgLd.y0)}L${r(tgLd.x1)} ${r(tgLd.y1)}L${r(tgLd.x2)} ${r(tgLd.y2)}`);
          }
        }
        tgPos.actor = tgt; tgPos.shown = true;
        const ta = tgPos.alpha * (1 - hold), op = ta >= 1 ? '' : (Math.round(ta * 20) / 20).toFixed(2);
        set(E.target, 'opacity', op);
        set(E.leader, 'opacity', op);
        set(E.target, 'transform', `translate3d(${tgPos.x.toFixed(1)}px,${tgPos.y.toFixed(1)}px,0)`);
        const sideL = side === 1 || side === 3 || side === 5;
        mods(E.target, 'hud-target', TG_MODS, (sideL ? 1 : 0) | (tgt.acs.staggered ? 2 : 0) | (isBoss ? 4 : 0) | (dock ? 8 : 0));
        set(E.tgName, 'text', uiLang() === 'ja' ? (m && m.spawner && m.spawner.spotter === tgt ? PRI.spotter[1] : unitJp(tgt.name, tgt.type)) : shortName(tgt.name));
        set(E.tgState, 'text', pick('STAGGER', '崩壊'));
        num(E.tgDist, Math.round(Math.hypot(tgt.pos.x - ppx, tgt.pos.z - ppz)), F.m2);
        barSet(E.tgAp, tgt.ap / tgt.apMax, now, dt);
        num(E.tgApNum, Math.ceil(tgt.ap), fmtInt);
        barSet(E.tgAcs, tgt.acs.frac, now, dt);
        flag(E.tgState, 'dim', !fast);
      } else { tgPos.shown = false; tgHold.side = -1; }
      show(E.leader, ldOn);
      show(E.target, tgShow);
      // lock bracket on the aim point: the bracket frames it, so the reticle ring steps aside and
      // the unit inside stays visible (ticks + dot remain); applied with the ammo cue next frame
      rtMerged = tgtOn && Math.abs(tgtX - cx) < 26 * U && Math.abs(tgtY - cy) < 26 * U;
      // lead pip: where the rifle has to point for the current motion of the lock target
      let ldp = false;
      if (tgtOn && p && lock.leadPoint) {
        const R = p.loadout.slots.R;
        if (R && R.def.speed) {
          lock.leadPoint(p.pos, tgt, R.def.speed, _p);
          _p.project(cam);
          const lx = (_p.x * 0.5 + 0.5) * W, ly = (-_p.y * 0.5 + 0.5) * H;
          ldp = _p.z < 1 && Math.hypot(lx - tgtX, ly - tgtY) > 7 * U;
          if (ldp) set(E.lead, 'transform', `translate3d(${lx.toFixed(1)}px,${ly.toFixed(1)}px,0)`);
        }
      }
      show(E.lead, ldp);
      flag(E.fcs, 'on', !!(lock && (lock.missileLocks.length || (tgt && tgt.lockProgress > 0.01))));

      // ---- hit marker
      const hA = now - hitFx.t;
      const hitOn = hA >= 0 && hA < (hitFx.kill ? 0.35 : 0.12);
      flag(E.hit, 'on', hitOn);
      flag(E.hit, 'kill', hitOn && hitFx.kill);

      // ---- damage direction arcs
      for (const d of dmg) {
        const age = now - d.t;
        const op = age >= 0 && age < 1.4 ? 1 - age / 1.4 : 0;
        set(d.el, 'opacity', op.toFixed(2));
        if (op > 0) set(d.el, 'transform', `rotate(${d.angle.toFixed(3)}rad)`);
      }

      // ---- act title card: the seam runs across first, the word rises behind it, then all fades
      if (act.on) {
        const age = now - act.t, total = ACT.hold + ACT.out;
        if (age >= total || (m && !m.logic.active)) { act.on = false; act.end = objFx.t = Math.min(now, act.t + total); stDirty = true; show(E.act, false); bannerEnd = now; }
        else {
          show(E.act, true);
          if (warnOn && !act.small) { act.small = true; stDirty = true; }   // danger first: the card shrinks to one line above the warning row
          flag(E.act, 'small', act.small);
          const kin = clamp01(age / ACT.in), kout = age > ACT.hold ? 1 - (age - ACT.hold) / ACT.out : 1;
          const e1 = 1 - Math.pow(1 - kin, 3), sweep = clamp01(age / 0.7), e2 = 1 - Math.pow(1 - sweep, 3);
          set(E.act, 'opacity', (Math.round(e1 * kout * 50) / 50).toFixed(2));
          set(E.acTitle, 'transform', `translateX(${((1 - e1) * -22 * U).toFixed(1)}px)`);
          set(E.acSeam, 'transform', `scaleX(${e2.toFixed(3)})`);
          set(E.acTitle, 'clipPath', sweep >= 1 ? 'none' : `inset(-10% ${((1 - e2) * 100).toFixed(1)}% -10% -5%)`);
        }
      }
      // ---- checkpoint toast
      {
        const age = now - toast.t, on = age >= 0 && age < TOAST.hold + TOAST.out;
        show(E.toast, on);
        if (on) {
          const a = age < TOAST.in ? age / TOAST.in : age > TOAST.hold ? 1 - (age - TOAST.hold) / TOAST.out : 1;
          set(E.toast, 'opacity', clamp01(a).toFixed(2));
          fill(E.tsMark, clamp01((age - 0.15) / 0.7), 'Y');
        }
      }

      // ---- callout banner (fade in 0.15 s, hold, fade out 0.35 s)
      if (banner && (act.on || now - bannerT > banner.seconds + 0.35)) { banner = null; bannerEnd = now; }
      if (!banner && banners.length && !act.on) nextBanner(now); // the act card has the stage first
      if (banner) {
        const age = now - bannerT;
        const a = age < 0.15 ? age / 0.15 : age > banner.seconds ? 1 - (age - banner.seconds) / 0.35 : 1;
        // warn/bad: the text holds full opacity; only the hazard rules + chevrons blink (css .blink)
        flag(E.banner, 'blink', (banner.kind === 'warn' || banner.kind === 'bad') && age < banner.seconds && !blink);
        set(E.banner, 'opacity', clamp01(a).toFixed(2));
        set(E.banner, 'transform', `translateX(-50%) translateY(${((1 - clamp01(a)) * -6 * U).toFixed(1)}px)`);
      } else set(E.banner, 'opacity', '0');

      // ---- end card
      const eA = now - end.t;
      show(E.end, !!end.status && eA >= 0);
      if (end.status && eA >= 0) {
        const okE = end.status === 'complete';
        set(E.end, 'class', okE ? 'hud-end complete' : 'hud-end failed');
        if (cache.get(E.endText)?.st !== end.status) { set(E.endText, 'st', end.status); const w = okE ? 'MISSION COMPLETE' : 'MISSION FAILED'; E.endText.innerHTML = stencilSVG(w, { cls: 'end-svg', title: w, track: 11 }); }
        set(E.endJp, 'text', end.jp);
        const k = clamp01(eA / 0.5);
        set(E.end, 'opacity', k.toFixed(2));
        set(E.endSeam, 'transform', `scaleX(${(1 - Math.pow(1 - clamp01(eA / 0.9), 3)).toFixed(3)})`);
      }

      // ---- first-sortie prompts (coach.js)
      if (p) {
        const C = coach.ctx, mo = p.motor, tk = g.enemies && g.enemies.tokens;
        C.t = m ? m.logic.time : 0; C.ap = p.alive ? p.ap / p.apMax : 1; C.kits = p.repairKits; C.en = mo.en.frac;
        C.staggered = foeDown; C.redline = mo.en.redline; C.qb = C.qb || mo.qbCooldown > 0; C.ab = C.ab || mo.abActive;
        C.aimedAt = !!(tk && tk.used.mt > 0); C.target = !!tgt; C.locks = lock ? lock.missileLocks.length : 0; C.far = objFar;
        C.moved += Math.hypot(mo.vel.x, mo.vel.z) * dt;
        coach.frame(now, hold > 0 || !!end.status || !p.alive);
      }

      // ---- radio subtitles
      if (radio.line && now - radio.t > radio.line.hold + 0.4) { radio.line = null; radioEnd = now; }
      if (!radio.line && radio.queue.length) nextRadio(now);
      if (radio.line) {
        const age = now - radio.t;
        const a = age < 0.25 ? age / 0.25 : age > radio.line.hold ? 1 - (age - radio.line.hold) / 0.4 : 1;
        set(E.radio, 'opacity', clamp01(a).toFixed(2));
        radioBars(E.rdBars, rdLv, age < radio.line.hold - 0.3, now, dt);
      } else set(E.radio, 'opacity', '0');
    },
  };
  return api;
}

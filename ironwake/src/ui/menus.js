// src/ui/menus.js — title, controls, briefing, pause and results screens (owner: UI lane).
// Styles: css/ui.css (.menu, .menu-title, .menu-controls, .menu-briefing,
// .menu-pause, .menu-results).
//
// Flow:  title --(START)--> briefing --(LAUNCH)--> playing <--(Esc)--> paused
//        title | briefing --(CONTROLS)--> controls --(BACK)--> title | briefing
//        pause | results --(RESTART / TITLE while a run is at stake)--> confirm --> back | go
//        title | pause --(OPTIONS)--> options --(BACK / Esc)--> title | pause
// OPTIONS: difficulty (also a button on the briefing; the live value is game.difficulty), look sensitivity, invert Y, master / music volume, graphics quality. Saved to
// localStorage (try/catch; ignored in test mode so captures stay deterministic) and applied to
// CAMERA (player/tuning.js), game.audio.setVolume / setMusicVolume and game.setQuality (post chain,
// shadows, ash, pixel ratio; a saved level is applied at boot before the pipeline warms up).
//        playing --(mission:end)--> results --(RESTART MISSION | RETRY FROM CHECKPOINT)--> playing
//                                   results --(TITLE)--> title
// RETRY FROM CHECKPOINT (results after a loss, pause) is offered while mission.checkpoint.stage > 0.
// Input: mouse hover/click, arrow keys or W/S to move the selection, Enter to confirm,
//        Esc to go back / resume. Gamepad (core/input.js, menus up): d-pad / left stick emit the
//        look_* actions, A = confirm, B = back / resume (as Esc), START = pause / resume.
// The title and briefing frame the live stage with a hero camera (game.cam.setOverride); in live play
// it drifts slowly (DRIFT). Wide, 4:3 and portrait windows get their own framing.
// The briefing shows a top-down tactical map of the arena rendered in-engine (tacmap.js).
// Results reveal row by row on the sim clock (deterministic; instant in test mode unless
// game.menus.revealInstant is set false, see the results_reveal shot).
// API (game.menus): show(name) / hideAll() / current / showResults(result) / heroCamera(name)
import * as THREE from 'three';
import { STAGES, PAR_TIME, TIME_LIMIT, PAYOUT } from '../game/missionLogic.js';
import { ENCOUNTERS } from '../game/encounters.js';
import { renderTacMap, createTacMapJob, tacMapCanvas, mapProject, mapNorthAngle } from './tacmap.js';
import { fmtClock, voiceLevels } from './hud.js';
import { stencilSVG, W_ICON } from './glyphs.js';
import { briefMapLayout, jpWrap } from './layout.js';
import { bi, defaultLang, LANGS, actJp, orderJp, DIFF_JP, tipFor, mouseIcon } from './text.js';
import { CAMERA } from '../player/tuning.js';
import { DIFFICULTY, DIFFICULTIES, DEFAULT_DIFFICULTY } from '../game/difficulty.js';

// Briefing tactical map (rem): labels in gutters outside the frame, corner furniture inside the
// AO frame (layout.js; tests/mission.test.mjs proves no label touches a frame line).
const ML = briefMapLayout(44);
const remBox = (r) => `left:${r[0].toFixed(3)}rem;top:${r[1].toFixed(3)}rem;width:${(r[2] - r[0]).toFixed(3)}rem;height:${(r[3] - r[1]).toFixed(3)}rem`;

const CONTROLS = [
  // [keyboard / mouse (markup when it holds a mouse icon), gamepad, JP, EN]
  ['W A S D', 'L STICK', '移動', 'Move'],
  [`${mouseIcon(-1)}${bi('MOUSE', 'マウス')}`, 'R STICK', '照準', 'Aim'],
  [`${mouseIcon(0)}${bi('LEFT CLICK', '左クリック')}`, 'RT', '右腕武器 ライフル', 'R-arm rifle'],
  [`${mouseIcon(2)}${bi('RIGHT CLICK', '右クリック')}`, 'LT', '左腕武器 パルスブレード', 'L-arm pulse blade'],
  ['Q', 'LB', '左背武器 ミサイル', 'L-back missiles'],
  ['E', 'RB', '右背武器 キャノン', 'R-back cannon'],
  ['SHIFT', 'B', 'クイックブースト', 'Quick boost'],
  ['SPACE', 'A', 'ジャンプ / ホバー（長押し）', 'Jump / hover (hold)'],
  ['F', 'L3', 'アサルトブースト', 'Assault boost'],
  ['C', 'SELECT', 'ブースト切替', 'Boost on / off'],
  [`<kbd>TAB</kbd>${mouseIcon(1)}${bi('WHEEL CLICK', 'ホイール押し')}`, 'Y', 'ロック対象切替', 'Switch lock target'],
  ['V', 'R3', 'ターゲットアシスト', 'Target assist'],
  ['R', 'X', '修復キット', 'Repair kit'],
  ['ESC', 'START', 'ポーズ', 'Pause'],
];

// RECORDED: assets/audio radio_brief speaks these English words (build_vo.py): change both together.
const INTEL_EN = jpWrap('LEDGER here. Grauwerk Consolidated Security still holds Pier 7 of the Halvard Deep Foundry. ' +
  'A PK-2 Picket walker squad patrols the ore yard with Gnat drones in support. Three relay generators on the far quay ' +
  'feed the port\'s defense grid. Break the squad, cut the relays, and deal with whatever answers the alarm. ' +
  'Intercepts mention a rival rig on standby. Payment on completion, WAKE-01.');
const INTEL_JP = jpWrap('こちらレジャー。ハルヴァルド深層鋳造港・第7埠頭は依然グラウヴェルク統合保安部の管理下にある。' +
  '鉱石ヤードにはPK-2ピケット部隊と小型無人機「グナット」。奥の岸壁にある中継機三基が港の防衛網を支えている。' +
  'ピケット部隊を撃破し、中継機を断ち、警報に応じて現れるものを片付けろ。敵リグの待機情報もある。以上だ、ウェイク01。');

/** Briefing plan, one row per act (by def.id): conditions, opposition, threat level 1-4. */
const PLAN = {
  mt_squad: { cond: ['DUSK', '夕凪'], foe: ['PK-2 PICKET ×5', 'ピケット ×5'], lvl: 1 },
  relays: { cond: ['ASH STORM', '灰嵐'], foe: ['RELAY ×3, GNAT DRONES', '中継機 ×3、グナット'], lvl: 2 },
  heavy: { cond: ['GRID DOWN', '停電'], foe: ['SIEGE WALKER HV-9', '攻城機 HV-9'], lvl: 3 },
  boss: { cond: ['FURNACE OPEN', '高炉開放'], foe: ['RIVAL RIG GC-X1', '敵リグ GC-X1'], lvl: 4 },
};
/** Results: kill breakdown in act order (missionLogic kills keys). */
const KILL_ROWS = [['mt', 'PICKET', 'ピケット'], ['drone', 'GNAT', 'グナット'], ['turret', 'RELAY', '中継機'], ['heavy', 'BULWARK', 'バルワーク'], ['boss', 'RIG', '敵リグ']];
const clockShort = (t) => fmtClock(t).slice(0, 5);
const EMBERS = 16; // title: drifting embers (CSS; frozen in captures)

// ---- options (persisted per browser; see header)
const OPT_KEY = 'ironwake.options.v1';
// difficulty: what the player last chose; quality '' = automatic; subs = subtitle mode; shake / hud in percent
const OPT_DEFAULT = { difficulty: DEFAULT_DIFFICULTY, sens: 1, invert: false, master: 80, music: 100, sfx: 100, voice: 100, subs: 'm', shake: 100, hud: 100, quality: '', lang: 'both', prompts: true };
const pct = (v) => `${Math.round(v)}%`;
const OPTIONS = [
  { k: 'difficulty', en: 'DIFFICULTY', jp: '難易度', list: DIFFICULTIES, names: DIFFICULTIES.map((k) => bi(DIFFICULTY[k].label, DIFF_JP[k])),
    help: ['EASY: half damage, fewer attackers at once. NORMAL: the standard experience. HARD: heavier hits, tougher armor, more attackers.',
      'イージーは被ダメージが約半分で、同時に攻撃してくる敵も減る。ノーマルは標準。ハードは被ダメージ・敵の装甲・同時攻撃数が増える。'] },
  { k: 'lang', en: 'LANGUAGE', jp: '言語', list: LANGS, names: ['日本語', 'ENGLISH', '日 + EN'],
    help: ['Language of the menus, the HUD and the subtitles. The radio voice is English.', 'メニュー・戦闘画面・字幕の言語。通信の音声は英語です。'] },
  { k: 'prompts', en: 'PLAY PROMPTS', jp: '操作ガイド', bool: true,
    help: ['Short button prompts during your first sortie. Turn them off and on again to see them once more.', '初回の出撃中に操作を短く案内する。一度OFFにしてからONに戻すと、最初から表示し直します。'] },
  { k: 'sens', en: 'LOOK SENSITIVITY', jp: '視点感度', min: 0.2, max: 3, step: 0.1, fmt: (v) => v.toFixed(1),
    help: ['Camera turn speed for the mouse and the right stick. 1.0 is the default.', 'マウスと右スティックの視点移動の速さ。標準は1.0。'] },
  { k: 'invert', en: 'INVERT LOOK Y', jp: '上下反転', bool: true,
    help: ['Push forward to look down, pull back to look up.', '上下の視点操作を反転する。'] },
  { k: 'master', en: 'MASTER VOLUME', jp: '全体音量', min: 0, max: 100, step: 10, fmt: (v) => String(Math.round(v)),
    help: ['Overall loudness of the game: effects, radio and music.', '効果音・通信・音楽を含む全体の音量。'] },
  { k: 'music', en: 'MUSIC VOLUME', jp: '音楽音量', min: 0, max: 100, step: 10, fmt: (v) => String(Math.round(v)),
    help: ['Loudness of the score, relative to the master volume.', '全体音量に対する音楽の音量。'] },
  { k: 'sfx', en: 'EFFECTS VOLUME', jp: '効果音量', min: 0, max: 100, step: 10, fmt: (v) => String(Math.round(v)),
    help: ['Weapons, boosters, impacts and the foundry, relative to the master volume.', '武器・ブースター・着弾・環境音の音量。'] },
  { k: 'voice', en: 'VOICE VOLUME', jp: '音声音量', min: 0, max: 100, step: 10, fmt: (v) => String(Math.round(v)),
    help: ['Handler LEDGER\'s radio voice, relative to the master volume.', 'オペレーター「レジャー」の通信音声の音量。'] },
  { k: 'subs', en: 'SUBTITLES', jp: '字幕', list: ['off', 's', 'm', 'l'], names: ['OFF', bi('S', '小'), bi('M', '中'), bi('L', '大')],
    help: ['Radio subtitles and their size. The preview shows the selected size.', '通信字幕の表示とサイズ。プレビューに反映されます。'] },
  { k: 'shake', en: 'CAMERA SHAKE', jp: 'カメラの揺れ', min: 0, max: 100, step: 10, fmt: pct,
    help: ['Strength of the camera shake and of the HUD movement (hits, boosts, storm interference).', '被弾・ブースト・着地によるカメラとHUDの揺れ、嵐の干渉演出の強さ。'] },
  { k: 'hud', en: 'HUD OPACITY', jp: 'HUD不透明度', min: 50, max: 100, step: 10, fmt: pct,
    help: ['Opacity of the combat HUD. The preview shows the selected opacity.', '戦闘HUDの不透明度。プレビューに反映されます。'] },
  { k: 'quality', en: 'GRAPHICS QUALITY', jp: '画質', list: ['low', 'medium', 'high'], names: [bi('LOW', '低'), bi('MEDIUM', '中'), bi('HIGH', '高')],
    help: ['Lower it if the game stutters. HIGH adds anti-aliasing, ambient occlusion, light shafts and motion blur.', '動作が重い場合は下げてください。「高」では輪郭の補正・陰影・光の筋・残像の表現が加わります。'] },
];
const OPT_BY_KEY = Object.fromEntries(OPTIONS.map((d) => [d.k, d]));
function loadOptions(game) {
  const o = { ...OPT_DEFAULT };
  if (game.params.test) return o; // captures and the smoke test never depend on saved settings
  try {
    const raw = window.localStorage.getItem(OPT_KEY);
    if (raw) Object.assign(o, JSON.parse(raw));
  } catch (e) { /* storage blocked: defaults */ }
  for (const d of OPTIONS) {
    if (d.bool) o[d.k] = !!o[d.k];
    else if (d.list) { if (!d.list.includes(o[d.k])) o[d.k] = OPT_DEFAULT[d.k]; }
    else {
      const v = Number(o[d.k]);
      o[d.k] = Number.isFinite(v) ? Math.min(d.max, Math.max(d.min, v)) : OPT_DEFAULT[d.k];
    }
  }
  return o;
}
function saveOptions(game, o) {
  if (game.params.test) return;
  try { window.localStorage.setItem(OPT_KEY, JSON.stringify(o)); } catch (e) { /* storage blocked */ }
}

const ROW_MENUS = new Set(['briefing', 'results', 'confirm']); // buttons side by side: left / right work too
const VIZ_BARS = 40; // briefing voice visualiser bars

const REVEAL = { head: 0.15, row0: 0.55, rowGap: 0.22, total: 2.25, rank: 2.75, actions: 3.3, count: 0.45 };
const _o = { x: 0, y: 0 };
const ease = (k) => 1 - Math.pow(1 - Math.min(1, Math.max(0, k)), 3);

function fmtInt(n) { return String(Math.max(0, Math.round(n))).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;'); }

export default function menusSystem(game) {
  let root;
  const screens = {};
  const lists = {};     // screen -> [button]
  const sel = {};       // screen -> selected index
  let current = null;
  let introT = 99;      // title/briefing intro timeline (real time)
  let typeT = 0;        // briefing typewriter chars
  const rev = { t: 0, on: false, result: null, rows: [], total: null };
  let mapBuilt = false;
  let opts = { ...OPT_DEFAULT }, optFrom = 'title';
  let sortieT = 99, fadeEl = null;
  let sensBase = 0, padBase = 0, shakeBase = 0;
  let autoQuality = '';  // the URL / auto-detected level (RESET DEFAULTS returns to it)
  const vizLv = new Float32Array(VIZ_BARS);    // briefing comm visualiser levels
  const vizQ = new Int16Array(VIZ_BARS).fill(-1);
  let vizBars = null;
  const retryBtn = { pause: null, results: null };
  let driftT = 0, ctlFrom = 'title', askFrom = '', askYes = null;
  const diffBtns = [];
  let langOn = '';
  const loss = { act: '', n: 0 };       // losses in a row in the same act: the results screen then offers a lower difficulty

  function btn(scr, parent, en, jp, onClick, primary = false, idx = '') {
    const b = document.createElement('button');
    b.className = 'menu-btn' + (primary ? ' primary' : '');
    b.type = 'button';
    b.tabIndex = -1;
    b.innerHTML = `<span class="idx">${idx}</span><span class="en">${en}</span><span class="jp">${jp}</span><span class="note"></span><i class="caret"></i>`;
    b.addEventListener('click', (e) => { e.stopPropagation(); game.audio.unlock(); applyOptions(false); game.audio.play('ui_confirm'); onClick(); });
    b.addEventListener('mouseenter', () => select(scr, lists[scr].indexOf(b), true));
    parent.appendChild(b);
    (lists[scr] || (lists[scr] = [])).push(b);
    return b;
  }

  /** Select button i; `dir` (+-1, keyboard / pad) skips entries that are not offered right now. */
  function select(scr, i, sound, dir = 1) {
    const L = lists[scr];
    if (!L || !L.length) return;
    const n = L.length;
    i = (i + n) % n;
    for (let k = 0; k < n && L[i].hidden; k++) i = (i + dir + n) % n;
    if (sel[scr] === i) return;
    sel[scr] = i;
    L.forEach((b, k) => b.classList.toggle('sel', k === i));
    if (sound) game.audio.play('ui_select');
    if (scr === 'options') refreshOptions();
  }

  /** Checkpoint retry: engine.retryCheckpoint() starts the session at the stored act. */
  const canRetry = () => !!(game.mission && game.mission.checkpoint && game.mission.checkpoint.stage > 0 && game.retryCheckpoint);
  function retryCheckpoint() {
    sortieT = 0;
    game.retryCheckpoint();
    if (!game.params.test) game.input.requestPointerLock();
  }
  /** Show / hide a RETRY FROM CHECKPOINT button and name its act. */
  function offerRetry(b, on) {
    b.hidden = !on;
    if (!on) return;
    const d = STAGES[game.mission.checkpoint.stage];
    b.querySelector('.note').innerHTML = `ACT ${game.mission.checkpoint.stage + 1} ${d.act}<em class="act-jp">${actJp(d)}</em>`;
  }
  const actStrip = (cls = '') => `<div class="act-strip ${cls}">${STAGES.map((d, i) => `<div><i></i><b>ACT ${i + 1}</b><span>${d.act}</span><em class="act-jp">${actJp(d)}</em></div>`).join('')}</div>`;
  /** done = finished acts, on = act in progress (-1 none), bad = the act was lost. */
  function setStrip(root_, done, on, bad = false) {
    [...root_.querySelectorAll('.act-strip > div')].forEach((e, i) => { e.className = i < done ? 'done' : i === on ? (bad ? 'lost' : 'on') : ''; });
  }

  function screen(name, html) {
    const s = document.createElement('div');
    s.className = `menu menu-${name}`;
    s.innerHTML = html;
    s.style.display = 'none';
    root.appendChild(s);
    screens[name] = s;
    return s;
  }

  function controlsTable() {
    return `<table class="controls"><thead><tr><th>${bi('KEYBOARD / MOUSE', 'キーボード / マウス')}</th><th>${bi('PAD', 'パッド')}</th><th colspan="2">${bi('ACTION', '操作')}</th></tr></thead><tbody>${CONTROLS.map(([k, pad, jp, en]) =>
      `<tr><td class="key">${k.includes('<') ? k : `<kbd>${k}</kbd>`}</td><td class="pad">${pad}</td><td class="en">${en}</td><td class="jp">${jp}</td></tr>`).join('')}</tbody></table>`;
  }
  const PAD_HINT = { ENTER: 'A', ESC: 'B', '↑↓': 'D-PAD', '← →': 'D-PAD' };   // shown once a gamepad was used last (#ui.ui-pad)
  const hints = (items) => `<div class="menu-hints">${items.map(([k, en, jp]) => `<span><kbd class="kb">${k}</kbd><kbd class="pd">${PAD_HINT[k] || k}</kbd>${en}<em>${jp}</em></span>`).join('')}</div>`;

  const NOTES = [
    ['AP', 'Armor. At zero the rig is lost.', '機体の耐久値。0になると撃破される。'],
    ['EN', 'Boost energy. Quick boosts drain it; at zero it locks until it recovers.', 'ブースト用エネルギー。使い切ると回復するまで使えない。'],
    [bi('STAGGER', '体勢'), "Fill an enemy's gauge to stagger it, then hit hard with the blade or cannon.", '敵の体勢ゲージを溜めると体勢が崩れる。その隙にブレードやキャノンで大打撃を。'],
    [bi('LOCK', 'ロック'), 'Keep targets inside the frame: their corner ticks turn amber as missiles lock (up to 4).', '敵を照準枠に捉え続けると角の表示が琥珀色に変わり、ミサイルがロックする（最大4）。'],
    [bi('GROUND', '地面'), 'If the floor glows or a ring fills, leave it. Amber arc: danger. Blue arrow: safe ground.', '床が光る、または円が満ち始めたら離れろ。琥珀色の弧は危険の方向、青い矢印は安全な方向。'],
  ];
  const notesHtml = () => `<div class="tips"><div class="sub-head">${bi('FIELD NOTES', '戦い方の基本')}</div><ul>${NOTES.map(([k, en, jp]) => `<li><b>${k}</b><span class="x-en">${en}</span><em class="x-jp">${jp}</em></li>`).join('')}</ul></div>`;

  /** "EN<em>JP</em>" anywhere in the static pages -> two halves the language classes can show or hide. */
  function splitLang(r) {
    for (const e of [...r.querySelectorAll('em:not(.x-jp):not(.act-jp)')]) {
      e.classList.add('x-jp');
      const q = e.previousSibling;
      if (!q) continue;
      if (q.nodeType === 3 && q.textContent.trim()) { const w = document.createElement('span'); w.className = 'x-en'; q.replaceWith(w); w.appendChild(q); }
      else if (q.nodeType === 1 && (q.tagName === 'SPAN' || q.tagName === 'B')) q.classList.add('x-en');
    }
  }

  /** Something would be lost: ask first (CANCEL is preselected). */
  function ask(en, jp, yes) {
    const s = screens.confirm;
    askFrom = current; askYes = yes;
    s.querySelector('.cf-en').textContent = en; s.querySelector('.cf-jp').textContent = jpWrap(jp);
    s.style.display = '';
    current = 'confirm'; enter(s, true);
    sel.confirm = -1; select('confirm', 0, false);
  }
  function answer(ok) {
    if (current !== 'confirm') return;
    const f = askYes;
    screens.confirm.style.display = 'none';
    current = askFrom; askYes = null;
    if (ok && f) f();
  }
  /** Is there a run worth protecting? (30 s played, or a checkpoint to lose; never after a win) */
  function atRisk() {
    const m = game.mission;
    return !!m && m.status !== 'complete' && (canRetry() || (m.status === 'active' && m.logic.time > 30));
  }
  const askRestart = () => (atRisk() ? ask('Your progress and checkpoint will be lost. Start again from ACT 1?', '進行状況とチェックポイントは失われます。最初から再出撃しますか？', startMission) : startMission());
  const askTitle = () => (atRisk() ? ask('Your progress and checkpoint will be lost. Return to the title?', '進行状況とチェックポイントは失われます。タイトルへ戻りますか？', () => api.toTitle()) : api.toTitle());

  /** After two losses in the same act: one line that offers the next lower difficulty. */
  function easier() {
    const k = DIFFICULTIES[Math.max(0, DIFFICULTIES.indexOf(game.difficulty) - 1)];
    return bi(`Stuck here? Set DIFFICULTY to ${DIFFICULTY[k].label}: the checkpoint stays.`, jpWrap(`突破できないときは、下の「難易度」を${DIFF_JP[k]}に下げられる。チェックポイントは残る。`));
  }
  function startMission() {
    loss.act = ''; loss.n = 0;
    sortieT = 0; // fade in from black over the sortie (live play only; see frame())
    game.startSession();
    // Pointer lock must be requested inside the user gesture.
    if (!game.params.test) game.input.requestPointerLock();
  }

  // ------------------------------------------------------------------------------ build
  function build(parent) {
    root = document.createElement('div');
    // .capture: staged captures / tests (CSS-animated decoration such as the map sweep is hidden,
    // so stills never show a half-way animation frame)
    root.className = game.manual || game.params.test ? 'menus capture' : 'menus';
    root.id = 'menus';
    parent.appendChild(root);
    fadeEl = document.createElement('div');
    fadeEl.className = 'sortie-fade';
    root.appendChild(fadeEl);

    // ---- title
    // full-bleed key art: the live hero shot, the stencil wordmark cut by its molten wake line (it runs
    // on behind the rig's shoulder), embers, and a warm breath of furnace light from below
    let em = '';
    for (let i = 0; i < EMBERS; i++) { // golden-ratio spread: even, no visible rows, no RNG
      const x = (i * 61.8 + 7) % 100, d = 9 + (i * 3.7) % 8, z = 0.14 + ((i * 5) % 7) * 0.045;
      em += `<i style="left:${x.toFixed(1)}%;width:${z.toFixed(2)}rem;height:${z.toFixed(2)}rem;animation-duration:${d.toFixed(1)}s;animation-delay:-${((i * 7.3) % d).toFixed(1)}s"></i>`;
    }
    const t = screen('title', `
      <div class="title-glow"></div><div class="title-embers">${em}</div>
      <div class="menu-grain"></div>
      <div class="title-status"><span class="dot"></span><b>LEDGER UPLINK</b><em>回線確立</em><span class="sep"></span>CONTRACT 07<em>契約 07</em></div>
      <div class="title-block">
        <div class="kicker">HALVARD DEEP FOUNDRY, PIER 7<em>ハルヴァルド深層鋳造港 第7埠頭</em></div>
        <div class="logo">${stencilSVG('IRONWAKE', { cls: 'logo-svg', title: 'IRONWAKE', seam: 63, wake: 420, id: 'lg' })}</div>
        <div class="logo-sub"><span class="jp">アイアンウェイク</span><span class="tagline x-en">ONE RIG. ONE PIER. NO EXTRACTION UNTIL THE WORK IS DONE.</span><span class="tagline only-ja">一機、一つの埠頭。仕事が終わるまで、迎えは来ない。</span></div>
      </div>
      <div class="menu-actions"></div>
      <div class="title-foot"><div>WAKE-01 <span>INDEPENDENT CONTRACTOR</span><em> 独立傭兵</em></div>
        ${hints([['↑↓', 'SELECT', '選択'], ['ENTER', 'CONFIRM', '決定']])}</div>`);
    const ta = t.querySelector('.menu-actions');
    btn('title', ta, 'START MISSION', 'ミッション開始', () => api.show('briefing'), true);
    btn('title', ta, 'OPTIONS', '設定', () => api.openOptions('title'), false);
    btn('title', ta, 'CONTROLS', '操作説明', () => api.openControls('title'), false);

    // ---- options (title and pause)
    const o = screen('options', `
      <div class="menu-grain"></div>
      <div class="scr-head"><span class="bar"></span>OPTIONS<em>設定</em><span class="scr-code">SAVED ON THIS PC<em>自動保存</em></span></div>
      <div class="opt-block"><div class="opt-list"></div><div class="menu-actions opt-actions"></div></div>
      <div class="opt-help"><div class="sub-head">DETAIL<em>詳細</em></div><div class="oh-title"></div><div class="oh-en"></div><div class="oh-jp"></div>
        <div class="sub-head pv-head">PREVIEW<em>プレビュー</em></div>
        <div class="opt-preview">
          <div class="pv-hud"><div class="pv-num">8,400</div>
            <div class="pv-row"><span class="lbl">AP</span><i class="pv-bar"><b style="transform:scaleX(0.84)"></b></i></div>
            <div class="pv-row"><span class="lbl">EN</span><i class="pv-bar en"><b style="transform:scaleX(0.62)"></b></i></div>
            <div class="pv-wpn"><span>${bi('R-ARM', '右腕')}</span><b>17</b><small>539</small></div></div>
          <div class="pv-radio"><div class="pv-who"><i></i>LEDGER<em>レジャー</em></div>
            <div class="pv-en">Relays are down. Something heavy just lit up the far quay.</div>
            <div class="pv-jp">中継機の停止を確認。奥の岸壁で大型の反応だ。</div></div>
        </div>
      </div>
      ${hints([['← →', 'ADJUST', '変更'], ['↑↓', 'SELECT', '選択'], ['ESC', 'BACK', '戻る']])}`);
    const ol = o.querySelector('.opt-list');
    OPTIONS.forEach((d, i) => {
      const b = btn('options', ol, d.en, d.jp, () => api.adjustOption(i, d.bool || d.list ? 1 : 0, true), false);
      b.classList.add('opt');
      const v = document.createElement('span');
      v.className = 'opt-val' + (d.list ? ' list' : d.bool ? ' bool' : ' range');
      v.innerHTML = '<i class="arr l" data-dir="-1"></i>' +
        (d.list ? `<span class="opt-seg">${d.names.map((n) => `<b>${n}</b>`).join('')}</span>` : d.bool ? '<span class="opt-seg"><b>OFF</b><b>ON</b></span>' : '<span class="opt-meter"><i></i></span><b class="v"></b>') +
        '<i class="arr r" data-dir="1"></i>';
      b.insertBefore(v, b.querySelector('.caret'));
      v.addEventListener('click', (e) => {
        const dir = e.target && e.target.closest && e.target.closest('[data-dir]');
        if (!dir) return;
        e.stopPropagation();
        game.audio.unlock();
        api.adjustOption(i, Number(dir.dataset.dir), false);
      });
    });
    const oa = o.querySelector('.opt-actions');
    btn('options', oa, 'RESET DEFAULTS', '初期設定に戻す', () => api.resetOptions());
    btn('options', oa, 'BACK', '戻る', () => api.closeOptions(), true);

    // ---- controls
    const c = screen('controls', `
      <div class="menu-grain"></div>
      <div class="scr-head"><span class="bar"></span>CONTROLS<em>操作説明</em></div>
      <div class="controls-block">${controlsTable()}
        <div class="controls-note">Gamepad: standard mapping (Xbox layout shown).<em>ゲームパッド対応（標準配置）。</em></div></div>
      ${notesHtml()}
      <div class="menu-actions"></div>
      ${hints([['ESC', 'BACK', '戻る'], ['ENTER', 'CONFIRM', '決定']])}`);
    btn('controls', c.querySelector('.menu-actions'), 'BACK', '戻る', () => api.closeControls(), true, '');

    // ---- briefing
    const plan = STAGES.map((d, i) => {
      const P = PLAN[d.id] || { cond: ['', ''], foe: ['', ''], lvl: 1 };
      return `<li class="a-${d.id}"><span class="no">${i + 1}</span><div class="nm"><b>${d.act}</b><em class="act-jp">${actJp(d)}</em></div>` +
        `<div class="ob"><span class="x-en">${esc(d.objective)}</span><span class="plan-jp x-jp">${jpWrap(orderJp(d))}</span></div>` +
        `<div class="cd"><span>${P.cond[0]}</span><em>${P.cond[1]}</em></div>` +
        `<div class="fo"><span>${P.foe[0]}</span><em>${P.foe[1]}</em></div><span class="lvl">${'<b></b>'.repeat(P.lvl)}${'<b class="off"></b>'.repeat(4 - P.lvl)}</span></li>`;
    }).join('');
    const kit = [['LB', 'L-BACK', '左背', 'ML-6 HAILSTORM', 'ミサイル'], ['L', 'L-ARM', '左腕', 'PB-7 EMBERLINE', 'パルスブレード'], ['R', 'R-ARM', '右腕', 'RF-24 BRASSWORK', 'ライフル'], ['RB', 'R-BACK', '右背', 'HC-90 SLEDGE', 'キャノン']]
      .map(([k, sl, slJp, n, nJp]) => `<div><svg viewBox="0 0 64 24"><path fill-rule="evenodd" d="${W_ICON[k]}"></path></svg><span class="kit"><b><span class="x-en">${sl}</span><span class="only-ja">${slJp}</span></b><span class="x-en">${n}</span><span class="only-ja">${nJp}</span></span></div>`).join('');
    const b = screen('briefing', `
      <div class="menu-grain"></div>
      <div class="scr-head"><span class="bar"></span>MISSION BRIEFING<em>作戦概要</em><span class="scr-code">CONTRACT 07<em>契約 07</em></span></div>
      <div class="brief-grid">
        <div class="brief-map">
          <div class="map-head"><span>TACTICAL MAP</span><em>戦域図</em><span class="map-code"><span class="x-en">PIER 7, </span><span class="only-ja">第7埠頭 </span>500 × 500 m</span></div>
          <div class="map-wrap" style="width:${ML.M}rem;height:${ML.M}rem;margin:${ML.G}rem 0 0 ${ML.G}rem">
            <div class="map-view"><div class="map-img"></div><div class="map-wait">ACQUIRING SURVEY IMAGE<em>戦域図 取得中</em></div><div class="map-grid"></div><div class="map-sweep"></div><div class="map-marks"></div>
              <div class="map-north" style="${remBox(ML.north)}"><i></i><span>N</span></div>
              <div class="map-aolbl" style="${remBox(ML.aoLabel)}">AO LIMIT<em>作戦領域</em></div>
              <div class="map-scale" style="${remBox(ML.scale)}"><span>100 m</span><i></i></div>
            </div>
            <div class="map-coords">${'ABCDEFGHIJ'.split('').map((c, i) => `<b style="${remBox(ML.cols[i])}">${c}</b>`).join('')}${ML.rows.map((r, i) => `<i style="${remBox(r)}">${i + 1}</i>`).join('')}</div>
          </div>
          <div class="map-legend">
            <span><i class="ico lz"></i>LANDING<em>降下地点</em></span><span><i class="ico mt"></i>PICKET<em>ピケット</em></span>
            <span><i class="ico relay"></i>RELAY<em>中継機</em></span><span><i class="ico boss"></i>PROJECTED<em>出現予測</em></span>
          </div>
        </div>
        <div class="brief-info">
          <div class="op-head"><div class="op-name">OPERATION IRONWAKE</div><div class="op-area">HALVARD DEEP FOUNDRY, PIER 7<em>ハルヴァルド深層鋳造港 第7埠頭</em></div></div>
          <div class="terms">
            <div><span>CLIENT<em>依頼主</em></span><b><span class="x-en">UNDISCLOSED</span><span class="only-ja">非公開</span></b></div>
            <div><span>OPPOSITION<em>敵勢力</em></span><b><span class="x-en">GRAUWERK CONSOLIDATED</span><span class="only-ja">グラウヴェルク統合保安部</span></b></div>
            <div><span>REWARD<em>報酬</em></span><b class="num">${fmtInt(PAYOUT.reward)} CR</b></div>
            <div><span>PAR / LIMIT<em>規定 / 制限時間</em></span><b class="num">${clockShort(PAR_TIME)} / ${clockShort(TIME_LIMIT)}</b></div>
          </div>
          <div class="comm">
            <div class="comm-head"><span class="who">LEDGER<em>レジャー</em></span><span class="viz">${'<i></i>'.repeat(VIZ_BARS)}</span><span class="tag"><span class="x-en">HANDLER</span><span class="only-ja">オペレーター</span></span></div>
            <p class="intel-en"><span class="done"></span><span class="rest"></span></p><p class="intel-jp"><span class="done"></span><span class="rest"></span></p>
          </div>
          <div class="plan-block"><div class="sub-head">FOUR-ACT PLAN<em>作戦計画</em><span class="r">CHECKPOINT AT EVERY ACT<em>各幕の開始時に自動記録</em></span></div><ol class="plan">${plan}</ol></div>
          <div class="loadout">${kit}</div>
        </div>
      </div>
      <div class="menu-actions"></div>
      ${hints([['ENTER', 'LAUNCH', '出撃'], ['ESC', 'BACK', '戻る']])}`);
    const ba = b.querySelector('.menu-actions');
    btn('briefing', ba, 'LAUNCH', '出撃', startMission, true, '');
    const cycleDiff = () => api.adjustOption(OPTIONS.findIndex((d) => d.k === 'difficulty'), 1, true);
    diffBtns.push(btn('briefing', ba, 'DIFFICULTY', '難易度', cycleDiff));
    btn('briefing', ba, 'CONTROLS', '操作説明', () => api.openControls('briefing'));
    btn('briefing', ba, 'BACK', '戻る', () => api.show('title'), false, '');

    // ---- pause
    const p = screen('pause', `
      <div class="menu-grain"></div>
      <div class="scr-head"><span class="bar"></span>PAUSED<em>一時停止</em><span class="scr-code po-time"></span></div>
      ${actStrip()}
      <div class="pause-grid">
        <div class="pause-left">
          <div class="pause-obj"><div class="sub-head">CURRENT OBJECTIVE<em>現在の目標</em></div><div class="po-title"></div><div class="po-jp"></div><div class="po-prog"></div></div>
          <div class="menu-actions"></div>
        </div>
        <div class="controls-block small">${controlsTable()}</div>
        ${notesHtml()}
      </div>
      ${hints([['ESC', 'RESUME', '再開'], ['↑↓', 'SELECT', '選択'], ['ENTER', 'CONFIRM', '決定']])}`);
    const pa = p.querySelector('.menu-actions');
    btn('pause', pa, 'RESUME', '再開', () => api.resume(), true);
    // (the note line names the act)
    retryBtn.pause = btn('pause', pa, 'RETRY FROM CHECKPOINT', 'チェックポイントから再開', () => retryCheckpoint());
    btn('pause', pa, 'RESTART MISSION', '最初から再出撃', askRestart);
    btn('pause', pa, 'OPTIONS', '設定', () => api.openOptions('pause'));
    btn('pause', pa, 'RETURN TO TITLE', 'タイトルへ', askTitle);

    // ---- results
    const r = screen('results', `
      <div class="menu-grain"></div>
      <div class="res-top">
        <div class="res-kicker"><span class="bar"></span>OPERATION IRONWAKE, AFTER-ACTION REPORT<em>作戦結果</em><span class="res-diff"></span></div>
        <div class="res-head"></div><div class="res-head-jp"></div>
      </div>
      ${actStrip()}
      <div class="res-body">
        <div class="res-table"></div>
        <div class="res-rank"><div class="rank-frame"><div class="rank-letter"></div><i class="c tl"></i><i class="c tr"></i><i class="c bl"></i><i class="c br"></i></div>
          <div class="rank-label"></div><div class="rank-score"></div>
          <div class="rank-scale"><span data-r="D">D</span><span data-r="C">C</span><span data-r="B">B</span><span data-r="A">A</span><span data-r="S">S</span></div><div class="rank-note"></div>
          <div class="res-tip"><div class="sub-head">${bi('ADVICE', '攻略のヒント')}</div><p class="tip-en x-en"></p><p class="tip-jp x-jp"></p><div class="tip-diff"></div></div></div>
      </div>
      <div class="menu-actions"></div>
      ${hints([['← →', 'SELECT', '選択'], ['ENTER', 'CONFIRM', '決定']])}`);
    const tbl = r.querySelector('.res-table');
    for (let i = 0; i < 7; i++) {
      const row = document.createElement('div');
      row.className = 'rr';
      row.innerHTML = '<span class="rr-lbl"><b></b><em></em><span class="rr-sub"></span></span><span class="rr-val"></span><span class="rr-pts"><i class="m"><i></i></i><b></b></span>';
      tbl.appendChild(row);
      rev.rows.push({ el: row, en: row.querySelector('.rr-lbl b'), jp: row.querySelector('.rr-lbl em'), sub: row.querySelector('.rr-sub'), val: row.querySelector('.rr-val'),
        pts: row.querySelector('.rr-pts'), meter: row.querySelector('.rr-pts .m i'), ptsN: row.querySelector('.rr-pts b'), def: null });
    }
    const tot = document.createElement('div');
    tot.className = 'rr total';
    tot.innerHTML = '<span class="rr-lbl"><b>TOTAL SCORE</b><em>総合評価</em><span class="rr-sub"></span></span><span class="rr-val"></span><span class="rr-pts"><b>/ 100</b></span>';
    tbl.appendChild(tot);
    rev.total = { el: tot, val: tot.querySelector('.rr-val'), sub: tot.querySelector('.rr-sub') };
    const pay = document.createElement('div');
    pay.className = 'res-pay';
    pay.innerHTML = [['REWARD', '報酬'], ['REPAIR COST', '修理費'], ['AMMO COST', '弾薬費'], ['NET PAYOUT', '収支']]
      .map(([en, jp], i) => `<div class="${i === 3 ? 'net' : ''}"><span>${en}<em>${jp}</em></span><b></b></div>`).join('');
    tbl.appendChild(pay);
    rev.pay = { el: pay, vals: [...pay.querySelectorAll('b')] };
    const ra = r.querySelector('.menu-actions');
    retryBtn.results = btn('results', ra, 'RETRY FROM CHECKPOINT', 'チェックポイントから再開', () => retryCheckpoint(), true);
    btn('results', ra, 'RESTART MISSION', '最初から再出撃', askRestart);
    diffBtns.push(btn('results', ra, 'DIFFICULTY', '難易度', () => api.adjustOption(OPTIONS.findIndex((d) => d.k === 'difficulty'), -1, true)));   // after a loss the first press goes one step down
    btn('results', ra, 'RETURN TO TITLE', 'タイトルへ', askTitle, false);
    for (const e of diffBtns) e.classList.add('diff');

    // ---- confirm (over pause / results)
    const q = screen('confirm', `<div class="cf-box"><div class="cf-en"></div><div class="cf-jp"></div><div class="menu-actions"></div></div>`);
    const qa = q.querySelector('.menu-actions');
    btn('confirm', qa, 'CANCEL', 'キャンセル', () => answer(false), true);
    btn('confirm', qa, 'YES, DISCARD', 'はい、破棄する', () => answer(true));
    splitLang(root);

    // Japanese body text: phrase-level break points (layout.js jpWrap; css keep-all)
    for (const e of root.querySelectorAll('.tips li > em, .controls-note em, .pv-jp')) e.textContent = jpWrap(e.textContent);
    for (const k in lists) select(k, 0, false);
  }

  // ------------------------------------------------------------------------------ briefing map
  let mapJob = null, mapTimer = 0, briefFrames = 0;
  /** Test mode: build the map synchronously. Live: one chunk per task so input stays responsive
   *  (the screen shows "ACQUIRING SURVEY" until the in-engine render is ready). */
  function buildMap() {
    if (mapBuilt) return;
    if (game.manual) { if (renderTacMap(game)) attachMap(); return; }
    screens.briefing.querySelector('.map-view').classList.add('loading');
    if (!mapJob) mapJob = createTacMapJob(game);
    const tick = () => {
      mapTimer = 0;
      if (current !== 'briefing' || mapBuilt) return; // resumes next time the briefing opens
      // Wait until the screen has been shown for a while (>= 1.5 s AND >= 45 rendered frames),
      // so a player clicking straight through never waits on the render.
      if (briefFrames < 45) { mapTimer = setTimeout(tick, 200); return; }
      if (mapJob.next()) { attachMap(); return; }
      mapTimer = setTimeout(tick, 16);
    };
    if (!mapTimer) mapTimer = setTimeout(tick, 1500);
  }

  function attachMap() {
    const s = screens.briefing;
    const canvas = tacMapCanvas();
    if (!canvas || mapBuilt) return;
    mapBuilt = true;
    s.querySelector('.map-view').classList.remove('loading');
    s.querySelector('.map-img').appendChild(canvas);
    const marks = s.querySelector('.map-marks');
    const sp = game.arena.spawns;
    let html = '';
    // operation area (arena walls at +-250 m)
    {
      let x0 = 1, y0 = 1, x1 = 0, y1 = 0;
      const c = new THREE.Vector3();
      for (const [x, z] of [[-250, -250], [250, -250], [250, 250], [-250, 250]]) {
        mapProject(game, c.set(x, 0, z), _o);
        x0 = Math.min(x0, _o.x); y0 = Math.min(y0, _o.y); x1 = Math.max(x1, _o.x); y1 = Math.max(y1, _o.y);
      }
      // the AO-LIMIT label is static corner furniture (.map-aolbl), never on the frame line
      html += `<div class="mm-ao" style="left:${(x0 * 100).toFixed(2)}%;top:${(y0 * 100).toFixed(2)}%;width:${((x1 - x0) * 100).toFixed(2)}%;height:${((y1 - y0) * 100).toFixed(2)}%"></div>`;
    }
    const mark = (pos, cls, label, jp) => {
      if (!mapProject(game, pos, _o)) return;
      html += `<div class="mm ${cls}" style="left:${(_o.x * 100).toFixed(2)}%;top:${(_o.y * 100).toFixed(2)}%"><i class="ico ${cls}"></i>${label ? `<span>${label}${jp ? `<em>${jp}</em>` : ''}</span>` : ''}</div>`;
    };
    // the four acts on the map: numbered plates + the route between them (positions from encounters.js)
    const at = (x, z) => { mapProject(game, _c.set(x, 0, z), _o); return [_o.x * 100, _o.y * 100]; };
    const siteOf = (id, type) => {
      const out = [];
      for (const G of ENCOUNTERS[id].groups) for (const u of G.sites[0]) if (u.type === type && u.x !== undefined) out.push([u.x, u.z]);
      return out;
    };
    const plate = (n, x, y, d, side = 'r') => {
      html += `<div class="mm-act a${n} ${side}" style="left:${x.toFixed(2)}%;top:${y.toFixed(2)}%"><b>${n}</b><span>${d.act}<em class="act-jp">${actJp(d)}</em></span></div>`;
    };
    const route = [];
    if (sp.player) { route.push(at(sp.player.pos.x, sp.player.pos.z)); mark(sp.player.pos, 'lz', '', ''); }
    // act 1: the picket posts and the yard around them
    const pk = siteOf('mt_squad', 'mt');
    if (!pk.length && sp.mt) for (const m of sp.mt) pk.push([m.pos.x, m.pos.z]);
    let zone = null;
    for (const [x, z] of pk) { const q = at(x, z); zone = zone ? [Math.min(zone[0], q[0]), Math.min(zone[1], q[1]), Math.max(zone[2], q[0]), Math.max(zone[3], q[1])] : [q[0], q[1], q[0], q[1]]; }
    if (zone) {
      html += `<div class="mm-zone" style="left:${(zone[0] - 3).toFixed(2)}%;top:${(zone[1] - 3).toFixed(2)}%;width:${(zone[2] - zone[0] + 6).toFixed(2)}%;height:${(zone[3] - zone[1] + 6).toFixed(2)}%"></div>`;
      for (const [x, z] of pk) mark(_c.set(x, 0, z), 'mt', '', '');
      route.push([Math.max(zone[0], Math.min(zone[2], route.length ? route[0][0] : 50)), (route.length && route[0][1] > zone[3] ? zone[3] + 3 : zone[1] - 3)]);
    }
    // act 2: the three relays (any order); act 3 / 4: where the big units are expected
    const rl = (sp.relay || []).map((r) => ({ q: at(r.pos.x, r.pos.z), pos: r.pos })).sort((a, b) => a.q[1] - b.q[1]);
    for (const r of rl) mark(r.pos, 'relay', '', '');
    const hv = siteOf('heavy', 'heavy')[0], bs = sp.boss && sp.boss[0];
    const hq = hv && at(hv[0], hv[1]), bq = bs && at(bs.pos.x, bs.pos.z);
    if (hq) { mark(_c.set(hv[0], 0, hv[1]), 'heavy', '', ''); }
    if (bq) { mark(bs.pos, 'boss', '', ''); }
    html = `<svg class="map-route" viewBox="0 0 100 100" preserveAspectRatio="none"><path class="u" d="M${route.map((q) => q.map((v) => v.toFixed(2)).join(' ')).join('L')}"></path><path d="M${route.map((q) => q.map((v) => v.toFixed(2)).join(' ')).join('L')}"></path></svg>` + html;
    if (zone) plate(1, zone[0] - 3, zone[1] - 3, STAGES[0], 'up');
    rl.forEach((r, k) => {
      if (k === rl.length - 1) plate(2, r.q[0], r.q[1], STAGES[1], r.q[0] > 62 ? 'l' : 'r');
      else html += `<div class="mm-act a2" style="left:${r.q[0].toFixed(2)}%;top:${r.q[1].toFixed(2)}%"><b>2</b></div>`;
    });
    if (hq) plate(3, hq[0], hq[1], STAGES[2], hq[0] > 62 ? 'l' : 'r');
    if (bq) plate(4, bq[0], bq[1], STAGES[3], bq[0] > 62 ? 'l' : 'r');
    marks.innerHTML = html;
    const north = s.querySelector('.map-north');
    north.style.transform = `rotate(${mapNorthAngle().toFixed(1)}deg)`;
    north.querySelector('span').style.transform = `rotate(${(-mapNorthAngle()).toFixed(1)}deg)`;
  }

  // ------------------------------------------------------------------------------ results
  function rowDefs(result) {
    const ok = result && result.status === 'complete';
    const k = (result && result.kills) || {};
    const br = (result && result.breakdown) || { timeScore: 0, dmgScore: 0, kitScore: 0 };
    let killsTotal = 0;
    for (const id in k) killsTotal += k[id];
    const killSub = bi(KILL_ROWS.map(([id, n]) => `${n} ${k[id] || 0}`).join('   '), KILL_ROWS.map(([id, , j]) => `${j} ${k[id] || 0}`).join('   '));
    const cps = (result && result.checkpointsUsed) || 0;
    const time = result ? result.time : 0;
    const rows = [
      { en: ok ? 'CLEAR TIME' : 'OPERATION TIME', jp: '作戦時間', value: time, fmt: (v) => fmtClock(v), sub: ok ? bi(`PAR ${clockShort(result.parTime || PAR_TIME)}`, `規定時間 ${clockShort(result.parTime || PAR_TIME)}`) : '', pts: ok ? [br.timeScore, 40] : null },
      { en: 'DAMAGE TAKEN', jp: '被ダメージ', value: result ? result.damageTaken : 0, fmt: (v) => `${fmtInt(v)} AP`, sub: '', pts: ok ? [br.dmgScore, 40] : null },
      { en: 'REPAIR KITS USED', jp: '修復キット使用', value: result ? result.kitsUsed : 0, fmt: (v) => `${Math.round(v)} / 3`, sub: '', pts: ok ? [br.kitScore, 20] : null },
      { en: 'ENEMIES DESTROYED', jp: '撃破数', value: killsTotal, fmt: (v) => String(Math.round(v)), sub: killSub, pts: null },
    ];
    if (ok) rows.push({ en: 'AP REMAINING', jp: '残存AP', value: result.apRemaining || 0, fmt: (v) => fmtInt(v), sub: '', pts: null });
    else {
      rows.push({ en: 'CAUSE', jp: '失敗要因', value: 0, fmt: () => (result && result.reason === 'timeout' ? bi('TIME LIMIT', '時間切れ') : bi('RIG DESTROYED', '機体大破')), sub: '', pts: null, text: true });
      const st = result ? Math.min(STAGES.length, (result.stage || 0) + 1) : 1, d = STAGES[st - 1];
      rows.push({ en: 'PROGRESS', jp: '進行度', value: 0, fmt: () => `ACT ${st} / ${STAGES.length}`, sub: bi(d.title, orderJp(d)) + (d.count > 1 && result ? `   ${result.progress || 0} / ${d.count}` : ''), pts: null, text: true });
    }
    if (cps > 0) rows.push({ en: 'CHECKPOINTS USED', jp: 'チェックポイント使用', value: cps, fmt: (v) => String(Math.round(v)), sub: ok ? bi('BEST POSSIBLE RANK: A', '評価の上限はA') : '', pts: null });
    return rows;
  }

  function fillResults(result) {
    const s = screens.results;
    const ok = result && result.status === 'complete';
    rev.result = result;
    s.classList.toggle('win', !!ok);
    s.classList.toggle('lose', !ok);
    const word = ok ? 'MISSION COMPLETE' : 'MISSION FAILED';
    s.querySelector('.res-head').innerHTML = `<span class="sr">${word}</span>${stencilSVG(word, { cls: 'res-svg', track: 11 })}`;
    s.querySelector('.res-head-jp').textContent = ok ? '作戦完了、第7埠頭を制圧' : (result && result.reason === 'timeout' ? '作戦失敗、時間切れ' : '作戦失敗、機体大破');
    s.querySelector('.rank-letter').innerHTML = ok ? stencilSVG(result.rank, { cls: 'rank-svg', title: `RANK ${result.rank}` }) : '';
    s.querySelector('.rank-label').innerHTML = bi('RANK', '評価');
    s.querySelector('.rank-score').innerHTML = ok ? bi(`SCORE ${result.score} / 100`, `総合 ${result.score} / 100`) : '';
    s.querySelector('.rank-frame').className = `rank-frame r-${ok ? result.rank : 'none'}`;
    s.querySelector('.res-diff').innerHTML = diffLabel();
    if (!ok) {
      const id = (result && result.stageId) || '';
      if (loss.act === id) loss.n++; else { loss.act = id; loss.n = 1; }
      const tip = tipFor(result);
      s.querySelector('.tip-en').textContent = tip[0]; s.querySelector('.tip-jp').textContent = jpWrap(tip[1]);
      s.querySelector('.tip-diff').innerHTML = loss.n >= 2 && game.difficulty !== DIFFICULTIES[0]
        ? easier() : '';
    } else loss.n = 0;
    const defs = rowDefs(result);
    rev.rows.forEach((r, i) => {
      const d = defs[i] || null;
      r.def = d;
      r.el.style.display = d ? '' : 'none';
      if (!d) return;
      r.en.textContent = d.en; r.jp.textContent = d.jp; r.sub.innerHTML = d.sub; r.shown = '';
      r.el.classList.toggle('nopts', !d.pts);
      if (!d.pts) r.ptsN.textContent = '—';
      r.el.classList.toggle('text', !!d.text);
    });
    rev.total.el.style.display = ok ? '' : 'none';
    s.querySelectorAll('.rank-scale span').forEach((e) => e.classList.toggle('on', !!ok && e.dataset.r === result.rank));
    s.querySelector('.rank-scale').style.display = ok ? '' : 'none';
    s.querySelector('.rank-note').innerHTML = ok && result.rankCapped ? 'RANK LIMITED TO A<em>チェックポイント使用のため</em>' : '';
    if (ok) { const B = result.breakdown, n = [B.timeScore, B.dmgScore, B.kitScore].map(Math.round); rev.total.sub.innerHTML = bi(`TIME ${n[0]} + DAMAGE ${n[1]} + KITS ${n[2]}`, `時間 ${n[0]} + 被ダメージ ${n[1]} + 修復 ${n[2]}`); }
    setStrip(s, ok ? STAGES.length : result ? result.stage || 0 : 0, ok ? -1 : result ? result.stage || 0 : 0, !ok);
    offerRetry(retryBtn.results, !ok && canRetry());
    diffBtns[1].hidden = !!ok;
    if (current === 'results') { sel.results = -1; select('results', 0, false); }
    rev.t = api.revealInstant ? 99 : 0; rev.on = true;
    applyReveal(rev.t);
  }

  /** Pure function of the reveal time: every visual is recomputed (deterministic captures). */
  function applyReveal(t) {
    const s = screens.results;
    const res = rev.result;
    const ok = res && res.status === 'complete';
    const head = ease((t - REVEAL.head) / 0.4);
    const top = s.querySelector('.res-top');
    top.style.opacity = head.toFixed(3);
    top.style.transform = `translateX(${((1 - head) * -24).toFixed(1)}px)`;
    rev.rows.forEach((r, i) => {
      if (!r.def) return;
      const t0 = REVEAL.row0 + i * REVEAL.rowGap;
      const k = ease((t - t0) / 0.3);
      r.el.style.opacity = k.toFixed(3);
      r.el.style.transform = `translateX(${((1 - k) * 18).toFixed(1)}px)`;
      const c = ease((t - t0 - 0.1) / REVEAL.count);
      const v = r.def.text ? r.def.fmt(0) : r.def.fmt(r.def.value * c);
      if (v !== r.shown) { r.shown = v; if (r.def.text) r.val.innerHTML = v; else r.val.textContent = v; }
      r.el.classList.toggle('lit', t >= t0 && t < t0 + 0.45);
      if (r.def.pts) {
        const [pv, pm] = r.def.pts;
        r.meter.style.transform = `scaleX(${((pv / pm) * c).toFixed(3)})`;
        r.ptsN.textContent = `+${Math.round(pv * c)}`;
      }
    });
    const tk = ease((t - REVEAL.total) / 0.35);
    rev.total.el.style.opacity = tk.toFixed(3);
    rev.total.val.textContent = ok ? `${Math.round(res.score * ease((t - REVEAL.total) / 0.5))}` : '';
    
    const pk = ease((t - REVEAL.total - 0.25) / 0.35);
    const po = res && res.payout;
    rev.pay.el.style.opacity = pk.toFixed(3);
    if (po) {
      const c = ease((t - REVEAL.total - 0.3) / 0.6);
      const v = [po.reward, -po.repair, -po.ammo, po.net];
      for (let i = 0; i < 4; i++) {
        const n = Math.round(v[i] * c);
        rev.pay.vals[i].textContent = `${n < 0 ? '−' : ''}${fmtInt(Math.abs(n))} CR`;
        rev.pay.vals[i].classList.toggle('neg', n < 0);
      }
    }
    const rk = (t - REVEAL.rank) / 0.28;
    const rankEl = s.querySelector('.res-rank');
    const kk = ease(rk);
    rankEl.style.opacity = Math.min(1, Math.max(0, rk * 2)).toFixed(3);
    rankEl.style.transform = `scale(${(1 + (1 - kk) * 0.9).toFixed(3)})`;
    rankEl.classList.toggle('stamp', rk >= 1 && rk < 2.2);
    const ak = ease((t - REVEAL.actions) / 0.3);
    const act = s.querySelector('.menu-actions');
    act.style.opacity = ak.toFixed(3);
    s.querySelector('.menu-hints').style.opacity = ak.toFixed(3);
    return t;
  }

  // ------------------------------------------------------------------------------ cameras
  const HERO = {
    // Title key art: low 3/4 front, long lens, rig on the right third.
    title: { yaw: 0.52, dist: 25, camUp: 1.7, lookUp: 5.6, shift: 6.8, fov: 36 },
    // Results: front 3/4 from the rig's left, rig between the table and the rank letter.
    results: { yaw: -0.62, dist: 33.5, camUp: 3.0, lookUp: 5.6, shift: 6.7, fov: 40 },
    // Briefing: behind the rig's shoulder, looking down the yard.
    briefing: { yaw: Math.PI + 0.42, dist: 17, camUp: 8.5, lookUp: 5.5, shift: -9, fov: 46 },
  };
  const _c = new THREE.Vector3(), _l = new THREE.Vector3();
  function heroCamera(name = 'title') {
    const h = HERO[name];
    const sp = game.player && game.player.spawned ? { pos: game.player.pos, yaw: game.player.yaw } : game.arena && game.arena.spawns && game.arena.spawns.player;
    if (!h || !sp) return false;
    // slow drift: the camera breathes around the pose (title only, live only; captures stay exact)
    const live = name === 'title' && !game.manual, q = driftT;
    const a = sp.yaw + h.yaw + (live ? 0.16 * Math.sin(q * 0.055) : 0);
    // window shape: the side offset follows the aspect; portrait centres the rig and steps back
    const asp = (window.innerWidth || 16) / Math.max(1, window.innerHeight || 9), k16 = asp / (16 / 9);
    const side = h.shift * Math.max(0, Math.min(1.35, k16 < 1 ? (k16 - 0.45) / 0.55 : 1 + (k16 - 1) * 0.8));
    const dist = (h.dist + (live ? 1.3 * Math.sin(q * 0.083 + 1) : 0)) * (k16 < 0.75 ? 1 + (0.75 - k16) * 1.1 : 1);
    const up = h.camUp + (live ? 0.5 * Math.sin(q * 0.071 + 2) : 0);
    _c.set(sp.pos.x + Math.sin(a) * dist, sp.pos.y + up, sp.pos.z + Math.cos(a) * dist);
    // shift the look point sideways (camera-right) so the rig sits off-centre
    const rx = -Math.cos(a), rz = Math.sin(a);
    _l.set(sp.pos.x + rx * side, sp.pos.y + h.lookUp, sp.pos.z + rz * side);
    const o = game.cam.override;
    if (live && o) { o.pos.copy(_c); o.look.copy(_l); o.fov = h.fov; } // drift: move the pose in place, no allocation
    else game.cam.setOverride({ pos: _c, look: _l, fov: h.fov });
    return true;
  }

  /** Screen transition: a short fade/slide-in (CSS; live play only, so captures stay exact). */
  function enter(scr, changed) {
    if (!scr || !changed || game.manual) return;
    scr.classList.remove('enter');
    void scr.offsetWidth; // restart the animation (screen changes only, never per frame)
    scr.classList.add('enter');
  }

  // ------------------------------------------------------------------------------ options
  /** Push the current options into the game (camera tuning, audio mixer, render quality). */
  function applyOptions(withQuality) {
    if (sensBase) { CAMERA.lookSensitivity = sensBase * opts.sens; CAMERA.padLookSpeed = padBase * opts.sens; }
    if (shakeBase) CAMERA.shakeMaxRot = shakeBase * (opts.shake / 100);
    CAMERA.invertY = opts.invert;
    const au = game.audio;
    if (au && au.setVolume) au.setVolume(opts.master / 100);
    if (au && au.setMusicVolume) au.setMusicVolume(opts.music / 100);
    if (au && au.setBusVolume) { au.setBusVolume('sfx', opts.sfx / 100); au.setBusVolume('voice', opts.voice / 100); }
    if (game.hud && game.hud.setOpacity) { game.hud.setOpacity(opts.hud / 100); game.hud.setSubtitles(opts.subs); if (game.hud.setMotion) game.hud.setMotion(opts.shake / 100); }
    if (game.hud && game.hud.setLang) { if (langOn !== opts.lang) { langOn = opts.lang; game.hud.setLang(opts.lang); document.documentElement.lang = opts.lang === 'en' ? 'en' : 'ja'; } game.hud.setPrompts(opts.prompts); }
    if (withQuality && opts.quality) game.setQuality(opts.quality);
  }
  function optValue(d) {
    if (d.k === 'difficulty') return game.difficulty || opts.difficulty; // ?difficulty= and tests may set it directly
    if (d.k === 'quality') return opts.quality || (game.pipeline && game.pipeline.quality) || game.params.quality || 'high';
    return opts[d.k];
  }
  const diffCfg = () => DIFFICULTY[game.difficulty] || DIFFICULTY[DEFAULT_DIFFICULTY];
  /** Apply the chosen difficulty. Never part of applyOptions(): that also runs on every click. */
  function applyDifficulty() { if (game.setDifficulty) game.setDifficulty(opts.difficulty); refreshDifficulty(); }
  const diffLabel = () => bi(diffCfg().label, DIFF_JP[game.difficulty] || DIFF_JP[DEFAULT_DIFFICULTY]);
  function refreshDifficulty() { for (const b of diffBtns) b.querySelector('.note').innerHTML = diffLabel(); }
  /** Redraw every option row (value text, meter, segments) and the detail panel. */
  function refreshOptions() {
    const s = screens.options;
    const rows = s.querySelectorAll('.menu-btn.opt');
    OPTIONS.forEach((d, i) => {
      const b = rows[i], v = optValue(d);
      if (d.list || d.bool) {
        const on = d.bool ? (v ? 1 : 0) : d.list.indexOf(v);
        b.querySelectorAll('.opt-seg b').forEach((e, k) => e.classList.toggle('on', k === on));
      } else {
        b.querySelector('.opt-meter i').style.transform = `scaleX(${((v - d.min) / (d.max - d.min)).toFixed(3)})`;
        b.querySelector('.v').textContent = d.fmt(v);
      }
    });
    // live preview: HUD sample at the chosen opacity, subtitle sample at the chosen size
    const pv = s.querySelector('.opt-preview');
    pv.querySelector('.pv-hud').style.opacity = String(opts.hud / 100);
    pv.querySelector('.pv-radio').className = `pv-radio sub-${opts.subs}`;
    const i = sel.options || 0, d = OPTIONS[i];
    pv.classList.toggle('focus-hud', !!d && d.k === 'hud');
    pv.classList.toggle('focus-subs', !!d && d.k === 'subs');
    s.querySelector('.oh-title').innerHTML = d ? bi(d.en, d.jp) : i === OPTIONS.length ? bi('RESET DEFAULTS', '初期設定に戻す') : bi('BACK', '戻る');
    s.querySelector('.oh-en').textContent = d ? d.help[0] : (i === OPTIONS.length ? 'Restore every setting on this screen to its default value.' : 'Return to the previous screen. Settings are saved automatically.');
    s.querySelector('.oh-jp').textContent = jpWrap(d ? d.help[1] : (i === OPTIONS.length ? 'この画面の設定をすべて初期値に戻す。' : '前の画面に戻る。設定は自動で保存されます。'));
  }

  const api = {
    name: 'menus',
    order: 910,
    revealInstant: false,
    get current() { return current; },
    heroCamera,
    init(g) {
      build(g.overlay);
      g.menus = api;
      api.revealInstant = !!g.manual;
      sensBase = CAMERA.lookSensitivity; padBase = CAMERA.padLookSpeed; shakeBase = CAMERA.shakeMaxRot || 0;
      autoQuality = g.params.quality;
      // language: ?lang= wins; otherwise what was saved; otherwise the browser's (never in test mode: captures stay exact)
      const ql = new URLSearchParams(location.search).get('lang');
      OPT_DEFAULT.lang = LANGS.includes(ql) ? ql : g.params.test ? 'both' : defaultLang(window.navigator);
      opts = loadOptions(g);
      if (LANGS.includes(ql)) opts.lang = ql;
      // saved quality only when the URL does not force one (and never in test mode)
      applyOptions(!g.params.test && !new URLSearchParams(location.search).has('quality'));
      if (!g.params.test && !new URLSearchParams(location.search).has('difficulty')) applyDifficulty(); else refreshDifficulty();
      vizBars = [...screens.briefing.querySelectorAll('.comm .viz i')];
      g.events.on('game:resize', () => { if (current === 'title' || current === 'briefing' || current === 'results') heroCamera(current); }); // framing follows the window shape
      g.events.on('input:action', (e) => api._onAction(e));
      g.events.on('mission:end', () => api.show('results'));
      g.events.on('game:state', (e) => {
        if (e.to === 'playing') {
          api.hideAll();
          if (e.from === 'title' || e.from === 'briefing' || e.from === 'results') g.cam.clearOverride();
        }
        if (e.to === 'paused') api.show('pause');
      });
      // First user gesture unlocks audio.
      const unlock = () => { g.audio.unlock(); applyOptions(false); };
      window.addEventListener('pointerdown', unlock, { once: true });
      window.addEventListener('keydown', unlock, { once: true });
    },
    reset() {
      rev.on = false;
      api.revealInstant = !!game.manual;
    },
    show(name) {
      const prev = current;
      for (const k in screens) screens[k].style.display = k === name ? '' : 'none';
      current = name;
      enter(screens[name], prev !== name);
      if (lists[name]) { sel[name] = -1; select(name, 0, false); }
      if (name === 'title' || name === 'controls') {
        if (game.state !== 'title') game.setState('title');
        heroCamera('title');
        if (name === 'title' && prev !== 'controls') introT = game.manual ? 99 : 0;
      }
      if (name === 'briefing') {
        game.setState('briefing');
        heroCamera('briefing');
        briefFrames = 0;
        refreshDifficulty();
        buildMap();
        typeT = game.manual ? 1e6 : 0;
        api._type();
        if (!game.manual && game.audio.radio) game.audio.radio(Math.min(9, INTEL_EN.length * 2.2 / 90)); // LEDGER briefing voice (audio lane)
      }
      if (name === 'pause') {
        const m = game.mission;
        const s = screens.pause;
        if (m) {
          const o = m.logic.objective();
          s.querySelector('.po-title').textContent = o.title || '';
          s.querySelector('.po-jp').textContent = jpWrap(orderJp(m.logic.current) || o.jp || '');
          s.querySelector('.po-time').innerHTML = `${diffLabel()}   ${clockShort(m.logic.time)}`;
          s.querySelector('.po-prog').textContent = o.count > 1 ? `${o.progress} / ${o.count}` : '';
          setStrip(s, m.logic.stage, m.logic.stage);
          offerRetry(retryBtn.pause, canRetry());
        }
      }
      if (name === 'results') {
        if (game.state !== 'results') game.setState('results');
        heroCamera('results');
        const res = game.mission && game.mission.result;
        if (res && res !== rev.result) fillResults(res);
      }
    },
    hideAll() { for (const k in screens) screens[k].style.display = 'none'; current = null; },
    /** OPTIONS screen from the title or the pause menu (the game state is left as it is). */
    openOptions(from = 'title') {
      optFrom = from;
      for (const k in screens) screens[k].style.display = k === 'options' ? '' : 'none';
      enter(screens.options, current !== 'options');
      current = 'options';
      screens.options.classList.toggle('over-game', from === 'pause');
      sel.options = -1; select('options', 0, false);
      refreshOptions();
    },
    /** CONTROLS from the title or from the briefing (which stays loaded: no second voice-over). */
    openControls(from = 'title') {
      if (from === 'title') { ctlFrom = from; api.show('controls'); return; }
      ctlFrom = from;
      for (const k in screens) screens[k].style.display = k === 'controls' ? '' : 'none';
      enter(screens.controls, current !== 'controls');
      current = 'controls'; sel.controls = -1; select('controls', 0, false);
    },
    closeControls() {
      if (ctlFrom !== 'briefing') { api.show('title'); return; }
      ctlFrom = 'title';
      screens.controls.style.display = 'none'; screens.briefing.style.display = '';
      current = 'briefing'; buildMap();
    },
    /** Debug / tests: the open question's screen name, or ''. */
    get asking() { return current === 'confirm' ? askFrom : ''; },
    closeOptions() {
      saveOptions(game, opts);
      if (optFrom === 'pause' && game.state === 'paused') api.show('pause');
      else api.show('title');
    },
    /** Change option i by dir steps (-1 / +1); cycle = wrap around (Enter / click on the row). */
    adjustOption(i, dir, cycle) {
      const d = OPTIONS[i];
      if (!d || !dir) return;
      if (d.bool) opts[d.k] = !opts[d.k];
      else if (d.list) {
        const n = d.list.length, cur = d.list.indexOf(optValue(d));
        let k = cur + dir;
        k = cycle ? (k + n) % n : Math.max(0, Math.min(n - 1, k));
        opts[d.k] = d.list[k];
      } else {
        const v = Math.round((opts[d.k] + dir * d.step) / d.step) * d.step;
        opts[d.k] = Math.max(d.min, Math.min(d.max, cycle && v > d.max ? d.min : v));
        opts[d.k] = Number(opts[d.k].toFixed(2));
      }
      applyOptions(d.k === 'quality');
      if (d.k === 'difficulty') applyDifficulty();
      if (d.k === 'prompts' && opts.prompts && game.hud.coach) game.hud.coach.forget();
      saveOptions(game, opts);
      refreshOptions();
      game.audio.play('ui_select');
    },
    resetOptions() {
      opts = { ...OPT_DEFAULT };
      if (autoQuality && game.params.quality !== autoQuality) game.setQuality(autoQuality);
      applyOptions(false);
      applyDifficulty();
      if (game.hud.coach) game.hud.coach.forget();
      saveOptions(game, opts);
      refreshOptions();
    },
    /** Current option values (read-only copy; for tests / debug). */
    get options() { return { ...opts }; },
    resume() {
      if (game.state !== 'paused') return;
      game.setState('playing');
      if (!game.params.test) game.input.requestPointerLock();
    },
    toTitle() {
      game.startSession({ state: 'title' });
      api.show('title');
    },
    /** Test API helper: fill + show results immediately. */
    showResults(result) { api.show('results'); fillResults(result); },
    /** Jump the results reveal to its end state (or to time t). */
    finishReveal(t = 99) { rev.t = t; if (rev.result) applyReveal(t); },
    _type() {
      const s = screens.briefing;
      const n = Math.floor(typeT);
      const en = INTEL_EN.length, jp = INTEL_JP.length;
      const pe = s.querySelector('.intel-en'), pj = s.querySelector('.intel-jp');
      const ne = Math.min(en, n), nj = Math.min(jp, Math.max(0, Math.floor((n - en * 0.25) * (jp / en))));
      // typed part + invisible remainder, so the layout never shifts while typing
      pe.firstChild.textContent = INTEL_EN.slice(0, ne); pe.lastChild.textContent = INTEL_EN.slice(ne);
      pj.firstChild.textContent = INTEL_JP.slice(0, nj); pj.lastChild.textContent = INTEL_JP.slice(nj);
      pe.classList.toggle('typing', ne < en);
      pj.classList.toggle('typing', nj < jp && ne >= en * 0.25);
    },
    update() {
      // Results reveal runs on the sim clock (the sim keeps stepping in 'results').
      if (rev.on && current === 'results' && rev.t < 20) {
        const before = rev.t;
        rev.t += game.rawDt;
        applyReveal(rev.t);
        const rowsAt = [REVEAL.row0, REVEAL.row0 + REVEAL.rowGap, REVEAL.row0 + 2 * REVEAL.rowGap, REVEAL.row0 + 3 * REVEAL.rowGap, REVEAL.total];
        for (const at of rowsAt) if (before < at && rev.t >= at) game.audio.play('objective_tick');
        if (before < REVEAL.rank && rev.t >= REVEAL.rank) game.audio.play(rev.result && rev.result.status === 'complete' ? 'objective' : 'alarm');
      }
    },
    frame(alpha, realDt) {
      const dt = Math.min(0.1, realDt || 0);
      // sortie: fade in from black once the mission runs (0.15 s hold, 0.7 s fade)
      if (sortieT < 1.2) {
        if (game.state === 'playing') sortieT += dt;
        const k = Math.min(1, Math.max(0, (sortieT - 0.15) / 0.7));
        fadeEl.style.opacity = (1 - k * k * (3 - 2 * k)).toFixed(3);
        fadeEl.style.display = k >= 1 ? 'none' : 'block';
      }
      if (current === 'briefing') {
        briefFrames++;
        if (typeT < INTEL_EN.length * 2.2) { typeT += dt * 90; api._type(); }
        // comm visualiser: follows LEDGER's voice level when audio runs (hud.js voiceLevels);
        // deterministic speech envelope otherwise (clock = typewriter time, frozen in captures)
        const au = game.audio, live = !!(au && au.unlocked && au.level);
        const talking = game.manual || typeT < INTEL_EN.length * 1.05;
        voiceLevels(vizLv, live ? au.level() : 0, live, talking, game.manual ? 1.37 : typeT / 90, game.manual ? 0 : dt);
        for (let i = 0; i < vizBars.length; i++) {
          const q = Math.round(vizLv[i] * 50);
          if (vizQ[i] !== q) { vizQ[i] = q; vizBars[i].style.transform = `scaleY(${q / 50})`; }
        }
      }
      // key-art drift (options and controls opened from the title keep it running behind them)
      if (!game.manual && game.state === 'title') { driftT += dt; heroCamera('title'); }
      if (current === 'title' && introT < 4) {
        introT += dt;
        const s = screens.title;
        const k = ease((introT - 0.2) / 1.1);
        s.style.setProperty('--intro', k.toFixed(3));
      } else if (current === 'title' && introT >= 4) screens.title.style.setProperty('--intro', '1');
    },
    _onAction(e) {
      const st = game.state;
      const scr = current && screens[current];
      const visible = scr && scr.style.display !== 'none' && st !== 'playing';
      if (current === 'options' && visible) {
        if (e.action === 'pause') { game.audio.play('ui_select'); api.closeOptions(); return; }
        const i = sel.options || 0;
        if (i < OPTIONS.length && (e.action === 'look_left' || e.action === 'move_left')) { api.adjustOption(i, -1, false); return; }
        if (i < OPTIONS.length && (e.action === 'look_right' || e.action === 'move_right')) { api.adjustOption(i, 1, false); return; }
      }
      if (current === 'confirm' && e.action === 'pause') { game.audio.play('ui_select'); answer(false); return; }
      if (e.action === 'pause') {
        if (st === 'playing') game.setState('paused');
        else if (st === 'paused') api.resume();
        else if (current === 'controls') { game.audio.play('ui_select'); api.closeControls(); }
        else if (current === 'briefing') { game.audio.play('ui_select'); api.show('title'); }
      } else if (visible && (e.action === 'look_up' || e.action === 'move_forward')) select(current, (sel[current] || 0) - 1, true, -1);
      else if (visible && (e.action === 'look_down' || e.action === 'move_back')) select(current, (sel[current] || 0) + 1, true, 1);
      else if (visible && ROW_MENUS.has(current) && (e.action === 'look_left' || e.action === 'move_left')) select(current, (sel[current] || 0) - 1, true, -1);
      else if (visible && ROW_MENUS.has(current) && (e.action === 'look_right' || e.action === 'move_right')) select(current, (sel[current] || 0) + 1, true, 1);
      else if (e.action === 'confirm' || (e.source === 'gamepad' && e.code === 'Pad0')) {
        if (!visible) return;
        const L = lists[current];
        const b = L && L[sel[current] || 0];
        if (b) b.click();
      }
    },
  };
  return api;
}

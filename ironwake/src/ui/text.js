// src/ui/text.js — UI language + the ONE glossary of the game (pure, no DOM; owner: UI lane).
// Unit-tested in tests/ui_layout.test.mjs.
//
// LANGUAGE   'ja'    Japanese is the large line, English only survives as artwork (logo, act names,
//                    model numbers). Default when the browser speaks Japanese.
//            'en'    English only.     'both'  English line + Japanese line (default elsewhere).
//   hud.js / menus.js put `ui-ja` / `ui-en` / `ui-both` on #ui; css/ui.css shows or hides the two halves:
//   .x-en / .x-jp (built by bi() here or by menus.js splitting "EN<em>JP</em>") and the named pairs
//   (.obj-title / .obj-jp ...). Words that live in ONE element (weapon states, tags) come from word().
// GLOSSARY   STAGGER = 体勢 / 体勢崩壊 · front plate = 前面装甲 · HV-9 = 攻城機「バルワーク」 ·
//            GC-X1 = 敵リグ「シンダーハウンド」 · relay = 中継機 · GNAT = 小型無人機「グナット」
//   Callouts are written by many files; callout() below maps them onto this glossary by their English
//   text and says how loud they are ('order' = amber note, only real danger keeps the red stripes).
import { STAGES } from '../game/missionLogic.js';

export const LANGS = ['ja', 'en', 'both'];
let lang = 'both';
export const uiLang = () => lang;
export function setUiLang(v) { lang = LANGS.includes(v) ? v : 'both'; return lang; }
export function defaultLang(nav) {
  const l = String((nav && ((nav.languages && nav.languages[0]) || nav.language)) || '').toLowerCase();
  return l.startsWith('ja') ? 'ja' : 'both';
}

/** "EN" + "JP" as markup whose halves follow the language. */
export const bi = (en, jp) => `<span class="x-en">${en}</span><em class="x-jp">${jp}</em>`;
/** Text that goes to one element: Japanese in 'ja', English otherwise. */
export const pick = (en, jp) => (lang === 'ja' && jp ? jp : en);

// ---- words that sit alone in one HUD element: [EN, JP]
const WORDS = {
  READY: '使用可', RELOAD: '装填中', LOW: '残弾少', EMPTY: '弾切れ', CHARGING: '充填中', ACTIVE: '斬撃中',
  'L-ARM': '左腕', 'R-ARM': '右腕', 'L-BACK': '左背', 'R-BACK': '右背',
  BOOST: 'ブースト ON', 'BOOST OFF': 'ブースト OFF', 'ASSAULT BOOST': 'アサルトブースト',
  STAGGER: '体勢', STAGGERED: '体勢崩壊', HANDLER: 'オペレーター', 'm ALT': 'm 高度',
};
/** One HUD word in the current language (a plain table look-up: safe every frame). */
export function word(en) { return lang === 'ja' && WORDS[en] !== undefined ? WORDS[en] : en; }

// ---- units
/** Kill log / results: actor type -> Japanese name. */
export const KIND_JP = { mt: 'ピケット', drone: 'グナット', turret: '中継機', heavy: 'バルワーク', boss: 'シンダーハウンド' };
export const BIG_JP = { heavy: '攻城機「バルワーク」', boss: '敵リグ「シンダーハウンド」' };
const NAME_JP = { 'PK-2 PICKET': 'ピケット', 'PK-2L SQUAD LEADER': '隊長機', 'PK-2S MARKSMAN': '狙撃機', GNAT: 'グナット', 'RELAY GENERATOR': '中継機',
  'HV-9 BULWARK': 'バルワーク', 'GC-X1 CINDERHOUND': 'シンダーハウンド' };
export const unitJp = (name, type) => NAME_JP[name] || KIND_JP[type] || name;

// ---- acts: wording on top of STAGES (missionLogic.js keeps the ids, counts and the English)
const ACT_JP = {
  mt_squad: { actJp: '凪', jp: 'ピケット部隊を撃破せよ' },
  relays: { actJp: '灯火管制', jp: '中継機を破壊せよ' },
  heavy: { actJp: '城塞', jp: '攻城機「バルワーク」を撃破せよ' },
  boss: { actJp: '残火の猟犬', jp: '敵リグ「シンダーハウンド」を撃破せよ' },
};
export const actJp = (d) => (d && ACT_JP[d.id] ? ACT_JP[d.id].actJp : (d && d.actJp) || '');
export const orderJp = (d) => (d && ACT_JP[d.id] ? ACT_JP[d.id].jp : (d && (d.objectiveJp || d.jp)) || '');
export const actById = (id) => STAGES.find((d) => d.id === id) || null;

export const DIFF_JP = { easy: 'イージー', normal: 'ノーマル', hard: 'ハード' };

// ---- callouts: English text as written by the caller -> [en, jp, kind, extra]
const O = 'order';
const CALLS = {
  'SPOTTER ON THE DEPOT ROOF': ['KILL THE SPOTTER: HE DIRECTS THE SHELLS', '砲撃を誘導中：倉庫屋上の観測機を撃破せよ', O, { mark: 'spotter', min: 4 }],
  'SPOTTER DOWN: MORTARS BLIND': ['SPOTTER DOWN: SHELLING STOPPED', '観測機を撃破：砲撃停止', 'good'],
  'RELAY SHIELDED: KILL THE LINK WALKER': ['RELAY SHIELDED: KILL THE SHIELD WALKER', '障壁展開中：先に防壁機を撃破せよ', O, { min: 4 }],
  'BARRIER DOWN': ['BARRIER DOWN: HIT THE RELAY', '障壁消失：中継機を狙え', 'good'],
  'RELAY LAUNCHING DRONES': ['RELAY LAUNCHING DRONES', '中継機がグナットを射出', O],
  'DRONES OVERHEAD': ['DRONES OVERHEAD', '上空にグナット', O],
  'DRONE HIVE ACTIVE': ['DRONE HIVE ACTIVE: CUT THE RELAY FAST', 'グナットが次々に出現：中継機を急いで破壊せよ', O],
  'PICKETS ON THE FLANK': ['PICKETS ON THE FLANK', '側面にピケット', O],
  'SQUAD LEADER INBOUND': ['SQUAD LEADER INBOUND', '隊長機が接近', O],
  'LEADER CALLING THE BATTERY': ['LEADER CALLS FOR SHELLS: KEEP MOVING', '隊長機が砲撃を要請：足を止めるな', 'warn'],
  'ENEMY REINFORCEMENTS': ['ENEMY REINFORCEMENTS', '敵の増援', O],
  'ESCORT WALKERS': ['ESCORT WALKERS', '護衛のピケット', O],
  'WARNING: SIEGE CLASS HV-9': ['WARNING: SIEGE WALKER HV-9 "BULWARK"', '警告：攻城機「バルワーク」出現', 'warn', { unit: 'heavy' }],
  'WARNING: RIVAL RIG INBOUND': ['WARNING: RIVAL RIG "CINDERHOUND"', '警告：敵リグ「シンダーハウンド」接近', 'warn', { unit: 'boss' }],
  'RIVAL RIG  GC-X1 CINDERHOUND': ['RIVAL RIG GC-X1 "CINDERHOUND"', '敵リグ「シンダーハウンド」', O, { card: true }],
  'MANTLET DESTROYED': ['FRONT PLATE DESTROYED', '前面装甲を破壊', 'good'],
  'ARMOR HOLDS: BREAK THE MANTLET OR BAIT THE RAM': ['ARMOR HOLDS: BREAK THE FRONT PLATE, OR BAIT ITS CHARGE INTO A WALL', '装甲が弾く：前面装甲を壊すか、突進を壁へ誘え', O, { min: 3.6 }],
  'LOW FRAME RATE · SET GRAPHICS QUALITY TO LOW': ['LOW FRAME RATE: SET GRAPHICS QUALITY TO LOW', '動作が重いとき：Esc → 設定 → 画質を「低」に', 'info'],
  'TARGET STAGGERED': ['TARGET STAGGERED: HIT IT HARD', '敵の体勢崩壊：大技を叩き込め', 'good'],
  'BULWARK: ARMOR JETTISONED': ['BULWARK: CORE OVERLOAD', 'バルワーク：装甲投棄、炉心過負荷', 'warn'],
  'RADIATOR EXPOSED: HIT ITS BACK': ['RADIATOR EXPOSED: HIT ITS BACK', '放熱器が露出：背面を狙え', 'good'],
  'CINDERHOUND — LIMITER RELEASED': ['CINDERHOUND: LIMITER OFF', 'シンダーハウンド：リミッター解除', 'warn'],
  'SUPPLY POD INBOUND': ['SUPPLY POD: WALK UP TO IT', '補給ポッド投下：近づけば補給できる', 'info', { min: 3.4 }],
  RESUPPLIED: ['RESUPPLIED: ALL AMMO, PART OF AP', '補給完了：弾薬全回復・AP一部回復', 'good'],
  'CHECKPOINT SAVED': ['CHECKPOINT SAVED', 'チェックポイント記録', 'info'],
};
/** Glossary form of a callout: writes {text, jp, kind, seconds, mark, card, unit} into `out`. */
export function callout(text, jp, kind, seconds, out = {}) {
  const c = CALLS[text], x = (c && c[3]) || null;
  out.text = c ? c[0] : text; out.jp = c ? c[1] : jp; out.kind = c ? c[2] : kind;
  out.seconds = x && x.min ? Math.max(x.min, seconds) : seconds;
  out.mark = x && x.mark ? x.mark : ''; out.card = !!(x && x.card); out.unit = (x && x.unit) || '';
  return out;
}
export const CALLOUT_KEYS = Object.keys(CALLS);

// ---- input: what to press, per device. `m` = mouse button drawn as an icon (0 left, 1 wheel, 2 right)
export const KEYS = {
  fire_r: { m: 0, pad: 'RT' }, fire_l: { m: 2, pad: 'LT' }, fire_lb: { k: 'Q', pad: 'LB' }, fire_rb: { k: 'E', pad: 'RB' },
  quick_boost: { k: 'SHIFT', pad: 'B' }, jump: { k: 'SPACE', pad: 'A' }, assault_boost: { k: 'F', pad: 'L3' }, boost_toggle: { k: 'C', pad: 'SELECT' },
  lock_switch: { k: 'TAB', pad: 'Y' }, repair: { k: 'R', pad: 'X' }, move: { k: 'W A S D', pad: 'L STICK' }, aim: { m: -1, pad: 'R STICK' },
};
/** Small mouse with one lit button (-1 = none: "move the mouse"). */
export const mouseIcon = (b) => `<i class="ms m${b < 0 ? 'x' : b}" aria-hidden="true"><i></i></i>`;
export function keyCap(action, pad = false) {
  const k = KEYS[action];
  return pad ? `<kbd>${k.pad}</kbd>` : k.k ? `<kbd>${k.k}</kbd>` : mouseIcon(k.m);
}

// ---- after a loss: one piece of advice, by cause and act
export const TIPS = {
  timeout: ['Do not hunt every walker. Go straight for the marked objective.', '全部の敵を倒さなくてよい。印の付いた目標へまっすぐ向かえ。'],
  mt_squad: ['A red laser means a shot is coming: quick boost sideways when it turns steady.', '赤いレーザーは発砲の合図。線が止まったら、クイックブーストで横へ避けろ。'],
  relays: ['While the shells fall, take the spotter on the depot roof first. The east relay needs its shield walker dead.', '砲撃が続くときは、先に倉庫屋上の観測機を撃破。東の中継機は防壁機を倒すと壊せる。'],
  heavy: ['Its front plate is hard. Circle it and shoot the radiator on its back.', '前面装甲は硬い。横へ回り込み、背面の放熱器を狙え。'],
  boss: ['Wait for the stagger, then hit with the blade and the cannon. Leave any ground that glows.', '体勢が崩れるまで撃ち続け、崩れたらブレードとキャノン。光る地面からは離れろ。'],
};
export function tipFor(result) {
  if (result && result.reason === 'timeout') return TIPS.timeout;
  return TIPS[(result && result.stageId) || 'mt_squad'] || TIPS.mt_squad;
}

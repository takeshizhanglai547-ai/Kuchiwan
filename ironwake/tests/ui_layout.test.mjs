// tests/ui_layout.test.mjs — window shapes: the HUD's JS scale (src/ui/layout.js uiLayout) and the
// CSS root font-size (css/ui.css html{}) must be the same number, and text must stay readable.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { uiLayout } from '../src/ui/layout.js';
import { STAGES } from '../src/game/missionLogic.js';
import { callout, CALLOUT_KEYS, setUiLang, uiLang, defaultLang, pick, word, actJp, orderJp, tipFor, BIG_JP } from '../src/ui/text.js';
import { LESSONS } from '../src/ui/coach.js';

const css = fs.readFileSync(new URL('../css/ui.css', import.meta.url), 'utf8');
const SIZES = [[1280, 720], [1920, 1080], [2560, 1440], [3840, 2160], [2560, 1080], [3440, 1440], [1024, 768], [1280, 1024], [800, 600], [720, 1280], [390, 844], [844, 390], [640, 480]];

/** Evaluate the css expression max(min(a vw, b vh), min(c px, d vw, e vh)) for a window. */
function cssRem(W, H) {
  const src = /html\s*\{\s*font-size:\s*([^;]+);/.exec(css)[1];
  const js = src.replace(/([\d.]+)vw/g, (_, v) => `(${v}*${W}/100)`).replace(/([\d.]+)vh/g, (_, v) => `(${v}*${H}/100)`).replace(/([\d.]+)px/g, '$1')
    .replace(/\bmax\(/g, 'Math.max(').replace(/\bmin\(/g, 'Math.min(');
  assert.match(js, /^[\d\s.,*/()Mathminx]+$/);
  return Function(`return ${js}`)();
}

test('layout.js scale equals the css root font-size (1rem = 10 design px)', () => {
  for (const [W, H] of SIZES) assert.ok(Math.abs(uiLayout(W, H).U * 10 - cssRem(W, H)) < 0.01, `${W}x${H}: ${uiLayout(W, H).U * 10} vs ${cssRem(W, H)}`);
});

test('16:9 windows scale 1:1, other shapes keep a readable floor', () => {
  assert.equal(uiLayout(1280, 720).U, 1);
  assert.equal(uiLayout(1920, 1080).U, 1.5);
  for (const [W, H] of [[1024, 768], [720, 1280], [2560, 1080], [1280, 1024]]) assert.ok(12 * uiLayout(W, H).U >= 11, `${W}x${H}: smallest label ${12 * uiLayout(W, H).U}px`);
});

test('shape classes', () => {
  const k = (W, H) => { const L = uiLayout(W, H); return [L.narrow && 'narrow', !L.narrow && L.mid && 'mid', L.wide && 'wide'].filter(Boolean).join(); };
  assert.equal(k(1280, 720), ''); assert.equal(k(1024, 768), 'mid'); assert.equal(k(720, 1280), 'narrow'); assert.equal(k(2560, 1080), 'wide');
});

test('menus always get a page that fits the window', () => {
  for (let W = 640; W <= 3840; W += 40) for (let H = 360; H <= 2160; H += 40) {
    const L = uiLayout(W, H);
    if (L.narrow) { assert.equal(L.zoom, 1); continue; }              // one scrolling column
    const w = L.w / L.zoom, h = L.h / L.zoom;
    assert.ok(L.menuMid ? h >= 830 && w >= 1000 : h >= 711 && w >= 1249, `${W}x${H}: ${w.toFixed(0)} x ${h.toFixed(0)} design px`);
  }
  assert.equal(uiLayout(1024, 768).menuMid, true); assert.equal(uiLayout(1024, 600).menuMid, false); assert.equal(uiLayout(2560, 1080).menuWide, true);
});

test('no HUD / menu text below 1.1rem in ui.css', () => {
  for (const m of css.matchAll(/font(?:-size)?:\s*(?:\d{3}\s+)?([\d.]+)rem/g)) assert.ok(+m[1] >= 1.1, m[0]);
});

/** One rem length of a one-line css rule. */
function rem(rule, prop) {
  const body = new RegExp(rule.replace(/[.#*+?^${}()|[\]\\]/g, '\\$&') + '\\s*\\{([^}]*)\\}').exec(css);
  assert.ok(body, `css rule ${rule}`);
  const m = new RegExp(`(?:^|[;\\s])${prop}:\\s*([^;]+)`).exec(body[1]);
  assert.ok(m, `${rule} ${prop}`);
  return m[1].split(/\s+/).map(parseFloat);
}

test('the act card with a warning up (.small) ends above the warning row', () => {
  const pad = rem('.hud-act.small', 'padding'), seam = rem('.hud-act.small .ac-seam', 'margin-top')[0] + rem('.hud-act.small .ac-seam', 'height')[0];
  const h = pad[0] + rem('.hud-act.small .ac-head', 'line-height')[0] + rem('.hud-act.small .ac-title', 'margin-top')[0] + rem('.hud-act.small .ac-title', 'height')[0] + seam + pad[2];
  const top = rem('.hud-act', 'top')[0], topNarrow = rem('.ui-narrow .hud-act', 'top')[0];
  const [, up] = /bottom:\s*calc\(50% \+ ([\d.]+)rem\); height: 2\.8rem/.exec(css);
  for (const [W, H] of [[1280, 720], [1920, 1080], [1024, 768], [720, 1280], [2560, 1080]]) {
    const L = uiLayout(W, H), warnTop = L.h / 20 - +up - 2.8, t = L.narrow ? topNarrow : top;
    assert.ok(t + h <= warnTop + 0.01, `${W}x${H}: card ends ${(t + h).toFixed(1)}rem, warnings start ${warnTop.toFixed(1)}rem`);
  }
});

test('boss panel text never wraps (LIMITER OFF keeps the panel height)', () => {
  for (const r of ['.bs-head', '.bs-tag']) assert.equal(new RegExp(`\\${r} \\{[^}]*white-space: nowrap`).test(css), true, r);
});

test('language: Japanese browsers start in Japanese; every live word and order has both', () => {
  assert.equal(defaultLang({ language: 'ja' }), 'ja'); assert.equal(defaultLang({ languages: ['ja-JP', 'en'] }), 'ja'); assert.equal(defaultLang({ language: 'en-US' }), 'both');
  const was = uiLang(), ja = /[\u3040-\u30ff\u4e00-\u9fff]/;
  setUiLang('ja');
  assert.equal(pick('X', 'あ'), 'あ');
  for (const w of ['READY', 'RELOAD', 'LOW', 'EMPTY', 'CHARGING', 'ACTIVE', 'L-ARM', 'R-BACK', 'BOOST', 'ASSAULT BOOST', 'STAGGER', 'HANDLER']) assert.match(word(w), ja, w);
  setUiLang(was);
  for (const d of STAGES) { assert.match(actJp(d), ja); assert.match(orderJp(d), ja); assert.ok(!orderJp(d).includes(actJp(d)), 'poetic act names stay on the act card'); assert.match(tipFor({ stageId: d.id })[1], ja); }
  for (const l of LESSONS) { assert.match(l.jp, ja); assert.ok(l.en); }
});

test('glossary: one Japanese word per thing in every callout of the game', () => {
  const dir = new URL('../src/', import.meta.url), seen = [];
  for (const f of fs.readdirSync(dir, { recursive: true })) {
    const name = String(f);
    if (!name.endsWith('.js') || name.includes('shots') || /(^|[\\/])ui[\\/]/.test(name)) continue;
    const src = fs.readFileSync(new URL(name.replace(/\\/g, '/'), dir), 'utf8');
    for (const m of src.matchAll(/(?:callout\(|call: \[)'([^']+)', '([^']+)'/g)) seen.push([m[1], m[2], name]);
  }
  assert.ok(seen.length >= 12, `only ${seen.length} callouts found`);
  const bad = /姿勢|前面盾|リンク機|ライバル|攻城型|ナット(?<!グナット)|ドローン|無人機|ジェネレーター|MANTLET|LINK WALKER/;
  for (const [en, jp, f] of seen) { const c = callout(en, jp, 'info', 2); assert.ok(!bad.test(c.text + c.jp), `${f}: ${en} -> ${c.text} / ${c.jp}`); }
  for (const k of CALLOUT_KEYS) { const c = callout(k, '', 'info', 2); assert.ok(c.text && c.jp, k); }
  assert.equal(BIG_JP.heavy, '攻城機「バルワーク」');
});

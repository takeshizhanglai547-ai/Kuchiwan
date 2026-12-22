// tests/ui_layout.test.mjs — window shapes: the HUD's JS scale (src/ui/layout.js uiLayout) and the
// CSS root font-size (css/ui.css html{}) must be the same number, and text must stay readable.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { uiLayout } from '../src/ui/layout.js';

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

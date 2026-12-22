// src/ui/glyphs.js — authored stencil letterforms for the IRONWAKE wordmark and the results
// rank letters (owner: mission/HUD designer). Generated from a 100-unit cap-height grid:
// 22-unit stems, 19-unit bars, 8-unit 45° chamfers, 5-unit stencil bridges (R bowl/leg, O
// halves, A apex, W notched apex, K/E/B/D stems). Each entry: [advance width, SVG path d].
export const GLYPHS = {
  I: [22, 'M8,0 22,0 22,92 14,100 0,100 0,8Z'],
  R: [62, 'M8,0 22,0 22,100 0,100 0,8ZM27,0 54,0 62,8 62,43 53,52 27,52 27,34 41,34 41,18 27,18ZM33,57 54,57 62,92 62,100 41,100Z'],
  O: [62, 'M10,0 28.5,0 28.5,18 22,18 22,82 28.5,82 28.5,100 10,100 0,90 0,10ZM33.5,0 52,0 62,10 62,90 52,100 33.5,100 33.5,82 40,82 40,18 33.5,18Z'],
  N: [64, 'M0,8 8,0 24,0 42,45 42,0 64,0 64,92 56,100 42,100 22,52.4 22,100 0,100Z'],
  W: [98, 'M0,0 21,0 28.6,53.9 38,24 46.5,24 46.5,63.6 35,100 14,100ZM77,0 98,0 84,100 63,100 51.5,63.6 51.5,24 60,24 69.5,53.9Z'],
  A: [66, 'M20,0 30.5,0 30.5,30 26.3,58 39.7,58 35.5,30 35.5,0 46,0 51.9,6 66,100 46,100 42.4,76 23.6,76 20,100 0,100 14.1,6Z'],
  K: [62, 'M8,0 22,0 22,100 0,100 0,8ZM40,0 62,0 47,50 62,100 40,100 27,58 27,42Z'],
  E: [52, 'M8,0 22,0 22,100 8,100 0,92 0,8ZM27,0 44,0 52,8 52,19 27,19ZM27,40.5 47,40.5 47,59.5 27,59.5ZM27,81 52,81 52,92 44,100 27,100Z'],
  S: [60, 'M14,0 60,0 60,28 38,28 38,19 22,19 22,40.5 46,40.5 60,54.5 60,86 46,100 0,100 0,72 22,72 22,81 38,81 38,59.5 14,59.5 0,45.5 0,14Z'],
  B: [60, 'M8,0 22,0 22,100 8,100 0,92 0,8ZM27,0 52,0 60,8 60,42 54,50 60,58 60,92 52,100 27,100 27,81 38,81 38,59.5 27,59.5 27,40.5 38,40.5 38,19 27,19Z'],
  C: [58, 'M10,0 58,0 58,13 52,19 22,19 22,81 52,81 58,87 58,100 10,100 0,90 0,10Z'],
  D: [62, 'M0,0 22,0 22,100 0,100ZM27,0 41,0 62,21 62,79 41,100 27,100 27,80 34,80 40,74 40,26 34,20 27,20Z'],
  // act titles, end card, results headline (same grid)
  L: [50, 'M8,0 22,0 22,100 8,100 0,92 0,8ZM27,81 50,81 50,92 42,100 27,100Z'],
  T: [58, 'M8,0 50,0 58,8 58,19 0,19 0,8ZM18,24 40,24 40,100 18,100Z'],
  U: [62, 'M0,0 22,0 22,82 28.5,82 28.5,100 10,100 0,90ZM40,0 62,0 62,90 52,100 33.5,100 33.5,82 40,82Z'],
  H: [64, 'M8,0 22,0 22,100 0,100 0,8ZM42,0 56,0 64,8 64,100 42,100 42,59.5 27,59.5 27,40.5 42,40.5Z'],
  M: [86, 'M8,0 22,0 22,100 0,100 0,8ZM27,0 36,0 43,30 50,0 59,0 59,30 50,68 36,68 27,30ZM64,0 78,0 86,8 86,100 64,100Z'],
  P: [60, 'M8,0 22,0 22,100 0,100 0,8ZM27,0 52,0 60,8 60,50 52,59 27,59 27,41 38,41 38,18 27,18Z'],
  F: [50, 'M8,0 22,0 22,100 0,100 0,8ZM27,0 42,0 50,8 50,19 27,19ZM27,40.5 45,40.5 45,59.5 27,59.5Z'],
  V: [64, 'M0,0 22,0 30,70 30,100 18,100ZM42,0 64,0 46,100 35,100 35,70Z'],
  1: [34, 'M12,0 34,0 34,100 12,100 12,24 0,24 0,12Z'],
  2: [58, 'M8,0 46,0 58,12 58,46 45,59.5 22,59.5 22,81 58,81 58,92 50,100 0,100 0,54 13,40.5 36,40.5 36,19 0,19 0,8Z'],
  3: [58, 'M0,0 46,0 58,12 58,42 52,50 58,58 58,88 46,100 0,100 0,81 36,81 36,59.5 12,59.5 12,40.5 36,40.5 36,19 0,19Z'],
  4: [62, 'M0,8 8,0 22,0 22,43 33,43 33,0 55,0 55,43 62,43 62,62 55,62 55,100 33,100 33,62 0,62Z'],
};

// Weapon silhouettes (original, 64 x 24, muzzle to the right); fill-rule evenodd.
export const W_ICON = {
  R: 'M1,8H9L11,5H22V3H31V5H36V9H58V8H63V13H58V12H38V15H27L25,21H19L20,15H15L12,18H1Z',
  L: 'M1,9H10V5H15V9L52,10 63,13 52,15 15,14V19H10V15H1Z',
  LB: 'M4,4H40L46,8V17L40,21H4ZM9,8V11H15V8ZM19,8V11H25V8ZM29,8V11H35V8ZM9,14V17H15V14ZM19,14V17H25V14ZM29,14V17H35V14ZM49,8H56L61,10.5 56,13H49ZM49,15H54L58,17 54,19H49Z',
  RB: 'M1,7H13V4H25V7H54V5H62V14H54V12H27V17H20L18,21H10V15H1Z',
};

/**
 * Inline SVG for a word set in the stencil letters (viewBox height 100 = cap height; size it
 * with CSS height). Unknown characters are skipped, a space is half a letter. `track` = gap between
 * letters in units. `seam` = the WAKE LINE, our wordmark device: a cut through the letters at that
 * height (units) with a molten line running in it and `wake` units past the last letter (`id` must
 * be unique in the page: it names the mask).
 */
export function stencilSVG(text, { track = 10, cls = 'stencil', title = '', seam = 0, wake = 0, id = 'sw' } = {}) {
  let x = 0, paths = '';
  for (const ch of String(text).toUpperCase()) {
    if (ch === ' ') { x += 30; continue; }
    const g = GLYPHS[ch];
    if (!g) continue;
    paths += `<path transform="translate(${x} 0)" d="${g[1]}"/>`;
    x += g[0] + track;
  }
  const w = Math.max(1, x - track);
  const head = `<svg class="${cls}" viewBox="-2 -2 ${w + 4} 104" preserveAspectRatio="xMinYMid meet" role="img"${title ? ` aria-label="${title}"` : ''}>`;
  if (!seam) return `${head}${paths}</svg>`;
  const L = w + wake;
  return `${head}<defs><mask id="${id}-m" maskUnits="userSpaceOnUse" x="-4" y="-4" width="${w + 8}" height="108"><rect x="-4" y="-4" width="${w + 8}" height="108" fill="#fff"/>` +
    `<path d="M-4,${seam - 3.2}L${w + 4},${seam - 1.6}V${seam + 2.6}L-4,${seam + 3.4}Z" fill="#000"/></mask>` +
    `<linearGradient id="${id}-f" x1="0" y1="0" x2="0" y2="1" gradientUnits="objectBoundingBox"><stop offset="0" stop-color="#f7f8f4"/><stop offset="${(seam / 100 - 0.05).toFixed(2)}" stop-color="#d5d9d6"/><stop offset="${(seam / 100).toFixed(2)}" stop-color="#ffe3bd"/><stop offset="${(seam / 100 + 0.1).toFixed(2)}" stop-color="#c9b7a4"/><stop offset="1" stop-color="#9a9a98"/></linearGradient>` +
    // chipped stencil paint: noise thresholded into small flecks that are cut out of the letters
    `<filter id="${id}-w" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.09 0.24" numOctaves="5" seed="7" result="n"/><feColorMatrix in="n" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  -12 -7 0 0 12.4" result="k"/><feComposite in="SourceGraphic" in2="k" operator="in"/></filter>` +
    `<linearGradient id="${id}-g" gradientUnits="userSpaceOnUse" x1="-20" y1="0" x2="${L}" y2="0"><stop offset="0" stop-color="#ff7a1e" stop-opacity="0"/><stop offset="0.08" stop-color="#ff8a24"/><stop offset="${(w / L * 0.72).toFixed(3)}" stop-color="#ffd9a0"/><stop offset="1" stop-color="#ff6a1a" stop-opacity="0"/></linearGradient></defs>` +
    `<g class="st-word" fill="url(#${id}-f)" mask="url(#${id}-m)" filter="url(#${id}-w)">${paths}</g><g class="st-seam"><path class="glow" d="M-20,${seam}H${L}" stroke="url(#${id}-g)"/><path class="core" d="M-20,${seam}H${L}" stroke="url(#${id}-g)"/></g></svg>`;
}

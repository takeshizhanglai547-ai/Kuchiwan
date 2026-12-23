// 地図。村の実データ（標高・道・川・線路・田畑・家）から一枚絵を焼き、ミニマップと絵図で使い回す。
import { drawIcon } from './icons.js';
export const WORLD = 1024, HALF = 512;
const hyp = Math.hypot, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), TAU = Math.PI * 2;
export const POI_COLOR = { home: '#e9dcc0', police: '#6fa8ff', koban: '#6fa8ff', store: '#ffd166', market: '#9be08a', clinic: '#ff9a8a', pawn: '#e8b0ff', station: '#ffd9a0', shrine: '#ff7a5c', school: '#ffe08a', racetrack: '#d8f08a', bath: '#8fe0e8', garage: '#c9d3dc', gas: '#ffb27a', site: '#ff8b6b', square: '#d8f08a', villa: '#ffffff', anchor: '#7fc4ff', lookout: '#ffe9a8' };
const HOUSE = /^(house|villa|koban|store|ja_market|clinic|pawn|station|shrine_hall|school|grandstand|bathhouse|garage|gasstand|shed|warehouse|shop|stall|yagura)/;
/** 焼く。px = 1mあたりの画素 */
export function bakeMap(game, px = 2) {
  const W = Math.round(WORLD * px), cv = document.createElement('canvas'); cv.width = cv.height = W; const c = cv.getContext('2d'), D = game.data, X = (x) => (x + HALF) * px, w = game.world;
  // 地面＋陰影
  const N = 256, g = document.createElement('canvas'); g.width = g.height = N; const gc = g.getContext('2d'), im = gc.createImageData(N, N), H = new Float32Array((N + 1) * (N + 1)), st = WORLD / N; const hf = (x, z) => { const h = w?.heightAt?.(clamp(x, -511, 511), clamp(z, -511, 511)); return Number.isFinite(h) ? h : Math.max(0, hyp(x, z) - 400) * 0.6; };
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) H[j * (N + 1) + i] = hf(-HALF + i * st, -HALF + j * st);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const h = H[j * (N + 1) + i], sx = (H[j * (N + 1) + i + 1] - h) / st, sz = (H[(j + 1) * (N + 1) + i] - h) / st, sl = hyp(sx, sz), sh = clamp(0.86 - (sx * 0.62 + sz * 0.62) * 1.05, 0.42, 1.3), n = ((i * 7919 ^ j * 104729) % 97) / 97 - 0.5;
    const f = clamp(sl * 2.4 + h / 90, 0, 1); const r = (112 - 58 * f + n * 9) * sh, gg = (128 - 44 * f + n * 9) * sh, b = (74 - 30 * f + n * 7) * sh, k = (j * N + i) * 4; im.data[k] = r; im.data[k + 1] = gg; im.data[k + 2] = b; im.data[k + 3] = 255;
  }
  gc.putImageData(im, 0, 0); c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high'; c.drawImage(g, 0, 0, W, W);
  const poly = (pts) => { c.beginPath(); pts.forEach(([x, z], i) => (i ? c.lineTo(X(x), X(z)) : c.moveTo(X(x), X(z)))); };
  const smooth = (pts) => { c.beginPath(); c.moveTo(X(pts[0][0]), X(pts[0][1])); for (let i = 1; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1]; c.quadraticCurveTo(X(a[0]), X(a[1]), X((a[0] + b[0]) / 2), X((a[1] + b[1]) / 2)); } const e = pts[pts.length - 1]; c.lineTo(X(e[0]), X(e[1])); };
  // 田畑（畝・条を描く）
  const fields = D.world?.fields || []; const C = { paddy: ['#7fae5a', '#93c069', '#c9dfe0'], field: ['#8d7449', '#7b9a4c', '#6d5836'], greenhouse: ['#dfe7ea', '#ffffff', '#b8c6cc'] };
  for (const f of fields) {
    const pts = f.poly || f.pts; if (!pts?.length) continue; const k = C[f.type] || C.field; c.save(); poly(pts); c.closePath(); c.fillStyle = k[0]; c.fill(); c.clip(); let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (const [x, z] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    const a = Math.atan2(pts[1][1] - pts[0][1], pts[1][0] - pts[0][0]), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, R = hyp(x1 - x0, z1 - z0) / 2; c.translate(X(cx), X(cz)); c.rotate(a); c.strokeStyle = k[1]; c.lineWidth = 0.9 * px; c.beginPath(); for (let q = -R; q < R; q += 2.6) { c.moveTo(-R * px, q * px); c.lineTo(R * px, q * px); } c.stroke(); c.restore(); poly(pts); c.closePath(); c.strokeStyle = 'rgba(52,62,30,.75)'; c.lineWidth = 1.1 * px; c.stroke();
  }
  // 木
  const inst = D.world?.instances || {}, tree = (id, col, r) => { const L = inst[id]; if (!L) return; c.fillStyle = col; c.beginPath(); for (const p of L) { const x = X(p[0]), z = X(p[2]), rr = r * (p[4] || 1) * px; c.moveTo(x + rr, z); c.arc(x, z, rr, 0, TAU); } c.fill(); };
  c.globalAlpha = 0.6; tree('sugi', '#2c4326', 2); tree('matsu', '#35502c', 2.2); tree('broadleaf_a', '#48692f', 2.6); tree('broadleaf_b', '#54752f', 2.4); tree('take', '#6d8f3b', 1.8); c.globalAlpha = 0.95; tree('sakura', '#d9a3b0', 2.4); tree('persimmon', '#b06a34', 1.8); c.globalAlpha = 1;
  // 川
  const RV = D.world?.rivers, SE = D.world?.sea;
  if (SE?.coast?.length) { // 海: 沖ほど濃く、浜は砂の帯、岸に白波
    const sea = () => { poly(SE.coast); c.lineTo(X(HALF), W); c.lineTo(X(-HALF), W); c.closePath(); }; const gr = c.createLinearGradient(0, X(360), 0, W); gr.addColorStop(0, '#4d97a8'); gr.addColorStop(0.35, '#2f7690'); gr.addColorStop(1, '#1d4c69'); sea(); c.fillStyle = gr; c.fill();
    c.save(); sea(); c.clip(); c.lineJoin = 'round'; for (const [lw, col] of [[34, 'rgba(120,190,196,.20)'], [18, 'rgba(150,208,208,.26)'], [7, 'rgba(236,246,244,.55)']]) { poly(SE.coast); c.strokeStyle = col; c.lineWidth = lw * px; c.stroke(); } c.restore(); poly(SE.coast); c.strokeStyle = 'rgba(214,196,150,.9)'; c.lineWidth = 2.2 * px; c.stroke();
    for (const b of SE.breakwater || []) if (b.length > 1) { poly(b); c.lineCap = 'round'; c.strokeStyle = '#4e5355'; c.lineWidth = 6.5 * px; c.stroke(); c.strokeStyle = '#c9c7bd'; c.lineWidth = 4.4 * px; c.stroke(); }
  }
  if (RV?.length) { // 川: 幅は実データどおりに変わる
    const band = (pts, ex, col) => { c.beginPath(); const L = [], Rr = []; for (let i = 0; i < pts.length; i += 2) { const p = pts[i], a = pts[Math.max(0, i - 2)], b = pts[Math.min(pts.length - 1, i + 2)], dx = b[0] - a[0], dz = b[1] - a[1], l = hyp(dx, dz) || 1, h = Math.max(1.1, p[3]) + ex; L.push([p[0] - dz / l * h, p[1] + dx / l * h]); Rr.push([p[0] + dz / l * h, p[1] - dx / l * h]); } [...L, ...Rr.reverse()].forEach(([x, z], i) => (i ? c.lineTo(X(x), X(z)) : c.moveTo(X(x), X(z)))); c.closePath(); c.fillStyle = col; c.fill(); };
    for (const r of RV) band(r.pts, 1.6, '#b8ac8a'); for (const r of RV) band(r.pts, 0, '#3f7f95'); for (const r of RV) { c.strokeStyle = 'rgba(235,248,250,.85)'; c.lineWidth = 1.3 * px; for (const f of r.falls || []) { const h = f.heading || 0, w2 = (f.width || 4) / 2; c.beginPath(); c.moveTo(X(f.x - Math.cos(h) * w2), X(f.z + Math.sin(h) * w2)); c.lineTo(X(f.x + Math.cos(h) * w2), X(f.z - Math.sin(h) * w2)); c.stroke(); } }
  } const R = RV?.length ? null : D.pois?.river; if (R) { c.lineCap = 'butt'; c.lineJoin = 'round'; smooth(R.points); c.strokeStyle = '#b8ac8a'; c.lineWidth = (R.width + 7) * px; c.stroke(); smooth(R.points); c.strokeStyle = '#3f7f95'; c.lineWidth = R.width * px; c.stroke(); smooth(R.points); c.strokeStyle = 'rgba(190,226,232,.45)'; c.lineWidth = R.width * 0.35 * px; c.stroke(); }
  // 競馬場の走路
  const rt = D.pois?.pois?.find((p) => p.id === 'racetrack'); if (rt) { const t = D.world?.racetrack || {}, cx = t.cx ?? rt.x, cz = t.cz ?? rt.z, rx = t.rx ?? 62, rz = t.rz ?? 100, w2 = t.width ?? 14; c.beginPath(); c.ellipse(X(cx), X(cz), rx * px, rz * px, t.ry || 0, 0, TAU); c.fillStyle = '#7ba04a'; c.fill(); c.strokeStyle = '#efe6cf'; c.lineWidth = (w2 + 1.5) * px; c.stroke(); c.strokeStyle = '#b08d5f'; c.lineWidth = w2 * px; c.stroke(); }
  // 線路
  const rail = D.pois?.railway?.points; if (rail) { c.lineCap = 'butt'; poly(rail); c.strokeStyle = '#8d857a'; c.lineWidth = 5 * px; c.stroke(); poly(rail); c.strokeStyle = '#2b2a28'; c.lineWidth = 2.4 * px; c.stroke(); poly(rail); c.strokeStyle = '#f3efe6'; c.lineWidth = 1.5 * px; c.setLineDash([6 * px, 6 * px]); c.stroke(); c.setLineDash([]); }
  // 道
  const roads = D.roads?.roads || []; c.lineJoin = c.lineCap = 'round'; const col = { asphalt: '#6d7073', gravel: '#a39a86', dirt: '#a58a5e' };
  for (const r of roads) { smooth(r.points); c.strokeStyle = r.surface === 'asphalt' ? '#d9d6cb' : 'rgba(70,58,36,.7)'; c.lineWidth = (r.width + 2.6) * px; c.stroke(); } for (const r of [...roads].sort((a, b) => a.width - b.width)) { smooth(r.points); c.strokeStyle = col[r.surface] || col.asphalt; c.lineWidth = (r.width + 0.6) * px; c.stroke(); if (r.lanes > 1) { c.strokeStyle = '#f5f2e8'; c.lineWidth = 0.5 * px; c.setLineDash([5 * px, 5 * px]); smooth(r.points); c.stroke(); c.setLineDash([]); } }
  // 家並み
  const box = (x, z, ry, bw, bd, roof) => { c.save(); c.translate(X(x) + 1.3 * px, X(z) + 1.3 * px); c.rotate(-ry); c.fillStyle = 'rgba(0,0,0,.36)'; c.fillRect(-bw / 2 * px, -bd / 2 * px, bw * px, bd * px); c.translate(0, 0); c.restore(); c.save(); c.translate(X(x), X(z)); c.rotate(-ry); c.fillStyle = roof; c.fillRect(-bw / 2 * px, -bd / 2 * px, bw * px, bd * px); c.fillStyle = 'rgba(255,255,255,.16)'; c.fillRect(-bw / 2 * px, -bd / 2 * px, bw * px, bd / 2 * px); c.strokeStyle = 'rgba(0,0,0,.45)'; c.lineWidth = 0.5 * px; c.strokeRect(-bw / 2 * px, -bd / 2 * px, bw * px, bd * px); c.beginPath(); c.moveTo(-bw / 2 * px, 0); c.lineTo(bw / 2 * px, 0); c.stroke(); c.restore(); };
  const roof = (id) => (/villa/.test(id) ? '#e9e6df' : /shrine/.test(id) ? '#6f5a3c' : /shed|warehouse|garage|stall/.test(id) ? '#8a6a55' : /station|school/.test(id) ? '#7d4a3a' : '#50565c'); let any = 0;
  for (const id in inst) if (HOUSE.test(id)) for (const p of inst[id]) { const s = D.models?.[id]?.size || [9, 5, 8], k = p[4] || 1; box(p[0], p[2], p[3] || 0, s[0] * k, s[2] * k, roof(id)); any++; }
  if (!any) for (const p of D.pois?.pois || []) if (!['gomi', 'square', 'site', 'racetrack'].includes(p.kind)) box(p.x, p.z, p.heading || 0, p.kind === 'villa' ? 24 : 11, p.kind === 'villa' ? 16 : 9, roof(p.kind));
  return cv;
}
/** 縁の外でも向きが分かるように円周へ寄せる */
const edge = (x, y, r) => { const d = hyp(x, y); return d > r ? [x / d * r, y / d * r, true] : [x, y, false]; };
export class Minimap {
  constructor(game, ui, canvas) { this.g = game; this.ui = ui; this.cv = canvas; this.c = canvas.getContext('2d'); this.view = 78; this.t = 0; this.rot = 0; }
  resize(css) { const d = Math.min(2.5, devicePixelRatio || 1); this.css = css; this.px = Math.round(css * d); if (this.cv.width !== this.px) this.cv.width = this.cv.height = this.px; this.d = this.px / css; }
  draw(dt) {
    const g = this.g, p = g.player, pos = p?.actor?.pos || p?.pos; if (!pos || !this.ui.base) return; const c = this.c, S = this.px, R = S / 2, v = p.vehicle, sp = Math.abs(v?.speed || 0); const goal = v ? 95 + sp * 3.2 : 62; this.view += (goal - this.view) * Math.min(1, dt * 2.2);
    const e = g.camera.matrixWorld.elements; let yaw = Math.atan2(-e[8], -e[10]); if (!Number.isFinite(yaw)) yaw = 0; const rot = yaw + Math.PI; this.rot = rot; const k = R / this.view, base = this.ui.base, bp = this.ui.basePx, cs = Math.cos(rot), sn = Math.sin(rot);
    const T = (x, z) => { const dx = x - pos.x, dz = z - pos.z; return [(dx * cs - dz * sn) * k, (dx * sn + dz * cs) * k]; };
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, S, S); const bw = S * 0.022; c.save(); c.beginPath(); c.arc(R, R, R - bw, 0, TAU); c.clip(); c.fillStyle = '#3c4a30'; c.fillRect(0, 0, S, S);
    c.translate(R, R); c.rotate(rot); c.scale(k / bp, k / bp); c.translate(-(pos.x + HALF) * bp, -(pos.z + HALF) * bp); const rr = this.view * 1.05, sx = clamp((pos.x + HALF - rr * 1.45) * bp, 0, base.width), sz = clamp((pos.z + HALF - rr * 1.45) * bp, 0, base.height), sw = Math.min(base.width - sx, rr * 2.9 * bp), sh = Math.min(base.height - sz, rr * 2.9 * bp); if (sw > 1 && sh > 1) c.drawImage(base, sx, sz, sw, sh, sx, sz, sw, sh); c.setTransform(1, 0, 0, 1, R, R);
    // 案内線
    const rt = this.ui.routePts; if (rt?.length > 1) { c.beginPath(); rt.forEach((q, i) => { const [x, y] = T(q.x, q.z); i ? c.lineTo(x, y) : c.moveTo(x, y); }); c.lineJoin = c.lineCap = 'round'; c.strokeStyle = 'rgba(0,0,0,.55)'; c.lineWidth = S * 0.04; c.stroke(); c.strokeStyle = this.ui.routeColor; c.lineWidth = S * 0.026; c.stroke(); }
    const ic = S * 0.105, rim = R - bw - ic * 0.55;
    for (const q of g.data.pois?.pois || []) { if (!q.icon) continue; const [x, y] = T(q.x, q.z); if (hyp(x, y) > rim) continue; this.badge(q.icon, x, y, ic, POI_COLOR[q.icon] || POI_COLOR[q.kind] || '#fff'); }
    // 車・人・警察
    const L = g.actors?.list || [], pulse = (g.time.real || g.time.t) % 0.8 < 0.4; for (const a of L) { if (a === p.actor || !a.alive) continue; const pol = a.kind === 'police' || (a.kind === 'vehicle' && a.owner?.type === 'patrol' && a.owner?.driver); const foe = a.owner?.hostile || a.faction === 'enemy' || a.owner?.behavior === 'attack'; if (!pol && !foe) continue; const [x0, y0] = T(a.pos.x, a.pos.z), far = hyp(x0, y0); if (far > R * 2.6) continue; if (pol && !(g.wanted?.level > 0)) { if (far > rim) continue; c.fillStyle = '#6fa8ff'; } else c.fillStyle = pol ? (pulse ? '#ff4a3d' : '#4d8dff') : '#ff4a3d'; const [x, y] = edge(x0, y0, rim); c.beginPath(); c.arc(x, y, S * 0.024, 0, TAU); c.fill(); c.lineWidth = S * 0.007; c.strokeStyle = '#000'; c.stroke(); }
    const w = g.wanted; if (w?.level > 0 && w.searchPos && !w.seen) { const [x, y] = T(w.searchPos.x, w.searchPos.z); c.beginPath(); c.arc(x, y, (w.searchR || 60) * k, 0, TAU); c.fillStyle = pulse ? 'rgba(255,70,50,.22)' : 'rgba(70,130,255,.22)'; c.fill(); }
    for (const [, m] of this.ui.markers) { const [x0, y0] = T(m.x, m.z), [x, y, out] = edge(x0, y0, rim); if (out && m.quiet) continue; this.badge(m.icon || 'goal', x, y, ic * (out ? 0.86 : 1.08), m.color || '#ffb01f', true); }
    const wp = this.ui.waypoint; if (wp) { const [x0, y0] = T(wp.x, wp.z), [x, y] = edge(x0, y0, rim); this.badge('waypoint', x, y, ic * 1.1, '#e86bff', true); }
    // 自分
    const h = (p.vehicle?.heading ?? p.heading ?? 0), a = Math.PI - h + rot; c.save(); c.rotate(a); c.beginPath(); const z = S * 0.058; c.moveTo(0, -z * 1.15); c.lineTo(z * 0.78, z * 0.85); c.lineTo(0, z * 0.42); c.lineTo(-z * 0.78, z * 0.85); c.closePath(); c.fillStyle = '#fff'; c.strokeStyle = '#111'; c.lineWidth = S * 0.012; c.lineJoin = 'round'; c.stroke(); c.fill(); c.restore();
    c.restore(); c.setTransform(1, 0, 0, 1, R, R);
    // 枠と北
    c.beginPath(); c.arc(0, 0, R - bw, 0, TAU); c.lineWidth = bw * 1.6; const danger = w?.level > 0 && w.seen; c.strokeStyle = danger ? (pulse ? '#e23a2e' : '#2f6df0') : 'rgba(20,22,20,.82)'; c.stroke(); c.beginPath(); c.arc(0, 0, R - bw * 2.1, 0, TAU); c.lineWidth = bw * 0.35; c.strokeStyle = 'rgba(255,255,255,.35)'; c.stroke();
    const nx = Math.sin(rot) * (R - bw * 3.4), ny = -Math.cos(rot) * (R - bw * 3.4); c.font = `900 ${S * 0.085}px BasouBlack,sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineWidth = S * 0.026; c.strokeStyle = '#111'; c.lineJoin = 'round'; c.strokeText('N', nx, ny); c.fillStyle = '#fff'; c.fillText('N', nx, ny);
  }
  badge(icon, x, y, s, col, strong = false) { const c = this.c; c.beginPath(); c.arc(x, y, s * 0.62, 0, TAU); c.fillStyle = strong ? col : 'rgba(18,20,18,.86)'; c.fill(); c.lineWidth = s * 0.09; c.strokeStyle = strong ? '#111' : 'rgba(255,255,255,.75)'; c.stroke(); drawIcon(c, icon, x, y, s * 0.78, strong ? '#14110d' : col); }
}

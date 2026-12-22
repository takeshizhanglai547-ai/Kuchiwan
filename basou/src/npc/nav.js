// 道路グラフ・歩道/車線オフセット・局所グリッドA*。three非依存（nodeでテストできる）。
// 座標は x,z のみ。heading h の前方=(sin h, cos h)、左=(cos h, -sin h)。日本なので車は左側通行。
const TAU = Math.PI * 2;
export const wrapAngle = (a) => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
export const dist2 = (ax, az, bx, bz) => (ax - bx) * (ax - bx) + (az - bz) * (az - bz);
export const headingTo = (ax, az, bx, bz) => Math.atan2(bx - ax, bz - az);
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

function segNearest(px, pz, ax, az, bx, bz, out) {
  const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
  const t = l2 > 0 ? Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2)) : 0;
  out.t = t; out.x = ax + dx * t; out.z = az + dz * t; out.d2 = dist2(px, pz, out.x, out.z);
  return out;
}

/** Douglas-Peucker */
function simplify(p, tol) {
  if (p.length < 3) return p; const keep = new Uint8Array(p.length); keep[0] = keep[p.length - 1] = 1; const st = [[0, p.length - 1]], o = {};
  while (st.length) { const [a, b] = st.pop(); let m = 0, k = -1; for (let i = a + 1; i < b; i++) { segNearest(p[i][0], p[i][1], p[a][0], p[a][1], p[b][0], p[b][1], o); if (o.d2 > m) { m = o.d2; k = i; } } if (m > tol * tol) { keep[k] = 1; st.push([a, k], [k, b]); } }
  return p.filter((_, i) => keep[i]);
}
function segCross(a, b, c, d) {
  const r0 = b[0] - a[0], r1 = b[1] - a[1], s0 = d[0] - c[0], s1 = d[1] - c[1], k = r0 * s1 - r1 * s0; if (Math.abs(k) < 1e-9) return null;
  const t = ((c[0] - a[0]) * s1 - (c[1] - a[1]) * s0) / k, u = ((c[0] - a[0]) * r1 - (c[1] - a[1]) * r0) / k; return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? [a[0] + r0 * t, a[1] + r1 * t] : null;
}

/** 道路網。edge = {id,a,b,pts:[[x,z]..],len,width,lanes,road,surface} */
export class RoadNav {
  /** roads.json の折れ線でも world.json の細かい中心線(pts:[x,y,z])でも受け付ける */
  constructor(roadsJson) {
    this.nodes = []; this.edges = []; const snap = this.snap = roadsJson.snap || 8;
    const R = (roadsJson.roads || roadsJson).map((r) => ({ id: r.id, width: r.width, lanes: r.lanes || 1, surface: r.surface, pts: simplify((r.pts || r.points).map((p) => (p.length > 2 ? [p[0], p[2]] : [p[0], p[1]])), 0.12) }));
    const cum = (p) => { const c = [0]; for (let i = 1; i < p.length; i++) c.push(c[i - 1] + Math.sqrt(dist2(...p[i - 1], ...p[i]))); return c; };
    for (const r of R) r.cum = cum(r.pts);
    // 交差点の候補: 端点と、道どうしの交点
    const J = [], add = (x, z) => { for (const j of J) if (dist2(j.x, j.z, x, z) <= snap * snap) return j; const j = { x, z, node: null }; J.push(j); return j; };
    for (let a = 0; a < R.length; a++) for (let b = a + 1; b < R.length; b++) for (let i = 0; i + 1 < R[a].pts.length; i++) for (let k = 0; k + 1 < R[b].pts.length; k++) { const q = segCross(R[a].pts[i], R[a].pts[i + 1], R[b].pts[k], R[b].pts[k + 1]); if (q) add(q[0], q[1]); }
    for (const r of R) { add(...r.pts[0]); add(...r.pts[r.pts.length - 1]); }
    const t = {};
    for (const r of R) {
      const cuts = []; const L = r.cum[r.cum.length - 1];
      for (const j of J) { let bd = Infinity, s = 0; for (let i = 0; i + 1 < r.pts.length; i++) { segNearest(j.x, j.z, ...r.pts[i], ...r.pts[i + 1], t); if (t.d2 < bd) { bd = t.d2; s = r.cum[i] + (r.cum[i + 1] - r.cum[i]) * t.t; } } if (bd <= (s < snap || s > L - snap ? snap * snap : 20)) cuts.push({ j, s: s < snap ? 0 : s > L - snap ? L : s }); }
      cuts.sort((a, b) => a.s - b.s); const node = (j) => (j.node ||= this.nodes[this.nodes.push({ id: this.nodes.length, x: j.x, z: j.z, edges: [] }) - 1]);
      for (let c = 0; c + 1 < cuts.length; c++) { const A = cuts[c], B = cuts[c + 1]; if (A.j === B.j) continue; const pts = [[A.j.x, A.j.z]]; for (let i = 0; i < r.pts.length; i++) if (r.cum[i] > A.s + 1 && r.cum[i] < B.s - 1) pts.push(r.pts[i]); pts.push([B.j.x, B.j.z]); this._edge(node(A.j), node(B.j), pts, r); }
    }
    this._near = { edge: null, x: 0, z: 0, dist: 0, heading: 0, width: 0, s: 0 };
  }
  _edge(a, b, pts, r) {
    let len = 0; const cum = [0];
    for (let i = 1; i < pts.length; i++) { len += Math.sqrt(dist2(...pts[i - 1], ...pts[i])); cum.push(len); }
    const e = { id: this.edges.length, a, b, pts, cum, len, width: r.width, lanes: r.lanes, road: r.id, surface: r.surface };
    this.edges.push(e); a.edges.push(e); b.edges.push(e); return e;
  }
  /** 最寄りの道路点。戻り値は使い回し（out を渡せば書き込む）。filter(edge) */
  nearest(x, z, out = this._near, filter = null) {
    let best = Infinity; const t = _seg;
    for (const e of this.edges) {
      if (filter && !filter(e)) continue;
      for (let i = 0; i + 1 < e.pts.length; i++) {
        const a = e.pts[i], b = e.pts[i + 1]; segNearest(x, z, a[0], a[1], b[0], b[1], t);
        if (t.d2 < best) { best = t.d2; out.edge = e; out.x = t.x; out.z = t.z; out.heading = Math.atan2(b[0] - a[0], b[1] - a[1]); out.width = e.width; out.s = e.cum[i] + (e.cum[i + 1] - e.cum[i]) * t.t; }
      }
    }
    out.dist = Math.sqrt(best); return out;
  }
  /** 弧長 s の点 */
  at(e, s, out) {
    s = Math.max(0, Math.min(e.len, s)); let i = 0; while (i + 2 < e.cum.length && e.cum[i + 1] < s) i++;
    const a = e.pts[i], b = e.pts[i + 1], t = (s - e.cum[i]) / Math.max(1e-6, e.cum[i + 1] - e.cum[i]);
    out.x = a[0] + (b[0] - a[0]) * t; out.z = a[1] + (b[1] - a[1]) * t; out.heading = Math.atan2(b[0] - a[0], b[1] - a[1]); return out;
  }
  /** Dijkstra。A点→B点の中心線折れ線 [[x,z,width]..]（道に出入りする部分を含まない） */
  route(ax, az, bx, bz, filter = null) {
    const A = this.nearest(ax, az, { }, filter), B = this.nearest(bx, bz, { }, filter);
    if (!A.edge || !B.edge) return [];
    const sub = (e, s0, s1) => { const o = [], p = {}; this.at(e, s0, p); o.push([p.x, p.z, e.width]); if (s0 < s1) { for (let i = 0; i < e.pts.length; i++) if (e.cum[i] > s0 + 0.01 && e.cum[i] < s1 - 0.01) o.push([e.pts[i][0], e.pts[i][1], e.width]); } else for (let i = e.pts.length - 1; i >= 0; i--) if (e.cum[i] < s0 - 0.01 && e.cum[i] > s1 + 0.01) o.push([e.pts[i][0], e.pts[i][1], e.width]); this.at(e, s1, p); o.push([p.x, p.z, e.width]); return o; };
    if (A.edge === B.edge) return sub(A.edge, A.s, B.s);
    const n = this.nodes.length, D = new Float64Array(n).fill(Infinity), prev = new Array(n).fill(null), done = new Uint8Array(n);
    D[A.edge.a.id] = A.s; D[A.edge.b.id] = Math.min(D[A.edge.b.id], A.edge.len - A.s);
    for (;;) {
      let u = -1, d = Infinity; for (let i = 0; i < n; i++) if (!done[i] && D[i] < d) { d = D[i]; u = i; }
      if (u < 0) break; done[u] = 1;
      for (const e of this.nodes[u].edges) { if (filter && !filter(e)) continue; const v = e.a.id === u ? e.b.id : e.a.id; if (D[u] + e.len < D[v]) { D[v] = D[u] + e.len; prev[v] = e; } }
    }
    const da = D[B.edge.a.id] + B.s, db = D[B.edge.b.id] + B.edge.len - B.s;
    let cur = da <= db ? B.edge.a : B.edge.b; if (!Number.isFinite(Math.min(da, db))) return [];
    const parts = [sub(B.edge, cur === B.edge.a ? 0 : B.edge.len, B.s)];
    while (prev[cur.id]) { const e = prev[cur.id], from = e.a === cur ? e.b : e.a; parts.unshift(sub(e, from === e.a ? 0 : e.len, from === e.a ? e.len : 0)); cur = from; }
    parts.unshift(sub(A.edge, A.s, cur === A.edge.a ? 0 : A.edge.len));
    const out = []; for (const p of parts) for (const q of p) { const l = out[out.length - 1]; if (!l || dist2(l[0], l[1], q[0], q[1]) > 0.04) out.push(q); }
    return out;
  }
}
const _seg = {};

/** 折れ線を左へ off(m) ずらす（負=右）。off が関数なら width から計算。 */
export function offsetPolyline(pts, off) {
  const out = [];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], o = typeof off === 'function' ? off(p[2] ?? 4) : off;
    let d1x = p[0] - a[0], d1z = p[1] - a[1], d2x = b[0] - p[0], d2z = b[1] - p[1];
    let l1 = Math.hypot(d1x, d1z), l2 = Math.hypot(d2x, d2z); if (l1 < 1e-6) { d1x = d2x; d1z = d2z; l1 = l2; } if (l2 < 1e-6) { d2x = d1x; d2z = d1z; l2 = l1; }
    if (l1 < 1e-6) { out.push([p[0], p[1], p[2]]); continue; }
    d1x /= l1; d1z /= l1; d2x /= l2; d2z /= l2;
    let nx = d1z + d2z, nz = -(d1x + d2x); const nl = Math.hypot(nx, nz) || 1; nx /= nl; nz /= nl;
    const c = Math.max(0.5, nx * d1z - nz * d1x);   // マイター長の制限
    out.push([p[0] + nx * o / c, p[1] + nz * o / c, p[2]]);
  }
  return out;
}

/** 角を丸める（Chaikin）。車線の曲がりを滑らかに。 */
export function smoothPolyline(pts, r = 5) {
  if (pts.length < 3) return pts.slice(); const out = [pts[0]];
  for (let i = 1; i + 1 < pts.length; i++) {
    const p = pts[i], a = pts[i - 1], b = pts[i + 1], la = Math.hypot(p[0] - a[0], p[1] - a[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]);
    const turn = Math.abs(wrapAngle(Math.atan2(b[0] - p[0], b[1] - p[1]) - Math.atan2(p[0] - a[0], p[1] - a[1])));
    if (turn < 0.05) { out.push(p); continue; }
    const ra = Math.min(r, la * 0.45), rb = Math.min(r, lb * 0.45), ax = p[0] + (a[0] - p[0]) * ra / la, az = p[1] + (a[1] - p[1]) * ra / la, bx = p[0] + (b[0] - p[0]) * rb / lb, bz = p[1] + (b[1] - p[1]) * rb / lb;
    const n = turn > 0.6 ? 5 : 3;
    for (let k = 0; k <= n; k++) { const t = k / n, u = 1 - t; out.push([u * u * ax + 2 * u * t * p[0] + t * t * bx, u * u * az + 2 * u * t * p[1] + t * t * bz, p[2]]); }
  }
  out.push(pts[pts.length - 1]); return out;
}

/** 弧長パラメータ化した折れ線。サンプルは割り当てなし。 */
export class Track {
  constructor(pts) { this.set(pts); }
  set(pts) { this.pts = pts; this.cum = [0]; for (let i = 1; i < pts.length; i++) this.cum.push(this.cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); this.len = this.cum[this.cum.length - 1]; this._i = 0; }
  at(s, out) {
    const c = this.cum, n = this.pts.length; if (n < 2) { out.x = this.pts[0][0]; out.z = this.pts[0][1]; out.heading = 0; return out; }
    s = Math.max(0, Math.min(this.len, s)); let i = this._i; if (i > n - 2 || c[i] > s) i = 0; while (i < n - 2 && c[i + 1] < s) i++; this._i = i;
    const a = this.pts[i], b = this.pts[i + 1], t = (s - c[i]) / Math.max(1e-6, c[i + 1] - c[i]);
    out.x = a[0] + (b[0] - a[0]) * t; out.z = a[1] + (b[1] - a[1]) * t; out.heading = Math.atan2(b[0] - a[0], b[1] - a[1]); return out;
  }
  nearest(x, z) { let best = Infinity, s = 0; for (let i = 0; i + 1 < this.pts.length; i++) { const a = this.pts[i], b = this.pts[i + 1]; segNearest(x, z, a[0], a[1], b[0], b[1], _seg); if (_seg.d2 < best) { best = _seg.d2; s = this.cum[i] + (this.cum[i + 1] - this.cum[i]) * _seg.t; } } this.lastD2 = best; return s; }
}

/** 1mグリッドの遅延生成ナビ。blocked(x,z)→bool, cost(x,z)→倍率 */
const CH = 32;
export class NavGrid {
  constructor(blocked, cost = null, half = 512) {
    this.blockedFn = blocked; this.costFn = cost; this.half = half; this.chunks = new Map(); this.N = 128;
    const n = this.N * this.N; this.g = new Float32Array(n); this.from = new Int32Array(n); this.stamp = new Uint32Array(n); this.closed = new Uint32Array(n); this.gen = 0;
    this.heap = new Int32Array(8192); this.f = new Float32Array(n); this.hn = 0; this.built = 0;
  }
  cell(x, z) {   // 0=不可, 1..=コスト×10
    const ix = Math.floor(x + this.half), iz = Math.floor(z + this.half); if (ix < 0 || iz < 0 || ix >= this.half * 2 || iz >= this.half * 2) return 0;
    const k = (ix >> 5) * 4096 + (iz >> 5); let c = this.chunks.get(k); if (!c) c = this._build(ix >> 5, iz >> 5, k);
    return c[(ix & 31) * CH + (iz & 31)];
  }
  _build(cx, cz, k) {
    const c = new Uint8Array(CH * CH); this.built++;
    for (let i = 0; i < CH; i++) for (let j = 0; j < CH; j++) { const x = cx * CH + i - this.half + 0.5, z = cz * CH + j - this.half + 0.5; c[i * CH + j] = this.blockedFn(x, z) ? 0 : Math.max(1, Math.min(255, Math.round((this.costFn ? this.costFn(x, z) : 1) * 10))); }
    this.chunks.set(k, c); return c;
  }
  invalidate(x, z, r = 8) { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) this.chunks.delete((Math.floor(x + this.half + i * r) >> 5) * 4096 + (Math.floor(z + this.half + j * r) >> 5)); }
  free(x, z) { return this.cell(x, z) > 0; }
  /** 最寄りの空きセル中心 */
  snap(x, z, maxR = 14, out = { x: 0, z: 0 }) {
    if (this.free(x, z)) { out.x = x; out.z = z; return out; }
    for (let r = 1; r <= maxR; r++) { let bd = Infinity, bx = 0, bz = 0; for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) { if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue; const d = i * i + j * j; if (d < bd && this.free(x + i, z + j)) { bd = d; bx = x + i; bz = z + j; } } if (bd < Infinity) { out.x = Math.floor(bx) + 0.5; out.z = Math.floor(bz) + 0.5; return out; } }
    return null;
  }
  /** 直線が通れるか */
  clear(ax, az, bx, bz, maxCost = 255) { const d = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(d / 0.5)); for (let i = 0; i <= n; i++) { const t = i / n, c = this.cell(ax + (bx - ax) * t, az + (bz - az) * t); if (c === 0 || c > maxCost) return false; } return true; }
  _push(i) { const h = this.heap, f = this.f; if (this.hn >= h.length) return; let k = this.hn++; while (k > 0) { const p = (k - 1) >> 1; if (f[h[p]] <= f[i]) break; h[k] = h[p]; k = p; } h[k] = i; }
  _pop() { const h = this.heap, f = this.f, r = h[0], l = h[--this.hn]; let k = 0; for (;;) { let c = 2 * k + 1; if (c >= this.hn) break; if (c + 1 < this.hn && f[h[c + 1]] < f[h[c]]) c++; if (f[h[c]] >= f[l]) break; h[k] = h[c]; k = c; } h[k] = l; return r; }
  /** A*（128m窓、最大展開数制限）。[[x,z]..] or null */
  path(ax, az, bx, bz, maxExpand = 5000) {
    const N = this.N, s = this.snap(ax, az, 6), e = this.snap(bx, bz, 10); if (!s || !e) return null;
    if (this.clear(s.x, s.z, e.x, e.z, 14)) return [[s.x, s.z], [e.x, e.z]];
    const ox = Math.floor((s.x + e.x) / 2) - N / 2, oz = Math.floor((s.z + e.z) / 2) - N / 2;
    const si = Math.floor(s.x) - ox, sj = Math.floor(s.z) - oz, ei = Math.floor(e.x) - ox, ej = Math.floor(e.z) - oz;
    if (si < 0 || sj < 0 || ei < 0 || ej < 0 || si >= N || sj >= N || ei >= N || ej >= N) return null;
    const gen = ++this.gen, start = si * N + sj, goal = ei * N + ej, { g, f, from, stamp, closed } = this; this.hn = 0;
    const H = (i, j) => { const dx = Math.abs(i - ei), dz = Math.abs(j - ej); return Math.max(dx, dz) + 0.414 * Math.min(dx, dz); };
    g[start] = 0; f[start] = H(si, sj); from[start] = -1; stamp[start] = gen; this._push(start); let n = 0;
    while (this.hn && n < maxExpand) {
      const c = this._pop(); if (closed[c] === gen) continue; closed[c] = gen; n++; if (c === goal) break;
      const ci = (c / N) | 0, cj = c % N;
      for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
        if (!di && !dj) continue; const i = ci + di, j = cj + dj; if (i < 0 || j < 0 || i >= N || j >= N) continue;
        const q = i * N + j; if (closed[q] === gen) continue; const w = this.cell(ox + i + 0.5, oz + j + 0.5); if (!w) continue;
        if (di && dj && (!this.cell(ox + ci + di + 0.5, oz + cj + 0.5) || !this.cell(ox + ci + 0.5, oz + cj + dj + 0.5))) continue;
        const ng = g[c] + (di && dj ? 1.414 : 1) * w * 0.1; if (stamp[q] !== gen || ng < g[q]) { stamp[q] = gen; g[q] = ng; f[q] = ng + H(i, j); from[q] = c; this._push(q); }
      }
    }
    if (closed[goal] !== gen) return null;
    const raw = []; for (let c = goal; c >= 0; c = from[c]) raw.push([ox + ((c / N) | 0) + 0.5, oz + (c % N) + 0.5]); raw.reverse();
    // 見通しで間引く
    const out = [raw[0]]; let i = 0; while (i < raw.length - 1) { let k = Math.min(raw.length - 1, i + 24); while (k > i + 1 && !this.clear(raw[i][0], raw[i][1], raw[k][0], raw[k][1], 14)) k--; out.push(raw[k]); i = k; }
    return out;
  }
}

/** 歩行者の全体経路: 庭→(A*)→歩道→(A*)→目的地。近ければ直接A*。 */
export function walkRoute(nav, grid, ax, az, bx, bz, side = 1) {
  const d = Math.hypot(bx - ax, bz - az);
  if (d < 55) { const p = grid.path(ax, az, bx, bz); if (p) return p; }
  const road = nav.route(ax, az, bx, bz); if (!road.length) return grid.path(ax, az, bx, bz, 9000);
  const walk = offsetPolyline(road, (w) => side * (w / 2 - 0.55));   // 路肩を歩く
  const out = [], f = walk[0], l = walk[walk.length - 1];
  const p0 = grid.path(ax, az, f[0], f[1]); if (p0) out.push(...p0); else out.push([ax, az]);
  for (const p of walk) { const q = grid.free(p[0], p[1]) ? p : null; if (q) out.push([q[0], q[1]]); }
  const p1 = grid.path(l[0], l[1], bx, bz); if (p1) out.push(...p1.slice(1));   // 届かなければ道端まで
  const r = []; for (const p of out) { const q = r[r.length - 1]; if (!q || dist2(q[0], q[1], p[0], p[1]) > 0.09) r.push(p); }
  return r;
}

/** 目的地指定 {poi,f,s} or [x,z] or {x,z} → {x,z,heading} */
export function resolvePlace(spec, pois, out = {}) {
  if (Array.isArray(spec)) { out.x = spec[0]; out.z = spec[1]; out.heading = spec[2] ?? 0; return out; }
  if (typeof spec === 'string') spec = { poi: spec };
  if (spec.poi) { const p = pois.find((q) => q.id === spec.poi); if (!p) return null; const f = spec.f ?? 8, s = spec.s ?? 0, sh = Math.sin(p.heading), ch = Math.cos(p.heading); out.x = p.x + sh * f + ch * s; out.z = p.z + ch * f - sh * s; out.heading = spec.h != null ? p.heading + spec.h : p.heading; return out; }
  out.x = spec.x; out.z = spec.z; out.heading = spec.heading ?? 0; return out;
}

/** 時刻表 [[hour,act,place],..] から現在の枠を引く（日付またぎ対応） */
export function slotAt(routine, hour) { let r = routine[routine.length - 1]; for (const s of routine) if (s[0] <= hour) r = s; return r; }

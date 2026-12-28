// 石とコンクリートの構造物: 1つの材質で種類を描き分ける（描画回数を増やさない）と、擁壁・石垣・護岸の形
import * as THREE from 'three';
import { lin } from './build.js';
import { GND, patch } from './terrain.js';
/** 頂点色の4つ目=種類。0コンクリ 1石垣 2間知ブロック 3天端の土と草 4塗装した鉄 5用水路 6岸壁 7木 8錆びた鉄・レール */
export const K = { CON: 0, STONE: 1, KENCHI: 2, SOD: 3, PAINT: 4, DITCH: 5, SEA: 6, WOOD: 7, RUST: 8 };
export const kc = (hex, k = 0) => [...lin(hex), k];

export function masonMaterial(D, quality) {
  const lite = quality === 'low';
  const m = patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, side: THREE.DoubleSide }), (s) => {
    Object.assign(s.uniforms, D.uni); s.vertexShader = 'varying vec3 vW, vNw; varying vec2 vSu;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vW = position; vNw = normal; vSu = uv;');
    s.fragmentShader = (lite ? '#define BS_LITE\n uniform sampler2D tLL; uniform float uLL;\n' : '') + s.fragmentShader.replace('#include <common>', '#include <common>\n varying vec3 vW, vNw; varying vec2 vSu;' + GND + /* glsl */`
      float mh( vec2 p ) { return fract( sin( dot( p, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ); }
      // 間知ブロックの谷積み: 45度に傾けた長方形を互い違いに。x=目地までの距離 yz=縁の向き w=ブロックごとの乱数
      vec4 bsKenchi( vec2 p ) { vec2 sz = vec2( .42, .30 ), q = vec2( p.x + p.y, p.y - p.x ) * .70711 / sz; float rw = floor( q.y ); q.x += .5 * rw; vec2 id = vec2( floor( q.x ), rw ), f = fract( q ) - .5, e = ( .5 - abs( f ) ) * sz; vec2 d = e.x < e.y ? vec2( sign( f.x ), 0. ) : vec2( 0., sign( f.y ) ); return vec4( min( e.x, e.y ), vec2( d.x - d.y, d.x + d.y ) * .70711, mh( id ) ); }`)
      .replace('#include <color_fragment>', /* glsl */`
      float kd = floor( vColor.a + .5 ), ro = .88, gd = length( vFogRel ); vec3 N0 = normalize( vNw ) * ( gl_FrontFacing ? 1. : - 1. ), an = abs( N0 ), nW = N0, c = vColor.rgb; vec2 wuv = an.y > .6 ? vW.xz : an.x > an.z ? vW.zy : vW.xy; float near = smoothstep( 46., 12., gd );
      vec4 n1 = texture2D( tNz, wuv / 6. ), n2 = texture2D( tNz, wuv * vec2( .9, .12 ) ), n3 = texture2D( tNz, wuv / 1.3 );
      vec3 px = dFdx( vW ), py = dFdy( vW ); vec2 ux = dFdx( vSu ), uy = dFdy( vSu ); float dt = ux.x * uy.y - ux.y * uy.x; dt = dt < 0. ? - 1. : 1.; vec3 Tw = ( px * uy.y - py * ux.y ) * dt, Bw = ( py * ux.x - px * uy.x ) * dt; Tw /= max( length( Tw ), 1e-6 ); Bw /= max( length( Bw ), 1e-6 );
      float up = smoothstep( .75, .95, N0.y ), streak = smoothstep( .5, .8, n2.g ) * ( 1. - an.y ), damp = smoothstep( .58, .80, n1.r * .6 + n1.b * .4 );
      if ( kd == 1. ) {
        vec2 su = vec2( vSu.x, - vSu.y ) / 2.6; vec4 a = texture( tCol, vec3( su, 15. ) ), b = texture( tNrm, vec3( su, 15. ) ); vec4 w1 = texture2D( tNz, vW.xz / 9. + vW.y / 13. ), w2 = texture2D( tNz, vec2( vSu.x * .5, vSu.y * .09 ) );
        c = a.rgb * vec3( .92, .90, .84 ) * ( .6 + .7 * w1.g ); c *= 1. - .42 * smoothstep( .5, .8, w2.g ); float mo = smoothstep( .50, .74, w1.r * .55 + w2.b * .35 + ( 1. - b.b ) * .2 + up * .25 ); c = mix( c, vec3( .06, .08, .025 ) * ( .6 + 1.3 * a.g ), mo * .8 );
        c *= mix( .62, 1., smoothstep( .0, .7, vSu.y - .4 + n3.r * .3 ) ); vec2 e = b.rg * 2. - 1.; nW = normalize( N0 + Tw * e.x - Bw * e.y ); ro = .92;
      } else if ( kd == 2. ) {
        vec4 k = bsKenchi( vSu ); float aa = max( fwidth( vSu.x ), fwidth( vSu.y ) ), jt = 1. - smoothstep( .007 - aa * .5, .015 + aa, k.x ); jt *= smoothstep( 60., 18., gd ); vec4 a = texture( tCol, vec3( vSu / 1.7 + k.w * 3., 8. ) );
        c *= ( .27 + a.g * 1.8 ) * ( .74 + .40 * k.w ) * ( .78 + .42 * n1.g ); float bev = smoothstep( .045, .010, k.x ) * near; nW = normalize( N0 + ( Tw * k.y + Bw * k.z ) * bev * .42 + ( Tw * ( n3.r - .5 ) + Bw * ( n3.g - .5 ) ) * .10 * near );
        vec2 wh = vec2( mod( vSu.x + .5 * floor( vSu.y / 1.2 ) * 2., 2. ) - 1., mod( vSu.y, 1.2 ) - .62 ); float hr = length( wh ); float hole = smoothstep( .044 + aa, .040, hr ) * near, ring = smoothstep( .058 + aa, .052, hr ) * near; float tear = smoothstep( .075, .01, abs( wh.x + ( n3.b - .5 ) * .05 ) ) * step( wh.y, .0 ) * smoothstep( - .62, - .05, wh.y );
        streak = max( streak, smoothstep( .44, .72, texture2D( tNz, vec2( vSu.x * .55, vSu.y * .05 ) ).g ) * .8 ); c *= 1. - .46 * streak; c *= 1. - .40 * tear * near; c = mix( c, vec3( .060, .078, .030 ) * ( .7 + .8 * n3.g ), clamp( max( damp * .62, jt * smoothstep( .40, .62, n1.b ) * .85 ) + smoothstep( .9, .2, vSu.y - .4 + n1.r * .5 ) * .5, 0., .86 ) );
        c *= 1. - .62 * jt; c = mix( c, vec3( .44, .43, .40 ), ring * ( 1. - hole ) * .6 ); c = mix( c, vec3( .012 ), hole ); ro = .92;
      } else if ( kd == 3. ) {
        vec4 nA = texture2D( tNz, vW.xz / 61. ), nB = texture2D( tNz, vW.xz / 337. + .2 ), nC = texture2D( tNz, vW.xz / 9. ), nD = texture2D( tNz, vW.xz / 2.3 ); float dry = smoothstep( .45, .8, nB.r * .6 + nA.r * .5 ), weed = smoothstep( .40, .74, nC.g * .5 + nA.r * .35 + nD.b * .18 ), k = fract( nC.r * .8 + nA.g ); vec2 g2 = vW.xz / 2.1, dx = dFdx( g2 ), dy = dFdy( g2 );
        vec3 gt = mix( vec3( .82, .90, .74 ), vec3( 1.22, 1.04, .80 ), dry ) * ( .62 + .74 * nA.b ); vec4 a = mix( bsTap( tCol, g2, 0., dx, dy, k ), bsTap( tCol, g2, 1., dx, dy, k ), weed ), b = mix( bsTap( tNrm, g2, 0., dx, dy, k ), bsTap( tNrm, g2, 1., dx, dy, k ), weed ); c = a.rgb * gt * ( .80 + .40 * nB.g ); c *= .70 + .40 * smoothstep( .1, .6, b.b ); vec2 e = b.rg * 2. - 1.; nW = normalize( N0 + vec3( e.x, 0., e.y ) ); ro = .95;
      } else if ( kd == 4. ) {
        c *= .80 + .34 * n1.g; float rs = smoothstep( .66, .80, n3.r * .55 + n1.b * .5 ); c = mix( c, vec3( .115, .052, .022 ) * ( .6 + n3.g ), rs * .85 ); c *= 1. - .30 * streak; ro = mix( .46, .85, rs );
      } else if ( kd == 7. ) {
        vec4 gr = texture2D( tNz, vec2( vSu.x * 3.2, vSu.y * .35 ) ); c *= ( .62 + .6 * gr.r ) * ( .8 + .4 * n1.g ); c *= 1. - .35 * smoothstep( .62, .7, gr.g ); ro = .86;
      } else if ( kd == 8. ) {
        c *= .7 + .6 * n3.g; ro = .62;
      } else {
        vec4 a = texture( tCol, vec3( wuv / 3.1, 8. ) ), a2 = texture( tCol, vec3( wuv / .9 + .3, 8. ) ), b = texture( tNrm, vec3( wuv / 1.6, 8. ) ); c *= ( .30 + ( a.g * .65 + a2.g * .35 ) * 2.3 ) * ( .74 + .5 * n1.g ); c *= 1. - .42 * streak; c = mix( c, vec3( .07, .085, .04 ), damp * ( kd == 5. ? .75 : .45 ) );
        // 型枠の継ぎ目とセパ穴
        if ( an.y < .4 && kd != 5. ) { float jl = abs( fract( vW.y / .9 + .13 ) - .5 ) * .9, jh = fwidth( vW.y ); c *= 1. - .22 * smoothstep( .012 + jh, .004, abs( jl - .45 ) ) * near; vec2 tp = vec2( fract( ( an.x > an.z ? vW.z : vW.x ) / .9 ) - .5, fract( vW.y / .9 + .13 ) - .5 ) * .9; c *= 1. - .55 * smoothstep( .022, .014, length( tp ) ) * near; }
        if ( kd == 6. ) { // 潮位の跡: 満潮線より下は藻とフジツボで黒く
          float ty = vW.y + ( n1.r - .5 ) * .5 + ( n3.g - .5 ) * .25, lo = smoothstep( -1.75, -2.25, ty ), al = smoothstep( -2.45, -2.75, ty ); c *= mix( 1., .60, smoothstep( -1.35, -1.8, ty ) ); c = mix( c, vec3( .085, .078, .060 ) * ( .5 + 1.2 * n3.r ), lo * .85 ); c = mix( c, vec3( .030, .042, .016 ) * ( .6 + n3.b ), al * .9 ); ro = mix( ro, .42, lo ); c = mix( c, vec3( .15, .072, .032 ), smoothstep( .70, .84, n2.b * .6 + n1.a * .4 ) * ( 1. - an.y ) * .5 );
        }
        if ( kd == 5. ) c *= mix( .45, 1., smoothstep( -.34, .0, vSu.x ) ); vec2 e = b.rg * 2. - 1.; nW = normalize( N0 + ( an.y > .6 ? vec3( e.x, 0., e.y ) : an.x > an.z ? vec3( 0., e.y, e.x ) : vec3( e.x, e.y, 0. ) ) * .35 * near );
      }
      { float wet = uAtmo[4].x; c *= 1. - .34 * wet; ro = mix( ro, ro * .5, wet * ( .4 + .6 * up ) ); } diffuseColor.rgb = c;`)
      .replace('#include <emissivemap_fragment>', lite ? 'totalEmissiveRadiance += diffuseColor.rgb * texture2D( tLL, ( vW.xz + 512. ) / 1024. ).rgb * uLL * .7;' : '').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = ro;').replace('#include <normal_fragment_maps>', 'normal = normalize( ( viewMatrix * vec4( nW, 0. ) ).xyz );');
  }, 'bs_mason'); m.name = 'mason'; return m;
}

/** 擁壁・石垣・護岸。R={kind,side,cap,para?,rail?,pts:[x,z,底,天端,手前の地面]}。side=+1 なら進行方向の右手(-dz,dx)が高い側。
 *  前面・笠・天端の帯（幅 cap、地形の段をこの下に隠す）・端・当たり判定を作る */
export function buildWalls(cg, W, H, P) {
  const COP = kc('#b9b6ab', K.CON), SOD = [1, 1, 1, K.SOD], CK = kc('#b2afa4', K.KENCHI), ST = [1, 1, 1, K.STONE], SEA = kc('#aaa79c', K.SEA), RL = kc('#e2e3df', K.PAINT), PO = kc('#c9cbc8', K.PAINT);
  for (const R of W.retain || []) {
    if (R.cap === undefined) continue; // 旧い形式は描かない
    const f = R.side, n = R.pts.length, V = [], sea = R.kind === 'sea', stone = R.kind === 'stone', col = sea ? SEA : stone ? ST : CK, cw = sea ? 0.55 : stone ? 0.30 : 0.36; let s = 0;
    for (let i = 0; i < n; i++) { const p = R.pts[i], a = R.pts[Math.max(0, i - 1)], b = R.pts[Math.min(n - 1, i + 1)]; const nn = (q, r) => { const l = Math.hypot(r[0] - q[0], r[1] - q[1]) || 1; return [-(r[1] - q[1]) / l * f, (r[0] - q[0]) / l * f]; }; const u = i ? nn(a, p) : nn(p, b), v = i < n - 1 ? nn(p, b) : u; let ox = u[0] + v[0], oz = u[1] + v[1]; const l = Math.hypot(ox, oz) || 1; ox /= l; oz /= l; const k = Math.min(1.35, 1 / Math.max(0.5, ox * u[0] + oz * u[1])); if (i) s += Math.hypot(p[0] - a[0], p[1] - a[1]);
      const h = p[3] - p[2], le = sea ? 0.02 : Math.min(stone ? 0.14 : 0.20, 0.62 / Math.max(h, 0.5)) * h; V.push({ x: p[0], z: p[1], lo: p[2], hi: p[3], g: p[4], ox: ox * k, oz: oz * k, le, s, w: Math.sin(p[0] * 1.7 + p[1] * 2.3) * 0.5 + Math.sin(p[0] * 0.6 - p[1] * 0.9) * 0.5 }); }
    const at = (v, o, y) => [v.x + v.ox * o, y, v.z + v.oz * o], q = (a, b, c, d, cl, uv) => (f > 0 ? cg.face(b, a, d, c, cl, uv && [uv[1], uv[0], uv[3], uv[2]]) : cg.face(a, b, c, d, cl, uv));
    for (let i = 0; i < n - 1; i++) {
      const a = V[i], b = V[i + 1], L = b.s - a.s; if (L < 0.05) continue; const ct = stone ? 0 : 0.14, uv = (u0, u1) => [[a.s, u0[0]], [b.s, u0[1]], [b.s, u1[1]], [a.s, u1[0]]], ha = a.hi - a.lo, hb = b.hi - b.lo;
      q(at(a, 0, a.lo), at(b, 0, b.lo), at(b, b.le, b.hi - ct), at(a, a.le, a.hi - ct), col, uv([0, 0], [ha - ct, hb - ct]));
      const cc = stone ? ST : sea ? SEA : COP, pr = ct ? 0.035 : 0; if (ct) { q(at(a, a.le - pr, a.hi - ct), at(b, b.le - pr, b.hi - ct), at(b, b.le - pr, b.hi), at(a, a.le - pr, a.hi), cc); q(at(a, a.le + 0.02, a.hi - ct), at(b, b.le + 0.02, b.hi - ct), at(b, b.le - pr, b.hi - ct), at(a, a.le - pr, a.hi - ct), cc); }
      if (R.para) { const ph = R.para, pw = 0.38; q(at(a, a.le - pr, a.hi), at(b, b.le - pr, b.hi), at(b, b.le - pr, b.hi + ph), at(a, a.le - pr, a.hi + ph), SEA); q(at(a, a.le - pr, a.hi + ph), at(b, b.le - pr, b.hi + ph), at(b, pw, b.hi + ph), at(a, pw, a.hi + ph), SEA); q(at(b, pw, b.hi - 0.1), at(a, pw, a.hi - 0.1), at(a, pw, a.hi + ph), at(b, pw, b.hi + ph), SEA); }
      q(at(a, a.le - pr, a.hi), at(b, b.le - pr, b.hi), at(b, b.le + cw, b.hi - 0.005), at(a, a.le + cw, a.hi - 0.005), cc, stone ? [[a.s, 0], [b.s, 0], [b.s, cw], [a.s, cw]] : null);
      if (sea) q(at(a, a.le + cw, a.hi), at(b, b.le + cw, b.hi), at(b, R.cap + 0.5, b.hi - 0.02), at(a, R.cap + 0.5, a.hi - 0.02), COP);
      else if (R.rail) { const m0 = a.le + cw, m1 = b.le + cw, e = R.cap + 0.34; q(at(a, m0 - 0.04, a.hi - 0.005), at(b, m1 - 0.04, b.hi - 0.005), at(b, R.cap * 0.6, b.hi + 0.012), at(a, R.cap * 0.6, a.hi + 0.012), SOD); q(at(a, R.cap * 0.6, a.hi + 0.012), at(b, R.cap * 0.6, b.hi + 0.012), at(b, e, b.hi - 0.045), at(a, e, a.hi - 0.045), SOD); } // 道の路肩は平らに
      else { const m0 = a.le + cw, m1 = b.le + cw, md = R.cap * 0.62, ya = a.hi + 0.05 + 0.05 * a.w, yb = b.hi + 0.05 + 0.05 * b.w; q(at(a, m0 - 0.05, a.hi - 0.03), at(b, m1 - 0.05, b.hi - 0.03), at(b, md, yb), at(a, md, ya), SOD); q(at(a, md, ya), at(b, md, yb), at(b, R.cap + 0.55, b.hi - 0.22), at(a, R.cap + 0.55, a.hi - 0.22), SOD); }
      const lo = Math.min(a.lo, b.lo), hi = Math.min(a.hi, b.hi), hy = (hi - lo) / 2, o = R.cap / 2, mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2, dx = (b.x - a.x) / L, dz = (b.z - a.z) / L; if (hy > 0.2) P.addStaticBox({ x: mx - dz * f * (o + 0.05), y: lo + hy, z: mz + dx * f * (o + 0.05), hx: o - 0.05, hy, hz: L / 2 + 0.02, ry: Math.atan2(dx, dz) }, 'wall');
      if (R.para) P.addStaticBox({ x: mx - dz * f * 0.2, y: hi + R.para / 2, z: mz + dx * f * 0.2, hx: 0.2, hy: R.para / 2, hz: L / 2, ry: Math.atan2(dx, dz) }, 'wall');
    }
    for (const e of [0, n - 1]) { const v = V[e], F = (a, b, c, d) => (e === 0) === (f > 0) ? cg.face(a, b, c, d, col, [[0, 0], [R.cap, 0], [R.cap, v.hi - v.lo], [0, v.hi - v.lo]]) : cg.face(b, a, d, c, col, [[R.cap, 0], [0, 0], [0, v.hi - v.lo], [R.cap, v.hi - v.lo]]); F(at(v, 0, v.lo), at(v, R.cap + 0.4, v.lo), at(v, R.cap + 0.4, v.hi - 0.15), at(v, v.le, v.hi)); if (R.para) cg.face(at(v, 0, v.hi), at(v, 0.38, v.hi), at(v, 0.38, v.hi + R.para), at(v, 0, v.hi + R.para), SEA); }
    // ガードレール: 盛土側の擁壁の上。波形の板・支柱・端の丸み
    if (R.rail) { let run = []; const fl = () => { if (run.length > 2) rail(run); run = []; }; for (const v of V) { if (v.hi - v.g > 0.85) run.push(v); else fl(); } fl(); }
    function rail(L) { const PR = [[0.02, -0.165], [-0.055, -0.115], [-0.055, -0.060], [0.0, -0.015], [0.0, 0.015], [-0.055, 0.060], [-0.055, 0.115], [0.02, 0.165]], y0 = 0.58, o0 = (v) => v.le + 0.62; L.forEach((v, i) => { const e = i === 0 || i === L.length - 1; cg.beam(at(v, o0(v) + 0.09, v.hi - 0.3), at(v, o0(v) + 0.09, v.hi + y0 + 0.17), 0.057, PO, 7); if (e) cg.beam(at(v, o0(v) - 0.03, v.hi + y0 - 0.165), at(v, o0(v) - 0.03, v.hi + y0 + 0.165), 0.07, RL, 8); if (!i) return; const u = L[i - 1]; for (let k = 0; k < PR.length - 1; k++) { const [d0, h0] = PR[k], [d1, h1] = PR[k + 1]; q(at(u, o0(u) + d0, u.hi + y0 + h0), at(v, o0(v) + d0, v.hi + y0 + h0), at(v, o0(v) + d1, v.hi + y0 + h1), at(u, o0(u) + d1, u.hi + y0 + h1), RL); } const D2 = Math.hypot(v.x - u.x, v.z - u.z), ry = Math.atan2(v.x - u.x, v.z - u.z), mo = (o0(u) + o0(v)) / 2; P.addStaticBox({ x: (u.x + v.x) / 2 + (u.ox + v.ox) / 2 * mo, y: (u.hi + v.hi) / 2 + 0.45, z: (u.z + v.z) / 2 + (u.oz + v.oz) / 2 * mo, hx: 0.08, hy: 0.45, hz: D2 / 2 + 0.03, ry }, 'guardrail'); }); }
  }
  void H;
}

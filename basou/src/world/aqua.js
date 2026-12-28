// 川面・海面・波打ち際・落水の描画。流れの場は hydro.js（data/water.bin）。
//   高/中画質: 不透明物を描き終えた画面（色＋深度）を読んで屈折・水中の吸収・画面空間反射を行う（render.js が2回目の描画で呼ぶ, レイヤー1）
//   低画質   : 頂点の深さと環境反射だけで半透明に重ねる
import * as THREE from 'three';
import { patch } from './terrain.js';
import { waveGLSL, phases } from './hydro.js';
import { clamp, smooth } from './geom.js';
export const WATER_LAYER = 1;
/** 周期正弦の重ね合わせ（加法定理で高速化）と泡の網目 */
export function waterTextures(rng, N) {
  const h = new Float32Array(N * N), cx = new Float32Array(N), sx = new Float32Array(N); for (let k = 0; k < 90; k++) {
    const f = 2 + Math.floor(rng.next() ** 1.9 * 60), a = rng.next() * 6.2832, fx = Math.round(Math.cos(a) * f), fy = Math.round(Math.sin(a) * f), p = rng.next() * 6.2832, L = Math.hypot(fx, fy), am = 1 / (L + 2.5) ** 1.12;
    for (let x = 0; x < N; x++) { const q = 6.28318531 * fx * x / N; cx[x] = Math.cos(q); sx[x] = Math.sin(q); } for (let y = 0; y < N; y++) { const q = 6.28318531 * fy * y / N + p, s = Math.sin(q) * am, c = Math.cos(q) * am, o = y * N; for (let x = 0; x < N; x++) h[o + x] += s * cx[x] + c * sx[x]; }
  }
  let m = 0; for (const v of h) m += v * v; m = Math.sqrt(m / h.length); const H = h.map((v) => { const q = v / m; return q + 0.16 * q * q; }), d = new Uint8Array(N * N * 4); let k = 0; for (let y = 0; y < N; y += 3) for (let x = 0; x < N; x += 3) k += (H[y * N + (x + 1) % N] - H[y * N + (x + N - 1) % N]) ** 2; k = 0.24 / Math.sqrt(k / Math.ceil(N / 3) ** 2); /* 勾配の実効値を0.24に揃える */ for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const a = (H[y * N + (x + 1) % N] - H[y * N + (x + N - 1) % N]) * k, b = (H[((y + 1) % N) * N + x] - H[((y + N - 1) % N) * N + x]) * k, i = (y * N + x) * 4; d[i] = clamp(127.5 + a * 127, 0, 255); d[i + 1] = clamp(127.5 + b * 127, 0, 255); d[i + 2] = clamp(127.5 + H[y * N + x] * 42, 0, 255); d[i + 3] = 255; }
  // 泡: R=大小の気泡の壁 G=細かい気泡 B=まだら A=縦すじ
  const e = new Uint8Array(N * N * 4), cell = (c, o) => { const P = new Float32Array(c * c * 2); for (let i = 0; i < P.length; i++) P[i] = rng.next(); for (let y = 0; y < N; y++) { const v = y / N * c, j = v | 0; for (let x = 0; x < N; x++) { const u = x / N * c, i = u | 0; let a = 9, b = 9; for (let n = -1; n <= 1; n++) for (let q = -1; q <= 1; q++) { const w = (((j + n + c) % c) * c + (i + q + c) % c) * 2, dx = i + q + P[w] - u, dy = j + n + P[w + 1] - v, r = dx * dx + dy * dy; if (r < a) { b = a; a = r; } else if (r < b) b = r; } o(y * N + x, Math.sqrt(a), Math.sqrt(b)); } } };
  const r0 = new Float32Array(N * N), r1 = new Float32Array(N * N), g0 = new Float32Array(N * N); cell(9, (i, a, b) => { r0[i] = 1 - smooth(0.02, 0.34, b - a); }); cell(23, (i, a, b) => { r1[i] = 1 - smooth(0.02, 0.36, b - a); }); cell(58, (i, a, b) => { g0[i] = 1 - smooth(0.05, 0.6, b - a) * 0.8; });
  const val = (nx, ny, oct) => { const o = new Float32Array(N * N); let am = 1, tot = 0; for (let q = 0; q < oct; q++) { const cx2 = nx << q, cy = ny << q, G = new Float32Array(cx2 * cy); for (let i = 0; i < G.length; i++) G[i] = rng.next(); for (let y = 0; y < N; y++) { const v = y / N * cy, j = v | 0; let t = v - j; t = t * t * (3 - 2 * t); for (let x = 0; x < N; x++) { const u = x / N * cx2, i = u | 0; let s = u - i; s = s * s * (3 - 2 * s); const i1 = (i + 1) % cx2, j1 = (j + 1) % cy; o[y * N + x] += am * ((G[j * cx2 + i] * (1 - s) + G[j * cx2 + i1] * s) * (1 - t) + (G[j1 * cx2 + i] * (1 - s) + G[j1 * cx2 + i1] * s) * t); } } tot += am; am *= 0.6; } for (let i = 0; i < o.length; i++) o[i] = clamp((o[i] / tot - 0.5) * 1.9 + 0.5, 0, 1); return o; };
  const bl = val(5, 5, 4), st = val(22, 3, 4); for (let i = 0; i < N * N; i++) { e[i * 4] = 255 * Math.min(1, r0[i] * 0.75 + r1[i] * 0.55 * (0.4 + 0.6 * r0[i]) + r1[i] * 0.2); e[i * 4 + 1] = 255 * g0[i]; e[i * 4 + 2] = 255 * bl[i]; e[i * 4 + 3] = 255 * st[i]; }
  const mk = (q) => { const t = new THREE.DataTexture(q, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = N > 256 ? 8 : 2; t.needsUpdate = true; return t; }; return { wave: mk(d), foam: mk(e) };
}
// ---------------------------------------------------------------- 断片の共通部
const GNDH = 'float bsGnd( vec2 p ) { vec2 q = clamp( ( p + 512. ) / uHm.y, vec2( 0. ), vec2( uHm.x - 1.001 ) ); ivec2 i = ivec2( q ); vec2 f = fract( q ); return mix( mix( texelFetch( tHt, i, 0 ).r, texelFetch( tHt, i + ivec2( 1, 0 ), 0 ).r, f.x ), mix( texelFetch( tHt, i + ivec2( 0, 1 ), 0 ).r, texelFetch( tHt, i + ivec2( 1, 1 ), 0 ).r, f.x ), f.y ); }\n';
const LIB = /* glsl */`
uniform sampler2D tWv, tFm, tScr, tRefl; uniform highp sampler2D tDep; uniform mat4 uRM, uPM; uniform vec4 uRL; uniform vec2 uRes, uNF; uniform float uTm, uEnvK, uRain, uUnder, uDay;
float bsLin( float d ) { return uNF.x * uNF.y / ( uNF.y - d * ( uNF.y - uNF.x ) ); }
vec2 sl( vec2 u ) { return texture2D( tWv, u ).rg * 2. - 1.; }
vec2 bsRain( vec2 p, float gd ) { vec2 o = vec2( 0. ), q = p * 2.2; for ( int i = 0; i < 2; i ++ ) { vec2 c = floor( q ), f = fract( q ) - .5; float h = fract( sin( dot( c, vec2( 127.1, 311.7 ) ) + float( i ) * 7. ) * 43758.5 ), t = fract( uTm * 1.1 + h ), d = length( f - ( h - .5 ) * .4 ); o += normalize( f + 1e-3 ) * sin( ( d - t * .5 ) * 46. ) * smoothstep( .09, .0, abs( d - t * .5 ) ) * ( 1. - t ); q = q * 1.37 + 5.3; } return o * .30 * uRain * smoothstep( 40., 6., gd ); }
vec3 bsPl( vec2 u, float b ) { if ( b < .03 ) return min( texture2D( tRefl, clamp( u, .002, .998 ) ).rgb, vec3( 40. ) ); vec3 c = vec3( 0. ); float h = b * .075, l = b * 4.6; for ( int i = 0; i < 4; i ++ ) c += min( textureLod( tRefl, clamp( u + vec2( 0., ( float( i ) - 1.3 ) * h ), .004, .996 ), l ).rgb, vec3( 8. ) ); return c * .25; }
vec2 bsWarp( vec2 p ) { return p + ( texture2D( tFm, p * .23 ).ba - .5 ) * .85 + ( texture2D( tFm, p * .71 + .3 ).ba - .5 ) * .28; }
float bsFoam( float cov, float lace, float body ) { float e = 1. - cov, v = mix( lace, 1., body ); return smoothstep( e - .06, e + .46, v ) * smoothstep( .02, .16, cov ); }
#ifdef W_SCR
uniform highp sampler2D tHt; uniform vec2 uHm;
${GNDH}vec4 bsSSR( vec3 p, vec3 r, float jit ) {
  float t = .12 + p.z * -.004, st = max( .10, -p.z * .035 ); vec2 uv = vec2( 0. ); float hit = 0.;
  for ( int i = 0; i < W_STEPS; i ++ ) { float t0 = t; t += st * ( .94 + .12 * jit ); st *= 1.36; vec3 q = p + r * t; if ( q.z > -.1 ) break; vec4 c = uPM * vec4( q, 1. ); uv = c.xy / c.w * .5 + .5; if ( uv.x < 0. || uv.x > 1. || uv.y > 1. || uv.y < 0. ) break; float d = bsLin( texture2D( tDep, uv ).r ), dz = - q.z - d;
    if ( dz > 0. && d < uNF.y * .9 ) { if ( dz > ( t - t0 ) * 1.6 + .4 ) { continue; } float a = t0, b = t; for ( int k = 0; k < 5; k ++ ) { float m = ( a + b ) * .5; vec3 w = p + r * m; vec4 e = uPM * vec4( w, 1. ); uv = e.xy / e.w * .5 + .5; if ( - w.z > bsLin( texture2D( tDep, uv ).r ) ) b = m; else a = m; } { vec3 w = p + r * b; hit = step( abs( - w.z - bsLin( texture2D( tDep, uv ).r ) ), .12 + .025 * d ); } break; } }
  if ( hit < .5 ) return vec4( 0. ); vec2 ed = min( uv, 1. - uv ); return vec4( min( texture2D( tScr, uv ).rgb, vec3( 60. ) ), smoothstep( 0., .10, min( ed.x * 1.4, ed.y ) ) ); }
#endif
`;
// 入力: gW 法線 / mW 平らな法線 / sig 吸収 / sca 散乱反射率 / foam, foamC / rgh / dpA 頂点の水深 / hzn
const PREP = /* glsl */`
 vec3 T3 = vec3( 0. ), refr = vec3( 0. ), wtK = vec3( 1. ); float path = 0., edge = 1., alow = 1.; float cosV = max( abs( Vw.y ), .06 );
 if ( ! gl_FrontFacing ) { gW = -gW; mW = -mW; rN = -rN; }
#ifdef W_SCR
 { vec2 su = gl_FragCoord.xy / uRes; float zs = vFogDepth, zb = bsLin( texture2D( tDep, su ).r ); float p0 = gd * max( zb / zs - 1., 0. );
   vec2 dv = ( viewMatrix * vec4( rN - mW + ( gW - rN ) * .12, 0. ) ).xy; vec2 off = dv * clamp( p0, 0., 1.6 ) * .42 / max( zs, .8 ); off = clamp( off, -.05, .05 ); vec2 ru = clamp( su + off, .001, .999 ); float z2 = bsLin( texture2D( tDep, ru ).r ); if ( z2 < zs ) { ru = su; z2 = zb; }
   path = gd * max( z2 / zs - 1., 0. ); float dn = path * cosV; edge = gl_FrontFacing ? smoothstep( .0, .05, p0 * cosV ) : 1.; refr = min( texture2D( tScr, ru ).rgb, vec3( 60. ) );
   if ( gl_FrontFacing ) { T3 = exp( - sig * ( min( path, 60. ) + dn * .8 ) );
     vec3 bp = cameraPosition + vFogRel * ( z2 / zs ); if ( gd < 90. && max( abs( bp.x ), abs( bp.z ) ) < 511. ) { wtK = mix( wtK, W_WETC, smoothstep( .05, .18, bp.y - bsGnd( bp.xz ) ) * smoothstep( .10, .0, bp.y - vW.y ) * smoothstep( 90., 60., gd ) ); refr *= wtK; } vec2 cq = bp.xz * .30; float ca = texture2D( tWv, cq + vec2( uTm * .035, uTm * .021 ) + rN.xz * .05, 1.6 ).b, cb = texture2D( tWv, cq * 1.31 + vec2( - uTm * .029, uTm * .033 ) + .4, 1.6 ).b; float cs = pow( clamp( 1. - abs( ca - cb ) * 3.0, 0., 1. ), 4. ); refr *= 1. + ( cs * .95 - .26 ) * cau * uDay * smoothstep( .04, .35, dn ) * exp( - dn * .45 ) * smoothstep( 60., 12., gd ) * step( z2, uNF.y * .5 ); }
   else { T3 = vec3( 1. ); path = 0.; } }
#else
 path = max( dpA, 0. ) / cosV; T3 = exp( - sig * ( min( path, 60. ) + max( dpA, 0. ) ) ); alow = 1. - dot( T3, vec3( .3, .5, .2 ) ) * .92; edge = smoothstep( 0., .06, dpA );
#endif
 foam *= gl_FrontFacing ? 1. : .3; diffuseColor = vec4( mix( sca * ( 1. - T3 ), foamC, foam ), 1. );
`;
const LIGHT = /* glsl */`
 { float nv = clamp( dot( gW, Vw ), 0., 1. ), rf = rgh; float F = .02 + .98 * pow( 1. - nv, 5. * exp( -2.69 * rf ) ) / ( 1. + 22.7 * pow( rf, 1.5 ) ); vec3 nr = normalize( mix( gW, mW, .25 ) ), vN = normalize( ( viewMatrix * vec4( nr, 0. ) ).xyz ); vec3 rW = reflect( - Vw, nr ); rW.y = abs( rW.y ) + rf * .12; rW = normalize( rW );
   vec3 hN = normalize( rW + Vw ); vec3 rs = vec3( 0. ); float pOK = 0.;
#ifdef USE_ENVMAP
   rs = getIBLRadiance( normalize( vViewPosition ), normalize( ( viewMatrix * vec4( hN, 0. ) ).xyz ), clamp( rf, .04, .5 ) ) * uEnvK;
#endif
   if ( uRL.y > .5 && gl_FrontFacing ) { vec4 q = uRM * vec4( vW.x, uRL.x, vW.z, 1. ); vec2 ru = q.xy / q.w + ( viewMatrix * vec4( mix( rN, gW, .5 ) - mW, 0. ) ).xy * vec2( .22, -.38 ) * smoothstep( .3, 3., gd ); float ok = smoothstep( 0., .05, min( min( ru.x, ru.y ), min( 1. - ru.x, 1. - ru.y ) ) ) * smoothstep( 3.2, .7, abs( vW.y - uRL.x ) ) * step( 0., q.w ) * smoothstep( 420., 160., gd ); rs = mix( rs, bsPl( ru, rb ), ok ); pOK = ok * smoothstep( .9, .35, abs( vW.y - uRL.x ) ); }
#ifdef W_SCR
   if ( gl_FrontFacing && F * ( 1. - foam ) > .03 && gd < 260. && pOK < .98 ) { vec3 nS = normalize( mix( rN, mW, .55 ) ), rR = reflect( - Vw, nS ); rR.y = abs( rR.y ); vec3 rV = normalize( ( viewMatrix * vec4( rR, 0. ) ).xyz ); vec4 h = bsSSR( - vViewPosition, rV, fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( .06711056, .00583715 ) ) ) ) ); rs = mix( rs, h.rgb, h.a * ( 1. - pOK ) ); }
   if ( ! gl_FrontFacing ) { F = smoothstep( .72, .60, nv ) ; rs = ( reflectedLight.indirectDiffuse + reflectedLight.directDiffuse ) * .0 + sca * 2.2 * uDay; }
#endif
   float open = 1. - foam; W_F = F * open; W_L = ( reflectedLight.directDiffuse + reflectedLight.indirectDiffuse ) * ( 1. - W_F ) + rs * W_F + min( reflectedLight.directSpecular, vec3( 26. ) ) * open * float( gl_FrontFacing ); }
`;
const OUT = /* glsl */`
 vec3 wc = bsAerial( W_L, vFogRel );
#ifdef W_SCR
 wc += refr * T3 * ( 1. - W_F ) * ( 1. - foam ); wc = mix( texture2D( tScr, gl_FragCoord.xy / uRes ).rgb * wtK, wc, max( edge, foam * .8 ) ); gl_FragColor = vec4( wc, fade );
#else
 gl_FragColor.rgb = wc; gl_FragColor.a = clamp( max( max( alow, W_F ), foam ) * edge * fade, 0., 1. );
#endif
`;
const MAIN = 'vec3 Vw = - normalize( vFogRel ); float gd = length( vFogRel ), cau = 1.; vec2 fS = vec2( 0. ); vec3 rN = vec3( 0., 1., 0. );';
function build(s, U, vpars, vpos, vnor, fpars, body, low) {
  Object.assign(s.uniforms, U); s.vertexShader = vpars + s.vertexShader.replace('#include <beginnormal_vertex>', vpos + '\n vec3 objectNormal = ' + vnor + ';').replace('#include <begin_vertex>', 'vec3 transformed = bsP; vW = bsP;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n varying vec3 vW;' + (low ? '' : `\n#define W_SCR\n#define W_WETC vec3( .53, .54, .52 )\n#define W_STEPS ${low === null ? 12 : 20}`) + LIB + fpars).replace('void main() {', 'void main() {\n float W_F; vec3 W_L;').replace('#include <map_fragment>', MAIN + body + PREP).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix( rgh, .8, foam );').replace('#include <normal_fragment_maps>', 'normal = normalize( ( viewMatrix * vec4( normalize( mix( gW, mW + vec3( - fS.x, 0., - fS.y ), foam * .85 ) ), 0. ) ).xyz );')
    .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + LIGHT).replace('#include <opaque_fragment>', 'gl_FragColor = vec4( W_L, 1. );').replace('#include <tonemapping_fragment>', '').replace('#include <colorspace_fragment>', '').replace('#include <fog_fragment>', OUT + (low ? '\n#if defined( TONE_MAPPING )\n gl_FragColor.rgb = toneMapping( gl_FragColor.rgb );\n#endif\n#include <colorspace_fragment>' : ''));
}
// ---------------------------------------------------------------- 川
const RV = /* glsl */`
 vec2 F2 = vL.xy; float spd = length( F2 ), tb = vL.z, fo = vL.w, sh = vE.x; vec3 mW = normalize( vNw ); vec2 q = vS.yx, fl = F2.yx, vP = vec2( - vT.y, vT.x ); float fade = vE.y * ( 1. - vE.z ), far = smoothstep( 12., 120., gd );
 // 流れの場で模様を送る。周期 TP の2枚を半周期ずらして重ね、継ぎ目を消す
 float nzp = texture2D( tFm, vS.yx * .037 ).b; const float TP = 1.0; float ph = uTm / TP + nzp * 1.4, p0 = fract( ph ), p1 = fract( ph + .5 ), w0 = 1. - abs( 1. - 2. * p0 ), w1 = 1. - w0; vec2 a0 = q - fl * ( p0 - .5 ) * TP + floor( ph ) * .37, a1 = q - fl * ( p1 - .5 ) * TP + 3.7 + floor( ph + .5 ) * .37;
 #define FL2( t, a, b, k ) ( texture2D( t, a * k ) * w0 + texture2D( t, b * k ) * w1 )
 float slk = FL2( tFm, a0, a1, vec2( .045, .011 ) ).a; vec2 S1 = FL2( tWv, a0, a1, vec2( .16, .10 ) ).rg * 2. - 1., S2 = FL2( tWv, a0, a1, vec2( .58, .17 ) ).rg * 2. - 1.;
 float ag = ( .30 + .34 * smoothstep( .25, 1.6, spd ) ) * mix( .16, 1.55, smoothstep( .34, .68, slk ) ) + .75 * tb; vec2 sn = S1 * vec2( .34, .21 ) + S2 * vec2( .42, .13 ) * ( .6 + tb );
#ifdef W_SCR
 sn += ( FL2( tWv, a0, a1, vec2( 1.55, .62 ) ).rg * 2. - 1. ) * vec2( .22, .12 ) * smoothstep( .1, 1., spd + tb ) * ( 1. - far * .8 );
#endif
 sn *= ag * mix( 1., .5, far ); vec2 wl = sl( vW.xz * .11 + uTm * vec2( .013, .008 ) ) + sl( vW.xz * .73 - uTm * vec2( .05, .03 ) ) * .7;
 vec2 ws = sn.x * vP + sn.y * vT + wl * .028; ws *= smoothstep( .0, .12, sh ) * .6 + .4; ws += bsRain( vW.xz, gd ); vec3 gW = normalize( mW + vec3( - ws.x, 0., - ws.y ) );
 float bank = smoothstep( .50, .0, sh + ( nzp - .5 ) * .5 ) * smoothstep( .35, 1.5, spd ) * .42; vec4 ga = FL2( tFm, a0, a1, vec2( .19, .075 ) ); float cov = clamp( max( fo, bank ) * mix( .56 + .62 * ga.a, .88, .55 * smoothstep( .45, .9, tb ) ) + smoothstep( .66, .92, ga.b ) * .24 * smoothstep( .15, .5, spd + fo ) * smoothstep( .05, .3, fo + bank ), 0., 1. );
 // 急流: 白い所と底の透ける所を、流れに沿った止まった模様でも分ける
 float rz = smoothstep( .45, .9, tb ), pz = texture2D( tFm, q * vec2( .150, .052 ) + .13 ).b, pk = mix( 1., .30 + .95 * smoothstep( .36, .66, pz * .75 + ga.a * .25 ), rz * ( 1. - .65 * smoothstep( .6, .95, fo ) ) ); cov *= pk;
#ifdef W_POOL
 // 滝つぼ: 落ち口のまわりの湧き返る泡と、外へ広がる波紋
 { vec2 pd = vW.xz - W_POOL.xy; float pr = length( pd ), pn = texture2D( tFm, pd * .16 - pd / max( pr, .3 ) * uTm * .05 ).b; if ( pr < 14. && abs( vW.y - W_POOL.z ) < 1.2 ) { vec2 pu = pd / max( pr, .3 ); float R = W_POOL.w * .55 + 1.7, ba = smoothstep( R + 3.4, R - 1.2, pr + ( pn - .5 ) * 3.4 ) * ( .50 + .42 * smoothstep( R + .6, R - 1.4, pr ) ), wv = smoothstep( 13., 2.5, pr ), h = sin( pr * 5.2 - uTm * 5.4 + pn * 3. ) + .6 * sin( pr * 3.1 - uTm * 3.9 + pn * 5. ); cov = max( cov, max( ba, .40 * smoothstep( 11., 3., pr ) * smoothstep( .40, .75, pn ) ) ); tb = max( tb, ba ); 
#ifndef W_SCR
 h *= .4;
#endif
 gW = normalize( gW + vec3( pu.x, 0., pu.y ) * h * .17 * wv ); } }
#endif
#ifdef W_SCR
 { vec2 l = ( ( texture2D( tWv, a0 * vec2( .20, .11 ), 2. ).rg * w0 + texture2D( tWv, a1 * vec2( .20, .11 ), 2. ).rg * w1 ) * 2. - 1. ) * .75 + ( ( texture2D( tWv, a0 * vec2( .66, .26 ) + .3, 2. ).rg * w0 + texture2D( tWv, a1 * vec2( .66, .26 ) + .3, 2. ).rg * w1 ) * 2. - 1. ) * .5; l *= ag * .8 * smoothstep( .0, .25, sh ); rN = normalize( mW - vec3( l.x * vP.x + l.y * vT.x, 0., l.x * vP.y + l.y * vT.y ) ); cau = mix( 1., .15, clamp( spd * .38 + tb, 0., 1. ) ); }
 // 泡: 薄い所は網目、濃い所はもこもこした塊。高さの模様で凹みを暗くし、傾きで日なたと日かげを付ける
 vec2 b0 = bsWarp( a0 ), b1 = bsWarp( a1 ); vec4 fa = FL2( tFm, b0, b1, vec2( .62, .30 ) ), ha = FL2( tFm, b0, b1, 2.1 ), ka = FL2( tFm, b0, b1, 5.3 ), m0 = FL2( tWv, b0, b1, vec2( .95, .62 ) ), m1 = FL2( tWv, a0, a1, vec2( .27, .19 ) );
 float lump = clamp( m0.b * .55 + m1.b * .75 - .15, 0., 1. ); { vec2 l = ( m0.rg * 2. - 1. ) * 2.0 + ( m1.rg * 2. - 1. ) * 1.4; fS = ( l.x * vP + l.y * vT ) * ( 1. - far * .7 ); }
 float pat = mix( fa.r * .34 + ha.g * .20 + ga.a * .28 + ka.g * .18, ha.r * .20 + ha.g * .18 + ka.g * .22 + lump * .46, smoothstep( .35, .8, cov ) ), foam = bsFoam( cov, pat, smoothstep( .6, 1., cov ) * .30 ); vec3 foamC = mix( vec3( .20, .235, .225 ), vec3( .60, .625, .62 ), clamp( lump * .95 + ka.g * .32 - .16, 0., 1. ) );
#else
 vec4 fa = FL2( tFm, a0, a1, vec2( .62, .34 ) ), ha = FL2( tFm, a0, a1, 1.9 ); float foam = bsFoam( cov, fa.r * .36 + ha.g * .30 + ga.a * .34, smoothstep( .6, 1., cov ) * .35 ); vec3 foamC = mix( vec3( .26, .29, .28 ), vec3( .60, .625, .62 ), clamp( ha.g * .7 + fa.b * .5 - .1, 0., 1. ) );
#endif
 foam = mix( foam, clamp( fo * pk * 1.05 - .10, 0., .82 ), smoothstep( 45., 190., gd ) );
 vec3 sig = vec3( .42, .340, .455 ) * ( 1. + .8 * tb * fo ), sca = mix( vec3( .0185, .0235, .0135 ), vec3( .12, .14, .125 ), clamp( fo * tb, 0., 1. ) * .7 ); float rb = clamp( .07 + .55 * tb + .22 * far + uRain * .25, 0., .75 ); sig = mix( sig, vec3( 1.5, 1.2, 1.5 ), uRain * .35 ); sca = mix( sca, vec3( .085, .080, .055 ), uRain * .5 ); float rgh = mix( .06, .20, far ) + .10 * tb, dpA = vE.w;
`;
/** 急な区間の泡を組み直す: 周りより急な落ち込みとその直後、岩の肩と下流の影だけを白くし、残りは底が透ける量まで下げる */
function rapidFoam(r, rocks) {
  const n = r.ns * r.nn, nn = r.nn, out = new Float32Array(n), sl = new Float32Array(n), jp = new Float32Array(n), W = 6; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let k = 0; k < n; k++) { x0 = Math.min(x0, r.x[k]); x1 = Math.max(x1, r.x[k]); z0 = Math.min(z0, r.z[k]); z1 = Math.max(z1, r.z[k]); }
  for (let i = 0; i < r.ns; i++) { const a = Math.max(0, i - 1), b = Math.min(r.ns - 1, i + 1), d = Math.max(0.05, r.s[b] - r.s[a]); for (let j = 0; j < nn; j++) sl[i * nn + j] = clamp((r.y[a * nn + j] - r.y[b * nn + j]) / d, 0, 3); }
  for (let j = 0; j < nn; j++) { let keep = 0; for (let i = 0; i < r.ns; i++) { let m = 0, c = 0; for (let q = Math.max(0, i - W); q <= Math.min(r.ns - 1, i + W); q++) { m += sl[q * nn + j]; c++; } const k = i * nn + j, v = clamp((sl[k] / (m / c + 0.03) - 1.05) / 1.0, 0, 1) * smooth(0.10, 0.35, sl[k]), ds = i ? r.s[i] - r.s[i - 1] : 0; keep = Math.max(v, keep * Math.exp(-ds / 1.1)); jp[k] = keep; } }
  const near = rocks.filter((w) => w[0] > x0 - 3 && w[0] < x1 + 3 && w[2] > z0 - 3 && w[2] < z1 + 3), G = new Map(); for (const w of near) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const k = (Math.floor(w[0] / 4) + a) * 1000 + Math.floor(w[2] / 4) + b; if (!G.has(k)) G.set(k, []); G.get(k).push(w); }
  for (let k = 0; k < n; k++) { const base = r.foam[k] / 255, st = smooth(0.55, 0.9, r.turb[k] / 255) * smooth(0.40, 0.60, base); if (st < 0.01) { out[k] = base; continue; } let rk = 0; const L = G.get(Math.floor(r.x[k] / 4) * 1000 + Math.floor(r.z[k] / 4)); if (L) { const v = Math.hypot(r.u[k], r.v[k]) || 1, ux = r.u[k] / v, uz = r.v[k] / v; for (const w of L) { const dy = r.y[k] - w[1], R = w[3]; if (Math.abs(dy) > R * 1.3) continue; const dx = r.x[k] - w[0], dz = r.z[k] - w[2], d = Math.hypot(dx, dz), a = dx * ux + dz * uz, l = Math.abs(dx * uz - dz * ux); rk = Math.max(rk, Math.exp(-Math.max(0, d - R * 0.9) / 0.35) * 0.95, a > 0 ? Math.exp(-a / (R * 2.4 + 0.4)) * Math.exp(-((l / (R * 0.9)) ** 2)) * 0.9 : 0); } }
    out[k] = base + (clamp(0.16 + 0.20 * smooth(0.62, 1, base) + 0.72 * Math.max(jp[k], rk) + 0.15 * jp[k] * rk, 0, 1) - base) * st; }
  return out;
}
function rivers(game, hy, U, root, tier) {
  const low = tier === 'low', scene = root, out = [], wm = low ? null : wetMat(U, [0.53, 0.54, 0.52]); out.wet = []; const big = hy.rivers.flatMap((r) => r.falls).filter((f) => f.h > 3)[0], fl = big ? `\n#define W_POOL vec4( ${[big.x + big.dx * 1.0, big.z + big.dz * 1.0, big.bottom, big.width].map((v) => v.toFixed(3)).join(', ')} )\n` : ''; hy.rivers.forEach((r, ri) => { const fo2 = r.fo2 ||= rapidFoam(r, game.data.world.waterRocks || []);
    const cs = low ? 2 : 1, cols = []; for (let j = 0; j < r.nn; j += cs) cols.push(j); if (cols.at(-1) !== r.nn - 1) cols.push(r.nn - 1); const rows = []; for (let i = 0; i < r.ns; i++) if (!low || i % 2 === 0 || r.brk.has(i) || r.brk.has(i - 1) || i === r.ns - 1) rows.push(i);
    const nc = cols.length, n = rows.length * nc, pos = new Float32Array(n * 3), S = new Float32Array(n * 2), T = new Int8Array(n * 4), L = new Float32Array(n * 4), E = new Float32Array(n * 4), WK = new Float32Array(n * 2); let k = 0;
    for (const i of rows) { const b = i * r.nn, e = b + r.nn - 1, w = Math.hypot(r.x[e] - r.x[b], r.z[e] - r.z[b]), ax = (r.x[e] - r.x[b]) / w, az = (r.z[e] - r.z[b]) / w; for (const j of cols) { const q = b + j, y = r.y[q]; pos.set([r.x[q], y, r.z[q]], k * 3); S.set([r.s[i] % 4096, (j / (r.nn - 1) - 0.5) * w], k * 2); T.set([Math.round(az * 127), Math.round(-ax * 127), 0, 0], k * 4); L.set([r.u[q] * az - r.v[q] * ax, r.u[q] * ax + r.v[q] * az, r.turb[q] / 255, fo2[q]], k * 4); E.set([r.shore[q] / 50, r.fade[q] / 255, r.sea[q] / 255, y - hy.H.at(r.x[q], r.z[q])], k * 4); WK.set([0.10 + 0.30 * r.turb[q] / 255, r.fade[q] / 255 * Math.min(1, Math.min(j, r.nn - 1 - j) / 1.5)], k * 2); k++; } }
    const ix = [], parts = [], CH = low ? 300 : 100; let s0 = r.s[0], st = 0, ra = 0; for (let a = 0; a < rows.length - 1; a++) { const i = rows[a]; if (!r.brk.has(i)) for (let c = 0; c < nc - 1; c++) { const p = a * nc + c, d = p + nc; if (Math.max(E[p * 4 + 3], E[p * 4 + 7], E[d * 4 + 3], E[d * 4 + 7]) < -0.35) continue; ix.push(p, p + 1, d, p + 1, d + 1, d); } if (r.s[i] - s0 > CH || a === rows.length - 2) { parts.push([st, ix.length - st, ra, a + 1]); ra = a + 1; st = ix.length; s0 = r.s[i]; } }
    const at = (a, m, nm) => new THREE.BufferAttribute(a, m, !!nm), P = at(pos, 3), g0 = new THREE.BufferGeometry(); g0.setAttribute('position', P); g0.setIndex(ix); g0.computeVertexNormals(); const N = g0.attributes.normal; let flip = 0; for (let i = 0; i < N.count; i += 7) flip += N.getY(i); if (flip < 0) { for (let i = 0; i < ix.length; i += 3) { const t = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = t; } g0.setIndex(ix); g0.computeVertexNormals(); }
    const mat = patch(new THREE.MeshStandardMaterial({ transparent: true, side: low ? THREE.FrontSide : THREE.DoubleSide, forceSinglePass: true, polygonOffset: true, polygonOffsetFactor: -1 - ri, polygonOffsetUnits: -2 - ri * 2 }), (s) => build(s, U, 'attribute vec2 aS; attribute vec4 aT, aL, aE; varying vec2 vS, vT; varying vec4 vL, vE; varying vec3 vNw, vW;' + (hy.sm ? waveGLSL(hy.sm) : '') + '\n', 'vec3 bsP = position; vS = aS; vT = normalize( aT.xy ); vL = aL; vE = aE; vNw = normal;' + (hy.sm ? ' if ( aE.z > 0. ) { vec4 a, b, w; bsSeaTap( position.xz, a, b ); bsP.y = mix( bsP.y, uSeaY + bsSea( position.xz, a, b, w ), aE.z ); }' : ''), 'normal', 'varying vec2 vS, vT; varying vec4 vL, vE; varying vec3 vNw;\n' + fl, RV, tier === 'low' ? true : tier === 'medium' ? null : false), 'bs_river_' + tier);
    // 遠い区間は縦横2つおきの粗い網にする（段の行は残す）
    const coarse = (a0, a1) => { const o = [], ok = (p) => E[p * 4 + 3] >= -0.35, brk = (a) => r.brk.has(rows[a]); let a = a0; while (a < a1) { if (brk(a)) { a++; continue; } let e = a + 1; if (e < a1 && !brk(e)) e++; for (let c = 0; c < nc - 1; c += 2) { const q = Math.min(2, nc - 1 - c), p = a * nc + c, d = e * nc + c, m = (a + 1) * nc + c; if (!(ok(p) || ok(p + q) || ok(d) || ok(d + q) || ok(m) || ok(m + 1) || ok(p + 1) || ok(d + 1))) continue; if (flip < 0) o.push(p + q, p, d, d + q, p + q, d); else o.push(p, p + q, d, p + q, d + q, d); } a = e; } return o; };
    for (const [a, c, r0, r1] of parts) { if (!c) continue; const g = new THREE.BufferGeometry(); g.setAttribute('position', P); g.setAttribute('normal', N.isBufferAttribute ? g0.attributes.normal : N); g.setAttribute('aS', S.at_ ||= at(S, 2)); g.setAttribute('aT', T.at_ ||= at(T, 4, true)); g.setAttribute('aL', L.at_ ||= at(L, 4)); g.setAttribute('aE', E.at_ ||= at(E, 4)); const id = ix.slice(a, a + c); g.setIndex(id); const b = new THREE.Box3(), v = new THREE.Vector3(); for (const i of id) b.expandByPoint(v.fromArray(pos, i * 3)); b.expandByScalar(0.6); g.boundingBox = b; g.boundingSphere = b.getBoundingSphere(new THREE.Sphere()); const far = low ? null : new THREE.BufferAttribute(new Uint32Array(coarse(r0, r1)), 1), fine = g.index; const m = new THREE.Mesh(g, mat); m.renderOrder = 5 + ri * 0.1; m.receiveShadow = true; m.name = 'river_' + r.id; m.matrixAutoUpdate = false; scene.add(m); out.push(m); m.userData.lod = far && [fine, far]; if (wm) { g.setAttribute('aK', WK.at_ ||= at(WK, 2)); const wg = new THREE.BufferGeometry(); for (const k in g.attributes) wg.setAttribute(k, g.attributes[k]); wg.setIndex(far); wg.boundingBox = b; wg.boundingSphere = g.boundingSphere; const e = new THREE.Mesh(wg, wm); e.renderOrder = 3.9; e.name = 'wet_' + r.id; e.matrixAutoUpdate = false; scene.add(e); out.wet.push(e); } }
  }); return out;
}
// ---------------------------------------------------------------- 水際の物の濡れ
// 水面を lift だけ持ち上げた膜を描き、その奥に見える物が水面から lift 以内の高さなら暗くする(乗算)。地面は terrain.js 側で濡れているので除く
function wetMat(U, col) {
  return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, toneMapped: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, uniforms: { tDep: U.tDep, tFm: U.tFm, tHt: U.tHt, uHm: U.uHm, uRes: U.uRes, uNF: U.uNF, uCol: { value: new THREE.Vector3(...col) } },
    vertexShader: 'attribute vec2 aK; varying vec3 vR, vK; varying float vZ; void main() { vec3 p = position; vK = vec3( p.y, aK ); p.y += aK.x; vR = p - cameraPosition; vec4 q = viewMatrix * vec4( p, 1. ); vZ = - q.z; gl_Position = projectionMatrix * q; }',
    fragmentShader: `uniform highp sampler2D tDep, tHt; uniform sampler2D tFm; uniform vec2 uRes, uNF, uHm; uniform vec3 uCol; varying vec3 vR, vK; varying float vZ;\n${GNDH}void main() { float d = texture2D( tDep, gl_FragCoord.xy / uRes ).r, zb = uNF.x * uNF.y / ( uNF.y - d * ( uNF.y - uNF.x ) ); if ( zb > 90. ) discard; vec3 P = cameraPosition + vR * ( zb / vZ ); float h = P.y - vK.x; if ( h > vK.y || h < -1. || max( abs( P.x ), abs( P.z ) ) > 511. ) discard; float ob = smoothstep( .05, .18, P.y - bsGnd( P.xz ) ); if ( ob < .01 ) discard; float n = texture2D( tFm, P.xz * .31 ).b * .6 + texture2D( tFm, vec2( P.x + P.z, P.y * 1.6 ) * .7 ).g * .4, w = smoothstep( vK.y * ( .45 + .55 * n ), vK.y * ( .05 + .45 * n ), h ) * vK.z * ob * smoothstep( 90., 60., zb ); gl_FragColor = vec4( mix( vec3( 1. ), uCol, w ), 1. ); }` });
}
// ---------------------------------------------------------------- 海
const SEAV = (m) => /* glsl */`varying vec4 vA, vB, vX; varying vec3 vNw, vW;` + waveGLSL(m);
const SEAF = (strip) => /* glsl */`
 float far = smoothstep( 20., 260., gd ), dep = vB.x, sd = vA.z, bch = vB.y; vec3 mW = normalize( vNw ); float fade = 1.; vec4 a = vA, b = vB, w1 = vX;
#ifdef W_SCR
 if ( gd < 180. ) { bsSeaTap( vW.xz, a, b ); bsSea( vW.xz, a, b, w1 ); }
#endif
 ${strip ? '' : 'if ( b.w < .5 && vW.z < 590. && abs( vW.x ) < 540. ) discard; if ( bch > .3 && dep < .10 && abs( vW.x ) < 499. ) discard;'}
 vec2 P = vW.xz; vec2 wd = vec2( -.35, -.94 ) * uTm; vec2 S1 = sl( P * .021 + wd * .011 ) + sl( P * .034 - vec2( wd.y, - wd.x ) * .006 + wd * .012 + .4 ), S2 = sl( P * .085 + wd * .035 ) + sl( P * .131 + wd * .03 + vec2( wd.y, - wd.x ) * .02 + .7 ), S3 = vec2( 0. );
#ifdef W_SCR
 S3 = sl( P * .39 + wd * .10 ) + sl( P * .61 - vec2( wd.y, - wd.x ) * .07 + wd * .09 );
#endif

 float calm = mix( .42, 1., a.y ), gust = .55 + .9 * texture2D( tFm, P * .0031 + wd * .0007 ).b; vec2 ws = ( S1 * .10 + S2 * .10 * ( 1. - far * .5 ) + S3 * .085 * ( 1. - far ) ) * calm * gust; ws *= smoothstep( -.05, .6, dep ) * .75 + .25; ws += bsRain( P, gd ); vec3 gW = normalize( mW * vec3( mix( 1., .5, far ), 1., mix( 1., .5, far ) ) + vec3( - ws.x, 0., - ws.y ) );
 rN = normalize( mW + vec3( - ( S1 * .10 + S2 * .07 ) * calm * gust, 0. ).xzy ); vec2 Pw = bsWarp( P + wd * .03 ); vec4 l0 = texture2D( tFm, Pw * .37 ), l1 = texture2D( tFm, Pw * 1.27 + .3 ), l2 = texture2D( tFm, P * .043 + uTm * .002 );
 float pp = w1.y, crest = w1.x * ( smoothstep( .90, 1., pp ) + exp( - pp * 4.2 ) ), trail = w1.x * exp( - pp * 1.7 ) * .62; float cov = max( crest * 1.15, trail );
 float surf = smoothstep( 16., 2., sd ) * bch * a.y; cov = max( cov, surf * ( .30 + .28 * l2.b ) ); float pu = w1.w; float rock = ( 1. - bch ) * a.y * smoothstep( 6.5, .4, sd ) * ( .30 + .85 * exp( - pu * 3.2 ) * smoothstep( .0, .05, pu ) ); cov = max( cov, rock ); cov = max( cov, smoothstep( 1.6, .1, sd ) * .34 );
#ifdef W_SCR
 { vec2 Q = vec2( P.x * .94 + P.y * .34, P.y * .94 - P.x * .34 ); float c1 = texture2D( tFm, Q * vec2( .034, .115 ) + wd * vec2( .010, .050 ) ).b, c2 = texture2D( tFm, P * .0125 + uTm * vec2( .0035, -.0021 ) ).b; cov = max( cov, smoothstep( .80, .93, c1 ) * smoothstep( .60, .80, c2 ) * a.y * .62 * smoothstep( 4., 7., dep ) * smoothstep( 260., 90., gd ) ); }
#endif
 float pat = l0.r * .60 + l1.r * .26 + l1.g * .14; float foam = bsFoam( clamp( cov * ( .62 + .6 * l2.b ), 0., 1. ), pat, smoothstep( .6, 1., cov ) * .6 ); foam *= mix( 1., .7, smoothstep( 60., 500., gd ) ); vec4 l3 = texture2D( tFm, Pw * 3.9 + .1 ); vec3 foamC = vec3( .66, .682, .692 ) * ( .46 + .36 * l1.g + .12 * l0.a + .26 * l3.g * ( 1. - far ) ); fS = ( vec2( l3.r - .4, l3.g - .6 ) * .55 + ( l1.rg - .5 ) * .6 ) * ( 1. - far );
 float tur = max( bch * smoothstep( 1.8, .2, dep ) * .85, b.z ), sh2 = smoothstep( 7., 1.5, dep ) ; vec3 sig = mix( vec3( .30, .125, .125 ), vec3( .75, .42, .55 ), tur ), sca = mix( mix( vec3( .0040, .020, .032 ), vec3( .011, .042, .042 ), sh2 ), vec3( .105, .125, .090 ), tur * .72 ); sca = mix( sca, vec3( .035, .050, .052 ), uRain * .5 ); sca *= 1. + 1.6 * smoothstep( .15, .8, w1.x ) * smoothstep( .75, 1., pp );
 cau = .38; float rgh = mix( .07, .26, smoothstep( 8., 420., gd ) ), dpA = dep + vW.y - uSeaY, rb = ${strip ? '.12' : 'clamp( mix( .22, 1., smoothstep( .10, .5, a.y ) ) * mix( .75, 1., far ) + uRain * .2, 0., 1. )'};
`;
function sea(game, hy, U, root, tier) {
  const m = hy.sm, low = tier === 'low', G = low ? 44 : tier === 'medium' ? 44 : 48, C0 = low ? 0.9 : 0.42, LV = low ? 8 : 10, pos = [], ix = [];
  // 入れ子の格子。外側の段は中央をくり抜き、外縁で粗い段の頂点へ寄せて隙間を消す
  const hole = G / 4; for (let l = 0; l < LV; l++) { const b = pos.length / 3; for (let j = 0; j <= G; j++) for (let i = 0; i <= G; i++) pos.push(i - G / 2, l, j - G / 2); for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) { if (l && i >= hole + 1 && i < G - hole - 1 && j >= hole + 1 && j < G - hole - 1) continue; const k = b + j * (G + 1) + i; if ((i + j) & 1) ix.push(k, k + G + 1, k + 1, k + 1, k + G + 1, k + G + 2); else ix.push(k, k + G + 1, k + G + 2, k, k + G + 2, k + 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(pos.length).fill(0).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setIndex(ix);
  const V = /* glsl */`float c = ${C0.toFixed(3)} * exp2( position.y ), hg = ${(G / 2).toFixed(1)}; vec2 o = floor( uCam.xz / ( c * 2. ) ) * c * 2.; vec2 gp = position.xz, ab = abs( o + gp * c - uCam.xz ) / c; float mk = clamp( ( max( ab.x, ab.y ) - hg * .70 ) / ( hg * .22 ), 0., 1. ); if ( position.y > ${(LV - 1.5).toFixed(1)} ) mk = 0.; vec2 sg = gp - 2. * floor( gp * .5 ); vec2 xz = o + ( gp - sg * mk ) * c; xz.y = max( xz.y, ${(m.z0 + 1).toFixed(1)} );
   vec4 A, B, X; bsSeaTap( xz, A, B ); float cl = c * ( 1. + mk ); A.y *= 1.; float hh = bsSea( xz, A, B, X ); float e = max( .35, cl * .5 ); vec4 A1, B1, X1; bsSeaTap( xz + vec2( e, 0. ), A1, B1 ); float hx = bsSea( xz + vec2( e, 0. ), A1, B1, X1 ); bsSeaTap( xz + vec2( 0., e ), A1, B1 ); float hz = bsSea( xz + vec2( 0., e ), A1, B1, X1 ); float kp = smoothstep( 14., 5., cl ); hh *= kp; vNw = normalize( vec3( ( hh - hx * kp ) / e, 1., ( hh - hz * kp ) / e ) ); vA = A; vB = B; vX = X; vec3 bsP = vec3( xz.x, uSeaY + hh, xz.y );`;
  const mat = patch(new THREE.MeshStandardMaterial({ transparent: true, side: low ? THREE.FrontSide : THREE.DoubleSide, forceSinglePass: true }), (s) => build(s, U, 'uniform vec3 uCam;\n' + SEAV(m), V, 'vNw', 'varying vec4 vA, vB, vX; varying vec3 vNw;\n' + waveGLSL(m), SEAF(false), low ? true : tier === 'medium' ? null : false), 'bs_sea_' + tier);
  const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.renderOrder = 4; mesh.receiveShadow = !low; mesh.name = 'sea'; root.add(mesh);
  // 波打ち際: 砂に沿った帯。濡れ砂と薄い水膜
  const sp = [], si = [], hm = hy.H, c = hm.cell > 1 ? 1 : 1, idx = new Map(), A = m.x0, Fd = hy.f; const put = (x, z) => { const k = x * 4096 + z; let q = idx.get(k); if (q == null) { q = sp.length / 3; sp.push(x, hm.at(x, z), z); idx.set(k, q); } return q; }; void A;
  for (let z = m.z0 + 4; z < 480; z += c) for (let x = -500; x < 500; x += c) { if (!hy._tap(x + 0.5, z + 0.5)) break; if (Fd[5] < 0.22 || Math.abs(Fd[2]) > 26) continue; const e = -Fd[4]; if (e > 1.05 || e < -0.42) continue; const p = put(x, z), q = put(x + 1, z), r = put(x, z + 1), t = put(x + 1, z + 1); si.push(p, r, q, q, r, t); }
  let strip = null; if (si.length) { const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3)); sg.setAttribute('normal', new THREE.Float32BufferAttribute(sp.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); sg.setIndex(si); sg.computeBoundingBox(); sg.boundingBox.expandByScalar(1); sg.boundingSphere = sg.boundingBox.getBoundingSphere(new THREE.Sphere());
    const F = SEAF(true).replace('vec2 P = vW.xz;', `vec2 P = vW.xz; float g = vG - uSeaY, hs = ( bsSea( P, a, b, w1 ) ), film = hs - g + ( texture2D( tFm, P * .45 ).b - .5 ) * .045 * step( - .3, - dep ), u = w1.w, rm = w1.z; dep = max( film, 0. );`) + /* glsl */`
     { float up = smoothstep( .34, .24, u ), lead = smoothstep( .055, .0, film ) * up, lc = l0.r * .38 + l1.r * .26 + l3.r * .20 + l2.b * .16; float fm = max( lead * 1.05, ( .16 + .40 * l2.b * l2.b ) * exp( - max( u - .28, 0. ) * 3. ) ) * smoothstep( .0, .012, film ); foam = max( foam * smoothstep( .0, .02, film ), bsFoam( clamp( fm, 0., 1. ), lc, smoothstep( .7, 1., fm ) * .7 ) * mix( .58, 1., clamp( lead, 0., 1. ) ) ); foam *= step( 0., film ); foamC *= 1.05; }
     float isW = smoothstep( .0, .012, film ), dry = clamp( ( u - .30 ) / .70, 0., 1. ), fresh = smoothstep( rm + .01, rm - .04, g ) * ( u > .28 ? 1. - .55 * dry : .45 ), damp = smoothstep( .62, .26, g + ( l2.b - .5 ) * .18 ) ; float wet = max( damp * .8, fresh ) ; dpA = film;`;
    const sm = patch(new THREE.MeshStandardMaterial({ transparent: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6 }), (s) => { build(s, U, 'uniform vec3 uCam; varying float vG;\n' + SEAV(m), `vec4 A, B, X; bsSeaTap( position.xz, A, B ); B.x = uSeaY - position.y; float hh = uSeaY + bsSea( position.xz, A, B, X ); vG = position.y; vA = A; vB = B; vX = X; float e = 1.; vec4 A1, B1, X1; bsSeaTap( position.xz + vec2( e, 0. ), A1, B1 ); float hx = uSeaY + bsSea( position.xz + vec2( e, 0. ), A1, B1, X1 ); bsSeaTap( position.xz + vec2( 0., e ), A1, B1 ); float hz = uSeaY + bsSea( position.xz + vec2( 0., e ), A1, B1, X1 ); vNw = normalize( vec3( hh - hx, 1., hh - hz ) ); if ( hh < position.y ) vNw = vec3( 0., 1., 0. ); vec3 bsP = vec3( position.x, max( position.y + .014 + .0012 * distance( uCam.xz, position.xz ), hh ), position.z );`, 'vNw', 'varying vec4 vA, vB, vX; varying vec3 vNw; varying float vG;\n' + waveGLSL(m), F, low ? true : tier === 'medium' ? null : false);
      s.fragmentShader = s.fragmentShader.replace('bsSeaTap( vW.xz, a, b ); bsSea( vW.xz, a, b, w1 );', 'bsSeaTap( vW.xz, a, b );').replace('W_L = (', `W_L = vec3( 0. ); vec3 wetL = rs * ( .02 + .55 * pow( 1. - max( Vw.y, 0. ), 5. ) ) * ( .25 + .75 * fresh ) * wet; W_L = (`).replace('wc = mix( texture2D( tScr, gl_FragCoord.xy / uRes ).rgb * wtK, wc, max( edge, foam * .8 ) );', 'vec3 dryC = texture2D( tScr, gl_FragCoord.xy / uRes ).rgb; vec3 sand = dryC * mix( vec3( 1. ), vec3( .50, .48, .47 ), wet ); { vec3 T4 = exp( - sig * dep * 2.4 ); wc = bsAerial( W_L, vFogRel ) + sand * T4 * ( 1. - W_F ) * ( 1. - foam ); } wc = mix( sand + W_WET, wc, isW );').replace('float open = 1. - foam;', 'float open = 1. - foam; W_WET = rs * ( .02 + .5 * pow( 1. - max( Vw.y, 0. ), 5. ) ) * ( .2 + .8 * fresh ) * wet;').replace('vec3 wetL = rs * ( .02 + .55 * pow( 1. - max( Vw.y, 0. ), 5. ) ) * ( .25 + .75 * fresh ) * wet;', '').replace('float W_F;', 'float W_F; vec3 W_WET;').replace('gl_FragColor.a = clamp( max( max( alow, W_F ), foam ) * edge * fade, 0., 1. );', 'gl_FragColor.rgb = mix( vec3( .02, .018, .014 ) * uDay, gl_FragColor.rgb, isW ); gl_FragColor.a = mix( wet * .42, max( max( alow * .6, W_F ), foam ), isW );'); }, 'bs_swash_' + tier);
    strip = new THREE.Mesh(sg, sm); strip.renderOrder = 4.5; strip.receiveShadow = !low; strip.name = 'swash'; root.add(strip); }
  let wet = null; if (!low) { const p = [], K = [], ix = [], C = 4, id = new Map(), put = (x, z) => { const k = x * 4096 + z; let q = id.get(k); if (q == null) { hy._tap(x, z); q = p.length / 3; p.push(x, m.level, z); K.push(0.4 + 0.6 * Fd[1], 1 - smooth(0.3, 0.55, Fd[5])); id.set(k, q); } return q; }; for (let z = Math.ceil(m.z0 / 4) * 4 + 4; z < 508; z += C) for (let x = -508; x < 508; x += C) { hy._tap(x + 2, z + 2); if (Math.abs(Fd[2]) > 12 || Fd[5] > 0.55) continue; const a = put(x, z), b = put(x + C, z), c = put(x, z + C), d = put(x + C, z + C); ix.push(a, c, b, b, c, d); }
    if (ix.length) { const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); wg.setAttribute('aK', new THREE.Float32BufferAttribute(K, 2)); wg.setIndex(ix); wet = new THREE.Mesh(wg, wetMat(U, [0.40, 0.43, 0.37])); wet.renderOrder = 3.9; wet.name = 'wet_sea'; root.add(wet); } }
  return { mesh, strip, wet };
}
// ---------------------------------------------------------------- 落水
const FALLF = /* glsl */`
 // vF = ( 横位置m, 落下時間, 岩肌を滑る度合, 落差 )。模様は落下時間で送るので、下ほど速く・長く伸びる
 vec3 mW = normalize( vNw ); if ( dot( mW, Vw ) < 0. ) mW = -mW; float hF = vF.w, u = vF.x, t = vF.y, sd = vF.z, ly = vU2, tall = smoothstep( 2., 8., hF ), tm = t - uTm;
 float wob = ( texture2D( tFm, vec2( u * .05 + ly * .3, uTm * .021 ) ).b - .5 ) * tall, uu = u + wob * .5 * t + ( texture2D( tFm, vec2( u * .29, tm * .7 ) ).b - .5 ) * ( hF > 3. ? .20 : .45 ) * t * tall;
 #define CL( o ) dot( vec3( texture2D( tFm, vec2( uu * .19 + ly * .37, ( tm + o ) * .95 ) ).a, texture2D( tFm, vec2( uu * .55 + ly * .61, ( tm + o ) * 2.1 + .3 ) ).a, texture2D( tFm, vec2( uu * .13 + ly * .43, ( tm + o ) * .45 ) ).b ), vec3( .36, .26, .40 ) )
 float D = CL( 0. ); vec4 a = texture2D( tFm, vec2( uu * .21 + ly * .37, tm * 1.05 ) ), b = texture2D( tFm, vec2( uu * .62 + ly * .61, tm * 2.3 + .3 ) ), c = texture2D( tFm, vec2( uu * 1.7, tm * 4.2 ) );
#ifdef W_SCR
 D = max( D, max( CL( .05 ) - .04, CL( .12 ) - .09 ) );
#endif
 D += ( c.g - .5 ) * .16; float rk = texture2D( tFm, vec2( u * .085 + .31, .37 + t * .06 ) ).b, down = smoothstep( .05, .42, t ), low = smoothstep( .45, 1.5, t ) * tall;
 float str = step( .5, ly ) * step( ly, 2.5 ), big = step( 3., hF ); float thr = mix( - .35, .30, down * ( .45 + .55 * tall ) ) + low * .05 - ( rk - .42 ) * .62 * mix( .4, 1., tall ) - sd * .12 + ly * .10; float al = smoothstep( thr, thr + .36, D );
 float eg = vEd + ( a.b - .5 ) * mix( .5, 1.9, down * tall ) + ( b.b - .5 ) * .6 - down * tall * .25; al *= smoothstep( .0, .55, eg ); al *= big > .5 ? 1. : ly > .5 ? smoothstep( .12, .4, t ) * .62 : 1.;
 if ( big > .5 ) { float tn = clamp( t / sqrt( 2. * hF / 9.81 + .1 ), 0., 1. ); vec4 s1 = texture2D( tFm, vec2( uu * .62 + ly * 3.7, tm * .62 ) ), s2 = texture2D( tFm, vec2( uu * 1.9 + ly * 5.1, tm * 1.7 ) );
  if ( ly > 2.5 ) { float r = length( vNw.xy ); vec2 mu = vec2( u, t ) * .5 + vNw.xy * .16 + vec2( ly, - uTm * .06 ); float mn = texture2D( tFm, mu ).b * .6 + texture2D( tFm, mu * 2.7 + .3 ).b * .4; al = clamp( 1. - r - ( mn - .5 ) * 1.1, 0., 1. ); al *= al * smoothstep( 1., .55, r ) * smoothstep( .25, .65, mn ) * sd * 1.3;
#ifndef W_SCR
   al *= .55; // 奥行きでぼかせない分、薄く重ねる
#endif
  }
  else if ( str > .5 ) { float ck = texture2D( tFm, vec2( uu * .33 + ly * 2.3, tm * 1.15 + ly ) ).b, fr = c.g * .5 + s2.r * .5, bk = s1.a * .40 + s2.a * .22 + ck * .38; al = smoothstep( .0, .40, vEd + ( fr - .5 ) * .36 * tn ) * smoothstep( mix( .20, .50, tn ), mix( .52, .80, tn ), bk + ( fr - .5 ) * .30 * tn ) * mix( .90, .74, tn ); 
#ifndef W_SCR
   al = max( al, smoothstep( .0, .5, vEd ) * smoothstep( .30, .62, bk + .10 ) * .62 );
#endif
  }
  
#ifdef W_SCR
  else al = smoothstep( .0, .6, eg ) * smoothstep( mix( .05, .40, tn ), mix( .55, .85, tn ), D ) * .72;
#else
  else { float fl = texture2D( tFm, vec2( uu * .11 + .7, tm * .55 ) ).b; al = smoothstep( .0, .7, eg ) * ( .50 + .42 * smoothstep( .22, .62, D * .6 + fl * .4 + tn * .10 ) ); } // 低画質は筋の本数が少ないので、幕そのものを濃くして岩が透けないようにする
#endif
  D = mix( D, s1.a * .6 + s2.a * .4, str ); }
 if ( al < .012 ) discard;
 float wh = clamp( smoothstep( .0, .42, D + down * .50 - ( 1. - down ) * .15 + sd * .18 ), 0., 1. ); vec2 ws = vec2( a.a - .5 + ( b.a - .5 ) * .8, b.a - .5 ) * .9; vec3 tg = normalize( cross( vec3( 0., 1., 0. ), mW ) + 1e-4 ); vec3 gW = normalize( mW + tg * ws.x + vec3( 0., ws.y * .5, 0. ) );
 fS = vec2( tg.x, tg.z ) * ws.x * 1.0; float foam = max( wh * .97, down * .8 ); vec3 foamC = vec3( 1.18, 1.08, .96 ) * ( .56 + .42 * smoothstep( .2, .75, D ) + .16 * c.g * b.a ); if ( big > .5 ) { float tn = clamp( t / sqrt( 2. * hF / 9.81 + .1 ), 0., 1. ); foam = ly > 2.5 ? 1. : str > .5 ? mix( .55, .98, smoothstep( .05, .5, tn ) ) : .62; foamC = ly > 2.5 ? vec3( .80, .84, .86 ) : foamC * vec3( .70, .78, .90 ) * ( str > .5 ? mix( .74, 1.02, smoothstep( .1, .9, tn ) ) * ( .62 + .55 * smoothstep( .25, .75, D ) ) : .50 ); if ( ly > 2.5 ) { gW = mW = vec3( 0., 1., 0. ); fS = vec2( 0. ); } }
 vec3 sig = vec3( 1.2, .7, .9 ), sca = vec3( .055, .075, .070 ); float rgh = .3, dpA = .25, fade = al, rb = .8;
`;
/** 大きな滝の筋: 岩肌から離れ方の違う丸い断面の帯を束ね、下ほど広がって砕ける。根元にしぶきの板を足す(描画は滝の幕と同じ1回) */
function strands(f, p, n, F, Q, ix, rg, tier) {
  const d = f.data, w = f.width, NS = tier === 'low' ? 7 : tier === 'medium' ? 12 : 17, st = tier === 'low' ? 4 : 2, C = tier === 'low' ? 3 : 5, TT = Math.sqrt(2 * f.h / 9.81 + 0.1), nx = f.dx, nz = f.dz, tx = -nz, tz = nx;
  const at = (k, u, c) => { const j = clamp((u / w + 0.5) * (f.m - 1), 0, f.m - 1.001), a = j | 0, t = j - a, o = (k * f.m + a) * 4 + c; return d[o] * (1 - t) + d[o + 4] * t; };
  for (let s = 0; s < NS; s++) { const lay = s % 3, u0 = ((s + 0.5 + rg.sym(0.45)) / NS - 0.5) * w * 0.92, wd = rg.range(0.45, 1.05) * (lay ? 1 : 1.35), dep = [0.10, 0.34, 0.62][lay] + rg.range(0, 0.18), ph = rg.range(0, 6.28), id = 1 + rg.range(0.02, 0.98), rows = []; for (let k = 0; k < f.n; k += st) rows.push(k); if (rows.at(-1) !== f.n - 1) rows.push(f.n - 1); rows.unshift(-2, -1); // 先頭の2行は落ち口の上流: 川面から切れ目なく折れて落ちる
    rows.forEach((kk, ri) => { const k = Math.max(0, kk), lip = kk < 0 ? (kk === -2 ? 1.5 : 0.45) : 0, t = k / (f.n - 1), u = u0 * (1 + 0.34 * t * t) + Math.sin(t * 5 + ph) * 0.16 * t, W = wd * (0.75 + 0.9 * t), of = dep * Math.min(1, t * 3.2) + 0.55 * t * t * (lay / 2), X = at(k, u, 0) - nx * lip, Y = at(k, u, 1) + (lip ? 0.05 : 0.03 * (1 - Math.min(1, t * 8))), Z = at(k, u, 2) - nz * lip, b = p.length / 3; for (let c = 0; c < C; c++) { const e = c / (C - 1) * 2 - 1, a = e * 1.25, sn = Math.sin(a), cs = Math.cos(a), ou = lip ? 0 : of + (cs - 0.3) * W * 0.26; p.push(X + tx * sn * W * 0.52 + nx * ou, Y + (lip ? (cs - 0.3) * 0.05 : 0), Z + tz * sn * W * 0.52 + nz * ou); n.push(tx * sn + nx * cs * (lip ? 0.3 : 1), lip ? 1 : 0.12, tz * sn + nz * cs * (lip ? 0.3 : 1)); F.push(u0 + e * W * 0.5, t * TT, at(k, u, 3), f.h); Q.push(kk === -2 ? 0 : (1 - Math.abs(e)) * 0.62, id); if (ri && c) { const q = b + c; ix.push(q - C - 1, q - 1, q, q - C - 1, q, q - C); } } }); }
  const NM = tier === 'low' ? 6 : 16, kb = f.n - 1; for (let s = 0; s < NM; s++) { const u = rg.sym(0.62) * w * 1.25, R = rg.range(1.2, 2.5), o = rg.range(0.4, 2.2), X = at(kb, clamp(u, -w / 2, w / 2), 0) + nx * o, Z = at(kb, clamp(u, -w / 2, w / 2), 2) + nz * o, b = p.length / 3, id = 3 + rg.range(0, 0.98); for (const [a, c] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { p.push(X, f.bottom + 0.25, Z); n.push(a, c, R); F.push(u, rg.range(0, 1), 0.52, f.h); Q.push(1, id); } ix.push(b, b + 1, b + 2, b, b + 2, b + 3); }
}
function falls(game, hy, U, root, tier) {
  const p = [], n = [], F = [], Q = [], ix = []; const list = [], rg = game.rng.stream('fallstrand'); for (const r of hy.rivers) for (const f of r.falls) { list.push(f); if (f.h > 3) strands(f, p, n, F, Q, ix, rg, tier); for (let ly = 0; ly < (tier === 'low' || f.h > 3 ? 1 : 2); ly++) { const b = p.length / 3, d = f.data; for (let k = 0; k < f.n; k++) for (let j = 0; j < f.m; j++) { const o = (k * f.m + j) * 4, t = k / (f.n - 1), w = f.width, u = (j / (f.m - 1) - 0.5) * w, off = ly * (0.05 + 0.16 * t); const at = (a, c) => (clamp(a, 0, f.n - 1) * f.m + clamp(c, 0, f.m - 1)) * 4, e = at(k, j + 1), g = at(k, j - 1), h = at(k + 1, j), i = at(k - 1, j), ax = d[e] - d[g], ay = d[e + 1] - d[g + 1], az = d[e + 2] - d[g + 2], bx = d[h] - d[i], by = d[h + 1] - d[i + 1], bz = d[h + 2] - d[i + 2]; let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l; if (nx * f.dx + nz * f.dz < 0) { nx = -nx; ny = -ny; nz = -nz; } p.push(d[o] + nx * off, d[o + 1] + ny * off * 0.3 + (k ? 0 : 0.0), d[o + 2] + nz * off); n.push(nx, ny, nz); F.push(u, t * Math.sqrt(2 * f.h / 9.81 + 0.1), d[o + 3], f.h); Q.push(Math.min(j, f.m - 1 - j) * w / (f.m - 1), ly); if (k && j) { const c = b + k * f.m + j; ix.push(c - f.m - 1, c - 1, c, c - f.m - 1, c, c - f.m); } } } }
  if (!ix.length) return null; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('aF', new THREE.Float32BufferAttribute(F, 4)); g.setAttribute('aQ', new THREE.Float32BufferAttribute(Q, 2)); g.setIndex(ix);
  const mat = patch(new THREE.MeshStandardMaterial({ transparent: true, side: THREE.DoubleSide, forceSinglePass: true, depthWrite: false }), (s) => { build(s, U, 'uniform float uTm; attribute vec4 aF; attribute vec2 aQ; varying vec4 vF; varying float vEd, vU2; varying vec3 vNw, vW;\n', 'vec3 bsP = position; vF = aF; vEd = aQ.x; vU2 = aQ.y; vNw = normal; if ( aQ.y > 2.5 ) { float ph = fract( uTm * .30 + aQ.y * 7.3 ), sz = normal.z * ( .55 + .75 * ph ); bsP += vec3( viewMatrix[ 0 ][ 0 ], viewMatrix[ 1 ][ 0 ], viewMatrix[ 2 ][ 0 ] ) * normal.x * sz + vec3( 0., normal.y * sz + ph * 1.7, 0. ); ' + (tier === 'low' ? 'vec3 tc = cameraPosition - bsP; bsP += tc * min( .5, 2.6 / max( length( tc ), .1 ) );' /* 奥行きのぼかしが無いので手前へ出し、岩や水面との境の直線を見せない */ : '') + ' vF.x = aQ.y * 9.; vF.y = aQ.y * 5. + ph * .4; vF.z = aF.z * smoothstep( 0., .2, ph ) * smoothstep( 1., .45, ph ); }', 'normal', 'varying vec4 vF; varying float vEd, vU2; varying vec3 vNw;\n', FALLF, tier === 'low' ? true : tier === 'medium' ? null : false); s.fragmentShader = s.fragmentShader.replace('if ( ! gl_FrontFacing ) { gW = -gW; mW = -mW; rN = -rN; }', '').replace('foam *= gl_FrontFacing ? 1. : .3;', '').replace('T3 = exp( - sig * ( min( path, 60. ) + dn * .8 ) );', 'T3 = vec3( .55, .68, .68 ); edge = 1.;').replace('else { T3 = vec3( 1. ); path = 0.; }', 'else { T3 = vec3( .55, .68, .68 ); }').replace('if ( ! gl_FrontFacing ) { F =', 'if ( false ) { F =').replace(/F \* \( 1\. - foam \) > \.03/, 'false'); }, 'bs_fall_' + tier);
  const m = new THREE.Mesh(g, mat); m.renderOrder = 7; m.receiveShadow = true; m.name = 'waterfall'; root.add(m); m.list = list; return m;
}
export function createAqua(game, D, hy) {
  const scene = game.scene, rng = game.rng.stream('aqua'), low0 = game.settings.quality === 'low', tex = waterTextures(rng, low0 ? 256 : 512), m = hy.sm; let root = null, tier = '';
  const T = (d) => { if (!d) return null; const t = new THREE.DataTexture(d, m.nx, m.nz, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; return t; };
  const U = { tWv: { value: tex.wave }, tFm: { value: tex.foam }, tScr: { value: null }, tDep: { value: null }, tRefl: { value: null }, uRM: { value: new THREE.Matrix4() }, uPM: { value: new THREE.Matrix4() }, uRL: { value: new THREE.Vector4() }, uRes: { value: new THREE.Vector2(1, 1) }, uNF: { value: new THREE.Vector2(0.1, 4200) }, uTm: { value: 0 }, uEnvK: { value: 1 }, uRain: { value: 0 }, uUnder: { value: 0 }, uDay: { value: 1 }, uCam: { value: new THREE.Vector3() }, tHt: { value: D.tH || null }, uHm: { value: new THREE.Vector2(hy.H.n || hy.H.size, hy.H.c || hy.H.cell) }, tS1: { value: T(hy.sa) }, tS2: { value: T(hy.sb) }, uPh: { value: new Float32Array(8) }, uSeaY: { value: m?.level ?? -3 } };
  const ph = new Float64Array(8), A = { U, hy, meshes: [], root: null, build(t) {
    if (t === tier) return; tier = t; if (root) { root.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.(); }); scene.remove(root); } root = A.root = new THREE.Group(); root.name = 'water_root'; A.rivers = rivers(game, hy, U, root, t); A.sea = m ? sea(game, hy, U, root, t) : null; A.falls = falls(game, hy, U, root, t); root.traverse((o) => o.layers.set(WATER_LAYER)); scene.add(root);
  }, frame(cam, rs) {
    const t = game.time.t; phases(t, ph); for (let i = 0; i < 8; i++) U.uPh.value[i] = ph[i]; U.uTm.value = t % 7200; U.uCam.value.copy(cam.position); U.uPM.value.copy(cam.projectionMatrix); U.uNF.value.set(cam.near, cam.far); U.uEnvK.value = 1 / (scene.environmentIntensity || 1); U.uRain.value = game.sky?.rain || 0; U.uDay.value = (game.sky?.lightIntensity ?? 1) * (game.sky?.daylight ?? 1); const c = cam.position;
    if (A.sea) { const v = (c.z > 60 || c.y > 24) && (c.z > 285 || -cam.matrixWorld.elements[10] > -Math.sin(Math.min(1.5, Math.atan(Math.tan(cam.fov * Math.PI / 360) * Math.hypot(1, cam.aspect))))); A.sea.mesh.visible = v; /* 北を向いている時は海を描かない */ if (A.sea.strip) A.sea.strip.visible = c.z > 220; if (A.sea.wet) A.sea.wet.visible = c.z > 280 && c.y < 60; } for (const w of A.rivers) { const l = w.userData.lod; if (l) { const i = l[w.geometry.boundingBox.distanceToPoint(c) > 60 ? 1 : 0]; if (w.geometry.index !== i) w.geometry.index = i; } } for (const w of A.rivers.wet) w.visible = w.geometry.boundingBox.distanceToPoint(c) < 45; U.tRefl.value = rs?.reflTex || null; U.uRL.value.set(rs?.reflLevel ?? 0, rs?.reflTex && rs.reflOK ? 1 : 0, 0, 0); if (rs?.reflMat) U.uRM.value.copy(rs.reflMat); } };
  A.build(TIER(game)); return A;
}
export const TIER = (game) => (['low', 'medium', 'high'].includes(game.settings.quality) ? game.settings.quality : 'high');

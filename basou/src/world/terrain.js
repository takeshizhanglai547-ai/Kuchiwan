// 地形: 高さ・地表・メッシュ(チャンクLODをインスタンス1描画/段)・外周の山なみ・衝突
import * as THREE from 'three';
import { splitB } from './build.js';
import { HeightGrid, smooth, clamp, SURF, SURF_API } from './geom.js';
/** 層: 0草 1草まじり土 2土 3砂利 4岩 5落ち葉 6舗装 7畑土 8コンクリ 9乾いた砂 10濡れた砂 11川原石 12層状の崖 13泥 14苔まじり林床 15石垣 */
export const GND = /* glsl */`
uniform mediump sampler2DArray tCol, tNrm; uniform sampler2D tNz;
#ifdef BS_LITE
vec4 bsTap( mediump sampler2DArray t, vec2 uv, float l, vec2 dx, vec2 dy, float k ) { return textureGrad( t, vec3( uv, l ), dx, dy ); }
#else
vec4 bsTap( mediump sampler2DArray t, vec2 uv, float l, vec2 dx, vec2 dy, float k ) { float q = k * 7., f = fract( q ), i = floor( q ); vec4 a = textureGrad( t, vec3( uv + sin( vec2( 3., 7. ) * i ), l ), dx, dy ), b = textureGrad( t, vec3( uv + sin( vec2( 3., 7. ) * ( i + 1. ) ), l ), dx, dy ); return mix( a, b, smoothstep( .35, .65, f + ( a.g - b.g ) * .5 ) ); }
#endif
`;
export async function groundTextures(game) {
  const lite = game.settings.quality !== 'high', S = lite ? 512 : 1024, L = 16, load = async (id, srgb) => {
    const t = await game.assets.texture(id, { linear: true }); const d = new Uint8Array(S * S * 4 * L); d.fill(128);
    if (t?.image) { const c = document.createElement('canvas'); c.width = S * 4; c.height = S; const x = c.getContext('2d', { willReadFrequently: true }), q = t.image.width / 4; x.imageSmoothingQuality = 'high'; for (let r = 0; r < 4; r++) { x.drawImage(t.image, 0, r * q, q * 4, q, 0, 0, S * 4, S); const p = x.getImageData(0, 0, S * 4, S).data, row = S * 4; for (let k = 0; k < 4; k++) for (let j = 0; j < S; j++) { const o = (j * S * 4 + k * S) * 4; d.set(p.subarray(o, o + row), ((r * 4 + k) * S * S + j * S) * 4); } } t.dispose(); }
    const a = new THREE.DataArrayTexture(d, S, S, L); a.format = THREE.RGBAFormat; a.type = THREE.UnsignedByteType; a.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; a.wrapS = a.wrapT = THREE.RepeatWrapping; a.minFilter = THREE.LinearMipmapLinearFilter; a.magFilter = THREE.LinearFilter; a.generateMipmaps = true; a.anisotropy = game.settings.quality === 'low' ? 2 : 8; a.needsUpdate = true; return a;
  };
  return { col: await load('tex_ground_col', true), nrm: await load('tex_ground_nrm', false) };
}
export const patch = (m, fn, key) => { m.onBeforeCompile = fn; m.customProgramCacheKey = () => key; return m; };
const VTX = `attribute vec4 aChunk; uniform highp sampler2D tH; uniform sampler2D tN; uniform vec2 uHm; varying vec3 vW; vec3 bsN( vec2 xz ) { vec3 n = texture2D( tN, ( ( xz + 512. ) / uHm.y + .5 ) / uHm.x ).xyz * 2. - 1.; return normalize( n ); }\n`;
const POS = `ivec2 ij = ivec2( aChunk.xy + position.xy * aChunk.z + .5 ); vec3 bsP = vec3( float( ij.x ) * uHm.y - 512., texelFetch( tH, ij, 0 ).r - position.z * 1.1 * uHm.y * aChunk.z, float( ij.y ) * uHm.y - 512. );`;
/** 地表色の計算。w0: 林床,岩,土,トラック / w1: 砂利,舗装,畑土,コンクリ / w2: 砂浜,磯,川原,田の泥（残りは草）。wt=水際の濡れ */
export const SPLAT = /* glsl */`
struct Gnd { vec3 c; vec2 n; float r; float h; vec3 v; };
// 岩の割れ目: 傾いた層理と互い違いの節理。x=割れ目 y=塊ごとの明るさ zw=塊ごとの面の傾き
vec4 bsCrack( vec2 p, vec2 nz, float s ) {
  p += ( nz - .5 ) * 1.9 * s; vec2 aa = fwidth( p ); float a1 = max( aa.x, aa.y ), v = p.y / ( 1.75 * s ) + p.x * .13 / s, r = floor( v ), h1 = fract( sin( r * 127.1 + 3.7 ) * 4375.85 ), wd = ( 1.3 + 1.9 * h1 ) * s, q = p.x / wd + h1 * 7.3 + p.y * ( h1 - .5 ) * .30 / s, c = floor( q ), h2 = fract( sin( r * 57.3 + c * 113.7 ) * 2463.46 ), h3 = fract( h2 * 57.31 );
  float dv = min( fract( v ), 1. - fract( v ) ) * 1.75 * s, dq = min( fract( q ), 1. - fract( q ) ) * wd, w = ( .022 + .058 * h2 ) * s, k = w / ( w + a1 );
  return vec4( max( smoothstep( w + a1, w * .5, dv ) * ( .45 + .55 * h1 ), smoothstep( w + a1, w * .5, dq ) ) * k, .87 + .26 * h2, vec2( h2 - .5, h3 - .5 ) * smoothstep( .9 * s, .15 * s, a1 ) );
}
void bsRock( inout Gnd g, inout float W, vec3 wp, vec3 N, float w, float l, float sc, vec3 tint, float ro, float moss ) {
  vec3 an = pow( abs( N ), vec3( 5. ) ); an /= an.x + an.y + an.z; vec3 q = wp / sc; vec4 c = vec4( 0. ), n = vec4( 0. ); vec3 nw = vec3( 0. ); vec3 qx = dFdx( q ), qy = dFdy( q );
  if ( an.x > .08 ) { vec2 u = vec2( q.z, - q.y ); vec4 a = textureGrad( tCol, vec3( u, l ), vec2( qx.z, - qx.y ), vec2( qy.z, - qy.y ) ), b = textureGrad( tNrm, vec3( u, l ), vec2( qx.z, - qx.y ), vec2( qy.z, - qy.y ) ); c += a * an.x; n += b * an.x; vec2 e = b.rg * 2. - 1.; nw += vec3( 0., - e.y, e.x ) * an.x; }
  if ( an.z > .08 ) { vec2 u = vec2( q.x, - q.y ) + .37; vec4 a = textureGrad( tCol, vec3( u, l ), vec2( qx.x, - qx.y ), vec2( qy.x, - qy.y ) ), b = textureGrad( tNrm, vec3( u, l ), vec2( qx.x, - qx.y ), vec2( qy.x, - qy.y ) ); c += a * an.z; n += b * an.z; vec2 e = b.rg * 2. - 1.; nw += vec3( e.x, - e.y, 0. ) * an.z; }
  if ( an.y > .08 ) { vec2 u = q.xz; float lt = l > 11.5 ? 4. : l; vec4 a = textureGrad( tCol, vec3( u, lt ), qx.xz, qy.xz ), b = textureGrad( tNrm, vec3( u, lt ), qx.xz, qy.xz ); c += a * an.y; n += b * an.y; vec2 e = b.rg * 2. - 1.; nw += vec3( e.x, 0., e.y ) * an.y; }
  c /= max( c.a, .01 ); vec4 m1 = texture2D( tNz, wp.xz / 47. + wp.y / 90. ), m2 = ( texture2D( tNz, vec2( wp.z, wp.y * 1.6 ) / 13. ) * an.x + texture2D( tNz, vec2( wp.x, wp.y * 1.6 ) / 13. + .37 ) * ( an.z + an.y ) ); /* 斜め45度の面でも引き伸びないよう、面ごとに取る */ c.rgb *= tint * ( .62 + .75 * m1.g ) * ( .75 + .5 * m2.r ); c.rgb = mix( c.rgb, c.rgb * vec3( 1.18, .98, .78 ), smoothstep( .5, .8, m2.b ) * .7 );
  float stv = smoothstep( .86, .62, N.y );
  #ifndef BS_LITE
  if ( stv > .01 ) { vec4 f = an.x > an.z ? bsCrack( wp.zy, m1.rg * .6 + m2.ba * .4, 1. ) : bsCrack( wp.xy + 11.3, m1.rg * .6 + m2.ba * .4, 1. ), e = an.x > an.z ? bsCrack( wp.zy + 5.1, m2.rg, .37 ) : bsCrack( wp.xy + 2.7, m2.rg, .37 ); vec3 tg = normalize( vec3( - N.z, 0., N.x ) + 1e-4 );
    c.rgb *= mix( 1., f.y * mix( 1., e.y, .55 ) * ( 1. - .78 * f.x ) * ( 1. - .5 * e.x ), stv ); nw += ( tg * ( f.z * .42 + e.z * .34 ) + vec3( 0., f.w * .38 + e.w * .30, 0. ) ) * stv; n.b *= 1. - .6 * f.x * stv; }
  #endif
  float ms = ( 1. - .34 * stv ) * moss * smoothstep( .40, .68, m1.b * .5 + m2.g * .25 + N.y * .42 + ( n.b - .5 ) * .25 ); c.rgb = mix( c.rgb, vec3( .060, .082, .022 ) * ( .5 + 1.6 * c.g ) , ms * .85 );
  float s = w * ( .22 + n.b ); s *= s; s *= s; g.c += c.rgb * s; g.v += nw * 1.25 * s; g.r += ro * s; g.h += n.b * s; W += s; }
Gnd bsGround3( vec3 wp, vec3 N, vec4 w0, vec4 w1, vec4 w2, float dist, float wet, float wt ) {
  vec4 nA = texture2D( tNz, wp.xz / 61. ), nB = texture2D( tNz, wp.xz / 337. + .2 ), nC = texture2D( tNz, wp.xz / 9. ), nD = texture2D( tNz, wp.xz / 2.3 );
  float wg = max( 0., 1. - dot( w0, vec4( 1. ) ) - dot( w1, vec4( 1. ) ) - dot( w2, vec4( 1. ) ) ); float k = fract( nC.r * .8 + nA.g );
  vec2 uv = wp.xz / 2.1; vec2 dx = dFdx( uv ), dy = dFdy( uv ); Gnd g; g.c = vec3( 0. ); g.n = vec2( 0. ); g.r = 0.; g.h = 0.; g.v = vec3( 0. ); float W = 0.;
  float dry = smoothstep( .45, .8, nB.r * .6 + nA.r * .5 );
  #define LAY( w, l, sc, tint, ns, ro ) if ( ( w ) > .02 ) { vec4 a = bsTap( tCol, uv * ( sc ), l, dx * ( sc ), dy * ( sc ), k ), b = bsTap( tNrm, uv * ( sc ), l, dx * ( sc ), dy * ( sc ), k ); float q = ( w ) * ( .22 + b.b ); q *= q; q *= q; g.c += a.rgb * ( tint ) * q; g.n += ( b.rg * 2. - 1. ) * ns * q; g.r += ro * q; g.h += b.b * q; W += q; }
  vec3 gt = mix( vec3( .82, .90, .74 ), vec3( 1.22, 1.04, .80 ), dry ) * ( .62 + .74 * nA.b );
  float weed = smoothstep( .40, .74, nC.g * .5 + nA.r * .35 + nD.b * .18 );
  LAY( wg * ( 1. - weed ), 0., 1., gt, 1., .93 ) LAY( wg * weed, 1., .85, gt * vec3( 1.02, 1., .92 ), 1.1, .95 )
  float mo = smoothstep( .42, .66, nA.g * .5 + nC.b * .35 + nD.r * .15 ); LAY( w0.x * ( 1. - mo ), 5., 1.05, vec3( .80, .80, .76 ) * ( .6 + .7 * nA.b ), 1., .96 ) LAY( w0.x * mo, 14., .9, vec3( .74, .80, .66 ) * ( .6 + .7 * nA.b ), 1., .96 )
  LAY( w0.z, 2., 1., vec3( .98, .96, .92 ) * ( .7 + .5 * nC.r ), 1.1, .95 ) LAY( w0.w, 9., 1.1, vec3( .92, .84, .74 ) * ( .85 + .25 * nC.g ), 1., .95 )
  LAY( w1.x, 3., 1.5, vec3( .98, .96, .92 ) * ( .72 + .5 * nC.r ), 1.1, .9 ) LAY( w1.y, 6., .9, vec3( 1. ) * ( .78 + .4 * nC.r ), .8, .88 )
  vec3 ct = vec3( .86, .85, .81 ) * ( .74 + .42 * nC.r ); if ( w1.w > .02 ) { // コンクリ舗装: 5m角の目地・区画ごとの色・油と錆の染み・目地の草
    vec2 sp = wp.xz / 5., se = ( .5 - abs( fract( sp ) - .5 ) ) * 5.; float sd = min( se.x, se.y ), aa = fwidth( wp.x ) + fwidth( wp.z ), sh = fract( sin( dot( floor( sp ), vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ), jl = smoothstep( .022 + aa * .5, .006, sd ) * smoothstep( 70., 22., dist );
    ct *= .84 + .24 * sh; ct *= 1. - .30 * smoothstep( .62, .80, nC.a * .55 + nD.r * .45 ); ct = mix( ct, ct * vec3( 1.08, .82, .60 ), smoothstep( .68, .82, nD.b * .6 + nC.g * .4 ) * .5 ); ct *= 1. - .62 * jl; ct = mix( ct, vec3( .30, .38, .15 ), smoothstep( .10, .0, sd ) * smoothstep( .54, .70, nD.g * .7 + nC.b * .35 ) * smoothstep( 40., 15., dist ) * .8 ); }
  LAY( w1.z, 7., 1.1, vec3( 1. ) * ( .75 + .45 * nA.b ), 1.1, .97 ) LAY( w1.w, 8., .55, ct, .6, .86 )
  float dmp = smoothstep( .25, .75, wt + ( nC.g - .5 ) * .25 ); LAY( w2.x * ( 1. - dmp ), 9., .8, vec3( 1.02, 1., .97 ) * ( .84 + .3 * nC.r ), .8, .95 ) LAY( w2.x * dmp, 10., .6, vec3( 1.02, 1., .98 ) * ( .85 + .3 * nC.r ), 1., .80 )
  float big = smoothstep( .45, .62, nA.r * .6 + nC.r * .4 ); LAY( w2.z * ( 1. - big ), 11., 1.05, vec3( .95 ) * ( .72 + .5 * nC.g ), 1.35, .82 ) LAY( w2.z * big, 11., .52, vec3( .92, .92, .90 ) * ( .72 + .5 * nC.g ), 1.5, .82 )
  LAY( w2.w, 13., .9, vec3( 1. ) * ( .8 + .4 * nA.b ), 1.1, .72 )
  if ( w0.y > .02 ) bsRock( g, W, wp, N, w0.y, 4., 5.2, vec3( .92, .90, .84 ), .9, 1. );
  if ( w2.y > .02 ) bsRock( g, W, wp, N, w2.y, 12., 6.4, vec3( .98, .95, .88 ), .84, .0 );
  W = max( W, 1e-5 ); g.c /= W; g.n /= W; g.r /= W; g.h /= W; g.v /= W;
  g.c *= .80 + .40 * nB.g; float fade = smoothstep( 260., 60., dist ); g.n *= fade; g.v *= mix( .45, 1., fade );
  float hard = clamp( w1.y + w1.w + w0.z + w0.w + w1.x * .5, 0., 1. ), sk = smoothstep( .02, .85, wt ); g.c *= mix( vec3( 1. ), vec3( .50, .52, .55 ), sk * ( 1. - w2.x * .55 ) ); float stp = smoothstep( .85, .5, N.y ); g.r = mix( g.r, mix( mix( .34, .22, w2.x + w2.y ), .58, stp ), sk ); g.v *= 1. - .45 * stp * max( sk, w2.y ); g.r = max( g.r, .62 * stp * w2.y ); /* 濡れた崖は細かい照り返しを抑える */
  if ( wet > .01 ) { float pd = smoothstep( .56, .70, nA.r * .45 + nC.g * .55 - g.h * .10 ) * hard * wet * step( .9, N.y ); g.c *= mix( 1., .62, wet * .8 ); g.r = mix( g.r, .06, pd ); g.r = mix( g.r, g.r * .55, wet * ( 1. - pd ) ); g.n *= 1. - pd; g.c *= 1. - pd * .35; }
  return g;
}
Gnd bsGround( vec3 wp, vec3 N, vec4 w0, vec4 w1, float dist, float wet ) { return bsGround3( wp, N, w0, w1, vec4( 0. ), dist, wet, 0. ); }
`;
/** 谷・崖下・段差の陰り（周囲の平均の高さとの差, 2段） */
function occlusion(h, n, cell) {
  const out = new Uint8Array(n * n).fill(255), t = new Float32Array(n * n), b = new Float32Array(n * n); const acc = new Float32Array(n * n);
  for (const [r, k] of [[Math.max(1, Math.round(3 / cell)), 0.16], [Math.round(14 / cell), 0.035]]) { const w = 1 / (2 * r + 1); for (let j = 0; j < n; j++) { const o = j * n; let s = h[o] * r; for (let i = 0; i <= r; i++) s += h[o + Math.min(n - 1, i)]; for (let i = 0; i < n; i++) { t[o + i] = s * w; s += h[o + Math.min(n - 1, i + r + 1)] - h[o + Math.max(0, i - r)]; } } for (let i = 0; i < n; i++) { let s = t[i] * r; for (let j = 0; j <= r; j++) s += t[Math.min(n - 1, j) * n + i]; for (let j = 0; j < n; j++) { b[j * n + i] = s * w; s += t[Math.min(n - 1, j + r + 1) * n + i] - t[Math.max(0, j - r) * n + i]; } } for (let q = 0; q < n * n; q++) acc[q] += Math.max(0, b[q] - h[q]) * k; }
  for (let q = 0; q < n * n; q++) out[q] = 255 * Math.max(0.35, 1 - acc[q]); return out;
}
export async function createTerrain(game) {
  const W = game.data.world, scene = game.scene, D = {}; const [hb, sb] = await Promise.all([game.assets.arrayBuffer('heightmap'), game.assets.arrayBuffer('surface')]);
  const hm = W?.heightmap, H = hb && hm ? HeightGrid.fromU16(new Uint16Array(hb), hm.min, hm.max, hm.size, hm.cell) : new HeightGrid(); const SF = sb ? new Uint8Array(sb) : new Uint8Array(1024 * 1024); D.H = H; D.SF = SF;
  D.surfId = (x, z) => { const i = Math.floor(x + 512), j = Math.floor(z + 512); return i < 0 || j < 0 || i > 1023 || j > 1023 ? SURF.forest : SF[j * 1024 + i]; };
  D.surfaceAt = (x, z) => SURF_API[D.surfId(x, z)];
  const tex = await groundTextures(game), N = H.n, HC = H.cell;
  const tH = new THREE.DataTexture(H.h, N, N, THREE.RedFormat, THREE.FloatType); tH.needsUpdate = true; D.tH = tH;
  const ao = occlusion(H.h, N, HC); const nd = new Uint8Array(N * N * 4), o = {}; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { H.normal(-512 + i * HC, -512 + j * HC, o, HC); const k = (j * N + i) * 4; nd[k] = (o.x * 0.5 + 0.5) * 255; nd[k + 1] = (o.y * 0.5 + 0.5) * 255; nd[k + 2] = (o.z * 0.5 + 0.5) * 255; nd[k + 3] = ao[j * N + i]; }
  const tN = new THREE.DataTexture(nd, N, N); tN.magFilter = THREE.LinearFilter; tN.minFilter = THREE.LinearMipmapLinearFilter; tN.generateMipmaps = true; tN.needsUpdate = true; D.tN = tN;
  // 重み図
  const w0 = new Uint8Array(1024 * 1024 * 4), w1 = new Uint8Array(1024 * 1024 * 4), w2 = new Uint8Array(1024 * 1024 * 4), WA = [w0, w1, w2], CH = new Int8Array(18).fill(-1); CH[SURF.forest] = 0; CH[SURF.rock] = 1; CH[SURF.dirt] = CH[SURF.yard] = CH[SURF.mud] = 2; CH[SURF.track] = 3; CH[SURF.gravel] = CH[SURF.ballast] = 4; CH[SURF.water] = CH[SURF.pebble] = 10; CH[SURF.sand] = 8; CH[SURF.wetrock] = 9; CH[SURF.paddy] = 11; CH[SURF.asphalt] = 5; CH[SURF.field] = 6; CH[SURF.concrete] = CH[SURF.floor] = 7;
  { const K = [1, 2, 1, 2, 4, 2, 1, 2, 1], OF = [-1025, -1024, -1023, -1, 0, 1, 1023, 1024, 1025]; for (let j = 1; j < 1023; j++) for (let i = 1; i < 1023; i++) { const k = j * 1024 + i, c = SF[k]; if (c === SF[k - 1025] && c === SF[k + 1025] && c === SF[k - 1023] && c === SF[k + 1023]) { const q = CH[c]; if (q >= 0) WA[q >> 2][k * 4 + (q & 3)] = 255; continue; } for (let m = 0; m < 9; m++) { const q = CH[SF[k + OF[m]]]; if (q >= 0) { const a = WA[q >> 2], p = k * 4 + (q & 3); a[p] = Math.min(255, a[p] + K[m] * 15.94); } } } }
  const wt = (d) => { const t = new THREE.DataTexture(d, 1024, 1024); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t; }; D.tW0 = wt(w0); D.tW1 = wt(w1); D.tW2 = wt(w2);
  // 用水路の抜き穴: 中心線からの距離
  const dt = new Uint8Array(1024 * 1024).fill(255); for (const L of W?.ditches || []) for (let i = 0; i < L.length - 1; i++) { const a = L[i], b = L[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz; for (let z = Math.floor(Math.min(a[1], b[1]) - 3); z <= Math.max(a[1], b[1]) + 3; z++) for (let x = Math.floor(Math.min(a[0], b[0]) - 3); x <= Math.max(a[0], b[0]) + 3; x++) { const px = x + 0.5 - a[0], pz = z + 0.5 - a[1], t0 = (px * dx + pz * dz) / l2, t = clamp(t0, 0, 1), d = Math.hypot(px - dx * t, pz - dz * t) + ((i === 0 && t0 < 0) || (i === L.length - 2 && t0 > 1) ? 0.4 : 0), k = (z + 512) * 1024 + x + 512; dt[k] = Math.min(dt[k], d / 3 * 255); } }
  // 水際の濡れ: 川は水面との高低差、海は汀線からの高さ
  const dw = new Uint8Array(1024 * 1024 * 2); for (let k = 0; k < 1024 * 1024; k++) dw[k * 2] = dt[k]; const wetAt = (x, z, y, d, m) => { const i = Math.floor(x + 512), j = Math.floor(z + 512); if (i < 0 || j < 0 || i > 1023 || j > 1023) return; const v = 255 * (1 - smooth(m * 0.25, m, H.at(i - 511.5, j - 511.5) - y + d)), k = (j * 1024 + i) * 2 + 1; if (v > dw[k]) dw[k] = v; };
  for (const R of W?.rivers || []) for (let i = 0; i < R.pts.length - 1; i++) { const a = R.pts[i], b = R.pts[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l, w = a[3] + 4; for (let t = 0; t < l; t += 0.8) for (let o = -w; o <= w; o += 0.8) wetAt(a[0] + nx * o + (b[0] - a[0]) * t / l, a[1] + nz * o + (b[1] - a[1]) * t / l, a[2], 0, 0.42); }
  if (W?.sea) for (let j = 780; j < 1024; j++) for (let i = 0; i < 1024; i++) { const s = SF[j * 1024 + i]; if (s === SURF.concrete) continue; const y = H.at(i - 511.5, j - 511.5); if (y < W.sea.level + 1.6) wetAt(i - 511.5, j - 511.5, W.sea.level, 0, s === SURF.sand || s === SURF.water ? 0.85 : 1.5); }
  const tD = new THREE.DataTexture(dw, 1024, 1024, THREE.RGFormat); tD.magFilter = tD.minFilter = THREE.LinearFilter; tD.unpackAlignment = 1; tD.needsUpdate = true;
  D.uni = { uHm: { value: new THREE.Vector2(N, HC) }, tH: { value: tH }, tN: { value: tN }, tCol: { value: tex.col }, tNrm: { value: tex.nrm }, tNz: { value: game.world.noise2 }, tW0: { value: D.tW0 }, tW1: { value: D.tW1 }, tW2: { value: D.tW2 }, tD: { value: tD } };
  const quality = game.settings.quality, lite = quality === 'low'; const FRAG = (far) => (s) => {
    Object.assign(s.uniforms, D.uni);
    s.vertexShader = (far ? 'varying vec3 vW;\n' : VTX) + s.vertexShader; if (!far) s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', POS + ' vec3 objectNormal = bsN( bsP.xz );').replace('#include <begin_vertex>', 'vec3 transformed = bsP; vW = bsP;'); else s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vW = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', (lite ? '#define BS_LITE\n' : '') + '#include <common>\n varying vec3 vW; uniform sampler2D tN, tW0, tW1, tW2, tD; uniform vec2 uHm; ' + GND + SPLAT)
      .replace('#include <map_fragment>', (far ? `vec3 gN = normalize( vNormal ); gN = normalize( ( vec4( gN, 0. ) * viewMatrix ).xyz ); float gao = 1., gwt = 0.; vec4 a0 = vec4( 1., 0., 0., 0. ), a1 = vec4( 0. ), a2 = vec4( 0. ); a0.y = smoothstep( .70, .56, gN.y + ( texture2D( tNz, vW.xz / 70. ).r - .5 ) * .2 ); a0.x = 1. - a0.y; { float cs = smoothstep( 9., 2., vW.y + 6. * ( texture2D( tNz, vW.xz / 60. ).g - .5 ) ) * step( 0., vW.z ); a2.y = cs; a0 *= 1. - cs; }`
        : `vec4 gt4 = texture2D( tN, ( ( vW.xz + 512. ) / uHm.y + .5 ) / uHm.x ); vec3 gN = normalize( gt4.xyz * 2. - 1. ); float gao = gt4.a; vec2 dwt = texture2D( tD, ( vW.xz + 512. ) / 1024. ).rg; if ( dwt.r < .118 ) discard; float gst = smoothstep( .72, .42, gN.y ); vec2 gjy = vec2( 0. ); if ( gst > .01 ) { float gx = gN.x * gN.x / max( 1e-4, gN.x * gN.x + gN.z * gN.z ); gjy = ( ( mix( texture2D( tNz, vec2( vW.x * .06, vW.y * .085 ) ), texture2D( tNz, vec2( vW.z * .06, vW.y * .085 ) ), gx ).rg - .5 ) * 5.5 + ( mix( texture2D( tNz, vec2( vW.x * .2, vW.y * .31 ) ), texture2D( tNz, vec2( vW.z * .2, vW.y * .31 ) ), gx ).ba - .5 ) * 2. ) * gst; } /* 崖では境目を高さ方向にも揺らし、縦の帯にしない */ float gwt = gst > .01 ? texture2D( tD, ( vW.xz + gjy + 512. ) / 1024. ).g : dwt.g; vec4 j1 = texture2D( tNz, vW.xz / 7. ), j2 = texture2D( tNz, vW.xz / 1.7 ); vec2 jw = ( j1.rg - .5 ) * 1.5 + ( j2.ba - .5 ) * .6; vec2 wu = ( vW.xz + jw + gjy + 512. ) / 1024.; vec4 a0 = texture2D( tW0, wu ), a1 = texture2D( tW1, wu ), a2 = texture2D( tW2, wu );
        { float ps = a2.z * smoothstep( .84, .70, gN.y + ( j1.b - .5 ) * .16 ); a2.z -= ps; a0.y += ps; } { float soft = 1. - clamp( dot( a1, vec4( 1. ) ) + a0.w + a2.x + a2.z + a2.w, 0., 1. ), rk = smoothstep( .74, .60, gN.y + ( j1.b - .5 ) * .22 + ( j2.r - .5 ) * .08 ) * soft; float cst = smoothstep( .0, .5, a2.y ); a0 = mix( a0, vec4( 0., 1., 0., 0. ), rk * ( 1. - cst ) ); float er = smoothstep( .84, .73, gN.y + ( j1.g - .5 ) * .16 ) * soft * ( 1. - rk ) * ( 1. - cst ) * .75; a0 = mix( a0, vec4( 0., 0., 1., 0. ), er * smoothstep( .4, .6, j1.a ) ); }`) + `
        float gd = length( vFogRel ); vec3 gwp = vW; ` + (far || quality !== 'high' ? '' : `if ( gd < 14. && gN.y > .8 && gwt < .5 ) { vec3 Vg = normalize( vFogRel ); float la = a1.w > .5 ? 8. : a1.y > .5 ? 6. : a1.x > .5 ? 3. : a2.z > .5 ? 11. : a0.x > .5 ? 5. : a1.z > .5 ? 7. : a0.z > .5 ? 2. : 0.; float ph = texture( tNrm, vec3( vW.xz / 2.1 * ( la > 10. ? 1.05 : la == 3. ? 1.5 : 1. ), la ) ).b; gwp.xz -= Vg.xz / max( .35, abs( Vg.y ) ) * ( .5 - ph ) * ( la == 6. || la == 8. ? .01 : .05 ) * smoothstep( 14., 7., gd ); }`) + ` Gnd gg = bsGround3( gwp, gN, a0, a1, a2, gd, uAtmo[4].x, gwt );
        float can = a0.x * ${far ? '1.' : 'smoothstep( 60., 240., gd )'}; if ( can > 0. ) { vec4 cn = texture2D( tNz, vW.xz / 34. ), cm = texture2D( tNz, vW.xz / 190. ); gg.c = mix( gg.c, mix( vec3( .030, .055, .020 ), vec3( .085, .125, .038 ), cn.b * .55 + cm.g * .6 ) * ( .6 + .7 * cn.a ), can ); gg.n += ( cn.gb - .5 ) * 2.6 * can; }
        diffuseColor.rgb = gg.c * mix( .72, 1., gao ); diffuseColor.rgb = mix( diffuseColor.rgb, bsNight( diffuseColor.rgb ), max( can,  smoothstep( .80, .97, diffuseColor.g / max( max( diffuseColor.r, diffuseColor.b ), 1e-3 ) ) ) );`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gg.r;').replace('#include <normal_fragment_maps>', 'vec3 gW = normalize( gN + vec3( gg.n.x, 0., gg.n.y ) * .9 + gg.v ); normal = normalize( ( viewMatrix * vec4( gW, 0. ) ).xyz );')
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= mix( .55, 1., smoothstep( .0, .55, gg.h ) ) * gao; reflectedLight.indirectSpecular *= ( .45 + .55 * max( uAtmo[4].x, smoothstep( .3, .9, gwt ) ) ) * gao;');
  };
  const mat = patch(new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 }), FRAG(false), 'bs_terrain'), dep = patch(new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }), (s) => { Object.assign(s.uniforms, { tH: D.uni.tH, tN: D.uni.tN, uHm: D.uni.uHm }); s.vertexShader = VTX + s.vertexShader.replace('#include <begin_vertex>', POS + ' vec3 transformed = bsP;'); }, 'bs_terrain_d'); mat.shadowSide = THREE.FrontSide;
  // チャンク
  const CC = 64 / HC, LOD = [1, 2, 4, 8, 16], meshes = [], cap = 256; for (const st of LOD) {
    const n = CC / st, p = [], ix = [], q = n + 1; for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) p.push(i, j, 0); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * q + i; ix.push(a, a + q, a + 1, a + 1, a + q, a + q + 1); }
    const edge = (f) => { for (let i = 0; i < n; i++) { const [a, b] = [f(i), f(i + 1)], k = p.length / 3; p.push(a[0], a[1], 0, b[0], b[1], 0, a[0], a[1], 1, b[0], b[1], 1); ix.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } }; edge((i) => [i, n]); edge((i) => [n - i, 0]); edge((i) => [n, n - i]); edge((i) => [0, i]);
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(p.map(() => 1), 3)); g.setIndex(ix); const at = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); at.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aChunk', at); g.instanceCount = 0;
    const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.receiveShadow = m.castShadow = true; m.customDepthMaterial = dep; m.name = 'terrain' + st; m.layers.enable(2); scene.add(m); meshes.push(m);
  }
  const ch = []; for (let j = 0; j < 16; j++) for (let i = 0; i < 16; i++) { let a = 1e9, b = -1e9; for (let z = 0; z <= CC; z++) for (let x = 0; x <= CC; x++) { const v = H.h[(j * CC + z) * N + i * CC + x]; a = Math.min(a, v); b = Math.max(b, v); } ch.push({ i, j, cx: -480 + i * 64, cz: -480 + j * 64, box: new THREE.Box3(new THREE.Vector3(-512 + i * 64, a - 3, -512 + j * 64), new THREE.Vector3(-448 + i * 64, b, -448 + j * 64)) }); }
  D.cull = (cam, fr, full) => { const c = [0, 0, 0, 0, 0], low = game.settings.quality === 'low', k = low ? 0.2 : game.settings.quality === 'medium' ? 0.6 : 1, nr = low && !game.renderSys?.midShadow ? 6 : low ? 34 : 50; for (const q of ch) { const dx = Math.max(0, Math.abs(cam.position.x - q.cx) - 32), dz = Math.max(0, Math.abs(cam.position.z - q.cz) - 32), d = Math.hypot(dx, dz, cam.position.y * 0.5); if (!full && d > nr && !fr.intersectsBox(q.box)) continue; const l = d < 45 * k ? 0 : d < 110 * k ? 1 : d < 230 * k ? 2 : d < 480 * k ? 3 : 4, a = meshes[l].geometry.attributes.aChunk; a.setXYZW(c[l]++, q.i * CC, q.j * CC, LOD[l], 0); } meshes.forEach((m, l) => { m.geometry.instanceCount = c[l]; m.visible = c[l] > 0; m.geometry.attributes.aChunk.needsUpdate = true; }); };
  // 外周の山なみ（data/outer.bin: 10m格子の侵食地形、中心原点）
  { const ob = await game.assets.arrayBuffer('outer'), oh = ob ? new Uint16Array(ob) : null, ON = oh ? oh[0] : 2, OC = oh ? oh[1] : 6000, OB = oh ? -oh[2] / 16 : 0, OS = oh ? oh[3] / 16 / 65535 : 0, half = (ON - 1) * OC / 2, raw = (i, j) => OB + oh[4 + clamp(j, 0, ON - 1) * ON + clamp(i, 0, ON - 1)] * OS;
    const om = (x, z) => { if (!oh) return 0; const a = clamp((x + half) / OC, 0, ON - 1.001), b = clamp((z + half) / OC, 0, ON - 1.001), i = a | 0, j = b | 0, u = a - i, v = b - j; return (raw(i, j) * (1 - u) + raw(i + 1, j) * u) * (1 - v) + (raw(i, j + 1) * (1 - u) + raw(i + 1, j + 1) * u) * v; };
    D.outer = (x, z) => { const d = Math.max(Math.abs(x), Math.abs(z)) - 512; if (d <= 0) return H.at(x, z); const cx = clamp(x, -512, 512), cz = clamp(z, -512, 512), y = om(x, z); let r = y + (H.at(cx, cz) - om(cx, cz)) * (1 - smooth(0, 70, d)); if (y < -3.2) r = Math.min(r, -3.3 - 0.05 * d); return r; };
    const st = quality === 'low' ? 4 : quality === 'medium' ? 2 : 1, near = quality === 'low' ? 60 : quality === 'medium' ? 40 : 20, p = [], ix = [], id = new Map(), R0 = 512;
    // 環ごとに格子を粗くする（継ぎ目は下向きのスカート）
    const ring = (r0, r1, cell) => { const n = Math.round(r1 * 2 / cell), k0 = p.length / 3, at = new Int32Array((n + 1) * (n + 1)).fill(-1), v = (i, j) => { const q = j * (n + 1) + i; if (at[q] < 0) { const x = -r1 + i * cell, z = -r1 + j * cell; at[q] = p.length / 3; p.push(x, D.outer(x, z), z); } return at[q]; }; void k0; void id; const ins = (i, j) => { const x = -r1 + (i + 0.5) * cell, z = -r1 + (j + 0.5) * cell; return Math.max(Math.abs(x), Math.abs(z)) < r0; }; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { if (ins(i, j)) continue; const a = v(i, j), b = v(i + 1, j), c = v(i, j + 1), d = v(i + 1, j + 1); if (p[a * 3 + 1] < -9 && p[b * 3 + 1] < -9 && p[c * 3 + 1] < -9 && p[d * 3 + 1] < -9 && r0 > 600) continue; ix.push(a, c, b, b, c, d); if (i === 0 || j === 0 || i === n - 1 || j === n - 1 || ins(i - 1, j) || ins(i + 1, j) || ins(i, j - 1) || ins(i, j + 1)) { const sk = (a, b) => { const k = p.length / 3; p.push(p[a * 3], p[a * 3 + 1] - cell * 0.9, p[a * 3 + 2], p[b * 3], p[b * 3 + 1] - cell * 0.9, p[b * 3 + 2]); ix.push(a, k, b, b, k, k + 1); }; if (j === 0 || ins(i, j - 1)) sk(b, a); if (j === n - 1 || ins(i, j + 1)) sk(c, d); if (i === 0 || ins(i - 1, j)) sk(a, c); if (i === n - 1 || ins(i + 1, j)) sk(d, b); } } };
    const c1 = 16 * (st > 1 ? st / 1.0 * (st === 4 ? 0.5 : 1) : 1), c2 = quality === 'high' ? 32 : 64; ring(R0, 1024, c1); ring(1024, 2560, c2); void near;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); { const na = g.attributes.normal, e = 14; for (let i = 0; i < na.count; i++) { const x = p[i * 3], z = p[i * 3 + 2], hx = D.outer(x + e, z) - D.outer(x - e, z), hz = D.outer(x, z + e) - D.outer(x, z - e), l = 1 / Math.hypot(hx, 2 * e, hz); na.setXYZ(i, -hx * l, 2 * e * l, -hz * l); } }
    const m = new THREE.Mesh(g, patch(new THREE.MeshStandardMaterial({ roughness: 1, side: THREE.DoubleSide }), FRAG(true), 'bs_outer')); m.frustumCulled = false; m.name = 'outer_mountains'; m.layers.enable(2); m.receiveShadow = false; D.outerMesh = m; scene.add(splitB(m, 600)); }
  // 衝突: Rapier heightfield（列優先: 行=z, 列=x）
  { const R = game.physics.R, a = new Float32Array(N * N); for (let x = 0; x < N; x++) for (let z = 0; z < N; z++) a[x * N + z] = H.h[z * N + x]; const c = game.physics.world.createCollider(R.ColliderDesc.heightfield(N - 1, N - 1, a, { x: 1024, y: 1, z: 1024 }).setFriction(0.9).setCollisionGroups(game.physics.G.WORLD)); game.physics.setData(c, { tag: 'terrain' }); D.collider = c; }
  return D;
}

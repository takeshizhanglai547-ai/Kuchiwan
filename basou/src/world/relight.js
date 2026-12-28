// 夜の灯りと光の筋。描き終えた画面の深度から位置と面の向きを復元し、近い灯り（街灯・提灯・自販機・前照灯・赤色灯）を
// 半分の解像度でまとめて計算する。灯りの数だけ材質を重くしないので、多数の灯りが周りの壁・道・人を染められる。
//   出力0: 面に届く光（rgb）＋奥行き  出力1: 空気が受けて光る分（灯りのにじみ＋太陽の光の筋）
import * as THREE from 'three';
const N = 28, FS = /* glsl */`
precision highp float; precision highp int; in vec2 vUv; layout(location=0) out vec4 o0; layout(location=1) out vec4 o1;
uniform sampler2D tDepth; uniform vec2 uRes, uProj, uNF, uSunUv; uniform mat3 uRot; uniform vec3 uCam, uShC; uniform vec4 uLP[ ${N} ], uLC[ ${N} ], uLD[ ${N} ]; uniform int uN; uniform float uAir, uSh;
vec2 sn( vec2 u ) { vec2 s = vec2( textureSize( tDepth, 0 ) ); return ( floor( u * s + .25 ) + .5 ) / s; } // 半解像度の画素中心は元の画素の境目。片側の画素の中心へそろえ、平らな面の縞を防ぐ
float vz( vec2 u ) { float d = texture( tDepth, u ).r; return uNF.x * uNF.y / ( uNF.y - d * ( uNF.y - uNF.x ) ); }
vec3 vp( vec2 u ) { u = sn( u ); float z = vz( u ); return vec3( ( u * 2. - 1. ) * uProj * z, - z ); }
void main() {
  vec2 c0 = sn( vUv ); float z0 = vz( c0 ), ign = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( .06711056, .00583715 ) ) ) ); vec3 E = vec3( 0. ), A = vec3( 0. );
  if ( uN > 0 ) {
    vec3 p = vec3( ( c0 * 2. - 1. ) * uProj * z0, - z0 ); vec2 px = 1. / uRes; vec3 r = vp( vUv + vec2( px.x, 0. ) ) - p, l = p - vp( vUv - vec2( px.x, 0. ) ), t = vp( vUv + vec2( 0., px.y ) ) - p, b = p - vp( vUv - vec2( 0., px.y ) );
    vec3 n = uRot * normalize( cross( abs( r.z ) < abs( l.z ) ? r : l, abs( t.z ) < abs( b.z ) ? t : b ) ), P = uRot * p, V = normalize( P ); float D = length( P ); P += uCam;
    for ( int i = 0; i < ${N}; i ++ ) { if ( i >= uN ) break; vec4 q = uLP[ i ], c = uLC[ i ], dr = uLD[ i ]; vec3 L = q.xyz - P; float d2 = dot( L, L ), R2 = q.w * q.w;
      if ( d2 < R2 && z0 < 160. ) { float d = sqrt( d2 ), w = 1. - d2 * d2 / ( R2 * R2 ), k = w * w / ( d2 + 1.8 ) * clamp( dot( n, L ) / d * .82 + .18, 0., 1. ); if ( dr.w < -2.5 ) k *= smoothstep( -2.5, -1.6, - dot( L, dr.xyz ) ); else if ( dr.w > -1. ) k *= smoothstep( dr.w, mix( dr.w, 1., .55 ), - dot( L, dr.xyz ) / d ); E += c.rgb * k; }
      if ( c.w > 0. ) { vec3 o = q.xyz - uCam; float tc = dot( o, V ), h = sqrt( max( dot( o, o ) - tc * tc, .02 ) ), s = ( atan( ( min( D, tc + 9. ) - tc ) / h ) - atan( - min( tc, 9. ) / h ) ) / h; if ( h < 9. && s > 0. ) { if ( dr.w > -1. ) { vec3 m = uCam + V * clamp( tc + 1.5, .3, D ) - q.xyz; s *= smoothstep( dr.w, mix( dr.w, 1., .6 ), dot( normalize( m ), dr.xyz ) ); } float fw = 1. - h / 9.; A += c.rgb * c.w * s * fw * fw; } } }
    A *= uAir; E *= 1.05 / ( 1. + max( E.r, max( E.g, E.b ) ) * 1.15 ); A /= 1. + max( A.r, max( A.g, A.b ) ) * 10.;
  }
  if ( uSh > .001 ) { // 太陽へ向かって遮る物を数える（空が見えている所だけが光を足す）
    vec2 st = ( uSunUv - vUv ) / 22.; float m = min( 1., .5 / max( length( st ) * 22., 1e-3 ) ); st *= m; vec2 u = vUv + st * ign; float s = 0., w = 0., k = 1.; for ( int i = 0; i < 22; i ++ ) { vec2 e = abs( u - .5 ); if ( max( e.x, e.y ) < .5 ) s += k * smoothstep( 600., 1600., vz( u ) ); w += k; k *= .955; u += st; }
    vec2 g = ( uSunUv - vUv ) * vec2( uProj.x / uProj.y, 1. ); A += uShC * uSh * s / w * ( .20 * exp( - dot( g, g ) * 1.6 ) + .55 * exp( - dot( g, g ) * 9. ) ) * mix( .35, 1., smoothstep( 4., 90., z0 ) ); }
  o0 = vec4( min( E, vec3( 60. ) ), z0 ); o1 = vec4( min( A, vec3( 60. ) ), 1. );
}`;
export function createRelight(game, pass) {
  const arr = () => Array.from({ length: N }, () => new THREE.Vector4(0, 0, 0, -2)), u = { tDepth: { value: null }, uRes: { value: new THREE.Vector2() }, uProj: { value: new THREE.Vector2() }, uNF: { value: new THREE.Vector2() }, uSunUv: { value: new THREE.Vector2() }, uRot: { value: new THREE.Matrix3() }, uCam: { value: new THREE.Vector3() }, uShC: { value: new THREE.Vector3() }, uLP: { value: arr() }, uLC: { value: arr() }, uLD: { value: arr() }, uN: { value: 0 }, uAir: { value: 0 }, uSh: { value: 0 } };
  const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: 'out vec2 vUv; void main(){ vUv = uv; gl_Position = vec4( position.xy, 0., 1. ); }', fragmentShader: FS, uniforms: u, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending });
  let rt = null, n = 0, tick = 0; const near = [], nc = new THREE.Vector3(1e9, 0, 0), sv = new THREE.Vector3(), fw = new THREE.Vector3();
  const add = (x, y, z, r, cr, cg, cb, air, dx = 0, dy = 0, dz = 0, cos = -2) => { if (n >= N) return; u.uLP.value[n].set(x, y, z, r); u.uLC.value[n].set(cr, cg, cb, air); u.uLD.value[n].set(dx, dy, dz, cos); n++; };
  const vis = (x, y, z, c, r) => { const dx = x - c.x, dy = y - c.y, dz = z - c.z; return dx * fw.x + dy * fw.y + dz * fw.z > -r && dx * dx + dy * dy + dz * dz < 19600; };
  // 街灯・提灯など(line.js)に、窓からもれる灯りを足した一覧。窓は建物の正面のすぐ外に置く
  let all = null; const lampList = () => { if (all) return all; const L = game.world?.lamps, W = game.data?.world; if (!L || !W) return null; all = L.filter((l) => !l.inside); let i = 0;
    for (const id in W.instances) if (/^(house_|shop_|store|station|clinic|koban|bathhouse|villa|banya|ja_market|pawn|school)/.test(id)) for (const q of W.instances[id]) { const z = W.sizes?.[id]; if (!z) continue; const shop = !/^(house|villa|banya)/.test(id), s = Math.sin(q[3]), k = Math.cos(q[3]), d = z[2] / 2 + 0.7, n = shop ? 1 : 2; for (let j = 0; j < n; j++) { if (!shop && (i++ * 7) % 5 === 0) continue; const o = n > 1 ? (j - 0.5) * z[0] * 0.5 : 0; all.push({ x: q[0] + s * d + k * o, y: q[1] + 1.75, z: q[2] + k * d - s * o, r: shop ? 3.4 : 2.2, s: shop ? 0.42 : 0.34, c: shop ? [1, 0.88, 0.70] : [1, 0.64, 0.32], win: true, nx: s, nz: k }); } }
    return all; };
  const A = {
    alloc(w, h) { rt?.dispose(); rt = null; if (w) { rt = new THREE.WebGLRenderTarget(w, h, { count: 2, depthBuffer: false, type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); rt.textures[0].minFilter = rt.textures[0].magFilter = THREE.NearestFilter; } },
    get tex() { return rt?.textures; }, get count() { return n; },
    /** 近い灯りを集める。車の灯りを先に、残りを街灯などで埋める */
    gather(cam) {
      n = 0; const sky = game.sky, c = cam.position, dark = 1 - (sky?.daylight ?? 1), t = game.time.t; cam.getWorldDirection(fw); const fog = (sky?.cur?.haze || 0) > 1 / 600 ? 1 : 0;
      for (const v of game.vehicles?.list || []) { if (n > N - 8) break; const o = v.object; if (!o || !v.def) continue; const p = o.position; if (v.sirenOn && vis(p.x, p.y, p.z, c, 14)) { const y = p.y + v.def.dims[1] + 0.25, a = t * 9.4 + (v.id | 0), day = 0.35 + 0.65 * dark; for (let k = 0; k < 2; k++) { const b = a + k * Math.PI; add(p.x, y, p.z, 14, 46 * day, 1.6 * day, 1.0 * day, 0.003 + 0.004 * fog, Math.sin(b) * 0.98, -0.2, Math.cos(b) * 0.98, 0.72); } add(p.x, y, p.z, 5, 7 * day, 0.25 * day, 0.15 * day, 0.004 + 0.004 * fog); }
        if (v.lights && v.def.style !== 'horse' && vis(p.x, p.y, p.z, c, 30)) { const s = Math.sin(v.heading), k = Math.cos(v.heading), l = v.def.dims[2] / 2; const own = v === game.player?.vehicle, e = own ? 0.001 : 1; /* 自車の面は api.beam が照らすので空気だけ */ add(p.x + s * l, p.y + 0.75, p.z + k * l, 32, 60 * e, 55 * e, 44 * e, 0.10 / e, s * 0.99, -0.13, k * 0.99, 0.80); } }
      const L = lampList(); if (L && sky?.lampOn) { if (tick++ % 10 === 0 || nc.distanceToSquared(c) > 64) { nc.copy(c); near.length = 0; for (const l of L) { if (l.inside) continue; l.q = (l.x - c.x) ** 2 + (l.z - c.z) ** 2; if (l.q < 19600) near.push(l); } near.sort((a, b) => a.q - b.q); }
        const g = 0.25 + 0.75 * dark; for (const l of near) { if (n >= N) break; if (!vis(l.x, l.y, l.z, c, l.r * 3)) continue; const f = l.fl ? 0.82 + 0.18 * Math.sin(t * 9 + l.x) * Math.sin(t * 13.7 + l.z) : 1, k = 15 * l.s * g * f, e = Math.min(1, (19600 - l.q) / 6000); add(l.x, l.y - 0.12, l.z, 7 + l.r * 1.9, l.c[0] * k * e, l.c[1] * k * e, l.c[2] * k * e, l.win ? 0.004 : 0.022 + 0.012 * fog, l.nx || 0, 0, l.nz || 0, l.win ? -3 : -2); } }
      const cap = game.settings.quality === 'high' ? N : 14; if (n > cap) n = cap; u.uN.value = n; u.uAir.value = 0.05 + Math.min(0.0025, sky?.cur?.haze || 0) * 4; return n; },
    frame(cam, depth, w, h, indoor) {
      if (!rt) return false; A.gather(cam); const sky = game.sky, el = (sky?.sunEl || 0) * 57.3, k = Math.max(0, Math.min(1, (el + 1.5) / 4)) * Math.max(0, Math.min(1, (34 - el) / 24)) * (sky?.cur?.sun ?? 1); let sh = 0;
      if (k > 0.01) { sv.copy(sky.sunDir); if (sv.dot(fw) > 0.15) { sv.multiplyScalar(500).add(cam.position).project(cam); u.uSunUv.value.set(sv.x * 0.5 + 0.5, sv.y * 0.5 + 0.5); const o = Math.max(Math.abs(sv.x), Math.abs(sv.y)); sh = k * Math.max(0, Math.min(1, (1.7 - o) / 0.7)) * (0.55 + 0.9 * (sky.mist || 0)); } const s = sky.sunColor; u.uShC.value.set(s.r, s.g, s.b).multiplyScalar(0.11); }
      u.uSh.value = sh; if (!n && sh < 0.002) return false; const ty = Math.tan(cam.fov * Math.PI / 360); u.tDepth.value = depth; u.uRes.value.set(w, h); u.uProj.value.set(ty * cam.aspect, ty); u.uNF.value.set(cam.near, cam.far); u.uRot.value.setFromMatrix4(cam.matrixWorld); u.uCam.value.copy(cam.position); void indoor; pass(m, rt); return true; },
  };
  return A;
}
// ぬれた路面: 平面反射を、舗装・土の道の水たまりとぬれた膜へ重ねる。水たまりの形は材質側と同じ模様から決める
const WG = /* glsl */`
precision highp float; in vec2 vUv; out vec4 o0; uniform highp sampler2D tDepth, tHt; uniform sampler2D tW0, tW1, tNz, tRefl; uniform mat4 uRM; uniform mat3 uRot; uniform vec3 uCam; uniform vec2 uRes, uProj, uNF, uHm; uniform vec4 uW;
float vz( vec2 u ) { float d = texture( tDepth, u ).r; return uNF.x * uNF.y / ( uNF.y - d * ( uNF.y - uNF.x ) ); }
vec3 vp( vec2 u ) { float z = vz( u ); return vec3( ( u * 2. - 1. ) * uProj * z, - z ); }
float gnd( vec2 p ) { vec2 q = clamp( ( p + 512. ) / uHm.y, vec2( 0. ), vec2( uHm.x - 1.001 ) ); ivec2 i = ivec2( q ); vec2 f = fract( q ); return mix( mix( texelFetch( tHt, i, 0 ).r, texelFetch( tHt, i + ivec2( 1, 0 ), 0 ).r, f.x ), mix( texelFetch( tHt, i + ivec2( 0, 1 ), 0 ).r, texelFetch( tHt, i + ivec2( 1, 1 ), 0 ).r, f.x ), f.y ); }
vec2 rain( vec2 p ) { vec2 o = vec2( 0. ), q = p * 2.4; for ( int i = 0; i < 2; i ++ ) { vec2 c = floor( q ), f = fract( q ) - .5; float h = fract( sin( dot( c, vec2( 127.1, 311.7 ) ) + float( i ) * 7. ) * 43758.5 ), t = fract( uW.z * 1.1 + h ), d = length( f ); o += normalize( f + 1e-3 ) * sin( ( d - t * .5 ) * 46. ) * smoothstep( .09, .0, abs( d - t * .5 ) ) * ( 1. - t ); q = q * 1.37 + 5.3; } return o; }
void main() {
  float z0 = vz( vUv ); if ( z0 > 140. ) discard; vec3 p = vec3( ( vUv * 2. - 1. ) * uProj * z0, - z0 ), rel = uRot * p, P = rel + uCam; if ( max( abs( P.x ), abs( P.z ) ) > 510. ) discard;
  vec2 px = 1. / uRes; vec3 r = vp( vUv + vec2( px.x, 0. ) ) - p, l = p - vp( vUv - vec2( px.x, 0. ) ), t = vp( vUv + vec2( 0., px.y ) ) - p, b = p - vp( vUv - vec2( 0., px.y ) ); vec3 n = uRot * normalize( cross( abs( r.z ) < abs( l.z ) ? r : l, abs( t.z ) < abs( b.z ) ? t : b ) ); if ( n.y < .93 ) discard;
  float up = P.y - gnd( P.xz ); vec2 q = ( P.xz + 512. ) / 1024.; vec4 a = texture( tW0, q ), c = texture( tW1, q ); float hd = clamp( c.y + c.w + a.z * .8 + a.w * .8 + c.x * .4, 0., 1. ) * smoothstep( .34, .20, abs( up ) ) * smoothstep( .93, .975, n.y ); if ( hd < .02 ) discard;
  vec4 nA = texture( tNz, P.xz / 41. ), nB = texture( tNz, P.xz / 5.3 ), nD = texture( tNz, P.xz / 1.9 ); float pd = smoothstep( .57, .67, nB.r * .35 + nA.b * .5 + ( nD.g - .5 ) * .08 + .085 ) * smoothstep( .1, .55, uW.x ) * smoothstep( .962, .992, n.y );
  vec3 V = - normalize( rel ); float F = .02 + .98 * pow( 1. - max( V.y, 0. ), 5. ); vec2 rp = uW.y > .02 ? rain( P.xz ) * uW.y * smoothstep( 30., 5., z0 ) : vec2( 0. );
  vec4 s = uRM * vec4( P.x, uW.w, P.z, 1. ); vec2 u = s.xy / s.w; float ok = smoothstep( 1.6, .5, abs( P.y - uW.w ) ) * step( 0., s.w ) * smoothstep( 0., .04, min( min( u.x, u.y ), min( 1. - u.x, 1. - u.y ) ) ); if ( ok < .01 ) discard;
  vec3 sharp = textureLod( tRefl, clamp( u + rp * .02, .003, .997 ), .4 ).rgb, soft = vec3( 0. ); for ( int i = 0; i < 5; i ++ ) soft += textureLod( tRefl, clamp( u + vec2( ( nD.r - .5 ) * .02, ( float( i ) - 1.6 ) * .022 ), .003, .997 ), 3.2 ).rgb * .2;
  float w = hd * ok * uW.x * smoothstep( 140., 90., z0 ), kp = clamp( F * 1.5 + .06, 0., 1. ) * pd, ks = F * .40 * ( 1. - pd ) * ( .6 + .8 * nB.r ); vec3 col = min( sharp, vec3( 30. ) ) * kp + min( soft, vec3( 12. ) ) * ks; o0 = vec4( col * w, ( 1. - ( kp * .95 + ks * .6 ) * w ) * ( 1. - .38 * w * ( 1. - .5 * F ) ) ); }`;
export function createWetGround(game) {
  let m = null, sc = null, oc = null; const u = { tDepth: { value: null }, tHt: { value: null }, tW0: { value: null }, tW1: { value: null }, tNz: { value: null }, tRefl: { value: null }, uRM: { value: new THREE.Matrix4() }, uRot: { value: new THREE.Matrix3() }, uCam: { value: new THREE.Vector3() }, uRes: { value: new THREE.Vector2() }, uProj: { value: new THREE.Vector2() }, uNF: { value: new THREE.Vector2() }, uHm: { value: new THREE.Vector2() }, uW: { value: new THREE.Vector4() } }, fw = new THREE.Vector3(); let lv = null;
  return {
    /** 近くに水面が無い時の反射面: カメラの前方6mの地面 */
    level(cam) { if (game.settings.quality === 'low' || ((game.sky?.wetness || 0) < 0.12 || !game.world?.ready)) { lv = null; return null; } cam.getWorldDirection(fw); const l = Math.hypot(fw.x, fw.z) || 1, y = game.world.heightAt(cam.position.x + fw.x / l * 6, cam.position.z + fw.z / l * 6) + 0.02; if (lv == null || Math.abs(y - lv) > 0.06) lv = lv == null || Math.abs(y - lv) > 1.5 ? y : lv + (y - lv) * 0.25; return lv < cam.position.y - 0.1 ? lv : null; },
    draw(R, rt, cam, S) {
      const wet = game.sky?.wetness || 0, D = game.world?.ground; if (wet < 0.12 || !S.reflOK || !D?.uni || cam.position.y - S.reflLevel > 40) return false;
      if (!m) { m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: 'out vec2 vUv; void main(){ vUv = uv; gl_Position = vec4( position.xy, 0., 1. ); }', fragmentShader: WG, uniforms: u, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.SrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }); sc = new THREE.Scene(); oc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m); q.frustumCulled = false; sc.add(q); }
      const ty = Math.tan(cam.fov * Math.PI / 360); u.tDepth.value = rt.depthTexture; u.tHt.value = D.tH; u.tW0.value = D.tW0; u.tW1.value = D.tW1; u.tNz.value = game.world.noise2; u.tRefl.value = S.reflTex; u.uRM.value.copy(S.reflMat); u.uRot.value.setFromMatrix4(cam.matrixWorld); u.uCam.value.copy(cam.position); u.uRes.value.set(rt.width, rt.height); u.uProj.value.set(ty * cam.aspect, ty); u.uNF.value.set(cam.near, cam.far); u.uHm.value.set(D.H.n, D.H.cell); u.uW.value.set(wet, game.sky.rain || 0, game.time.t % 3600, S.reflLevel);
      const ac = R.autoClear; R.autoClear = false; R.setRenderTarget(rt); R.render(sc, oc); R.autoClear = ac; return true; },
  };
}

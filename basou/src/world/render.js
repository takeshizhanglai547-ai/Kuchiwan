// 描画パイプライン。game.renderSys: 影(3段) → 反射 → 本描画(HDR+MSAA) → AO → ブルーム → トーン
import * as THREE from 'three';
import { NIGHT } from '../chars/material.js';
import { TONE } from './atmos.js';
import { WATER_LAYER } from './aqua.js';
import { createRelight, createWetGround } from './relight.js';
const TIERS = {
  low: { px: 1.0, maxPx: 1.25, msaa: 0, post: false, ao: false, refl: 0, sh: [1024, 1024, 512], ext: [12, 46, 170], every: [1, 3, 90] },
  medium: { px: 1, maxPx: 1.25, msaa: 2, post: true, ao: true, refl: 320, reflEvery: 2, sh: [1024, 1024, 1024], ext: [14, 55, 210], every: [1, 2, 60] },
  high: { px: 1, maxPx: 1.75, msaa: 4, post: true, ao: true, refl: 512, reflEvery: 1, sh: [2048, 2048, 2048], ext: [15, 62, 250], every: [1, 2, 45] },
};
const QVS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4( position.xy, 0., 1. ); }';
const AO_FS = /* glsl */`
precision highp float; varying vec2 vUv; uniform sampler2D tDepth; uniform mat4 uInv; uniform vec2 uRes, uProj; uniform float uNear, uFar;
vec2 sn( vec2 u ) { vec2 s = vec2( textureSize( tDepth, 0 ) ); return ( floor( u * s + .25 ) + .5 ) / s; } // 半解像度の画素中心は元の画素の境目。片側の画素の中心へそろえ、平らな面の縞を防ぐ
float vz( vec2 u ){ float d = texture2D( tDepth, u ).r; return uNear * uFar / ( uFar - d * ( uFar - uNear ) ); }
vec3 vp( vec2 u ){ u = sn( u ); float z = vz( u ); return vec3( ( u * 2. - 1. ) * uProj * z, - z ); }
void main(){
  vec2 c0 = sn( vUv ); float z0 = vz( c0 ); if ( z0 > 170. ) { gl_FragColor = vec4( 1., z0 * .002, 0., 1. ); return; } vec3 p = vec3( ( c0 * 2. - 1. ) * uProj * z0, - z0 ); vec2 px = 1. / uRes;
  vec3 r = vp( vUv + vec2( px.x, 0. ) ) - p, l = p - vp( vUv - vec2( px.x, 0. ) ), t = vp( vUv + vec2( 0., px.y ) ) - p, b = p - vp( vUv - vec2( 0., px.y ) );
  vec3 dx = abs( r.z ) < abs( l.z ) ? r : l, dy = abs( t.z ) < abs( b.z ) ? t : b; vec3 n = normalize( cross( dx, dy ) );
  float ph = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( .06711056, .00583715 ) ) ) ); float R = mix( .55, 2.2, smoothstep( 4., 60., z0 ) ), sr = min( R / ( z0 * uProj.y ) * .5, .16 ); float occ = 0.;
  for ( int i = 0; i < 9; i ++ ) { float a = ( float( i ) + ph ) * 2.39996, q = sqrt( ( float( i ) + .5 ) / 9. ); vec2 o = vec2( cos( a ) * uProj.y / uProj.x, sin( a ) ) * q * sr; vec3 v = vp( vUv + o ) - p; float d2 = dot( v, v ), vn = dot( v, n ) - .012 * z0 * .12 - .01; occ += max( 0., vn / sqrt( d2 + 1e-4 ) ) * smoothstep( 1., .25, d2 / ( R * R * 1.4 ) ); }
  float ao = clamp( 1. - occ / 9. * 2.7, 0., 1. ); gl_FragColor = vec4( mix( ao, 1., smoothstep( 90., 170., z0 ) ), z0 * .002, 0., 1. );
}`;
const BL_FS = /* glsl */`
precision highp float; varying vec2 vUv; uniform sampler2D tA; uniform vec2 uD; void main(){ vec2 c = texture2D( tA, vUv ).rg; float s = c.r * 1., w = 1.; for ( int i = -3; i <= 3; i ++ ) { if ( i == 0 ) continue; vec2 q = texture2D( tA, vUv + uD * float( i ) ).rg; float k = exp( - abs( q.g - c.g ) * 160. / ( c.g * 40. + .4 ) ) * ( 1. - abs( float( i ) ) * .2 ); s += q.r * k; w += k; } gl_FragColor = vec4( s / w, c.g, 0., 1. ); }`;
const DN_FS = /* glsl */`
precision highp float; varying vec2 vUv; uniform sampler2D tA; uniform vec2 uP; uniform float uThr, uEx; vec3 S( vec2 o ){ vec3 c = min( texture2D( tA, vUv + o * uP ).rgb, vec3( 400. ) ); if ( uThr > 0. ) { c *= uEx; float l = max( c.r, max( c.g, c.b ) ); c *= smoothstep( uThr, uThr * 2.6, l ); c = min( c, vec3( 14. ) ); c /= 1. + .12 * l; } return c; } void main(){ gl_FragColor = vec4( ( S( vec2( 0. ) ) * 4. + S( vec2( -1., -1. ) ) + S( vec2( 1., -1. ) ) + S( vec2( -1., 1. ) ) + S( vec2( 1., 1. ) ) ) / 8., 1. ); }`;
const UP_FS = /* glsl */`
precision highp float; varying vec2 vUv; uniform sampler2D tA, tB; uniform vec2 uP; void main(){ vec3 s = vec3( 0. ); vec2 p = uP; s += texture2D( tA, vUv + vec2( -p.x * 2., 0. ) ).rgb + texture2D( tA, vUv + vec2( p.x * 2., 0. ) ).rgb + texture2D( tA, vUv + vec2( 0., p.y * 2. ) ).rgb + texture2D( tA, vUv + vec2( 0., -p.y * 2. ) ).rgb; s += 2. * ( texture2D( tA, vUv + p ).rgb + texture2D( tA, vUv - p ).rgb + texture2D( tA, vUv + vec2( p.x, -p.y ) ).rgb + texture2D( tA, vUv + vec2( -p.x, p.y ) ).rgb ); gl_FragColor = vec4( s / 12. * .85 + texture2D( tB, vUv ).rgb, 1. ); }`;
const OUT_FS = /* glsl */`
precision highp float; varying vec2 vUv; uniform sampler2D tC, tAO, tB; uniform float uEx, uAO, uBloom, uRain, uSat; uniform vec2 uPx, uNF, uProj; uniform sampler2D tD; uniform vec4 uUW; uniform vec3 uUWc, uUWu; uniform float uT, uLi; uniform sampler2D tL0, tL1; uniform vec3 uAmb; uniform vec2 uLR; ${TONE}
void main(){
  vec2 V = vUv; if ( uUW.x > .5 ) V += vec2( sin( vUv.y * 22. + uT * 1.9 ), cos( vUv.x * 17. + uT * 1.5 ) ) * .0022;
  vec3 c = texture2D( tC, V ).rgb; if ( uUW.x > .5 ) { float d = texture2D( tD, V ).r, z = uNF.x * uNF.y / ( uNF.y - d * ( uNF.y - uNF.x ) ); vec2 r = ( V * 2. - 1. ) * uProj; float l = min( z * sqrt( 1. + dot( r, r ) ), 80. ); vec3 T = exp( - uUW.yzw * l ); vec3 rd = normalize( vec3( r, -1. ) ); float up = dot( rd, uUWu ); // 下ほど暗い青、上ほど明るい。水面からの光の帯がゆれる
    vec2 az = rd.xz - uUWu.xz * up; float an = atan( az.x, - az.y ) * 9., sh = sin( an + uT * .31 ) * sin( an * 1.7 - uT * .23 + 1.3 ) * sin( an * .6 + uT * .11 ); vec3 w = uUWc * mix( vec3( .20, .30, .42 ), vec3( 1.5, 1.35, 1.2 ), smoothstep( -.75, .95, up ) ) * ( 1. + .55 * sh * smoothstep( -.4, .5, up ) * smoothstep( 2., 14., l ) ); c = c * T + w * ( 1. - T ); }
  if ( uLi > .5 ) { float d = texture2D( tD, V ).r, z = uNF.x * uNF.y / ( uNF.y - d * ( uNF.y - uNF.x ) ); vec2 q = V * uLR - .5, f = fract( q ), o = ( floor( q ) + .5 ) / uLR; vec3 E = vec3( 0. ); float w = 1e-4; for ( int i = 0; i < 4; i ++ ) { vec2 a = vec2( float( i & 1 ), float( i >> 1 ) ); vec4 t = texture2D( tL0, o + a / uLR ); float k = mix( 1. - f.x, f.x, a.x ) * mix( 1. - f.y, f.y, a.y ) / ( .02 + abs( t.a - z ) / ( .02 * z + .05 ) ); E += t.rgb * k; w += k; }
    vec3 A = vec3( 0. ); for ( int i = 0; i < 8; i ++ ) { float an = float( i ) * 2.39996, r = sqrt( ( float( i ) + .5 ) / 8. ) * 4.5; A += texture2D( tL1, V + vec2( cos( an ), sin( an ) ) * r / uLR ).rgb; }
    vec3 al = c / uAmb; float aL = dot( al, vec3( .3, .59, .11 ) ) + 1e-4; al *= .38 / ( aL + .09 ) * mix( .5, 1., smoothstep( .0, .06, aL ) ); /* 月の当たる所と影の境で灯りの効きが飛ばないように、明るさの差をならした地色 */ c += min( al, vec3( .5 ) ) * E / w * .318 + A * .125; }
  c *= uEx; if ( uAO > 0. ) { float a = texture2D( tAO, vUv ).r; float l = dot( c, vec3( .3, .6, .1 ) ); a = mix( a, 1., smoothstep( .8, 3., l ) ); c *= mix( vec3( 1. ), mix( vec3( .05, .055, .06 ), vec3( 1. ), a ), uAO ); }
  c += texture2D( tB, vUv ).rgb * uBloom; c = bsTone( c );
  vec3 g = pow( c, vec3( 1. / 2.2 ) ); g = mix( g, g * g * ( 3. - 2. * g ), .12 ); float l = dot( g, vec3( .3, .59, .11 ) ); g = mix( vec3( l ), g, uSat ); g += mix( vec3( -.004, .002, .010 ), vec3( .010, .004, -.006 ), l ) ;
  vec2 q = vUv - .5; g *= 1. - dot( q, q ) * .28; float n = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( .06711056, .00583715 ) ) ) ); g += ( n - .5 ) / 255.; gl_FragColor = vec4( clamp( g, 0., 1. ), 1. );
}`;
const CH_HI = ['LOD0', 'HEAD', 'HAIR', 'LENS'], NONE = [];
export default (game) => {
  const R = game.renderer, lights = [], _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _m = new THREE.Matrix4(), size = new THREE.Vector2(), last = [new THREE.Vector3(1e9, 0, 0), new THREE.Vector3(1e9, 0, 0), new THREE.Vector3(1e9, 0, 0)];
  let T = TIERS.high, tier = '', scale = 1, hdr = null, ao = null, ao2 = null, mips = [], quad, qs, qc, M = {}, fn = 0, slow = 0, good = 0, indoor = 0, refl = null, rcam = null, plane = new THREE.Plane(), cp = new THREE.Vector4(), qv = new THREE.Vector4(), shadowDir = new THREE.Vector3(0, 1, 0), dirT = 9, w0 = 1280, h0 = 720, exposure = 0, pend = 0;
  const reflMat = new THREE.Matrix4(), camLast = new THREE.Vector3(1e9, 0, 0);
  const pass = (m, rt) => { quad.material = m; R.setRenderTarget(rt); R.render(qs, qc); };
  const mk = (fs, u) => new THREE.ShaderMaterial({ vertexShader: QVS, fragmentShader: fs, uniforms: u, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending });
  const reflDist = () => (game.world?.water?.reflDist ?? 0);
  const put = (o, v) => { if (o && o.visible !== v) { o.userData.lowV = o.visible; S._sw.push(o); o.visible = v; } };
  const person = (c) => { const m = c?.meshes; if (!m?.LOD1 || !m.LOD0?.visible) return; for (const k of CH_HI) put(m[k], false); m.LOD1.userData.lowCh = true; put(m.LOD1, true); };
  const S = {
    name: 'render', order: 900, draws: true, tier: 'high', reflMat, get reflTex() { return refl?.texture || null; }, reflLevel: 0, stats: {}, midShadow: false, _sw: [], _ground: null, _small: null,
    init() {
      game.renderSys = S; R.shadowMap.type = THREE.PCFShadowMap; R.shadowMap.autoUpdate = true; R.toneMapping = THREE.CustomToneMapping; game.camera.far = 4200; game.camera.updateProjectionMatrix();
      for (let i = 0; i < 3; i++) { const l = new THREE.DirectionalLight(0xffffff, i ? 0 : 1); l.castShadow = true; l.shadow.autoUpdate = false; l.shadow.bias = [-0.00012, -0.0003, -0.0008][i]; l.shadow.normalBias = [0.018, 0.06, 0.35][i]; l.shadow.radius = [2.2, 1.6, 1.3][i]; l.shadow.camera.near = 1; l.shadow.camera.far = 900; game.scene.add(l, l.target); lights.push(l); const sh = l.shadow, um = sh.updateMatrices; sh.updateMatrices = function (a, b) { um.call(sh, a, b); S._casters(i); }; } { const sm = R.shadowMap, rn = sm.render; sm.render = function (a, b, c) { rn.call(sm, a, b, c); if (S._sw.length) S._castersEnd(); }; } S.lights = lights;
      qs = new THREE.Scene(); qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); quad.frustumCulled = false; qs.add(quad);
      M.ao = mk(AO_FS, { tDepth: { value: null }, uRes: { value: new THREE.Vector2() }, uProj: { value: new THREE.Vector2() }, uNear: { value: 0.1 }, uFar: { value: 1000 } }); M.bl = mk(BL_FS, { tA: { value: null }, uD: { value: new THREE.Vector2() } });
      M.dn = mk(DN_FS, { tA: { value: null }, uP: { value: new THREE.Vector2() }, uThr: { value: 0 }, uEx: { value: 1 } }); M.up = mk(UP_FS, { tA: { value: null }, tB: { value: null }, uP: { value: new THREE.Vector2() } });
      M.out = mk(OUT_FS, { tC: { value: null }, tAO: { value: null }, tB: { value: null }, uEx: { value: 1 }, uAO: { value: 1 }, uBloom: { value: 0.05 }, uRain: { value: 0 }, uSat: { value: 1.06 }, uPx: { value: new THREE.Vector2() }, uNF: { value: new THREE.Vector2() }, uProj: { value: new THREE.Vector2() }, tD: { value: null }, uUW: { value: new THREE.Vector4() }, uUWc: { value: new THREE.Vector3() }, uUWu: { value: new THREE.Vector3(0, 1, 0) }, uT: { value: 0 }, uLi: { value: 0 }, tL0: { value: null }, tL1: { value: null }, uAmb: { value: new THREE.Vector3(1, 1, 1) }, uLR: { value: new THREE.Vector2(1, 1) } }); S.rl = createRelight(game, pass); S.wg = createWetGround(game);
      rcam = new THREE.PerspectiveCamera(); rcam.layers.set(2); S.setTier(game.settings.quality); S.resize(innerWidth, innerHeight);
    },
    setTier(q) {
      T = TIERS[q] || TIERS.high; tier = S.tier = TIERS[q] ? q : 'high'; lights.forEach((l, i) => { l.shadow.mapSize.set(T.sh[i], T.sh[i]); if (l.shadow.map) { l.shadow.map.dispose(); l.shadow.map = null; } const c = l.shadow.camera, e = T.ext[i]; c.left = c.bottom = -e; c.right = c.top = e; c.updateProjectionMatrix(); l.shadow.needsUpdate = true; last[i].x = 1e9; });
      refl?.dispose(); refl = null; if (T.refl) { refl = new THREE.WebGLRenderTarget(T.refl * 2, T.refl, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter }); /* 縮小版は、波立つ海で反射をぼかすのに使う */ } fn = 0; game.world?.onTier?.(tier); S._alloc();
    },
    resize(w, h) { w0 = w; h0 = h; const pr = Math.min(devicePixelRatio || 1, T.maxPx) * scale; R.setPixelRatio(pr); R.setSize(w, h, false); S._alloc(); },
    _alloc() {
      R.getDrawingBufferSize(size); const w = size.x, h = size.y; hdr?.dispose(); hdr?.depthTexture?.dispose(); ao?.dispose(); ao2?.dispose(); for (const m of mips) m.dispose(); hdr = ao = ao2 = null; mips = []; S.rl.alloc(T.post ? w >> 1 : 0, h >> 1); S.relit = T.post; if (!T.post) return;
      hdr = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: T.msaa, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); hdr.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
      const o = { depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, type: THREE.HalfFloatType }; if (T.ao) { ao = new THREE.WebGLRenderTarget(w >> 1, h >> 1, o); ao2 = new THREE.WebGLRenderTarget(w >> 1, h >> 1, o); }
      let a = w, b = h; for (let i = 0; i < 6; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); mips.push(new THREE.WebGLRenderTarget(a, b, o)); }
    },
    _shadows(real) {
      const sky = game.sky, cam = game.camera; if (!sky?.sunColor) return; dirT += real; const jumped = sky.jumped; sky.jumped = false;
      if (jumped || dirT > 0.6 || shadowDir.dot(sky.lightDir) < 0.999) { shadowDir.copy(sky.lightDir); dirT = 0; }
      lights[0].color.copy(sky.sunColor); lights[0].intensity = sky.lightIntensity; cam.getWorldDirection(_a); _a.y = 0; _a.normalize(); const on = sky.lightIntensity > 0.004; let full = false; S.midShadow = false; const low = tier === 'low', hold = low && !jumped && !pend && last[0].x < 1e8 && (fn % T.every[1] === 1 || fn % T.every[2] === 2); // 低画質は1フレームに影1枚まで
      const pn = jumped ? 0 : pend;
      for (let i = 0; i < 3; i++) {
        const l = lights[i], e = T.ext[i], tx = e * 2 / T.sh[i]; _b.copy(cam.position).addScaledVector(_a, e * [0.72, 0.6, 0.5][i]); const p = game.player?.pos; if (i === 0 && p && _c.copy(p).sub(cam.position).lengthSq() < 144) _b.copy(p).addScaledVector(_a, 3.5); if (game.world?.heightAt) _b.y = i === 0 && p ? _b.y : game.world.heightAt(_b.x, _b.z);
        const every = T.every[i], moved = last[i].distanceTo(_b); if (low && jumped && i && last[i].x < 1e8) { pend |= 1 << i; continue; } if (low && pn && last[i].x < 1e8) { if (i !== (pn & 2 ? 1 : 2)) continue; last[i].x = 2e8; pend &= ~(1 << i); } /* 時刻が飛んだ直後も1フレームに1枚ずつ描き直す */ const due = jumped || last[i].x > 1e8 || (i === 0 ? !hold : i === 1 ? fn % every === 1 : (fn % every === 2 && (moved > 6 || dirT < 0.1)) || moved > e * 0.22); if (!due || !on) continue;
        // 光源空間のテクセルに吸着
        _m.lookAt(shadowDir, _c.set(0, 0, 0), l.up); const q = _b.applyMatrix4(_m.clone().invert()); q.x = Math.round(q.x / tx) * tx; q.y = Math.round(q.y / tx) * tx; q.applyMatrix4(_m); last[i].copy(_b); if (i === 1) S.midShadow = true; l.target.position.copy(q); l.position.copy(q).addScaledVector(shadowDir, 420); l.target.updateMatrixWorld(); l.updateMatrixWorld(); l.shadow.needsUpdate = true; if (i === 2) full = true;
      }
      S.fullShadow = full;
    },
    /** 影の描画の直前(本描画の一覧は作成済み)に、人・車・動物を粗い形へ差し替える。i=影の段。建物と小物は inst.js の束が自分で替える。影の描画が終わると _castersEnd で戻す */
    _casters(i) {
      const sw = S._sw, low = tier === 'low'; if (!S._ground) { S._ground = game.scene.children.filter((o) => /^terrain\d+$/.test(o.name)); S._small = []; game.scene.traverse((o) => { if (o.castShadow && /^(structures|race_rails|batch props)/.test(o.name)) S._small.push(o); }); } for (const m of S._ground) m.castShadow = i === 1 ? !/^terrain(8|16)$/.test(m.name) : i === 2 && m.name !== 'terrain1'; if (low) for (const m of S._small) m.castShadow = i < 2; /* 低画質の遠い段(170m)は小物・構造物の影を描かない */ // 最も近い段(12〜15m)では地面の影を省く
      if (i < 1 && !low) return;
      for (const k in game.animals?.renderer?.sets || NONE) { const b = game.animals.renderer.sets[k], bird = b.cfg.bird; if (i === 2 || (bird && i > 0)) put(b.mesh, false); }
      person(game.player?.character); for (const n of game.npcs?.list || NONE) person(n.character);
      for (const v of game.vehicles?.list || NONE) if (v.lodN && !v.lodN.visible) { for (const n of v.fullN) put(n, false); put(v.lodN, true); }
      if (i === 2 && low) for (const m of sw) if (m.userData.lowCh) m.visible = false;
    },
    _castersEnd() { for (const o of S._sw) o.visible = o.userData.lowV; S._sw.length = 0; },
    _under(c) { const p = c.position, w = game.world, y = w?.waterHeightAt?.(p.x, p.z); if (y == null || p.y > y - 0.03) return null; const k = w.waterKindAt?.(p.x, p.z); return k === 'river' || k === 'sea' || k === 'pool' ? (k === 'sea' ? 'sea' : 'river') : null; },
    _reflect() {
      S.reflOK = false; const lv = game.world?.reflectLevel?.(game.camera.position) ?? S.wg?.level(game.camera); if (lv == null || !refl) return; S.reflOK = true; const rd = reflDist(), age = fn - (S.reflAt ?? -99); if (age < (rd > 8 && S.fullShadow ? 5 : rd > 25 ? 2 : T.reflEvery || 1) && S.reflLevel === lv && Math.abs((game.sky?.hour || 0) - (S.reflHour ?? -9)) < 0.05) return; /* 水が遠い時は、なるべく中段の影を描かないフレームに描く。経過で数えるので描かれないまま残らない */ S.reflLevel = lv; S.reflAt = fn; S.reflHour = game.sky?.hour || 0; const c = game.camera, y = c.position.y; if (y < lv + 0.05) { S.reflOK = false; return; }
      rcam.fov = c.fov; rcam.aspect = c.aspect; rcam.near = c.near; rcam.far = c.far; rcam.updateProjectionMatrix(); c.updateMatrixWorld();
      // 水平面での鏡映: カメラ行列をYだけ反転
      const e = c.matrixWorld.elements, k = rcam.matrixWorld.elements; for (let i = 0; i < 16; i++) k[i] = e[i]; k[1] = -e[1]; k[5] = -e[5]; k[9] = -e[9]; k[13] = 2 * lv - e[13]; for (const i of [4, 5, 6]) k[i] = -k[i]; // 右手系に戻す(上下反転)
      rcam.matrixAutoUpdate = false; rcam.matrixWorldAutoUpdate = false; rcam.matrixWorldInverse.copy(rcam.matrixWorld).invert();
      plane.set(_a.set(0, 1, 0), -(lv - 0.02)).applyMatrix4(rcam.matrixWorldInverse); cp.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant); const pm = rcam.projectionMatrix; qv.set((Math.sign(cp.x) + pm.elements[8]) / pm.elements[0], (Math.sign(cp.y) + pm.elements[9]) / pm.elements[5], -1, (1 + pm.elements[10]) / pm.elements[14]); cp.multiplyScalar(2 / cp.dot(qv)); pm.elements[2] = cp.x; pm.elements[6] = cp.y; pm.elements[10] = cp.z + 1; pm.elements[14] = cp.w; rcam.projectionMatrixInverse.copy(pm).invert();
      reflMat.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(rcam.projectionMatrix).multiply(rcam.matrixWorldInverse);
      const su = R.shadowMap.enabled ; const nu = lights.map((l) => l.shadow.needsUpdate); lights.forEach((l) => { l.shadow.needsUpdate = false; }); game.world.beforeReflect?.(true); game.sky.dome.position.copy(c.position); R.setRenderTarget(refl); R.clear(); R.render(game.scene, rcam); game.world.beforeReflect?.(false); lights.forEach((l, i) => { l.shadow.needsUpdate = nu[i]; }); void su;
    },
    _auto(real) { if (!game.settings.autoQuality || game.state !== 'play' || document.hidden) return; const f = game.time.fps; if (f < 38) slow += real; else slow = Math.max(0, slow - real * 0.5); if (f > 57) good += real; else good = 0;
      if (slow > 4) { slow = 0; good = 0; if (scale > 0.72) { scale *= 0.85; S.resize(w0, h0); } else if (tier !== 'low') { scale = 1; game.settings.quality = tier === 'high' ? 'medium' : 'low'; } } else if (good > 25 && scale < 1) { scale = Math.min(1, scale / 0.9); good = -60; S.resize(w0, h0); } },
    frame(alpha, real) {
      if (game.settings.quality !== tier) { S.setTier(game.settings.quality); S.resize(w0, h0); } S._auto(real); fn++;
      const cam = game.camera, sky = game.sky; cam.updateMatrixWorld(); S._shadows(real); game.world?.preRender?.(cam, S.fullShadow, fn);
      const ind = game.world?.isIndoors?.(cam.position) ? 1 : 0; indoor += (ind - indoor) * Math.min(1, real * 3); if (fn < 3 || camLast.distanceToSquared(cam.position) > 400) indoor = ind; camLast.copy(cam.position); const day = sky?.daylight ?? 1; exposure = (sky?.exposure ?? 0.4) * (1 + indoor * 1.05 * day);
      if (fn === 1 || fn % 240 === 0) game.scene.traverse((o) => { if (o.isLight) o.layers.enableAll(); }); // 反射と水面の描画でも同じ灯りを使う
      R.toneMappingExposure = exposure; NIGHT.value = sky?.night || 0; R.shadowMap.autoUpdate = true; S._reflect(); const aq = game.world?.water?.aqua; S.under = S._under(cam); if (aq) { aq.U.tScr.value = T.post ? hdr.texture : null; aq.U.tDep.value = T.post ? hdr.depthTexture : null; if (hdr) aq.U.uRes.value.set(hdr.width, hdr.height); }
      game.world?.postReflect?.();
      if (!T.post) { cam.layers.enable(WATER_LAYER); R.setRenderTarget(null); R.render(game.scene, cam); return; }
      R.setRenderTarget(hdr); R.clear(); cam.layers.disable(WATER_LAYER); R.render(game.scene, cam); let calls = R.info.render.calls, tris = R.info.render.triangles;
      S.wg.draw(R, hdr, cam, S); // ぬれた路面の映り込み
      // 2回目: 水面としぶき。1回目の色と深度（解決済みテクスチャ）を読みながら同じ多重標本バッファへ重ねる
      { const lay = cam.layers.mask, ac = R.autoClear, mu = game.scene.matrixWorldAutoUpdate; cam.layers.set(WATER_LAYER); R.autoClear = false; game.scene.matrixWorldAutoUpdate = false; R.render(game.scene, cam); cam.layers.mask = lay; R.autoClear = ac; game.scene.matrixWorldAutoUpdate = mu; calls = R.info.render.calls; tris = R.info.render.triangles; } // info は autoReset=false の累計なので足さない
      if (ao) { const u = M.ao.uniforms; u.tDepth.value = hdr.depthTexture; u.uRes.value.set(ao.width, ao.height); const ty = Math.tan(cam.fov * Math.PI / 360); u.uProj.value.set(ty * cam.aspect, ty); u.uNear.value = cam.near; u.uFar.value = cam.far; pass(M.ao, ao); M.bl.uniforms.tA.value = ao.texture; M.bl.uniforms.uD.value.set(1 / ao.width, 0); pass(M.bl, ao2); M.bl.uniforms.tA.value = ao2.texture; M.bl.uniforms.uD.value.set(0, 1 / ao.height); pass(M.bl, ao); }
      let src = hdr.texture, sw = hdr.width, sh = hdr.height; for (let i = 0; i < mips.length; i++) { M.dn.uniforms.tA.value = src; M.dn.uniforms.uP.value.set(1 / sw, 1 / sh); M.dn.uniforms.uThr.value = i ? 0 : 0.95; M.dn.uniforms.uEx.value = exposure; pass(M.dn, mips[i]); src = mips[i].texture; sw = mips[i].width; sh = mips[i].height; }
      if (!S.ups) S.ups = []; for (let i = mips.length - 2; i >= 0; i--) { const up = mips[i + 1]; let t = S.ups[i]; if (!t || t.width !== mips[i].width || t.height !== mips[i].height) { t?.dispose(); t = S.ups[i] = mips[i].clone(); } M.up.uniforms.tA.value = i === mips.length - 2 ? up.texture : S.ups[i + 1].texture; M.up.uniforms.tB.value = mips[i].texture; M.up.uniforms.uP.value.set(1 / up.width, 1 / up.height); pass(M.up, t); }
      const u = M.out.uniforms; { const li = !S.under && S.rl.frame(cam, hdr.depthTexture, hdr.width >> 1, hdr.height >> 1, indoor); u.uLi.value = li ? 1 : 0; if (li) { u.tL0.value = S.rl.tex[0]; u.tL1.value = S.rl.tex[1]; u.uLR.value.set(hdr.width >> 1, hdr.height >> 1); const a = Math.max(0.004, sky?.ambL || 1); u.uAmb.value.set(a * 0.82, a * 0.98, a * 1.3); } } u.tC.value = hdr.texture; u.tAO.value = ao?.texture || null; u.uAO.value = ao ? 0.85 : 0; u.tB.value = S.ups[0].texture; u.uEx.value = exposure; u.uBloom.value = 0.055 + 0.05 * (sky?.night || 0); u.uSat.value = 1.06; { const w = S.under, ty = Math.tan(cam.fov * Math.PI / 360); u.tD.value = hdr.depthTexture; u.uNF.value.set(cam.near, cam.far); u.uProj.value.set(ty * cam.aspect, ty); u.uT.value = game.time.t % 1000; const sea = w === 'sea'; if (w) { u.uUW.value.set(1, sea ? 0.30 : 0.75, sea ? 0.085 : 0.27, sea ? 0.075 : 0.36); const k = (sky?.daylight ?? 1) * (0.35 + 0.65 * (sky?.lightIntensity ?? 1)) + 0.004; u.uUWc.value.set((sea ? 0.045 : 0.13) * k, (sea ? 0.30 : 0.30) * k, (sea ? 0.40 : 0.20) * k); u.uUWu.value.set(0, 1, 0).transformDirection(cam.matrixWorldInverse); } else u.uUW.value.x = 0; } pass(M.out, null); R.info.render.calls = calls; R.info.render.triangles = tris;
    },
  };
  return S;
};

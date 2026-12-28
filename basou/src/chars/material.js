import * as THREE from 'three';
// 人物の材質。体(服・手)=humanMaterial / 頭(肌・目・歯)=HEAD / 髪カード=HAIR / 眼鏡レンズ=LENS。
// ORM の R=肌マスク。肌: 光の色ごとに法線をなまらせ、陰の境目を赤く柔らかく回す（皮下散乱の近似）
const SKIN = `
float gSkin = 0.0; float gEye = 0.0; float gThin = 0.0; vec3 gGeoN = vec3( 0.0, 0.0, 1.0 );
void RE_Direct_Human( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
  RE_Direct_Physical( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
  float nl = dot( geometryNormal, directLight.direction ); vec3 wr = vec3( 0.19, 0.11, 0.08 );
#ifdef BS_LOW
  vec3 n3 = vec3( nl );
#else
  vec3 n3 = mix( vec3( nl ), vec3( dot( gGeoN, directLight.direction ) ), vec3( 0.46, 0.27, 0.15 ) );
#endif
  vec3 add = saturate( ( n3 + wr ) / ( ( 1.0 + wr ) * ( 1.0 + wr ) ) ) - vec3( saturate( nl ) );
  reflectedLight.directDiffuse += gSkin * directLight.color * max( add, vec3( -0.35 ) ) * BRDF_Lambert( material.diffuseContribution );
  // 逆光: 産毛と薄い表皮が輪郭で光る。耳や小鼻は光が赤く透ける
  float bk = saturate( dot( - directLight.direction, geometryViewDir ) ); float gz = 1.0 - saturate( dot( geometryNormal, geometryViewDir ) ); gz *= gz;
  reflectedLight.directDiffuse += gSkin * directLight.color * RECIPROCAL_PI * ( gz * gz * ( 0.10 + 0.75 * bk ) * saturate( nl * 1.5 + 0.35 ) * vec3( 0.62, 0.50, 0.40 ) + gThin * ( 0.25 + bk ) * saturate( 0.25 - nl ) * vec3( 0.75, 0.16, 0.07 ) );
}
#undef RE_Direct
#define RE_Direct RE_Direct_Human
`;
/** 夜だけ人物に足す弱い光(render.js が毎フレーム入れる)。月明かりと町の灯りの回り込み=顔の表情が読める程度。景色の暗さは変えない */
export const NIGHT = { value: 0 };
const FILL_P = '\nuniform float uNightF;\n', FILL = (skin) => `
        { float nv = saturate( dot( normal, geometryViewDir ) ), upv = 0.5 + 0.5 * dot( normal, normalize( vec3( 0.25, 0.75, 0.6 ) ) ), rim = pow( 1.0 - nv, 3.5 ); reflectedLight.indirectDiffuse += uNightF * diffuseColor.rgb * ( vec3( 0.040, 0.046, 0.062 ) * ( 0.25 + 0.75 * upv ) * ( 0.35 + 0.65 * nv ) * mix( 0.35, 1.0, ${skin} ) + vec3( 0.045, 0.060, 0.095 ) * rim * upv ); }`;
const NFB = THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0');
const share = (m) => { m.userData.shared = true; for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap']) if (m[k]) { m[k].userData.shared = true; m[k].anisotropy = 4; } };
const LOW = { BS_LOW: 1 }, low = (g) => (g?.settings?.quality ?? g) === 'low';

/** 服・手・遠景の頭 */
export function humanMaterial(m, game) {
  if (m.userData.human) return m; m.userData.human = true; share(m); m.normalScale.y = -Math.abs(m.normalScale.y); m.alphaToCoverage = false; m.envMapIntensity = 0.9; const lo = low(game); if (lo) m.defines = { ...m.defines, ...LOW };
  m.onBeforeCompile = (s) => { s.uniforms.uNightF = NIGHT;
    // 両面材の裏返しを止める（裾の裏が黒く沈むのを防ぐ）
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', NFB).replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + FILL_P + SKIN).replace('#include <lights_fragment_end>', '#include <lights_fragment_end>' + FILL('gSkin')).replace('#include <map_fragment>', '#include <map_fragment>\n#ifdef USE_ROUGHNESSMAP\n if ( ! gl_FrontFacing && texture2D( roughnessMap, vRoughnessMapUv ).r > 0.5 ) diffuseColor.rgb = vec3( 0.03, 0.007, 0.006 );\n#endif').replace('#include <lights_physical_fragment>', '#ifdef USE_ROUGHNESSMAP\n gSkin = texture2D( roughnessMap, vRoughnessMapUv ).r;\n#endif\n gGeoN = nonPerturbedNormal;\n#include <lights_physical_fragment>');
  };
  m.customProgramCacheKey = () => 'basou-human' + lo; return m;
}
// 毛穴と肌理のくり返し模様（256², 約14mm角）。xy=法線の傾き z=くぼみ。寄ったときだけ効き、離れるとミップで消える
let detail = null;
function skinDetail() {
  if (detail) return detail; const n = 256, h = new Float32Array(n * n), d = new Uint8Array(n * n * 4);
  const rnd = (x, y, k) => { let v = Math.imul(x + 1, 374761393) ^ Math.imul(y + 1, 668265263) ^ Math.imul(k + 7, 1274126177); v = Math.imul(v ^ (v >>> 13), 1274126177); return ((v ^ (v >>> 16)) >>> 0) / 4294967296; };
  const cells = (px, py, g, k, out) => { const cx = Math.floor(px * g), cy = Math.floor(py * g); let a = 9, b = 9; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const X = (cx + i + g) % g, Y = (cy + j + g) % g, dx = cx + i + rnd(X, Y, k) - px * g, dy = cy + j + rnd(X, Y, k + 1) - py * g, q = Math.hypot(dx, dy); if (q < a) { b = a; a = q; } else if (q < b) b = q; } out[0] = a; out[1] = b; };
  const o = [0, 0]; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const u = (x + 0.5) / n, v = (y + 0.5) / n; cells(u, v, 22, 3, o); const net = Math.min(1, (o[1] - o[0]) / 0.28); cells(u, v, 41, 11, o); const fine = Math.min(1, (o[1] - o[0]) / 0.30); cells(u, v, 9, 23, o); const pore = Math.exp(-((o[0] / 0.17) ** 2)); h[y * n + x] = 0.55 * net + 0.25 * fine - 1.15 * pore; }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const at = (i, j) => h[((y + j + n) % n) * n + (x + i + n) % n], k = (y * n + x) * 4, dx = (at(1, 0) - at(-1, 0)) * 0.55, dy = (at(0, 1) - at(0, -1)) * 0.55; d[k] = 127.5 - 127 * Math.max(-1, Math.min(1, dx)); d[k + 1] = 127.5 - 127 * Math.max(-1, Math.min(1, dy)); d[k + 2] = 255 * Math.max(0, Math.min(1, 0.62 + 0.45 * at(0, 0))); d[k + 3] = 255; }
  detail = new THREE.DataTexture(d, n, n, THREE.RGBAFormat); detail.wrapS = detail.wrapT = THREE.RepeatWrapping; detail.magFilter = THREE.LinearFilter; detail.minFilter = THREE.LinearMipmapLinearFilter; detail.generateMipmaps = true; detail.anisotropy = 4; detail.needsUpdate = true; detail.userData.shared = true; return detail;
}
/** 頭: 肌の散乱＋毛穴＋目の映り込み。ORM は R=肌, G=粗さ, B=遮蔽の強さ(反射を抑える)。tone=変種の肌色の比 */
function headMaterial(src, tone, lo) {
  const m = src.clone(); share(m); m.normalScale.y = -Math.abs(m.normalScale.y); m.side = THREE.FrontSide; m.metalness = 0; m.metalnessMap = null; m.envMapIntensity = 0.9; m.color.setRGB(tone[0], tone[1], tone[2], THREE.LinearSRGBColorSpace); if (lo) m.defines = { ...m.defines, ...LOW };
  m.onBeforeCompile = (s) => {
    s.uniforms.uNightF = NIGHT; if (!lo) s.uniforms.uDet = { value: skinDetail() };
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n#ifndef BS_LOW\nuniform sampler2D uDet;\n#endif').replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + FILL_P + SKIN)
      .replace('#include <map_fragment>', `vec4 orm0 = texture2D( roughnessMap, vRoughnessMapUv ); diffuseColor.rgb = mix( vec3( 1.0 ), diffuseColor.rgb, smoothstep( 0.2, 0.7, orm0.r ) );
#ifndef BS_LOW
        vec3 det = texture2D( uDet, vMapUv * 34.0 ).xyz; diffuseColor.rgb *= mix( 1.0, 0.72 + 0.44 * det.z, orm0.r );
#endif
#include <map_fragment>`)
      .replace('#include <normal_fragment_maps>', THREE.ShaderChunk.normal_fragment_maps.replace('mapN.xy *= normalScale;', `mapN.xy *= normalScale;
#ifndef BS_LOW
        mapN.xy += ( det.xy * 2.0 - 1.0 ) * 0.62 * orm0.r;
#endif
`))
      .replace('#include <lights_physical_fragment>', 'gSkin = smoothstep( 0.05, 0.76, orm0.r ); gThin = smoothstep( 0.86, 0.97, orm0.r ); gGeoN = nonPerturbedNormal; gEye = ( 1.0 - smoothstep( 0.02, 0.1, orm0.r ) ) * ( 1.0 - smoothstep( 0.10, 0.14, orm0.g ) );\n#include <lights_physical_fragment>\n')
      // 目: 空の窓のような映り込み（どの光でも生きた目に見せる）
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>${FILL('1.0')}
        { float so = 1.0 - 0.92 * orm0.b; reflectedLight.indirectSpecular *= so * so; reflectedLight.directSpecular *= so; }
        { vec3 rv = reflect( - geometryViewDir, normal ); float w = smoothstep( 0.90, 0.955, dot( rv, normalize( vec3( -0.42, 0.62, 0.66 ) ) ) ) + 0.25 * smoothstep( 0.90, 0.97, dot( rv, normalize( vec3( 0.55, 0.12, 0.8 ) ) ) );
          reflectedLight.indirectSpecular += gEye * w * ( ambientLightColor * 0.45 + 0.50 * irradiance ); }`);
  };
  m.customProgramCacheKey = () => 'basou-head' + lo; return m;
}
const HAIR = `
varying vec3 vHT; uniform vec3 uHA; uniform vec3 uHB; uniform float uGray; uniform float uGl; float gHR = 0.5; float gAO = 1.0; float gTh = 0.0;
void RE_Direct_Hair( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
  vec3 L = directLight.direction; float nl = dot( geometryNormal, L ); vec3 T = normalize( vHT ); vec3 c = directLight.color;
  float tl = dot( T, L ); float df = saturate( ( nl + 0.35 ) / 1.35 ) * ( 0.55 + 0.45 * sqrt( max( 0.0, 1.0 - tl * tl ) ) );
  reflectedLight.directDiffuse += c * df * BRDF_Lambert( material.diffuseContribution );
#ifndef BS_LOW
  vec3 H = normalize( L + geometryViewDir ); float sh = gHR - 0.5; vec3 T1 = normalize( T + geometryNormal * ( 0.10 + 0.22 * sh ) ); vec3 T2 = normalize( T + geometryNormal * ( -0.14 + 0.30 * sh ) );
  float a = dot( T1, H ), b = dot( T2, H ); float s1 = pow( max( 0.0, 1.0 - a * a ), 70.0 ), s2 = pow( max( 0.0, 1.0 - b * b ), 14.0 ); float vis = saturate( nl * 1.6 + 0.25 ) * gAO * gAO * uGl;
  reflectedLight.directSpecular += c * vis * ( s1 * 0.036 * ( 0.5 + gHR ) + s2 * 0.15 * material.diffuseContribution );
#endif
  // 逆光: 毛の中を抜けてくる光。薄い毛先・後れ毛ほど強い
  float bk = saturate( dot( - L, geometryViewDir ) * 1.15 ); float ed = 1.0 - abs( dot( geometryNormal, geometryViewDir ) ); reflectedLight.directDiffuse += c * ( material.diffuseContribution * 0.26 + 0.002 ) * bk * bk * gAO * gAO * ( 0.12 + 1.1 * ed * ed + 0.45 * gTh );
}
#undef RE_Direct
#define RE_Direct RE_Direct_Hair
`;
/** 髪: 絵(R=明るさ G=毛ごとの乱数 A=覆い)に変種の髪色を掛け、流れに沿った光沢を出す。頂点色 rgb=明暗（A=1 のときは眉ひげ等の固有色） */
function hairMaterial(src, k, lo) {
  const m = src.clone(); share(m); m.map.colorSpace = THREE.NoColorSpace; m.side = THREE.DoubleSide; m.transparent = false; m.alphaTest = lo ? 0.42 : 0.5; m.alphaToCoverage = !lo; m.vertexColors = true; m.envMapIntensity = 0.55; m.roughness = 0.6; m.metalness = 0; if (lo) m.defines = { ...m.defines, ...LOW };
  const U = { uHA: { value: new THREE.Vector3(...k.hair) }, uHB: { value: new THREE.Vector3(...k.hair2) }, uGray: { value: k.gray || 0 }, uGl: { value: k.gloss ?? 1 } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 tangent; varying vec3 vHT;').replace('#include <skinnormal_vertex>', '#include <skinnormal_vertex>\n vec3 hT = tangent.xyz;\n#ifdef USE_SKINNING\n hT = ( skinMatrix * vec4( hT, 0.0 ) ).xyz;\n#endif\n vHT = normalMatrix * hT;');
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', NFB).replace('#include <normal_fragment_maps>', `
#ifndef BS_LOW
        { vec3 sB = cross( normal, normalize( vHT ) ); normal = normalize( normal + sB * ( gHR - 0.5 ) * 1.25 ); }
#endif`).replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + HAIR).replace('#include <color_fragment>', '')
      .replace('#include <map_fragment>', `vec4 ht = texture2D( map, vMapUv ); vec2 tsz = vec2( textureSize( map, 0 ) ), dx = dFdx( vMapUv * tsz ), dy = dFdy( vMapUv * tsz ); float mip = clamp( 0.5 * log2( max( min( dot( dx, dx ), dot( dy, dy ) ), max( dot( dx, dx ), dot( dy, dy ) ) / 16.0 ) ), 0.0, 5.0 );
        
#ifdef BS_LOW
        float mk = 0.55;  // 切り抜きだけの画質では、縮むほど覆いを増やして毛の量を保つ（巻き髪が消えて地の殻だけになるのを防ぐ）
#else
        float mk = 0.16;
#endif
        float ac = ht.a * ( 1.0 + mip * mk ), aw = clamp( fwidth( ac ), 0.08, 0.5 ); diffuseColor.a = smoothstep( 0.5 - aw, 0.5 + aw, ac ) * min( 1.0, ht.b + mip * 0.10 );
#ifndef BS_LOW
        diffuseColor.a = mix( diffuseColor.a, min( 1.0, ht.a * 1.12 ) * min( 1.0, ht.b + 0.2 ), smoothstep( 0.4, 2.0, mip ) );  // 離れた毛束: 縮小画像の平均の覆いをそのまま使い、太いひもに固まるのを防ぐ
#endif
        vec3 hc = mix( uHA, uHB, smoothstep( 0.25, 0.95, ht.g ) ); hc = mix( hc, vec3( 0.46, 0.44, 0.41 ), step( 1.0 - uGray, ht.g ) );
        gHR = ht.g; gAO = vColor.r; gTh = 1.0 - smoothstep( 0.55, 1.0, ht.b ); diffuseColor.rgb = mix( hc * vColor.r, vColor.rgb * vColor.rgb, vColor.a ) * ht.r * 1.18;`)
      // 縁は MSAA の被覆率でぼかす（網目ノイズを少し混ぜて段を消す）。MSAA が無い low では切り抜き
      .replace('#include <alphatest_fragment>', `
#ifdef BS_LOW
        // 毛先の1画素だけの粒を消す: ぼかした覆いでも十分に濃い所だけ残す
        if ( diffuseColor.a < 0.40 || texture2D( map, vMapUv, 2.4 ).a < mix( 0.42, 0.10, smoothstep( 0.3, 1.6, mip ) ) ) discard;
#else
        diffuseColor.a += ( fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ) - 0.5 ) * 0.22 * step( diffuseColor.a, 0.92 ); if ( diffuseColor.a < 0.10 ) discard; diffuseColor.a = min( diffuseColor.a, 1.0 );
#endif`);
  };
  // gHR/gAO は光の関数より前に要るので、宣言は lights_physical_pars_fragment 側に置く
  m.customProgramCacheKey = () => 'basou-hair' + lo; return m;
}
/** 眼鏡レンズ: ほぼ透明。空の映り込みと光の反射だけを足す */
function lensMaterial(m) {
  if (m.userData.lens) return m; m.userData.lens = true; m.userData.shared = true; m.depthWrite = false; m.transparent = true; m.premultipliedAlpha = true; m.opacity = 1; m.color.set('#000000'); m.roughness = 0.04; m.metalness = 0; m.envMapIntensity = 1.4; m.side = THREE.FrontSide;
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `vec3 rv = inverseTransformDirection( reflect( - geometryViewDir, normal ), viewMatrix ); float fr = 0.05 + 0.95 * pow( 1.0 - saturate( dot( normal, geometryViewDir ) ), 4.0 );
      float band = smoothstep( 0.10, 0.55, rv.y ) * ( 0.55 + 0.45 * smoothstep( 0.0, 0.18, abs( fract( rv.x * 1.3 + rv.y * 0.8 ) - 0.5 ) - 0.12 ) ); vec3 refl = outgoingLight + ( irradiance * 0.32 + 0.02 ) * fr * band * 2.2; gl_FragColor = vec4( refl, 0.05 + 0.25 * fr );`).replace('#include <premultiplied_alpha_fragment>', '');
  };
  m.customProgramCacheKey = () => 'basou-lens'; return m;
}
/** メッシュ o に使う材質（変種 vi）。t=雛形 {ex, mats, …}。同じ材質は使い回す */
export function partMaterial(t, o, vi, game) {
  if (o.name === 'LENS') return lensMaterial(o.material); if (o.name !== 'HEAD' && o.name !== 'HAIR') return t.mats[vi];
  const c = t.partMats ||= {}, k = o.name + vi; if (c[k]) return c[k]; const L = t.ex.look?.[vi] || { tone: [1, 1, 1], hair: [0.02, 0.015, 0.012], hair2: [0.06, 0.05, 0.04], gray: 0 };
  return c[k] = o.name === 'HEAD' ? headMaterial(o.material, L.tone, low(game)) : hairMaterial(o.material, L, low(game));
}

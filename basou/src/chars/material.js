import * as THREE from 'three';
// 人物の材質。体(服・手)=humanMaterial / 頭(肌・目・歯)=HEAD / 髪カード=HAIR / 眼鏡レンズ=LENS。
// ORM の R=肌マスク。肌: 光の色ごとに法線をなまらせ、陰の境目を赤く柔らかく回す（皮下散乱の近似）
const SKIN = `
float gSkin = 0.0; float gEye = 0.0; vec3 gGeoN = vec3( 0.0, 0.0, 1.0 );
void RE_Direct_Human( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
  RE_Direct_Physical( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
  float nl = dot( geometryNormal, directLight.direction ); vec3 wr = vec3( 0.30, 0.11, 0.07 );
#ifdef BS_LOW
  vec3 n3 = vec3( nl );
#else
  vec3 n3 = mix( vec3( nl ), vec3( dot( gGeoN, directLight.direction ) ), vec3( 0.60, 0.28, 0.12 ) );
#endif
  vec3 add = saturate( ( n3 + wr ) / ( ( 1.0 + wr ) * ( 1.0 + wr ) ) ) - vec3( saturate( nl ) );
  reflectedLight.directDiffuse += gSkin * directLight.color * max( add, vec3( -0.35 ) ) * BRDF_Lambert( material.diffuseContribution );
}
#undef RE_Direct
#define RE_Direct RE_Direct_Human
`;
const NFB = THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0');
const share = (m) => { m.userData.shared = true; for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap']) if (m[k]) { m[k].userData.shared = true; m[k].anisotropy = 4; } };
const LOW = { BS_LOW: 1 }, low = (g) => (g?.settings?.quality ?? g) === 'low';

/** 服・手・遠景の頭 */
export function humanMaterial(m, game) {
  if (m.userData.human) return m; m.userData.human = true; share(m); m.normalScale.y = -Math.abs(m.normalScale.y); m.alphaToCoverage = false; m.envMapIntensity = 0.9; const lo = low(game); if (lo) m.defines = { ...m.defines, ...LOW };
  m.onBeforeCompile = (s) => {
    // 両面材の裏返しを止める（裾の裏が黒く沈むのを防ぐ）
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', NFB).replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + SKIN).replace('#include <map_fragment>', '#include <map_fragment>\n#ifdef USE_ROUGHNESSMAP\n if ( ! gl_FrontFacing && texture2D( roughnessMap, vRoughnessMapUv ).r > 0.5 ) diffuseColor.rgb = vec3( 0.03, 0.007, 0.006 );\n#endif').replace('#include <lights_physical_fragment>', '#ifdef USE_ROUGHNESSMAP\n gSkin = texture2D( roughnessMap, vRoughnessMapUv ).r;\n#endif\n gGeoN = nonPerturbedNormal;\n#include <lights_physical_fragment>');
  };
  m.customProgramCacheKey = () => 'basou-human' + lo; return m;
}
/** 頭: 肌の散乱＋目の映り込み。tone=変種の肌色の比 */
function headMaterial(src, tone, lo) {
  const m = src.clone(); share(m); m.normalScale.y = -Math.abs(m.normalScale.y); m.side = THREE.FrontSide; m.envMapIntensity = 0.9; m.color.setRGB(tone[0], tone[1], tone[2], THREE.LinearSRGBColorSpace); if (lo) m.defines = { ...m.defines, ...LOW };
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + SKIN)
      .replace('#include <map_fragment>', 'vec4 orm0 = texture2D( roughnessMap, vRoughnessMapUv ); diffuseColor.rgb = mix( vec3( 1.0 ), diffuseColor.rgb, smoothstep( 0.2, 0.7, orm0.r ) );\n#include <map_fragment>')
      .replace('#include <lights_physical_fragment>', 'gSkin = orm0.r; gGeoN = nonPerturbedNormal; gEye = ( 1.0 - smoothstep( 0.02, 0.1, orm0.r ) ) * ( 1.0 - smoothstep( 0.10, 0.14, orm0.g ) );\n#include <lights_physical_fragment>\n')
      // 目: 空の窓のような映り込み（どの光でも生きた目に見せる）
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        { vec3 rv = reflect( - geometryViewDir, normal ); float w = smoothstep( 0.90, 0.955, dot( rv, normalize( vec3( -0.42, 0.62, 0.66 ) ) ) ) + 0.25 * smoothstep( 0.90, 0.97, dot( rv, normalize( vec3( 0.55, 0.12, 0.8 ) ) ) );
          reflectedLight.indirectSpecular += gEye * w * ( ambientLightColor * 0.32 + 0.25 * irradiance ); }`);
  };
  m.customProgramCacheKey = () => 'basou-head' + lo; return m;
}
const HAIR = `
varying vec3 vHT; uniform vec3 uHA; uniform vec3 uHB; uniform float uGray; float gHR = 0.5; float gAO = 1.0;
void RE_Direct_Hair( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
  vec3 L = directLight.direction; float nl = dot( geometryNormal, L ); vec3 T = normalize( vHT ); vec3 c = directLight.color;
  float tl = dot( T, L ); float df = saturate( ( nl + 0.35 ) / 1.35 ) * ( 0.55 + 0.45 * sqrt( max( 0.0, 1.0 - tl * tl ) ) );
  reflectedLight.directDiffuse += c * df * BRDF_Lambert( material.diffuseContribution );
#ifndef BS_LOW
  vec3 H = normalize( L + geometryViewDir ); float sh = gHR - 0.5; vec3 T1 = normalize( T + geometryNormal * ( 0.10 + 0.22 * sh ) ); vec3 T2 = normalize( T + geometryNormal * ( -0.14 + 0.30 * sh ) );
  float a = dot( T1, H ), b = dot( T2, H ); float s1 = pow( max( 0.0, 1.0 - a * a ), 70.0 ), s2 = pow( max( 0.0, 1.0 - b * b ), 14.0 ); float vis = saturate( nl * 1.6 + 0.25 ) * gAO * gAO;
  reflectedLight.directSpecular += c * vis * ( s1 * 0.055 * ( 0.5 + gHR ) + s2 * 0.16 * material.diffuseContribution );
  reflectedLight.directDiffuse += c * material.diffuseContribution * 0.16 * gAO * pow( saturate( dot( - L, geometryViewDir ) ), 3.0 );
#endif
}
#undef RE_Direct
#define RE_Direct RE_Direct_Hair
`;
/** 髪: 絵(R=明るさ G=毛ごとの乱数 A=覆い)に変種の髪色を掛け、流れに沿った光沢を出す。頂点色 rgb=明暗（A=1 のときは眉ひげ等の固有色） */
function hairMaterial(src, k, lo) {
  const m = src.clone(); share(m); m.map.colorSpace = THREE.NoColorSpace; m.side = THREE.DoubleSide; m.transparent = false; m.alphaTest = lo ? 0.42 : 0.5; m.alphaToCoverage = !lo; m.vertexColors = true; m.envMapIntensity = 0.55; m.roughness = 0.6; m.metalness = 0; if (lo) m.defines = { ...m.defines, ...LOW };
  const U = { uHA: { value: new THREE.Vector3(...k.hair) }, uHB: { value: new THREE.Vector3(...k.hair2) }, uGray: { value: k.gray || 0 } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 tangent; varying vec3 vHT;').replace('#include <skinnormal_vertex>', '#include <skinnormal_vertex>\n vec3 hT = tangent.xyz;\n#ifdef USE_SKINNING\n hT = ( skinMatrix * vec4( hT, 0.0 ) ).xyz;\n#endif\n vHT = normalMatrix * hT;');
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', NFB).replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + HAIR).replace('#include <color_fragment>', '')
      .replace('#include <map_fragment>', `vec4 ht = texture2D( map, vMapUv ); vec2 tsz = vec2( textureSize( map, 0 ) ), dx = dFdx( vMapUv * tsz ), dy = dFdy( vMapUv * tsz ); float mip = clamp( 0.5 * log2( max( min( dot( dx, dx ), dot( dy, dy ) ), max( dot( dx, dx ), dot( dy, dy ) ) / 16.0 ) ), 0.0, 5.0 );
        diffuseColor.a = ht.a * ( 1.0 + mip * 0.16 ); vec3 hc = mix( uHA, uHB, smoothstep( 0.25, 0.95, ht.g ) ); hc = mix( hc, vec3( 0.46, 0.44, 0.41 ), step( 1.0 - uGray, ht.g ) );
        gHR = ht.g; gAO = vColor.r; diffuseColor.rgb = mix( hc * vColor.r, vColor.rgb * vColor.rgb, vColor.a ) * ht.r * 1.25;`);
  };
  // gHR/gAO は光の関数より前に要るので、宣言は lights_physical_pars_fragment 側に置く
  m.customProgramCacheKey = () => 'basou-hair' + lo; return m;
}
function lensMaterial(m) { if (m.userData.lens) return m; m.userData.lens = true; m.userData.shared = true; m.depthWrite = false; m.transparent = true; m.opacity = 0.07; m.color.set('#dfe8ea'); m.roughness = 0.05; m.metalness = 0; m.envMapIntensity = 1.6; m.side = THREE.FrontSide; return m; }
/** メッシュ o に使う材質（変種 vi）。t=雛形 {ex, mats, …}。同じ材質は使い回す */
export function partMaterial(t, o, vi, game) {
  if (o.name === 'LENS') return lensMaterial(o.material); if (o.name !== 'HEAD' && o.name !== 'HAIR') return t.mats[vi];
  const c = t.partMats ||= {}, k = o.name + vi; if (c[k]) return c[k]; const L = t.ex.look?.[vi] || { tone: [1, 1, 1], hair: [0.02, 0.015, 0.012], hair2: [0.06, 0.05, 0.04], gray: 0 };
  return c[k] = o.name === 'HEAD' ? headMaterial(o.material, L.tone, low(game)) : hairMaterial(o.material, L, low(game));
}

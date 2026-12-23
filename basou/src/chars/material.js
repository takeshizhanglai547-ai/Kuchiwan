import * as THREE from 'three';
// 肌: ORMのR=肌マスク。陰の境目を赤く柔らかく回す（プラスチック感を消す）
const SKIN = `
float gSkin = 0.0;
void RE_Direct_Human( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
  RE_Direct_Physical( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
  float nl = dot( geometryNormal, directLight.direction ); vec3 wr = vec3( 0.28, 0.098, 0.07 );
  vec3 add = saturate( ( vec3( nl ) + wr ) / ( ( 1.0 + wr ) * ( 1.0 + wr ) ) ) - vec3( saturate( nl ) );
  reflectedLight.directDiffuse += gSkin * directLight.color * max( add, vec3( -0.06 ) ) * BRDF_Lambert( material.diffuseContribution );
}
#undef RE_Direct
#define RE_Direct RE_Direct_Human
`;
export function humanMaterial(m) {
  if (m.userData.human) return m; m.userData.human = true; m.userData.shared = true; for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap']) if (m[k]) { m[k].userData.shared = true; m[k].anisotropy = 4; }
  m.alphaToCoverage = false; m.envMapIntensity = 0.9;
  m.onBeforeCompile = (s) => {
    // 両面材の裏返しを止める（髪束・裾の裏が黒く沈むのを防ぐ）
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0')).replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + SKIN).replace('#include <map_fragment>', '#include <map_fragment>\n#ifdef USE_ROUGHNESSMAP\n if ( ! gl_FrontFacing && texture2D( roughnessMap, vRoughnessMapUv ).r > 0.5 ) diffuseColor.rgb = vec3( 0.03, 0.007, 0.006 );\n#endif').replace('#include <lights_physical_fragment>', '#ifdef USE_ROUGHNESSMAP\n gSkin = texture2D( roughnessMap, vRoughnessMapUv ).r;\n#endif\n#include <lights_physical_fragment>');
  };
  m.customProgramCacheKey = () => 'basou-human'; return m;
}

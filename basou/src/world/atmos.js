// 大気・影・トーンの共通シェーダ。ShaderChunk を差し替え、全担当の標準マテリアルに同じ空気遠近法と3段シャドウを効かせる。
import * as THREE from 'three';
/** vec4[6]: [太陽dir, 日差し量] [逆光側の霞色, 高度減衰] [順光側の霞色, 太陽暈の強さ] [消散係数rgb, 基準高] [濡れ, 屋内, 夜, 時間] [雲影 offx, offz, 量, 朝もや] */
export const ATMO = new Float32Array(24);
const pars = /* glsl */`
#ifdef USE_FOG
	uniform vec3 fogColor;
	varying float vFogDepth;
	varying vec3 vFogRel;
	uniform vec4 uAtmo[ 6 ];
	#ifdef FOG_EXP2
		uniform float fogDensity;
	#else
		uniform float fogNear;
		uniform float fogFar;
	#endif
	/** 夜の草木: 月明かりでは緑が沈み、灰青に見える */
	vec3 bsNight( vec3 c ) { float n = uAtmo[4].z; return mix( c, mix( c, dot( c, vec3( .30, .55, .15 ) ) * vec3( .98, 1.05, .92 ), .58 ) * .56, n ); }
	vec3 bsAerial( vec3 col, vec3 rel ) {
		float d = length( rel ); vec3 dir = rel / max( d, 1e-3 );
		float k = uAtmo[1].w, y0 = cameraPosition.y - uAtmo[3].w, dy = rel.y;
		float od = abs( dy ) > .5 ? ( exp( - k * max( y0, -20. ) ) - exp( - k * max( y0 + dy, -20. ) ) ) / ( k * dy ) : exp( - k * max( y0, -20. ) );
		float mi = uAtmo[5].w; if ( mi > .01 ) { vec2 w = cameraPosition.xz + rel.xz * .8; od *= 1. + mi * ( .55 * sin( w.x * .017 + 1.7 * sin( w.y * .011 ) + uAtmo[4].w * .015 ) * sin( w.y * .021 + 1.3 * sin( w.x * .009 ) ) + .25 * sin( w.x * .045 + w.y * .038 ) ); }
		vec3 T = exp( - uAtmo[3].rgb * d * clamp( od, 0., 1.6 ) );
		float c = max( dot( dir, uAtmo[0].xyz ), 0. );
		vec3 L = mix( uAtmo[1].rgb, uAtmo[2].rgb, .12 + .88 * pow( c, 5. ) * uAtmo[2].w ); L *= 1. + .6 * pow( c, 28. ) * uAtmo[2].w * step( .5, uAtmo[0].w );
		return col * T + L * ( 1. - T );
	}
#endif`;
/** 晴れた朝の透明感を狙ったフィルム調。肩を柔らかく、中間は素直に */
export const TONE = /* glsl */`
vec3 bsTone( vec3 c ) {
	c = max( c, 0. ); float l = dot( c, vec3( .2126, .7152, .0722 ) );
	vec3 a = ( c * ( 2.51 * c + .03 ) ) / ( c * ( 2.43 * c + .59 ) + .14 ); float tl = ( l * ( 2.51 * l + .03 ) ) / ( l * ( 2.43 * l + .59 ) + .14 );
	vec3 b = c * ( tl / max( l, 1e-4 ) ); b = mix( b, vec3( tl ), clamp( ( max( b.r, max( b.g, b.b ) ) - 1. ) * .9, 0., 1. ) );
	c = clamp( mix( a, b, .35 ), 0., 1. ); return c;
}
`;
export function installChunks() {
  const C = THREE.ShaderChunk; if (C.__bs) return; C.__bs = '';
  C.fog_pars_fragment = pars;
  // 空気は必ず階調変換より前（明るさが線形のうち）に重ねる。軽い画質は材質の中で階調変換するので、後から重ねると白けて遠近が出ない
  C.opaque_fragment += `\n#ifdef USE_FOG\n#define BS_FOGGED\n gl_FragColor.rgb = bsAerial( gl_FragColor.rgb, vFogRel );\n#endif\n`;
  C.fog_fragment = `#if defined( USE_FOG ) && ! defined( BS_FOGGED )\n gl_FragColor.rgb = bsAerial( gl_FragColor.rgb, vFogRel );\n#endif`;
  C.fog_pars_vertex = `#ifdef USE_FOG\n varying float vFogDepth; varying vec3 vFogRel;\n#endif`;
  C.fog_vertex = `#ifdef USE_FOG\n vFogDepth = - mvPosition.z; vFogRel = ( vec4( mvPosition.xyz, 0. ) * viewMatrix ).xyz;\n#endif`;
  // 雨で濡れた面: 粗さを下げ、色を沈める
  C.roughnessmap_fragment += `\n#ifdef USE_FOG\n { float w = uAtmo[4].x; roughnessFactor = mix( roughnessFactor, roughnessFactor * .45, w ); diffuseColor.rgb *= 1. - .22 * w; }\n#endif\n`;
  // 3段シャドウ: 影付き平行光0..2 は同じ太陽。0番だけを照明に使い、影は最も細かい段から選ぶ
  const src = C.lights_fragment_begin, a = src.indexOf('#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )'), b = src.indexOf('#if ( NUM_RECT_AREA_LIGHTS > 0 )');
  const orig = src.slice(a, b);
  C.lights_fragment_begin = src.slice(0, a) + `
#if ( NUM_DIR_LIGHTS > 2 ) && defined( RE_Direct ) && defined( USE_SHADOWMAP ) && ( NUM_DIR_LIGHT_SHADOWS == 3 )
	{
		DirectionalLight sun = directionalLights[ 0 ]; getDirectionalLightInfo( sun, directLight );
		float sh = 1.;
		if ( receiveShadow && dot( directLight.color, vec3( 1. ) ) > 1e-4 ) {
			vec3 c0 = vDirectionalShadowCoord[ 0 ].xyz, c1 = vDirectionalShadowCoord[ 1 ].xyz, c2 = vDirectionalShadowCoord[ 2 ].xyz;
			vec2 e0 = abs( c0.xy - .5 ), e1 = abs( c1.xy - .5 ), e2 = abs( c2.xy - .5 );
			float f0 = smoothstep( .49, .43, max( e0.x, e0.y ) ), f1 = smoothstep( .49, .44, max( e1.x, e1.y ) ), f2 = smoothstep( .49, .42, max( e2.x, e2.y ) );
			if ( f0 < 1. ) {
				if ( f1 < 1. && f2 > 0. ) sh = mix( 1., getShadow( directionalShadowMap[ 2 ], directionalLightShadows[ 2 ].shadowMapSize, 1., directionalLightShadows[ 2 ].shadowBias, directionalLightShadows[ 2 ].shadowRadius, vDirectionalShadowCoord[ 2 ] ), f2 );
				if ( f1 > 0. ) sh = mix( sh, getShadow( directionalShadowMap[ 1 ], directionalLightShadows[ 1 ].shadowMapSize, 1., directionalLightShadows[ 1 ].shadowBias, directionalLightShadows[ 1 ].shadowRadius, vDirectionalShadowCoord[ 1 ] ), f1 );
			}
			if ( f0 > 0. ) sh = mix( sh, getShadow( directionalShadowMap[ 0 ], directionalLightShadows[ 0 ].shadowMapSize, 1., directionalLightShadows[ 0 ].shadowBias, directionalLightShadows[ 0 ].shadowRadius, vDirectionalShadowCoord[ 0 ] ), f0 );
		}
		directLight.color *= sh;
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
#elif ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )
` + orig.slice(orig.indexOf('\n') + 1) + src.slice(b);
  C.tonemapping_pars_fragment = C.tonemapping_pars_fragment.replace( /vec3 CustomToneMapping\( vec3 color \)\s*{[^}]*}/, TONE + 'vec3 CustomToneMapping( vec3 color ) { return bsTone( color * toneMappingExposure ); }' );
  const u = { value: ATMO };
  for (const k in THREE.ShaderLib) if (THREE.ShaderLib[k].uniforms?.fogColor) THREE.ShaderLib[k].uniforms.uAtmo = u;
  THREE.UniformsLib.fog.uAtmo = u;
}
installChunks();

// ---- 大気散乱（CPUで小さな表を作る）。単位は km
const RG = 6360, RT = 6460, BR = [5.802e-3, 13.558e-3, 33.1e-3], OZ = [0.65e-3, 1.881e-3, 0.085e-3];
const TN = 48, TM = 64; let TL = null, turb = 1;
function od(h, mu, out) {
  const r = RG + h, b = r * mu, disc = b * b - r * r + RT * RT; const L = -b + Math.sqrt(Math.max(0, disc)); let R = 0, M = 0, O = 0; const n = 24;
  for (let i = 0; i < n; i++) { const t0 = L * (i / n) ** 2, t1 = L * ((i + 1) / n) ** 2, t = (t0 + t1) / 2, dt = t1 - t0, hh = Math.sqrt(r * r + t * t + 2 * r * t * mu) - RG; if (hh < -0.5) { R = 1e5; break; } const q = Math.max(hh, 0); R += Math.exp(-q / 8) * dt; M += Math.exp(-q / 1.2) * dt; O += Math.max(0, 1 - Math.abs(q - 25) / 15) * dt; }
  out[0] = R; out[1] = M; out[2] = O;
}
function buildT() { TL = new Float32Array(TN * TM * 3); const o = [0, 0, 0]; for (let j = 0; j < TN; j++) for (let i = 0; i < TM; i++) { od(100 * (j / (TN - 1)) ** 2.5, -0.35 + 1.35 * (i / (TM - 1)), o); TL.set(o, (j * TM + i) * 3); } }
const tt = [0, 0, 0];
function trans(h, mu, out) {
  if (!TL) buildT(); let y = (Math.max(0, h) / 100) ** 0.4 * (TN - 1), x = (mu + 0.35) / 1.35 * (TM - 1); x = Math.min(TM - 1.001, Math.max(0, x)); y = Math.min(TN - 1.001, y);
  const i = x | 0, j = y | 0, u = x - i, v = y - j, k = (j * TM + i) * 3; const L = (c) => (TL[k + c] * (1 - u) + TL[k + 3 + c] * u) * (1 - v) + (TL[k + TM * 3 + c] * (1 - u) + TL[k + TM * 3 + 3 + c] * u) * v; const R = L(0), M = L(1), O = L(2);
  for (let c = 0; c < 3; c++) out[c] = Math.exp(-(BR[c] * R + 4.44e-3 * turb * M + OZ[c] * O)); return out;
}
/** 太陽高度 sin → 地表に届く色 */
export function sunTransmittance(sinEl, turbidity = 1, out = [0, 0, 0]) { turb = turbidity; return trans(0.05, sinEl, out); }
/** 視線方向(仰角el, 太陽との方位差az)の空の放射輝度 */
export function skyRadiance(el, az, sunEl, E, turbidity, out) {
  turb = turbidity; const h0 = 0.25, r0 = RG + h0, mu = Math.sin(Math.max(el, 0.0)), ce = Math.cos(el), cosG = ce * Math.cos(sunEl) * Math.cos(az) + Math.sin(el) * Math.sin(sunEl), sS = Math.sin(sunEl);
  const b = r0 * mu, L = -b + Math.sqrt(b * b - r0 * r0 + RT * RT), n = 16, g = 0.78; const pr = 0.0596831 * (1 + cosG * cosG), pm = 0.1193662 * ((1 - g * g) * (1 + cosG * cosG)) / ((2 + g * g) * Math.pow(1 + g * g - 2 * g * cosG, 1.5));
  let oR = 0, oM = 0, oO = 0; out[0] = out[1] = out[2] = 0;
  for (let i = 0; i < n; i++) {
    const t0 = L * (i / n) ** 2, t1 = L * ((i + 1) / n) ** 2, t = (t0 + t1) / 2, dt = t1 - t0, r = Math.sqrt(r0 * r0 + t * t + 2 * r0 * t * mu), h = r - RG, dR = Math.exp(-h / 8) * dt, dM = Math.exp(-h / 1.2) * dt * turb, dO = Math.max(0, 1 - Math.abs(h - 25) / 15) * dt; oR += dR / 2; oM += dM / 2; oO += dO / 2;
    // 観測点での太陽高度は光線に沿って変わる
    const up = (r0 * sS + t * cosG) / r; trans(h, up, tt); const ms = 0.055 * Math.max(0, Math.min(1, (up + 0.14) / 0.45)) ** 1.4;
    for (let c = 0; c < 3; c++) { const T = Math.exp(-(BR[c] * oR + 4.44e-3 * oM + OZ[c] * oO)); out[c] += T * E * (tt[c] * (BR[c] * dR * pr + 3.996e-3 * dM * pm) + ms * (c === 2 ? 1 : c === 1 ? 0.96 : 0.9) * (BR[c] * dR + 3.996e-3 * dM)); }
    oR += dR / 2; oM += dM / 2; oO += dO / 2;
  }
  return out;
}

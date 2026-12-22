// src/render/atmosphere.js — shared atmosphere model + global shader-chunk patches
// (owner: render engineer).
//
// ONE atmosphere model for every material in the game, so fog, sky and particles agree:
//
//  * EXPONENTIAL HEIGHT FOG (two layers: dense ground ash haze + thin high haze) with sun
//    in-scattering (Henyey-Greenstein lobe around the sun) and distance-graded colour
//    (near -> far haze colour) = aerial perspective. The sky-lit part is azimuth-dependent:
//    warm in the sun sector, cool on the storm side. Implemented by patching the
//    THREE.ShaderChunk fog chunks, so every built-in material AND every ShaderMaterial with
//    `fog: true` that includes <fog_pars_fragment> gets it automatically.
//    Custom fog code in other lanes keeps working unchanged: inside fog-enabled fragment
//    shaders `fogColor` resolves to the in-scattered colour for the current fragment and
//    `vFogDepth` to an "equivalent exp2 depth", so the stock formula
//    `1 - exp(-fogDensity^2 * vFogDepth^2)` returns the height-fog factor.
//    scene.fog (FogExp2) stays the runtime knob: .density = ground density (1/m),
//    .color = far haze colour (linear).
//
//  * SUN SHADOW CASCADES: directional light #0 = near cascade (dynamic, follows the camera
//    focus), directional light #1 = far cascade (static arena bake, colour 0 — it only lends
//    its shadow map). lights_fragment_begin is patched to light the sun ONCE with a
//    blended two-cascade shadow term (9-tap bilinear PCF each; no noise pattern).
//
// MOODS (overhaul): everything a mood changes lives in ONE shared uniform array `uIwA`
// (vec4[IW_A_N], a Float32Array updated in place by setAtmosphere()). It is part of every
// fog-enabled built-in material and of every ShaderMaterial that merges UniformsLib.fog:
// UniformsUtils.clone() copies typed arrays BY REFERENCE, so all clones see the same data and no
// per-material work is needed. The IW_* names below are macros over that array.
// Only the geometry of the model (sun direction, sectors, fade ranges) is still baked.
//
// Extra per-fragment hooks for other lanes (any shader that includes <fog_pars_fragment>):
//   IW_WET            0..1 surface wetness of the current mood (also game.env.uniforms.uWet)
//   IW_FLASH          linear RGB radiance of the current lightning flash (0 when idle)
//   IW_SCENE_LIGHT    linear RGB light level relative to dusk (1,1,1), flash included: multiply it into
//                     baked 'lit' colours of unlit shaders (smoke cards, steam, foam)
//   IW_FLASH_DIR      horizontal unit direction (xz) towards the flash
import * as THREE from 'three';

/** Constants of the atmosphere model (the mood-dependent part is in moods.js). */
export const ATMOS = {
  sun: {
    // atan2(x, z) of the direction TOWARDS the sun. The mission is played facing +Z (spawn ->
    // squad -> relays), so a sun 68° to the player's RIGHT and slightly ahead gives raking
    // 3/4 back light in gameplay: long shadows across the yard toward the camera, warm rims,
    // a glowing sun side of every wide frame and a cool storm side (AC6_BENCHMARK §3.3).
    // Constant in every mood (the far shadow cascade is baked once).
    azimuthDeg: -68,
    elevationDeg: 13,
  },
  envIntensity: 1.15,        // scene.environmentIntensity (constant; moods scale the IBL atlas itself)
  fog: {
    highFalloff: 1 / 900,    // thin high layer
    start: 4.0,              // metres of clear air around the camera
    sector: [-0.25, 0.92],   // smoothstep range on cos(azimuth to the sun) for the sun sector
    horizonGlowSector: [0.35, 1.0], // narrower than the sun sector: the glow band hugs the sun azimuth
    farFade: [2600, 3900],   // geometry fully dissolves into the sky haze before the far plane
    // opacity cap of the height fog below ~2 km: tower bases and the far shore line survive
    // as a faint silhouette instead of dissolving into a uniform bank (sky haze takes over at farFade)
    capRange: [1700, 2600],
    // WATER (materials that define IW_FOG_WATER, i.e. the sea): the in-scatter over the sea is
    // clamped toward the cool storm haze x fogWater; it blends back to the normal haze toward the
    // horizon (no seam with the sky)
    waterRange: [1000, 3000],
  },
};

/** Renderer string when WebGL runs on a CPU rasterizer (SwiftShader, llvmpipe, WARP), else ''. */
export function softwareRendererName(renderer) {
  try {
    const gl = renderer && renderer.getContext();
    if (!gl) return '';
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const name = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || '');
    return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(name) ? name : '';
  } catch (e) { return ''; }
}

/** Unit vector TOWARDS the sun from ATMOS.sun. */
export function sunDirection(out = new THREE.Vector3()) {
  const az = THREE.MathUtils.degToRad(ATMOS.sun.azimuthDeg);
  const el = THREE.MathUtils.degToRad(ATMOS.sun.elevationDeg);
  return out.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).normalize();
}

const f = (x) => (Number.isFinite(x) ? x : 0).toFixed(6);
/** 1 - (1 - e^-x)/x : ray average of (1 - e^{-t/D}) over [0, d], x = d/D. */
function sunRampRaw(x) { return x > 1e-3 ? 1 - (1 - Math.exp(-x)) / x : 0.5 * x; }
const v3 = (v) => `vec3(${f(v.x ?? v.r)}, ${f(v.y ?? v.g)}, ${f(v.z ?? v.b)})`;

export const IW_A_N = 12;
/** The shared uniform: ONE object / ONE Float32Array, referenced by every fogged material. */
export const atmosUniform = { value: new Float32Array(IW_A_N * 4) };

/** Live scalars other lanes may bind directly (shared uniform objects, updated in place). */
export const globalUniforms = { uIwA: atmosUniform, uWet: { value: 0 } };

const _light = new THREE.Color(1, 1, 1);
const _a = new THREE.Color(), _b = new THREE.Color();
function put(i, c, w) { const A = atmosUniform.value; A[i * 4] = c.r; A[i * 4 + 1] = c.g; A[i * 4 + 2] = c.b; A[i * 4 + 3] = w; }
/** Haze colours are stored as multipliers of the far haze colour: scene.fog.color stays the knob. */
function ratio(S, key) {
  S.color('fogFar', _b); S.color(key, _a);
  _a.r /= Math.max(1e-4, _b.r); _a.g /= Math.max(1e-4, _b.g); _a.b /= Math.max(1e-4, _b.b);
  return _a;
}
/** Write the mood state `S` (moods.js createMoodState) into the shared array. No allocation. */
export function setAtmosphere(S) {
  const A = atmosUniform.value, el = Math.max(0.05, Math.sin(ATMOS.sun.elevationDeg * Math.PI / 180));
  const k1 = S.get('fogFalloff'), hi = S.get('fogHigh'), ss = S.get('sunStart');
  A[0] = k1; A[1] = hi; A[2] = S.get('fogCap'); A[3] = S.get('fogWater');
  A[4] = S.get('fogSunDens'); A[5] = S.get('fogStorm'); A[6] = S.get('fogPatch'); A[7] = S.get('fogSkyHaze');
  put(2, ratio(S, 'fogNear'), S.get('fogAmb'));
  put(3, ratio(S, 'fogCool'), S.get('scatterG'));
  put(4, S.color('hglow', _a, S.get('hglowI')), S.get('sunGround') * (1 - hi) / (k1 * el));
  put(5, S.color('scatter', _a, S.get('scatterI')), S.get('sunFloor'));
  put(6, S.color('wash', _a, S.get('washI')), 1 / ss);
  put(7, S.color('iso', _a, S.get('isoI')), 1 / sunRampRaw(4000 / ss));
  put(8, S.color('band', _a, S.get('bandI')), S.get('bandK'));
  S.color('sceneLight', _light, S.get('sceneLightI'));   // (written with the flash, below)
  A[39] = globalUniforms.uWet.value = S.get('wet');
}
/** Lightning radiance (linear RGB) + direction (unit xz); zero intensity when idle. */
export function setAtmosphereFlash(r, g, b, dx, dz) {
  const A = atmosUniform.value;
  A[36] = r; A[37] = g; A[38] = b; A[40] = dx; A[41] = dz;
  A[44] = _light.r + r; A[45] = _light.g + g; A[46] = _light.b + b;
}

/**
 * GLSL shared by the fog chunks, the sky and the weather particles. Needs `cameraPosition`.
 * ShaderMaterials that paste this text must list `uIwA: atmosUniform` in their uniforms.
 * iwFogOD(cam, pos)        optical depth along the segment (metres, 1/m density)
 * iwFogODRay(cam, dir)     optical depth to infinity (sky)
 * iwFogInscatter(dir, d, base)  haze colour seen along dir at distance d (linear HDR)
 */
export function atmosGLSL() {
  const F = ATMOS.fog;
  return /* glsl */`
#ifndef IW_ATMOS
#define IW_ATMOS
uniform vec4 uIwA[${IW_A_N}];
#define IW_SUN_DIR ${v3(sunDirection())}
#define IW_FOG_K1 uIwA[0].x
#define IW_FOG_K2 ${f(F.highFalloff)}
#define IW_FOG_HI uIwA[0].y
#define IW_FOG_START ${f(F.start)}
#define IW_FOG_NEAR_RATIO uIwA[2].xyz
#define IW_FOG_COOL uIwA[3].xyz
#define IW_FOG_SECTOR vec2(${f(F.sector[0])}, ${f(F.sector[1])})
#define IW_FOG_FARFADE vec2(${f(F.farFade[0])}, ${f(F.farFade[1])})
#define IW_FOG_HGLOW uIwA[4].xyz
#define IW_FOG_HGSECTOR vec2(${f(F.horizonGlowSector[0])}, ${f(F.horizonGlowSector[1])})
#define IW_FOG_SCATTER uIwA[5].xyz
#define IW_FOG_WASH uIwA[6].xyz
#define IW_FOG_G uIwA[3].w
#define IW_FOG_AMB uIwA[2].w
#define IW_FOG_ISO uIwA[7].xyz
#define IW_SKY_HAZE uIwA[1].w
#define IW_FOG_PATCH uIwA[1].z
#define IW_FOG_STORM uIwA[1].y
#define IW_FOG_SUNDENS uIwA[1].x
#define IW_FOG_SUNK uIwA[6].w
#define IW_FOG_SUNN uIwA[7].w
#define IW_FOG_SUNFLOOR uIwA[5].w
#define IW_FOG_SUNGT uIwA[4].w
#define IW_FOG_CAP vec3(uIwA[0].z, ${f(F.capRange[0])}, ${f(F.capRange[1])})
#define IW_FOG_WATER_K vec3(uIwA[0].w, ${f(F.waterRange[0])}, ${f(F.waterRange[1])})
#define IW_FOG_BAND uIwA[8].xyz
#define IW_FOG_BANDK uIwA[8].w
#define IW_FLASH uIwA[9].xyz
#define IW_WET uIwA[9].w
#define IW_FLASH_DIR uIwA[10].xy
#define IW_SCENE_LIGHT uIwA[11].xyz
float iwExpInt(float k, float dy) {
  float x = k * dy;
  return abs(x) > 1e-3 ? (1.0 - exp(-x)) / x : 1.0 - 0.5 * x;
}
float iwHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float iwVNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(iwHash(i), iwHash(i + vec2(1.0, 0.0)), f.x), mix(iwHash(i + vec2(0.0, 1.0)), iwHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
// Patchy ash haze: density multiplier averaged at 3 points along the view ray (volumetric
// parallax, no surface-locked blotches); fades out with distance so the horizon still matches
// the sky dome's analytic haze.
float iwFogPatch(vec3 cam, vec3 v, float L) {
  float n = 0.0;
  for (int k = 1; k <= 3; k++) {
    vec2 q = cam.xz + v.xz * (float(k) * 0.3);
    n += iwVNoise(q * (1.0 / 150.0)) * 0.65 + iwVNoise(q * (1.0 / 48.0) + 7.3) * 0.35;
  }
  n *= 1.0 / 3.0;
  return 1.0 + IW_FOG_PATCH * (n - 0.5) * 2.0 * (1.0 - smoothstep(500.0, 1500.0, L));
}
// Extinction multiplier of a view direction: IW_FOG_STORM on the storm side, IW_FOG_SUNDENS in
// the sun sector (same azimuth weight as iwSunSector, without its vertical-ray blend).
float iwStormMul(vec3 v) {
  float lh = length(v.xz);
  float az = dot(v.xz, normalize(IW_SUN_DIR.xz)) / max(lh, 1e-4);
  float s = smoothstep(IW_FOG_SECTOR.x, IW_FOG_SECTOR.y, az);
  return mix(IW_FOG_STORM, IW_FOG_SUNDENS, s * s);
}
// Optical depth between the camera and a point; density(y) = d0*((1-h)e^{-k1 y} + h e^{-k2 y}).
float iwFogOD(vec3 cam, vec3 pos, float d0) {
  vec3 v = pos - cam;
  float L = length(v);
  float Ls = max(L - IW_FOG_START, 0.0);
  float h = max(cam.y, -50.0);
  float a1 = (1.0 - IW_FOG_HI) * exp(-IW_FOG_K1 * h) * iwExpInt(IW_FOG_K1, v.y);
  float a2 = IW_FOG_HI * exp(-IW_FOG_K2 * h) * iwExpInt(IW_FOG_K2, v.y);
  return d0 * (a1 + a2) * Ls * iwFogPatch(cam, v, L) * iwStormMul(v);
}
// Optical depth to infinity along a unit direction (sky dome).
float iwFogODRay(vec3 cam, vec3 dir, float d0) {
  float h = max(cam.y, -50.0);
  float dy = max(dir.y, 0.0);
  float L1 = 1.0 / max(IW_FOG_K1 * dy, 1e-4);
  float L2 = 1.0 / max(IW_FOG_K2 * dy, 1e-4);
  return d0 * ((1.0 - IW_FOG_HI) * exp(-IW_FOG_K1 * h) * min(L1, 2.0e5) + IW_FOG_HI * exp(-IW_FOG_K2 * h) * min(L2, 2.0e5));
}
// Ray-average of the sun in-scatter weight over [0, d] (see ATMOS.fog.sunStart); 1 at 4 km.
float iwSunRamp(float d) {
  float x = IW_FOG_SUNK * d;
  float r = x > 1e-3 ? 1.0 - (1.0 - exp(-x)) / x : 0.5 * x;
  return IW_FOG_SUNFLOOR + (1.0 - IW_FOG_SUNFLOOR) * min(r * IW_FOG_SUNN, 1.0);
}
// Per-metre weight at distance t (the VOLUME pass integrates it; its ray average = iwSunRamp).
float iwSunWeight(float t) {
  return IW_FOG_SUNFLOOR + (1.0 - IW_FOG_SUNFLOOR) * min((1.0 - exp(-IW_FOG_SUNK * t)) * IW_FOG_SUNN, 1.0);
}
// Sun transmittance through the dense ground layer down to height y (d0 = ground extinction):
// exp(-d0 (1-h) e^{-k1 y} / (k1 sin(el))) x art scale. ~0.6 at the ground, ~1 above 150 m.
float iwSunT(float y, float d0) {
  return exp(-d0 * IW_FOG_SUNGT * exp(-IW_FOG_K1 * max(y, 0.0)));
}
float iwHG(float mu, float g) {
  float g2 = g * g;
  return (1.0 - g2) / (12.566371 * pow(max(1.0 + g2 - 2.0 * g * mu, 1e-4), 1.5));
}
// Warm-sector weight of a view direction: 1 within ~45 deg of the sun azimuth, 0 beyond ~105
// deg (the storm side). Near-vertical rays (aerial views straight down) take a neutral 0.35.
float iwSunSector(vec3 dir) {
  float lh = length(dir.xz);
  float az = dot(dir.xz, normalize(IW_SUN_DIR.xz)) / max(lh, 1e-4);
  float s = smoothstep(IW_FOG_SECTOR.x, IW_FOG_SECTOR.y, az);
  return mix(0.35, s * s, smoothstep(0.05, 0.4, lh));
}
// The SUN-LIT part of the haze radiance along dir (forward-scattering lobe = hot sun glow in
// the ash + a broad, less saturated warm wash). The volumetric pass (postfx.js) removes it
// where the sun is shadowed along the ray.
vec3 iwFogSunPart(vec3 dir, vec3 base) {
  float mu = dot(dir, IW_SUN_DIR);
  float ph = min(iwHG(mu, IW_FOG_G) * 12.566371, 40.0);
  float wash = pow(max(mu, 0.0), 6.0);
  // near-isotropic term: strong toward the sun, a faint warm veil on the storm side
  float iso = smoothstep(-0.35, 1.0, mu);
  iso = 0.06 + 0.94 * iso * iso;
  return base * (IW_FOG_SCATTER * ph * 0.11 + IW_FOG_WASH * wash + IW_FOG_ISO * iso);
}
// Haze radiance along dir at distance d; base = far haze colour (linear). Ambient (sky-lit)
// part: warm grey in the sun sector, cool slate on the storm side; plus the sun-lit part.
vec3 iwFogInscatter(vec3 dir, float d, vec3 base) {
  float sec = iwSunSector(dir);
  vec3 amb = base * mix(IW_FOG_COOL, vec3(IW_FOG_AMB), sec);
  // horizon glow band around the sun azimuth (grows with distance: it is light from far away)
  float hz = exp(-abs(dir.y) * 9.0);
  float lh = length(dir.xz);
  float hg = smoothstep(IW_FOG_HGSECTOR.x, IW_FOG_HGSECTOR.y, dot(dir.xz, normalize(IW_SUN_DIR.xz)) / max(lh, 1e-4));
  amb += base * IW_FOG_HGLOW * (hg * hg * hz * (1.0 - exp(-d * 0.0012)));
  // horizon band at EVERY azimuth (clear air under the deck / molten underglow), stronger sunward
  amb += IW_FOG_BAND * (exp(-abs(dir.y) * IW_FOG_BANDK) * (1.0 - exp(-d * 0.0009)) * (0.55 + 0.45 * sec));
  amb *= mix(IW_FOG_NEAR_RATIO, vec3(1.0), 1.0 - exp(-d * 0.0035));
  // lightning: the lit storm haze BEHIND things flares, so silhouettes step out layer by layer
  float fl = max(dot(dir.xz, IW_FLASH_DIR), 0.0);
  fl *= fl; fl *= fl;
  amb += IW_FLASH * ((0.08 + 0.35 * fl) * (1.0 - exp(-d * 0.0025)));
  return amb + iwFogSunPart(dir, base) * iwSunRamp(d);
}
#endif
`;
}

// ------------------------------------------------------------------ chunk patches
const FOG_PARS_VERTEX = /* glsl */`
#ifdef USE_FOG
	varying float vFogDepth;
	varying vec3 vIwFogPos;
#endif
`;
const FOG_VERTEX = /* glsl */`
#ifdef USE_FOG
	vFogDepth = - mvPosition.z;
	vIwFogPos = transpose( mat3( viewMatrix ) ) * ( mvPosition.xyz - viewMatrix[ 3 ].xyz );
#endif
`;
function fogParsFragment() {
  return /* glsl */`
#ifdef USE_FOG
	uniform vec3 fogColor;
	varying float vFogDepth;
	varying vec3 vIwFogPos;
	#ifdef FOG_EXP2
		uniform float fogDensity;
	#else
		uniform float fogNear;
		uniform float fogFar;
	#endif
	${atmosGLSL()}
	#ifdef FOG_EXP2
		float iwFogFactor() {
			// geometry dissolves completely into the sky haze before the far plane (no horizon step);
			// below ~2 km the height fog is capped so far silhouettes keep a faint ground contact
			float L = length( vIwFogPos - cameraPosition );
			float cap = mix( IW_FOG_CAP.x, 1.0, smoothstep( IW_FOG_CAP.y, IW_FOG_CAP.z, L ) );
			return max( min( 1.0 - exp( - iwFogOD( cameraPosition, vIwFogPos, fogDensity ) ), cap ), smoothstep( IW_FOG_FARFADE.x, IW_FOG_FARFADE.y, L ) );
		}
		vec3 iwFogColorAt() {
			vec3 v = vIwFogPos - cameraPosition;
			float d = length( v );
			vec3 dir = v / max( d, 1e-3 );
			// the sun-lit share is weighted by the sun's transmittance into the layer the ray crosses
			// (its lower end dominates the dense ground layer's in-scatter)
			float yEff = min( cameraPosition.y, vIwFogPos.y ) + 8.0;
			// (faded out toward farFade so the far geometry still meets the sky haze with no horizon step)
			float gs = ( 1.0 - iwSunT( yEff, fogDensity ) ) * ( 1.0 - smoothstep( IW_FOG_FARFADE.x * 0.55, IW_FOG_FARFADE.x, d ) );
			vec3 c = iwFogInscatter( dir, d, fogColor ) - iwFogSunPart( dir, fogColor ) * iwSunRamp( d ) * gs;
			#ifdef IW_FOG_WATER
			// sea: cool slate haze near the pier (no warm sun wash over the water), normal haze at the horizon
			vec3 cw = fogColor * IW_FOG_COOL * IW_FOG_WATER_K.x;
			c = mix( min( c, cw * ( 1.0 + 0.35 * iwSunRamp( d ) ) ), c, smoothstep( IW_FOG_WATER_K.y, IW_FOG_WATER_K.z, d ) );
			#endif
			return c;
		}
		// Equivalent exp2 depth: fogDensity^2 * D^2 == optical depth (see header).
		float iwFogEqDepth() {
			return sqrt( max( - log( max( 1.0 - iwFogFactor(), 1e-6 ) ), 0.0 ) ) / max( fogDensity, 1e-6 );
		}
		#define fogColor iwFogColorAt()
		#define vFogDepth iwFogEqDepth()
	#endif
#endif
`;
}
const FOG_FRAGMENT = /* glsl */`
#ifdef USE_FOG
	#ifdef FOG_EXP2
		float fogFactor = iwFogFactor();
	#else
		float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
	#endif
	gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
#endif
`;

// Sun cascades: see header. 9 bilinear-compare taps on a 3x3 grid (= smooth 4x4 tent).
const SUN_SHADOW_FNS = /* glsl */`
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS >= 2 && defined( SHADOWMAP_TYPE_PCF )
float iwPCF9( sampler2DShadow map, vec2 size, float radius, vec3 c ) {
	vec2 t = radius / size;
	float s = 0.0;
	s += texture( map, vec3( c.xy + vec2( -t.x, -t.y ), c.z ) );
	s += texture( map, vec3( c.xy + vec2( 0.0, -t.y ), c.z ) );
	s += texture( map, vec3( c.xy + vec2( t.x, -t.y ), c.z ) );
	s += texture( map, vec3( c.xy + vec2( -t.x, 0.0 ), c.z ) );
	s += texture( map, vec3( c.xy, c.z ) ) * 2.0;
	s += texture( map, vec3( c.xy + vec2( t.x, 0.0 ), c.z ) );
	s += texture( map, vec3( c.xy + vec2( -t.x, t.y ), c.z ) );
	s += texture( map, vec3( c.xy + vec2( 0.0, t.y ), c.z ) );
	s += texture( map, vec3( c.xy + vec2( t.x, t.y ), c.z ) );
	return s * 0.1;
}
float iwSunShadow() {
	DirectionalLightShadow s0 = directionalLightShadows[ 0 ];
	DirectionalLightShadow s1 = directionalLightShadows[ 1 ];
	vec3 p0 = vDirectionalShadowCoord[ 0 ].xyz / vDirectionalShadowCoord[ 0 ].w;
	vec3 p1 = vDirectionalShadowCoord[ 1 ].xyz / vDirectionalShadowCoord[ 1 ].w;
	p0.z += s0.shadowBias;
	p1.z += s1.shadowBias;
	vec2 e0 = abs( p0.xy - 0.5 ) * 2.0;
	float wFar = smoothstep( 0.80, 0.96, max( e0.x, e0.y ) );
	if ( p0.z > 1.0 || p0.z < 0.0 ) wFar = 1.0;
	float sh = 1.0;
	if ( wFar < 1.0 ) sh = iwPCF9( directionalShadowMap[ 0 ], s0.shadowMapSize, s0.shadowRadius, p0 );
	if ( wFar > 0.0 ) {
		vec2 e1 = abs( p1.xy - 0.5 ) * 2.0;
		float out1 = smoothstep( 0.90, 0.995, max( e1.x, e1.y ) );
		if ( p1.z > 1.0 || p1.z < 0.0 ) out1 = 1.0;
		float far = out1 < 1.0 ? iwPCF9( directionalShadowMap[ 1 ], s1.shadowMapSize, s1.shadowRadius, p1 ) : 1.0;
		far = mix( far, 1.0, out1 );
		sh = mix( sh, far, wFar );
	}
	return mix( 1.0, sh, s0.shadowIntensity );
}
#endif
`;

const DIR_BLOCK_STOCK = `#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )
	DirectionalLight directionalLight;
	#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
	DirectionalLightShadow directionalLightShadow;
	#endif
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_DIR_LIGHTS; i ++ ) {
		directionalLight = directionalLights[ i ];
		getDirectionalLightInfo( directionalLight, directLight );
		#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_DIR_LIGHT_SHADOWS )
		directionalLightShadow = directionalLightShadows[ i ];
		directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;
		#endif
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif`;

const DIR_BLOCK_IW = `#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )
	DirectionalLight directionalLight;
	#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
	DirectionalLightShadow directionalLightShadow;
	#endif
	#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS >= 2 && defined( SHADOWMAP_TYPE_PCF )
		// IRONWAKE: lights 0+1 are the two sun cascades -> one light, blended shadow.
		directionalLight = directionalLights[ 0 ];
		getDirectionalLightInfo( directionalLight, directLight );
		directLight.color *= ( directLight.visible && receiveShadow ) ? iwSunShadow() : 1.0;
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_DIR_LIGHTS; i ++ ) {
			#if ( UNROLLED_LOOP_INDEX >= 2 )
			directionalLight = directionalLights[ i ];
			getDirectionalLightInfo( directionalLight, directLight );
			#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_DIR_LIGHT_SHADOWS )
			directionalLightShadow = directionalLightShadows[ i ];
			directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;
			#endif
			RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
			#endif
		}
		#pragma unroll_loop_end
	#else
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_DIR_LIGHTS; i ++ ) {
		directionalLight = directionalLights[ i ];
		getDirectionalLightInfo( directionalLight, directLight );
		#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_DIR_LIGHT_SHADOWS )
		directionalLightShadow = directionalLightShadows[ i ];
		directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;
		#endif
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
	#endif
#endif`;

let installed = null;
/**
 * Patch THREE.ShaderChunk once (before any material compiles). Returns
 * { fog: bool, cascades: bool } telling which patches applied.
 */
export function installAtmosphereChunks() {
  if (installed) return installed;
  // shared mood uniforms: into the library entry (custom shaders merge it) and into the already
  // merged uniform sets of the built-in materials
  THREE.UniformsLib.fog.uIwA = atmosUniform;
  for (const k in THREE.ShaderLib) {
    const u = THREE.ShaderLib[k].uniforms;
    if (u && u.fogColor) u.uIwA = atmosUniform;
  }
  const SC = THREE.ShaderChunk;
  SC.fog_pars_vertex = FOG_PARS_VERTEX;
  SC.fog_vertex = FOG_VERTEX;
  SC.fog_pars_fragment = fogParsFragment();
  SC.fog_fragment = FOG_FRAGMENT;
  let cascades = false;
  if (SC.lights_fragment_begin.includes(DIR_BLOCK_STOCK)) {
    SC.lights_fragment_begin = SC.lights_fragment_begin.replace(DIR_BLOCK_STOCK, DIR_BLOCK_IW);
    SC.shadowmap_pars_fragment = SC.shadowmap_pars_fragment + '\n' + SUN_SHADOW_FNS;
    cascades = true;
  } else {
    console.warn('[atmosphere] lights_fragment_begin changed upstream; sun cascades disabled (single shadow map).');
  }
  installed = { fog: true, cascades };
  return installed;
}

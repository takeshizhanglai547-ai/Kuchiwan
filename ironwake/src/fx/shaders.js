// src/fx/shaders.js — GLSL for the particle batch (owner: weapons/VFX artist).
//
// ONE instanced batch draws every particle, sorted back-to-front on the CPU and blended with
// PREMULTIPLIED alpha (ONE, ONE_MINUS_SRC_ALPHA). Each particle outputs (rgb*a, a*(1-add)):
// add = 0 is a normal 'over' blend (smoke, dust), add = 1 is purely additive (fire, sparks,
// flashes), anything between is a glowing-but-occluding layer (a cooling fireball). This keeps
// fire inside smoke correctly layered without a second batch.
//
// Per-instance attributes
//   iPos   vec3  world position (stretched shapes: the HEAD of the streak)
//   iAxis  vec3  velocity (m/s) for stretched shapes | plane normal for oriented quads
//   iColor vec4  rgb (HDR, > 1 blooms) + alpha
//   iSize  vec4  size (m), rotation (rad), stretch (>0 velocity streak, 0 billboard,
//                <0 oriented quad facing iAxis), shape id
//   iExtra vec4  heat 0..1 (fire ramp), additive 0..1, erosion threshold 0..1,
//                variant + 16*lit + 32*nosoft + 64*seed (seed 0..255: per-particle noise offset)
// Shapes: 0 glow  1 spark streak  2 puff (lit smoke / fire, atlas)  3 star flash (atlas)
//         4 ring  5 chunk (atlas silhouette)  6 anamorphic flare  7 electric bolt segment
//         8 fire  volumetric FLIPBOOK (fx_fire.jpg, 8x8): iExtra.z = flipbook phase 0..1 (the
//                 part's `erode` range), iExtra.x = temperature multiplier; frame-blended, lit
//                 from above (sprites stay near-upright), odd variants mirror horizontally.
//         9 jet   booster EXHAUST CORE (combat r3): iPos = nozzle exit, iAxis = exhaust vector whose
//                 length is the jet length (m), size = half width (m), heat = thrust level. The quad
//                 is built in view space from the exit to the tail projected onto the exit's depth
//                 plane and never shorter than JET_MIN_PX on screen, so a jet pointing (almost) at
//                 the camera still reads as a flame (down-screen) instead of collapsing into a
//                 glare disc. White-hot core cone -> #FFB04A -> #FF6A1A -> #7A2A10, scrolling
//                 turbulence, ragged tip, faint shock diamonds at high thrust.
//
//                 (wave B) an assault boost seen from behind draws the SAME jet as a short stack of
//                 variant-2 GAS SLICES along the exhaust axis (fx.jet `slices`): each slice is a torn,
//                 turbulent disc, cooler and wider down the plume, so parallax gives a volume.
//
// Local light (wave B): smoke, dust, soot and chunks are lit by the two pooled flash lights AND by up
// to four shader-only EMBER GLOWS (fx.glow: burning wrecks, ember columns). Evaluated per vertex
// (irradiance + mean direction), so big overlapping billows pay nothing per fragment.
//
// Sprite-edge guarantees (combat r1 tells: visible quad borders, round discs):
//   * every shape is multiplied by a border WINDOW that is exactly 0 at the quad edge
//   * puffs erode their silhouette with TWO noises (atlas detail + a per-particle offset into the
//     tileable fBm of fx_misc), so no two puffs share an outline and none reads as a disc
//   * soft particles average the scene-depth fade over a 5-tap cross (4 px) and hot fire keeps a
//     floor, so a depth discontinuity (an MT silhouette inside the fireball) never prints a 1-px step
//   * thin streaks never rasterise below ~2.2 px wide: thinner ones keep their energy as alpha
//     (no beaded / stippled sub-pixel sparks)
//   * dev flag &fxdebug=edges (IW_FX_DEBUG_EDGES) paints magenta any fragment with
//     max(|p.x|,|p.y|) > 0.97 and alpha > 0.01, i.e. a shape that is not zero at its border.
export const SHAPE = { glow: 0, spark: 1, puff: 2, star: 3, ring: 4, chunk: 5, flare: 6, bolt: 7, fire: 8, jet: 9 };

export const PARTICLE_VERT = /* glsl */`
attribute vec3 iPos; attribute vec3 iAxis; attribute vec4 iColor; attribute vec4 iSize; attribute vec4 iExtra;
varying vec4 vColor; varying vec2 vUv; varying vec4 vExtra; varying vec2 vRot;
varying float vShape; varying float vViewZ; varying float vSoft; varying float vHalf; varying float vSheet;
varying vec3 vFlE; varying vec3 vFlD;
uniform vec4 uFlP[6];   // local lights: view-space position, decay exponent
uniform vec4 uFlC[6];   // colour x intensity, range (0 = off)
uniform float uPixel;   // view-space metres per pixel at 1 m (min on-screen size of small sparks)
const float JET_MIN_PX = 28.0;   // exhaust jets are never shorter than this on screen
const float SPARK_LMAX = 2.2;    // m of path a slow spark trail keeps (curves under gravity)
#include <fog_pars_vertex>
void main() {
  vUv = uv;
  vColor = iColor;
  vExtra = iExtra;
  vShape = iSize.w;
  float size = iSize.x, rot = iSize.y, stretch = iSize.z;
  vec2 corner = position.xy;
  vec4 mvPosition;
  vRot = vec2(1.0, 0.0);
  vSheet = stretch < 0.0 ? 1.0 : 0.0;
  float c = cos(rot), s = sin(rot);
  if (iSize.w > 8.5) {
    // exhaust jet: exit -> tail, the tail projected onto the exit's depth plane
    vec4 H = modelViewMatrix * vec4(iPos, 1.0);
    vec4 T = modelViewMatrix * vec4(iPos + iAxis, 1.0);
    float hz = max(-H.z, 0.1), tz = max(-T.z, 0.1);
    float L = max(length(iAxis), 1e-3);
    // combat r4: view alignment of the jet axis (1 = looking straight down / up the jet). A side-on
    // jet is the flat blade below; end-on it fades out (it would only be a flat 2D sliver
    // splayed by the min-length rule: 'antlers'; fade (1-|cos|)^1.1) and the soft EXIT DISC (variant 1) takes over
    // when the jet points at the lens; the ray-marched lathe plume (fx/flame.js) carries the volume
    vec3 jdv = (modelViewMatrix * vec4(iAxis, 0.0)).xyz / L;
    float cosV = dot(jdv, normalize(H.xyz));                 // < 0: the jet points toward the camera
    float px = uPixel * hz;
    if (mod(floor(iExtra.w + 0.25), 16.0) > 0.5) {
      // nozzle-exit disc: radius = size, pulled 0.6 m toward the eye (clears the bell lip)
      float hl = length(H.xyz);
      mvPosition = H;
      mvPosition.xyz *= 1.0 - min(0.6, hl * 0.3) / max(hl, 1e-3);
      float R = max(size * 1.5, 3.0 * px);
      mvPosition.xy += corner * 2.0 * R;
      bool slice = mod(floor(iExtra.w + 0.25), 16.0) > 1.5;
      vColor.a *= slice ? smoothstep(0.15, 0.6, abs(cosV)) : smoothstep(0.4, 0.9, -cosV);
      vRot = vec2(slice ? -2.0 : -1.0, -cosV);
      size = R * 2.0;
    } else {
      vec2 d = T.xy * (hz / tz) - H.xy;
      float Ls = length(d);
      vec2 dir = Ls > 1e-4 ? d / Ls : vec2(0.0, -1.0);
      float endOn = 1.0 - clamp(Ls / L, 0.0, 1.0);
      float Lu = max(Ls, JET_MIN_PX * px);
      float w = max(size * (1.0 + 0.35 * endOn), 2.5 * px);   // looking down the jet: the near part is fatter
      float back = w * 0.8;                                    // hot rounded cap just behind the exit
      vec2 perp = vec2(dir.y, -dir.x);                         // (perp, dir) keeps the quad front-facing
      float t = corner.y + 0.5;                                // 0 exit .. 1 tail
      mvPosition = H;
      mvPosition.xy += dir * (t * (Lu + back) - back) + perp * corner.x * 2.0 * w;
      mvPosition.z += min(1.0, hz * 0.03);                     // a hair toward the camera: clears the bell lip
      vRot = vec2(back / (Lu + back), endOn);
      vColor.a *= pow(max(1.0 - abs(cosV), 0.0), 1.1);
      size = w * 2.0;
    }
    vSoft = L;   // jets are nosoft: vSoft carries the jet length (m) for the shock-diamond spacing
  } else if (stretch < 0.0) {
    // world-oriented quad (ground rings, shock discs): plane perpendicular to iAxis
    vec3 n = normalize(iAxis + vec3(0.0, 1e-5, 0.0));
    vec3 t = abs(n.y) < 0.99 ? normalize(cross(n, vec3(0.0, 1.0, 0.0))) : normalize(cross(n, vec3(1.0, 0.0, 0.0)));
    vec3 b = cross(n, t);
    vec3 off = (t * (c * corner.x - s * corner.y) + b * (s * corner.x + c * corner.y)) * size;
    mvPosition = modelViewMatrix * vec4(iPos + off, 1.0);
    vRot = vec2(c, s);
    vSoft = clamp(size * 0.06, 0.12, 1.5);
    // combat r4: sheets vanish at grazing angles (a ground sheet seen from a low chase camera
    // squeezed its atlas silhouette into a paper cutout); vSheet = 1 + facing
    vec3 nv = normalize((modelViewMatrix * vec4(n, 0.0)).xyz);
    vSheet = 1.0 + smoothstep(0.2, 0.6, abs(dot(nv, normalize(mvPosition.xyz))));
  } else {
    mvPosition = modelViewMatrix * vec4(iPos, 1.0);
    float px = uPixel * max(-mvPosition.z, 0.1);
    bool thin = iSize.w < 1.5 || (iSize.w > 6.5 && iSize.w < 7.5);   // glows, sparks, bolts
    if (thin) {
      // never thinner than ~2.2 px: a sub-pixel quad rasterises as a dotted line. The extra width
      // is paid for with alpha (energy conserving), so far sparks dim instead of beading.
      float minS = 2.2 * px;
      if (size < minS) { vColor.a *= size / minS; size = minS; }
    }
    vec3 vv = (modelViewMatrix * vec4(iAxis, 0.0)).xyz;
    float vl = length(vv.xy);
    float sp = length(iAxis);
    if (stretch > 0.0 && iSize.w > 0.5 && iSize.w < 1.5 && sp > 1e-3) {
      // SPARK: a curved, tapered trail (combat r2: straight constant-width rods). The strip
      // (subdivided along its length) follows the spark's ballistic path BACK in time over the
      // shutter "stretch" (s): p(-tau) = p - v tau - g tau^2 / 2 (g = iExtra.z * 100 m/s^2), so
      // falling sparks bend; the width tapers from the head to ~0 at the tail.
      // trail time: the shutter for fast sparks; slow ones (after drag) keep up to SPARK_LMAX m of
      // their path, which is where gravity visibly bends it; never longer than the spark's age
      // (iSize.y carries the age for sparks)
      float g = iExtra.z * 100.0;
      float f = 0.5 - corner.y;                       // 0 head .. 1 tail
      float T = min(max(stretch, min(SPARK_LMAX / sp, 0.3)), rot + 0.02) + 0.6 * size / sp;
      float tau = f * T;
      vec3 pw = iPos - iAxis * tau - vec3(0.0, 0.5 * g * tau * tau, 0.0);
      mvPosition = modelViewMatrix * vec4(pw, 1.0);
      vec3 tv = (modelViewMatrix * vec4(iAxis + vec3(0.0, g * tau, 0.0), 0.0)).xyz;   // toward the head
      float tl = length(tv.xy);
      vec2 hy = tl > 1e-5 ? tv.xy / tl : vec2(0.0, 1.0);
      vec2 hx = vec2(hy.y, -hy.x);
      float wv = size * (1.0 - 0.8 * f), wmin = 1.6 * uPixel * max(-mvPosition.z, 0.1);
      if (wv < wmin) { vColor.a *= wv / wmin; wv = wmin; }   // thin tail: fade, never sub-pixel beads
      mvPosition.xy += hx * corner.x * wv;
      vSoft = 0.15;
    } else if (stretch > 0.0 && vl > 1e-4) {
      // head at iPos, tail trails back along -velocity (length grows with speed)
      vec2 ay = vv.xy / vl; vec2 ax = vec2(ay.y, -ay.x);
      mvPosition.xy += ax * corner.x * size + ay * (corner.y - 0.5) * (size + vl * stretch);
      vSoft = iSize.w > 1.5 && iSize.w < 2.5 ? clamp(size * 0.3, 0.25, 4.0) : 0.15;
      vSheet = 3.0;   // velocity-streaked puff: soft elliptical outline (no stretched atlas arrowheads)
    } else {
      mvPosition.xy += vec2(c * corner.x - s * corner.y, s * corner.x + c * corner.y) * size;
      vRot = vec2(c, s);
      vSoft = iSize.w > 7.5 ? clamp(size * 0.15, 0.25, 3.0) : clamp(size * 0.3, 0.25, 5.0);
    }
  }
  // flashes (glow / star / flare, nosoft) are pulled toward the eye along the view ray by half their
  // size: same screen footprint, but a muzzle / exit / impact flash is never half-buried in the
  // hull it fires from (combat r2: the QB flare hid behind the arm)
  float fv = iExtra.w + 0.25; fv -= floor(fv / 64.0) * 64.0;
  if (fv > 31.5 && (iSize.w < 0.5 || (iSize.w > 2.5 && iSize.w < 3.5) || (iSize.w > 5.5 && iSize.w < 6.5))) {
    float dl = length(mvPosition.xyz);
    mvPosition.xyz *= 1.0 - min(size * 0.5, dl * 0.4) / max(dl, 1e-3);
  }
  vHalf = size * 0.5;
  vViewZ = -mvPosition.z;
  vFlE = vec3(0.0); vFlD = vec3(0.0, 0.0, 1e-3);
  if ((iSize.w > 1.5 && iSize.w < 2.5) || (iSize.w > 4.5 && iSize.w < 5.5) || (iSize.w > 7.5 && iSize.w < 8.5)) {
    for (int k = 0; k < 6; k++) {
      if (uFlC[k].w <= 0.0) continue;
      vec3 L = uFlP[k].xyz - mvPosition.xyz;
      float d = length(L), wn = clamp(1.0 - pow(d / uFlC[k].w, 4.0), 0.0, 1.0);
      vec3 e = uFlC[k].rgb * pow(max(d, 2.5), -uFlP[k].w) * wn * wn;
      vFlE += e; vFlD += L * (dot(e, vec3(0.3, 0.6, 0.1)) / max(d, 0.5));
    }
    // soft shoulder: a puff right on the light keeps its shading instead of clipping to white
    vFlE /= 1.0 + dot(vFlE, vec3(0.3, 0.6, 0.1)) * 0.06;
  }
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

export function particleFrag(softGLSL) {
  return /* glsl */`
uniform sampler2D tPuff; uniform sampler2D tMisc; uniform sampler2D tFire;
uniform vec3 uSunView; uniform vec3 uSunCol; uniform vec3 uAmbTop; uniform vec3 uAmbBot;
uniform float uFireGain; uniform float uTime;
varying vec4 vColor; varying vec2 vUv; varying vec4 vExtra; varying vec2 vRot;
varying float vShape; varying float vViewZ; varying float vSoft; varying float vHalf; varying float vSheet;
varying vec3 vFlE; varying vec3 vFlD;
${softGLSL || ''}
#include <fog_pars_fragment>

// benchmark s5 combustion ramp: fade #7A2A10 -> outer #FF6A1A -> mid #FFB04A -> core #FFF4D6
vec3 fireRamp(float t) {
  vec3 c0 = vec3(0.194, 0.023, 0.005);   // #7A2A10 (linear)
  vec3 c1 = vec3(1.0, 0.144, 0.010);     // #FF6A1A
  vec3 c2 = vec3(1.0, 0.434, 0.068);     // #FFB04A
  vec3 c3 = vec3(1.0, 0.905, 0.672);     // #FFF4D6
  vec3 c = mix(c0, c1, smoothstep(0.0, 0.3, t));
  c = mix(c, c2, smoothstep(0.3, 0.7, t));
  c = mix(c, c3, smoothstep(0.88, 1.0, t));   // white-hot only in the very core
  return c * (0.25 + 1.9 * t);
}

// fireball ramp: same palette, but most of the temperature range sits in the deep, saturated
// #FF6A1A band (AgX turns a bright #FFB04A ball into pastel khaki); only the hottest knots climb
// through #FFB04A to #FFF4D6 and bloom. Intensity spans ~40x from the cool rim to the core.
vec3 fireRampHdr(float t) {
  vec3 c0 = vec3(0.194, 0.023, 0.005);   // #7A2A10
  vec3 c1 = vec3(1.0, 0.144, 0.010);     // #FF6A1A
  vec3 c2 = vec3(1.0, 0.434, 0.068);     // #FFB04A
  vec3 c3 = vec3(1.0, 0.63, 0.254);      // #FFD08A (r3: a near-white hot band went cyan-white under AgX)
  vec3 c = mix(c0, c1, smoothstep(0.05, 0.42, t));
  c = mix(c, c2, smoothstep(0.58, 0.86, t));
  c = mix(c, c3, smoothstep(0.9, 1.0, t));
  return c * (0.08 + 0.5 * t + 2.4 * t * t * t);
}

vec2 cell(float v, float cols, float rows, vec2 uv) {
  float cx = mod(v, cols), cy = floor(v / cols);
  return vec2((cx + uv.x) / cols, 1.0 - (cy + 1.0 - uv.y) / rows);
}

// per-particle tileable fBm (fx_misc alpha), contrast-stretched to ~0..1 (mean 0.5);
// sOff = this particle's random offset into the tile
float pnoise(vec2 uv, vec2 sOff, float freq) { return clamp(0.5 + (texture2D(tMisc, uv * freq + sOff).a * 2.0 - 1.5) * 2.0, 0.0, 1.0); }

// radiance of a unit-albedo puff under the local lights; n = view-space normal, thin = 0 dense .. 1
// thin (thin smoke lets the fire behind / inside it through)
vec3 flashLit(vec3 n, float thin) {
  float k = clamp(dot(n, normalize(vFlD)) * 0.6 + 0.4, 0.0, 1.0);
  return vFlE * 0.318 * (k * k + 0.12 + 0.3 * thin);
}
#ifdef IW_ATMOS
  #define IW_FX_LVL IW_SCENE_LIGHT   // unlit albedo sprites follow the mood (night / furnace: dark)
#else
  #define IW_FX_LVL vec3(1.0)
#endif

void main() {
  int shape = int(vShape + 0.5);
  vec3 rgb = vColor.rgb;
  float a = vColor.a;
  float heat = vExtra.x;
  float addK = vExtra.y;
  float erode = vExtra.z;
  float vf = vExtra.w + 0.25;
  float seed = floor(vf / 64.0); vf -= seed * 64.0;
  float nosoft = step(31.5, vf); vf -= nosoft * 32.0;
  float lit = step(15.5, vf); float variant = floor(vf - lit * 16.0);
  vec2 sOff = vec2(fract(seed * 0.618034), fract(seed * 0.381966 + 0.27));
  vec2 p = vUv * 2.0 - 1.0;
  float r2 = dot(p, p);
  float hotFloor = 0.0;                   // soft-fade floor (hot fire keeps glowing through geometry)
  if (shape == 0) {                       // soft glow with a hot core
    float g = exp(-r2 * 4.5) * (1.0 - smoothstep(0.45, 1.0, r2));
    rgb *= 1.0 + heat * 3.0 * exp(-r2 * 26.0);
    a *= g;
  } else if (shape == 1 || shape == 7) {  // spark streak / electric bolt
    float across = abs(p.x);
    float along = vUv.y;                  // 1 = head
    float w = shape == 7 ? 9.0 : 5.0;
    float g = exp(-across * across * w) * (1.0 - smoothstep(0.6, 1.0, across));
    // brightness falls off toward the tail (a cooling streak), the head itself is rounded off
    float taper = shape == 7 ? smoothstep(0.0, 0.08, along) * smoothstep(1.0, 0.92, along)
                             : smoothstep(0.0, 0.75, along) * (0.3 + 0.7 * along * along) * smoothstep(1.0, 0.9, along);
    rgb += vec3(1.0, 0.9, 0.7) * heat * 1.1 * exp(-across * across * 40.0) * taper;
    a *= g * taper;
  } else if (shape == 2) {                // lit billow puff / fire
    vec4 t = texture2D(tPuff, cell(variant, 4.0, 2.0, vUv));
    float d = t.r, det = t.a * 2.0 - 1.0;   // alpha stores 0.5 + 0.5 * detail (0..1)
    // NOISE-DRIVEN erosion (no expanding disc): the atlas detail and a per-particle fBm both
    // eat into the density, so the silhouette tears into wisps and every puff has its own outline
    float n2 = pnoise(vUv, sOff, 0.55);
    float nz = clamp(0.55 * det + 0.45 * n2, 0.0, 1.0);
    // SOFT-BAND erosion (combat r3: a narrow threshold printed cookie-cutter / torn-paper
    // silhouettes): the threshold opens the noise-modulated density over a wide band that widens
    // as the puff ages, times a radial (1-r^2)^1.5 falloff, so no part of the outline is a step
    float dd = d * (0.45 + 1.1 * nz) - heat * 0.12 * (1.0 - nz);
    float band = 0.2 + 0.3 * erode;
    float m = smoothstep(max(erode - 0.4 * band, 0.0), erode + band, dd);
    float rad = clamp(1.0 - r2, 0.0, 1.0);
    a *= min(1.0, m * (0.3 + 0.7 * smoothstep(0.0, 0.75, d)) * rad * sqrt(rad) * (0.85 + 0.5 * nz) * 1.3);
    // combat r4 (S tell: torn-atlas 'bird' silhouettes lying on the slab): world-aligned sheets
    // (vSheet 1..2) and velocity-streaked puffs (vSheet 3) never show the atlas cell outline. Their
    // silhouette is a radial (1-r^2)^1.5 window whose radius wobbles with a low-frequency
    // per-particle fBm (>= r, so still 0 at the quad border); the atlas only modulates the inside.
    // Sheets also fade out at grazing view angles and stay faint (<= 0.3).
    if (vSheet > 0.5) {
      float wob = pnoise(vUv, sOff + 0.43, 0.3);
      float rw = clamp(1.0 - r2 * (1.0 + 1.1 * wob), 0.0, 1.0);
      float body = rw * sqrt(rw) * (0.6 + 0.4 * nz) * mix(1.0, 0.45 + 0.55 * m, 0.6) * (1.0 - 0.45 * erode);
      if (vSheet < 2.5) a = vColor.a * min(0.3, body * 1.15) * clamp(vSheet - 1.0, 0.0, 1.0);
      else {
        // streaked dust: filaments ALONG the motion (x across, y along the streak), so a fast
        // puff reads as torn spray, never as one smooth petal
        float fil = pnoise(vec2(vUv.x * 2.6, vUv.y * 0.45), sOff + 0.17, 1.0);
        a = vColor.a * min(1.0, body * (0.25 + 1.3 * fil * fil) * 0.9);
      }
    }
    vec2 nt = t.gb * 2.0 - 1.0;
    vec2 nv = vec2(vRot.x * nt.x - vRot.y * nt.y, vRot.y * nt.x + vRot.x * nt.y);
    vec3 n = vec3(nv, sqrt(max(0.08, 1.0 - dot(nv, nv))));
    float ndl = dot(normalize(n), uSunView);
    float wrap = clamp(ndl * 0.55 + 0.45, 0.0, 1.0);
    // dusk backlight: thin edges glow when the sun is behind the smoke
    float scatter = pow(clamp(-uSunView.z, 0.0, 1.0), 3.0) * (1.0 - d) * 0.6;
    vec3 amb = mix(uAmbBot, uAmbTop, clamp(n.y * 0.5 + 0.5, 0.0, 1.0));
    // thick cores self-shadow a little (volume read instead of a flat card)
    float occl = 0.78 + 0.22 * (1.0 - d);
    vec3 litC = rgb * (amb * occl + uSunCol * (wrap * wrap + scatter));
    vec3 unlitC = rgb * (0.5 + 0.7 * wrap) * IW_FX_LVL;
    rgb = mix(unlitC, litC, lit) + rgb * flashLit(normalize(n), 1.0 - d);
    // fire: temperature from the density core, broken up by detail noise
    if (heat > 0.001) {
      float temp = clamp(heat * (0.15 + 1.0 * d * d) * (0.45 + 1.1 * nz) - (1.0 - nz) * 0.2 * (1.0 - heat), 0.0, 1.0);
      rgb += fireRamp(temp) * uFireGain * smoothstep(0.02, 0.3, temp);
      hotFloor = 0.3 * smoothstep(0.4, 0.8, heat);
    }
  } else if (shape == 3) {                // star-shaped muzzle flash
    float sv = texture2D(tMisc, cell(mod(variant, 4.0), 2.0, 2.0, vUv)).r;
    float hot = sv * sv;
    rgb = mix(rgb, vec3(max(rgb.r, max(rgb.g, rgb.b))) * vec3(1.0, 0.97, 0.9), hot * 0.65) * (0.6 + 1.6 * hot);
    a *= sv;
  } else if (shape == 4) {                // ring with noisy breakup
    float r = sqrt(r2);
    float w = 0.05 + 0.06 * erode;
    // a pressure FRONT: crisp leading edge, dust torn into radial streaks behind it (a symmetric
    // gaussian band read as a flat glowing coin lying on the slab)
    float ang = atan(p.y, p.x);
    float nz = texture2D(tMisc, vec2(ang * 0.159 + variant * 0.13 + sOff.x, r * 0.35 + variant * 0.21)).a * 2.0 - 1.0;
    float dr = r - 0.76 - 0.12 * smoothstep(0.3, 0.76, nz);   // the front itself is ragged
    float ring = dr > 0.0 ? exp(-pow(dr / (w * 0.32), 2.0)) : exp(dr / (w * 1.15));
    float st = texture2D(tMisc, vec2(ang * 1.273 + variant * 0.31 + sOff.x, r * 0.12 + variant * 0.17)).a * 2.0 - 1.0;
    ring *= (0.12 + 0.95 * smoothstep(0.32, 0.74, nz)) * (0.35 + 0.9 * smoothstep(0.3, 0.75, st));   // (tMisc.a spans ~0.25..0.8 here)
    rgb *= 1.0 + heat * 2.0 * ring;
    a *= ring * (1.0 - smoothstep(0.92, 1.0, r)) + (1.0 - smoothstep(0.0, 0.8, r)) * 0.03 * heat;
  } else if (shape == 5) {                // debris chunk / casing silhouette
    float sv = texture2D(tMisc, cell(variant, 4.0, 4.0, vUv) * vec2(1.0, 1.0)).b;
    float inside = smoothstep(0.02, 0.07, sv);
    float shade = clamp((sv - 0.08) / 0.92, 0.0, 1.0);
    rgb *= (0.3 + 0.9 * shade) * (IW_FX_LVL + vFlE * 0.25);
    rgb += fireRamp(heat) * heat;
    a *= inside;
  } else if (shape == 8) {                // volumetric fireball / smoke flipbook (64 frames, blended)
    float ph = clamp(erode, 0.0, 1.0) * 63.0;
    float f0 = floor(ph), f1 = min(f0 + 1.0, 63.0), fb = ph - f0;
    vec2 fu = vec2(mod(variant, 2.0) > 0.5 ? 1.0 - vUv.x : vUv.x, vUv.y);
    vec3 s = mix(texture2D(tFire, cell(f0, 8.0, 8.0, fu)).rgb, texture2D(tFire, cell(f1, 8.0, 8.0, fu)).rgb, fb);
    // per-particle breakup: two octaves of fBm at this sprite's own offset
    // (r3: lower frequencies -> a few large hot lobes and soot lanes instead of popcorn knots)
    float nA = pnoise(fu, sOff, 0.42), nB = pnoise(fu, sOff + 0.37, 1.15), nC = pnoise(fu, sOff + 0.71, 2.6);
    float nz = 0.64 * nA + 0.36 * nB;                          // ~0..1, mean 0.5
    // ragged rim: thin outer opacity is eaten by noise (no clean pyroclastic disc edge)
    float op = s.r;
    op *= smoothstep(0.0, 0.35, op + (nz - 0.5) * 0.5);
    a *= op;
    float lt = s.b;
    // baked light comes from the sprite's top: sun term follows the real sun's height
    float sunUp = clamp(uSunView.y * 0.6 + 0.55, 0.25, 1.0);
    vec3 amb = mix(uAmbBot, uAmbTop, 0.35 + 0.5 * lt);
    vec3 litC = rgb * (amb * (0.4 + 0.6 * lt) + uSunCol * lt * lt * sunUp * 1.4);
    vec3 fn = normalize(vec3(p.x, p.y + (lt - 0.5) * 0.5, sqrt(max(0.15, 1.0 - r2))));
    rgb = mix(rgb * (0.35 + 0.8 * lt) * IW_FX_LVL, litC, lit) + rgb * flashLit(fn, 1.0 - s.r) * (0.35 + 0.9 * lt);
    // temperature: contrast-stretched and interleaved with soot lanes (no uniform peach ball)
    float temp = clamp(pow(s.g, 1.5) * heat, 0.0, 1.0);
    float sootLane = smoothstep(0.2, 0.74, nz + (temp - 0.5) * 0.6);
    temp = clamp(temp * mix(0.25, 1.06, sootLane) * (0.88 + 0.24 * nC), 0.0, 1.0);
    // hot gas barely scatters sunlight compared with its own emission: no grey veil over the fire
    rgb *= 1.0 - 0.75 * smoothstep(0.15, 0.55, temp);
    // folds between billows glow less than the faces turned to the eye/light (adds depth)
    // (moderate HDR: saturated orange under AgX; only small knots reach white)
    rgb += fireRampHdr(temp) * uFireGain * 1.5 * smoothstep(0.04, 0.4, temp) * (0.55 + 0.45 * lt);
    hotFloor = 0.3 * smoothstep(0.3, 0.7, temp);
  } else if (shape == 9 && vRot.x < -1.5) {   // gas SLICE of an end-on plume (heat = temperature, erode = 0 exit .. 1 tail)
    float tm = mod(uTime, 100.0);
    vec2 q = p + 0.35 * (vec2(texture2D(tMisc, p * 0.21 + sOff + tm * 0.9).a, texture2D(tMisc, p * 0.19 - sOff.yx - tm * 0.7).a) * 2.0 - 1.5);
    float n = pnoise(q, sOff + vec2(tm * 1.7, -tm * 1.1), 0.33), n2 = pnoise(q, sOff - tm * 2.3, 0.9);
    float rr = length(q), nz = 0.6 * n + 0.4 * n2;
    // torn rim: the radius is noise-driven, tongues instead of a disc; the tail frays into shreds
    float body = 1.0 - smoothstep(0.1, 0.35 + 0.65 * nz, rr);
    float shred = smoothstep(0.25 * erode, 0.35 + 0.65 * erode, nz + (1.0 - rr) * 0.25);
    float tmp = clamp(heat * body * (0.55 + 0.7 * nz), 0.0, 1.0);
    rgb = fireRampHdr(tmp) * 1.4 * vColor.rgb;
    a *= body * shred * (1.0 - smoothstep(0.75, 1.0, sqrt(r2)));
  } else if (shape == 9 && vRot.x < -0.5) {   // jet exit DISC (looking into the nozzle, combat r4)
    float tm = mod(uTime, 100.0), lvl = heat;
    // stepped 30 Hz flicker (two noise taps per step), per nozzle
    float st = floor(tm * 30.0);
    float fl = 0.78 + 0.22 * texture2D(tMisc, vec2(st * 0.1373 + sOff.x, sOff.y + st * 0.0391)).a
                    + 0.12 * (texture2D(tMisc, vec2(sOff.y + st * 0.219, sOff.x)).a - 0.5);
    float tmp = exp(-r2 * 6.5);
    vec3 c = mix(vec3(1.0, 0.144, 0.01), vec3(1.0, 0.434, 0.068), smoothstep(0.12, 0.5, tmp));   // #FF6A1A -> #FFB04A
    c = mix(c, vec3(1.0, 0.905, 0.672), smoothstep(0.55, 0.95, tmp));                        // -> #FFF4D6 core
    rgb = c * (0.35 + 3.2 * tmp * tmp) * (0.55 + 0.45 * min(lvl, 1.2)) * vColor.rgb * fl;
    a *= exp(-r2 * 3.2) * (1.0 - smoothstep(0.5, 1.0, sqrt(r2)));
  } else if (shape == 9) {                // booster exhaust jet (see header)
    float u = (vUv.y - vRot.x) / max(1.0 - vRot.x, 1e-3);   // 0 exit .. 1 tail, < 0 = cap
    float uc = max(u, 0.0), x = p.x, lvl = heat, endOn = vRot.y;
    float tm = mod(uTime, 100.0);
    // turbulence streaming out of the bell (two scrolling octaves of the tileable fBm)
    float n1 = texture2D(tMisc, vec2(x * 0.16 + sOff.x, uc * 0.42 - tm * 2.3 + sOff.y)).a * 2.0 - 1.0;
    float n2 = texture2D(tMisc, vec2(x * 0.45 + sOff.y, uc * 1.25 - tm * 4.1 + sOff.x)).a * 2.0 - 1.0;
    float nn = clamp(0.5 + (0.65 * n1 + 0.35 * n2 - 0.5) * 2.4, 0.0, 1.0);   // ~0..1
    // outer flame: swells just past the exit, necks and frays toward a ragged, flickering tip
    float ro = (0.42 + 0.4 * sin(min(uc * 2.6, 1.5708))) * (1.0 - 0.35 * smoothstep(0.45, 1.0, uc)) * (0.75 + 0.5 * nn);
    float tip = 1.0 - smoothstep(0.22 + 0.4 * nn, 0.98, uc);
    float outer = exp(-(x * x) / (ro * ro) * 2.6) * tip * (0.3 + 0.85 * nn);
    // white-hot core cone (first ~2/3: 2.5-3 m in a ground boost), and THREE stationary shock
    // diamonds at 0.3 / 0.6 / 0.9 of the core length, 0.25 m long, 1.6x brighter (combat r4: the
    // old periodic ripple was lost inside the saturated core); between the knots the core sits
    // just below white so the knots read
    const float CL = 0.72;
    float rc = 0.22 * pow(max(1.0 - uc / (CL * 1.05), 0.0), 0.7) + 0.02;
    float core = exp(-(x * x) / (rc * rc) * 2.0) * (1.0 - smoothstep(CL * 0.55, CL, uc)) * (0.85 + 0.3 * nn);
    float wd = 0.125 / max(vSoft, 0.3);
    float kn = exp(-pow((uc - CL * 0.3) / wd, 2.0)) + exp(-pow((uc - CL * 0.6) / wd, 2.0)) + 0.7 * exp(-pow((uc - CL * 0.9) / wd, 2.0));
    float dia = kn * exp(-(x * x) / (rc * rc + 0.004) * 1.4) * smoothstep(0.3, 0.65, lvl);
    float cap = smoothstep(-1.0, 0.0, u * (1.0 - vRot.x) / max(vRot.x, 1e-3)) * exp(-x * x * 5.0);
    float temp = clamp(core * mix(1.0, 0.8, smoothstep(0.3, 0.65, lvl)) + outer * (0.6 - 0.44 * uc) + dia * 0.45 + cap * 0.45, 0.0, 1.0);
    // combustion ramp #7A2A10 -> #FF6A1A -> #FFB04A -> #FFF4D6; the outer flame stays at low HDR
    // (saturated orange under AgX), only the core climbs to white (bloom source <= ~8)
    vec3 c = mix(vec3(0.194, 0.023, 0.005), vec3(1.0, 0.144, 0.01), smoothstep(0.0, 0.28, temp));
    c = mix(c, vec3(1.0, 0.434, 0.068), smoothstep(0.3, 0.7, temp));
    c = mix(c, vec3(1.0, 0.905, 0.672), smoothstep(0.75, 0.98, temp));
    float inten = (0.45 + 8.0 * temp * temp * temp) * (0.55 + 0.45 * min(lvl, 1.2)) * (1.0 - 0.25 * endOn) * (1.0 + 0.6 * min(dia, 1.0));
    rgb = c * inten * vColor.rgb;
    a *= clamp(max(outer, core) * (u < 0.0 ? cap : 1.0) + dia * 0.6, 0.0, 1.0);
  } else if (shape == 6) {                // anamorphic flare line (flash accent): windowed to 0 at the border
    float wx = 1.0 - smoothstep(0.35, 0.95, abs(p.x));
    float wy = 1.0 - smoothstep(0.5, 0.95, abs(p.y));
    float g = (exp(-abs(p.y) * 22.0) * exp(-abs(p.x) * 3.0) + exp(-r2 * 30.0) * 0.6) * wx * wy;
    a *= g;
  }
  #ifdef IW_FX_DEBUG_EDGES
    // dev: a shape that is not zero at its border shows magenta (before the safety window)
    if (max(abs(p.x), abs(p.y)) > 0.97 && a > 0.01 && shape != 1 && shape != 7 && shape != 9) { gl_FragColor = vec4(4.0, 0.0, 4.0, 1.0); return; }
  #endif
  // safety window: every quad is exactly 0 at its border (streaks: across only; they taper along)
  vec2 bw = 1.0 - smoothstep(vec2(0.9), vec2(1.0), abs(p));
  a *= (shape == 1 || shape == 7 || shape == 9) ? bw.x : bw.x * bw.y;
  if (a < 0.002) discard;
  // soft particles (scene depth): 5-tap cross average (a depth step becomes a ~4 px ramp)
  #ifdef IW_SOFT
    if (nosoft < 0.5) {
      float sf;
      if (shape == 2 || shape == 8) {
        vec2 px = uIwDepthParams.xy, fc = gl_FragCoord.xy;
        float z0 = texture2D(tIwDepth, fc * px).r;
        float z1 = texture2D(tIwDepth, (fc + vec2(2.0, 0.0)) * px).r;
        float z2 = texture2D(tIwDepth, (fc - vec2(2.0, 0.0)) * px).r;
        float z3 = texture2D(tIwDepth, (fc + vec2(0.0, 2.0)) * px).r;
        float z4 = texture2D(tIwDepth, (fc - vec2(0.0, 2.0)) * px).r;
        float inv = 1.0 / max(vSoft, 1e-3);
        sf = (clamp((z0 - vViewZ) * inv, 0.0, 1.0) * 2.0 + clamp((z1 - vViewZ) * inv, 0.0, 1.0) + clamp((z2 - vViewZ) * inv, 0.0, 1.0)
            + clamp((z3 - vViewZ) * inv, 0.0, 1.0) + clamp((z4 - vViewZ) * inv, 0.0, 1.0)) / 6.0;
        sf = sf * sf * (3.0 - 2.0 * sf);
      } else sf = iwSoftFade(vViewZ, vSoft);
      a *= max(sf, hotFloor);
    }
  #endif
  // near-camera fade, size-aware for big puffs (the chase camera flies through dust / launch smoke)
  float nearA = shape == 2 || shape == 8 ? smoothstep(0.35 * vHalf + 0.4, 1.1 * vHalf + 2.6, vViewZ) : smoothstep(0.6, 2.6, vViewZ);
  a *= nearA;
  #ifdef USE_FOG
    #ifdef FOG_EXP2
      float fogFactor = 1.0 - exp(- fogDensity * fogDensity * vFogDepth * vFogDepth);
    #else
      float fogFactor = smoothstep(fogNear, fogFar, vFogDepth);
    #endif
    rgb = mix(mix(rgb, fogColor, fogFactor), rgb * (1.0 - fogFactor), addK);
  #endif
  gl_FragColor = vec4(rgb * a, a * (1.0 - addK));
}`;
}

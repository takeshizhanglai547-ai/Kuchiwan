// src/render/environment.js — sky, height fog, sun + shadow cascades, ambient/IBL, weather
// (owner: render engineer). Look: four moods over one arena (OVERHAUL §3-4, data in moods.js).
//
// API (game.env):
//   setMood(name, seconds = 4)  crossfade everything to 'dusk' | 'storm' | 'night' | 'furnace'
//                  (0 = snap; unknown name = console.warn, no change). reset() snaps to 'dusk'.
//   mood           name of the current (target) mood
//   lightning(strength = 1, dir?)  one flash: deck interior + distant bolt + haze + key/fill/IBL
//                  pulse (~0.6 s); emits env:lightning {strength, distance}. The storm mood fires
//                  its own every 5-13 s from the 'weather' RNG stream.
//   flash          0..1.. current flash level (light flicker hooks)
//   uniforms       shared uniform objects {uIwA, uWet} updated in place (bind them, never copy)
//   moodState      moods.js state (get(key) / color(key, out)) for systems that follow the mood
//   sun            THREE.DirectionalLight — the key light AND the near shadow cascade
//   sunFar         THREE.DirectionalLight — far cascade (static arena bake; colour 0, shadow only)
//   hemi           THREE.HemisphereLight  — cool sky fill / warm ground bounce
//   focus          THREE.Vector3 the near cascade is centred on (the camera system updates it)
//   sunDir         normalized direction TOWARDS the sun (constant)
//   palette        colours used by fog/sky (other systems may read them)
//   noise          shared 256² RGBA tileable noise texture (userData.shared)
//   weather        { mesh, uniforms } falling ash (hide: game.env.weather.mesh.visible = false)
//   envMap         PMREM texture used as scene.environment (ONE texture for the whole run: the
//                  four pre-baked mood atlases are blended into it, so cached references stay valid)
//   setShadowRange(halfSizeMeters)   near cascade half size (default by quality)
//   rebakeFarShadow()                re-render the static far cascade (after arena changes)
//   setQuality('low'|'medium'|'high') runtime switch (OPTIONS, via game.setQuality): near map
//                                    size + box, far cascade on/off/size (re-baked), ash count
//   preRender(camera)                called by the pipeline right before the scene pass
//
// Shadows: near cascade = 4096² (high) / 2048² (medium, low) box around focus (or around the
// camera when the focus is a far look-at point, e.g. free shot cameras), pushed ~R/2 ahead
// along the view, light-aligned, texel-snapped, updated every frame. Far cascade = one
// 4096²/2048² bake of the static arena (no per-frame cost); low quality skips it. Both are
// blended in the lighting chunk (atmosphere.js). Light count is constant (2 directional +
// 1 hemisphere) at every quality level. The IBL (PMREM of the sky dome) uses a warm
// ground-bounce lower hemisphere (ATMOS.sky.bounce) so shaded rigs keep a readable fill.
// Dev-only: &sun=azimuthDeg,elevationDeg overrides the art-directed sun.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { ATMOS, sunDirection, installAtmosphereChunks, softwareRendererName, setAtmosphere, setAtmosphereFlash, globalUniforms } from './atmosphere.js';
import { createNoiseTexture, createSky, applySkyMood } from './sky.js';
import { MOOD_NAMES, applyMoodOverrides, createMoodState } from './moods.js';
import { createWeather } from './weather.js';

const QUALITY = {
  //        near map, near half size (m), far map, far bake, weather flakes
  low: { nearMap: 2048, nearHalf: 60, farMap: 2048, far: false, flakes: 1800 },
  medium: { nearMap: 2048, nearHalf: 64, farMap: 2048, far: true, flakes: 3800 },
  high: { nearMap: 4096, nearHalf: 70, farMap: 4096, far: true, flakes: 6000 },
};

/**
 * Software rasterizers (SwiftShader, llvmpipe, WARP) render the high pipeline at a few
 * seconds per frame: in normal play (not the test harness) and without an explicit
 * &quality=, drop to 'low' so the game stays playable. Runs in the factory, i.e. before any
 * system's init() reads game.params.quality.
 */
function autoQuality(game) {
  try {
    if (game.params.test) return;
    if (typeof location !== 'undefined' && new URLSearchParams(location.search).has('quality')) return;
    const name = softwareRendererName(game.renderer);
    if (name) {
      game.params.quality = 'low';
      // CPU rasterizers: half resolution is ~2x faster. The canvas is upscaled by the browser.
      game.renderer.setPixelRatio(0.5);
      game.pixelRatioCap = 0.5; // game.setQuality keeps it (fill rate, whatever the level)
      console.info(`[environment] software renderer (${name}) -> quality=low, pixel ratio 0.5`);
    }
  } catch (e) { /* keep the requested quality */ }
}

/** Dev-only: &sun=azimuthDeg,elevationDeg overrides the art-directed sun (before any shader bakes it). */
function devSun() {
  try {
    const v = typeof location !== 'undefined' && new URLSearchParams(location.search).get('sun');
    if (v) {
      const [az, el] = v.split(',').map(Number);
      if (Number.isFinite(az)) ATMOS.sun.azimuthDeg = az;
      if (Number.isFinite(el)) ATMOS.sun.elevationDeg = el;
    }
  } catch (e) { /* keep defaults */ }
  // dev: &mset=storm.fogDensity:0.004,night.sun:6F8FB8 (any moods.js entry)
  try { applyMoodOverrides(new URLSearchParams(location.search).get('mset')); } catch (e) { /* keep tables */ }
  // dev: &atmos=fog.sunStart:500,fog.cap:0.8 (any numeric ATMOS field, before the shaders bake it)
  try {
    const a = typeof location !== 'undefined' && new URLSearchParams(location.search).get('atmos');
    for (const kv of (a || '').split(',').filter(Boolean)) {
      const [path, val] = kv.split(':');
      const keys = path.split('.'), last = keys.pop();
      let o = ATMOS;
      for (const k of keys) o = o && o[k];
      if (o && typeof o[last] === 'number' && Number.isFinite(Number(val))) o[last] = Number(val);
    }
  } catch (e) { /* keep defaults */ }
}

export default function environmentSystem(game) {
  autoQuality(game);
  devSun();
  const S = createMoodState('dusk');
  const palette = { zenith: new THREE.Color(), horizon: new THREE.Color(), ground: new THREE.Color(), fog: new THREE.Color(), sun: new THREE.Color() };
  const sunDir = sunDirection();
  const focus = new THREE.Vector3();
  let Q = QUALITY[game.params.quality] || QUALITY.high;
  let sun, sunFar, hemi, sky, weather, noise;
  // IBL: one PMREM atlas per mood (baked at boot) blended into envLive, plus a snapshot target so
  // a fade can start from the middle of another one. Linear blends of CubeUV atlases are exact.
  const baked = {};
  let envLive = null, envFrom = null, envQuad = null, envMat = null, envFromTex = null;
  // lightning: t = seconds since the strike (< 0: idle), level = envelope x strength
  const FL = { t: -1, strength: 0, level: 0, next: 0, dx: 0, dz: 1, seed: 0, bolt: 0 };
  let rng = null, dirty = true, moodVersion = 0, flashScale = 1;
  let startMood = 'dusk';
  const _col = new THREE.Color(), _col2 = new THREE.Color();
  const cloudOfs = new THREE.Vector2();
  let nearHalf = Q.nearHalf;
  let farBaked = false, farPending = Q.far;
  const nearHY = 22;            // near box half height (m)

  // light-space basis: z towards the sun, x horizontal, y = z × x
  const LZ = sunDir.clone();
  const LX = new THREE.Vector3(0, 1, 0).cross(LZ).normalize();
  const LY = LZ.clone().cross(LX).normalize();
  const AZ = new THREE.Vector3(sunDir.x, 0, sunDir.z).normalize(); // horizontal sun azimuth
  const _c = new THREE.Vector3(), _f = new THREE.Vector3(), _v = new THREE.Vector3();
  const lastCam = new THREE.Vector3(); let lastTime = -1;
  const camVel = new THREE.Vector3();
  const _db = new THREE.Vector2();

  /** Ortho extents (light space) of a light-aligned world box: half R across/along, hy up. */
  const _ext = { x: 0, y: 0 };
  function lightExtents(R, hy) {
    const sinEl = Math.abs(sunDir.y), cosEl = Math.sqrt(1 - sinEl * sinEl);
    _ext.x = R; _ext.y = sinEl * R + cosEl * hy;
    return _ext;
  }

  function configureCascade(light, center, R, hy, mapSize, depthBack) {
    const ext = lightExtents(R, hy);
    const tx = (2 * ext.x) / mapSize, ty = (2 * ext.y) / mapSize;
    // snap the centre to the texel grid in light space (no shimmer while moving)
    const cx = center.dot(LX), cy = center.dot(LY);
    _c.copy(center).addScaledVector(LX, Math.round(cx / tx) * tx - cx).addScaledVector(LY, Math.round(cy / ty) * ty - cy);
    const cam = light.shadow.camera;
    cam.left = -ext.x; cam.right = ext.x; cam.top = ext.y; cam.bottom = -ext.y;
    cam.near = 1; cam.far = depthBack + R * 2 + hy * 2;
    cam.updateProjectionMatrix();
    light.target.position.copy(_c);
    light.position.copy(_c).addScaledVector(sunDir, depthBack);
    light.target.updateMatrixWorld();
    light.updateMatrixWorld();
  }

  function bakeFar(g) {
    const arena = g.arena && g.arena.root;
    if (!arena || !sunFar.castShadow) return;
    const b = g.arena.bounds || { minX: -250, maxX: 250, minZ: -250, maxZ: 250 };
    const cxw = (b.minX + b.maxX) / 2, czw = (b.minZ + b.maxZ) / 2;
    const half = Math.max(b.maxX - b.minX, b.maxZ - b.minZ) / 2 + 40;
    // light-aligned square covering the (possibly rotated) arena square
    const R = half * (Math.abs(AZ.x) + Math.abs(AZ.z));
    configureCascade(sunFar, _v.set(cxw, 70, czw), R, 75, Q.farMap, 1800);
    // render ONLY the static arena into the far map (actors/particles hidden for the bake)
    const scene = g.scene, hidden = [];
    for (const c of scene.children) {
      if (c === arena || c.isLight || !c.visible) continue;
      c.visible = false; hidden.push(c);
    }
    // (the near map renders too — it must exist for the lit materials compiled here; it is
    // re-rendered with every actor in the real scene pass right after)
    sunFar.shadow.needsUpdate = true;
    const r = g.renderer, prev = r.getRenderTarget();
    const tiny = new THREE.WebGLRenderTarget(4, 4);
    r.setRenderTarget(tiny);
    r.render(scene, g.camera);
    r.setRenderTarget(prev);
    tiny.dispose();
    for (const c of hidden) c.visible = true;
    farBaked = true;
  }

  /** Flash envelope: a leader, the main stroke, two re-strikes, a short glow tail (0.65 s). */
  function flashEnv(t) {
    if (t < 0 || t > 0.8) return 0;
    let e = 0.35 * Math.exp(-t * 30);
    if (t > 0.05) e += 1.0 * Math.exp(-(t - 0.05) * 13);
    if (t > 0.19) e += 0.55 * Math.exp(-(t - 0.19) * 15);
    if (t > 0.31) e += 0.4 * Math.exp(-(t - 0.31) * 9);
    return e;
  }

  /** Blend the IBL atlas: from -> target by k, plus the flash as uniform sky radiance. */
  function blendEnv(k, flash) {
    const u = envMat.uniforms;
    u.tA.value = envFromTex || baked[S.name].texture;
    u.tB.value = baked[S.name].texture;
    u.uK.value = envFromTex ? k : 1;
    u.uGain.value = S.get('envI');
    u.uAdd.value.setRGB(0.55 * flash, 0.68 * flash, 0.85 * flash);
    const rd = game.renderer, prev = rd.getRenderTarget();
    envQuad.material = envMat;
    rd.setRenderTarget(envLive); envQuad.render(rd);
    rd.setRenderTarget(prev);
  }

  /** Push the mood state into lights, fog, sky and weather. Runs only on change. */
  function applyMood() {
    dirty = false; moodVersion++;
    const fl = FL.level, scene = game.scene;
    setAtmosphere(S);
    setAtmosphereFlash(0.26 * fl, 0.33 * fl, 0.42 * fl, FL.dx, FL.dz);
    scene.fog.density = S.get('fogDensity');
    S.color('fogFar', scene.fog.color);
    // key light (+ a cold pulse while lightning is up; its direction never moves)
    const I = S.get('sunI'), If = I + 3.5 * fl;
    S.color('sun', _col, I); _col2.setRGB(0.7 * 3.5 * fl, 0.84 * 3.5 * fl, 3.5 * fl);
    sun.color.copy(_col).add(_col2).multiplyScalar(1 / If);
    sun.intensity = If;
    sun.shadow.intensity = S.get('shadow');
    S.color('hemiSky', _col, S.get('hemiI')); _col2.setRGB(0.28 * fl, 0.34 * fl, 0.42 * fl);
    hemi.color.copy(_col).add(_col2);
    S.color('hemiGround', hemi.groundColor, S.get('hemiI'));
    hemi.intensity = 1;
    applySkyMood(sky, S);
    sky.uniforms.uBolt.value.set(FL.dx, FL.dz, FL.seed, FL.bolt * fl);
    weather.applyMood(S);
    weather.uniforms.uFlash.value.setRGB(0.62 * fl, 0.78 * fl, fl);
    S.color('zenith', palette.zenith); S.color('horizon', palette.horizon); S.color('ground', palette.ground);
    palette.fog.copy(scene.fog.color); S.color('sun', palette.sun);
    blendEnv(S.k, 0.16 * fl);
  }

  /** Arena smoke cards carry baked dusk colours: until they use IW_SCENE_LIGHT themselves, add it
   *  here (runs once, before their program compiles; a no-op when the shader already has it). */
  let plumesDone = false;
  function adaptPlumes(root) {
    plumesDone = true;
    root.traverse((o) => {
      const m = o.material;
      if (!m || !m.isShaderMaterial || m.name !== 'plumes' || m.fragmentShader.includes('IW_SCENE_LIGHT')) return;
      m.fragmentShader = m.fragmentShader.replace('vec3 col = mix(smokeC, steamC, steam);', 'vec3 col = mix(smokeC, steamC, steam) * IW_SCENE_LIGHT;');
      m.needsUpdate = true;
    });
  }

  function scheduleFlash(first) {
    FL.next = first ? rng.range(1.5, 4) : rng.range(5, 13);
  }

  /** Bake one PMREM atlas per mood (boot screen; ~12 small passes each). */
  function bakeMoods(g) {
    const pmrem = new THREE.PMREMGenerator(g.renderer);
    const envScene = new THREE.Scene();
    const envSky = new THREE.Mesh(sky.mesh.geometry, sky.material);
    envSky.frustumCulled = false;
    envScene.add(envSky);
    for (const n of MOOD_NAMES) {
      S.set(n, 0);
      setAtmosphere(S); setAtmosphereFlash(0, 0, 0, 0, 1); applySkyMood(sky, S);
      g.scene.fog.density = sky.uniforms.uFogDensity.value = S.get('fogDensity');
      S.color('fogFar', g.scene.fog.color);
      // the lower hemisphere stands in for the sun-lit yard (bounce), not the dark far ground
      S.color('bounce', sky.uniforms.uGround.value);
      baked[n] = pmrem.fromScene(envScene, 0.03, 0.1, 2000);
    }
    pmrem.dispose();
    S.set(startMood, 0);
    const src = baked.dusk;
    const make = () => {
      const rt = new THREE.WebGLRenderTarget(src.width, src.height, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false });
      rt.texture.mapping = src.texture.mapping;
      rt.texture.name = 'iw_env_live';
      rt.texture.isPMREMTexture = true;
      rt.texture.userData.shared = true;
      return rt;
    };
    envLive = make(); envFrom = make();
    envMat = new THREE.ShaderMaterial({
      name: 'iw_env_blend', depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending,
      uniforms: { tA: { value: null }, tB: { value: null }, uK: { value: 1 }, uGain: { value: 1 }, uAdd: { value: new THREE.Color(0, 0, 0) } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: 'uniform sampler2D tA, tB; uniform float uK, uGain; uniform vec3 uAdd; varying vec2 vUv;\nvoid main() { gl_FragColor = vec4(mix(texture2D(tA, vUv).rgb, texture2D(tB, vUv).rgb, uK) * uGain + uAdd, 1.0); }',
    });
    envQuad = new FullScreenQuad(envMat);
  }

  const api = {
    name: 'environment',
    order: 20,
    palette, sunDir, focus,
    get sun() { return sun; },
    get sunFar() { return sunFar; },
    get hemi() { return hemi; },
    get sky() { return sky; },
    get weather() { return weather; },
    get noise() { return noise; },
    get envMap() { return envLive ? envLive.texture : null; },
    uniforms: globalUniforms,
    moodState: S,
    get moodVersion() { return moodVersion; },
    get mood() { return S.name; },
    get flash() { return FL.level; },
    setMood(name, seconds = 4) {
      if (!S.has(name)) { console.warn(`[environment] unknown mood "${name}"`); return; }
      if (name === S.name && !(S.fading && !(seconds > 0))) return;
      if (seconds > 0) {
        // freeze the IBL as it looks now (without the flash and the mood gain) as the fade's start
        const gain = envMat.uniforms.uGain, g0 = S.get('envI');
        const u = envMat.uniforms, prev = game.renderer.getRenderTarget();
        u.tA.value = envFromTex || baked[S.name].texture; u.tB.value = baked[S.name].texture;
        u.uK.value = envFromTex ? S.k : 1; gain.value = 1; u.uAdd.value.setRGB(0, 0, 0);
        // (ping-pong: the old start may itself be the snapshot target)
        const dst = envFromTex === envFrom.texture ? envLive : envFrom;
        envQuad.material = envMat; game.renderer.setRenderTarget(dst); envQuad.render(game.renderer);
        if (dst === envLive) { // copy back into the snapshot target
          u.tA.value = u.tB.value = envLive.texture; u.uK.value = 1;
          game.renderer.setRenderTarget(envFrom); envQuad.render(game.renderer);
        }
        game.renderer.setRenderTarget(prev);
        gain.value = g0;
        envFromTex = envFrom.texture;
      } else envFromTex = null;
      S.set(name, seconds);
      if (name === 'storm') scheduleFlash(true);
      dirty = true;
    },
    /** One lightning flash. dir: optional {x, z} towards the strike (default: random, mission-forward half). */
    lightning(strength = 1, dir = null) {
      const a = dir ? Math.atan2(dir.x, dir.z) : rng.range(-1.9, 1.9);
      FL.dx = Math.sin(a); FL.dz = Math.cos(a);
      FL.seed = rng.next(); FL.t = 0;
      FL.strength = Math.max(0, strength);
      const distance = Math.round(THREE.MathUtils.lerp(3200, 700, Math.min(1, FL.strength)) * rng.range(0.85, 1.15));
      FL.bolt = FL.strength >= 0.7 ? 1 : 0;
      dirty = true;
      game.events.emit('env:lightning', { strength: FL.strength, distance });
    },
    init(g) {
      installAtmosphereChunks();
      const scene = g.scene;
      scene.background = null;
      scene.fog = new THREE.FogExp2(0x808080, S.get('fogDensity')); // mood-driven (applyMood)
      rng = g.rng.stream('weather');
      try {
        const m = new URLSearchParams(location.search).get('mood'); // dev only: &mood=storm
        if (m && S.has(m)) startMood = m;
        // photosensitivity: honour the OS 'reduce motion' setting with much softer flashes
        if (!g.params.test && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) flashScale = 0.3;
      } catch (e) { /* defaults */ }
      noise = createNoiseTexture();

      sky = createSky(noise, scene.fog);
      scene.add(sky.mesh);

      // Lights (constant count at every quality level)
      hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1);
      hemi.name = 'sky_fill';
      scene.add(hemi);

      sun = new THREE.DirectionalLight(0xffffff, 1);
      sun.name = 'sun';
      sun.castShadow = true;
      sun.shadow.mapSize.set(Q.nearMap, Q.nearMap);
      // light-space depth spans ~1.7 km (tall stacks far up-sun still shade the box), so the
      // depth bias is tiny (≈ 4 cm) and slope acne is handled by the normal offset instead
      sun.shadow.bias = -0.000025;
      sun.shadow.normalBias = 0.045;
      sun.shadow.radius = 1.0;
      scene.add(sun); scene.add(sun.target);

      sunFar = new THREE.DirectionalLight(0x000000, 0); // shadow provider only (see atmosphere.js)
      sunFar.name = 'sun_far_cascade';
      sunFar.castShadow = Q.far;
      sunFar.shadow.mapSize.set(Q.farMap, Q.farMap);
      sunFar.shadow.bias = -0.0002;
      sunFar.shadow.normalBias = 0.16;
      sunFar.shadow.radius = 1.6;
      sunFar.shadow.autoUpdate = false;
      sunFar.shadow.needsUpdate = false;
      scene.add(sunFar); scene.add(sunFar.target);
      configureCascade(sun, focus, nearHalf, nearHY, Q.nearMap, 1500);
      configureCascade(sunFar, focus, 300, 75, Q.farMap, 1800);

      // Environment map (IBL) = PMREM of the sky dome (clouds, sun glow, haze horizon), per mood.
      bakeMoods(g);
      scene.environment = envLive.texture;
      scene.environmentIntensity = ATMOS.envIntensity;

      // Falling ash (replaces the arena's placeholder flakes, see preRender)
      // flake lighting is art-directed per mood (not tied to the key intensity): dark ash motes
      // (allocated for the highest level; setQuality changes only the drawn count)
      weather = createWeather(QUALITY.high.flakes, { sunDir });
      weather.setCount(Q.flakes);
      scene.add(weather.mesh);
      try { if (new URLSearchParams(location.search).get('weather') === '0') weather.mesh.visible = false; } catch (e) { /* dev only */ }

      g.env = api;
      applyMood();
    },
    /** Session start: back to act 1 (dusk), no flash, same weather phase for the same seed. */
    reset() {
      envFromTex = null; S.set(startMood, 0);
      FL.t = -1; FL.level = 0; FL.bolt = 0; FL.strength = 0;
      cloudOfs.set(0, 0); weather.reset(); scheduleFlash(true);
      dirty = true;
    },
    update(dt) {
      if (S.step(dt)) { dirty = true; if (!S.fading) envFromTex = null; }
      cloudOfs.x += S.get('cloudU') * dt; cloudOfs.y += S.get('cloudV') * dt;
      weather.step(dt);
      if (S.name === 'storm' && S.get('lightning') > 0.6) {
        FL.next -= dt;
        if (FL.next <= 0) { api.lightning(rng.range(0.35, 1.0)); scheduleFlash(false); }
      }
      if (FL.t >= 0) {
        FL.t += dt;
        const l = flashEnv(FL.t) * FL.strength * flashScale;
        if (l < 0.004 && FL.t > 0.4) { FL.t = -1; FL.level = 0; FL.bolt = 0; } else FL.level = l;
        dirty = true;
      }
    },
    setShadowRange(half) {
      nearHalf = half;
      configureCascade(sun, focus, nearHalf, nearHY, sun.shadow.mapSize.x, 1500);
    },
    rebakeFarShadow() { farPending = sunFar.castShadow; farBaked = false; },
    /** Runtime quality switch (OPTIONS -> GRAPHICS QUALITY; call through game.setQuality). */
    setQuality(name) {
      const nq = QUALITY[name];
      if (!nq || nq === Q || !sun) return;
      Q = nq;
      const drop = (light) => { // three re-creates a null shadow map at the new size
        const m = light.shadow.map;
        if (!m) return;
        if (m.depthTexture) { m.depthTexture.dispose(); m.depthTexture = null; }
        m.dispose();
        light.shadow.map = null;
      };
      if (sun.shadow.mapSize.x !== Q.nearMap) { drop(sun); sun.shadow.mapSize.set(Q.nearMap, Q.nearMap); }
      nearHalf = Q.nearHalf;
      if (sunFar.shadow.mapSize.x !== Q.farMap || !Q.far) { drop(sunFar); sunFar.shadow.mapSize.set(Q.farMap, Q.farMap); }
      if (sunFar.castShadow !== Q.far) sunFar.castShadow = Q.far; // light count unchanged; programs re-key once
      farPending = Q.far; farBaked = false;   // (re)baked in the next preRender
      configureCascade(sun, focus, nearHalf, nearHY, Q.nearMap, 1500);
      weather.setCount(Q.flakes);
    },
    get quality() { return Object.keys(QUALITY).find((k) => QUALITY[k] === Q); },
    /** Before every other system's frame(): lights/fog are current when particles read them. */
    frame(alpha, realDt) {
      // title / briefing: the sim does not step, but a requested crossfade still plays
      if (S.fading && !game.simRunning && game.state !== 'paused') { S.step(realDt); if (!S.fading) envFromTex = null; dirty = true; }
      if (dirty) applyMood();
    },
    /** Called by the pipeline after every system's frame(), right before the scene pass. */
    preRender(camera) {
      const g = game;
      sky.mesh.position.copy(camera.position);
      if (dirty) applyMood();
      if (!plumesDone && g.arena && g.arena.root) adaptPlumes(g.arena.root);
      sky.uniforms.uWindOfs.value.copy(cloudOfs);
      sky.uniforms.uFogDensity.value = g.scene.fog.density;
      // near cascade: light-aligned box from the ground up past the focus, pushed half a
      // size along the view direction. Height grows in 16 m steps while airborne (a pop,
      // not a continuous texel swim).
      camera.getWorldDirection(_f); _f.y = 0;
      if (_f.lengthSq() < 1e-6) _f.set(0, 0, 1);
      _f.normalize();
      // anchor: the focus (player / subject) when it is near the camera, else the camera itself
      // (free cameras looking at a far point must still get crisp foreground shadows)
      const fx = focus.x - camera.position.x, fz = focus.z - camera.position.z;
      const near = fx * fx + fz * fz < (nearHalf * 0.9) * (nearHalf * 0.9);
      const anchorY = near ? focus.y : Math.min(camera.position.y, focus.y);
      const hy = nearHY + 8 * Math.ceil(Math.max(anchorY - 16, 0) / 16);
      if (near) _v.copy(focus).addScaledVector(_f, nearHalf * 0.5);
      else _v.copy(camera.position).addScaledVector(_f, nearHalf * 0.62);
      _v.y = hy - 6;
      configureCascade(sun, _v, nearHalf, hy, sun.shadow.mapSize.x, 1500);
      if (farPending && !farBaked && g.arena && g.arena.root) bakeFar(g);
      // camera velocity (sim time) for weather streaks
      const t = g.time;
      if (lastTime >= 0 && t > lastTime && t - lastTime < 0.5) {
        camVel.copy(camera.position).sub(lastCam).divideScalar(t - lastTime);
        if (camVel.lengthSq() > 190 * 190) camVel.set(0, 0, 0); // camera cut, not motion
        // several sim steps between renders (harness): the chase camera moves with the player
        if (t - lastTime > 0.1 && g.player && g.player.vel && g.cam && !g.cam.override) camVel.copy(g.player.vel);
      } else if (lastTime < 0 || t !== lastTime) camVel.set(0, 0, 0);
      lastCam.copy(camera.position); lastTime = t;
      g.renderer.getDrawingBufferSize(_db);
      weather.update(camera, t, camVel, _db.y);
      // the environment owns the atmosphere: the arena's placeholder flakes are replaced
      const aash = g.arena && g.arena.ash;
      if (aash && aash.mesh && aash.mesh.visible && weather.mesh.visible) aash.mesh.visible = false;
    },
    dispose() {
      sky.dispose();
      weather.dispose();
      for (const n in baked) baked[n].dispose();
      if (envLive) { envLive.dispose(); envFrom.dispose(); envMat.dispose(); envQuad.dispose(); }
      if (sun.shadow.map) sun.shadow.map.dispose();
      if (sunFar.shadow.map) sunFar.shadow.map.dispose();
    },
  };
  return api;
}

// 空・太陽・月・雲・天気・時刻。game.sky
import * as THREE from 'three';
import { ATMO, skyRadiance, sunTransmittance } from './atmos.js';
import { cloudNoise, noise2D } from './noise3d.js';
import { smooth, clamp, lerp } from './geom.js';
const D2R = Math.PI / 180, LAT = 36.4 * D2R, DEC = 9 * D2R, E0 = 14, LW = 48, LH = 40;
const WX = { // 雲量, 雲の濃さ, 濁り, 霞(1/m), 直射の残り, 雨, 灰色化
  clear: { cov: 0.43, den: 1, turb: 1.0, haze: 1 / 2700, sun: 1, rain: 0, grey: 0.0, fogK: 0.008 },
  cloudy: { cov: 0.74, den: 1.25, turb: 1.8, haze: 1 / 2600, sun: 0.42, rain: 0, grey: 0.5, fogK: 0.008 },
  rain: { cov: 0.98, den: 1.8, turb: 3, haze: 1 / 520, sun: 0.05, rain: 1, grey: 0.93, fogK: 0.006 },
  fog: { cov: 0.7, den: 1, turb: 4, haze: 1 / 85, sun: 0.22, rain: 0, grey: 0.75, fogK: 0.022 },
};
const VS = 'varying vec3 vDir; void main(){ vDir = ( modelMatrix * vec4( position, 0. ) ).xyz; vec4 p = projectionMatrix * vec4( mat3( viewMatrix ) * vDir, 1. ); gl_Position = p.xyww; }';
const FS = /* glsl */`
precision highp float; varying vec3 vDir; uniform sampler2D tLut, tA, tB, tNoise; uniform vec3 uSun, uMoon, uSunCol, uZen, uGround; uniform float uMix, uNight, uGrey, uGreyL, uEnv, uTime, uDisc, uMist; uniform vec3 uMistC, uFgA, uFgB; uniform float uFgT;
float h31( vec3 p ){ p = fract( p * vec3( .1031, .1030, .0973 ) ); p += dot( p, p.yxz + 33.33 ); return fract( ( p.x + p.y ) * p.z ); }
void main(){
  vec3 d = normalize( vDir ); float y = max( d.y, 0. );
  vec2 a = normalize( d.xz + 1e-5 ), s = normalize( uSun.xz + 1e-5 ); float az = acos( clamp( dot( a, s ), -1., 1. ) ) / PI_, el = asin( min( y, 1. ) ) / ( PI_ * .5 );
  vec3 c = texture2D( tLut, vec2( ( az * ${LW - 1}. + .5 ) / ${LW}., ( sqrt( el ) * ${LH - 1}. + .5 ) / ${LH}. ) ).rgb;
  float g = dot( c, vec3( .3, .55, .15 ) ); c = mix( c, vec3( .96, 1., 1.05 ) * g, .20 ); c = mix( c, vec3( .93, .98, 1.06 ) * mix( g, uGreyL, .7 ), uGrey );
  if ( uEnv < .5 ) { c *= mix( 1., 1.22, smoothstep( -.02, .3, uSun.y ) * ( 1. - uGrey ) );
    float cs = dot( d, uSun ); c += uSunCol * uDisc * ( smoothstep( .99994, .999965, cs ) * 220. + .10 * pow( max( cs, 0. ), 900. ) );
    if ( uNight > .01 ) {
      float cm = dot( d, uMoon ); vec3 mu = normalize( cross( vec3( 0., 1., 0. ), uMoon ) ), mv = cross( uMoon, mu ); vec2 q = vec2( dot( d, mu ), dot( d, mv ) ) / .0125; float r = length( q );
      vec3 st = floor( d * 190. ), f = fract( d * 190. ) - .5; float n = h31( st ), m = h31( st + 7.7 ); float tw = .75 + .25 * sin( uTime * ( 2. + 5. * m ) + m * 40. );
      vec3 of = vec3( h31( st + 1.3 ), h31( st + 2.9 ), h31( st + 4.1 ) ) - .5; float star = step( .986, n ) * smoothstep( .16, .02, length( f - of * .6 ) ) * pow( m, 5. ) * tw * 1.5;
      vec3 bandN = normalize( vec3( .45, .55, -.7 ) ); float bw = exp( - pow( dot( d, bandN ) * 3.6, 2. ) ); float mw = bw * ( .35 + texture2D( tNoise, d.xz * .9 + d.y * .4 ).g * .9 ) * .006;
      c += uNight * smoothstep( .0, .22, y ) * ( star * mix( vec3( 1., .82, .65 ), vec3( .75, .86, 1. ), h31( st + 9. ) ) + mw * vec3( .75, .85, 1.1 ) ) * step( 1., r );
      if ( cm > .9 ) { float t = texture2D( tNoise, q * .09 + .3 ).g; c += uNight * ( smoothstep( 1., .93, r ) * vec3( 1., .95, .84 ) * ( .55 + .6 * t ) * .9 + .035 * exp( - r * .22 ) * vec3( .7, .8, 1. ) ); }
    }
  }
  vec2 uv = d.xz / ( 1. + y ) * .5 * .985 + .5; const float tx = 1.35 / 768.; vec4 cl = vec4( 0. ); for ( int i = 0; i < 9; i ++ ) { float an = float( i ) * 2.4, rr = sqrt( float( i ) / 8. ) * tx * 1.7; vec2 o = vec2( cos( an ), sin( an ) ) * rr; cl += mix( texture2D( tA, uv + o ), texture2D( tB, uv + o ), uMix ) / 9.; } float hz = smoothstep( .0, .045, d.y ); cl *= hz; c = c * ( 1. - cl.a ) + cl.rgb;
  { float mz = uMist * ( .92 * exp( - y * 11. ) + .30 * exp( - y * 2.2 ) ); vec3 mc = uMistC * ( 1. + .9 * pow( max( dot( normalize( d.xz + 1e-5 ), normalize( uSun.xz + 1e-5 ) ), 0. ), 4. ) ); c = mix( c, mc, clamp( mz, 0., .95 ) ); } // もやと夕の霞は空の低い所にもかかる
  if ( uFgT > .001 && uEnv < .5 ) { vec3 fc = mix( uFgA, uFgB, .12 ); c = mix( fc, c, exp( - uFgT / max( d.y, .004 ) ) ); } // 霧の日は空も同じ霧の奥に沈む(bsAerial と同じ減り方)
  c = mix( c, uEnv > .5 ? uGround : c * mix( vec3( 1. ), vec3( .6 ), smoothstep( 0., -.3, d.y ) ), smoothstep( .0, -.06, d.y ) );
  gl_FragColor = vec4( c, 1. );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`.replace(/PI_/g, '3.14159265');
const CFS = /* glsl */`
precision highp float; precision highp sampler3D; uniform sampler3D tN; uniform sampler2D t2; uniform vec3 uL, uLC, uAmbT, uAmbB, uHz; uniform float uCov, uDen, uT; varying vec2 vUv;
const float RE = 6360.; float shell( float mu, float H ){ float b = RE * mu; return ( 2. * RE * H + H * H ) / ( b + sqrt( b * b + 2. * RE * H + H * H ) ); }
float dens( vec3 p, float h, bool lo ){
  vec2 w = p.xz + uT * vec2( .011, .004 ); float c = texture( t2, w * .021 ).r * .62 + texture( t2, w * .083 + .3 ).r * .38; c = clamp( ( c - ( 1. - uCov ) ) / max( .22, uCov * .55 ), 0., 1. ); if ( c <= 0. ) return 0.;
  float top = .32 + .68 * c; float hp = smoothstep( 0., .16, h ) * smoothstep( top, top * .45, h ); vec3 q = vec3( w.x, p.y, w.y );
  float s = texture( tN, q * .19 ).r; float d = s * .75 + c * .62 - ( 1. - hp ) * 1.05 - .46; if ( d <= 0. ) return 0.; if ( ! lo ) { float e = texture( tN, q * .72 + .5 ).g; d -= ( 1. - e ) * .24 * ( 1. - d ); float e2 = texture( tN, q * 2.3 ).g; d -= ( 1. - e2 ) * .07; } return clamp( d * 3.2, 0., 1. );
}
float hg( float c, float g ){ return .0795775 * ( 1. - g * g ) / pow( 1. + g * g - 2. * g * c, 1.5 ); }
void main(){
  vec2 q = ( vUv - .5 ) * 2. / .985; float r2 = dot( q, q ); if ( r2 > 1.05 ) { gl_FragColor = vec4( 0. ); return; } vec3 d = normalize( vec3( 2. * q.x, 1. - r2, 2. * q.y ) ); d.y = max( d.y, .004 );
  const float H0 = 1.15, H1 = 2.75; float a = shell( d.y, H0 ), b = shell( d.y, H1 ); b = min( b, a + 7. ); const int N = 76; float st = ( b - a ) / float( N ), j = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( .06711056, .00583715 ) ) ) );
  float T = 1., tD = 0., tW = 0.; vec3 L = vec3( 0. ); float cs = dot( d, uL ); float ph = mix( hg( cs, .72 ), hg( cs, -.25 ), .45 ) + .06;
  for ( int i = 0; i < N; i ++ ) {
    float t = a + ( float( i ) + .2 + j * .6 ) * st; vec3 p = d * t; float alt = p.y + t * t * ( 1. - d.y * d.y ) / ( 2. * RE ); float h = ( alt - H0 ) / ( H1 - H0 ); p.y = alt; float k = dens( p, h, false ); if ( k <= .003 ) continue;
    float od = 0., ls = .07; vec3 lp = p; for ( int m = 0; m < 5; m ++ ) { lp += uL * ls; float lh = ( lp.y - H0 ) / ( H1 - H0 ); if ( lh < 1. && lh > 0. ) od += dens( lp, lh, m > 2 ) * ls; ls *= 1.75; }
    od *= 11. * uDen; float lit = exp( - od ) * .72 + exp( - od * .25 ) * .28; float pw = 1. - .6 * exp( - k * 5. ); 
    vec3 S = uLC * lit * pw * ph * 5.2 + mix( uAmbB, uAmbT, clamp( h * 1.1 + .12, 0., 1. ) ) * ( .55 + .45 * exp( - k * 2. ) );
    float e = exp( - k * st * 9. * uDen ); L += T * ( 1. - e ) * S; tD += T * ( 1. - e ) * t; tW += T * ( 1. - e ); T *= e; if ( T < .01 ) { T = 0.; break; }
  }
  float dist = tW > 0. ? tD / tW : 30., af = exp( - dist * .032 ), al = ( 1. - T ); vec3 col = mix( uHz * al, L, af ); 
  float ci = texture( t2, d.xz / ( d.y + .16 ) * vec2( .055, .16 ) + uT * .0004 ).g; ci = smoothstep( .56, .95, ci ) * texture( t2, d.xz / ( d.y + .16 ) * .03 ).b * .42 * smoothstep( .02, .25, d.y ); col += ( 1. - al ) * ci * ( uLC * ( .22 + ph * .5 ) * .5 + uAmbT * .4 ); al += ( 1. - al ) * ci;
  gl_FragColor = vec4( col, al );
}`;
export default (game) => {
  const v3 = () => new THREE.Vector3(), tmp = [0, 0, 0], T = [0, 0, 0], lut = new Uint16Array(LW * LH * 4), row = { j: 0 }; let first = true, tex, dome, envDome, cu, cloudScene, cloudCam, cq, rts = [], tile = 0, blend = 1, period = 64, pmrem, envRT = null, envScene, envT = 0, envKey = '', jump = true, lastHour = -1, trs = null, SZ = 768;
  const cur = { ...WX.clear }, from = { ...WX.clear }; let to = WX.clear, wt = 1, wd = 1;
  const S = {
    name: 'sky', order: 20, hour: 9, day: 1, timeScale: 1, weather: 'clear', sunDir: v3().set(0, 1, 0), moonDir: v3(), lightDir: v3().set(0, 1, 0), daylight: 1, isNight: false, sunEl: 1, wetness: 0, rain: 0, sunColor: new THREE.Color(1, 1, 1), lightIntensity: 0, night: 0, exposure: 0.5, lampOn: false, cur,
    init() {
      game.sky = S; const r = game.rng.stream('sky'), q = game.settings.quality; SZ = q === 'low' ? 512 : q === 'medium' ? 640 : 896;
      const n3 = cloudNoise(r, q === 'low' ? 32 : 48), n2 = game.world?.noise2 || noise2D(r); S.noise2 = n2;
      tex = new THREE.DataTexture(lut, LW, LH, THREE.RGBAFormat, THREE.HalfFloatType); tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.needsUpdate = true;
      for (let i = 0; i < 3; i++) rts.push(new THREE.WebGLRenderTarget(SZ, SZ, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }));
      cu = { tN: { value: n3 }, t2: { value: n2 }, uL: { value: v3() }, uLC: { value: v3() }, uAmbT: { value: v3() }, uAmbB: { value: v3() }, uHz: { value: v3() }, uCov: { value: 0.4 }, uDen: { value: 1 }, uT: { value: 0 } };
      cloudScene = new THREE.Scene(); cloudCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); cq = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: cu, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4( position.xy, 0., 1. ); }', fragmentShader: CFS, depthTest: false, depthWrite: false, toneMapped: false })); cq.frustumCulled = false; cloudScene.add(cq);
      const U = { tLut: { value: tex }, tA: { value: rts[0].texture }, tB: { value: rts[1].texture }, tNoise: { value: n2 }, uSun: { value: S.sunDir }, uMoon: { value: S.moonDir }, uSunCol: { value: v3() }, uZen: { value: v3() }, uGround: { value: v3() }, uMix: { value: 0 }, uNight: { value: 0 }, uGrey: { value: 0 }, uGreyL: { value: 1 }, uEnv: { value: 0 }, uTime: { value: 0 }, uDisc: { value: 1 }, uMist: { value: 0 }, uMistC: { value: new THREE.Vector3() }, uFgA: { value: new THREE.Vector3() }, uFgB: { value: new THREE.Vector3() }, uFgT: { value: 0 } }; S.U = U;
      const mk = (env) => new THREE.ShaderMaterial({ uniforms: { ...U, uEnv: { value: env } }, vertexShader: VS, fragmentShader: FS, side: THREE.BackSide, depthWrite: false, depthTest: true, fog: false });
      dome = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), mk(0)); dome.frustumCulled = false; dome.renderOrder = 900; dome.name = 'sky_dome'; dome.layers.enable(2); game.scene.add(dome); S.dome = dome;
      envScene = new THREE.Scene(); envDome = new THREE.Mesh(dome.geometry, mk(1)); envDome.frustumCulled = false; envScene.add(envDome); pmrem = new THREE.PMREMGenerator(game.renderer);
      game.scene.fog = new THREE.FogExp2(0xffffff, 0.0003);
      S._apply(); 
    },
    reset() { S.setHour(9); S.day = 1; S.setWeather('clear', 0); S.wetness = 0; jump = true; },
    setHour(h) { S.hour = ((h % 24) + 24) % 24; lastHour = Math.floor(S.hour); jump = true; S._sun(); },
    setWeather(w, sec = 12) { if (!WX[w]) return; S.weather = w; Object.assign(from, cur); to = WX[w]; wt = 0; wd = Math.max(0, sec); if (!sec) { wt = 1; Object.assign(cur, to); S.wetness = cur.rain; S.rain = cur.rain; jump = true; } game.events.emit('weather', { weather: w }); },
    update(dt) {
      const p = S.hour; S.hour += dt * S.timeScale / 60; if (S.hour >= 24) { S.hour -= 24; S.day++; }
      const h = Math.floor(S.hour); if (h !== lastHour) { lastHour = h; game.events.emit('hour', { hour: h }); } if (p < 17 && S.hour >= 17) game.events.emit('chime', {});
      if (wt < 1) { wt = Math.min(1, wt + dt / Math.max(0.01, wd)); for (const k in cur) cur[k] = lerp(from[k], to[k], wt); }
      S.rain = cur.rain; S.wetness += ((cur.rain > 0.3 ? 1 : 0) - S.wetness) * Math.min(1, dt * (cur.rain > 0.3 ? 0.12 : 0.02)); S._sun();
    },
    _sun() {
      const H = (S.hour - 11.75) / 24 * Math.PI * 2, set = (o, h, dec) => o.set(-Math.cos(dec) * Math.sin(h), Math.sin(LAT) * Math.sin(dec) + Math.cos(LAT) * Math.cos(dec) * Math.cos(h), Math.cos(dec) * Math.cos(h) * Math.sin(LAT) - Math.sin(dec) * Math.cos(LAT)).normalize();
      set(S.sunDir, H, DEC); set(S.moonDir, H + Math.PI + 0.55, 0.12); S.sunEl = Math.asin(S.sunDir.y); const e = S.sunEl / D2R; S.daylight = smooth(-7, 9, e); S.night = 1 - smooth(-11, -3, e); S.isNight = e < -1.5; S.lampOn = e < 1.5 || (cur.rain > 0.6 && e < 14) || (cur.haze > 1 / 200 && e < 25);
    },
    _rows(n) {
      const t = cur.turb; for (let k = 0; k < n; k++) { const j = row.j; const el = (j / (LH - 1)) ** 2 * Math.PI / 2; for (let i = 0; i < LW; i++) { skyRadiance(el, i / (LW - 1) * Math.PI, S.sunEl, E0, t, tmp); const m = 1 - S.daylight, o = (j * LW + i) * 4, hz = 1 + 1.6 * (1 - Math.sqrt(j / (LH - 1))) ** 2; lut[o] = THREE.DataUtils.toHalfFloat(Math.min(60, tmp[0] + 0.0048 * m * hz)); lut[o + 1] = THREE.DataUtils.toHalfFloat(Math.min(60, tmp[1] + 0.0082 * m * hz)); lut[o + 2] = THREE.DataUtils.toHalfFloat(Math.min(60, tmp[2] + 0.0185 * m * hz)); lut[o + 3] = 15360; } row.j = (j + 1) % LH; if (row.j === 0) tex.needsUpdate = true; }
    },
    _apply() {   // 光・霞の色（CPU側）
      const el = S.sunEl, sd = S.sunDir.y; sunTransmittance(Math.max(sd, -0.02), cur.turb, T); const up = smooth(-0.9, 1.2, el / D2R), dim = cur.sun * up;
      if (el > -3.2 * D2R || S.moonDir.y < 0.05) { S.lightDir.copy(S.sunDir); if (S.lightDir.y < 0.035) { S.lightDir.y = 0.035; S.lightDir.normalize(); } S.sunColor.setRGB(T[0] * E0, T[1] * E0, T[2] * E0); S.lightIntensity = dim; } else { S.lightDir.copy(S.moonDir); S.sunColor.setRGB(0.30, 0.40, 0.62); S.lightIntensity = smooth(-3.2, -9, el / D2R) * (0.25 + 0.75 * cur.sun) * smooth(0.05, 0.2, S.moonDir.y); }
      const U = S.U, m = 1 - S.daylight, g = cur.grey, H1 = [0, 0, 0], H2 = [0, 0, 0], Z = [0, 0, 0]; skyRadiance(5 * D2R, 2.3, el, E0, cur.turb, H1); skyRadiance(4 * D2R, 0.3, el, E0, cur.turb, H2); skyRadiance(70 * D2R, 1.5, el, E0, cur.turb, Z);
      const nl = [0.0075, 0.0125, 0.0255], lum = (c) => c[0] * 0.3 + c[1] * 0.55 + c[2] * 0.15; const gl = lum(H1) * lerp(1, 0.75, g) + 0.012 * m, G = [0.93, 0.98, 1.05];
      for (let c = 0; c < 3; c++) { H1[c] += nl[c] * m; H2[c] += nl[c] * m; Z[c] += nl[c] * m * 0.6; H1[c] = lerp(H1[c], gl * G[c], g); H2[c] = lerp(H2[c], gl * G[c] * 1.12, g); }
      // 晴れた日の遠景は青く澄ませる（近距離散乱は太陽側だけ白い）
      const air = [0.62, 0.80, 1.0].map((v) => lerp(v, 1, Math.max(g, cur.haze > 1 / 400 ? 1 : 0))); ATMO.set([S.sunDir.x, S.sunDir.y, S.sunDir.z, S.daylight], 0); ATMO.set([H1[0] * air[0], H1[1] * air[1], H1[2] * air[2], cur.fogK], 4); 
      // 朝もや: 夜明け前から谷に溜まり、日が高くなると消える。夕方は少し霞む。軽い画質でも同じ式が全部の材質に効く
      const ho = S.hour, clr = (1 - g) * smooth(1 / 400, 1 / 1500, cur.haze), mist = S.mist = smooth(3.6, 5.2, ho) * smooth(9.4, 6.4, ho) * (1 - 0.6 * g) * smooth(1 / 200, 1 / 700, cur.haze), eve = smooth(14.5, 17, ho) * smooth(20.5, 18.4, ho) * clr; S.eve = eve; for (let c = 0; c < 3; c++) air[c] = lerp(air[c], 1, Math.min(1, mist * 0.55 + eve * 0.45)); ATMO[4] = H1[0] * air[0]; ATMO[5] = H1[1] * air[1]; ATMO[6] = H1[2] * air[2]; ATMO[7] = lerp(cur.fogK, 0.030, mist); { const k = lerp(1, 0.62, g * Math.min(1, cur.rain * 1.2)); for (let c = 4; c < 7; c++) ATMO[c] *= k; } ATMO.set([H2[0], H2[1], H2[2], (0.75 + 0.35 * Math.max(mist, eve)) * (1 - g)], 8); ATMO[23] = mist;
      const b = cur.haze + mist / 480 + eve / 3400, bl = Math.max(g, cur.haze > 1 / 400 ? 1 : 0, mist * 0.8, eve * 0.4); ATMO.set([b * lerp(0.62, 1, bl), b * lerp(0.86, 1, bl), b * lerp(1.35, 1, bl), -2], 12); ATMO[16] = S.wetness; ATMO[18] = S.night; ATMO[19] = game.time.t;
      U.uSunCol.value.set(T[0], T[1], T[2]).multiplyScalar(E0); U.uDisc.value = cur.sun ** 2; U.uMist.value = Math.max(mist * 0.9, eve * 0.35); { const w = lum(H1) * 1.05, a = 0.55; U.uMistC.value.set(lerp(ATMO[4], w * 1.06, a), lerp(ATMO[5], w, a), lerp(ATMO[6], w * 0.96, a)); if (mist > 0.01) for (let c = 0; c < 3; c++) ATMO[4 + c] = lerp(ATMO[4 + c], U.uMistC.value.getComponent(c), mist); } U.uFgA.value.set(ATMO[4], ATMO[5], ATMO[6]); U.uFgB.value.set(ATMO[8], ATMO[9], ATMO[10]); U.uFgT.value = smooth(1 / 480, 1 / 160, cur.haze) * b / ATMO[7]; U.uNight.value = S.night * (1 - g); U.uGrey.value = g; U.uGreyL.value = lum(H1) * 0.85 + 0.01 * m; U.uTime.value = game.time.t;
      const sk = 0.42 * lum(Z) + 0.15 * lum(H1), gd = (E0 * Math.max(0, sd) * dim * lum(T)) / 3.14 + sk; U.uGround.value.set(0.112, 0.108, 0.086).multiplyScalar(gd * 1.15);
      cu.uL.value.copy(S.lightDir); const cT = sunTransmittance(Math.max(sd + 0.045, -0.02), 0.6, [0, 0, 0]), k = E0 * smooth(-0.075, 0.03, sd) * lerp(1, 0.35, g); cu.uLC.value.set(cT[0] * k + 0.02 * S.night, cT[1] * k + 0.027 * S.night, cT[2] * k + 0.04 * S.night); cu.uAmbT.value.set(Z[0] * 1.5 + H1[0] * 0.5, Z[1] * 1.4 + H1[1] * 0.5, Z[2] * 1.2 + H1[2] * 0.5); cu.uAmbB.value.set(H1[0] * 0.55, H1[1] * 0.55, H1[2] * 0.6).multiplyScalar(lerp(0.8, 0.45, cur.rain)); cu.uHz.value.set(H1[0], H1[1], H1[2]); cu.uCov.value = cur.cov; cu.uDen.value = cur.den; cu.uT.value = game.time.t + S.day * 500;
      S.ambL = (0.55 * lum(Z) + 0.35 * lum(H1)) * (1 + 0.62 * S.daylight) + 0.12 * lum([S.sunColor.r, S.sunColor.g, S.sunColor.b]) * S.lightIntensity * Math.max(0, S.lightDir.y); const e = el / D2R; S.exposure = e > 0 ? lerp(0.92, 0.62, smooth(0, 26, e)) : lerp(3.6, 0.85, smooth(-9, 0, e)); S.exposure *= lerp(1, 1.5, g) * lerp(1, 1.12, cur.rain);
    },
    _cloudTile(n) {
      const R = game.renderer, N = 8, s = SZ / N, keep = R.getRenderTarget(), sc = R.getScissorTest(), ac = R.autoClear; R.autoClear = false; const rt = rts[2]; 
      for (let k = 0; k < n; k++) { const i = (tile * 29) % 64; rt.scissorTest = true; rt.scissor.set((i % N) * s, Math.floor(i / N) * s, s, s); R.setRenderTarget(rt); R.render(cloudScene, cloudCam); tile++; if (tile === 64) { tile = 0; rt.scissorTest = false; const a = rts.shift(); rts.push(a); S.U.tA.value = rts[0].texture; S.U.tB.value = rts[1].texture; blend = 0; break; } }
      R.setRenderTarget(keep); R.setScissorTest(sc); R.autoClear = ac;
    },
    _cloudAll() { const R = game.renderer, keep = R.getRenderTarget(); tile = 0; for (const i of [0, 1]) { rts[i].scissorTest = false; } R.setRenderTarget(rts[0]); R.render(cloudScene, cloudCam); S.U.tA.value = S.U.tB.value = rts[0].texture; blend = 1; R.setRenderTarget(keep); first = false; },
    _env() { const old = envRT; envRT = pmrem.fromScene(envScene, 0, 0.1, 10); game.scene.environment = envRT.texture; if (old) old.dispose(); S.envVersion = (S.envVersion || 0) + 1; },
    frame(alpha, real) {
      S._apply();
      if (jump) { row.j = 0; S._rows(LH); S._cloudAll(); S._env(); jump = false; envT = 0; envKey = S.hour; S.jumped = true; }
      else { S._rows(2); S._cloudTile(game.settings.quality === 'low' ? 1 : 1); blend = Math.min(1, blend + 1 / 60); envT += real; if (envT > 5 && (Math.abs(S.hour - envKey) > 0.08 || wt < 1)) { S._env(); envT = 0; envKey = S.hour; } }
      S.U.uMix.value = blend; dome.position.copy(game.camera.position);
      game.scene.environmentIntensity = 1 + 0.62 * S.daylight + 2.6 * smooth(-10, -4, S.sunEl / D2R) * smooth(6, -2, S.sunEl / D2R);
    },
    menuUpdate() {},
  };
  return S;
};

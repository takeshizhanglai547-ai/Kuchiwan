// 雨の筋と地面のはね。1つのインスタンス描画にまとめる(描画1回)。屋根の高さは真下への光線で1mごとに調べ、屋根の下と屋内には降らせない
import * as THREE from 'three';
import { ATMO } from '../world/atmos.js';
import { WATER_LAYER } from '../world/aqua.js';
const N = 64, TOP = 70, COUNT = { low: [1300, 160], medium: [1800, 320], high: [3000, 560] };
export function createRain(game) {
  const h = new Float32Array(N * N).fill(1e3), cx = new Int32Array(N * N).fill(1 << 30), cz = new Int32Array(N * N).fill(1 << 30), order = [], tex = new THREE.DataTexture(h, N, N, THREE.RedFormat, THREE.FloatType), o = new THREE.Vector3(), d = new THREE.Vector3(0, -1, 0); tex.magFilter = tex.minFilter = THREE.NearestFilter; tex.needsUpdate = true;
  for (let b = -N / 2; b < N / 2; b++) for (let a = -N / 2; a < N / 2; a++) order.push([a, b]); order.sort((p, q) => p[0] * p[0] + p[1] * p[1] - q[0] * q[0] - q[1] * q[1]);
  const U = { tH: { value: tex }, uCam: { value: new THREE.Vector3() }, uT: { value: 0 }, uK: { value: 0 }, uPx: { value: 0.002 }, uA: { value: 1 }, uL: { value: new THREE.Vector3() }, uW: { value: new THREE.Vector2(0.9, 0.35) } };
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, uniforms: U, vertexShader: /* glsl */`
    attribute vec4 aR; uniform highp sampler2D tH; uniform vec3 uCam; uniform float uT, uK, uPx; uniform vec2 uW; varying vec2 vU; varying float vA, vS;
    float top( vec2 p ) { ivec2 i = ivec2( floor( p ) ); i = ( ( i % ${N} ) + ${N} ) % ${N}; return texelFetch( tH, i, 0 ).r; }
    void main() { vU = position.xy; vec3 p; float a = 0.; vS = step( 1., aR.w ); gl_Position = vec4( 2., 2., 2., 1. );
      if ( vS < .5 ) { // 筋: カメラのまわりの箱を繰り返し使う
        vec3 B = vec3( 23., 12., 23. ), v = vec3( uW.x, - ( 8. + 2.5 * aR.w ), uW.y ); p = aR.xyz * B + v * uT; vec3 c = uCam - vec3( 0., 1., 0. ); p = c + mod( p - c + B * .5, B ) - B * .5; float g = top( p.xz ); if ( p.y < g || g > 900. || aR.w > uK ) return;
        vec3 e = p - uCam; float dist = length( e ); vec3 dv = normalize( v ), sd = normalize( cross( dv, e / max( dist, .01 ) ) ); float w = max( .0035, dist * uPx * .62 ), L = .30 + .26 * aR.w; a = min( 1., .0085 / w ) * smoothstep( .5, 1.6, dist ) * smoothstep( 11.5, 8., dist ) * ( .55 + .45 * aR.w );
        p += sd * position.x * w - dv * ( position.y * .5 + .5 ) * L; p.y = max( p.y, g ); }
      else { // はね: 地面や屋根の上で一瞬だけ開く
        float q = fract( aR.w ), t = uT * ( 2.4 + q ) + aR.y * 7., k = floor( t ), f = fract( t ); vec2 r = fract( aR.xz + vec2( .7548777, .5698403 ) * mod( k, 512. ) ), B = vec2( 17. ); if ( q > uK ) return; vec2 c = uCam.xz; p.xz = c + mod( r * B - c + B * .5, B ) - B * .5; float g = top( p.xz ), g1 = max( abs( top( p.xz + vec2( .7, 0. ) ) - g ), abs( top( p.xz + vec2( 0., .7 ) ) - g ) ); if ( g > 900. || g1 > .28 ) return; p.y = g + .012;
        vec3 e = p - uCam; float dist = length( e ); vec3 sd = normalize( vec3( - e.z, 0., e.x ) + 1e-4 ); float s = ( .020 + .055 * f ) * ( .7 + .6 * q ); s = max( s, dist * uPx * 1.3 ); p += sd * position.x * s + vec3( 0., 1., 0. ) * ( position.y * .5 + .5 ) * s * 1.2; a = ( 1. - f ) * smoothstep( 9., 5., dist ) * .85; vA = a; vU = vec2( position.x, position.y * .5 + .5 ); }
      vA = a; vec4 m = viewMatrix * vec4( p, 1. ); if ( vS > .5 ) m.xyz *= .985; gl_Position = projectionMatrix * m; }`, fragmentShader: /* glsl */`
    uniform vec3 uL; uniform float uA; varying vec2 vU; varying float vA, vS; void main() { float a; if ( vS < .5 ) a = ( 1. - vU.x * vU.x ) * smoothstep( -1., -.2, vU.y ) * smoothstep( 1., .5, vU.y ) * .62; else { float r = length( vec2( vU.x, ( vU.y - .15 ) * 1.1 ) ); a = smoothstep( .95, .7, r ) * smoothstep( .35, .68, r ) * .5 + smoothstep( .34, .0, length( vU - vec2( 0., .28 ) ) ) * .45; } a = min( .95, a * vA * uA ); if ( a < .004 ) discard; gl_FragColor = vec4( uL, a );
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` });
  let mesh = null, tier = '', bx = 1 << 30, bz = 0, cur = 0;
  function build(q) { tier = q; if (mesh) { game.scene.remove(mesh); mesh.geometry.dispose(); } const [ns, np] = COUNT[q] || COUNT.high, r = game.rng.stream('rain'), a = new Float32Array((ns + np) * 4); for (let i = 0; i < ns + np; i++) a.set([r.next(), r.next(), r.next(), r.next() * 0.98 + (i < ns ? 0 : 1)], i * 4); const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('aR', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = ns + np; mesh = new THREE.Mesh(g, mat); mesh.name = 'rain'; mesh.frustumCulled = false; mesh.renderOrder = 30; mesh.visible = false; mesh.layers.set(WATER_LAYER); game.scene.add(mesh); }
  /** その場所で雨を受ける高さ(屋根・地面・水面のうち一番上)。まだ調べていなければ null */
  const R = { get mesh() { return mesh; }, heightAt(x, z) { const i = Math.floor(x), j = Math.floor(z), k = (j & (N - 1)) * N + (i & (N - 1)); return cx[k] === i && cz[k] === j ? h[k] : null; },
    frame(cam, rain, under) {
      const q = game.settings.quality; if (rain < 0.02 || under) { if (mesh) mesh.visible = false; return; } if (q !== tier) build(q); const c = cam.position, i0 = Math.floor(c.x), j0 = Math.floor(c.z); if (i0 !== bx || j0 !== bz) { bx = i0; bz = j0; cur = 0; }
      // 近い順に少しずつ調べる(1フレーム最大 160 本)。古い升は「降らない」高さにしてから調べ直す
      let n = 0, hit = false; const lim = q === 'low' ? 70 : 160; while (cur < order.length && n < lim) { const p = order[cur++], x = bx + p[0], z = bz + p[1], k = (z & (N - 1)) * N + (x & (N - 1)); if (cx[k] === x && cz[k] === z) continue; cx[k] = x; cz[k] = z; o.set(x + 0.5, 0, z + 0.5); const g = game.world.heightAt(o.x, o.z); o.y = g + TOP; const r = game.physics.raycast(o, d, TOP + 3, { groups: game.physics.G.RAY_WORLD ?? game.physics.G.RAY_ALL, filter: solid }), w = game.world.waterHeightAt(o.x, o.z); h[k] = Math.max(r ? o.y - r.dist : g, g, w ?? -1e3); n++; hit = true; } if (hit) tex.needsUpdate = true;
      U.uCam.value.copy(c); U.uT.value = game.time.t % 3600; U.uA.value = q === 'low' ? 1.7 : 1; U.uK.value = Math.min(1, rain); U.uPx.value = 2 * Math.tan(cam.fov * Math.PI / 360) / (game.renderer.domElement.height || 720); const e = 1.45; U.uL.value.set(ATMO[4] * e + 0.002, ATMO[5] * e + 0.0025, ATMO[6] * e + 0.003); mesh.visible = true;
    } };
  const solid = (c) => { const b = c.parent(); return !b || b.isFixed(); };
  return R;
}

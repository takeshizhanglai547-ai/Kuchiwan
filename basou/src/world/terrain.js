// 地形: 高さ・地表・メッシュ(チャンクLODをインスタンス1描画/段)・外周の山なみ・衝突
import * as THREE from 'three';
import { HeightGrid, makeNoise, smooth, clamp, SURF, SURF_API } from './geom.js';
export const GND = /* glsl */`
uniform mediump sampler2DArray tCol, tNrm; uniform sampler2D tNz;
vec4 bsTap( mediump sampler2DArray t, vec2 uv, float l, vec2 dx, vec2 dy, float k ) { float q = k * 7., f = fract( q ), i = floor( q ); vec4 a = textureGrad( t, vec3( uv + sin( vec2( 3., 7. ) * i ), l ), dx, dy ), b = textureGrad( t, vec3( uv + sin( vec2( 3., 7. ) * ( i + 1. ) ), l ), dx, dy ); return mix( a, b, smoothstep( .25, .75, f ) ); }
`;
export async function groundTextures(game) {
  const S = 512, L = 8, load = async (id, srgb) => {
    const t = await game.assets.texture(id, { linear: true }); const d = new Uint8Array(S * S * 4 * L); d.fill(128);
    if (t?.image) { const c = document.createElement('canvas'); c.width = S * 4; c.height = S * 2; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(t.image, 0, 0, S * 4, S * 2); const p = x.getImageData(0, 0, S * 4, S * 2).data, row = S * 4; for (let k = 0; k < L; k++) for (let j = 0; j < S; j++) { const o = (((k >> 2) * S + j) * S * 4 + (k & 3) * S) * 4; d.set(p.subarray(o, o + row), (k * S * S + j * S) * 4); } t.dispose(); }
    const a = new THREE.DataArrayTexture(d, S, S, L); a.format = THREE.RGBAFormat; a.type = THREE.UnsignedByteType; a.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; a.wrapS = a.wrapT = THREE.RepeatWrapping; a.minFilter = THREE.LinearMipmapLinearFilter; a.magFilter = THREE.LinearFilter; a.generateMipmaps = true; a.anisotropy = game.settings.quality === 'low' ? 2 : 8; a.needsUpdate = true; return a;
  };
  return { col: await load('tex_ground_col', true), nrm: await load('tex_ground_nrm', false) };
}
export const patch = (m, fn, key) => { m.onBeforeCompile = fn; m.customProgramCacheKey = () => key; return m; };
const VTX = `attribute vec4 aChunk; uniform highp sampler2D tH; uniform sampler2D tN; varying vec3 vW; vec3 bsN( vec2 xz ) { vec3 n = texture2D( tN, ( ( xz + 512. ) * .5 + .5 ) / 513. ).xyz * 2. - 1.; return normalize( n ); }\n`;
const POS = `ivec2 ij = ivec2( aChunk.xy + position.xy * aChunk.z + .5 ); vec3 bsP = vec3( float( ij.x ) * 2. - 512., texelFetch( tH, ij, 0 ).r - position.z * 2.2 * aChunk.z, float( ij.y ) * 2. - 512. );`;
/** 地表色の計算。w0: 林床,岩,土,トラック / w1: 砂利,舗装,畑土,コンクリ（残りは草） */
export const SPLAT = /* glsl */`
struct Gnd { vec3 c; vec2 n; float r; float h; };
Gnd bsGround( vec3 wp, vec3 N, vec4 w0, vec4 w1, float dist, float wet ) {
  vec4 nA = texture2D( tNz, wp.xz / 61. ), nB = texture2D( tNz, wp.xz / 337. + .2 ), nC = texture2D( tNz, wp.xz / 9. );
  float wg = max( 0., 1. - dot( w0, vec4( 1. ) ) - dot( w1, vec4( 1. ) ) ); float k = fract( nC.r * .8 + nA.g );
  vec2 uv = wp.xz / 2.7; vec2 dx = dFdx( uv ), dy = dFdy( uv ); vec3 C = vec3( 0. ); vec2 NN = vec2( 0. ); float RR = 0., W = 0., HH = 0.;
  float dry = smoothstep( .45, .8, nB.r * .6 + nA.r * .5 );
  #define LAY( w, l, sc, tint, ns, ro ) if ( w > .012 ) { vec4 a = bsTap( tCol, uv * sc, l, dx * sc, dy * sc, k ), b = bsTap( tNrm, uv * sc, l, dx * sc, dy * sc, k ); float q = w * ( .25 + b.b ) ; q *= q; C += a.rgb * tint * q; NN += ( b.rg * 2. - 1. ) * ns * q; RR += ro * q; HH += b.b * q; W += q; }
  vec3 gt = mix( vec3( .72, .75, .66 ), vec3( 1.14, .98, .82 ), dry ) * ( .62 + .74 * nA.b );
  float weed = smoothstep( .46, .78, nC.g * .55 + nA.r * .5 );
  LAY( wg * ( 1. - weed ), 0., 1., gt, 1., .93 ) LAY( wg * weed, 1., 1., gt * vec3( .92, 1.02, .86 ), 1., .95 )
  LAY( w0.x, 5., 1., vec3( .72, .78, .62 ) * ( .65 + .6 * nA.g ), 1., .96 )
  LAY( w0.z, 2., 1., vec3( .92, .9, .86 ) * ( .7 + .5 * nC.r ), 1.1, .95 ) LAY( w0.w, 2., 1.3, vec3( 1.22, 1.12, .98 ) * ( .85 + .25 * nC.g ), 1., .95 )
  LAY( w1.x, 3., 1.5, vec3( .95, .93, .88 ) * ( .75 + .45 * nC.r ), 1.2, .9 ) LAY( w1.y, 6., 1.2, vec3( 1.02, 1., .97 ) * ( .8 + .35 * nC.r ), .7, .88 )
  LAY( w1.z, 7., 1., vec3( .85, .86, .84 ) * ( .75 + .45 * nA.b ), 1., .97 ) LAY( w1.w, 6., .8, vec3( 1.72, 1.68, 1.56 ) * ( .72 + .4 * nC.r ), .5, .86 )
  if ( w0.y > .012 ) { vec3 an = abs( N ); vec2 ru = ( an.x > an.z ? wp.zy : wp.xy ) / 5.; if ( an.y > .85 ) ru = wp.xz / 5.; vec2 r2 = mat2( .8, .6, -.6, .8 ) * ru * .43 + nB.rg * .3; float rm = smoothstep( .4, .6, nC.r * .5 + nA.b * .5 ); vec4 a = mix( texture( tCol, vec3( ru, 4. ) ), texture( tCol, vec3( r2, 4. ) ), rm ), b = mix( texture( tNrm, vec3( ru, 4. ) ), texture( tNrm, vec3( r2, 4. ) ), rm ); a.rgb *= .6 + .8 * nA.g * ( .6 + .8 * nC.b ); float q = w0.y * ( .3 + b.b ); q *= q; float moss = smoothstep( .42, .70, nC.b * .45 + nA.r * .25 + N.y * .5 ); C += mix( a.rgb * .9, vec3( .045, .070, .018 ) * ( .6 + 1.2 * a.g ), moss ) * q; NN += ( b.rg * 2. - 1. ) * 1.3 * q; RR += .9 * q; HH += b.b * q; W += q; }
  Gnd g; W = max( W, 1e-4 ); g.c = C / W; g.n = NN / W; g.r = RR / W; g.h = HH / W;
  g.c *= .84 + .32 * nB.g; float fade = smoothstep( 260., 60., dist ); g.n *= fade;
  if ( wet > .01 ) { float hard = clamp( w1.y + w1.w + w0.z + w0.w + w1.x * .5, 0., 1. ) ; float pd = smoothstep( .56, .70, nA.r * .45 + nC.g * .55 - g.h * .10 ) * hard * wet * step( .9, N.y ); g.c *= mix( 1., .62, wet * .8 ); g.r = mix( g.r, .06, pd ); g.r = mix( g.r, g.r * .55, wet * ( 1. - pd ) ); g.n *= 1. - pd; g.c *= 1. - pd * .35; }
  return g;
}`;
export async function createTerrain(game) {
  const W = game.data.world, scene = game.scene, D = {}; const [hb, sb] = await Promise.all([game.assets.arrayBuffer('heightmap'), game.assets.arrayBuffer('surface')]);
  const hm = W?.heightmap, H = hb && hm ? HeightGrid.fromU16(new Uint16Array(hb), hm.min, hm.max) : new HeightGrid(); const SF = sb ? new Uint8Array(sb) : new Uint8Array(1024 * 1024); D.H = H; D.SF = SF;
  D.surfId = (x, z) => { const i = Math.floor(x + 512), j = Math.floor(z + 512); return i < 0 || j < 0 || i > 1023 || j > 1023 ? SURF.forest : SF[j * 1024 + i]; };
  D.surfaceAt = (x, z) => SURF_API[D.surfId(x, z)];
  const tex = await groundTextures(game), N = 513;
  const tH = new THREE.DataTexture(H.h, N, N, THREE.RedFormat, THREE.FloatType); tH.needsUpdate = true; D.tH = tH;
  const nd = new Uint8Array(N * N * 4), o = {}; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { H.normal(-512 + i * 2, -512 + j * 2, o, 2); const k = (j * N + i) * 4; nd[k] = (o.x * 0.5 + 0.5) * 255; nd[k + 1] = (o.y * 0.5 + 0.5) * 255; nd[k + 2] = (o.z * 0.5 + 0.5) * 255; nd[k + 3] = 255; }
  const tN = new THREE.DataTexture(nd, N, N); tN.magFilter = THREE.LinearFilter; tN.minFilter = THREE.LinearMipmapLinearFilter; tN.generateMipmaps = true; tN.needsUpdate = true; D.tN = tN;
  // 重み図
  const w0 = new Uint8Array(1024 * 1024 * 4), w1 = new Uint8Array(1024 * 1024 * 4), CH = new Int8Array(16).fill(-1); CH[SURF.forest] = 0; CH[SURF.rock] = 1; CH[SURF.dirt] = CH[SURF.yard] = CH[SURF.mud] = 2; CH[SURF.track] = 3; CH[SURF.gravel] = CH[SURF.ballast] = 4; CH[SURF.water] = 4; CH[SURF.asphalt] = 5; CH[SURF.field] = CH[SURF.paddy] = 6; CH[SURF.concrete] = CH[SURF.floor] = 7;
  { const K = [1, 2, 1, 2, 4, 2, 1, 2, 1], OF = [-1025, -1024, -1023, -1, 0, 1, 1023, 1024, 1025]; for (let j = 1; j < 1023; j++) for (let i = 1; i < 1023; i++) { const k = j * 1024 + i, c = SF[k]; if (c === SF[k - 1025] && c === SF[k + 1025] && c === SF[k - 1023] && c === SF[k + 1023]) { const q = CH[c]; if (q >= 0) (q < 4 ? w0 : w1)[k * 4 + (q & 3)] = 255; continue; } for (let m = 0; m < 9; m++) { const q = CH[SF[k + OF[m]]]; if (q >= 0) { const a = q < 4 ? w0 : w1, p = k * 4 + (q & 3); a[p] = Math.min(255, a[p] + K[m] * 15.94); } } } }
  const wt = (d) => { const t = new THREE.DataTexture(d, 1024, 1024); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t; }; D.tW0 = wt(w0); D.tW1 = wt(w1);
  // 用水路の抜き穴: 中心線からの距離
  const dt = new Uint8Array(1024 * 1024).fill(255); for (const L of W?.ditches || []) for (let i = 0; i < L.length - 1; i++) { const a = L[i], b = L[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz; for (let z = Math.floor(Math.min(a[1], b[1]) - 3); z <= Math.max(a[1], b[1]) + 3; z++) for (let x = Math.floor(Math.min(a[0], b[0]) - 3); x <= Math.max(a[0], b[0]) + 3; x++) { const px = x + 0.5 - a[0], pz = z + 0.5 - a[1], t0 = (px * dx + pz * dz) / l2, t = clamp(t0, 0, 1), d = Math.hypot(px - dx * t, pz - dz * t) + ((i === 0 && t0 < 0) || (i === L.length - 2 && t0 > 1) ? 0.4 : 0), k = (z + 512) * 1024 + x + 512; dt[k] = Math.min(dt[k], d / 3 * 255); } }
  const tD = new THREE.DataTexture(dt, 1024, 1024, THREE.RedFormat); tD.magFilter = tD.minFilter = THREE.LinearFilter; tD.unpackAlignment = 1; tD.needsUpdate = true;
  D.uni = { tH: { value: tH }, tN: { value: tN }, tCol: { value: tex.col }, tNrm: { value: tex.nrm }, tNz: { value: game.world.noise2 }, tW0: { value: D.tW0 }, tW1: { value: D.tW1 }, tD: { value: tD } };
  const FRAG = (far) => (s) => {
    Object.assign(s.uniforms, D.uni);
    s.vertexShader = (far ? 'varying vec3 vW;\n' : VTX) + s.vertexShader; if (!far) s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', POS + ' vec3 objectNormal = bsN( bsP.xz );').replace('#include <begin_vertex>', 'vec3 transformed = bsP; vW = bsP;'); else s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vW = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n varying vec3 vW; uniform sampler2D tN, tW0, tW1, tD; ' + GND + SPLAT)
      .replace('#include <map_fragment>', (far ? 'vec3 gN = normalize( vNormal ); gN = normalize( ( vec4( gN, 0. ) * viewMatrix ).xyz ); vec4 a0 = vec4( 1., 0., 0., 0. ), a1 = vec4( 0. ); a0.y = smoothstep( .66, .55, gN.y ); a0.x = 1. - a0.y;' : `vec3 gN = normalize( texture2D( tN, ( ( vW.xz + 512. ) * .5 + .5 ) / 513. ).xyz * 2. - 1. ); if ( texture2D( tD, ( vW.xz + 512. ) / 1024. ).r < .118 ) discard; vec2 jw = ( texture2D( tNz, vW.xz / 7. ).rg - .5 ) * 1.5 + ( texture2D( tNz, vW.xz / 1.7 ).ba - .5 ) * .5; vec2 wu = ( vW.xz + jw + 512. ) / 1024.; vec4 a0 = texture2D( tW0, wu ), a1 = texture2D( tW1, wu );`) + `
        float gd = length( vFogRel ); Gnd gg = bsGround( vW, gN, a0, a1, gd, uAtmo[4].x ); 
        float can = a0.x * ${far ? '1.' : 'smoothstep( 60., 240., gd )'}; if ( can > 0. ) { vec4 cn = texture2D( tNz, vW.xz / 34. ), cm = texture2D( tNz, vW.xz / 190. ); gg.c = mix( gg.c, mix( vec3( .030, .055, .020 ), vec3( .085, .125, .038 ), cn.b * .55 + cm.g * .6 ) * ( .6 + .7 * cn.a ), can ); gg.n += ( cn.gb - .5 ) * 2.6 * can; }
        diffuseColor.rgb = gg.c;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gg.r;').replace('#include <normal_fragment_maps>', 'vec3 gW = normalize( gN + vec3( gg.n.x, 0., gg.n.y ) * .75 ); normal = normalize( ( viewMatrix * vec4( gW, 0. ) ).xyz );')
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= mix( .55, 1., smoothstep( .0, .55, gg.h ) ); reflectedLight.indirectSpecular *= .5 + .5 * uAtmo[4].x;');
  };
  const mat = patch(new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 }), FRAG(false), 'bs_terrain'), dep = patch(new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }), (s) => { Object.assign(s.uniforms, { tH: D.uni.tH, tN: D.uni.tN }); s.vertexShader = VTX + s.vertexShader.replace('#include <begin_vertex>', POS + ' vec3 transformed = bsP;'); }, 'bs_terrain_d'); mat.shadowSide = THREE.FrontSide;
  // チャンク
  const LOD = [1, 2, 4, 8], meshes = [], cap = 256; for (const st of LOD) {
    const n = 32 / st, p = [], ix = [], q = n + 1; for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) p.push(i, j, 0); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * q + i; ix.push(a, a + q, a + 1, a + 1, a + q, a + q + 1); }
    const edge = (f) => { for (let i = 0; i < n; i++) { const [a, b] = [f(i), f(i + 1)], k = p.length / 3; p.push(a[0], a[1], 0, b[0], b[1], 0, a[0], a[1], 1, b[0], b[1], 1); ix.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } }; edge((i) => [i, n]); edge((i) => [n - i, 0]); edge((i) => [n, n - i]); edge((i) => [0, i]);
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(p.map(() => 1), 3)); g.setIndex(ix); const at = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); at.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aChunk', at); g.instanceCount = 0;
    const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.receiveShadow = m.castShadow = true; m.customDepthMaterial = dep; m.name = 'terrain' + st; m.layers.enable(2); scene.add(m); meshes.push(m);
  }
  const ch = []; for (let j = 0; j < 16; j++) for (let i = 0; i < 16; i++) { let a = 1e9, b = -1e9; for (let z = 0; z <= 32; z++) for (let x = 0; x <= 32; x++) { const v = H.h[(j * 32 + z) * N + i * 32 + x]; a = Math.min(a, v); b = Math.max(b, v); } ch.push({ i, j, cx: -480 + i * 64, cz: -480 + j * 64, box: new THREE.Box3(new THREE.Vector3(-512 + i * 64, a - 3, -512 + j * 64), new THREE.Vector3(-448 + i * 64, b, -448 + j * 64)) }); }
  D.cull = (cam, fr, full) => { const c = [0, 0, 0, 0], k = game.settings.quality === 'low' ? 0.6 : 1; for (const q of ch) { const dx = Math.max(0, Math.abs(cam.position.x - q.cx) - 32), dz = Math.max(0, Math.abs(cam.position.z - q.cz) - 32), d = Math.hypot(dx, dz, cam.position.y * 0.5); if (!full && d > 50 && !fr.intersectsBox(q.box)) continue; const l = d < 70 * k ? 0 : d < 190 * k ? 1 : d < 420 * k ? 2 : 3, a = meshes[l].geometry.attributes.aChunk; a.setXYZW(c[l]++, q.i * 32, q.j * 32, LOD[l], 0); } meshes.forEach((m, l) => { m.geometry.instanceCount = c[l]; m.visible = c[l] > 0; m.geometry.attributes.aChunk.needsUpdate = true; }); };
  // 外周の山なみ（512m→3.4km）
  { const nz = makeNoise('outer'), S = [1, 1.02, 1.05, 1.09, 1.14, 1.2, 1.28, 1.38, 1.5, 1.65, 1.85, 2.1, 2.4, 2.8, 3.3, 3.9, 4.7, 5.6, 6.6], M = game.settings.quality === 'low' ? 64 : 128, p = [], ix = []; const per = []; for (let s = 0; s < 4; s++) for (let i = 0; i < M; i++) { const t = -512 + 1024 * i / M; per.push(s === 0 ? [t, -512] : s === 1 ? [512, t] : s === 2 ? [-t, 512] : [-512, -t]); }
    D.outer = (x, z) => { const d = Math.max(Math.abs(x), Math.abs(z)) - 512; if (d <= 0) return H.at(x, z); const b = H.at(clamp(x, -512, 512), clamp(z, -512, 512)), r = nz.ridge(x / 760, z / 760, 3), m = 46 + 150 * r * smooth(0, 700, d) + 250 * smooth(500, 2300, d) * (0.35 + 0.65 * nz.ridge(x / 1500 + 4, z / 1500, 2)) + 9 * nz(x / 60, z / 60); return b + (m - b) * smooth(0, 170, d); };
    for (const s of S) for (const q of per) { const x = q[0] * s, z = q[1] * s; p.push(x, s === 1 ? H.at(q[0], q[1]) - 0.3 : D.outer(x, z), z); } const n = per.length; for (let k = 0; k < S.length - 1; k++) for (let i = 0; i < n; i++) { const a = k * n + i, b = k * n + (i + 1) % n; ix.push(a, b, a + n, b, b + n, a + n); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); const m = new THREE.Mesh(g, patch(new THREE.MeshStandardMaterial({ roughness: 1, side: THREE.DoubleSide }), FRAG(true), 'bs_outer')); m.frustumCulled = false; m.name = 'outer_mountains'; m.layers.enable(2); scene.add(m); }
  // 衝突: Rapier heightfield（列優先: 行=z, 列=x）
  { const R = game.physics.R, a = new Float32Array(N * N); for (let x = 0; x < N; x++) for (let z = 0; z < N; z++) a[x * N + z] = H.h[z * N + x]; const c = game.physics.world.createCollider(R.ColliderDesc.heightfield(N - 1, N - 1, a, { x: 1024, y: 1, z: 1024 }).setFriction(0.9).setCollisionGroups(game.physics.G.WORLD)); game.physics.setData(c, { tag: 'terrain' }); D.collider = c; }
  return D;
}

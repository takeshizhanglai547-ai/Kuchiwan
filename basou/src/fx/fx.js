// 効果。game.fx  粒子は全種1ドローコール（前乗算αで加算と通常を混在）、痕1、タイヤ痕1。
//   burst(kind,pos,{dir,scale,color}) / decal('bullet'|'scorch'|'wet'|'mud',pos,normal,size) / skid(key,i,pos,normal,width,alpha,surf) / skidEnd(key,i)
//   glow(pos,size,r,g,b,a) 毎フレーム描く光点 / tracer(o,dir,len) / stars(actor,sec) / trail(obj,{kind,rate,sec})→stop() / shake(amt,sec)
import * as THREE from 'three';
import { makeAtlas, makeDecalAtlas, CELL as C } from './atlas.js';
import { clamp, damp, heightAt } from '../player/util.js';
import { createWaterFx } from './waterfx.js';
const V = THREE.Vector3; const _a = new V(), _b = new V(), _c = new V(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), Z = new V(0, 0, 1);
// n個数 c:コマ life[s] s0→s1 大きさ v初速 up上向き sp散り g重力 d抵抗 a不透明 add加算率 st伸び b:跳ねて転がる col:[r,g,b](linear, 1超=発光) fi:立ち上がり
const K = {
  dust: [{ n: 4, c: [0, 1], life: [0.7, 1.5], s0: 0.35, s1: 1.7, v: 0.9, up: 0.7, sp: 0.35, g: -0.15, d: 1.8, a: 0.3, col: [0.52, 0.43, 0.31] }],
  tyre: [{ n: 2, c: [0, 1], life: [0.6, 1.3], s0: 0.3, s1: 1.9, v: 0.6, up: 0.7, sp: 0.2, g: -0.3, d: 1.5, a: 0.34, col: [0.8, 0.8, 0.82] }],
  smoke: [{ n: 1, c: [0, 1], life: [1.6, 2.8], s0: 0.5, s1: 2.7, v: 0.4, up: 1.7, sp: 0.2, g: -0.5, d: 0.6, a: 0.55, col: [0.055, 0.052, 0.05] }],
  steam: [{ n: 1, c: [0, 1], life: [0.7, 1.4], s0: 0.22, s1: 1.2, v: 0.3, up: 1.1, sp: 0.15, g: -0.3, d: 1, a: 0.26, col: [0.85, 0.87, 0.9] }],
  fire: [{ n: 2, c: [9, 10], life: [0.35, 0.75], s0: 0.75, s1: 0.25, v: 0.3, up: 2.2, sp: 0.22, g: -1.5, d: 0.8, a: 0.95, add: 0.85, col: [4, 1.8, 0.45] }, { n: 0.4, c: [2], life: [0.6, 1.3], s0: 0.0945, s1: 0.027, v: 1, up: 3, sp: 0.3, g: -0.5, d: 0.6, a: 1, add: 1, col: [6, 2.4, 0.5] }],
  jet: [{ n: 3, c: [9, 10], life: [0.09, 0.2], s0: 0.34, s1: 0.1, v: 8, up: 0, sp: 0.05, dirW: 1, g: 0, d: 1, a: 1, add: 0.95, col: [4.5, 2.4, 1.2] }, { n: 0.6, c: [0, 1], life: [0.4, 0.8], s0: 0.2, s1: 1.1, v: 4, up: 0.4, sp: 0.1, dirW: 1, g: -0.2, d: 2, a: 0.28, col: [0.5, 0.5, 0.52] }],
  spark: [{ n: 12, c: [2], life: [0.2, 0.6], s0: 0.0756, s1: 0.0324, v: 6, up: 1.6, sp: 0.05, g: 11, d: 0.6, a: 1, add: 1, st: 0.035, col: [9, 4.6, 1.5] }],
  impact: [{ n: 1, c: [15], life: [0.07, 0.1], s0: 0.5, s1: 0.75, v: 0, up: 0, sp: 0, g: 0, d: 0, a: 0.55, add: 0.7, col: [1.8, 1.7, 1.5] }, { n: 4, c: [0], life: [0.25, 0.5], s0: 0.12, s1: 0.5, v: 1.4, up: 0.3, sp: 0.05, g: 0, d: 4, a: 0.25, col: [0.75, 0.72, 0.68] }, { n: 3, c: [7], life: [0.3, 0.5], s0: 0.05, s1: 0.05, v: 2.6, up: 1.5, sp: 0.08, g: 9, d: 0.5, a: 0.5, col: [0.75, 0.82, 0.9] }],
  sweat: [{ n: 5, c: [7], life: [0.35, 0.6], s0: 0.05, s1: 0.05, v: 2.2, up: 1.8, sp: 0.08, g: 9, d: 0.5, a: 0.6, col: [0.8, 0.88, 0.95] }],
  chip: [{ n: 5, c: [14], life: [0.5, 1.1], s0: 0.04, s1: 0.04, v: 2.6, up: 1.4, sp: 0.03, g: 10, d: 0.4, a: 1, b: 1, col: [0.34, 0.31, 0.28] }, { n: 3, c: [0, 1], life: [0.4, 0.8], s0: 0.12, s1: 0.65, v: 1, up: 0.3, sp: 0.03, g: 0, d: 3, a: 0.32, col: [0.6, 0.56, 0.5] }],
  water: [{ n: 14, c: [7], life: [0.5, 1.05], s0: 0.24, s1: 0.6, v: 2.3, up: 4.4, sp: 0.35, g: 9, d: 0.35, a: 0.9, col: [1.15, 1.25, 1.3] }, { n: 5, c: [0, 1], life: [0.5, 1], s0: 0.5, s1: 1.7, v: 1.0, up: 1.8, sp: 0.35, g: 3, d: 1.4, a: 0.42, col: [1.05, 1.12, 1.16] }],
  mud: [{ n: 7, c: [14], life: [0.5, 1], s0: 0.06, s1: 0.06, v: 2.6, up: 3.4, sp: 0.2, g: 10, d: 0.3, a: 1, col: [0.14, 0.095, 0.055] }, { n: 4, c: [7], life: [0.35, 0.7], s0: 0.2, s1: 0.55, v: 1.6, up: 2.6, sp: 0.25, g: 9, d: 0.5, a: 0.75, col: [0.22, 0.16, 0.1] }],
  soup: [{ n: 16, c: [7], life: [0.4, 0.8], s0: 0.12, s1: 0.3, v: 3.4, up: 2.4, sp: 0.1, g: 10, d: 0.5, a: 0.85, col: [0.5, 0.29, 0.11] }, { n: 5, c: [13], life: [1, 2.2], s0: 0.04, s1: 0.04, v: 2.6, up: 2.8, sp: 0.1, g: 10, d: 0.3, a: 1, b: 1, col: [0.9, 0.87, 0.76] }, { n: 4, c: [4], life: [1, 2.2], s0: 0.05, s1: 0.05, v: 2.4, up: 2.6, sp: 0.1, g: 8, d: 0.6, a: 1, b: 1, col: [0.03, 0.1, 0.05] }],
  leaf: [{ n: 9, c: [4], life: [1.4, 3], s0: 0.075, s1: 0.075, v: 2.2, up: 2, sp: 0.3, g: 1.6, d: 1.9, a: 1, b: 1, sw: 1, col: [0.12, 0.26, 0.06] }],
  spray: [{ n: 7, c: [7], life: [0.35, 0.8], s0: 0.16, s1: 0.42, v: 1.3, up: 2.3, sp: 0.3, g: 9, d: 0.5, a: 0.75, col: [1.1, 1.18, 1.22] }, { n: 2, c: [0, 1], life: [0.5, 1.0], s0: 0.35, s1: 1.2, v: 0.7, up: 0.9, sp: 0.35, g: 2, d: 1.4, a: 0.20, col: [1.0, 1.06, 1.1] }],
  mist: [{ n: 1, c: [0, 1], life: [2.0, 4.4], s0: 0.8, s1: 3.2, v: 0.9, up: 0.9, sp: 0.6, g: -0.03, d: 0.8, a: 0.13, col: [0.92, 0.97, 1.0] }],
  surf: [{ n: 16, c: [7], life: [0.6, 1.35], s0: 0.30, s1: 0.85, v: 2.1, up: 5.4, sp: 0.9, g: 9.2, d: 0.3, a: 0.9, col: [1.15, 1.22, 1.26] }, { n: 6, c: [0, 1], life: [0.8, 1.7], s0: 0.8, s1: 2.8, v: 1.2, up: 2.6, sp: 0.8, g: 3, d: 1.1, a: 0.34, col: [1.05, 1.1, 1.14] }],
  rice: [{ n: 14, c: [12], life: [1.2, 2.4], s0: 0.22, s1: 0.22, v: 2.4, up: 3.6, sp: 0.6, g: 3.6, d: 1.3, a: 1, b: 1, sw: 1, col: [0.62, 0.47, 0.17] }, { n: 3, c: [0, 1], life: [0.6, 1.3], s0: 0.4, s1: 1.7, v: 0.8, up: 1, sp: 0.5, g: 0, d: 1.6, a: 0.22, col: [0.68, 0.56, 0.32] }],
  wood: [{ n: 13, c: [8], life: [1.2, 2.6], s0: 0.15, s1: 0.15, v: 3.6, up: 3, sp: 0.35, g: 9.5, d: 0.35, a: 1, b: 1, col: [0.36, 0.23, 0.12] }, { n: 4, c: [0, 1], life: [0.5, 1.1], s0: 0.3, s1: 1.4, v: 0.9, up: 0.5, sp: 0.3, g: 0, d: 2, a: 0.3, col: [0.5, 0.42, 0.33] }],
  glass: [{ n: 22, c: [6], life: [0.9, 2.2], s0: 0.055, s1: 0.055, v: 3.4, up: 1.8, sp: 0.35, g: 10, d: 0.25, a: 0.8, add: 0.25, b: 1, col: [0.85, 1.05, 1.05] }],
  feather: [{ n: 10, c: [5], life: [2, 4], s0: 0.12, s1: 0.12, v: 1.8, up: 2, sp: 0.25, g: 0.7, d: 2.4, a: 1, b: 1, sw: 1, col: [0.9, 0.88, 0.84] }],
  star: [{ n: 6, c: [3], life: [0.5, 1], s0: 0.16, s1: 0.05, v: 1.8, up: 1.6, sp: 0.15, g: 2, d: 1.5, a: 1, col: [1.6, 1.15, 0.16] }],
  poof: [{ n: 12, c: [0, 1], life: [0.4, 0.9], s0: 0.4, s1: 1.5, v: 2, up: 0.8, sp: 0.35, g: -0.3, d: 3, a: 0.5, col: [0.88, 0.88, 0.88] }],
  confetti: [{ n: 34, c: [13], life: [2, 4], s0: 0.055, s1: 0.055, v: 3.4, up: 5, sp: 0.3, g: 2.3, d: 1.5, a: 1, b: 1, sw: 1, hue: 1, col: [1, 1, 1] }],
  muzzle: [{ n: 1, c: [15], life: [0.045, 0.06], s0: 0.42, s1: 0.62, v: 0, up: 0, sp: 0, g: 0, d: 0, a: 1, add: 1, col: [9, 5.6, 2.2] }, { n: 6, c: [0, 1], life: [0.5, 1.2], s0: 0.14, s1: 1, v: 4, dirW: 0.9, up: 0.2, sp: 0.03, g: -0.2, d: 3.6, a: 0.28, col: [0.75, 0.75, 0.75] }, { n: 4, c: [2], life: [0.05, 0.12], s0: 0.081, s1: 0.027, v: 14, dirW: 1, up: 0, sp: 0.02, g: 4, d: 2, a: 1, add: 1, st: 0.03, col: [9, 5, 2] }],
  rocket: [{ n: 3, c: [2], life: [0.15, 0.42], s0: 0.135, s1: 0.0324, v: 3, dirW: 0.8, up: 0, sp: 0.03, g: 4, d: 1.6, a: 1, add: 1, st: 0.03, col: [9, 5.4, 2] }, { n: 0.8, c: [0, 1], life: [0.6, 1.4], s0: 0.12, s1: 0.8, v: 0.5, dirW: 0.6, up: 0.2, sp: 0.03, g: -0.1, d: 2, a: 0.3, col: [0.72, 0.72, 0.74] }],
  explosion: [{ n: 1, c: [2], life: [0.13, 0.13], s0: 9, s1: 11, v: 0, up: 0, sp: 0, g: 0, d: 0, a: 0.9, add: 1, col: [8, 5, 2.6] }, { n: 26, c: [9, 10], life: [0.4, 1.05], s0: 1.7, s1: 4.6, v: 8, up: 2.4, sp: 0.5, g: -2, d: 3.4, a: 1, add: 0.72, col: [4.6, 1.9, 0.5], fi: 0 }, { n: 16, c: [0, 1], life: [1.8, 4.2], s0: 1.6, s1: 6.4, v: 4.6, up: 3.8, sp: 0.7, g: -1, d: 1.4, a: 0.72, col: [0.05, 0.045, 0.042], del: 0.12 }, { n: 34, c: [2], life: [0.5, 1.4], s0: 0.189, s1: 0.054, v: 14, up: 5, sp: 0.4, g: 10, d: 0.8, a: 1, add: 1, st: 0.028, col: [10, 4.4, 1.1] }, { n: 18, c: [14], life: [1.2, 2.4], s0: 0.16, s1: 0.16, v: 9, up: 7, sp: 0.5, g: 11, d: 0.3, a: 1, b: 1, col: [0.06, 0.055, 0.05] }, { n: 10, c: [0, 1], life: [0.8, 1.7], s0: 1, s1: 4, v: 9, up: -0.4, sp: 0.3, g: 0, d: 3.4, a: 0.36, col: [0.5, 0.43, 0.34], flat: 1 }],
  firework: [{ n: 1, c: [2], life: [0.12, 0.12], s0: 6, s1: 8, v: 0, up: 0, sp: 0, g: 0, d: 0, a: 0.8, add: 1, col: [6, 5, 4] }, { n: 80, c: [2], life: [0.6, 1.5], s0: 0.27, s1: 0.054, v: 11, up: 1, sp: 0.1, g: 3.2, d: 2.1, a: 1, add: 1, st: 0.03, hue: 2, ball: 1, col: [2.6, 2.6, 2.6] }, { n: 7, c: [0, 1], life: [0.9, 2], s0: 0.7, s1: 2.8, v: 2, up: 0.8, sp: 0.4, g: -0.2, d: 2, a: 0.32, col: [0.62, 0.62, 0.65] }],
};
K.goldspark = K.spark; K.dirt = K.mud; K.pot = K.tile = K.stone = K.chip; K.shoji = K.wood; K.splash = K.water; K.straw = K.rice; K.petal = K.leaf; K.sweatdrop = K.sweat;
const HUES = [[1, 0.22, 0.12], [0.2, 0.9, 0.35], [1, 0.72, 0.15], [0.28, 0.5, 1], [1, 0.35, 0.75], [1, 0.95, 0.85]];
const VS = `
attribute vec3 iPos; attribute vec4 iDat; attribute vec4 iCol; attribute vec3 iVel; varying vec2 vUv; varying vec4 vCol; varying float vAdd; varying float vRaw;
#include <common>
#include <fog_pars_vertex>
#include <logdepthbuf_pars_vertex>
void main(){ float cell=floor(iDat.z+.5); vec2 c=vec2(mod(cell,4.),floor(cell/4.)); vUv=(c+vec2(position.x+.5,position.y+.5))*.25; vCol=iCol; vAdd=min(iDat.w,1.); vRaw=vAdd>.05?1.:0.;
 vec4 mvPosition=viewMatrix*vec4(iPos,1.); float s=iDat.x; vec2 q=position.xy*s; vec3 vv=(viewMatrix*vec4(iVel,0.)).xyz; float L=length(vv.xy);
 if(L>1e-4){ vec2 ax=vv.xy/L; q=ax*(position.y*(s+L))+vec2(ax.y,-ax.x)*(position.x*s); } else { float a=iDat.y, cs=cos(a), sn=sin(a); q=vec2(q.x*cs-q.y*sn,q.x*sn+q.y*cs); }
 mvPosition.xy+=q; float d=-mvPosition.z; vCol.a*=smoothstep(.15,.9,d-s*.25); gl_Position=projectionMatrix*mvPosition;
 #include <logdepthbuf_vertex>
 #include <fog_vertex>
}`;
const FS = `
uniform sampler2D map; uniform vec3 uAmb; varying vec2 vUv; varying vec4 vCol; varying float vAdd; varying float vRaw;
#include <common>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
void main(){ 
 #include <logdepthbuf_fragment>
 vec4 t=texture2D(map,vUv); float a=t.a*vCol.a; if(a<.003) discard; vec3 lit=vCol.rgb*(.45+.75*t.r)*uAmb; vec3 em=vCol.rgb*mix(pow(vec3(t.r),vec3(.9,2.1,3.2)),vec3(1.),step(.99,vAdd)); vec3 col=mix(lit,em,vRaw); gl_FragColor=vec4(col,1.);
 #include <fog_fragment>
 gl_FragColor.rgb*=a; gl_FragColor.a=a*(1.-vAdd);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`;
export default (game) => {
  const low = game.settings.quality === 'low', MAX = low ? 420 : game.settings.quality === 'medium' ? 900 : 1500, QN = low ? 0.45 : 1, SPR = 96, rng = game.rng.stream('fx'); let head = 0, live = 0;
  const p = { x: new Float32Array(MAX), y: new Float32Array(MAX), z: new Float32Array(MAX), vx: new Float32Array(MAX), vy: new Float32Array(MAX), vz: new Float32Array(MAX), t: new Float32Array(MAX), L: new Float32Array(MAX), s0: new Float32Array(MAX), s1: new Float32Array(MAX), r: new Float32Array(MAX), w: new Float32Array(MAX), g: new Float32Array(MAX), d: new Float32Array(MAX), a: new Float32Array(MAX), add: new Float32Array(MAX), st: new Float32Array(MAX), c: new Uint8Array(MAX), cr: new Float32Array(MAX), cg: new Float32Array(MAX), cb: new Float32Array(MAX), gy: new Float32Array(MAX), b: new Uint8Array(MAX), sw: new Uint8Array(MAX), on: new Uint8Array(MAX) };
  const spr = { n: 0, d: new Float32Array(SPR * 10) }; const order = new Uint16Array(MAX), depth = new Float32Array(MAX); const trails = [], stars = []; let mesh, mat, geo, B, flash = null, flashK = 0;
  const DN = low ? 48 : 160; let decM, decI = 0; const decT = new Float32Array(DN), decS = []; const SK = low ? 260 : 900; let sk, skI = 0, skDirty = false; const skL = new Map();
  const api = {
    name: 'fx', order: 400, stats: () => ({ live }), KINDS: Object.keys(K), glow, burst, decal, skid, skidEnd, tracer, sprite, shake: (a, s) => game.cam?.shake?.(a, s),
    stars(actor, sec = 6) { let s = stars.find((q) => q.a === actor); if (!s) stars.push(s = { a: actor, t: 0 }); s.end = s.t + sec; return s; },
    trail(obj, { kind = 'smoke', rate = 0.04, sec = 3, scale = 0.5 } = {}) { const t = { obj, kind, rate, left: sec, acc: 0, scale }; trails.push(t); return () => { t.left = 0; }; }, trailEnd() {},
    init() {
      game.fx = api; const tex = makeAtlas(rng, low ? 64 : 128); geo = new THREE.InstancedBufferGeometry(); const q = new THREE.PlaneGeometry(1, 1); geo.index = q.index; geo.setAttribute('position', q.attributes.position); const N = MAX + SPR; B = {}; for (const [k, n] of [['iPos', 3], ['iDat', 4], ['iCol', 4], ['iVel', 3]]) { B[k] = new THREE.InstancedBufferAttribute(new Float32Array(N * n), n); B[k].setUsage(THREE.DynamicDrawUsage); geo.setAttribute(k, B[k]); } geo.instanceCount = 0;
      mat = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), map: { value: tex }, uAmb: { value: new THREE.Color(1, 1, 1) } }, transparent: true, depthWrite: false, fog: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor }); mat.uniforms.map.value = tex; mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.renderOrder = 50; mesh.name = 'fx_particles'; mesh.layers.set(1); /* 水面より後に重ねる */ mesh.userData.fx = true; game.scene.add(mesh);
      const dt = makeDecalAtlas(rng, low ? 64 : 128), dg = new THREE.PlaneGeometry(1, 1), dm = new THREE.MeshStandardMaterial({ map: dt, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, roughness: 0.9 }); const off = new THREE.InstancedBufferAttribute(new Float32Array(DN * 2), 2); dg.setAttribute('dOff', off); dm.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 dOff; varying float vFade;').replace('#include <uv_vertex>', '#include <uv_vertex>\n vMapUv=vec2((uv.x+dOff.x)*.25,uv.y); vFade=dOff.y;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vFade;').replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.a*=vFade;'); }; decM = new THREE.InstancedMesh(dg, dm, DN); decM.frustumCulled = false; decM.receiveShadow = true; decM.renderOrder = 3; decM.name = 'fx_decals'; decM.count = 0; decM.off = off; game.scene.add(decM);
      const sg = new THREE.BufferGeometry(), pos = new Float32Array(SK * 12), col = new Float32Array(SK * 16), nor = new Float32Array(SK * 12), ix = new Uint32Array(SK * 6); for (let i = 0; i < SK; i++) { ix.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3], i * 6); for (let j = 0; j < 4; j++) nor[i * 12 + j * 3 + 1] = 1; } sg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); sg.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); sg.setAttribute('color', new THREE.BufferAttribute(col, 4)); sg.setIndex(new THREE.BufferAttribute(ix, 1)); sk = new THREE.Mesh(sg, new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, depthWrite: false, roughness: 0.95, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })); sk.frustumCulled = false; sk.renderOrder = 2; sk.name = 'fx_skids'; sk.receiveShadow = true; game.scene.add(sk);
      if (!low) { flash = new THREE.PointLight(0xffa050, 0, 38, 1.6); game.scene.add(flash); }
      game.events.on('actor:down', ({ actor }) => { if (actor && actor.kind !== 'vehicle') api.stars(actor, 9); });
    },
    reset() { p.on.fill(0); stars.length = trails.length = 0; spr.n = 0; decT.fill(0); decM && (decM.count = 0); skL.clear(); if (sk) { sk.geometry.attributes.color.array.fill(0); skDirty = true; } },
    update, frame,
  };
  function burst(kind, pos, o = {}) {
    const L = K[kind] || K.poof, sc = o.scale ?? 1, dir = o.dir, cp = game.camera.position, far = (pos.x - cp.x) ** 2 + (pos.z - cp.z) ** 2; if (far > 190 * 190) return; const lod = (far > 70 * 70 ? 0.45 : 1) * QN; const col = o.color ? CO.set(o.color) : null; if (flash && (kind === 'explosion' || kind === 'firework' || kind === 'muzzle')) { flash.position.set(pos.x, pos.y + 0.7, pos.z); flashK = kind === 'explosion' ? 900 * sc : kind === 'firework' ? 420 : 60; flash.color.set(kind === 'firework' ? 0xffd0e0 : 0xffa050); }
    const ps = Math.sqrt(sc), hue = kind === 'firework' ? rng.int(0, 5) : 0, hue2 = rng.int(0, 5);
    for (const e of L) {
      let n = e.n * lod * (e.n > 3 ? clamp(sc, 0.3, 1.8) : 1); n = Math.floor(n) + (rng.next() < n % 1 ? 1 : 0); if (e.n >= 1 && n < 1) n = 1; const gy = e.b ? heightAt(game, pos.x, pos.z) : 0, gb = e.b ? (pos.y - gy > 6 || pos.y < gy - 0.3 ? pos.y - 1.1 : gy) : 0;
      for (let k = 0; k < n; k++) {
        let i = head; for (let t = 0; t < 8 && p.on[i]; t++) i = (i + 1) % MAX; head = (i + 1) % MAX; rng.onSphere(_b); const sp = e.sp * sc; p.on[i] = 1; p.x[i] = pos.x + rng.sym(sp); p.y[i] = pos.y + rng.sym(sp * 0.6) + (e.del ? 0.4 : 0); p.z[i] = pos.z + rng.sym(sp); const v = e.v * (e.ball ? 0.92 + 0.12 * rng.next() : 0.35 + 0.65 * rng.next()) * (e.v > 5 ? ps : 0.6 + 0.4 * ps); if (e.flat) { _b.y = 0.05; _b.normalize(); } let vx = _b.x * v, vy = _b.y * v + e.up * ps * (0.6 + 0.4 * rng.next()), vz = _b.z * v; if (dir) { const w = e.dirW ?? 0.45; vx = vx * (1 - w * 0.85) + dir.x * e.v * w * (e.dirW ? 1 : 1.5); vy = vy * (1 - w * 0.6) + dir.y * e.v * w; vz = vz * (1 - w * 0.85) + dir.z * e.v * w * (e.dirW ? 1 : 1.5); } p.vx[i] = vx; p.vy[i] = vy; p.vz[i] = vz;
        p.t[i] = e.del ? -e.del * rng.next() : 0; p.L[i] = rng.range(e.life[0], e.life[1]) * (e.life[1] > 1 ? 0.75 + 0.25 * ps : 1); const ss = (e.b ? 0.7 + 0.6 * rng.next() : 0.75 + 0.5 * rng.next()) * (e.b || e.st ? Math.min(1.4, 0.6 + 0.4 * sc) : sc); p.s0[i] = e.s0 * ss; p.s1[i] = e.s1 * ss; p.r[i] = rng.next() * 6.28; p.w[i] = rng.sym(e.b ? 9 : 0.7); p.g[i] = e.g; p.d[i] = e.d; p.a[i] = e.a; p.add[i] = e.add || 0; p.st[i] = e.st || 0; p.c[i] = e.c[rng.int(0, e.c.length - 1)]; p.b[i] = e.b || 0; p.sw[i] = e.sw || 0; p.gy[i] = gb + 0.015; const q = 0.82 + 0.36 * rng.next(); let r = e.col[0] * q, g = e.col[1] * q, b = e.col[2] * q; if (e.hue) { const H = HUES[e.hue === 1 ? rng.int(0, 5) : k % 5 === 0 ? hue2 : hue]; r *= H[0]; g *= H[1]; b *= H[2]; } else if (col && !e.add) { r = col.r * q; g = col.g * q; b = col.b * q; } p.cr[i] = r; p.cg[i] = g; p.cb[i] = b;
      }
    }
  }
  const CO = new THREE.Color(), waterFx = createWaterFx(game, burst);
  /** 1フレームだけのスプライト */
  function sprite(cell, x, y, z, size, rot, r, g, b, a, add = 1) { if (spr.n >= SPR) return; const o = spr.n++ * 10; const d = spr.d; d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = size; d[o + 4] = rot; d[o + 5] = cell; d[o + 6] = add; d[o + 7] = r; d[o + 8] = g; d[o + 9] = b; spr.al ||= new Float32Array(SPR); spr.al[spr.n - 1] = a; }
  function glow(pos, size, r, g, b, a = 1) { sprite(C.glow, pos.x, pos.y, pos.z, size, 0, r * 2.6, g * 2.6, b * 2.6, a, 1); }
  function tracer(o, d, len) { const L = Math.min(len, 26); let i = head; head = (head + 1) % MAX; p.on[i] = 1; p.x[i] = o.x + d.x * (L * 0.5 + 0.8); p.y[i] = o.y + d.y * (L * 0.5 + 0.8); p.z[i] = o.z + d.z * (L * 0.5 + 0.8); p.vx[i] = d.x * 0.5; p.vy[i] = d.y * 0.5; p.vz[i] = d.z * 0.5; p.t[i] = 0; p.L[i] = 0.06; p.s0[i] = p.s1[i] = 0.018; p.r[i] = 0; p.w[i] = 0; p.g[i] = 0; p.d[i] = 0; p.a[i] = 0.4; p.add[i] = 1; p.st[i] = L * 1.7; p.c[i] = C.glow; p.b[i] = p.sw[i] = 0; p.cr[i] = 3; p.cg[i] = 2.7; p.cb[i] = 2; }
  function decal(kind, pos, n, size = 0.3) {
    if (!decM) return; const c = { bullet: 0, scorch: 1, wet: 2, water: 2, soup: 2, mud: 3 }[kind] ?? 1; if (!n) { n = _c.set(0, 1, 0); if (game.world?.normalAt) game.world.normalAt(pos.x, pos.z, n); } const i = decI; decI = (decI + 1) % DN; decT[i] = kind === 'wet' ? 25 : 70; decS[i] = c; _q.setFromUnitVectors(Z, _a.set(n.x, n.y, n.z).normalize()); const s = kind === 'bullet' ? size * 1.6 : size * 2; _b.set(pos.x + n.x * 0.012, pos.y + n.y * 0.012, pos.z + n.z * 0.012); _m.compose(_b, _q, _a.set(s, s, s)); decM.setMatrixAt(i, _m); decM.instanceMatrix.needsUpdate = true; decM.off.setXY(i, c, 1); decM.off.needsUpdate = true; decM.count = Math.max(decM.count, i + 1);
  }
  function skid(key, w, pos, n, width, alpha, surf) {
    const id = key + w; let s = skL.get(id); if (!s) skL.set(id, s = { on: false, x: 0, y: 0, z: 0, lx: 0, ly: 0, lz: 0, rx: 0, ry: 0, rz: 0, a: 0 }); if (!s.on) { s.on = true; s.x = pos.x; s.y = pos.y; s.z = pos.z; s.a = 0; s.has = false; return; } const dx = pos.x - s.x, dz = pos.z - s.z, d = Math.hypot(dx, dz); if (d < 0.22) return; if (d > 4) { s.on = false; return; }
    const ox = -dz / d * width * 0.5, oz = dx / d * width * 0.5, y = pos.y + 0.012, lx = pos.x + ox, lz = pos.z + oz, rx = pos.x - ox, rz = pos.z - oz; if (!s.has) { s.lx = s.x + ox; s.lz = s.z + oz; s.rx = s.x - ox; s.rz = s.z - oz; s.ly = s.y + 0.012; s.has = true; } const P = sk.geometry.attributes.position.array, Q = sk.geometry.attributes.color.array, i = skI; skI = (skI + 1) % SK; P.set([s.lx, s.ly, s.lz, s.rx, s.ly, s.rz, lx, y, lz, rx, y, rz], i * 12); const loose = surf && surf !== 'asphalt' && surf !== 'floor' && surf !== 'concrete', r = loose ? 0.09 : 0.012, g = loose ? 0.062 : 0.012, b = loose ? 0.036 : 0.013, a0 = s.a, a1 = clamp(alpha, 0, 0.85); Q.set([r, g, b, a0, r, g, b, a0, r, g, b, a1, r, g, b, a1], i * 16); s.a = a1; s.x = pos.x; s.z = pos.z; s.lx = lx; s.lz = lz; s.rx = rx; s.rz = rz; s.ly = y; const j = skI; for (let k = 0; k < 4; k++) Q[j * 16 + k * 4 + 3] = 0; skDirty = true;
  }
  function skidEnd(key, w) { const s = skL.get(key + w); if (s) s.on = false; }
  function update(dt) {
    waterFx(dt);
    let n = 0; for (let i = 0; i < MAX; i++) {
      if (!p.on[i]) continue; p.t[i] += dt; if (p.t[i] >= p.L[i]) { p.on[i] = 0; continue; } n++; if (p.t[i] < 0) continue; const f = Math.max(0, 1 - p.d[i] * dt); p.vx[i] *= f; p.vz[i] *= f; p.vy[i] = p.vy[i] * (p.g[i] > 5 ? 1 - (1 - f) * 0.4 : f) - p.g[i] * dt; if (p.sw[i]) { const s = Math.sin(p.t[i] * 5 + i); p.vx[i] += s * dt * 1.6; p.vz[i] += Math.cos(p.t[i] * 4 + i) * dt * 1.6; } p.x[i] += p.vx[i] * dt; p.y[i] += p.vy[i] * dt; p.z[i] += p.vz[i] * dt; p.r[i] += p.w[i] * dt; if (p.b[i] && p.y[i] < p.gy[i]) { p.y[i] = p.gy[i]; if (p.vy[i] < 0) p.vy[i] *= -0.28; p.vx[i] *= 0.55; p.vz[i] *= 0.55; p.w[i] *= 0.4; }
    } live = n;
    for (let i = trails.length - 1; i >= 0; i--) { const t = trails[i]; t.left -= dt; if (t.left <= 0 || !t.obj?.parent) { trails.splice(i, 1); continue; } if ((t.acc -= dt) <= 0) { t.acc = t.rate; t.obj.getWorldPosition(_c); burst(t.kind, _c, { scale: t.scale }); } }
    for (let i = stars.length - 1; i >= 0; i--) { const s = stars[i]; s.t += dt; if (s.t > s.end || (s.t > 0.6 && !s.a.down)) stars.splice(i, 1); }
    for (let i = 0; i < decM?.count; i++) if (decT[i] > 0) { decT[i] -= dt; if (decT[i] < 4) { decM.off.setY(i, Math.max(0, decT[i] / 4)); decM.off.needsUpdate = true; } }
  }
  function frame(al, dt) {
    if (!mesh) return; if (flash) { flashK = damp(flashK, 0, 14, dt); flash.intensity = flashK < 0.5 ? 0 : flashK; }
    const dl = game.sky?.daylight ?? 1; mat.uniforms.uAmb.value.setRGB(0.05 + 1.0 * dl, 0.06 + 0.97 * dl, 0.09 + 0.93 * dl); for (const s of stars) { const a = s.a, h = a.owner?.character?.bone?.('head'); if (h?.getWorldPosition && !a.hidden) h.getWorldPosition(_a); else _a.copy(a.pos).y += 0.45; _a.y += 0.32; const k = Math.min(1, s.t * 4) * Math.min(1, Math.max(0, s.end - s.t) * 2); for (let i = 0; i < 4; i++) { const g = s.t * 4.2 + i * 1.571; sprite(C.star, _a.x + Math.cos(g) * 0.24, _a.y + Math.sin(g * 2) * 0.025, _a.z + Math.sin(g) * 0.24, 0.135 * k, Math.sin(s.t * 3 + i) * 0.4, 2.2, 1.45, 0.14, 1, 0.1); } }
    const cp = game.camera.position; game.camera.updateMatrixWorld?.(); const e = game.camera.matrixWorldInverse.elements; let n = 0; for (let i = 0; i < MAX; i++) if (p.on[i] && p.t[i] >= 0) { depth[i] = e[2] * p.x[i] + e[6] * p.y[i] + e[10] * p.z[i]; order[n++] = i; } void cp; if (!low && n > 1) order.subarray(0, n).sort((a, b) => depth[a] - depth[b]);
    const P = B.iPos.array, D = B.iDat.array, Q = B.iCol.array, W = B.iVel.array; for (let o = 0; o < n; o++) { const i = order[o], k = p.t[i] / p.L[i], s = p.s0[i] + (p.s1[i] - p.s0[i]) * (p.s1[i] > p.s0[i] ? 1 - (1 - k) * (1 - k) : k), fi = p.b[i] || p.add[i] >= 0.7 ? 1 : Math.min(1, k * 9), fo = p.b[i] ? Math.min(1, (1 - k) * 4) : p.add[i] >= 0.7 ? Math.min(1, (1 - k) * 2.2) : (1 - k); const a = o * 3, b = o * 4; P[a] = p.x[i]; P[a + 1] = p.y[i]; P[a + 2] = p.z[i]; D[b] = s; D[b + 1] = p.r[i]; D[b + 2] = p.c[i]; D[b + 3] = p.add[i] >= 1 ? 1 : p.add[i]; const heat = p.c[i] === 9 || p.c[i] === 10 ? 1 - k * 0.72 : 1; Q[b] = p.cr[i] * heat; Q[b + 1] = p.cg[i] * heat * heat; Q[b + 2] = p.cb[i] * heat * heat; Q[b + 3] = p.a[i] * fi * fo; const st = p.st[i]; W[a] = p.vx[i] * st; W[a + 1] = p.vy[i] * st; W[a + 2] = p.vz[i] * st; }
    const S = spr.d; for (let j = 0; j < spr.n; j++, n++) { const o = j * 10, a = n * 3, b = n * 4; P[a] = S[o]; P[a + 1] = S[o + 1]; P[a + 2] = S[o + 2]; D[b] = S[o + 3]; D[b + 1] = S[o + 4]; D[b + 2] = S[o + 5]; D[b + 3] = S[o + 6]; Q[b] = S[o + 7]; Q[b + 1] = S[o + 8]; Q[b + 2] = S[o + 9]; Q[b + 3] = spr.al[j]; W[a] = W[a + 1] = W[a + 2] = 0; } spr.n = 0;
    geo.instanceCount = n; mesh.visible = n > 0; if (n) for (const k in B) { const at = B[k]; at.clearUpdateRanges(); at.addUpdateRange(0, n * at.itemSize); at.needsUpdate = true; } if (skDirty) { skDirty = false; sk.geometry.attributes.position.needsUpdate = true; sk.geometry.attributes.color.needsUpdate = true; } sk.visible = skL.size > 0; decM.visible = decM.count > 0;
  }
  game.fx = api; return api;
};

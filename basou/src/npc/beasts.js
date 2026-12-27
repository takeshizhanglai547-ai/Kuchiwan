// 動物の描画: 種ごとに1ドローコールのインスタンス・スキニング＋近距離だけ毛の殻(シェル)。姿勢はCPUで骨行列をテクスチャに書く。
import * as THREE from 'three';
const TAU = Math.PI * 2, clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const MAXB = 18;
export const SPECIES = {   // cap=最大頭数, fur=毛足(m), freq=毛の細かさ, shells
  boar: { cap: 6, fur: 0.026, freq: 18, shells: 8, comb: 1.1, stride: 1.05 }, monkey: { cap: 8, fur: 0.017, freq: 32, shells: 8, comb: 0.8, stride: 0.62 }, cat: { cap: 7, fur: 0.0065, freq: 54, shells: 6, comb: 0.8, stride: 0.4 },
  dog: { cap: 3, fur: 0.012, freq: 36, shells: 7, comb: 0.7, stride: 0.62 }, horse: { cap: 8, fur: 0, freq: 9, shells: 0, stride: 2.4 },
  crow: { cap: 12, fur: 0, freq: 30, bird: true }, egret: { cap: 10, fur: 0, freq: 16, bird: true }, chicken: { cap: 8, fur: 0, freq: 22, bird: true },
};
const QUAD = ['hips', 'chest', 'neck', 'head', 'tail', 'tail2', 'F1L', 'F1R', 'F2L', 'F2R', 'F3L', 'F3R', 'H1L', 'H1R', 'H2L', 'H2R', 'H3L', 'H3R'];

let furTex = null;
function makeFur(rng) {   // R=毛の太さ/高さ, G=束の明暗
  const N = 128, d = new Uint8Array(N * N * 4), cl = new Float32Array(16 * 16).map(() => rng.next());
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const fx = x / 8, fy = y / 8, ix = fx | 0, iy = fy | 0, tx = fx - ix, ty = fy - iy, sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty), g = (i, j) => cl[(i & 15) * 16 + (j & 15)];
    const n = (g(ix, iy) * (1 - sx) + g(ix + 1, iy) * sx) * (1 - sy) + (g(ix, iy + 1) * (1 - sx) + g(ix + 1, iy + 1) * sx) * sy;
    const o = (y * N + x) * 4; d[o] = 255 * rng.next(); d[o + 1] = 255 * n; d[o + 2] = 255 * (0.5 * n + 0.5 * rng.next()); d[o + 3] = 255;
  }
  const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}
const VS_HEAD = `attribute vec4 bI; attribute vec4 bW; attribute float aShell; uniform sampler2D uBones; uniform float uFurLen; uniform float uComb; varying vec3 vRest; varying vec3 vRestN; varying float vShell;
mat4 boneM(float i){ int b=int(i+0.5)*3; int y=gl_InstanceID; vec4 a=texelFetch(uBones,ivec2(b,y),0),c=texelFetch(uBones,ivec2(b+1,y),0),d=texelFetch(uBones,ivec2(b+2,y),0); return mat4(a.x,c.x,d.x,0., a.y,c.y,d.y,0., a.z,c.z,d.z,0., a.w,c.w,d.w,1.); }
`;
const VS_SKIN = `mat4 bM = boneM(bI.x)*bW.x + boneM(bI.y)*bW.y + boneM(bI.z)*bW.z; vRest=position; vShell=aShell;`;
function patch(mat, u, { depth = false, shell = false } = {}) {
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = VS_HEAD + s.vertexShader;
    if (depth) s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `${VS_SKIN} vec3 transformed=(bM*vec4(position,1.)).xyz;`);
    else {
      s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', `${VS_SKIN} vRestN=normal; vec3 objectNormal=normalize(mat3(bM)*normal);`)
        .replace('#include <begin_vertex>', `vec3 transformed=(bM*vec4(position,1.)).xyz; ${shell ? `float fl=uFurLen*aShell*step(.5,color.a)*mix(.35,1.,smoothstep(.6,1.,color.a)); transformed+=(objectNormal+mat3(bM)*vec3(0.,-.35,-uComb)*aShell*.8)*fl;` : ''}`);
      s.fragmentShader = `uniform sampler2D uFur; uniform float uFreq; uniform float uRelief; varying vec3 vRest; varying vec3 vRestN; varying float vShell;
vec3 furN(){ vec3 w=pow(abs(vRestN)+.001,vec3(4.)); w/=w.x+w.y+w.z; vec3 p=vRest*uFreq*.125; vec3 a=texture2D(uFur,p.zy*vec2(${shell ? '1.' : '.35'},1.)).rgb,b=texture2D(uFur,p.xz*vec2(1.,${shell ? '1.' : '.35'})).rgb,c=texture2D(uFur,p.xy).rgb; return a*w.x+b*w.y+c*w.z; }
` + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
 vec3 fn=furN(); float fm=vColor.a; ${shell ? 'if(fm<.6) discard; if(fn.r<.22+vShell*.62) discard; diffuseColor.rgb*=mix(.55,1.3,vShell)*(.8+.45*fn.g);' : 'diffuseColor.rgb*=mix(1.,.62+.5*fn.g+.3*fn.b,fm);'} diffuseColor.a=1.;`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
 roughnessFactor=mix(.2,.9,.72*smoothstep(0.,.04,vColor.a)+.28*smoothstep(.04,.5,vColor.a));`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
 ${shell ? '' : '{ float fh=(fn.g*.65+fn.b*.35)*uRelief*smoothstep(.1,.6,vColor.a); vec3 q0=dFdx(-vViewPosition),q1=dFdy(-vViewPosition); vec3 r1=cross(q1,normal),r2=cross(normal,q0); float dt=dot(q0,r1); vec3 gd=sign(dt)*(dFdx(fh)*r1+dFdy(fh)*r2); normal=normalize(max(abs(dt),1e-9)*normal-gd); }'}`);
    }
  };
  mat.customProgramCacheKey = () => `beast${depth ? 'd' : ''}${shell ? 's' : ''}`; return mat;
}

/** 1頭分の姿勢。rot[b*3], scale[b], root(y,pitch,roll) */
export class Beast {
  constructor(set, idx) { this.set = set; this.sp = set.name; this.i = idx; this.used = false; this.pos = new THREE.Vector3(); this.heading = 0; this.size = 1; this.rot = new Float32Array(MAXB * 3); this.goal = new Float32Array(MAXB * 3); this.scl = new Float32Array(MAXB).fill(1); this.rootY = 0; this.pitch = 0; this.roll = 0; this.gY = 0; this.gP = 0; this.phase = 0; this.t = idx * 1.37; this.speed = 0; this.pose = 'stand'; this.look = 0; this.lookX = 0; this.flap = 0; this.visible = true; this.near = false; this.amp = 0; }
  set color(c) { (this.col ||= new THREE.Color()).set(c); this.set.mesh.setColorAt(this.i, _col.set(c)); this.set.mesh.instanceColor.needsUpdate = true; }
}
const _fr = new THREE.Frustum(), _sp = new THREE.Sphere(), _col = new THREE.Color(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _s = new THREE.Vector3(), _G = new Float32Array(MAXB * 12), _L = new Float32Array(12);

class SpeciesSet {
  constructor(game, name, src, fur) {
    this.name = name; const c = this.cfg = SPECIES[name], g = src.geometry, sk = src.skeleton, n = g.attributes.position.count, cap = c.cap;
    // 量子化を戻して素のモデル空間へ（骨の静止位置も取り出す）
    const D = new THREE.Matrix4().multiplyMatrices(sk.bones[0].matrixWorld, sk.boneInverses[0]), v = new THREE.Vector3(), P = new Float32Array(n * 3), Nn = new Float32Array(n * 3), C = new Float32Array(n * 4), I = new Float32Array(n * 4), W = new Float32Array(n * 4);
    const nm = (b) => b.name.replace(/_\d+$/, ''); this.names = sk.bones.map(nm); const order = this.names; this.B = order.length; this.id = Object.fromEntries(order.map((k, i) => [k, i]));
    this.head = sk.bones.map((b) => new THREE.Vector3().setFromMatrixPosition(b.matrixWorld)); this.parent = sk.bones.map((b) => sk.bones.indexOf(b.parent)); this.order = [...order.keys()].sort((a, b) => this._depth(a) - this._depth(b));
    const a = g.attributes; let my = 0;
    for (let i = 0; i < n; i++) {
      v.fromBufferAttribute(a.position, i).applyMatrix4(D); P[i * 3] = v.x; P[i * 3 + 1] = v.y; P[i * 3 + 2] = v.z; my = Math.max(my, v.y); v.fromBufferAttribute(a.normal, i).normalize(); Nn[i * 3] = v.x; Nn[i * 3 + 1] = v.y; Nn[i * 3 + 2] = v.z;
      for (let k = 0; k < 4; k++) { C[i * 4 + k] = a.color ? (k < a.color.itemSize ? a.color.getComponent(i, k) : 1) : 1; I[i * 4 + k] = a.skinIndex.getComponent(i, k); W[i * 4 + k] = a.skinWeight.getComponent(i, k); }
      const s = W[i * 4] + W[i * 4 + 1] + W[i * 4 + 2] || 1; for (let k = 0; k < 3; k++) W[i * 4 + k] /= s;
    }
    // 接地点: 足先と腰の最下点（座り姿勢を地面に合わせる）
    this.touch = []; const low = {}; for (let i = 0; i < n; i++) { let k = 0; for (let q = 1; q < 3; q++) if (W[i * 4 + q] > W[i * 4 + k]) k = q; const b = I[i * 4 + k], nmB = order[b]; if (!/^[FH]3|^hips|^H1|^chest/.test(nmB)) continue; const hz = /^hips|^H1/.test(nmB) ? P[i * 3 + 1] + P[i * 3 + 2] * 0.8 : P[i * 3 + 1]; if (!(low[b]?.h <= hz)) low[b] = { h: hz, i }; } for (const b in low) this.touch.push([+b, P[low[b].i * 3], P[low[b].i * 3 + 1], P[low[b].i * 3 + 2]]);
    this.height = my; const idx = g.index.array;
    const mk = (S) => {   // S 枚重ね
      const G = new THREE.InstancedBufferGeometry(), m = S.length, rep = (A) => { if (m === 1) return A; const o = new Float32Array(A.length * m); for (let i = 0; i < m; i++) o.set(A, i * A.length); return o; }, sh = new Float32Array(n * m), ix = new Uint32Array(idx.length * m);
      for (let i = 0; i < m; i++) { sh.fill(S[i], i * n, (i + 1) * n); for (let j = 0; j < idx.length; j++) ix[i * idx.length + j] = idx[j] + i * n; }
      G.setAttribute('position', new THREE.BufferAttribute(rep(P), 3)); G.setAttribute('normal', new THREE.BufferAttribute(rep(Nn), 3)); G.setAttribute('color', new THREE.BufferAttribute(rep(C), 4)); G.setAttribute('bI', new THREE.BufferAttribute(rep(I), 4)); G.setAttribute('bW', new THREE.BufferAttribute(rep(W), 4)); G.setAttribute('aShell', new THREE.BufferAttribute(sh, 1)); G.setIndex(new THREE.BufferAttribute(ix, 1)); return G;
    };
    const tex = () => { const t = new THREE.DataTexture(new Float32Array(this.B * 3 * cap * 4), this.B * 3, cap, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; return t; };
    this.tex = tex(); const U = { uBones: { value: this.tex }, uFur: { value: fur }, uFreq: { value: c.freq }, uFurLen: { value: c.fur }, uRelief: { value: 0.06 / c.freq }, uComb: { value: c.comb || 0 } };
    this.mesh = new THREE.InstancedMesh(mk([0]), patch(new THREE.MeshStandardMaterial({ vertexColors: true, side: c.bird ? THREE.DoubleSide : THREE.FrontSide, roughness: 0.9 }), U), cap);
    this.mesh.customDepthMaterial = patch(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), U, { depth: true }); this.mesh.receiveShadow = true; this.mesh.castShadow = game.settings.quality !== 'low' || !(c.bird || c.fur === undefined); this.mesh.frustumCulled = false; this.mesh.name = 'beast_' + name; this.mesh.count = 0;
    for (let i = 0; i < cap; i++) this.mesh.setColorAt(i, _col.set('#ffffff'));
    if (c.shells && game.settings.quality !== 'low') {
      this.ftex = tex(); const U2 = { ...U, uBones: { value: this.ftex } }; this.fur = new THREE.InstancedMesh(mk(Array.from({ length: c.shells }, (_, i) => (i + 1) / c.shells)), patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), U2, { shell: true }), 3);
      this.fur.frustumCulled = false; this.fur.receiveShadow = true; this.fur.count = 0; for (let i = 0; i < 3; i++) this.fur.setColorAt(i, _col.set('#ffffff')); this.fur.name = 'fur_' + name;
    }
    this.list = Array.from({ length: cap }, (_, i) => new Beast(this, i)); this.colors = this.mesh.instanceColor;
  }
  _depth(i) { let d = 0; while ((i = this.parent[i]) >= 0) d++; return d; }
  alloc() { const b = this.list.find((x) => !x.used); if (!b) return null; b.used = true; b.visible = true; b.goal.fill(0); b.rot.fill(0); b.pose = 'stand'; b.speed = 0; b.rootY = b.pitch = b.roll = 0; b.size = 1; b.color = '#ffffff'; return b; }
  free(b) { b.used = false; }
}

/** 描画系本体 */
export class BeastRenderer {
  constructor(game) { this.game = game; this.sets = {}; }
  async init() {
    const g = await this.game.assets.gltf('animals'); if (!g) return false; furTex ||= makeFur(this.game.rng.stream('fur')); g.scene.updateMatrixWorld(true); const skins = []; g.scene.traverse((o) => { if (o.isSkinnedMesh) skins.push(o); });
    const names = Object.keys(SPECIES); g.scene.traverse((o) => { const m = /^(\w+)_rig/.exec(o.name); if (m) o.userData.sp = m[1]; });
    for (const s of skins) { let p = s.skeleton.bones[0], sp = null; while (p && !sp) { sp = p.userData.sp || null; p = p.parent; } if (!sp || !names.includes(sp)) continue; const set = this.sets[sp] = new SpeciesSet(this.game, sp, s, furTex); this.game.scene.add(set.mesh); if (set.fur) this.game.scene.add(set.fur); }
    return true;
  }
  alloc(sp) { return this.sets[sp]?.alloc() || null; }
  update(dt, cam) {
    if (this.game.settings.quality === 'low') return this._updateLow(dt, cam);
    for (const k in this.sets) {
      const S = this.sets[k], L = S.list; let n = 0, f = 0, hi = -1;
      for (let i = 0; i < L.length; i++) {
        const b = L[i]; if (!b.used || !b.visible) { _m.makeScale(0, 0, 0); S.mesh.setMatrixAt(i, _m); continue; }
        hi = i; n++; const d2 = b.pos.distanceToSquared(cam); b.near = d2 < 15 * 15;
        b.slot = i; if (d2 < 170 * 170) { this.pose(b, S, dt); this.write(b, S, S.tex.image.data, i); }
        _m.compose(_s.copy(b.pos), _q.setFromEuler(_e.set(0, b.heading, 0)), _v3.setScalar(b.size)); S.mesh.setMatrixAt(i, _m);
        if (S.fur && b.near && f < 3) { const W = S.B * 12, src = S.tex.image.data; S.ftex.image.data.set(src.subarray(i * W, (i + 1) * W), f * W); S.fur.setMatrixAt(f, _m); S.colors && S.fur.instanceColor.setXYZ(f, S.colors.getX(i), S.colors.getY(i), S.colors.getZ(i)); f++; }
      }
      S.mesh.count = hi + 1; S.mesh.visible = n > 0; if (n) { S.mesh.instanceMatrix.needsUpdate = true; S.tex.needsUpdate = true; }
      if (S.fur) { S.fur.count = f; S.fur.visible = f > 0; if (f) { S.fur.instanceMatrix.needsUpdate = true; S.fur.instanceColor.needsUpdate = true; S.ftex.needsUpdate = true; } }
    }
  }
  /** 低画質: 画面に入る近い個体だけを前から詰めて描く(骨の行=詰めた番号) */
  _updateLow(dt, cam) {
    const c = this.game.camera; _fr.setFromProjectionMatrix(_m.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse));
    for (const k in this.sets) {
      const S = this.sets[k], L = S.list, col = S.mesh.instanceColor; let n = 0; if (S.fur) S.fur.visible = false;
      for (let i = 0; i < L.length; i++) {
        const b = L[i]; if (!b.used || !b.visible) continue; const d2 = b.pos.distanceToSquared(cam); b.near = false; if (d2 > 90 * 90) continue; _sp.center.copy(b.pos); _sp.radius = 3; if (d2 > 12 * 12 && !_fr.intersectsSphere(_sp)) continue;
        this.pose(b, S, dt); this.write(b, S, S.tex.image.data, n); b.slot = n; _m.compose(_s.copy(b.pos), _q.setFromEuler(_e.set(0, b.heading, 0)), _v3.setScalar(b.size)); S.mesh.setMatrixAt(n, _m); if (b.col) col.setXYZ(n, b.col.r, b.col.g, b.col.b); n++;
      }
      S.mesh.count = n; S.mesh.visible = n > 0; if (n) { S.mesh.instanceMatrix.needsUpdate = col.needsUpdate = S.tex.needsUpdate = true; }
    }
  }
  pose(b, S, dt) {
    b.t += dt; const g = b.goal, id = S.id; g.fill(0); b.gY = 0; b.gP = 0; let gr = 0;
    const set = (n, x, y = 0, z = 0) => { const i = id[n] * 3; g[i] = x; g[i + 1] = y; g[i + 2] = z; };
    if (S.cfg.bird) this._bird(b, S, dt, set); else this._quad(b, S, dt, set);
    const k = 1 - Math.exp(-dt * (b.speed > 2 || S.cfg.bird ? 22 : 11)); for (let i = 0; i < S.B * 3; i++) b.rot[i] += (g[i] - b.rot[i]) * k; b.rootY += (b.gY - b.rootY) * k; b.pitch += (b.gP - b.pitch) * k; b.roll += ((b.gR || gr) - b.roll) * k;
  }
  _quad(b, S, dt, set) {
    const v = b.speed, st = S.cfg.stride * b.size * (1 + v * 0.05), t = b.t, gal = clamp((v - (b.sp === 'horse' ? 6.5 : 3.2)) / 2, 0, 1); b.phase = (b.phase + v / st * dt * (0.8)) % 1; const p = b.phase, A = v > 0.05 ? clamp(0.2 + v * 0.09, 0, b.sp === 'horse' ? 0.62 : 0.8) : 0; b.amp = A;
    const trot = clamp((v - 1.2) / 1.2, 0, 1) * (1 - gal);
    const leg = (F, side, ph) => { const w = p * TAU + ph * TAU, s = Math.sin(w) * A, l = Math.max(0, Math.cos(w)) * A; if (F) { set('F1' + side, -s - l * 0.25); set('F2' + side, -l * 0.35); set('F3' + side, l * 1.9); } else { set('H1' + side, -s - l * 0.3); set('H2' + side, l * 1.1 + 0.0); set('H3' + side, -l * 1.0); } };
    const L = (w, t2, g2) => w * (1 - trot) * (1 - gal) + t2 * trot + g2 * gal;
    leg(false, 'L', L(0, 0, 0)); leg(true, 'L', L(0.25, 0.5, 0.48)); leg(false, 'R', L(0.5, 0.5, 0.1)); leg(true, 'R', L(0.75, 0, 0.6));
    const c = Math.sin(p * TAU), H = S.height; b.gY = v > 0.05 ? Math.abs(Math.sin(p * TAU * (gal ? 1 : 2))) * H * 0.03 * (1 + gal * 2) : 0; b.gP = gal * Math.cos(p * TAU + 0.6) * 0.11; set('chest', gal * c * 0.12); 
    const br = Math.sin(t * 2.1) * 0.012; set('neck', (v > 3 ? 0.12 : 0) + br + Math.sin(p * TAU * 2) * A * 0.08, b.look * 0.5); set('head', b.lookX + Math.sin(t * 0.7 + b.i) * 0.03, b.look * 0.5); set('tail', gal * -0.5 + Math.sin(t * 1.3) * 0.05, Math.sin(t * (b.pose === 'happy' ? 14 : 1.7) + b.i) * (b.pose === 'happy' ? 0.6 : 0.18)); set('tail2', 0, Math.sin(t * 1.7 + b.i - 0.8) * 0.3);
    if (v > 0.1) return; const sp = b.sp;
    switch (b.pose) {
      case 'sit': { const q = sp === 'monkey' ? 1.05 : 0.78; b.gP = -q; b.gY = -H * (sp === 'monkey' ? 0.24 : sp === 'cat' ? 0.23 : 0.24); for (const s of ['L', 'R']) { const m = s === 'L' ? 1 : -1; set('H1' + s, sp === 'monkey' ? -1.0 : -0.75, sp === 'monkey' ? m * 0.35 : 0); set('H2' + s, sp === 'monkey' ? 1.95 : 1.75); set('H3' + s, sp === 'monkey' ? -0.05 : -0.35); set('F1' + s, sp === 'monkey' ? 0.15 : q * 0.88); set('F2' + s, sp === 'monkey' ? -0.5 : 0.08); set('F3' + s, 0); } set('neck', q * 0.35 + br, b.look * 0.5); set('head', q * 0.55 + b.lookX, b.look * 0.6); set('tail', sp === 'cat' ? 0.55 : 0.3, 0.5 + Math.sin(t) * 0.2); set('tail2', sp === 'cat' ? 0.25 : 0, 0.9); break; }
      case 'eat': { b.gP = 0.08; set('neck', 0.75 + Math.sin(t * 3) * 0.05); set('head', 0.35 + Math.sin(t * 5) * 0.08, Math.sin(t * 0.9) * 0.2); break; }
      case 'eathand': { this._sitHand(b, S, set, t, H); break; }
      case 'lie': { b.gY = -H * (sp === 'cat' ? 0.42 : 0.38); for (const s of ['L', 'R']) { set('H1' + s, -1.0); set('H2' + s, 2.0); set('H3' + s, -1.0); set('F1' + s, -1.35); set('F2' + s, -0.1); set('F3' + s, 0.1); } set('neck', 0.1 + br); set('head', 0.15); break; }
      case 'paw': { set('F1L', -0.4 - Math.max(0, Math.sin(t * 9)) * 0.5); set('F2L', -0.3); set('F3L', 0.9 * Math.max(0, Math.sin(t * 9 + 1))); set('neck', 0.35); set('head', 0.3); b.gP = 0.06; break; }
      case 'down': { b.gR = 1.45; b.gY = -S.head[0].y + H * 0.24; for (const s of ['L', 'R']) { set('F1' + s, -0.5 + Math.sin(t * 7) * 0.05); set('H1' + s, 0.3); set('F3' + s, 0.5); } set('neck', -0.2); set('head', -0.1); return; }
    }
    b.gR = 0;
  }
  _sitHand(b, S, set, t, H) { b.gP = -1.05; b.gY = -H * 0.24; for (const s of ['L', 'R']) { const m = s === 'L' ? 1 : -1; set('H1' + s, -1.0, m * 0.35); set('H2' + s, 1.95); set('H3' + s, -0.05); set('F1' + s, 0.25, 0, 0); set('F2' + s, -1.5 + Math.sin(t * 6) * 0.1); set('F3' + s, -0.5); } set('neck', 0.4); set('head', 0.75 + Math.sin(t * 6) * 0.06, b.look * 0.3); }
  _bird(b, S, dt, set) {
    const t = b.t, fly = b.pose === 'fly' || b.pose === 'glide', W = S.id, k = fly ? 1 : 0; b.scl[W.fold] = fly ? 0.001 : 1; for (const s of ['L', 'R']) { const w = k || b.flap > 0.1 ? 1 : 0.001; b.scl[W['W1' + s]] = w; b.scl[W['W2' + s]] = 1; }
    if (b.flap > 0.1) b.scl[W.fold] = 0.001;
    const hz = b.sp === 'egret' ? 2.6 : b.sp === 'crow' ? 3.8 : 9, a = (b.pose === 'glide' ? 0.06 : b.sp === 'chicken' ? 0.9 : 0.62), f = t * TAU * hz;
    if (fly || b.flap > 0.1) { const u = Math.sin(f) * a + 0.12, d = Math.sin(f - 0.9) * a * 0.7; set('W1L', 0, 0, u); set('W1R', 0, 0, -u); set('W2L', 0, 0, d); set('W2R', 0, 0, -d); b.gY = -Math.sin(f) * 0.03 * k; }
    if (fly) { b.gP = 0; if (b.sp === 'egret') { set('neck', -0.55); set('neck2', 2.05); set('head', -1.45); set('L1L', 1.75); set('L1R', 1.75); set('L2L', 0.1); set('L2R', 0.1); } else { set('neck', 0.35); set('head', -0.3); set('L1L', 1.3); set('L1R', 1.3); } return; }
    const v = b.speed; if (v > 0.05) { b.phase = (b.phase + v / (S.height * 0.9) * dt) % 1; const w = b.phase * TAU, A = 0.55; set('L1L', -Math.sin(w) * A); set('L1R', Math.sin(w) * A); set('L2L', Math.max(0, Math.cos(w)) * 0.9); set('L2R', Math.max(0, -Math.cos(w)) * 0.9); const bob = Math.sin(w * 2) * 0.12; set('neck', bob); set('neck2', -bob * 0.5); set('head', -bob * 0.5, b.look); }
    else if (b.pose === 'peck') { const q = Math.max(0, Math.sin(t * 5 + b.i)); b.gP = 0.25 + q * 0.25; set('neck', 0.4 + q * 0.5); set('neck2', 0.2 + q * 0.3); set('head', 0.2); set('L1L', -b.gP); set('L1R', -b.gP); }
    else { set('neck', Math.sin(t * 0.6 + b.i) * 0.06); set('head', 0, Math.sin(Math.floor(t * 1.3 + b.i) * 2.4) * 0.6); }
  }
  /** 骨行列: G_i = G_p · T(h)·R·S·T(-h) */
  write(b, S, out, row) {
    const { head, parent, order, B } = S, cp = Math.cos(b.pitch), sp = Math.sin(b.pitch), cr = Math.cos(b.roll), sr = Math.sin(b.roll), base = row * B * 12, py = head[0].y, pz = head[0].z;
    for (let q = 0; q < order.length; q++) {
      const i = order[q], j = i * 3, x = b.rot[j], y = b.rot[j + 1], z = b.rot[j + 2], s = b.scl[i], h = head[i], cx = Math.cos(x), sx = Math.sin(x), cy = Math.cos(y), sy = Math.sin(y), cz = Math.cos(z), sz = Math.sin(z);
      // R = Ry·Rx·Rz
      const a = _L; a[0] = (cy * cz + sy * sx * sz) * s; a[1] = (-cy * sz + sy * sx * cz) * s; a[2] = sy * cx * s; a[4] = cx * sz * s; a[5] = cx * cz * s; a[6] = -sx * s; a[8] = (-sy * cz + cy * sx * sz) * s; a[9] = (sy * sz + cy * sx * cz) * s; a[10] = cy * cx * s;
      a[3] = h.x - (a[0] * h.x + a[1] * h.y + a[2] * h.z); a[7] = h.y - (a[4] * h.x + a[5] * h.y + a[6] * h.z); a[11] = h.z - (a[8] * h.x + a[9] * h.y + a[10] * h.z);
      const p = parent[i], g = i * 12, G = _G;
      if (p < 0) {   // 根: ピッチ(X)・ロール(Z)・上下
        const P0 = cr, P1 = -sr * cp, P2 = sr * sp, P4 = sr, P5 = cr * cp, P6 = -cr * sp, P9 = sp, P10 = cp, T3 = -(P1 * py + P2 * pz), T7 = py + b.rootY + (b.adj || 0) - (P5 * py + P6 * pz), T11 = pz - (P9 * py + P10 * pz);
        for (let c = 0; c < 4; c++) { const e = c === 3 ? 1 : 0; G[g + c] = P0 * a[c] + P1 * a[4 + c] + P2 * a[8 + c] + e * T3; G[g + 4 + c] = P4 * a[c] + P5 * a[4 + c] + P6 * a[8 + c] + e * T7; G[g + 8 + c] = P9 * a[4 + c] + P10 * a[8 + c] + e * T11; }
      } else { const o = p * 12; for (let r = 0; r < 12; r += 4) for (let c = 0; c < 4; c++) G[g + r + c] = G[o + r] * a[c] + G[o + r + 1] * a[4 + c] + G[o + r + 2] * a[8 + c] + (c === 3 ? G[o + r + 3] : 0); }
      for (let c = 0; c < 12; c++) out[base + g + c] = _G[g + c];
    }
    // 静止姿勢は最下点を地面へ（次フレームで補正）
    if (!S.cfg.bird) { if (b.speed < 0.1 && b.pose !== 'down' && b.pose !== 'air') { let m = 9; for (const t of S.touch) { const g = t[0] * 12 + 4, y = _G[g] * t[1] + _G[g + 1] * t[2] + _G[g + 2] * t[3] + _G[g + 3]; if (y < m) m = y; } b.adj = (b.adj || 0) - m * 0.35; } else b.adj = (b.adj || 0) * 0.8; }
  }
  /** 骨の世界位置（咥え物など） */
  bonePos(b, bone, out, dx = 0, dy = 0, dz = 0) { const S = b.set, i = S.id[bone], h = S.head[i], o = ((b.slot ?? b.i) * S.B + i) * 12, d = S.tex.image.data, x = h.x + dx, y = h.y + dy, z = h.z + dz; const X = (d[o] * x + d[o + 1] * y + d[o + 2] * z + d[o + 3]) * b.size, Y = (d[o + 4] * x + d[o + 5] * y + d[o + 6] * z + d[o + 7]) * b.size, Z = (d[o + 8] * x + d[o + 9] * y + d[o + 10] * z + d[o + 11]) * b.size, c = Math.cos(b.heading), s = Math.sin(b.heading); return out.set(b.pos.x + X * c + Z * s, b.pos.y + Y, b.pos.z - X * s + Z * c); }
  dispose() { for (const k in this.sets) { const S = this.sets[k]; for (const m of [S.mesh, S.fur]) if (m) { m.removeFromParent(); m.geometry.dispose(); m.material.dispose(); } S.tex.dispose(); S.ftex?.dispose(); } }
}
const _v3 = new THREE.Vector3();
void QUAD;

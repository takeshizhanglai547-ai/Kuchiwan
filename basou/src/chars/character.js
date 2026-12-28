// 人物。const c = new Character(game, 'ume', {seed, variant}); await c.ready; 毎コマ c.update(dt)。
// 骨格は全員共通（UEマネキン名）。動きは assets/chars/anims.glb の回転だけを共有し、骨盤の高さは脚の長さに合わせる。
import * as THREE from 'three';
import { bakeClip, sample, blend, preX, preY, preZ, gait, upperMask } from './pose.js';
import { Ragdoll } from './ragdoll.js';
import { Legs, gaitVec, GP } from './legs.js';
import { humanMaterial, partMaterial } from './material.js';
export const ARCHETYPES = ['ume', 'kiyo', 'jiji', 'baba', 'oyaji', 'okami', 'wakamono', 'musume', 'police', 'riot', 'saionji', 'worker', 'jockey'];
const ALIAS = { head: 'head', handR: 'hand_r', handL: 'hand_l', hips: 'pelvis', chest: 'spine_03', footL: 'foot_l', footR: 'foot_r' };
const OLD_ = ['walk_old', 'walk_old2', 'trot_old', 'run_mad'], STYLE = { ume: OLD_, jiji: OLD_.slice(0, 3), baba: OLD_, kiyo: ['walk_old2', 'trot_old', 'run_mad'] }, NORMAL = ['walk', 'run', 'sprint'], CROUCH = ['crouch_walk'];
// 腰の曲がりを動きごとにどれだけ残すか
const STOOP = { walk_old: 0.35, walk_old2: 0.45, trot_old: 0.3, run: 0.55, sprint: 0.3, run_mad: 0.25, sit: 0.5, drive: 0.4, ride_scooter: 0.4, ride_bike: 0.3, ride_horse: 0.1, eat: 0.5, sleep: 0, knockdown: 0, getup: 0.2, swim: 0, roll: 0, jump: 0.3, fall: 0.3, idle2: 0.35, idle_back: 0.8, idle_fold: 0.6, idle_front: 0.8, idle_hips: 0.6, taiso: 0.15, pull: 0.2, cower: 0, stunned: 0.4, crouch_idle: 0, crouch_walk: 0, farm: 0.2, handsup: 0.3 };
const V = THREE.Vector3, Q = THREE.Quaternion, _v = new V(), _w = new V(), _u = new V(), _q = new Q(), _r = new Q(), _s = new Q(), _m = new THREE.Matrix4(), G = { a: 0, b: 0, w: 0, idle: 1, rate: 0, g: null }, LG = { w: 1, walk: 0, g: null, S: 0, u: 0, dir: 0, face: 0, back: false, pos: null, q: null, s: 1, gx: 0, gz: 0 };
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)), clamp = THREE.MathUtils.clamp, LIBS = new WeakMap(), hash = (n) => { n = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b); n ^= n >>> 13; n = Math.imul(n, 0xc2b2ae35); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };

const lib = (game) => { let l = LIBS.get(game.assets); if (!l) LIBS.set(game.assets, l = { anims: null, tpl: new Map(), seq: 0 }); return l; };
/** 共通の動き。{clips:Map, bones, pel, thigh, foot} | null */
export function loadAnims(game) {
  const l = lib(game); return l.anims ||= game.assets.gltf('char_anims').then((g) => {
    if (!g) return null; const bones = [], at = {}; g.scene.updateMatrixWorld(true); g.scene.traverse((o) => { if (o.isBone || (o.type === 'Object3D' && o.parent && o !== g.scene)) { bones.push(o.name); at[o.name] = o.getWorldPosition(new V()); } });
    const meta = g.scene.userData?.clips || {}, clips = new Map(); for (const a of g.animations) clips.set(a.name, bakeClip(a, bones, meta[a.name] || { loop: true }));
    return l.lib = { clips, bones, pel: at.pelvis, leg: at.thigh_l.y - at.foot_l.y, up: at.pelvis.y - at.thigh_l.y, mask: upperMask(bones) };
  });
}
function template(game, id) {
  const l = lib(game); if (!l.tpl.has(id)) l.tpl.set(id, Promise.all([game.assets.gltf('char_' + id), loadAnims(game)]).then(async ([g, an]) => {
    if (!g || !an) return null; const ex = g.scene.userData || {}, t = { g, an, ex, meshes: [], rest: {}, off: [], par: [], mats: [] }; g.scene.updateMatrixWorld(true);
    let sk = null; g.scene.traverse((o) => { if (o.isSkinnedMesh) { sk ||= o.skeleton; t.meshes.push(o); o.geometry.userData.shared = true; } }); if (!sk) return null;
    t.inv = an.bones.map((n) => { const i = sk.bones.findIndex((b) => b.name === n); return sk.boneInverses[i]; }); const map = new Map(sk.bones.map((b) => [b.name, b])); t.order = sk.bones.map((b) => an.bones.indexOf(b.name)); t.invAll = sk.boneInverses;
    an.bones.forEach((n, i) => { const b = map.get(n); t.rest[n] = b.getWorldPosition(new V()); t.par[i] = an.bones.indexOf(b.parent?.name); });
    an.bones.forEach((n, i) => t.off.push(t.par[i] < 0 ? t.rest[n].clone() : t.rest[n].clone().sub(t.rest[an.bones[t.par[i]]])));
    for (let i = 0; i < (ex.variants || 1); i++) t.mats.push(humanMaterial(await g.parser.getDependency('material', i), game));
    for (const o of t.meshes) o.frustumCulled = true;
    const R = t.rest; t.leg = R.thigh_l.y - R.foot_l.y; t.up = R.pelvis.y - R.thigh_l.y; t.k = t.leg / an.leg;
    t.hinge = {}; for (const s of 'lr') { const e = (a, b, c, p) => { const d = R[c].clone().sub(R[a]).normalize(); const o = p || R[b].clone().sub(R[a]).addScaledVector(d, -R[b].clone().sub(R[a]).dot(d)); return d.cross(o).normalize().negate(); }; t.hinge['la_' + s] = e('upperarm_' + s, 'lowerarm_' + s, 'hand_' + s); t.hinge['ca_' + s] = e('thigh_' + s, 'calf_' + s, 'foot_' + s, new V(0, 0, 1)); }
    // 握りこぶしの指（自転車のハンドルを握る形）と、手ごとの握りの基準: +Y=小指→人差し指側（棒の先）, +Z=指の向き（銃口）
    const fc = an.clips.get('ride_bike'), fo = new Float32Array(an.bones.length * 4 + 3), fx = { l: [], r: [] }; if (fc) sample(fc, 0, fo); an.bones.forEach((n, i) => { const m = /^(index|middle|ring|pinky|thumb)_.*_([lr])$/.exec(n); if (m && fc) fx[m[2]].push(i * 4); }); t.fist = { o: fo, ix: fx }; t.hold = {};
    for (const s of 'lr') {
      const m1 = R['middle_01_' + s], f = m1.clone().sub(R['hand_' + s]).normalize(), a = R['index_01_' + s].clone().sub(R['pinky_01_' + s]); a.addScaledVector(f, -a.dot(f)).normalize(); const n = a.clone().cross(f).normalize(), j = an.bones.indexOf('middle_01_' + s) * 4;
      const c = f.clone().applyQuaternion(_q.set(fo[j], fo[j + 1], fo[j + 2], fo[j + 3] || 1)), palm = n.clone().multiplyScalar(c.dot(n) < 0 ? -1 : 1);   // 指が曲がる側が手のひら
      t.hold[s] = { q: new Q().setFromRotationMatrix(_m.makeBasis(n, a, f)), p: m1.clone().sub(R['hand_' + s]).multiplyScalar(0.86).addScaledVector(palm, 0.030), s: Math.sign(palm.dot(n)) };
    }
    t.grip = t.hold.r.q; t.gripPos = t.hold.r.p;
    return t;
  }));
  return l.tpl.get(id);
}
/** 起動時に全員分を読み込む。ids 省略 = 全員 */
export async function preloadCharacters(game, ids = ARCHETYPES) { await loadAnims(game); await Promise.all(ids.map((i) => template(game, i))); if (!lib(game).lib) throw new Error('人物データがありません'); }

export class Character {
  constructor(game, id, { seed = null, variant = null } = {}) {
    this.game = game; this.id = this.arch = ARCHETYPES.includes(id) ? id : 'oyaji'; const L = lib(game); this.seed = (seed ?? ++L.seq) >>> 0; this.root = new THREE.Group(); this.root.name = 'char_' + this.id; this.inner = new THREE.Group(); this.root.add(this.inner);
    this.height = this.id === 'ume' ? 1.46 : 1.6; this.variant = variant; this.loaded = false; this.lod = 0; this.t = 0; this.sock = {}; this.held = []; this.ragdoll = null; this.ragdollPos = new V(); this.ragdollHeading = 0; this.gripBasis = new Q(); this.gripPos = new V(); this.disposed = false;
    this.base = { clip: null, t: 0, speed: 1, loco: true }; this.shot = null; this.up = null; this.loco = { speed: 0, strafe: 0, turn: 0, crouch: false }; this.sv = 0; this.yaw = 0; this.cr = 0; this.ph = hash(this.seed); this.lean = 0; this.idleT = 0;
    this.fadeT = 1; this.fadeD = 0; this.look = null; this.lookAtV = new V(); this.ly = 0; this.lp = 0; this.expr = {}; this.exprW = {}; this.talking = false; this.talkW = 0; this.blinkT = 1 + hash(this.seed + 5) * 4; this.stoopW = 1;
    this.ready = template(game, this.id).then((t) => { if (t && !this.disposed) this._build(t); return this; });
  }
  _build(t) {
    this.tpl = t; const an = t.an, nb = an.bones.length, hero = t.ex.hero, s = this.seed; this.index = {}; an.bones.forEach((n, i) => { this.index[n] = i; }); this.rest = t.rest; this.hinge = t.hinge; this.scale = hero ? 1 : 0.965 + hash(s + 1) * 0.07; this.inner.scale.setScalar(this.scale); this.height = (t.ex.height || 1.6) * this.scale; this.gripBasis.copy(t.grip); this.gripPos.copy(t.gripPos);
    this.bones = an.bones.map((n, i) => { const b = new THREE.Bone(); b.name = n; b.position.copy(t.off[i]); return b; }); this.bones.forEach((b, i) => (t.par[i] < 0 ? this.inner : this.bones[t.par[i]]).add(b)); this.skel = new THREE.Skeleton(t.order.map((i) => this.bones[i]), t.invAll);
    const vi = this.variant == null ? (hero ? 0 : Math.floor(hash(s + 2) * t.mats.length)) : ((this.variant % t.mats.length) + t.mats.length) % t.mats.length; this.variant = vi; this.meshes = {}; this.inner.updateMatrixWorld(true);
    for (const o of t.meshes) { const m = new THREE.SkinnedMesh(o.geometry, partMaterial(t, o, vi, this.game)); m.name = o.name; if (o.morphTargetDictionary) { m.morphTargetDictionary = o.morphTargetDictionary; m.morphTargetInfluences = o.morphTargetInfluences.map(() => 0); } m.bind(this.skel, o.bindMatrix); m.boundingSphere = new THREE.Sphere(new V(0, this.height * 0.5, 0), this.height * 0.85); m.castShadow = o.name !== 'LENS'; m.receiveShadow = o.name !== 'LENS'; this.inner.add(m); this.meshes[o.name] = m; }
    const h = this.meshes.HEAD || this.meshes.LOD0; this.morph = h?.morphTargetDictionary || {}; if (h?.morphTargetInfluences && this.morph.id1 != null) h.morphTargetInfluences[this.morph.id1] = hash(s + 3);
    const S = nb * 4 + 3; this.P = new Float32Array(S); this.F = new Float32Array(S); this.A = new Float32Array(S); this.B = new Float32Array(S); this.W = new Float32Array(S); this.clips = an.clips; this.nodes = this._nodes(STYLE[this.id] || NORMAL); this.cnodes = this._nodes(CROUCH); this.stoop = t.ex.stoop || 0; this.sway = 0.92 + hash(s + 4) * 0.16; this.legs = this.nodes[0].g ? new Legs(t.rest, this.index) : null; this.gv = new Float32Array(GP.length); this.gx = this.gz = 0; this.dir = 0;
    for (const h_ of this.held) this._sock(h_[0]).add(h_[1]); this.loaded = true; this.setLOD(this.lod); if (this.base.want) { const w = this.base.want; this.base.want = null; this.play(w[0], w[1]); } this.fadeT = this.fadeD; this.update(0);
  }
  _nodes(names) { const k = this.tpl.k * this.scale; return names.map((n) => this.clips.get(n) || this.clips.get(ALT[n])).filter(Boolean).map((c) => ({ c, v: c.speed * k, L: c.speed * k * c.dur, g: c.gait && gaitVec(c.gait, this.tpl.k) })); }
  has(clip) { return !!this.clips?.has(clip); }
  clipDur(clip) { return this.clips?.get(clip)?.dur || 0; }
  /** n 番目の立ち姿の名前 */
  _stand(n) { const L = STAND[this.id]; if (!L || this.held.length) return 'idle'; const k = L[(Math.floor(hash(this.seed + 11) * L.length) + n) % L.length]; return this.clips.has(k) ? k : 'idle'; }
  _snap(d) { if (!this.loaded) return; this.F.set(this.P); this.fadeT = 0; this.fadeD = d; }

  /** 繰り返しの動き。upper:true で上半身だけ重ねる */
  play(clip, { fade = 0.18, loop = true, speed = 1, upper = false } = {}) {
    if (!this.loaded) { if (!upper) this.base.want = [clip, { fade, loop, speed }]; return; } if (clip === 'ride_scooter' && this.clips.has('ride_horse') && this.root.parent?.children.some((n) => /^horse/.test(n.userData?.name || n.name))) clip = 'ride_horse'; if (clip === 'idle' && !upper) clip = this._stand(0); const c = this.clips.get(clip); if (upper) { if (!c) this.stopUpper(); else if (this.up?.c !== c || this.up.out) this.up = { c, t: 0, speed, loop, w: this.up ? this.up.w : 0, fade: Math.max(0.03, fade), out: false, end: null }; else this.up.speed = speed; return; }
    if (!c) { if (!this.base.loco) { this._snap(fade); this.base.loco = true; this.base.clip = null; } return; }
    if (this.base.clip === c && !this.base.loco) { this.base.speed = speed; return; } if (!this.shot) this._snap(fade); this.base.clip = c; this.base.t = c.loop && c.name !== 'getup' ? this.ph * (/^idle|^talk|^sit|^phone/.test(c.name) ? c.dur : 0) : 0; this.base.speed = speed; this.base.loop = loop; this.base.loco = false;
  }
  stopUpper(fade = 0.18) { if (this.up) { this.up.out = true; this.up.fade = Math.max(0.03, fade); } }
  /** 1回だけ。戻り値=秒 */
  oneShot(clip, { fade = 0.12, upper = false, speed = 1, onEnd = null } = {}) {
    const c = this.clips?.get(clip); if (!c) { const d = 0.6 / speed; if (onEnd) this.pend = { t: d, fn: onEnd }; return d; }
    const d = c.dur / speed; if (upper) { this.up = { c, t: 0, speed, loop: false, w: this.up ? this.up.w : 0, fade: Math.max(0.03, fade), out: false, end: onEnd, keep: this.up && this.up.loop && !this.up.out ? this.up : this.up?.keep }; return d; }
    this._snap(this.wasRag ? 0.32 : fade); this.shot = { c, t: 0, speed, end: onEnd }; return d;
  }
  setLocomotion(o) { const l = this.loco; l.speed = o.speed || 0; l.strafe = o.strafe || 0; l.turn = o.turn || 0; l.crouch = !!o.crouch; if (!this.base.loco) { if (!this.shot) this._snap(0.2); this.base.loco = true; this.base.clip = null; this.base.want = null; } }
  lookAt(v) { if (v) { this.lookAtV.copy(v); this.look = this.lookAtV; } else this.look = null; }
  _sock(a) {
    if (a === 'carry') { if (!this.sock.carry) { const g = this.sock.carry = new THREE.Group(); this.inner.add(g); } return this.sock.carry; } return this.bones[this.index[ALIAS[a] || a] ?? this.index.spine_03];
  }
  /** boneAlias: head handR handL hips chest footL footR、または 'carry'（両手の間・水平を保つ） */
  attach(alias, obj) { this.detach(obj); this.held.push([alias, obj]); if (this.loaded) this._sock(alias).add(obj); else this.root.add(obj); return obj; }
  detach(obj) { if (obj.userData.stick0) { obj.quaternion.copy(obj.userData.stick0); obj.userData.stick0 = null; } const i = this.held.findIndex((h) => h[1] === obj); if (i >= 0) this.held.splice(i, 1); obj.removeFromParent(); return obj; }
  bone(alias) { return this.loaded ? this._sock(alias) : this.root; }
  setExpression(name, w = 1) { this.expr[name] = w; }
  setTalking(b) { this.talking = !!b; }
  setLOD(l) { this.lod = l; const m = this.meshes; if (!m) return; const hi = l === 0 || !m.LOD1, far = !hi && l > 1 && !!m.LOD2; for (const k of HI) if (m[k]) m[k].visible = hi; if (m.LOD1) m.LOD1.visible = !hi && !far; if (m.LOD2) m.LOD2.visible = far; }

  /** 骨の現在の世界姿勢 */
  world(name, p, q) { const b = this.bones[this.index[name]]; b.updateWorldMatrix(true, false); b.matrixWorld.decompose(p, q, _u); }
  setRagdoll(on, o = {}) {
    if (on) { if (this.ragdoll || !this.loaded || !this.game.physics?.world) { if (!this.loaded) this.ragdollPos.copy(this.root.position); return; } this.root.updateMatrixWorld(true); this.shot = null; this.up = null; this.ragdoll = new Ragdoll(this.game, this, { ...o, spin: (hash(this.seed + (this.ragN = (this.ragN || 0) + 1)) - 0.5) * 5 }); this._readRag(); }
    else if (this.ragdoll) { this._readRag(); this.ragdoll.dispose(); this.ragdoll = null; this.wasRag = true; this.endP = (this.endP || new V()).copy(this.hipW); this.endQ = (this.endQ || new Q()).copy(this.hipQ); }
  }
  _readRag() {
    const r = this.ragdoll, P = this.P, ix = this.index; this.hipW ||= new V(); this.hipQ ||= new Q(); r.read('pelvis', this.hipW, this.hipQ);
    // 局所回転へ。背骨は骨盤と胸の間を等分、手先と鎖骨は直前の姿勢を保つ
    const set = (n, q) => { const i = ix[n] * 4; P[i] = q.x; P[i + 1] = q.y; P[i + 2] = q.z; P[i + 3] = q.w; }, get = (n, q) => { const i = ix[n] * 4; return q.set(P[i], P[i + 1], P[i + 2], P[i + 3]); };
    r.read('chest', null, _q); _r.copy(this.hipQ).invert().multiply(_q); _s.identity().slerp(_r, 0.25); set('spine_01', _s); const c = _r2.copy(_s).invert().multiply(_r); set('spine_02', c); _s.identity(); set('spine_03', _s); r.read('head', null, _s); _r.copy(_q).invert().multiply(_s); _s.identity().slerp(_r, 0.4); set('neck_01', _s); set('head', c.copy(_s).invert().multiply(_r));
    for (const s of SIDES) { get('clavicle_' + s, _s).slerp(ID, 0.1); set('clavicle_' + s, _s); _r.copy(_q).multiply(_s).invert(); r.read('ua_' + s, null, _s); set('upperarm_' + s, _r.multiply(_s)); r.read('la_' + s, null, c); set('lowerarm_' + s, _r.copy(_s).invert().multiply(c)); r.read('th_' + s, null, _s); set('thigh_' + s, _r.copy(this.hipQ).invert().multiply(_s)); r.read('ca_' + s, null, c); set('calf_' + s, _r.copy(_s).invert().multiply(c)); for (const n of FEET) { get(n + s, _s).slerp(ID, 0.08); set(n + s, _s); } }
    _v.set(0, 1, 0).applyQuaternion(this.hipQ); if (Math.hypot(_v.x, _v.z) > 0.2) this.ragdollHeading = Math.atan2(-_v.x, -_v.z); this.ragdollPos.set(this.hipW.x, this.hipW.y - 0.12, this.hipW.z);
  }
  _hipLocal(p, q) { // 骨盤の世界姿勢 → 自分の座標での姿勢を P へ
    const P = this.P, r = this.inner; r.updateWorldMatrix(true, false); r.matrixWorld.decompose(_u, _s, _w); const e = P.length - 3; _v.copy(p); r.worldToLocal(_v); P[e] = _v.x; P[e + 1] = _v.y; P[e + 2] = _v.z; _r.copy(_s).invert().multiply(q); const i = this.index.pelvis * 4; P[i] = _r.x; P[i + 1] = _r.y; P[i + 2] = _r.z; P[i + 3] = _r.w;
  }
  /** クリップの骨盤位置を自分の体格に直しつつ混ぜる */
  _take(c, u, out) { sample(c, u, out); const e = out.length - 3, a = this.tpl.an, k = this.tpl.k, p = this.tpl.rest.pelvis; out[e] = p.x + (out[e] - a.pel.x) * k; out[e + 1] = c.abs ? out[e + 1] / this.scale + this.tpl.up - a.up / this.scale : p.y + (out[e + 1] - a.pel.y) * k; out[e + 2] = p.z + (out[e + 2] - a.pel.z) * k; return out; }

  update(dt) {
    this.t += dt; if (!this.loaded) { if (this.pend && (this.pend.t -= dt) <= 0) { const f = this.pend.fn; this.pend = null; f?.(); } return; } if (this.pend && (this.pend.t -= dt) <= 0) { const f = this.pend.fn; this.pend = null; f?.(); }
    if (this.ragdoll) { this.ragdoll.limit(dt); this._readRag(); this.root.position.copy(this.ragdollPos); this._hipLocal(this.hipW, this.hipQ); this._write(this.P); this._face(dt); return; }
    if (this.wasRag) { this._hipLocal(this.endP, this.endQ); this.F.set(this.P); if (!this.shot) { this.fadeT = 0; this.fadeD = 0.3; } this.wasRag = false; }
    const P = this.P, l = this.loco, ix = this.index; let st;
    this.sv = damp(this.sv, l.speed, 12, dt); if (Math.abs(this.sv) < 0.02 && !l.speed) this.sv = 0; this.cr = damp(this.cr, l.crouch ? 1 : 0, 11, dt); if (this.cr < 0.01) this.cr = 0; if (this.cr > 0.99) this.cr = 1;
    const sh = this.shot; let bc = null, bu = 0;
    if (sh) { sh.t += dt * sh.speed; bc = sh.c; bu = sh.t / sh.c.dur; if (bu >= 1) { this.shot = null; this._take(bc, 1, P); sh.end?.(); if (this.shot) { bc = this.shot.c; bu = 0; } else { this.F.set(P); this.fadeT = 0; this.fadeD = 0.2; bc = null; } } }
    if (!bc && !this.base.loco) { const b = this.base; b.t += dt * b.speed; bc = b.clip; bu = b.t / bc.dur; if (b.loop && !bc.loop) bu -= Math.floor(bu); else if (!b.loop && bu > 0.9999) bu = 0.9999; }
    if (bc) { this._take(bc, bu, P); st = STOOP[bc.name] ?? 1; } else st = this._loco(dt);
    this.stoopW = damp(this.stoopW, st, 9, dt);
    if (this.fadeT < this.fadeD) { this.fadeT += dt; const x = clamp(this.fadeT / this.fadeD, 0, 1), w = 1 - x * x * (3 - 2 * x); if (w > 0) blend(P, this.F, w); }
    // 上半身の重ね
    const up = this.up; if (up) {
      up.t += dt * up.speed; const d = up.c.dur; if (!up.loop && up.t >= d) { up.end?.(); up.end = null; if (this.up === up) { if (up.keep) this.up = { ...up.keep, w: up.w }; else up.out = true; } }
      const rem = up.loop ? 1 : (d - up.t) / up.speed; up.w = clamp(up.w + (up.out || (!up.keep && rem < up.fade) ? -dt : dt) / up.fade, 0, 1); if (up.w <= 0 && up.out) { if (this.up === up) this.up = null; } else { let u = up.t / d; if (up.loop) u -= Math.floor(u); else u = Math.min(u, 1); sample(up.c, u, this.B); const w = up.w; blend(P, this.B, w * w * (3 - 2 * w), this.tpl.an.mask); }
    }
    // 加算: 腰の曲がり・脚の向き・見る
    const live = this.W; live.set(P); const s = this.stoop * this.stoopW; if (s) { preX(live, ix.spine_01, s / 3); preX(live, ix.spine_02, s / 3); preX(live, ix.spine_03, s / 3); preX(live, ix.neck_01, -s * 0.42); preX(live, ix.head, -s * 0.42); }
    const arm = ARM[this.id]; if (arm) { const w = this.armW = damp(this.armW || 0, sh || this.up ? 0 : bc ? (/^idle/.test(bc.name) ? 1 : 0) : this.standW, 8, dt); if (w > 0.01) { preZ(live, ix.upperarm_l, arm * w); preZ(live, ix.upperarm_r, -arm * w); } }
    if (Math.abs(this.yaw) > 0.01 && this.base.loco && !sh) { preY(live, ix.pelvis, this.yaw); preY(live, ix.spine_01, -this.yaw * 0.6); preY(live, ix.spine_02, -this.yaw * 0.4); }
    this.lean = damp(this.lean, this.base.loco && !sh ? clamp(l.turn * Math.abs(this.sv) * 0.012, -0.22, 0.22) : 0, 6, dt); if (Math.abs(this.lean) > 0.004) preZ(live, ix.pelvis, -this.lean);
    for (const side of SIDES) { const on = this.held.some((h) => h[0] === (side === 'r' ? 'handR' : 'handL')) ? 1 : 0, w = this['grip_' + side] = damp(this['grip_' + side] || 0, on || (this.st ? 1 : 0), 14, dt); if (w > 0.02) this._curl(live, side, w); }   // 物を持つ手は握る
    this._look(dt, live); if (this.legs) this._plant(dt, live, sh, bc); this._write(live); if (this.lod < 2) { this._steer(); this._stick(dt); } if (this.lod < 2) this._face(dt); if (this.sock.carry) this._carry();
  }
  _loco(dt) {
    const l = this.loco, P = this.P, c = this.cr, N = c > 0.5 ? this.cnodes : this.nodes, turn = Math.abs(l.turn) > 1.2 && Math.abs(this.sv) < 0.15 && !(this.legs && this.lod === 0) ? 0.3 : 0, v = Math.abs(this.sv) > turn ? this.sv : turn; G.g = this.gv; gait(N, v, G); this.rate = G.rate; const side = Math.min(1, Math.abs(l.speed)), a = side > 0.05 ? Math.asin(clamp(l.strafe / side, -1, 1)) : 0; this.yaw = damp(this.yaw, clamp(l.speed < 0 ? a : -a, -1.15, 1.15), 9, dt); this.dir = damp(this.dir, l.speed < 0 ? a : -a, 14, dt);
    this.ph += G.rate * dt; this.ph -= Math.floor(this.ph); const A = N[G.a], B = N[G.b]; let id = c > 0.5 ? this.clips.get('crouch_idle') : this.clips.get('idle'); const idle = G.idle; let st = 1; this.standW = 0;
    if (idle < 1) { this._take(A.c, this.ph, P); st = STOOP[A.c.name] ?? 1; if (G.w > 0 && B !== A) { this._take(B.c, this.ph, this.A); blend(P, this.A, G.w); st += ((STOOP[B.c.name] ?? 1) - st) * G.w; } }
    if (idle > 0) { this.idleT += dt * this.sway; const T = 21 + hash(this.seed + 6) * 17, k = this.idleT % T, i2 = this.clips.get('idle2'), last = k > T - i2.dur * 0.5; if (c < 0.5) { const nm = this._stand(Math.floor(this.idleT / T) + (last ? 1 : 0)); id = this.clips.get(nm); if (this.standN !== nm) { if (this.standN && !last && idle === 1 && this.fadeT >= this.fadeD) this._snap(0.35); this.standN = nm; } this.standW = idle; } let ic = id, u = this.idleT / id.dur + hash(this.seed + 7); if (c < 0.5 && k > T - i2.dur) { ic = i2; u = (k - T + i2.dur) / i2.dur; } const o = idle < 1 ? this.A : P; this._take(ic, u, o); if (ic === i2) { const e = Math.min(1, Math.min(u, 1 - u) * i2.dur / 0.4); if (e < 1) { this._take(id, this.idleT / id.dur + hash(this.seed + 7), this.B); blend(o, this.B, 1 - e); } } if (idle < 1) blend(P, this.A, idle); const is = STOOP[ic.name] ?? 1; st += (is - st) * idle; } else this.idleT = 0;
    if (c > 0 && c < 1) { const g = this._cp ||= new Float32Array(P.length); G.g = null; if (c > 0.5) { gait(this.nodes, v, G); this._take(G.idle > 0.5 ? this.clips.get('idle') : this.nodes[G.a].c, this.ph, g); blend(P, g, 1 - c); } else { gait(this.cnodes, v, G); this._take(G.idle > 0.5 ? this.clips.get('crouch_idle') : this.cnodes[0].c, this.ph, g); blend(P, g, c); st *= 1 - c; } }
    return c > 0.5 ? st * (1 - c) : st;
  }
  /** 足を地面に留める（近い人だけ）。歩く・立つあいだ効かせ、打つ・座るなどは動きのまま */
  _plant(dt, P, sh, bc) {
    const L = this.legs, on = this.lod === 0 && !sh && (this.base.loco || CALM.test(this.base.clip?.name)) && dt > 0 && (!this.root.parent || this.root.parent === this.game.scene); L.w = damp(L.w, on ? 1 : 0, on ? 9 : 16, dt); if (L.w < 0.01) { L.reset(); return; } if (!on && L.w < 0.9) for (const s of L.side) s.set = false;
    const v = this.base.loco ? this.sv : 0, r = Math.abs(this.rate || 0), pos = this.root.position, W = this.game.world, H = W?.heightAt; LG.walk = Math.abs(v) > 0.1 && r > 0.01 ? 1 : 0; LG.g = this.gv; LG.S = LG.walk ? Math.abs(v) / r * this.gv[0] / this.scale : 0; LG.u = this.ph; LG.back = v < 0; LG.dir = this.dir; if (LG.walk && !L.walked) { this.ph = this.gv[0] + (L.first = 0.5 - (L.first || 0)); this.ph -= Math.floor(this.ph); LG.u = this.ph; } LG.face = LG.walk ? this.yaw : 0; LG.pos = pos; LG.q = this.root.quaternion; LG.s = this.scale; LG.w = L.w;
    let gx = 0, gz = 0; if (H && ((this.slopeN = (this.slopeN | 0) + 1) & 1)) { const y0 = H.call(W, pos.x, pos.z, pos.y); if (Math.abs(y0 - pos.y) < 0.14) { const y = 2 * Math.atan2(LG.q.y, LG.q.w), c = Math.cos(y) * 0.3, s = Math.sin(y) * 0.3; gx = clamp((H.call(W, pos.x + c, pos.z - s, pos.y) - H.call(W, pos.x - c, pos.z + s, pos.y)) / 0.6, -0.7, 0.7); gz = clamp((H.call(W, pos.x + s, pos.z + c, pos.y) - H.call(W, pos.x - s, pos.z - c, pos.y)) / 0.6, -0.7, 0.7); } this.gx = damp(this.gx, gx, 16, dt); this.gz = damp(this.gz, gz, 16, dt); }
    LG.gx = this.gx; LG.gz = this.gz; L.update(P, dt, LG);
  }
  _look(dt, P) {
    let ty = 0, tp = 0; if (this.look && this.lod < 2) { _v.copy(this.look); this.root.updateWorldMatrix(true, false); this.root.worldToLocal(_v); _v.y -= this.height * 0.92 + (P[P.length - 3 + 1] - this.tpl.rest.pelvis.y); const h = Math.hypot(_v.x, _v.z); if (h > 0.15) { ty = Math.atan2(_v.x, _v.z); if (Math.abs(ty) > 1.9) ty = 0; else { ty = clamp(ty, -1.15, 1.15); tp = clamp(-Math.atan2(_v.y, h), -0.55, 0.6); } } }
    this.ly = damp(this.ly, ty, 7, dt); this.lp = damp(this.lp, tp, 7, dt); const y = this.ly, p = this.lp, ix = this.index; if (Math.abs(y) + Math.abs(p) < 0.004) { this.ly = ty ? y : 0; this.lp = tp ? p : 0; return; } preY(P, ix.spine_03, y * 0.15); preX(P, ix.neck_01, p * 0.35); preY(P, ix.neck_01, y * 0.35); preX(P, ix.head, p * 0.65); preY(P, ix.head, y * 0.5);
  }
  _curl(P, side, w) {
    const { o, ix } = this.tpl.fist; for (const j of ix[side]) { _q.set(P[j], P[j + 1], P[j + 2], P[j + 3]).slerp(_r.set(o[j], o[j + 1], o[j + 2], o[j + 3]), w); P[j] = _q.x; P[j + 1] = _q.y; P[j + 2] = _q.z; P[j + 3] = _q.w; }
  }
  _write(P) { const B = this.bones, e = P.length - 3; for (let i = 0, j = 0; i < B.length; i++, j += 4) B[i].quaternion.set(P[j], P[j + 1], P[j + 2], P[j + 3]); B[this.index.pelvis].position.set(P[e], P[e + 1], P[e + 2]); }
  /** 運転中は両手をハンドルへ寄せる。乗り物の STEER を探し、握る位置は GRIPS（STEER の座標） */
  _steer() {
    const nm = this.shot ? '' : this.base.clip?.name, par = this.root.parent, on = DRIVE.has(nm) && par && !this.base.loco; if (!on) { this.st = null; return; }
    if (this.st?.par !== par) { let node = null; par.traverse((n) => { if (!node && /^STEER/.test(n.userData?.name || n.name)) node = n; }); let v = node; while (v?.parent && v.parent !== par) v = v.parent; const g = node && GRIPS.find((q) => q[0].test(v.userData?.name || v.name)); this.st = { par, node, g, tilt: node?.userData?.tilt ?? -0.95 }; }
    const st = this.st; if (!st.node || (!st.g && nm !== 'drive')) return; this.root.updateWorldMatrix(true, true); st.node.updateWorldMatrix(true, false); const nd = st.node.matrixWorld, wheel = !st.g, ck = Math.cos(st.tilt), sk = Math.sin(st.tilt);
    for (const s of SIDES) {
      const g = s === 'l' ? 1 : -1, h = this.tpl.hold[s], sc = this.scale;
      // 目標: _tp=握る点, a=小指→人差し指, f=指の向き（乗り物の座標 → 世界）
      if (wheel) { _tp.set(g * 0.178, -0.066 * sk, 0.066 * ck).applyMatrix4(nd); _ta.set(-g * 0.35, -sk * 0.94, ck * 0.94); _tf.set(-g * 0.55, -ck * 0.8, -sk * 0.8); } else { _tp.set(g * st.g[1][0], st.g[1][1], st.g[1][2]).applyMatrix4(nd); _ta.set(-g, 0, 0.35); _tf.set(0, -0.35, 1); }
      _ta.transformDirection(nd); _tf.transformDirection(nd); _tf.addScaledVector(_ta, -_tf.dot(_ta)).normalize(); _tn.copy(_ta).cross(_tf); _tq.setFromRotationMatrix(_m.makeBasis(_tn, _ta, _tf)).multiply(_q.copy(h.q).invert());
      _tp.sub(_v.copy(h.p).multiplyScalar(sc).applyQuaternion(_tq)); this._reach(s, _tp, _tq);
    }
  }
  /** 立つ・歩くあいだの棒の持ち方。杖は石突きを地面へ、大根や傘は肩の前に立てる。打つ・投げる・狙うときは動きに任せる */
  _stick(dt) {
    const o = this.held.find((h) => h[0] === 'handR')?.[1], m = o?.children[0], k = !o ? '' : o.userData.grip || (m && Math.abs(Math.abs(m.rotation.x) - Math.PI) < 0.01 ? 'down' : m && m.position.y < -0.2 ? 'up' : ''), act = (k === 'down' || k === 'up') && (this.base.loco || CALM.test(this.base.clip?.name)) && (!this.shot || CALM.test(this.shot.c.name)) && (!this.up || this.up.out || CALM.test(this.up.c.name)) && !this.cr && Math.abs(this.sv) < 3.2;
    const w = this.stickW = act ? damp(this.stickW || 0, 1, 9, dt) : damp(this.stickW || 0, 0, 22, dt); if (o && k === 'down') { o.userData.stick0 ||= o.quaternion.clone(); o.quaternion.copy(o.userData.stick0).multiply(_q1.setFromAxisAngle(_v.set(0, 0, 1), Math.PI * w)); } if (w < 0.02 || !o) return;
    const H = this.height, down = k === 'down', sw = Math.abs(this.sv) > 0.15 ? Math.sin(this.ph * Math.PI * 2) * 0.07 : 0, g = this.tpl.hold.r, R = this.inner; R.updateWorldMatrix(true, true); const nd = R.matrixWorld, sc = this.scale;
    if (down) { _tp.set(-0.15 * H, 0.775, 0.13 * H + sw).divideScalar(sc); _ta.set(0, 1, -0.1); _tf.set(0.15, 0, 1); } else { _tp.set(-0.14 * H, 0.60 * H, 0.17 * H + sw * 0.5).divideScalar(sc); _ta.set(-0.12, 0.92, 0.28); _tf.set(0.25, 0, 1); }
    _tp.applyMatrix4(nd); _ta.transformDirection(nd); _tf.transformDirection(nd); _tf.addScaledVector(_ta, -_tf.dot(_ta)).normalize(); _tn.copy(_ta).cross(_tf); _tq.setFromRotationMatrix(_m.makeBasis(_tn, _ta, _tf)).multiply(_q.copy(g.q).invert()); _tp.sub(_v.copy(g.p).multiplyScalar(sc).applyQuaternion(_tq));
    const B = this.bones, ix = this.index, A = [B[ix.upperarm_r], B[ix.lowerarm_r], B[ix.hand_r]], S = this.sq ||= [new Q(), new Q(), new Q()]; A.forEach((b, i) => S[i].copy(b.quaternion)); this._reach('r', _tp, _tq); A.forEach((b, i) => { S[i].slerp(b.quaternion, w); b.quaternion.copy(S[i]); });
  }
  /** 2骨IK。手首を p に、手の向きを q に。ひじは今の姿勢の側へ */
  _reach(s, p, q) {
    const B = this.bones, ix = this.index, ua = B[ix['upperarm_' + s]], la = B[ix['lowerarm_' + s]], ha = B[ix['hand_' + s]]; ua.matrixWorld.decompose(_a0, _qa, _u); la.matrixWorld.decompose(_a1, _qb, _u); _a2.setFromMatrixPosition(ha.matrixWorld);
    const L1 = _a0.distanceTo(_a1), L2 = _a1.distanceTo(_a2); _d.copy(p).sub(_a0); const D = clamp(_d.length(), 0.08, L1 + L2 - 0.004); _d.normalize(); _pl.copy(_a1).sub(_a0); _pl.y -= 0.16; _pl.addScaledVector(_d, -_pl.dot(_d)).normalize(); const x = (L1 * L1 - L2 * L2 + D * D) / (2 * D), y = Math.sqrt(Math.max(0, L1 * L1 - x * x));
    _e.copy(_a0).addScaledVector(_d, x).addScaledVector(_pl, y); _w2.copy(_a0).addScaledVector(_d, D); _v.copy(_a1).sub(_a0).normalize(); _w.copy(_e).sub(_a0).normalize(); _q1.setFromUnitVectors(_v, _w); _qa.premultiply(_q1); _qb.premultiply(_q1);
    _v.copy(_a2).sub(_a1).normalize().applyQuaternion(_q1); _w.copy(_w2).sub(_e).normalize(); _qb.premultiply(_q1.setFromUnitVectors(_v, _w)); const R = this.rest; _v.copy(R['hand_' + s]).sub(R['lowerarm_' + s]).normalize(); _q1.copy(_qb).invert().multiply(q); let tw = 2 * Math.atan2(_q1.x * _v.x + _q1.y * _v.y + _q1.z * _v.z, _q1.w); tw = Math.atan2(Math.sin(tw), Math.cos(tw)); _qb.multiply(_q1.setFromAxisAngle(_v, tw * 0.62));
    ua.parent.matrixWorld.decompose(_v, _q1, _u); ua.quaternion.copy(_q1.invert()).multiply(_qa); la.quaternion.copy(_q1.copy(_qa).invert()).multiply(_qb); ha.quaternion.copy(_q1.copy(_qb).invert()).multiply(q);
  }
  _carry() { const g = this.sock.carry; this.inner.updateWorldMatrix(true, true); this.bones[this.index.middle_01_r].getWorldPosition(_v); this.bones[this.index.middle_01_l].getWorldPosition(_w); _v.add(_w).multiplyScalar(0.5); this.inner.worldToLocal(_v); g.position.copy(_v); }
  _face(dt) {
    const m = this.meshes.HEAD || this.meshes.LOD0, I = m?.morphTargetInfluences, D = this.morph; if (!I || !m.visible) return; let jaw = 0; this.blinkT -= dt; let bl = 0; if (this.blinkT < 0.16) { bl = Math.sin(clamp(1 - this.blinkT / 0.16, 0, 1) * Math.PI); if (this.blinkT <= 0) this.blinkT = 1.6 + hash(this.seed + ((this.t * 60) | 0)) * 4.2; }
    this.talkW = damp(this.talkW, this.talking ? 1 : 0, 14, dt); if (this.talkW > 0.01) { const t = this.t; jaw = this.talkW * clamp(0.34 + 0.42 * Math.sin(t * 17 + this.seed) * Math.sin(t * 6.3 + 1) + 0.22 * Math.sin(t * 29), 0, 0.85); }
    for (const n in D) { if (n === 'id1') continue; const w = this.exprW[n] = damp(this.exprW[n] || 0, this.expr[n] ?? (n === 'smile' ? MOOD[this.id] || 0 : 0), 10, dt); I[D[n]] = n === 'smile' ? w * 0.62 : n === 'jaw' ? Math.max(w, jaw) * 0.8 : n === 'blink' ? Math.max(w, bl) : w; }
    if (this.expr.surprise && D.surprise == null && D.jaw != null) I[D.jaw] = Math.max(I[D.jaw], this.expr.surprise * 0.6);
  }
  dispose() { this.disposed = true; if (this.ragdoll) { this.ragdoll.dispose(); this.ragdoll = null; } for (const h of this.held.splice(0)) h[1].removeFromParent(); this.skel?.dispose(); this.root.removeFromParent(); }
}
const MOOD = { ume: 0.22, kiyo: 0.18, baba: 0.25, okami: 0.15, musume: 0.12 };   // 素の表情（口角）
const ALT = { walk_old2: 'walk', trot_old: 'run' }, HI = ['LOD0', 'HEAD', 'HAIR', 'LENS'], SIDES = ['l', 'r'], FEET = ['hand_', 'foot_', 'ball_'], ID = new Q(), _r2 = new Q();
/** 立ち姿の癖（人ごとに選び、しばらくすると次へ替える）。物を持っている間は普通の idle。ARM: 太い服の人の腕の開き[rad] */
const STAND = { ume: ['idle_front', 'idle', 'idle_back'], kiyo: ['idle_hip', 'idle_front', 'idle'], jiji: ['idle_back', 'idle', 'idle_hips'], baba: ['idle_front', 'idle_back', 'idle'], oyaji: ['idle_fold', 'idle_hip', 'idle'], okami: ['idle_front', 'idle', 'idle_hip'], wakamono: ['idle', 'idle_fold', 'idle_hip'], musume: ['idle_front', 'idle', 'idle_back'], police: ['idle_back', 'idle_hips', 'idle'], riot: ['idle_back', 'idle'], saionji: ['idle_fold', 'idle_back', 'idle'], worker: ['idle_hips', 'idle_fold', 'idle'], jockey: ['idle_hip', 'idle', 'idle_fold'] }, ARM = { kiyo: 0.10, okami: 0.03, baba: 0.03, worker: 0.04, oyaji: 0.02 };
const CALM = /^(idle|talk|bow|nod)/, DRIVE = new Set(['drive', 'ride_scooter', 'ride_bike']), GRIPS = [[/^bicycle/, [0.265, 0.28, -0.31]], [/^scooter/, [0.28, 0.26, -0.2]], [/^seniorcar/, [0.27, 0.39, -0.23]]];
const _tp = new V(), _ta = new V(), _tf = new V(), _tn = new V(), _a0 = new V(), _a1 = new V(), _a2 = new V(), _d = new V(), _pl = new V(), _e = new V(), _w2 = new V(), _tq = new Q(), _qa = new Q(), _qb = new Q(), _q1 = new Q();

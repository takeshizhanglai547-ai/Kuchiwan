// BasouHorse.h の突き合わせに使う「正しい答え」を、Web版の _horse（src/player/vehicles.js）そのもので作る。
// 使い方: node horse_ref.mjs <basou のフォルダ>   （tests/test_horse.py が呼ぶ。標準出力へ数字を並べる）
import fs from 'node:fs'; import path from 'node:path'; import * as T from 'three';
const root = process.argv[2];
const src = fs.readFileSync(path.join(root, 'src/player/vehicles.js'), 'utf8'), i = src.indexOf('  _horse(dt) {'), j = src.indexOf('  _lamps(', i); if (i < 0 || j < i) throw new Error('vehicles.js の _horse が見つかりません');
const horse = new Function('THREE', 'clamp', 'damp', 'heightAt', 'roadLift', `const _a = new THREE.Vector3(), _q = new THREE.Quaternion(); return ${src.slice(i, j).trim().replace(/^_horse\(dt\)/, 'function _horse(dt)')}`)(T, (x, a, b) => Math.min(b, Math.max(a, x)), (a, b, k, d) => a + (b - a) * (1 - Math.exp(-k * d)), () => 0, () => 0);
const ax = (q) => 2 * Math.atan2(q.x, q.w), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), V = [0, 0.4, 1.6, 4, 7.2, 11, 14.3, 17.5, -1.2], N = 480, AIR = 420, out = [`${V.length} ${N}`];
for (const v of V) {
  const O = new T.Group(), M = new T.Group(), legs = [], H = {}; O.add(M); out.push(`${v} ${AIR}`);
  for (const [k, x, z, kx, ky, kz] of [['FL', 0.17, 0.45, 0.006, -0.55, 0.02], ['FR', -0.17, 0.45, -0.006, -0.55, 0.02], ['RL', 0.175, -0.52, 0.015, -0.52, -0.215], ['RR', -0.175, -0.52, -0.015, -0.52, -0.215]]) { const n = new T.Group(), s = new T.Group(); n.position.set(x, 1.12, z); s.name = 'SHIN_' + k; s.position.set(kx, ky, kz); n.add(s); M.add(n); legs.push({ n, k, y: 1.12, q: n.quaternion.clone() }); }
  for (const k of ['NECK', 'HEAD', 'TAIL']) { const n = new T.Group(); H[k] = { n, q: n.quaternion.clone() }; }
  const S = { speed: v, rig: { grounded: 4, airTime: 0 }, object: O, model: M, legN: legs, horseN: H, gait: 0, t: 0, game: {}, _horse: horse };
  for (let t = 0; t < N; t++) {
    if (t === AIR) S.rig = { grounded: 0, airTime: 9 }; O.position.z += v / 60; S.t += 1 / 60; S._horse(1 / 60); const r = [M.position.y, M.rotation.x];
    for (const l of legs) { const a = ax(l.n.quaternion); r.push(l.n.position.y, l.n.position.z, wrap(a), wrap(a + ax(l.kn.quaternion))); }
    const n = ax(H.NECK.n.quaternion); r.push(n, n + ax(H.HEAD.n.quaternion)); out.push(r.join(' '));
  }
}
process.stdout.write(out.join('\n') + '\n');

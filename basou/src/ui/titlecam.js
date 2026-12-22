// 題名画面の空撮。村の上をゆっくり回る5カット。
import * as THREE from 'three';
const A = new THREE.Vector3(), B = new THREE.Vector3(), L = new THREE.Vector3(), M = new THREE.Vector3();
// [始点, 終点, 注視始, 注視終, fov, 時刻]  y は地面からの高さ
const CUTS = [
  [[150, 26, 118], [96, 15, 92], [20, 6, -30], [-20, 5, -20], 46], [[-190, 5, 62], [-196, 9, 10], [-120, 3, 30], [-100, 4, -20], 48],
  [[96, 9, 214], [74, 7, 226], [36, 3, 250], [40, 3, 252], 44], [[-20, 7, 14], [-32, 4, 30], [-62, 3, 44], [-62, 2.5, 44], 42], [[262, 32, -60], [170, 24, -20], [210, 6, -180], [60, 4, -60], 48],
];
const SEC = 11;
export function drawTitleCamera(game, t) {
  t = Math.max(0, t) || 0;
  const n = Math.floor(t / SEC) % CUTS.length, k = (t % SEC) / SEC, c = CUTS[n], cam = game.camera, h = (x, z) => game.world?.heightAt?.(x, z) || 0; A.fromArray(c[0]); A.y += h(A.x, A.z); B.fromArray(c[1]); B.y += h(B.x, B.z); L.fromArray(c[2]); L.y += h(L.x, L.z); M.fromArray(c[3]); M.y += h(M.x, M.z);
  cam.position.lerpVectors(A, B, k); cam.position.y = Math.max(cam.position.y, h(cam.position.x, cam.position.z) + 2.2); L.lerp(M, k); cam.lookAt(L); if (cam.fov !== c[4]) { cam.fov = c[4]; cam.updateProjectionMatrix(); } cam.updateMatrixWorld();
}

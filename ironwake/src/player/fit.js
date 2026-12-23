// src/player/fit.js — sizes that follow the model (owner: rig selection lane).
//
//   fitRig(rig, spec) -> { k, height, aimHeight, pivotHeight, eyeHeight, headTop, top, halfWidth }
// The rigs are remodelled while the game is tuned, so nothing here is typed in per rig: the top of the HEAD part
// (standing pose: rest pose minus the asset's own knee bend) is compared with RIG-07's, and the hit capsule,
// aim point and camera orbit scale with it. RIG-07 itself always gets exactly the reference numbers.
import * as THREE from 'three';
import { MOVE, CAMERA } from './tuning.js';

/** RIG-07: head top measured on mech_player.glb, and the numbers that were tuned for it. */
export const REF = { headTop: 10.386, height: MOVE.height, aimHeight: 6.2, pivotHeight: CAMERA.pivotHeight };

const _v = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Matrix4();

/** Rest-pose extents in root space: head top, highest point (back weapons), half width. Call before rig.update(). */
export function measureRig(rig) {
  const root = rig.root, head = rig.nodes.head;
  root.updateMatrixWorld(true);
  _m.copy(root.matrixWorld).invert();
  let headTop = -Infinity, top = -Infinity, half = 0;
  root.traverse((o) => {
    const pa = o.isMesh && o.geometry && !o.name.startsWith('flame_') && o.geometry.attributes.position;
    if (!pa) return;
    let inHead = false;
    for (let n = o; n && n !== root; n = n.parent) if (n === head) { inHead = true; break; }
    _q.multiplyMatrices(_m, o.matrixWorld);
    for (let i = 0; i < pa.count; i++) {
      _v.fromBufferAttribute(pa, i).applyMatrix4(_q);
      if (_v.y > top) top = _v.y;
      if (inHead && _v.y > headTop) headTop = _v.y;
      if (Math.abs(_v.x) > half) half = Math.abs(_v.x);
    }
  });
  const bend = +((rig.nodes.pelvis.userData || {}).iw_crouch || 0);
  return { headTop: headTop > 0 ? headTop - bend : REF.headTop, top: top > 0 ? top - bend : REF.headTop, halfWidth: half || 3.5 };
}

const r2 = (v) => Math.round(v * 20) / 20;      // 5 cm steps: a re-export that moves a vertex changes nothing
export function fitRig(rig, spec) {
  const m = measureRig(rig);
  if (spec.id === 'ironwake') return { k: 1, height: REF.height, aimHeight: REF.aimHeight, pivotHeight: REF.pivotHeight, eyeHeight: REF.pivotHeight, ...m };
  const k = Math.min(1.25, Math.max(0.8, m.headTop / REF.headTop));
  const pivotHeight = r2(m.headTop + REF.pivotHeight - REF.headTop);
  return { k, height: r2(REF.height * k), aimHeight: r2(REF.aimHeight * k), pivotHeight, eyeHeight: pivotHeight, ...m };
}

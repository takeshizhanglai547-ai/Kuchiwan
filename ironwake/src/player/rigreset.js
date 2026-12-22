// src/player/rigreset.js — bring a persistent MechRig back to its just-built animation state
// (owner: vfx + combat-feel lane).
//
// The player's (and the rival's) rig object survives a restart. RigMotion.reset() clears the pose
// springs, but the animation CLOCKS and smoothed aim (time, aimPitchS, walkPhase, drop, ...) kept
// running, so the first muzzle positions of a replay sat a few centimetres off: every bullet left
// from a slightly different place and identical replays drifted by a few AP. Everything that feeds
// a muzzle transform is zeroed here.
const zero = (o) => { for (const k in o) if (typeof o[k] === 'number') o[k] = 0; };

export function resetRigState(rig) {
  if (!rig) return;
  const m = rig.motion;
  if (m) {
    m.reset();
    m.time = 0; m.aimPitchS = 0; m.walkPhase = 0; m.walkAmt = 0; m.drop = 0;
    m.footFollow = 0.55; m.footPoint = 0.25; m.trailSide = -1; m.wasGrounded = true;
  }
  rig.time = 0; rig.stagger = 0; rig.qbFlash = 0; rig.qbHold = 0; rig.groundH = 0;
  rig.idleAmt = 0; rig.lag = 0; rig.lagV = 0; rig.thrustAmount = 0;
  if (rig.thrustDir) rig.thrustDir.set(0, 0, 0);
  if (rig.recoil) zero(rig.recoil);
  if (rig.layer) { zero(rig.layer); if ('qTrail' in rig.layer) rig.layer.qTrail = 1; }
  if (rig.ready) for (const s in rig.ready) { rig.ready[s].amt = 0; rig.ready[s].fireT = -1e9; }
  if (rig.nozzles) for (const nz of rig.nozzles) { nz.level = 0; nz.target = 0; }
}

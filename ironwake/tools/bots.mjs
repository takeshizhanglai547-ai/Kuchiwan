// tools/bots.mjs — the in-page players shared by tools/smoke.mjs and tools/balance.mjs (owner: stage lane).
//
//   await page.evaluate(installBots)            -> window.__bots.play({ kind, act, maxSteps })
//
// They press the same actions a person does (TEST API overrides); nothing touches AP or positions.
//   perfect  tracks the target from the first frame, never lets go of the trigger; no reaction to tells
//   slow     a slower pair of hands: 0.7 s per new target, lagging aim, bursts; no reaction to tells
//   skilled  a competent person: 0.45 s per new target, slightly lagging aim, and it ANSWERS what it sees
//            (0.2-0.3 s late, missing about one tell in five): lasers, blades, rams, rings, missiles;
//            breaks line of sight when hurt, repairs, rearms at the pod. Meant to run WITHOUT godmode
//   passive  stands where it was put and shoots back; no boost, no dodge, no repair. It has to lose
export function installBots() {
  const iw = window.__iw, g = iw.game;
  const trace = [];
  const KIND = {
    perfect: { see: 0, fire: 0, lag: 0, react: false, spam: 1 },
    slow: { see: 42, fire: 60, lag: 0.09, react: false, spam: 3 },
    skilled: { see: 20, fire: 27, lag: 0.17, react: true, spam: 1.6 },
    passive: { see: 30, fire: 40, lag: 0.12, react: false, spam: 2 },
  };
  function play({ kind = 'perfect', act = null, maxSteps = 20000, until = null } = {}) {
    const K = KIND[kind], p = g.player, m = g.mission, soft = p.pos.clone(), tmp = p.pos.clone(), eye = p.pos.clone(), me = p.pos.clone();
    let seed = (g.params.seed ^ 0x9e3779b9) >>> 0;       // its own dice: the game's streams stay untouched
    const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
    let t = 0, strafe = 1, hoverT = 0, los = true, last = null, seenT = 0, qbCd = 0, qbHold = 0, hideT = 0, hideCd = 0, hx = 0, hz = 0, noTarget = 0;
    const seenTell = new Map();                          // enemy -> step at which this tell will be answered (Infinity = missed)
    const st = { steps: 0, qbs: 0, hides: 0, minAp: p.ap, minApAt: '' };
    const pressed = new Set(), held = new Map();
    const want = (a, on) => { if (on && !pressed.has(a)) { iw.press(a); pressed.add(a); } else if (!on && pressed.has(a)) { iw.release(a); pressed.delete(a); } };
    const tap = (a, every, cond = true) => { const n = held.get(a); if (n) { if (n === every) iw.release(a); if (n > 1) held.set(a, n - 1); else held.delete(a); return; } if (cond) { iw.press(a); held.set(a, every); } };
    const MOVE = ['move_forward', 'move_back', 'move_left', 'move_right'];
    /** Hold the stick toward world direction (x, z), relative to the aim. */
    const steer = (x, z) => {
      const yaw = p.controller.aimYaw, l = Math.hypot(x, z) || 1, f = (x * Math.sin(yaw) + z * Math.cos(yaw)) / l, r = (-x * Math.cos(yaw) + z * Math.sin(yaw)) / l;
      want('move_forward', f > 0.38); want('move_back', f < -0.38); want('move_right', r > 0.38); want('move_left', r < -0.38);
    };
    const free = (x, z) => { const B = g.physics.bounds; if (Math.abs(x) > B.maxX - 12 || Math.abs(z) > B.maxZ - 12) return false; me.set(p.pos.x, p.pos.y + 4, p.pos.z); tmp.set(x, p.pos.y + 4, z); return g.physics.lineOfSight(me, tmp); };
    /** Is something about to land here? Returns the way out as [x, z] (world) or null. */
    const threat = (tgt) => {
      const side = (dx, dz) => { let s = strafe; if (!free(p.pos.x - dz * s * 34, p.pos.z + dx * s * 34)) s = -s; return [-dz * s, dx * s]; };
      const answer = (key, stamp, late) => {             // decided once per tell: when (or whether) it is answered
        const q = seenTell.get(key);
        if (q && q.stamp === stamp) return t >= q.at;
        seenTell.set(key, { stamp, at: rnd() < 0.8 ? t + late + Math.round(rnd() * 6) : Infinity }); return false;
      };
      if (g.hazards) for (const s of g.hazards.eruptions) {
        if (s.state !== 'warn' && s.state !== 'erupt') continue;
        const dx = p.pos.x - s.x, dz = p.pos.z - s.z, d = Math.hypot(dx, dz);
        if (d < s.r + 4 && s.delay <= 0 && answer(s, s.seed, 14)) return d > 1 ? [dx / d, dz / d] : [1, 0];
      }
      for (const e of g.enemies.list) {
        if (!e.alive) continue;
        const dx = (e.pos.x - p.pos.x), dz = (e.pos.z - p.pos.z), d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d;
        if (e.type === 'heavy') {
          for (const w of e.waves) if (w.on && w.delay <= 0) { const q = Math.hypot(p.pos.x - w.x, p.pos.z - w.z) - w.r; if (q > -2 && q < 15) hoverT = Math.max(hoverT, 10); }
          for (const s of e.shells) if (s.on && s.t > 0.7) { const sx = p.pos.x - s.x, sz = p.pos.z - s.z, q = Math.hypot(sx, sz); if (q < s.r + 3 && answer(s, s.x, 8)) return q > 1 ? [sx / q, sz / q] : side(ux, uz); }
          const front = -(ux * Math.sin(e.yaw) + uz * Math.cos(e.yaw)), lat = dx * Math.cos(e.yaw) - dz * Math.sin(e.yaw);
          if (e.atk === 'ram' && ((e.atkStage === 'tell' && e.atkT > 0.7) || e.atkStage === 'charge') && Math.abs(lat) < 15 && front > 0.4 && answer(e, 'r' + e.log.attacks.ram, 4)) return side(ux, uz);
          if (e.atk === 'sweep' && e.atkStage === 'fire') { const a = Math.atan2(-dx, -dz) - (e.sweepB + e.sweepA), o = Math.atan2(Math.sin(a), Math.cos(a)); if (Math.abs(o) < 0.2 && answer(e, 's' + e.log.attacks.sweep + (e.sweepN || 0), 0)) return side(ux, uz); }
        } else if (e.type === 'boss') {
          const big = (e.atkStage === 'tell' && e.atk !== 'rifle' && e.atk !== 'missiles') || e.atkStage === 'abBladeTell' || (e.atk === 'blade' && e.atkStage === 'exec');
          if (big && d < 120 && answer(e, e.atk + e.log.tells, 22)) return side(ux, uz);
        } else if (e.fcPhase === 'aim' && e.fcT > e.fcCfg.aimTime - 0.32 && answer(e, e.tellN = e.fcT < (e.fcSeen || 0) ? (e.tellN || 0) + 1 : (e.tellN || 0), 6)) { e.fcSeen = e.fcT; return side(ux, uz); }
        if (e.fcPhase === 'aim') e.fcSeen = e.fcT;
      }
      const L = g.projectiles, A = L.activeList();
      for (let i = 0; i < L.activeCount(); i++) { const q = A[i]; if (q.kind === 'missile' && q.team !== p.team && q.pos.distanceTo(p.pos) < 40) { const dx = q.pos.x - p.pos.x, dz = q.pos.z - p.pos.z, d = Math.hypot(dx, dz) || 1; return side(dx / d, dz / d); } }
      return null;
    };
    /** Nearest spot out of the target's sight (the "break contact" of a hurt rig). */
    const findHide = (tgt) => {
      let best = Infinity;
      tgt.aimPoint(eye);
      for (const r of [22, 38, 56]) for (let k = 0; k < 12; k++) {
        const a = k * Math.PI / 6, x = p.pos.x + Math.sin(a) * r, z = p.pos.z + Math.cos(a) * r;
        if (!free(x, z)) continue;
        tmp.set(x, p.pos.y + 7, z);
        if (g.physics.lineOfSight(tmp, eye)) continue;
        if (r < best) { best = r; hx = x; hz = z; }
      }
      return best < Infinity;
    };
    const t0 = m.logic.time, d0 = m.logic.damageTaken, k0 = m.logic.kitsUsed;
    for (; t < maxSteps; t++) {
      if (m.status !== 'active' || (act && m.logic.current.id !== act) || (until && until())) break;
      const cur = m.logic.current;
      let best = null, bd = Infinity;
      for (const e of g.enemies.list) {
        if (!e.alive || !e.targetable) continue;
        const far = Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z);
        // skilled: shoots what it can see and what is close; the others go for the objective first
        let d = far + ((e.missionType || e.type) === cur.target ? 0 : K.react ? 60 : 500);
        if (K.react && e.linkUp) d += 400;                          // a relay behind its barrier: the link carrier first
        if (K.react && e === last) d -= 35;
        if (d < bd) { bd = d; best = e; }
      }
      const pod = m.supply && m.supply.state === 'ready' ? m.supply : null, R = p.loadout.slots.R;
      const dry = pod && (R.ammo < 110 || (K.react && p.ap < p.apMax * 0.75 && (!best || Math.hypot(pod.pos.x - p.pos.x, pod.pos.z - p.pos.z) < 60)));
      if (qbCd > 0) qbCd--;
      if (qbHold > 0 && --qbHold === 0) iw.release('quick_boost');
      if (kind === 'passive') {
        if (best) { if (best !== last) { last = best; seenT = 0; } seenT++; const a = best.aimPoint(tmp); if (seenT > K.see) soft.lerp(a, K.lag); p.controller.aimAt(soft); }
        want('fire_r', !!best && seenT > K.fire); tap('fire_lb', 200, !!best); tap('fire_rb', 420, !!best);
      } else if (best && !dry) {
        const aim = best.aimPoint(p.pos.clone());
        if (best !== last) { last = best; seenT = 0; }
        seenT++;
        if (K.lag) { if (seenT > K.see) soft.lerp(aim, K.lag); p.controller.aimAt(soft); } else p.controller.aimAt(aim);
        const dx = best.pos.x - p.pos.x, dz = best.pos.z - p.pos.z, dist = Math.hypot(dx, dz), ux = dx / (dist || 1), uz = dz / (dist || 1);
        if (t % 180 === 0 && !(K.lag && best.type === 'heavy')) strafe = -strafe;   // circle the siege walker: its back is soft
        if (t % 15 === 0) los = g.physics.lineOfSight(p.getAimOrigin(eye), aim);
        const out = K.react && !p.staggered ? threat(best) : null;
        if (K.react) {
          if (hideCd > 0) hideCd--;
          if (hideT <= 0 && hideCd <= 0 && p.ap < p.apMax * 0.4 && los && t % 30 === 0) { if (findHide(best)) { hideT = 130; hideCd = 600; st.hides++; } else hideCd = 60; }
          const lo = best.type === 'heavy' ? 34 : 45, hi = best.type === 'heavy' ? 66 : 95;
          if (out) steer(out[0], out[1]);
          else if (hideT > 0) { hideT--; const lx = hx - p.pos.x, lz = hz - p.pos.z; if (Math.hypot(lx, lz) > 5) steer(lx, lz); else for (const a of MOVE) want(a, false); }
          else { const fw = dist > hi || (!los && dist > 30) ? 1 : dist < lo ? -1 : 0, side = !los && dist > 30 ? 0.35 : 1; steer(ux * fw - uz * strafe * side, uz * fw + ux * strafe * side); }
          if (out && qbCd <= 0) { iw.press('quick_boost'); qbHold = 2; qbCd = 36; st.qbs++; }
        } else {
          want('move_forward', dist > 110 || (!los && dist > 30));
          want('move_back', dist < 45);
          want('move_left', dist <= 110 && strafe > 0);
          want('move_right', dist <= 110 && strafe < 0);
          tap('quick_boost', 150, dist < 200);
        }
        if (K.react && g.hazards && g.hazards.meltContact && g.hazards.meltContact(p) > 0.3) hoverT = Math.max(hoverT, 14);   // the EVACUATE cue: hop off
        const burst = K.react ? t % 130 < 105 : K.lag ? t % 100 < 55 : true;
        want('fire_r', seenT >= K.fire && burst && dist < (K.lag ? 240 : 420) && (los || !K.react));
        // hover over obstacles
        if ((p.motor.contact.wall || (!los && t % 120 === 0)) && p.motor.grounded && hoverT <= 0) { hoverT = 70; if (K.react && p.motor.contact.wall) strafe = -strafe; }
        want('jump', hoverT > 0);
        if (hoverT > 0) hoverT--;
        tap('fire_lb', Math.round(97 * K.spam), dist < 330 && seenT > K.see && (los || !K.react));
        tap('fire_rb', Math.round(211 * K.spam), dist < 260 && seenT > K.see && (los || !K.react));
        tap('fire_l', 61, dist < 50 && seenT > K.see && (best.type === 'boss' || best.type === 'heavy' || K.react) && (!K.react || best.staggered || rnd() < 0.02));
        tap('repair', 60, p.ap < p.apMax * (K.react ? 0.45 : 0.3) && p.repairKits > 0);
      } else if (pod) {                                   // quiet: walk to the supply pod
        for (const a of ['move_back', 'move_left', 'move_right', 'fire_r', 'jump']) want(a, false);
        p.controller.aimAt(pod.pos); want('move_forward', true);
        if (p.motor.contact.wall && p.motor.grounded) { want('jump', true); }
        tap('repair', 60, p.ap < p.apMax * 0.45 && p.repairKits > 0);
      } else {
        for (const a of ['move_forward', 'move_back', 'move_left', 'move_right', 'fire_r', 'jump']) want(a, false);
        noTarget++;
      }
      if (p.ap < st.minAp) { st.minAp = p.ap; st.minApAt = cur.id; }
      if (t % 600 === 0) trace.push(`t=${t} ${kind} act=${cur.id} p=(${p.pos.x.toFixed(0)},${p.pos.y.toFixed(0)},${p.pos.z.toFixed(0)}) ap=${p.ap} mode=${p.motor.mode} tgt=${best ? best.type + '@' + best.pos.x.toFixed(0) + ',' + best.pos.z.toFixed(0) + ' ap=' + best.ap : '-'} los=${los} R=${R.ammo}`);
      g.advance(1, { render: false });
    }
    iw.releaseAll();
    st.steps = t; st.seconds = +(m.logic.time - t0).toFixed(1); st.damage = Math.round(m.logic.damageTaken - d0); st.kits = m.logic.kitsUsed - k0; st.quiet = +(noTarget / 60).toFixed(1);
    st.over = m.status !== 'active' || (act && m.logic.current.id !== act); st.status = m.status; st.ap = Math.round(p.ap);
    return st;
  }
  window.__bots = { play, trace, kinds: Object.keys(KIND) };
}

// src/audio/beds.js — continuous sound beds driven every frame (owner: audio designer).
//
//   createJetBed(ac, dest, r)     booster: roar bed (brown noise, LP by thrust) + high hiss +
//                                 detuned turbine saws (pitch by speed) + compressor whine +
//                                 AM rumble (AB / hover flutter) + air rush by speed.
//                                 .set(targets, t, tau) glides every parameter; .attach(boost, ab)
//                                 adds the rendered combustion loops (the synth roar drops back)
//   jetTargets(m, out)            motor state -> targets (pure, allocation-free)
//   createServoBed(ac, dest)      actuator whine (torso / arm servos), driven by aim slew rate
//   createAmbience(ac, dest, r)   Pier 7 ash-storm wind, sea wash, foundry drone
//   renderBedDemo(OAC, name, sr)  offline demo for tools/audio_sheet.mjs
import { gain, filt, chain, shaper, noiseSrc, makeRng } from './dsp.js';

/** Per-mode booster targets (gains are pre-bus linear). Speeds in m/s. */
export const JET = {
  roarByMode: { idle: 0, walk: 0, boost: 0.3, hover: 0.5, air: 0.04, qb: 0.85, ab: 0.78, abCharge: 0.16, lunge: 0.7, stagger: 0, dead: 0 },
  hissByMode: { idle: 0, walk: 0, boost: 0.026, hover: 0.05, air: 0.02, qb: 0.22, ab: 0.16, abCharge: 0.12, lunge: 0.18, stagger: 0, dead: 0 },
  turbByMode: { idle: 0.022, walk: 0.028, boost: 0.075, hover: 0.08, air: 0.03, qb: 0.12, ab: 0.1, abCharge: 0.13, lunge: 0.1, stagger: 0.01, dead: 0 },
  roarCut: { base: 420, perMs: 13, qb: 2600, ab: 1900, hover: 950 },
  turbF: { base: 70, perMs: 1.55, abCharge: [150, 520] },
  whine: { base: 1150, perMs: 13, gain: 0.012, abGain: 0.026 },
  rumble: { ab: [27, 0.36], hover: [12, 0.22], qb: [34, 0.3], abCharge: [19, 0.3] },
  sample: { boost: 1.05, burn: 1.05, roar: 0.35, hiss: 0.45 }, // rendered loop levels; synth share under them
  wind: { from: 18, span: 115, gain: 0.34, f0: 380, perMs: 16 },
};

export function makeJetTargets() {
  return { roar: 0, roarCut: 400, hiss: 0, turb: 0, turbF: 70, whine: 0, whineF: 1150, rumbleF: 12, rumble: 0, wind: 0, windF: 400, boost: 0, burn: 0, rate: 1 };
}

/**
 * m: {mode, speedH, vy, abCharging, abCharge, skid, grounded}. Writes into out, returns it.
 */
export function jetTargets(m, out) {
  const J = JET, sp = m.speedH || 0;
  let mode = m.mode || 'idle';
  if (mode === 'ab' && m.abCharging) mode = 'abCharge';
  if (mode === 'air' && (m.vy || 0) > 5) mode = 'hover'; // jump thrust
  out.roar = (J.roarByMode[mode] ?? 0) * (mode === 'boost' ? 0.75 + Math.min(1, sp / 90) * 0.45 + (m.skid || 0) * 0.3 : 1);
  out.hiss = (J.hissByMode[mode] ?? 0) * (mode === 'boost' ? 0.7 + Math.min(1, sp / 90) * 0.6 : 1);
  out.turb = J.turbByMode[mode] ?? 0;
  out.roarCut = mode === 'qb' || mode === 'lunge' ? J.roarCut.qb : mode === 'ab' ? J.roarCut.ab + Math.max(0, sp - 100) * 12
    : mode === 'hover' ? J.roarCut.hover : J.roarCut.base + sp * J.roarCut.perMs;
  if (mode === 'abCharge') {
    const k = Math.min(1, m.abCharge || 0);
    out.turbF = J.turbF.abCharge[0] + (J.turbF.abCharge[1] - J.turbF.abCharge[0]) * k * k;
    out.roarCut = 350 + 500 * k;
  } else out.turbF = J.turbF.base + sp * J.turbF.perMs + (mode === 'hover' ? 40 : 0);
  out.whineF = J.whine.base + sp * J.whine.perMs;
  out.whine = mode === 'ab' ? J.whine.abGain : mode === 'idle' || mode === 'walk' ? J.whine.gain * 0.35 : mode === 'dead' ? 0 : J.whine.gain;
  const ru = J.rumble[mode];
  out.rumbleF = ru ? ru[0] : 12; out.rumble = ru ? ru[1] : 0;
  const w = Math.max(0, Math.min(1, (sp - J.wind.from) / J.wind.span));
  out.wind = w * w * J.wind.gain;
  out.windF = J.wind.f0 + sp * J.wind.perMs;
  // rendered combustion loops: main booster vs. assault-boost / quick-boost burn, pitched by speed
  const hot = mode === 'ab' || mode === 'qb' || mode === 'lunge' ? 1 : 0;
  out.boost = out.roar * (hot ? 0.35 : 1); out.burn = hot ? out.roar : 0;
  out.rate = 0.86 + Math.min(1.2, sp / 130) * 0.3 + (mode === 'qb' ? 0.12 : 0);
  return out;
}

/** Booster bed graph. dest = bed bus (or a PannerNode for other rigs). */
export function createJetBed(ac, dest, r = makeRng(99), scale = 1) {
  const t = ac.currentTime;
  const out = gain(ac, scale);
  const bus = gain(ac, 1);
  chain(bus, shaper(ac, 1.7, 0.05), out, dest);
  // roar
  const roarSrc = noiseSrc(ac, 'brown', t, 1e6, r);
  const roarLP = filt(ac, 'lowpass', 400, 0.8);
  const roarAM = gain(ac, 1);
  const roarG = gain(ac, 0);
  chain(roarSrc, roarLP, roarAM, roarG, bus);
  const lfo = ac.createOscillator(); lfo.frequency.value = 12;
  const lfoG = gain(ac, 0);
  chain(lfo, lfoG); lfoG.connect(roarAM.gain);
  // hiss
  const hissSrc = noiseSrc(ac, 'white', t, 1e6, r);
  const hissHP = filt(ac, 'highpass', 3400, 0.7);
  const hissPk = filt(ac, 'peaking', 6500, 0.8, 4);
  const hissG = gain(ac, 0);
  chain(hissSrc, hissHP, hissPk, hissG, bus);
  // turbine (two detuned saws + a sub square) through a tracking bandpass
  const turbBP = filt(ac, 'bandpass', 180, 2.2);
  const turbG = gain(ac, 0);
  chain(turbBP, turbG, bus);
  const o1 = ac.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = 70;
  const o2 = ac.createOscillator(); o2.type = 'sawtooth'; o2.frequency.value = 70; o2.detune.value = 11;
  const o3 = ac.createOscillator(); o3.type = 'square'; o3.frequency.value = 35;
  const o3g = gain(ac, 0.35);
  o1.connect(turbBP); o2.connect(turbBP); chain(o3, o3g, turbBP);
  // compressor whine: a narrow NOISE band (Q 30, slight vibrato) tracking whineF - a rough,
  // breathy turbine whine instead of a pure sine line
  const whSrc = noiseSrc(ac, 'white', t, 1e6, r);
  const wh = filt(ac, 'bandpass', 1150, 30);
  const vib = ac.createOscillator(); vib.frequency.value = 5.3;
  const vibG = gain(ac, 6);
  chain(vib, vibG); vibG.connect(wh.frequency);
  const whN = gain(ac, 26), whG = gain(ac, 0); // band-noise make-up gain (~sine level at 1.1 kHz)
  chain(whSrc, wh, whN, whG, bus);
  // air rush
  const windSrc = noiseSrc(ac, 'pink', t, 1e6, r);
  const windBP = filt(ac, 'bandpass', 500, 0.55);
  const windG = gain(ac, 0);
  chain(windSrc, windBP, windG, out); // after the shaper: clean air
  for (const o of [lfo, o1, o2, o3, vib]) o.start(t);

  const P = [roarG.gain, roarLP.frequency, hissG.gain, turbG.gain, o1.frequency, o2.frequency, o3.frequency, turbBP.frequency, whG.gain, wh.frequency, lfo.frequency, lfoG.gain, windG.gain, windBP.frequency];
  const last = new Float32Array(P.length).fill(-1);
  const put = (i, v, tt, tau) => {
    const lv = last[i];
    if (lv >= 0 && Math.abs(v - lv) <= Math.abs(lv) * 0.004 + 1e-5) return;
    last[i] = v; P[i].setTargetAtTime(v, tt, tau);
  };
  // rendered loops (attach): boost + burn through the same saturator, synth roar as the low bed under them
  let smp = null;
  const last3 = [-1, -1, -1];
  const put3 = (i, p, v, tt, tau) => { if (Math.abs(v - last3[i]) > 0.003) { last3[i] = v; p.setTargetAtTime(v, tt, tau); } };
  return {
    out,
    attach(a, b) {
      if (smp) return;
      const g1 = gain(ac, 0), g2 = gain(ac, 0);
      chain(a, g1, bus); chain(b, g2, bus); a.start(); b.start();
      smp = { a, b, g1, g2 };
    },
    /** Glide to targets (from jetTargets) with time constant tau (s). */
    set(x, tt, tau = 0.08) {
      if (smp) {
        put3(0, smp.g1.gain, x.boost * JET.sample.boost, tt, tau); put3(1, smp.g2.gain, x.burn * JET.sample.burn, tt, tau);
        if (Math.abs(x.rate - last3[2]) > 0.004) { last3[2] = x.rate; smp.a.playbackRate.setTargetAtTime(x.rate, tt, tau * 2); smp.b.playbackRate.setTargetAtTime(x.rate, tt, tau * 2); }
      }
      put(0, x.roar * (smp ? JET.sample.roar : 1), tt, tau); put(1, x.roarCut, tt, tau * 1.2); put(2, x.hiss * (smp ? JET.sample.hiss : 1), tt, tau);
      put(3, x.turb, tt, tau * 1.5); put(4, x.turbF, tt, tau * 2.5); put(5, x.turbF, tt, tau * 2.5); put(6, x.turbF * 0.5, tt, tau * 2.5);
      put(7, x.turbF * 2.2, tt, tau * 2.5); put(8, x.whine, tt, tau * 2); put(9, x.whineF, tt, tau * 3);
      put(10, x.rumbleF, tt, tau); put(11, x.rumble, tt, tau); put(12, x.wind, tt, tau * 2); put(13, x.windF, tt, tau * 2);
    },
    stop(tt) { for (const s of [roarSrc, hissSrc, windSrc, whSrc, lfo, o1, o2, o3, vib, ...(smp ? [smp.a, smp.b] : [])]) { try { s.stop(tt); } catch (e) { /* already stopped */ } } },
  };
}

/** Servo / actuator whine: .set(amount 0..1, speed 0..1, t). */
export function createServoBed(ac, dest) {
  const t = ac.currentTime;
  const g = gain(ac, 0);
  const bp = filt(ac, 'bandpass', 900, 4.5);
  const pk = filt(ac, 'peaking', 2400, 3, 5);
  chain(bp, pk, g, dest);
  const a = ac.createOscillator(); a.type = 'sawtooth'; a.frequency.value = 420;
  const b = ac.createOscillator(); b.type = 'triangle'; b.frequency.value = 840; b.detune.value = 7;
  const bg = gain(ac, 0.6);
  const wob = ac.createOscillator(); wob.frequency.value = 31;
  const wobG = gain(ac, 9);
  chain(wob, wobG); wobG.connect(a.frequency);
  a.connect(bp); chain(b, bg, bp);
  for (const o of [a, b, wob]) o.start(t);
  let lastA = -1, lastS = -1;
  return {
    /** amount, speed 0..1; tune = pitch factor of the rig's actuators. */
    set(amount, speed, tt, tune = 1) {
      if (Math.abs(amount - lastA) > 0.004) { lastA = amount; g.gain.setTargetAtTime(amount * 0.11, tt, 0.05); }
      if (Math.abs(speed * tune - lastS) > 0.01) {
        lastS = speed * tune;
        const f = (380 + speed * 520) * tune;
        a.frequency.setTargetAtTime(f, tt, 0.07); b.frequency.setTargetAtTime(f * 2, tt, 0.07); bp.frequency.setTargetAtTime(f * 2.1, tt, 0.07);
      }
    },
  };
}

/** Pier 7 ambience: ash-storm wind (two slowly swept bands), sea wash, foundry drone. */
export function createAmbience(ac, dest, r = makeRng(1234)) {
  const t = ac.currentTime;
  const out = gain(ac, 1); out.connect(dest);
  const mkWind = (f, q, rate, depth, g0) => {
    const s = noiseSrc(ac, 'pink', t, 1e6, r);
    const bp = filt(ac, 'bandpass', f, q);
    const lfo = ac.createOscillator(); lfo.frequency.value = rate;
    const lg = gain(ac, depth); chain(lfo, lg); lg.connect(bp.frequency);
    const am = gain(ac, g0);
    const alfo = ac.createOscillator(); alfo.frequency.value = rate * 1.7;
    const ag = gain(ac, g0 * 0.5); chain(alfo, ag); ag.connect(am.gain);
    chain(s, bp, am, out);
    lfo.start(t); alfo.start(t);
  };
  mkWind(420, 0.7, 0.043, 160, 0.16);
  mkWind(1500, 1.4, 0.071, 500, 0.045); // gusty whistle through gantries
  // sea wash
  const sea = noiseSrc(ac, 'brown', t, 1e6, r);
  const seaLP = filt(ac, 'lowpass', 230, 0.7);
  const seaG = gain(ac, 0.12);
  const wave = ac.createOscillator(); wave.frequency.value = 0.09;
  const waveG = gain(ac, 0.09); chain(wave, waveG); waveG.connect(seaG.gain);
  chain(sea, seaLP, seaG, out);
  wave.start(t);
  // foundry drone (A1 = fifth of the D-minor score, so it never fights the music)
  const dr = filt(ac, 'lowpass', 130, 1.2);
  const drG = gain(ac, 0.05);
  chain(dr, drG, out);
  for (const d of [0, 6]) { const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 55; o.detune.value = d; o.connect(dr); o.start(t); }
  return { out };
}

/**
 * Pooled spatial emitter for enemy machinery (the engine keeps 4, assigned to the nearest
 * enemies each frame): drone rotor buzz (blade-pass AM), walker hydraulics / servo hum,
 * relay-generator mains hum. dest = a PannerNode.
 *   .set(kind, amount 0..1, speed m/s, t)   kind: 'drone' | 'mt' | 'turret' | null (off)
 */
export const EMIT = {
  drone: { rotor: 0.16, rotorF: 74, perMs: 1.6, am: 41, hum: 0.018, humF: 620, air: 0.06, airF: 1100 },
  mt: { rotor: 0, rotorF: 60, perMs: 0, am: 20, hum: 0.05, humF: 132, air: 0.025, airF: 420 },
  turret: { rotor: 0.035, rotorF: 50, perMs: 0, am: 100, hum: 0.06, humF: 100, air: 0.012, airF: 3000 },
};
export function createEmitter(ac, dest, r = makeRng(3)) {
  const t = ac.currentTime;
  const out = gain(ac, 0); out.connect(dest);
  const rotor = ac.createOscillator(); rotor.type = 'sawtooth'; rotor.frequency.value = 70;
  const rbp = filt(ac, 'bandpass', 220, 1.4);
  const ram = gain(ac, 0.5);
  const lfo = ac.createOscillator(); lfo.type = 'triangle'; lfo.frequency.value = 40;
  const lg = gain(ac, 0.5); chain(lfo, lg); lg.connect(ram.gain);
  const rg = gain(ac, 0);
  chain(rotor, rbp, ram, rg, out);
  // slow rotor-speed wander (governor hunting) so the buzz never reads as a held synth note
  const wob = ac.createOscillator(); wob.frequency.value = 0.63 + r() * 0.3;
  const wg = gain(ac, 3.5); chain(wob, wg); wg.connect(rotor.frequency);
  const wob2 = ac.createOscillator(); wob2.frequency.value = 1.7 + r() * 0.5;
  const wg2 = gain(ac, 1.6); chain(wob2, wg2); wg2.connect(rotor.frequency);
  const hum = ac.createOscillator(); hum.type = 'triangle'; hum.frequency.value = 130;
  const hum2 = ac.createOscillator(); hum2.type = 'sawtooth'; hum2.frequency.value = 260; hum2.detune.value = 5;
  const hlp = filt(ac, 'lowpass', 900, 1.2);
  const hg = gain(ac, 0);
  const h2g = gain(ac, 0.35); chain(hum2, h2g, hlp);
  chain(hum, hlp, hg, out);
  const air = noiseSrc(ac, 'pink', t, 1e6, r);
  const abp = filt(ac, 'bandpass', 800, 1.1);
  const ag = gain(ac, 0);
  chain(air, abp, ag, out);
  for (const o of [rotor, lfo, hum, hum2, wob, wob2]) o.start(t);
  let kind = null;
  return {
    get kind() { return kind; },
    set(k, amount, speed, tt) {
      const E = k && EMIT[k];
      if (!E) { if (kind) out.gain.setTargetAtTime(0, tt, 0.08); kind = null; return; }
      if (k !== kind) {
        kind = k;
        rotor.frequency.setTargetAtTime(E.rotorF, tt, 0.05); lfo.frequency.setTargetAtTime(E.am, tt, 0.05);
        hum.frequency.setTargetAtTime(E.humF, tt, 0.05); hum2.frequency.setTargetAtTime(E.humF * 2, tt, 0.05);
        abp.frequency.setTargetAtTime(E.airF, tt, 0.05);
        rg.gain.setTargetAtTime(E.rotor, tt, 0.05); hg.gain.setTargetAtTime(E.hum, tt, 0.05); ag.gain.setTargetAtTime(E.air, tt, 0.05);
      }
      if (E.perMs) rotor.frequency.setTargetAtTime(E.rotorF + speed * E.perMs, tt, 0.1);
      out.gain.setTargetAtTime(amount, tt, 0.08);
    },
  };
}

/**
 * Pooled 3D rocket-motor emitter for missiles in flight (nearest N to the listener):
 * brown-noise roar + pink motor band + white hiss, AM'd by a random-ish flutter, every noise
 * source pitched by the Doppler ratio (playbackRate) and the bands shifted with it.
 *   .set(amount 0..1, doppler ratio, t)
 */
export const ROCKET = { roar: 0.5, band: 0.55, hiss: 0.16, bandF: 1500, roarF: 650, flutter: [23, 37], doppler: [0.6, 1.7], sample: 1.1, synthUnder: 0.3 };
export function createRocket(ac, dest, r = makeRng(17)) {
  const t = ac.currentTime;
  const out = gain(ac, 0); out.connect(dest);
  const am = gain(ac, 0.75); am.connect(out);
  const f1 = ac.createOscillator(); f1.type = 'square'; f1.frequency.value = ROCKET.flutter[0] * (0.9 + r() * 0.2);
  const f2 = ac.createOscillator(); f2.frequency.value = ROCKET.flutter[1] * (0.9 + r() * 0.2);
  const fg1 = gain(ac, 0.14), fg2 = gain(ac, 0.1);
  chain(f1, fg1); fg1.connect(am.gain); chain(f2, fg2); fg2.connect(am.gain);
  const srcs = [noiseSrc(ac, 'brown', t, 1e6, r), noiseSrc(ac, 'pink', t, 1e6, r), noiseSrc(ac, 'white', t, 1e6, r)];
  const roarLP = filt(ac, 'lowpass', ROCKET.roarF, 0.8), bandBP = filt(ac, 'bandpass', ROCKET.bandF, 0.9), hissHP = filt(ac, 'highpass', 4200, 0.7);
  const synth = gain(ac, 1); // drops when the rendered motor loop is attached
  synth.connect(am);
  chain(srcs[0], roarLP, gain(ac, ROCKET.roar), synth);
  chain(srcs[1], bandBP, gain(ac, ROCKET.band), synth);
  chain(srcs[2], hissHP, gain(ac, ROCKET.hiss), synth);
  f1.start(t); f2.start(t);
  let lastA = -1, lastD = -1;
  return {
    attach(src) { synth.gain.value = ROCKET.synthUnder; chain(src, gain(ac, ROCKET.sample), am); src.start(); srcs.push(src); },
    set(amount, dop, tt) {
      if (Math.abs(amount - lastA) > 0.003) { lastA = amount; out.gain.setTargetAtTime(amount, tt, 0.04); }
      const d = Math.min(ROCKET.doppler[1], Math.max(ROCKET.doppler[0], dop || 1));
      if (Math.abs(d - lastD) > 0.004) {
        lastD = d;
        for (const s of srcs) s.playbackRate.setTargetAtTime(d, tt, 0.03);
        bandBP.frequency.setTargetAtTime(ROCKET.bandF * d, tt, 0.03); roarLP.frequency.setTargetAtTime(ROCKET.roarF * d, tt, 0.03);
      }
    },
  };
}

/**
 * Doppler ratio for a source at p moving with v, heard from l (listener, static).
 * c is an "artistic" speed of sound (higher than 343 so a 250 m/s missile does not
 * shift by an octave and a half); the result is clamped by the caller.
 */
export function dopplerRatio(px, py, pz, vx, vy, vz, lx, ly, lz, c = 520) {
  const dx = lx - px, dy = ly - py, dz = lz - pz;
  const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
  const vr = (vx * dx + vy * dy + vz * dz) / d; // + = approaching
  return c / Math.max(c * 0.3, c - vr);
}

// ------------------------------------------------------------------ offline demos (sheet)
export const BED_DEMOS = ['booster: walk > boost ramp > QB > AB charge > AB flight > stop', 'ambience: Pier 7 wind / sea / drone',
  'enemy machinery: Gnat drone fly-by 10 m (pooled 3D emitter, stereo L>R) then relay generator hum',
  'missile fly-by: 230 m/s rocket passes 6 m from the listener (3D emitter + Doppler)'];

export async function renderBedDemo(OAC, name, sr) {
  if (name.startsWith('missile')) {
    const T = 4, ac = new OAC(2, Math.ceil(sr * T), sr);
    const pan = ac.createPanner(); pan.panningModel = 'equalpower'; pan.distanceModel = 'inverse'; pan.refDistance = 10;
    const lp = filt(ac, 'lowpass', 18000, 0.5);
    chain(lp, pan, ac.destination);
    const rk = createRocket(ac, lp);
    const V = 230, X0 = -400, Z = -6;
    for (let i = 0; i <= T * 60; i++) {
      const tt = i / 60, x = X0 + V * tt;
      pan.positionX.setValueAtTime(x, tt); pan.positionZ.setValueAtTime(Z, tt); pan.positionY.setValueAtTime(2, tt);
      const d = Math.hypot(x, Z);
      lp.frequency.setValueAtTime(Math.max(900, 19000 / Math.pow(1 + d / 60, 1.1)), tt);
      rk.set(Math.min(1, tt * 4), dopplerRatio(x, 2, Z, V, 0, 0, 0, 0, 0), tt);
    }
    return { buffer: await ac.startRendering(), marks: [[0.1, '400 m L, approaching (pitched up)'], [-X0 / V, 'passes 6 m'], [-X0 / V + 0.4, 'receding R (pitched down)']] };
  }
  if (name.startsWith('enemy')) {
    const T = 8, ac = new OAC(2, Math.ceil(sr * T), sr);
    const pan = ac.createPanner(); pan.panningModel = 'equalpower'; pan.distanceModel = 'inverse'; pan.refDistance = 18;
    pan.connect(ac.destination);
    const em = createEmitter(ac, pan);
    em.set('drone', 1, 20, 0);
    pan.positionX.setValueAtTime(-90, 0); pan.positionX.linearRampToValueAtTime(90, 5);
    pan.positionZ.value = -10; pan.positionY.value = 4;
    em.set('turret', 1, 0, 5.2);
    pan.positionX.setValueAtTime(15, 5.2);
    return { buffer: await ac.startRendering(), marks: [[0.1, 'drone 90 m L'], [2.5, 'closest 10 m'], [5.2, 'generator 18 m']] };
  }
  if (name.startsWith('ambience')) {
    const ac = new OAC(1, Math.ceil(sr * 8), sr);
    createAmbience(ac, ac.destination);
    return { buffer: await ac.startRendering(), marks: [] };
  }
  const T = 11;
  const ac = new OAC(1, Math.ceil(sr * T), sr);
  const bed = createJetBed(ac, ac.destination);
  const x = makeJetTargets();
  const m = { mode: 'idle', speedH: 0, vy: 0, abCharging: false, abCharge: 0, skid: 0 };
  const marks = [[0.3, 'walk'], [1.2, 'boost'], [4.4, 'QB'], [5.0, 'AB charge'], [5.6, 'AB'], [9.2, 'release']];
  for (let i = 0; i < T * 60; i++) {
    const tt = i / 60;
    m.abCharging = false;
    if (tt < 0.3) { m.mode = 'idle'; m.speedH = 0; }
    else if (tt < 1.2) { m.mode = 'walk'; m.speedH = 8; }
    else if (tt < 4.4) { m.mode = 'boost'; m.speedH = Math.min(88, 8 + (tt - 1.2) * 45); }
    else if (tt < 4.7) { m.mode = 'qb'; m.speedH = 120; }
    else if (tt < 5.0) { m.mode = 'boost'; m.speedH = 90; }
    else if (tt < 5.6) { m.mode = 'ab'; m.abCharging = true; m.abCharge = (tt - 5.0) / 0.6; m.speedH = 90 * Math.exp(-(tt - 5) / 0.5); }
    else if (tt < 9.2) { m.mode = 'ab'; m.speedH = Math.min(130, 110 + (tt - 5.6) * 12); }
    else { m.mode = 'idle'; m.speedH = Math.max(0, 130 - (tt - 9.2) * 90); }
    bed.set(jetTargets(m, x), tt, 0.08);
  }
  return { buffer: await ac.startRendering(), marks };
}

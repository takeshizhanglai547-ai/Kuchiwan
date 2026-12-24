// 音のまとめ役。素材ファイルなし・全て計算で合成。game.audio
//   play(id,{pos,vol,pitch,loop,bus}) → {stop(fade),set({vol,pitch,pos})}   pos は参照を追いかける
//   music(mood|null)  mood: title calm chase mission race bon taiso / j_*   radio(局id|null)  voice(文,話者)
import { SR, rngFor, mk, reverb } from './dsp.js';
import { hashString } from '../core/rng.js';
import { SFX, resolve, render, isRendered, forget } from './sfx.js';
import { Song } from './music.js';
import { TRACKS, RADIO, AGRI_TALK } from './tracks.js';
import { Voice, profile, babble } from './voice.js';
const DEAD = { stop() {}, set() {}, dead: true };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), hyp = Math.hypot;
// 車種→エンジン音 {id, idle:停止時の再生速度, top, gears, vol}
const ENG = {
  seniorcar: ['eng_electric', 0.35, 1.25, 0], seniorcar_mod: ['eng_electric', 0.4, 2.3, 0], bicycle: ['eng_bike', 0, 1.3, 0], scooter: ['eng_moped', 0.75, 2.9, 0], keitora: ['eng_kei', 0.55, 2.2, 4], keivan: ['eng_kei', 0.55, 2.2, 4], sedan: ['eng_sedan', 0.5, 2, 4], patrol: ['eng_sedan', 0.5, 2.1, 4],
  tractor: ['eng_diesel', 0.6, 1.7, 0], combine: ['eng_combine', 0.7, 1.3, 0], garbage: ['eng_bus', 0.6, 1.7, 4], bus: ['eng_bus', 0.6, 1.7, 4], bulldozer: ['eng_dozer', 0.6, 1.5, 0], sports: ['eng_sports', 0.42, 2.7, 5],
};
const HORN = { keitora: 'horn_kei', keivan: 'horn_kei', scooter: 'horn_scooter', seniorcar: 'horn_senior', seniorcar_mod: 'horn_senior', bicycle: 'bell_bike', horse: 'horse', garbage: 'horn_truck', bus: 'horn_truck', tractor: 'horn_scooter', combine: 'horn_scooter', bulldozer: 'horn_truck' };
const HITS = { cane: 'hit_wood', umbrella: 'hit_umbrella', daikon: 'hit_daikon', kuwa: 'hit_kuwa', dentures: 'clack', geta: 'geta', soup: 'sizzle', kick: 'kick' };
const GROUP = { kick: 'thump', punch: 'thump', body_fall: 'thump', crash: 'crash', crash_light: 'crash', explosion: 'boom' };
const BREAK = { glass: 'glass', shoji: 'shoji', wood: 'wood_break', tile: 'tile', pot: 'pot', metal: 'hit_metal', can: 'can', veg: 'hit_daikon', plant: 'leaves', concrete: 'hit_concrete' };

export default (game) => {
  const S = game.settings; S.sfx ??= 0.9; S.voiceVol ??= 1; S.ambient ??= 0.8;
  let ctx = null, bus = {}, voice = null, warmList = [], frameN = 0, lastPlay = new Map(), rng = null, buffers = new Map();
  let song = null, songId = null, want = null, override = null, jingle = null, station = null, radioOn = false, radioT = 0, talkT = 9, talkI = 0, calmRest = 0, chaseHold = 0, ducked = 0;
  const loops = new Map(), engines = new Map(), steps = new Map(), active = new Set();
  const L = { x: 0, y: 0, z: 0 };
  const api = {
    name: 'audio', order: 700, RADIO, get ctx() { return ctx; }, get ready() { return !!ctx; }, get station() { return station; }, get stationInfo() { return RADIO.find((r) => r.id === station) || null; }, get mood() { return songId; }, stats: () => ({ voices: active.size, engines: engines.size, loops: [...loops.keys()], song: songId, state: ctx?.state, buffers: buffers.size }),
    init() {
      game.audio = api; rng = game.rng?.stream('audio') || rngFor('audio');
      // 起動中に重い波形を先に作る（遊び始めの引っかかり防止）
      if (!game.params.test) { for (const id of ['crowd', 'cheer', 'train', 'eng_kei', 'eng_sedan', 'eng_combine', 'eng_diesel', 'river', 'rapids', 'falls', 'waves', 'frogs']) render(id, 0, rngFor); warmList = Object.keys(SFX).flatMap((id) => Array.from({ length: SFX[id].n }, (_, v) => [id, v])); }
      const go = () => { api.unlock(); if (ctx?.state === 'running') for (const e of GEST) removeEventListener(e, go, true); }; const GEST = ['pointerup', 'touchend', 'mousedown', 'keydown', 'click'];
      if (!game.params.test) for (const e of GEST) addEventListener(e, go, { capture: true, passive: true });
      document.addEventListener('visibilitychange', () => { if (!ctx) return; if (document.hidden) { voice?.stop(); ctx.suspend(); } else ctx.resume(); });
      wire();
    },
    reset() { override = null; for (const h of [...active]) if (h.loop) h.stop(0.1); loops.clear(); engines.clear(); steps.clear(); },
    unlock() { if (!ctx) { try { build(new (globalThis.AudioContext || globalThis.webkitAudioContext)({ latencyHint: 'interactive' })); } catch (e) { console.warn('[audio]', e.message); return false; } } if (ctx.state !== 'running' && !document.hidden) ctx.resume(); return true; },
    /** 検査用: 任意のコンテキストで同じ配線を組む */
    attach(c) { build(c); return api; },
    play, music(m) { override = m; if (m && /^j_/.test(m)) { playJingle(m); override = null; } }, voice(text, who, opts) { return say(text, who, opts); },
    radio(id) { if (id === undefined || id === 'next') { const i = RADIO.findIndex((r) => r.id === station); id = i >= RADIO.length - 1 ? null : RADIO[i + 1].id; } station = id && RADIO.some((r) => r.id === id) ? id : null; play('radio_tune'); talkT = 5; game.events.emit('radio', { station, info: api.stationInfo }); return station; },
    setListener(p) { L.x = p.x; L.y = p.y; L.z = p.z; }, applySettings, update: tickSim, lateUpdate() {}, menuUpdate() {}, frame, dispose() { ctx?.close?.(); },
  };
  // ---- 配線
  function build(c) {
    ctx = c; const g = (to, v = 1) => { const n = ctx.createGain(); n.gain.value = v; n.connect(to); return n; };
    const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -9; lim.knee.value = 8; lim.ratio.value = 14; lim.attack.value = 0.003; lim.release.value = 0.16; const post = ctx.createGain(); post.gain.value = 0.86; lim.connect(post); post.connect(ctx.destination);
    bus.master = g(lim); bus.world = g(bus.master); bus.sfx = g(bus.world); bus.amb = g(bus.world); bus.engine = g(bus.sfx, 1); bus.ui = g(bus.master); bus.duck = g(bus.master); bus.music = g(bus.duck); bus.voice = g(bus.master);
    // 谷のこだま
    const e = bus.echo = ctx.createGain(), d1 = ctx.createDelay(2), d2 = ctx.createDelay(2), fb = ctx.createGain(), lp = ctx.createBiquadFilter(), eo = ctx.createGain(); d1.delayTime.value = 0.39; d2.delayTime.value = 0.71; fb.gain.value = 0.34; lp.type = 'lowpass'; lp.frequency.value = 1500; eo.gain.value = 0.5; e.connect(lp); lp.connect(d1); d1.connect(d2); d2.connect(fb); fb.connect(d1); d1.connect(eo); d2.connect(eo); eo.connect(bus.world);
    // 音楽の残響
    const ir = reverb(((x) => { x[0] = 1; return x; })(mk(0.05)), 1.5, 1, 0.45); ir[0] = 0; const cv = ctx.createConvolver(), rt = SR / ctx.sampleRate, rn = Math.floor(ir.length / rt), ib = ctx.createBuffer(2, rn, ctx.sampleRate); for (let ch = 0; ch < 2; ch++) { const o = ib.getChannelData(ch); for (let i = 0; i < rn; i++) { const q = i * rt - ch * 211, j = Math.floor(q); o[i] = j < 0 ? 0 : (ir[j] || 0) + ((ir[j + 1] || 0) - (ir[j] || 0)) * (q - j); } }   // 畳み込みは再生側の標本化周波数に合わせる必要がある
     cv.buffer = ib; bus.verb = ctx.createGain(); bus.verb.gain.value = 0.5; bus.verb.connect(cv); cv.connect(bus.music);
    // カーラジオ / 拡声器
    const chain = (lo, hi, to, q = 0.8) => { const a = ctx.createBiquadFilter(), b = ctx.createBiquadFilter(), o = ctx.createGain(); a.type = 'highpass'; a.frequency.value = lo; b.type = 'lowpass'; b.frequency.value = hi; b.Q.value = q; a.connect(b); b.connect(o); o.connect(to); return [a, o]; };
    [bus.radio, bus.radioOut] = chain(170, 6200, bus.music);
    const [pa, pout] = chain(420, 2600, bus.world, 2); bus.pa = pa; pout.gain.value = 1.1; for (const [t, v] of [[0.31, 0.5], [0.83, 0.34], [1.42, 0.2]]) { const d = ctx.createDelay(3), gg = ctx.createGain(); d.delayTime.value = t; gg.gain.value = v; pout.connect(d); d.connect(gg); gg.connect(bus.world); }
    voice = new Voice({ noTTS: game.params?.test, duck: (on) => { ducked = on ? 1 : 0; }, hush: () => { api._mum?.stop(0.06); api._mum = null; }, mumble: (s, who, prof) => { const x = babble(s, prof, rngFor('v:' + s)); const pa2 = who === '防災無線'; api._mum = raw(x, pa2 ? bus.pa : bus.voice, 0.85); ducked = 1; api._mumEnd = ctx.currentTime + x.length / SR; return x.length / SR; } });
    applySettings(true);
  }
  function applySettings(now) { if (!ctx) return; const t = ctx.currentTime, k = now === true ? 0.001 : 0.06, set = (n, v) => n.gain.setTargetAtTime(v, t, k); const paused = game.state === 'pause' || game.state === 'menu'; if (now === true) { bus.master.gain.value = S.volume; bus.music.gain.value = S.music; bus.voice.gain.value = S.voice ? S.voiceVol : 0; bus.amb.gain.value = S.ambient; bus.sfx.gain.value = S.sfx; }
    set(bus.master, S.volume * 1.1); set(bus.music, S.music * (paused ? 0.45 : 1)); set(bus.sfx, S.sfx); set(bus.amb, S.ambient); set(bus.voice, S.voice ? S.voiceVol : 0); set(bus.world, paused ? 0 : 1); set(bus.ui, S.sfx); }
  function raw(x, dest, vol) { const b = ctx.createBuffer(1, x.length, SR); b.copyToChannel(x, 0); const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = b; g.gain.value = vol; s.connect(g); g.connect(dest); s.start(); let off = false; s.onended = () => g.disconnect(); return { stop(f = 0.05) { if (off) return; off = true; const t = ctx.currentTime; g.gain.setTargetAtTime(0, t, f / 3 + 0.001); s.stop(t + f + 0.05); }, set() {} }; }
  function buffer(id, v) { const k = id + '#' + v; let b = buffers.get(k); if (!b) { const x = render(id, v, rngFor); b = ctx.createBuffer(1, x.length, SR); b.copyToChannel(x, 0); buffers.set(k, b); forget(id, v); } return b; }
  // ---- 単発・ループ
  function play(id0, o = {}) {
    if (!ctx || !id0) return DEAD; let id = resolve(id0); if (!id || (!o.own && /^step_/.test(id0) && o.pos === game.player?.actor?.pos)) return DEAD; if (id0 === 'horn' || id0 === 'horn_big') { const v = game.vehicles?.list?.find?.((q) => q.actor?.pos === o.pos); id = HORN[v?.type] || id; } if (/^j_/.test(id)) { playJingle(id); return DEAD; }
    const d = SFX[id], loop = o.loop ?? (d.loop && !d.seg), now = ctx.currentTime, p = o.pos || null; let dist = 0;
    if (p) { dist = hyp(p.x - L.x, (p.y || 0) - L.y, p.z - L.z); if (!loop && dist > d.ref * 26) return DEAD; }
    if (!loop) { const lk = (GROUP[id] || id) + (p ? Math.round(p.x) + ',' + Math.round(p.z) : ''), lt = lastPlay.get(lk); if (lt && now - lt < 0.045) return DEAD; lastPlay.set(lk, now); if (lastPlay.size > 200) lastPlay.clear(); if (active.size > 44 && (dist > 14 || active.size > 60)) return DEAD; }
    const v = d.n > 1 ? rng.int(0, d.n - 1) : 0, s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = buffer(id, v); s.loop = !!loop; if (loop && d.seg) { s.loopStart = d.seg[0]; s.loopEnd = d.seg[1]; }
    const pitch0 = 1 + (loop ? 0 : rng.sym(d.rate)); s.playbackRate.value = (o.pitch ?? 1) * pitch0; const base = d.vol; g.gain.value = loop ? 0 : base * (o.vol ?? 1); if (loop) g.gain.setTargetAtTime(base * (o.vol ?? 1), now, o.fade ?? 0.05);
    s.connect(g); const out = o.bus ? bus[o.bus] : bus[d.bus] || bus.sfx; let pan = null;
    if (p) { pan = ctx.createPanner(); pan.panningModel = 'equalpower'; pan.distanceModel = 'inverse'; pan.refDistance = d.ref; pan.rolloffFactor = 1.35; pan.maxDistance = 900; place(pan, p); g.connect(pan); pan.connect(out); } else g.connect(out);
    if (d.echo && bus.echo) { const e = ctx.createGain(); e.gain.value = d.echo * clamp(1 - dist / 260, 0.12, 1) * 0.6; g.connect(e); e.connect(bus.echo); }
    s.start(now, loop && !d.seg ? rng.next() * s.buffer.duration : 0);
    const h = { id, loop, pos: p, pan, g, s, dead: false,
      set(q) { if (h.dead) return; const t = ctx.currentTime; if (q.vol != null) g.gain.setTargetAtTime(base * q.vol, t, q.t ?? 0.06); if (q.pitch != null) s.playbackRate.setTargetAtTime(Math.max(0.05, q.pitch), t, q.t ?? 0.05); if (q.pos) h.pos = q.pos; },
      stop(f = 0.08) { if (h.dead) return; h.dead = true; const t = ctx.currentTime; g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0, t, f / 3 + 0.001); try { s.stop(t + f + 0.05); } catch { /* 済 */ } active.delete(h); } };
    active.add(h); s.onended = () => { h.dead = true; active.delete(h); g.disconnect(); pan?.disconnect(); }; return h;
  }
  function place(pan, p) { const y = p.y || 0; if (pan.positionX) { pan.positionX.value = p.x; pan.positionY.value = y; pan.positionZ.value = p.z; } else pan.setPosition(p.x, y, p.z); }
  // ---- 音楽
  function playJingle(id, dest = null) { if (!ctx || !TRACKS[id]) return null; jingle?.stop(0.15); const s = new Song(ctx, id, dest || bus.music, { gain: dest ? 1.1 : 1.25, reverb: dest ? null : bus.verb }); while (!s.warm(1e4)); s.start(ctx.currentTime + 0.05); if (!dest) jingle = s; else pa.push(s); return s; }
  const pa = [];
  function mood() {
    if (override) return override; const st = game.state; if (st === 'boot') return null; if (st === 'title') return 'title';
    const w = game.wanted?.level || 0, now = game.time.t; if (w > 0) chaseHold = now + 5; const chase = w > 0 || now < chaseHold;
    if (radioOn && station && w < 3) return 'radio'; if (chase) return 'chase'; if (radioOn && station) return 'radio'; if (game.missions?.active) return 'mission';
    if (songId === 'calm') { if (song && song.t0 != null && ctx.currentTime - song.t0 > song.seconds * 2) calmRest = now + 75; } return now < calmRest || game.player?.vehicle ? null : 'calm';
  }
  function driveMusic() {
    let m = mood(), id = m === 'radio' ? RADIO.find((r) => r.id === station)?.track : m; if (id && !TRACKS[id]) id = null; const inRadio = m === 'radio';
    if (jingle && !jingle.done) id = inRadio ? id : null; else if (jingle?.done) { jingle = null; }
    const key = id ? (inRadio ? 'r:' : '') + id : null;
    if (key !== want) { want = key; song?.stop(songId === 'calm' ? 1.6 : 0.7); song = null; songId = null; if (id) { const c = TRACKS[id], from = inRadio ? (game.time.t * c.bpm / 60 + hashString(id) % 97) : 0; song = new Song(ctx, id, inRadio ? bus.radio : bus.music, { gain: id === 'calm' ? 0.8 : 1, fadeIn: id === 'calm' ? 2.5 : 0.25, from, layer: 0, reverb: inRadio ? null : bus.verb }); songId = id; } }
    if (song) { if (songId === 'chase') song.setLevel(clamp((game.wanted?.level || 1) - 1, 0, 3)); if (song.t0 == null) { if (song.warm(5)) song.start(ctx.currentTime + 0.1); } else { song.warm(1.5); song.pump(ctx.currentTime + 0.45); } }
    jingle?.pump(ctx.currentTime + 0.45); for (let i = pa.length - 1; i >= 0; i--) { pa[i].pump(ctx.currentTime + 0.45); if (pa[i].done) pa.splice(i, 1); }
    const dk = jingle && !jingle.done && inRadio ? 0.2 : ducked ? 0.42 : 1; if (dk !== api._dk) { api._dk = dk; bus.duck.gain.setTargetAtTime(dk, ctx.currentTime, 0.18); }
  }
  // ---- 台詞
  function say(text, who = '', { kind = null, pos = null } = {}) {
    if (!ctx || !text) return 0; if (!S.voice) return 0; const prof = profile(who, kind, hashString(who || 'x'));
    if (pos) { const d = hyp(pos.x - L.x, pos.z - L.z); if (d > 28 || ducked) return 0; const x = babble(text, prof, rngFor('v:' + text + who)); const g = ctx.createGain(); g.gain.value = 0.8 / (1 + d / 7); g.connect(bus.voice); raw(x, g, 1); setTimeout(() => g.disconnect(), x.length / SR * 1000 + 300); return x.length / SR; }
    return voice.speak(text, who, ctx.currentTime, prof, S.volume * S.voiceVol);
  }
  // ---- 出来事→音
  function wire() {
    const ev = game.events, P = () => game.player?.actor, near = (p) => p || P()?.pos;
    ev.on('actor:hit', ({ actor, hit }) => { if (!actor || !hit) return; const w = hit.weapon, t = hit.type, q = actor.pos; if (t === 'blast' || w === 'rocket') return; if (actor.kind === 'vehicle') { play(t === 'shot' ? 'hit_metal' : 'crash_light', { pos: q }); return; } if (t === 'vehicle') { play('punch', { pos: q }); play('crash_light', { pos: q, vol: 0.6 }); return; } if (t === 'fall') { play('body_fall', { pos: q }); return; } play(HITS[w] || ((hit.force || 0) > 6 ? 'kick' : 'punch'), { pos: q, vol: clamp(0.6 + (hit.dmg || 10) / 50, 0.6, 1.2) }); if (HITS[w]) play('punch', { pos: q, vol: 0.5 }); });
    ev.on('actor:down', ({ actor }) => { if (!actor) return; play('body_fall', { pos: actor.pos }); if (actor.kind !== 'vehicle' && actor.kind !== 'prop') play('dizzy', { pos: actor.pos, vol: 0.5 }); });
    ev.on('player:hurt', ({ dmg }) => { if (dmg > 4) say(['いてっ', 'なにすんだい', 'おやおや'][rng.int(0, 2)], 'ウメ', { pos: P()?.pos }); });
    ev.on('player:ko', () => { playJingle('j_ko'); }); ev.on('player:arrested', () => { play('whistle'); playJingle('j_ko'); });
    ev.on('player:enterVehicle', ({ v }) => { if (!v) return; const st = v.def?.style; if (st === 'car' && !/senior/.test(v.type)) play('car_door', { pos: v.actor?.pos }); if (st !== 'horse' && v.type !== 'bicycle') play(/senior/.test(v.type) ? 'ui_ok' : 'engine_start', { pos: v.actor?.pos, vol: 0.8 }); radioOn = st === 'car' && !/senior|tractor|bulldozer/.test(v.type); if (radioOn && station === null && api._firstRadio !== true) { api._firstRadio = true; station = RADIO[0].id; } if (radioOn && station) { play('radio_tune', { vol: 0.6 }); ev.emit('radio', { station, info: api.stationInfo }); talkT = 6; } });
    ev.on('player:exitVehicle', ({ v }) => { radioOn = false; if (v?.def?.style === 'car') play('car_door', { pos: v.actor?.pos }); });
    ev.on('vehicle:destroyed', ({ v }) => play('explosion', { pos: near(v?.actor?.pos) }));
    ev.on('prop:break', ({ kind, pos }) => play(BREAK[kind] || resolve(kind) || 'wood_break', { pos: near(pos) }));
    ev.on('wanted', ({ level, prev }) => { if (level > (prev || 0)) play('star_up'); else if (level === 0 && prev > 0) play('star_clear'); });
    ev.on('yen', ({ delta, reason }) => { if (delta > 0 && !['sell', 'mission'].includes(reason)) play('coin'); }); ev.on('collect', () => { playJingle('j_collect'); }); ev.on('mission:start', ({ kind } = {}) => { if (kind !== 'event') playJingle('j_start'); }); ev.on('mission:step', () => play('checkpoint', { vol: 0.8 }));
    ev.on('stunt', ({ value }) => { play('collect', { vol: 0.7 }); void value; });
    ev.on('chime', () => { if (!ctx) return; playJingle('j_chime', bus.pa); const sec = TRACKS.j_chime.bpm ? 24 : 20; api._paAt = game.time.t + sec; });
    ev.on('npc:say', ({ npc, text }) => { if (npc?.actor) say(text, npc.name || '', { kind: npc.archetype || npc.type || npc.kind, pos: npc.actor.pos }); });
    ev.on('state', ({ to }) => { applySettings(); if (to === 'pause' || to === 'title') voice?.stop(); }); ev.on('settings', () => applySettings());
  }
  // ---- 毎ステップ: 足音・ラジオ切替
  function footstep(a, dt, me) {
    let s = steps.get(a.id); if (!s) steps.set(a.id, s = { x: a.pos.x, z: a.pos.z, d: 0, y: a.pos.y, seen: 0 }); s.seen = game.time.frame; const dx = a.pos.x - s.x, dz = a.pos.z - s.z, m = hyp(dx, dz); s.x = a.pos.x; s.z = a.pos.z; if (m > 1.5) { s.d = 0; return; }
    const sp = m / Math.max(dt, 1e-3), vy = Math.abs(a.pos.y - s.y) / Math.max(dt, 1e-3); s.y = a.pos.y; if (sp < 0.35 || vy > 3.2 || a.down) return; s.d += m; const stride = sp < 2 ? 0.52 : sp < 4 ? 0.8 : 1.15; if (s.d < stride) return; s.d = 0;
    const sf = game.world?.isIndoors?.(a.pos) ? 'floor' : game.world?.surfaceAt?.(a.pos.x, a.pos.z) || 'asphalt'; const id = { asphalt: 'step_asphalt', dirt: 'step_dirt', grass: 'step_grass', paddy: 'step_paddy', field: 'step_dirt', water: 'step_water', gravel: 'step_gravel', floor: 'step_floor', rock: 'step_asphalt' }[sf] || 'step_dirt';
    play(id, { own: true, pos: a.pos, vol: (me ? 1 : 0.7) * clamp(0.55 + sp * 0.1, 0.55, 1.3) });
  }
  const isWalker = (a) => a.kind === 'npc' || a.kind === 'police'; const _near = [];
  function tickSim(dt) {
    if (!ctx) return; const p = game.player, me = p?.actor, i = game.input; if (!me?.pos) return;
    if (p.vehicle) { /* 選局は player.js から */ } else if (game.state === 'play' || game.state === 'cutscene') { footstep(me, dt, true); }
    if ((game.time.frame & 1) === 0) { game.actors?.query?.(me.pos.x, me.pos.z, 13, isWalker, _near); for (let k = 0; k < Math.min(5, _near.length); k++) if (!_near[k].inVehicle) footstep(_near[k], dt * 2, false); }
    if (game.time.frame % 600 === 0) for (const [k, s] of steps) if (game.time.frame - s.seen > 300) steps.delete(k);
    if (api._paAt && game.time.t > api._paAt) { api._paAt = 0; const t = '五時になりました。畑のみなさん、道具を持って帰りましょう。人の道具は、返しましょう。'; say(t, '防災無線'); if (game.state === 'play') game.ui?.subtitle?.(t, { who: '防災無線', sec: 7, priority: 1, silent: true }); }
    if (radioOn && station === 'agri' && songId === 'agri') { talkT -= dt; if (talkT <= 0 && !ducked) { const t = AGRI_TALK[talkI++ % AGRI_TALK.length]; talkT = 15; say(t, 'ラジオ'); game.ui?.subtitle?.(t, { who: 'ラジオ', sec: 5.5, priority: 0, silent: true }); } }
  }
  // ---- 毎フレーム: 聞き手・エンジン・環境
  const want2 = new Map(); const setLoop = (id, v, pos = null) => { if (v > 0.015) want2.set(id, [v, pos]); };
  function ambience() {
    want2.clear(); const p = game.player?.actor?.pos || L, sky = game.sky, h = sky?.hour ?? 10, w = sky?.weather || 'clear', ind = game.world?.isIndoors?.(p) ? 0.35 : 1, up = clamp((L.y - (p.y || 0)) / 60, 0, 1), rain = w === 'rain' ? 1 : 0, day = clamp(Math.min(h - 6, 18.4 - h) / 1.5, 0, 1), night = clamp(h > 12 ? (h - 18.3) / 1.2 : (4.8 - h) / 1, 0, 1);
    setLoop('rain', rain * (ind < 1 ? 0.45 : 1)); setLoop('wind', (0.18 + up * 0.8 + (game.player?.vehicle ? 0 : 0.05)) * ind); setLoop('cicada', day * (1 - rain) * 0.5 * ind * (0.7 + 0.3 * Math.sin(game.time.t * 0.13)));
    const wet = paddyNear(p); setLoop('frogs', Math.max(night, rain * 0.35) * (0.25 + 0.75 * wet) * ind); setLoop('crickets', night * (1 - rain) * 0.7 * ind); if (!waterAmb(p, ind)) { const rv = riverNear(p); if (rv) setLoop('river', clamp(1.4 - rv.d / 75, 0, 1) * ind); }
    const v = game.player?.vehicle; if (v) setLoop('wind_rush', clamp(Math.abs(v.speed) / 32 - 0.18, 0, 1) ** 1.2); else setLoop('wind_rush', clamp((-(game.player?.actor?.vel?.y || 0) - 6) / 18, 0, 0.9));
    if (hyp(p.x - 325, p.z - 160) < 130 && h > 9 && h < 17.5) setLoop('crowd', clamp(1.3 - hyp(p.x - 325, p.z - 160) / 110, 0, 1) * 0.8);
    for (const [id, [vol, pos]] of want2) { const l = loops.get(id); if (!l || l.dead) loops.set(id, play(id, { vol, loop: true, pos, fade: 0.8 })); else l.set({ vol, t: 0.5 }); } for (const [id, l] of loops) if (!want2.has(id)) { l.stop(1.2); loops.delete(id); }
    // ときどき鳴く
    if (game.state === 'play' || game.state === 'title' || game.state === 'cutscene') { api._crit = (api._crit ?? 3) - 0.25; if (api._crit <= 0) { api._crit = rng.range(2.5, 8); if (ind === 1 && !rain) { const a = rng.next() * 6.28, d = rng.range(14, 38), q = { x: p.x + Math.sin(a) * d, y: (p.y || 0) + rng.range(4, 9), z: p.z + Math.cos(a) * d }; const id = h > 4.4 && h < 6.2 ? rng.pick(['rooster', 'bird_b', 'bird_b']) : h > 16.6 && h < 19 ? rng.pick(['higurashi', 'higurashi', 'crow']) : day > 0.3 ? rng.pick(['bird_a', 'bird_b', 'bird_b', 'cicada_min', 'crow', 'cow']) : null; if (id) play(id, { pos: q }); } } }
  }
  // 水の音: せせらぎ・瀬と落ち込み・大滝・波。流れの場(water.bin)の各点から距離と激しさで決める
  let wsrc = null; const wpos = { rapids: { x: 0, y: 0, z: 0 }, falls: { x: 0, y: 0, z: 0 } };
  function waterAmb(p, ind) {
    const hy = game.world?.water?.hydro; if (!hy) return false; if (!wsrc) { wsrc = { calm: [], fast: [], fall: [], coast: game.data.world.sea?.coast || [] }; for (const r of hy.rivers) { const m = r.nn >> 1; for (let i = 0; i < r.ns; i += 5) { const k = i * r.nn + m; let t = 0; for (let j = 0; j < r.nn; j++) t = Math.max(t, r.foam[i * r.nn + j] * r.turb[i * r.nn + j] / 65025); (t > 0.35 ? wsrc.fast : wsrc.calm).push([r.x[k], r.y[k], r.z[k], t > 0.35 ? t : 0.5]); } for (const f of r.falls) (f.h > 6 ? wsrc.fall : wsrc.fast).push([f.x, f.bottom, f.z, Math.min(1, 0.4 + f.h * 0.14)]); for (const c of r.chutes || []) wsrc.fast.push([c.x, c.bottom, c.z, Math.min(1, 0.35 + (c.top - c.bottom) * 0.16)]); } }
    const best = (list, ref, out) => { let b = 0; for (const q of list) { const d = Math.sqrt((q[0] - p.x) ** 2 + (q[2] - p.z) ** 2 + (q[1] - (p.y || 0)) ** 2), v = q[3] / (1 + (d / ref) ** 2); if (v > b) { b = v; if (out) { out.x = q[0]; out.y = q[1]; out.z = q[2]; } } } return b; };
    setLoop('river', clamp(best(wsrc.calm, 15) * 1.7, 0, 0.8) * ind); setLoop('rapids', clamp(best(wsrc.fast, 17, wpos.rapids) * 1.5, 0, 1) * ind); setLoop('falls', clamp(best(wsrc.fall, 42, wpos.falls) * 1.3, 0, 1) * ind);
    let cd = 1e9; for (const q of wsrc.coast) { const d = (q[0] - p.x) ** 2 + (q[1] - p.z) ** 2; if (d < cd) cd = d; } setLoop('waves', clamp(1.25 / (1 + (Math.sqrt(cd) / 62) ** 2) - 0.05, 0, 1) * ind); return true;
  }
  function riverNear(p) { const R = game.data.pois?.river?.points; if (!R) return null; let bd = 1e9; for (let i = 0; i < R.length - 1; i++) { const [ax, az] = R[i], [bx, bz] = R[i + 1], dx = bx - ax, dz = bz - az, t = clamp(((p.x - ax) * dx + (p.z - az) * dz) / (dx * dx + dz * dz), 0, 1), d = hyp(p.x - ax - dx * t, p.z - az - dz * t); if (d < bd) bd = d; } return { d: bd }; }
  let padC = 0; function paddyNear(p) { let n = 0; for (let k = 0; k < 6; k++) { const a = k * 1.05; if (game.world?.surfaceAt?.(p.x + Math.sin(a) * 22, p.z + Math.cos(a) * 22) === 'paddy') n++; } padC += (Math.min(1, n / 2) - padC) * 0.3; return padC; }
  const _vs = [];
  function vehiclesAudio() {
    const list = game.vehicles?.list || []; _vs.length = 0; const mine = game.player?.vehicle; for (const v of list) { if (!v?.actor || v.wreck || (!v.driver && v !== mine) || v.type === 'horse') continue; const d = hyp(v.actor.pos.x - L.x, v.actor.pos.z - L.z); if (d < 75 || v === mine) { v._ad = v === mine ? 0 : d; _vs.push(v); } }
    _vs.sort((a, b) => a._ad - b._ad); if (_vs.length > 6) _vs.length = 6;
    for (const v of _vs) {
      const e = ENG[v.type] || ENG.sedan; let r = engines.get(v); if (!r) { r = { h: play(e[0], { loop: true, pos: v === mine ? null : v.actor.pos, vol: 0 }), rpm: e[1], gear: 0, mine: v === mine, sk: null, roll: null }; engines.set(v, r); }
      if (r.mine !== (v === mine)) { r.h.stop(0.1); r.sk?.stop(); r.roll?.stop(); engines.delete(v); continue; }
      const sp = Math.abs(v.speed || 0), top = (v.def?.topSpeed || 60) / 3.6, th = v === mine ? Math.abs(v.controls?.throttle || 0) : 0.4, x = clamp(sp / top, 0, 1.3); let rr;
      if (e[3]) { const gs = e[3], w = top / gs, up2 = clamp(Math.floor(sp / w * 1.02), 0, gs - 1); if (up2 !== r.gear) r.gear = up2; const f = (sp - r.gear * w) / w; rr = e[1] + (e[2] - e[1]) * clamp((r.gear ? 0.42 : 0.12) + f * 0.55 + th * 0.12, 0, 1); } else rr = e[1] + (e[2] - e[1]) * clamp(x + th * 0.1, 0, 1.2);
      r.rpm += (rr - r.rpm) * 0.16; let vol = (v === mine ? 0.72 : 0.9) * (0.5 + 0.35 * th + 0.3 * x); if (v.type === 'bicycle') vol = sp > 0.6 ? 0.9 : 0; if (/senior/.test(v.type)) vol = sp > 0.15 || th ? 0.4 + x * 0.6 : 0; if (v.boosting) { vol *= 1.25; r.rpm *= 1.02; } if (v.flooded || v.burnT === -1) vol = 0; r.h.set({ vol, pitch: r.rpm });
      // すべり音
      const vel = v.actor.vel, hd = v.heading || 0, lat = Math.abs(vel.x * Math.cos(hd) - vel.z * Math.sin(hd)), grounded = (v.rig?.grounded ?? 4) > 0, sl = grounded && v.type !== 'bicycle' ? clamp((lat - 2.4) / 5, 0, 1) + (v.controls?.handbrake && sp > 4 ? 0.35 : 0) : 0;
      if (sl > 0.05) { const sf = game.world?.surfaceAt?.(v.actor.pos.x, v.actor.pos.z) || 'asphalt', id = sf === 'asphalt' || sf === 'floor' ? 'skid' : 'skid_dirt'; if (r.sk && r.sk.id !== id) { r.sk.stop(); r.sk = null; } r.sk ||= play(id, { loop: true, pos: v.actor.pos, vol: 0 }); r.sk.set({ vol: clamp(sl, 0, 1), pitch: 0.85 + clamp(sp / 40, 0, 0.35) }); } else if (r.sk) { r.sk.stop(0.12); r.sk = null; }
      if (v === mine) { r.roll ||= play('roll_road', { loop: true, vol: 0 }); r.roll.set({ vol: grounded ? clamp(sp / 24, 0, 1) : 0, pitch: 0.7 + clamp(sp / 40, 0, 0.7) }); }
      r.f = frameN;
    }
    for (const [v, r] of engines) if (r.f !== frameN) { r.h.stop(0.25); r.sk?.stop(); r.roll?.stop(); engines.delete(v); }
    // 馬・列車・踏切・ヘリ
    const hs = mine?.type === 'horse' && Math.abs(mine.speed) > 1.5 ? mine : null; one('gallop', hs ? clamp(0.4 + Math.abs(hs.speed) / 18, 0, 1.2) : 0, hs?.actor.pos, hs ? 0.6 + Math.abs(hs.speed) / 26 : 1);
    const T = game.traffic?.train || game.world?.train, tp = T?.pos || T?.position || T?.object?.position; const run = tp && (T.active ?? true) && Math.abs(T.speed ?? 1) > 0.2; one('train', run ? 1 : 0, tp, run ? 0.6 + 0.5 * clamp(Math.abs(T.speed ?? 14) / 16, 0, 1.2) : 1); const C = game.traffic?.crossing || T?.crossing; const con = C?.active ?? C?.closed ?? T?.crossingActive; one('crossing', con ? 1 : 0, C?.pos || CROSS);
  }
  const CROSS = { x: 74, y: 2, z: 263 }, singles = new Map(); const one = (id, vol, pos, pitch = 1) => { let l = singles.get(id); if (vol > 0 && pos) { if (!l || l.dead) singles.set(id, l = play(id, { loop: true, vol, pos })); l.set({ vol, pitch }); } else if (l) { l.stop(0.25); singles.delete(id); } };
  function frame(alpha, dt) {
    if (!ctx) { if (warmList.length) warm(5); return; } if (ctx.state !== 'running' && !api.offline) return; frameN++;
    const c = game.camera, e = c.matrixWorld.elements, l = ctx.listener; L.x = e[12]; L.y = e[13]; L.z = e[14]; if (l.positionX) { l.positionX.value = L.x; l.positionY.value = L.y; l.positionZ.value = L.z; l.forwardX.value = -e[8]; l.forwardY.value = -e[9]; l.forwardZ.value = -e[10]; l.upX.value = e[4]; l.upY.value = e[5]; l.upZ.value = e[6]; } else { l.setPosition(L.x, L.y, L.z); l.setOrientation(-e[8], -e[9], -e[10], e[4], e[5], e[6]); }
    for (const h of active) if (h.pan && h.pos) place(h.pan, h.pos); if (warmList.length) warm(2.5);
    if (api._mumEnd && ctx.currentTime > api._mumEnd) { api._mumEnd = 0; ducked = 0; }
    driveMusic(); if (game.state !== 'pause' && game.state !== 'menu') { vehiclesAudio(); if (frameN % 15 === 1) ambience(); } void dt;
  }
  function warm(ms) { const t = performance.now(); while (warmList.length && performance.now() - t < ms) { const [id, v] = warmList.shift(); if (ctx) { if (!buffers.has(id + '#' + v)) buffer(id, v); } else if (!isRendered(id, v)) render(id, v, rngFor); } }
  api.hornFor = (type) => HORN[type] || 'horn_car';
  return api;
};

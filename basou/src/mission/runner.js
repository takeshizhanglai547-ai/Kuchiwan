// 1つの任務（または街の出来事・寄り道）を進める。JSONの steps を順に実行する。
import { HANDLERS } from './steps.js';
import { Cutscene } from './cutscene.js';
import { Autopilot } from './autopilot.js';
import { phantomActor, makeProp } from './phantom.js';
import { resolvePos, playerPos, plain, roadPath, isPlayer, hyp, groundY } from './util.js';
const arr = (x) => (Array.isArray(x) ? x : x == null ? [] : [x]);
const GONE = Symbol('gone');
let uid = 1;

export class Runner {
  constructor(game, def, { quiet = false, onPass, onFail } = {}) {
    this.game = game; this.def = def; this.quiet = quiet; this.onPass = onPass; this.onFail = onFail; this.cut = new Cutscene(game); this.steps = def.steps;
    this.token = {}; this.i = -1; this.t0 = 0; this.flags = {}; this.result = {}; this.ents = new Map(); this.marks = new Set(); this.checkpoint = { i: 0, pos: null }; this.state = 'idle'; this.sayQ = []; this.sayT = 0; this.bonus = {};
    this.off = [game.events.on('actor:down', (e) => this._down(e)), game.events.on('player:hurt', () => { this.result.hurt = true; }), game.events.on('wanted', (e) => { if (e?.level) this.result.wanted = Math.max(this.result.wanted || 0, e.level); }), game.events.on('vehicle:destroyed', (e) => { for (const l of this.ents.values()) for (const x of l) if (x.obj === e?.v) { if (x.spec.driver) x.beaten = true; x.wrecked = true; } })];
  }
  get auto() { return this.game.missions?.autoChoice; }
  ppos() { return playerPos(this.game); }
  pos(spec) { return resolvePos(this.game, spec, this.ents) || resolvePos(this.game, 'player'); }
  prop(model, q, scale) { return makeProp(this.game, model, q, { scale }); }
  // ---- 進行
  start(from = 0, { flags = null, intro = true, pos = null } = {}) {
    this.state = 'running'; if (flags) Object.assign(this.flags, flags); this.replaying = true;
    const spent = new Set(), later = new Set(); this.steps.forEach((s, k) => { for (const t of [...arr(s.ent), ...arr(s.vehicle)]) (k < from && ['defeat', 'chase', 'destroy', 'defend'].includes(s.type) ? spent : k >= from ? later : spent).add(t); });
    this.skipTag = (t) => this.replaying && spent.has(t) && !later.has(t) && t !== this.def.outroStage?.ent;
    for (const e of arr(this.def.cast)) this.spawn(e);
    for (let k = 0; k < from; k++) { const s = this.steps[k], H = HANDLERS[s.type]; if (H?.instant && this._cond(s) && s.type !== 'place') H.enter(this, s, {}); }
    this.replaying = false; this.checkpoint = { i: from, pos, flags: { ...this.flags } };
    const begin = () => { if (this.state === 'running') this._go(from); };
    if (intro && from === 0 && this.def.intro?.length) { const c0 = arr(this.def.cast)[0]; if (this.def.stage) this.place(this.def.stage); else if (!this.quiet && c0) this.place({ ent: c0.tag, front: 1.9, turn: Math.PI }); if (this.quiet) { this.say(this.def.intro); begin(); } else { this.ensureCast(this.def.intro); this.introing = true; this.cut.play(this.def.intro, { ents: this.ents, onDone: () => { this.introing = false; begin(); } }); } } else begin();
  }
  _cond(s) { if (s.if && !this.flags[s.if]) return false; if (s.unless && this.flags[s.unless]) return false; return true; }
  _go(i) {
    let guard = 0;
    for (;;) {
      if (this.state !== 'running') return; if (++guard > 400) { this.fail('段取りがこんがらがった'); return; }
      const s = this.steps[i]; if (!s) { this.i = i; this._pass(); return; }
      if (!this._cond(s)) { i++; continue; }
      this.i = i; this.s = s; this.st = { t: 0 }; this.onceSet = new Set(); this.jump = null; const H = HANDLERS[s.type]; if (!H) { console.warn('[missions] 未知の手順', s.type); i++; continue; }
      if (!this.quiet) this.game.events.emit('mission:step', { id: this.def.id, i, type: s.type, text: plain(s.text) });
      if (!H.instant) {
        if (s.checkpoint !== false && s.type !== 'say' && s.type !== 'cutscene' && s.type !== 'wait') { const p = this.ppos(); this.checkpoint = { i, pos: s.at0 ? this.pos(s.at0) : p ? { x: p.x, y: p.y, z: p.z, heading: this.game.player?.heading ?? this.game.player?.actor?.heading ?? 0 } : null, flags: { ...this.flags }, wanted: this.game.wanted?.level || 0 }; }
        if (s.text !== undefined) this.objective(s.text); if (s.help) this.game.ui?.help?.(this.helpText(s), 6);
      }
      H.enter?.(this, s, this.st); if (this.state !== 'running') return;
      if (s.say && s.type !== 'say') this.say(s.say);
      if (H.instant) { i++; continue; } return;
    }
  }
  helpText(s) { return (this.game.isTouch && s.helpTouch) || s.help; }
  _exitStep() { if (this.s && this.st && !this.st.left) { this.st.left = true; try { HANDLERS[this.s.type]?.exit?.(this, this.s, this.st); } catch (e) { console.warn('[missions] exit', e); } } this.busy = false; if (this.s?.detect) this.game.ui?.progressBar?.('detect', '', null); }
  next() { this._exitStep(); let i = this.i + 1; if (this.jump) { const k = this.steps.findIndex((x) => x.id === this.jump); if (k >= 0) i = k; } this._go(i); }
  update(dt) {
    if (this.state !== 'running') return; this.t0 += dt; this.cut.update(dt); this.cut.applyCamera(); this._ents(dt); this._sayTick(dt);
    if (this.state !== 'running' || this.introing || this.i < 0 || !this.s) return;
    const s = this.s, st = this.st, H = HANDLERS[s.type]; if (!H || H.instant) return; st.t += dt;
    if (this.timer && !this.cut.active) { this.timer.left -= dt; this.game.ui?.timer?.(Math.max(0, this.timer.left)); if (this.timer.left <= 0) { this.fail(this.timer.reason); return; } }
    if (s.limit && !['race', 'steal'].includes(s.type) && !HANDLERS[s.type].mini && !this.cut.active) { this.game.ui?.timer?.(Math.max(0, s.limit - st.t)); if (st.t > s.limit) { this.fail(s.limitText || '時間切れ'); return; } }
    if (!this._fails(s)) return; if (s.detect) this._detect(s, st, dt); if (this.state !== 'running') return;
    if (s.avoid && !st.avoided) for (const a of s.avoid) { const p = this.ppos(), q = this.pos(a); if (p && hyp(p.x, p.z, q.x, q.z) < a.r) { st.avoided = true; if (a.say) this.say(a.say); if (a.fail) { this.fail(a.fail); return; } if (a.wanted && (this.game.wanted?.level || 0) < a.wanted) this.game.wanted?.set?.(a.wanted); } }
    if (H.update && H.update(this, s, st, dt) && this.state === 'running' && this.s === s) { if (s.limit) this.game.ui?.timer?.(null); this.next(); }
  }
  _fails(s) {
    for (const f of s._fl ??= [...arr(this.def.failOn), ...arr(s.failOn)]) {
      const [k, tag] = f.split(':'); const e = tag && this.ent(tag);
      if (k === 'npcDown' && e?.beaten) { this.fail(`${e.name || '相手'}が気絶した`); return false; }
      if (k === 'vehicleDestroyed' && e && (e.wrecked || e.obj?.hp <= 0)) { this.fail(`${e.name || '乗り物'}が壊れた`); return false; }
      if (k === 'wanted' && (this.game.wanted?.level || 0) >= +(tag || 1)) { this.fail('騒ぎになってしまった'); return false; }
    } return true;
  }
  /** 見張りの視界。detect:{ents:[tag],r,fov(度),sec,wanted|fail} */
  _detect(s, st, dt) {
    const D = s.detect, p = this.ppos(); if (!p) return; let see = 0; const low = this.game.player?.crouching ? 0.5 : 1, dis = this.game.economy?.hasPerk?.('disguise') ? 0.75 : 1;
    for (const t of arr(D.ents)) for (const e of this.all(t)) { if (!e.actor || e.beaten || e.actor.down) continue; const q = e.actor.pos, d = hyp(p.x, p.z, q.x, q.z), R = (D.r || 14) * low * dis; if (d > R) continue; const h = e.actor.heading ?? 0, c = d < 1 ? 1 : ((p.x - q.x) * Math.sin(h) + (p.z - q.z) * Math.cos(h)) / d; if (c > Math.cos((D.fov || 100) * Math.PI / 360) || d < 1.6) see = Math.max(see, 1.4 - d / R); }
    st.det = Math.max(0, Math.min(1, (st.det || 0) + (see > 0 ? dt * see / (D.sec || 1.6) : -dt * 0.35))); this.game.ui?.progressBar?.('detect', '気配', st.det > 0.02 ? st.det : null);
    if (st.det >= 1 && !st.found) { if (D.fail) { this.fail(D.fail); return; } st.found = true; this.say(D.say || [{ who: this.ent(arr(D.ents)[0])?.name, text: '[[おい、誰だ]]。' }]); for (const t of arr(D.ents)) for (const e of this.all(t)) this.behave(e, 'attack'); if (D.wanted) this.game.wanted?.set?.(Math.max(D.wanted, this.game.wanted?.level || 0)); }
  }
  fail(reason) { if (this.state !== 'running' || this.outroing) return; this.state = 'failed'; this.reason = reason; this._exitStep(); this.cut.end(true); this.onFail?.(plain(reason)); }
  _pass() {
    this.state = 'outro'; this.timer = null; this.game.ui?.timer?.(null); this.objective(null);
    const done = () => { this.state = 'done'; this.cleanup(); this.onPass?.(this.result); };
    if (this.def.outro?.length && !this.quiet) { if (this.def.outroStage) this.place(this.def.outroStage); this.ensureCast(this.def.outro); this.state = 'running'; this.s = null; this.introing = this.outroing = true; this.cut.play(this.def.outro, { ents: this.ents, onDone: done }); } else { if (this.def.outro?.length) this.game.ui?.subtitle?.(this.def.outro.at(-1).text, { who: this.def.outro.at(-1).who, sec: 4 }); done(); }
  }
  // ---- 表示
  objective(t) { this.text = t; this.sub = ''; this._obj(); }
  _obj() { if (this.quiet && !this.text) return; this.game.ui?.objective?.(this.text ? this.text + (this.sub ? `　${this.sub}` : '') : null); }
  count(a, b, unit = '') { this.sub = a == null ? '' : b == null ? `${a}${unit}` : unit === '円' ? `${a.toLocaleString('ja-JP')} / ${b.toLocaleString('ja-JP')}円` : `${a}/${b}${unit}`; this._obj(); }
  mark(id, q, o = {}) { const k = `m_${this.quiet ? 'e' : 's'}_${id}`; if (!q) { if (this.marks.delete(k)) this.game.ui?.marker?.(k, null); return; } this.marks.add(k); const m = (this.mk ??= {})[k] ??= {}; const y = q.y ?? groundY(this.game, q.x, q.z); if (m.x === q.x && m.z === q.z && m.label === (o.label || '') && m.on) return; m.x = q.x; m.y = y; m.z = q.z; m.color = o.color || '#ffb01f'; m.icon = o.icon || 'goal'; m.label = o.label || ''; m.on = true; this.game.ui?.marker?.(k, m); }
  /** 遠いときだけ道順を出す。2秒ごとに引き直す */
  guide(q) {
    const p = this.ppos(); if (!q || !p || hyp(p.x, p.z, q.x, q.z) < 45) { if (this.routed) { this.routed = false; this.game.ui?.route?.(null); } this.gq = null; return; }
    if (this.gq && this.t0 - this.gt < 2 && hyp(this.gq.x, this.gq.z, q.x, q.z) < 12) return; this.gq = { x: q.x, z: q.z }; this.gt = this.t0; this.routed = true; this.game.ui?.route?.(roadPath(this.game, p.x, p.z, q.x, q.z));
  }
  once(k, f) { if (!this.onceSet.has(k)) { this.onceSet.add(k); f(); } }
  say(lines) { for (const l of arr(lines)) if (l) this.sayQ.push(typeof l === 'string' ? { text: l } : l); }
  _sayTick(dt) { if (this.cut.active) return; this.sayT -= dt; if (this.sayT > 0 || !this.sayQ.length) return; const l = this.sayQ.shift(); const sec = l.sec || Math.min(6, 1.2 + plain(l.text).length * 0.1); this.sayT = sec + 0.15; this.game.ui?.subtitle?.(l.text, { who: l.who || '', sec, priority: 5 }); this.game.audio?.voice?.(l.text, l.who || ''); const a = this.cut.who.call({ game: this.game, ents: this.ents }, l.who); if (a && a !== this.game.player?.actor) { a.owner?.character?.setTalking?.(true); this.talker && this.talker !== a && this.talker.owner?.character?.setTalking?.(false); this.talker = a; } }
  play(lines, done) { this.cut.play(lines, { ents: this.ents, onDone: done }); }
  place(spec) { const q = this.pos(spec), g = this.game, p = g.player; if (!p) return; if (p.vehicle) { try { p.vehicle.exit?.(p.actor, { silent: true }); } catch { /* 次へ */ } }
    for (const v of g.vehicles?.list || []) { const d = v.def?.dims, w = d ? Math.max(d[0], d[2]) / 2 + 0.9 : 0; if (d && !v.driver && v.teleport && hyp(v.actor.pos.x, v.actor.pos.z, q.x, q.z) < w) { const a = q.heading || 0, k = w + 3; v.teleport(q.x + Math.cos(a) * k, q.z - Math.sin(a) * k); } }   // 立ち位置に車が残っていたら脇へどける
    p.teleport?.(q.x, q.z, q.heading); if (!p.teleport && p.actor) { p.actor.pos.set(q.x, q.y, q.z); } g.cam?.snap?.(); }
  // ---- 登場物
  all(tag) { return this.ents.get(tag) || []; }
  ent(tag, i = 0) { return this.all(tag)[i] || null; }
  _push(tag, e) { e.id = uid++; e.tag = tag; if (!this.ents.has(tag)) this.ents.set(tag, []); this.ents.get(tag).push(e); return e; }
  spawn(d) {
    if (this.skipTag?.(d.tag)) return null; const n = d.n || 1; let last = null;
    for (let k = 0; k < n; k++) { const q = { ...this.pos(d.at) }; if (n > 1) { const a = (k / n) * Math.PI * 2 + 0.4, R = d.spread ?? 2.5; q.x += Math.sin(a) * R; q.z += Math.cos(a) * R; q.y = groundY(this.game, q.x, q.z); } last = this._spawnOne(d, q, k); }
    return last;
  }
  _spawnOne(d, q, k) {
    const g = this.game, e = { spec: d, kind: 'npc', name: d.name || '', actor: null, obj: null, hist: q }; const name = Array.isArray(d.names) ? d.names[k % d.names.length] : d.name || '';
    e.name = name;
    if (d.villager) { const v = g.data.npcs?.villagers?.find?.((x) => x.id === d.villager) || (d.villager === 'kiyo' ? g.data.npcs?.kiyo : null); e.name = name || v?.name || ''; d = { npc: v?.archetype || 'jiji', seed: v?.seed, ...d }; }
    if (d.vehicle) {
      e.kind = 'vehicle'; e.name = name || g.data.vehicles?.[d.vehicle]?.name || '';
      const own = d.own && g.vehicles?.list?.find?.((v) => v.owned && /senior/.test(v.type) && v.teleport && !(v.hp <= 0) && !v.driver); if (own) { own.teleport(q.x, q.z, q.heading); e.obj = own; }
      else e.obj = g.vehicles?.spawn?.(d.vehicle, { x: q.x, z: q.z, heading: q.heading, color: d.color, locked: !!d.locked, persistent: true }) || null; e.actor = e.obj?.actor || null;
      if (!e.obj) { const ph = phantomActor(g, { kind: 'vehicle', name: e.name, pos: q, heading: q.heading, radius: 1, height: 1.5, color: 0xc9c9c4 }); e.obj = ph; e.actor = ph.actor; e.phantom = true; }
      else { e.obj.mission = this.def.id; if (d.own) e.obj.owned = true; if (!d.driver && !d.locked) e.obj.free = true; if (d.hp) { try { e.obj.hp = d.hp; } catch { /* - */ } if (e.actor) { e.actor.hp = d.hp; e.actor.maxHp = Math.max(d.hp, e.actor.maxHp || 0); } } if (d.driver) this._driver(e, d, q); if (d.route || d.hunt) this.drive(e, d); }
    } else if (d.prop) {
      e.kind = 'prop'; e.obj = this.prop(d.prop, q, d.scale); if (d.hp) { const ph = phantomActor(g, { kind: 'prop', name: e.name, pos: q, hp: d.hp, radius: d.radius || 0.8, height: d.height || 1.2, object: e.obj.object }); e.actor = ph.actor; ph.onDown = () => this._wreck(e); e.ph = ph; }
      else e.actor = null;
    } else if (d.animal) { e.kind = 'animal'; e.obj = g.animals?.spawn?.(d.animal, { x: q.x, z: q.z, heading: q.heading, name, persistent: true, aggressive: d.behavior === 'attack', hp: d.hp }) || phantomActor(g, { kind: 'animal', name, pos: q, hp: d.hp || 60, color: 0x4a3626, height: 0.9 }); e.actor = e.obj.actor || e.obj; if (d.hp && e.actor) { e.actor.hp = d.hp; e.actor.maxHp = d.hp; } }
    else {
      const old = d.villager && g.npcs?.list?.find?.((x) => x.name === e.name);
      if (old?.down && !old.mission && old !== g.npcs.kiyo) g.npcs.despawn?.(old);
      if (old && !old.down && !old.mission) { e.obj = old; e.borrowed = true; const o = old.actor.pos; if (hyp(o.x, o.z, q.x, q.z) > 2) { if (old.teleport) old.teleport(q.x, q.z, q.heading); else { g.npcs.despawn?.(old); e.obj = null; e.borrowed = false; } } }
      if (!e.obj) e.obj = g.npcs?.spawn?.(d.npc || 'jiji', { x: q.x, z: q.z, heading: q.heading, name: e.name, seed: d.seed ?? uid * 7, behavior: d.behavior === 'attack' ? 'idle' : d.behavior || 'idle', persistent: true, villager: d.villager }) || phantomActor(g, { name: e.name, pos: q, heading: q.heading, hp: d.hp || 60 });
      if (d.villager && !e.borrowed && !e.obj.phantom) { const so = g.npcs?.souls?.find?.((x) => x.v?.id === d.villager); if (so && !so.npc) { so.npc = e.obj; e.obj.soul = so; } }
      e.actor = e.obj.actor; e.phantom = !!e.obj.phantom; if (e.obj) e.obj.mission = this.def.id;
      if (d.hp && e.actor) { e.actor.hp = d.hp; e.actor.maxHp = d.hp; } if (d.weapon) { if (e.obj.setWeapon) e.obj.setWeapon(d.weapon); else e.obj.weapon = d.weapon; } if (d.scale) e.obj.character?.root?.scale?.setScalar?.(d.scale);
      if (d.behavior || d.anim) this.behave(e, d.behavior || 'idle', d.anim ? { ...d, act: d.anim, heading: q.heading } : d);
    }
    if (d.hint && e.actor) this.mark('h_' + d.tag, e.actor.pos, { icon: d.hint, label: e.name });
    return this._push(d.tag || '_', e);
  }
  _driver(e, d, q) {
    const g = this.game, n = g.npcs?.spawn?.(d.driver, { x: q.x + 1.5, z: q.z, heading: q.heading, name: d.driverName || '', seed: uid * 5, behavior: 'script', persistent: true, vehicle: e.obj }); if (!n) return; e.drv = n; n.mission = this.def.id;
    try { if (n.enterVehicle && n.vehicle !== e.obj) n.enterVehicle(e.obj); if (!e.obj.driver) e.obj.enter?.(n.actor || n, 0); } catch (x) { console.warn('[missions] driver', x.message); }
  }
  /** route: 位置指定の列（道なりにつなぐ） / hunt: 'player' か ent */
  drive(e, d) {
    let path = null; if (d.route) { path = []; let a = e.actor.pos; for (const w of d.route) { const b = this.pos(w); if (w.straight) path.push(b); else path.push(...roadPath(this.game, a.x, a.z, b.x, b.z).slice(path.length ? 1 : 0), b); a = b; } }
    const hunt = d.hunt ? () => (d.hunt === 'player' ? this.ppos() : this.ent(d.hunt)?.actor?.pos) : null;
    e.auto = new Autopilot(this.game, e.obj, path, { speed: d.speed || 7, loop: !!d.loop, target: hunt, lookahead: d.lookahead || 7, rubber: d.rubber ? () => { const p = this.ppos(), q = e.actor.pos; return p ? Math.max(0.45, Math.min(1.25, 1.35 - hyp(p.x, p.z, q.x, q.z) / d.rubber)) : 1; } : null });
  }
  /** 会話に出る人がそばにいなければ連れてくる（off:true の台詞は画面外の声） */
  ensureCast(lines) {
    const p = this.ppos(); if (!p) return; let k = 0; const seen = new Set();
    for (const l of lines || []) { if (!l.who || l.who === 'ウメ' || l.off || seen.has(l.who)) continue; seen.add(l.who); const a = this.cut.who.call({ game: this.game, ents: this.ents }, l.who); if (a && !a.down && hyp(a.pos.x, a.pos.z, p.x, p.z) < 9) continue;
      if (a?.down) for (const [t, es] of this.ents) { const e = es.find((x) => x.actor === a); if (e) { this.release(e); this.ents.set(t, es.filter((x) => x !== e)); } }   // 寝ている本人と立っている本人が並ばないように
      const v = this.game.data.npcs?.villagers?.find?.((x) => x.name === l.who) || (l.who === 'キヨ' ? this.game.data.npcs?.kiyo : null); const side = [0, 1.4, -1.4, 2.6][k % 4]; k++;
      this.spawn({ tag: '_cast', villager: v?.id, npc: v?.archetype || 'oyaji', name: l.who, at: { player: true, front: 2 + Math.abs(side) * 0.2, side, turn: Math.PI } }); }
  }
  behave(e, b, opts = {}) {
    if (!e?.obj) return; const g = this.game, pl = g.player?.actor;
    if (b === 'leave') { this.release(e); return; }
    if (b === 'attack') { if (e.kind === 'animal' && e.obj.setBehavior == null) { e.obj.aggro = pl; return; } const tgt = opts.target ? this.ent(opts.target)?.actor : pl; e.obj.setBehavior?.('attack', { target: tgt }); return; }
    if (b === 'follow') { if (e.obj.follow) e.obj.follow(opts.target ? this.ent(opts.target)?.actor : pl); else e.obj.setBehavior?.('follow', { target: pl }); return; }
    if (b === 'goto') { const q = this.pos(opts.to); e.obj.goTo?.(q.x, q.z, { run: !!opts.run }); return; }
    if (b === 'drive') { this.drive(e, opts); return; }
    e.obj.setBehavior?.(b, { ...opts, from: pl, target: pl });
  }
  _ents(dt) {
    const g = this.game; if (!this.quiet && (this.miniOn || this.cut.active) && g.player) g.player.invuln = Math.max(g.player.invuln || 0, 0.4);   // 踊っている間と話している間は殴られない
    for (const [, l] of this.ents) for (const e of l) {
      if (e.auto && !e.beaten) e.auto.update(dt);
      if (e.beaten && !e.calm && e.kind === 'npc' && e.actor && !e.actor.down && !this.cut.active) { e.calm = true; this.behave(e, e.spec.villager ? 'idle' : 'flee'); }   // 起き上がっても、もう仕返しはしない
      if (!e.actor || e.beaten) continue;
      const q = e.actor.pos;
      if (e.kind === 'npc' || e.kind === 'animal') {
        const lost = !e.phantom && g.actors?.get && !g.actors.get(e.actor.id) && !e.riding && e.kind === 'npc'; if (q.y < -60 || lost) { e.goneT = (e.goneT || 0) + dt; if (e.goneT > 1.5) this._respawn(e); } else e.goneT = 0;
      } else if (e.kind === 'vehicle' && !e.phantom) { const bad = e.obj.hp <= 0 || e.wrecked || q.y < -40 || (g.vehicles?.list && !g.vehicles.list.includes(e.obj)); if (e.spec.driver && !bad) { const dr = e.obj.driver, me = g.player?.actor; if ((dr && (dr === me || dr === g.player)) || (e.drv && (e.drv.down || e.drv.actor?.down))) { e.beaten = true; e.auto = null; } } if (bad && e.spec.driver) e.beaten = true; const dead = bad || e.obj.flooded || e.obj.broken; if (!dead) e.goneT = 0; if (dead && !e.spec.driver) { e.goneT = (e.goneT || 0) + dt; if (e.goneT > 4 && e.spec.respawn !== false) this._respawn(e); } }
    }
  }
  /** 壊れた・消えた物を代わりの物で補い、詰みを防ぐ */
  _respawn(e) {
    const g = this.game; e.goneT = 0; const l = this.ents.get(e.tag), i = l.indexOf(e); const p = this.ppos(); let q = e.hist;
    if (e.kind === 'vehicle' && p) { const s = g.world?.spawnPointNear?.(p.x, p.z, 8, 26) || g.world?.spawnPointNear?.(p.x, p.z, 26, 70) || g.world?.spawnPointNear?.(p.x, p.z, 70, 220); q = s ? { x: s.x, z: s.z, y: groundY(g, s.x, s.z), heading: s.heading || 0 } : { x: p.x + 5, z: p.z + 3, y: p.y, heading: 0 }; if (e.obj.driver && e.obj.driver === g.player?.actor) e.obj.exit?.(g.player); g.vehicles?.despawn?.(e.obj); g.ui?.toast?.(`代わりの${e.name}が届いた`, 'car'); } else if (e.kind === 'npc') { try { g.npcs?.despawn?.(e.obj); } catch { /* - */ } }
    const n = this._spawnOne(e.spec, q, 0), nl = this.ents.get(e.spec.tag || '_'); nl.splice(nl.indexOf(n), 1); l[i] = n; n.tag = e.tag;
    if (e.kind === 'npc' && this.s?.type === 'defeat') this.behave(n, 'attack'); if (e.kind === 'npc' && this.s?.type === 'escort') this.behave(n, 'follow');
  }
  _down(ev) { for (const l of this.ents.values()) for (const e of l) if (e.actor && e.actor === ev?.actor) { e.beaten = true; if (e.spec.onDown) this.say(e.spec.onDown); } }
  breakEnt(tag, i = 0) { const e = this.ent(tag, i); if (e && !e.beaten) this._wreck(e); }
  _wreck(e) { const g = this.game; e.beaten = true; const q = e.obj?.object?.position || e.actor?.pos; if (q) { g.fx?.burst?.('smoke', q, {}); g.fx?.burst?.('wood', q, {}); } if (e.kind === 'prop') { e.ph?.remove?.(); e.obj?.remove?.(); } else if (e.kind === 'vehicle') { if (e.obj.disable) e.obj.disable(); else e.obj.locked = true; } }
  release(e) { if (!e || e.gone) return; const g = this.game; e.auto = null; if (e.obj) e.obj.mission = null; try { if (e.kind === 'npc') { if (e.borrowed) { if (e.obj === g.npcs?.kiyo) e.obj.follow?.(g.player?.actor, { dist: 2.2 }); else e.obj.setBehavior?.('routine', {}); } else if (e.phantom) e.obj.remove?.(); else g.npcs?.despawn?.(e.obj); } else if (e.kind === 'vehicle') { if (e.phantom) e.obj.remove?.(); else if (e.obj === g.player?.vehicle || e.spec.keep) { e.obj.persistent = !!e.spec.keep; if (!e.spec.keep && g.missions) g.missions.left = e.obj; } else { if (e.drv) g.npcs?.despawn?.(e.drv); g.vehicles?.despawn?.(e.obj); } } else if (e.kind === 'prop') { e.ph?.remove?.(); e.obj?.remove?.(); } else if (e.kind === 'animal') { if (e.obj.remove) e.obj.remove(); else g.animals?.despawn?.(e.obj); } } catch (x) { console.warn('[missions] release', x.message); } e.gone = GONE; }
  despawn(tag) { for (const e of this.all(tag)) this.release(e); this.ents.delete(tag); this.mark('h_' + tag, null); }
  mini(name, opts, cb) { const t = this.token; this.miniOn = name; const A = this.game.activities, ok = A?.play?.(name, { ...opts, runner: this }, (x) => { this.miniOn = null; if (this.token === t && this.state === 'running') cb(x); }); if (!ok) { this.miniOn = null; cb({ win: true, skipped: true }); } }
  stopMini() { if (this.miniOn) { this.miniOn = null; this.game.activities?.stop?.(true); } }
  cleanup() {
    this._exitStep(); this.token = {}; this.cut.end(true); for (const f of this.off) f(); this.off = []; for (const t of [...this.ents.keys()]) this.despawn(t);
    for (const k of this.marks) this.game.ui?.marker?.(k, null); this.marks.clear(); if (this.talker) this.talker.owner?.character?.setTalking?.(false);
    if (this.routed) this.game.ui?.route?.(null); this.game.ui?.timer?.(null); this.text = null; this.game.ui?.objective?.(null); for (const b of ['chase', 'hide', 'defend', 'detect']) this.game.ui?.progressBar?.(b, '', null);
    if (this.game.player && !isPlayer(this.game, null)) this.game.player.setControl?.(true);
  }
}

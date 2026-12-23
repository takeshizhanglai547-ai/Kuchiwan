// 画面のまとめ役。game.ui（契約 §5）。DOM/CSS＋2Dキャンバスだけで描く。
import * as THREE from 'three';
import { svg, WEAPON_ICON } from './icons.js';
import { bakeMap, Minimap } from './map.js';
import { Nav, el, esc, rich, yen } from './nav.js';
import { Touch } from './touch.js';
import { Menus } from './menus.js';
import { MapView } from './mapview.js';
import { Phone } from './phone.js';
import { Wheel } from './wheel.js';
import { DISP } from './display.js';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), hyp = Math.hypot; const _v = new THREE.Vector3();
const KEY = 'basou.settings.v1';
const TOAST_ICON = { star: 'star', warn: 'warn', loot: 'loot', car: 'car', event: 'event', item: 'item' };

export default (game) => {
  const S = game.settings; Object.assign(S, { textSize: S.textSize ?? 1, sfx: S.sfx ?? 0.9, voiceVol: S.voiceVol ?? 1, ambient: S.ambient ?? 0.8, minimapNorth: S.minimapNorth ?? false, vibrate: S.vibrate ?? true });
  if (!game.params.test) { try { const o = JSON.parse(localStorage.getItem(KEY) || '{}'); for (const k in o) if (k in S && typeof o[k] === typeof S[k]) S[k] = o[k]; if (game.params.quality) S.quality = game.params.quality; } catch { /* 初回 */ } }
  const root = document.getElementById('ui'); let R = {}, mini = null, touch = null, subT = 0, subPri = -1, helpT = 0, wpnT = 0, bigT = 0, cardT = 0, stationT = 0, hudT = 1, last = {}, marks = new Map(), ring = null, bubbles = [], routeT = 0, u = 1;
  const ui = {
    name: 'ui', order: 800, DISP, markers: marks, waypoint: null, routePts: null, routeColor: '#ffb01f', base: null, basePx: 2, vehPrompt: null, root, S,
    async init() {
      game.ui = ui; await fonts(); build(); ui.nav = new Nav(game, root); ui.menus = new Menus(game, ui); ui.mapv = new MapView(game, ui); ui.phone = new Phone(game, ui); ui.wheel = new Wheel(game, ui); if (game.isTouch) { root.classList.add('touch'); touch = ui.touch = new Touch(game, ui); R.hud.insertBefore(touch.el, R.hud.firstChild); }
      layout(); ui.basePx = S.quality === 'low' ? 1.5 : 2; ui.base = bakeMap(game, ui.basePx); wire(); ui.applySettings(false);
    },
    reset() { for (const [id] of [...marks]) ui.marker(id, null); ui.objective(null); ui.timer(null); ui.route(null); ui.prompt(null); ui.promptVehicle(null); ui.clearSubtitle(); ui.setWaypoint(null); for (const b of [...R.pbars.children]) b.remove(); R.score.classList.add('hide'); ui.grade(null); R.card.textContent = ''; },
    rebuildMap() { ui.base = bakeMap(game, ui.basePx); }, weaponIcon: (w) => WEAPON_ICON[w] || 'weapon', icon: svg, rich, esc, yen,
    // ---- 文字
    subtitle(text, { who = '', sec = 0, priority = 1, silent = false } = {}) {
      if (!text) { ui.clearSubtitle(); return; } if (subT > 0 && priority < subPri) return; if (!silent) game.audio?.voice?.(text, who); if (!S.subtitles) return;
      const plain = text.replace(/\[\[|\]\]/g, ''); sec = sec || clamp(plain.length * 0.13 + 1, 1.8, 8); subT = sec; subPri = priority; R.sub.classList.toggle('small', plain.length > 34); R.sub.innerHTML = `<span>${who ? `<b class="who edge">${esc(who)}</b>` : ''}${rich(text)}</span>`; R.sub.classList.remove('in'); void 0; requestAnimationFrame(() => R.sub.classList.add('in'));
    },
    clearSubtitle() { subT = 0; subPri = -1; R.sub.textContent = ''; },
    objective(text) { if (text === last.obj) return; last.obj = text; if (!text) { R.objl.classList.add('hide'); return; } const [a, ...b] = text.split('　'); R.objl.innerHTML = rich(a) + (b.length ? `<small>${rich(b.join('　'))}</small>` : ''); R.objl.classList.remove('hide'); if (last.objHead !== a) { last.objHead = a; R.objl.classList.remove('up'); requestAnimationFrame(() => R.objl.classList.add('up')); } },
    help(text, sec = 5) { if (!text || !sec) { helpT = 0; R.help.classList.add('hide'); last.help = null; return; } helpT = sec; if (last.help === text) return; last.help = text; R.help.innerHTML = rich(text); R.help.classList.remove('hide'); },
    toast(text, icon = 'item') { const t = el('div', 'toast', svg(TOAST_ICON[icon] || icon) + `<span>${rich(text)}</span>`); t._t = 3.6; R.toasts.append(t); while (R.toasts.children.length > 4) R.toasts.firstChild.remove(); if (icon === 'warn') game.audio?.play?.('ui_deny'); else game.audio?.play?.('notify'); },
    prompt(key, label) { const s = key ? key + label : null; if (s === last.pr) return; last.pr = s; if (!key) { R.prompt.classList.add('hide'); return; } R.prompt.innerHTML = `<kbd>${padKey(key)}</kbd><span>${rich(label || '')}</span>`; R.prompt.classList.remove('hide'); },
    promptVehicle(label) { if (label === last.pv) return; last.pv = label; ui.vehPrompt = label; if (!label) { R.promptV.classList.add('hide'); return; } R.promptV.innerHTML = `<kbd>${padKey('F')}</kbd><span>${rich(typeof label === 'string' ? label : '乗る')}</span>`; R.promptV.classList.toggle('hide', !!game.isTouch); },
    // ---- 札
    missionTitle(title, sub = '') { card(`<div class="ct">${sub ? `<div class="no edge">${esc(sub)}</div>` : ''}<div class="ti">${esc(title)}</div><div class="ru"></div></div>`, 'title', 3.6); },
    missionPassed(title, reward, stats = []) { ui.clearSubtitle(); const st = Array.isArray(stats) ? stats : Object.entries(stats || {}); band(DISP.passed, `<div class="nm">「${esc(title)}」</div>${reward ? `<div class="rw edge">+${yen(reward)}</div>` : ''}${st.length ? `<dl>${st.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>` : ''}<div class="seal">済</div>`, false, 6.2); for (let i = 0; i < 4; i++) setTimeout(() => game.audio?.play?.('stamp', { vol: 0.5 + i * 0.12 }), 120 + i * 130); },
    missionFailed(reason = '') { ui.clearSubtitle(); band(DISP.failed, `<div class="nm">${rich(reason)}</div>`, true, 3.4); ui.grade('g-ko', 3.4); },
    bigText(text, sec = 0) { const ko = text === '気絶', ar = text === '逮捕', big = ko || ar; if (big) { ui.clearSubtitle(); ui.grade(ko ? 'g-ko' : 'g-arrest', 5); } sec = sec || (big ? 3.8 : 0.95); R.big.innerHTML = `<div class="koc ${ar ? 'arr' : ''} ${big ? '' : 'sm'}">${[...String(text)].map((c, i, A) => `<span style="${A.length > 4 ? `font-size:min(1em,${(88 / A.length).toFixed(1)}vw);` : ''}animation-delay:${i * (big ? 0.28 : 0)}s">${esc(c)}</span>`).join('')}</div>`; bigT = sec; if (big) [...text].forEach((_, i) => setTimeout(() => game.audio?.play?.('stamp'), 170 + i * 280)); },
    grade(cls, sec = 0) { const c = game.canvas; if (!c) return; c.classList.remove('g-ko', 'g-arrest'); if (cls) c.classList.add(cls); ui._grT = cls ? sec : 0; },
    // ---- 印・道案内
    marker(id, m) {
      let e = marks.get(id); if (!m) { if (e) { e.dom.remove(); e.mesh?.removeFromParent(); e.mesh?.material.dispose(); marks.delete(id); } return; }
      if (!e) { e = { dom: el('div', 'mk'), quiet: /^give_/.test(id) }; e.d = el('div', 'd'); e.l = el('div', 'l edge'); e.dom.append(e.d, e.l); R.mks.append(e.dom); marks.set(id, e); }
      const same = e.icon === m.icon && e.color === m.color && e.label === m.label; e.x = m.x; e.y = m.y ?? game.world?.heightAt?.(m.x, m.z) ?? 0; e.z = m.z; if (!same || !e.set) { e.set = true; e.icon = m.icon || 'goal'; e.color = m.color || '#ffb01f'; e.label = m.label || ''; e.d.innerHTML = svg(e.icon); e.d.style.background = e.color; e.l.innerHTML = `<b>${esc(e.label)}</b><small></small>`; e.sm = e.l.lastChild; if (e.mesh) e.mesh.material.color.set(e.color); }
      if (!e.mesh) { e.mesh = new THREE.Mesh(ringGeo(), new THREE.MeshBasicMaterial({ color: e.color, transparent: true, vertexColors: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false })); e.mesh.renderOrder = 5; e.mesh.name = 'ui_marker'; game.scene.add(e.mesh); } e.mesh.position.set(e.x, e.y, e.z);
    },
    route(pts) { ui.missionRoute = pts?.length ? pts : null; ui.routePts = ui.missionRoute || ui.wpRoute || null; ui.routeColor = ui.missionRoute ? '#ffb01f' : '#e86bff'; },
    setWaypoint(p) { ui.waypoint = p ? { x: p.x, z: p.z } : null; ui.wpRoute = null; routeT = 0; if (!p) ui.route(ui.missionRoute); game.events.emit('waypoint', { pos: ui.waypoint }); },
    // ---- 計器
    progressBar(id, label, v) { let b = R.pbars.querySelector(`[data-id="${id}"]`); if (v === null || v === undefined) { b?.remove(); return; } if (!b) { b = el('div', 'pbar edge', '<span></span><i><s></s></i>'); b.dataset.id = id; if (id === 'detect' || id === 'boss') b.classList.add('bad'); R.pbars.append(b); } if (b._l !== label) { b._l = label; b.firstChild.innerHTML = rich(label || ''); } b.lastChild.firstChild.style.transform = `scaleX(${clamp(v, 0, 1).toFixed(3)})`; },
    timer(sec) { if (sec == null) { if (last.tm !== null) { last.tm = null; R.timer.classList.add('hide'); } return; } const hot = sec < 10 && ui._tmp >= sec, m = Math.floor(sec / 60), s = Math.floor(sec % 60), t = (ui._tmp = sec, `${m}:${String(s).padStart(2, '0')}${hot ? '.' + Math.floor(sec * 10 % 10) : ''}`); if (t === last.tm) return; if (last.tm == null) R.timer.classList.remove('hide'); if (hot && Math.floor(sec) !== last.tk && last.tm) { last.tk = Math.floor(sec); game.audio?.play?.('tick'); } last.tm = t; R.timer.textContent = t; R.timer.classList.toggle('hot', hot); },
    /** score([{label,value}…]) または score('点数', 3) / score(null) */
    score(a, b) { if (a == null) { R.score.classList.add('hide'); last.sc = null; return; } const L = Array.isArray(a) ? a.map((q) => (Array.isArray(q) ? { label: q[0], value: q[1] } : q)) : typeof a === 'object' ? Object.entries(a).map(([label, value]) => ({ label, value })) : [{ label: a, value: b }]; const h = L.map((q) => `<div><small>${esc(q.label ?? '')}</small>${esc(q.value ?? '')}</div>`).join(''); if (h !== last.sc) { last.sc = h; R.score.innerHTML = h; R.score.classList.remove('hide'); } },
    fade(to, sec = 0.5) { return new Promise((res) => { const f = R.fade; f.style.transition = `opacity ${sec}s linear`; void f.offsetWidth; f.style.opacity = to; if (game.params.test || sec <= 0) { f.style.transition = 'none'; res(); } else setTimeout(res, sec * 1000 + 20); }); },
    flash() { R.fade.style.transition = 'none'; },
    /** 当たった合図（照準） */
    hitMark() { R.ret.classList.remove('hit'); requestAnimationFrame(() => R.ret.classList.add('hit')); },
    // ---- 菜単
    choice: (t, o, q) => ui.menus.choice(t, o, q), closeChoice: () => ui.menus.closeChoice(), openShop: (id) => ui.menus.shop(id), openMap: () => ui.mapv.open(), openPhone: () => ui.phone.open(), openPause: (tab) => ui.menus.pause(tab), openInventory: () => ui.menus.pause('bag'), openSettings: () => ui.menus.pause('settings'), openWheel: () => ui.wheel.open(true), showTitle: () => ui.menus.title(), photo: () => ui.phone.photo(),
    get busy() { return !!ui.nav?.top; },
    /** 菜単に入る。戻り値の関数で元に戻る */
    enter(state) { const from = game.state; if (from === 'play' || from === 'cutscene') game.setState(state); game.input?.releasePointer?.(); root.classList.add('inmenu'); return (to) => { if (!ui.nav.top) root.classList.remove('inmenu'); if (from === 'play' || from === 'cutscene') { if (game.state === state) game.setState(to || from); } }; },
    applySettings(save = true) { root.style.setProperty('--ts', S.textSize); if (!S.subtitles) ui.clearSubtitle?.(); game.events.emit('settings', S); if (save && !game.params.test) { try { const { quality, autoQuality, volume, music, voice, invertY, sensitivity, shake, subtitles, textSize, sfx, voiceVol, ambient, vibrate } = S; localStorage.setItem(KEY, JSON.stringify({ quality, autoQuality, volume, music, voice, invertY, sensitivity, shake, subtitles, textSize, sfx, voiceVol, ambient, vibrate })); } catch { /* 保存不可 */ } } },
    update: tick, menuUpdate() {}, frame, layout,
  };
  // ---- 部品
  const padKey = (k) => (game.input?.source === 'pad' ? { E: 'X', F: 'Y' }[k] || k : k);
  const card = (h, cls, sec) => { R.card.className = 'card ' + cls; R.card.innerHTML = h; cardT = sec; };
  const band = (big, rest, bad, sec) => card(`<div class="band ${bad ? 'bad' : ''}"><div class="big">${[...big].map((c, i) => `<span style="animation-delay:${0.12 + i * 0.13}s">${c}</span>`).join('')}</div>${rest}</div>`, 'result', sec);
  function ringGeo() { if (ring) return ring; const g = ring = new THREE.CylinderGeometry(1.25, 1.25, 1.3, 32, 3, true); g.translate(0, 0.65, 0); const p = g.attributes.position, c = new Float32Array(p.count * 4); for (let i = 0; i < p.count; i++) { c[i * 4] = c[i * 4 + 1] = c[i * 4 + 2] = 1; c[i * 4 + 3] = [0.6, 0.22, 0.07, 0][Math.round(p.getY(i) / 1.3 * 3)]; } g.setAttribute('color', new THREE.BufferAttribute(c, 4)); g.userData.shared = true; return g; }
  async function fonts() {
    const F = [['font_black', 'BasouBlack', '900'], ['font_bold', 'BasouBold', '700'], ['font_brush', 'BasouBrush', '400']]; await Promise.all(F.map(async ([id, name, w]) => { const b = await game.assets.arrayBuffer(id); if (!b) return; try { const f = new FontFace(name, b, { weight: w }); await f.load(); document.fonts.add(f); if (name !== 'BasouBrush') document.fonts.add(await new FontFace(name, b, { weight: w === '900' ? '700' : '900' }).load()); } catch (e) { console.warn('[ui] font', id, e.message); } }));
    const u8 = await game.assets.arrayBuffer('ui_logo'); if (u8) { ui.logoURL = URL.createObjectURL(new Blob([u8], { type: 'image/webp' })); root.style.setProperty('--logo', `url("${ui.logoURL}")`); }
  }
  function build() {
    root.textContent = ''; const h = R.hud = el('div', 'hud'); const q = (cls, html = '', tag = 'div', x = true) => { const e = el(tag, cls + (x ? ' hudx' : ''), html); h.append(e); return e; };
    R.mks = q(''); R.mks.style.cssText = 'position:absolute;inset:0'; R.vig = q('vig'); q('lb t', '', 'div', false); q('lb b', '', 'div', false);
    R.tr = q('tr', `<div class="yen edge">3,000円</div><div class="stars">${svg('star').repeat(5)}</div><div class="wit">${svg('view')}<span class="edge">目撃されている</span></div><div class="yen-d edge"></div><button class="wpn" tabindex="-1" aria-label="武器を選ぶ"></button>`); R.yen = R.tr.children[0]; R.stars = R.tr.children[1]; R.wit = R.tr.children[2]; R.yend = R.tr.children[3]; R.wpn = R.tr.children[4]; R.wpn.onclick = () => ui.wheel.open(true);
    R.bl = q('bl', `<button class="mm" tabindex="-1" aria-label="地図を開く"><canvas></canvas></button><div class="bars"><div class="bar hp">${svg('heart')}<i><u></u><s></s></i></div><div class="bar st">${svg('run')}<i><s></s></i></div></div>`); R.mm = R.bl.querySelector('.mm'); R.mm.onclick = () => { if (game.state === 'play') ui.openMap(); }; mini = ui.mini = new Minimap(game, ui, R.mm.firstChild); R.hp = R.bl.querySelector('.hp'); R.st = R.bl.querySelector('.st'); [R.hpU, R.hpS] = R.hp.querySelector('i').children; R.stS = R.st.querySelector('s');
    R.icons = q('icons'); for (const [ic, lb, k, fn] of [['friend', '携帯電話', 'P', () => ui.openPhone()], ['bag', '持ち物', 'I', () => ui.openInventory()], ['gear', '小休止・設定', 'Esc', () => ui.openPause()]]) { const b = el('button', 'rb', svg(ic)); b.setAttribute('aria-label', lb); b.title = `${lb}（${k}）`; b.tabIndex = -1; b.onclick = () => { b.blur(); if (game.state === 'play') fn(); }; R.icons.append(b); }
    R.obj = q('obj', '<div class="objl edge hide"></div><div class="helpb hide"></div>'); [R.objl, R.help] = R.obj.children;
    R.topc = q('topc', '<div class="timer edge hide"></div><div class="score hide"></div><div class="pbars" style="display:grid;gap:6px"></div><div class="radio hide"></div>'); [R.timer, R.score, R.pbars, R.radio] = R.topc.children; R.toasts = q('toasts');
    R.spd = q('spd hide', '<canvas></canvas><b class="edge">0</b><span class="edge">km/h</span><small class="edge"></small>'); [R.spdC, R.spdN, , R.spdL] = R.spd.children; R.ret = q('ret', '<i></i><i></i><i></i><i></i><i></i>');
    R.pr = q('pr', '<button class="prompt hide" tabindex="-1"></button><button class="prompt hide" tabindex="-1"></button>'); [R.prompt, R.promptV] = R.pr.children; const tap = (b, a) => { b.addEventListener('pointerdown', (e) => { e.preventDefault(); game.input?.setVirtual(a, 1); }); for (const t of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(t, () => game.input?.setVirtual(a, 0)); }; tap(R.prompt, 'interact'); tap(R.promptV, 'enter');
    R.sub = q('sub edge', '', 'div', false); R.sub.setAttribute('aria-live', 'polite'); R.skip = q('skip', game.isTouch ? '場面を飛ばす' : '場面を飛ばす　Esc', 'button', false); R.skip.classList.remove('hudx'); R.skip.tabIndex = -1; R.skip.onpointerdown = (e) => { e.stopPropagation(); }; R.skip.onclick = () => { game.input?.setVirtual('cancel', 1); setTimeout(() => game.input?.setVirtual('cancel', 0), 120); };
    R.card = el('div', 'card'); R.big = el('div', 'card'); R.fade = el('div', 'fade'); root.append(h, R.card, R.big, R.fade);
  }
  function layout() {
    const w = innerWidth, h = innerHeight, port = h > w * 1.05, t = root.classList.contains('touch'); u = port ? clamp(Math.min(w / 560, h / 900), 0.72, 2.2) : clamp(Math.min(w / 1280, h / 720), 0.72, 3); root.style.setProperty('--u', u + 'px'); root.classList.toggle('port', port); root.classList.toggle('low', !port && h < 520); const mm = t ? clamp(Math.min(w, h) * 0.31, 104, 168) : 184 * u; root.style.setProperty('--mm', mm + 'px'); mini?.resize(mm); const d = Math.min(2, devicePixelRatio || 1); if (R.spdC) { R.spdC.width = 178 * u * d; R.spdC.height = 126 * u * d; } ui.u = u; ui.mapv?.resize?.(); last.kmh = -1;
  }
  function wire() {
    const ev = game.events; ev.on('resize', layout); ev.on('state', ({ to }) => { root.classList.toggle('cine', to === 'cutscene'); R.hud.classList.toggle('off', to === 'title' || to === 'boot' || to === 'pause' || to === 'menu'); if (to !== 'play') { touch?.release('sprint'); touch?.release('aim'); } if (to === 'play' && !ui.nav.top) root.classList.remove('inmenu'); });
    R.hud.classList.toggle('off', game.state !== 'play' && game.state !== 'cutscene'); ev.on('autopause', () => { if (!game.params.test && game.state === 'play' && !ui.wheel.active) ui.openPause(); });
    ev.on('yen', ({ total, delta }) => { if (!delta) return; R.yend.textContent = (delta > 0 ? '+' : '−') + yen(Math.abs(delta)); R.yend.classList.toggle('neg', delta < 0); R.yend.classList.remove('on'); requestAnimationFrame(() => R.yend.classList.add('on')); last.yenTo = total; });
    ev.on('player:weapon', () => { wpnT = 4; last.wp = null; }); ev.on('player:hurt', ({ dmg }) => { ui._vig = Math.min(1, (ui._vig || 0) + (dmg || 5) / 26); if (game.isTouch && S.vibrate) navigator.vibrate?.(clamp(dmg * 3, 15, 90)); }); ev.on('player:respawn', () => ui.grade(null));
    ev.on('actor:hit', ({ hit }) => { if (hit?.from && hit.from === game.player?.actor && (hit.type === 'shot' || game.player?.aiming)) ui.hitMark(); });
    ev.on('radio', ({ info }) => { R.radio.innerHTML = info ? `${svg('radio')}<span>${esc(info.name)}<small>${esc(info.sub)}</small></span>` : `${svg('radio')}<span>ラジオを切った</span>`; R.radio.classList.remove('hide'); stationT = 3.4; }); ev.on('player:exitVehicle', () => { stationT = 0; });
    ev.on('npc:say', ({ npc, text, sec }) => { if (!npc?.actor || !text) return; let b = bubbles.find((q) => q.npc === npc); if (!b) { if (bubbles.length > 5) { bubbles[0].dom.remove(); bubbles.shift(); } b = { npc, dom: el('div', 'bub', '<span class="edge"></span>') }; R.mks.append(b.dom); bubbles.push(b); } b.dom.firstChild.innerHTML = rich(text); b.w = 0; b.t = sec || clamp(text.length * 0.13 + 1.2, 1.8, 6); });
    ev.on('collect', ({ kind, count, total }) => { if (total) ui.toast(`${{ jizo: 'お地蔵さま', kokeshi: 'こけし' }[kind] || '収集品'}　${count} / ${total}`, 'star'); }); ev.on('hour', () => {}); ev.on('stunt', ({ kind, value }) => ui.toast(`${{ jump: '大跳躍', nearmiss: '紙一重', drift: '横すべり', air: '滞空' }[kind] || '離れ業'}${value ? `　${Number(value).toFixed(1)}${kind === 'jump' ? 'm' : ''}` : ''}`, 'star'));
    addEventListener('keydown', (e) => { if (game.state === 'play' && e.code === 'KeyI' && !e.repeat && !ui.nav.top) ui.openInventory(); });
  }
  // ---- 毎ステップ（遊びの時間で減るもの）
  function tick(dt0) {
    const dt = game.timeScale > 0 ? dt0 / game.timeScale : dt0, i = game.input;
    if (subT > 0 && (subT -= dt) <= 0) ui.clearSubtitle(); if (helpT > 0 && (helpT -= dt) <= 0) ui.help(null);
    if (game.state === 'play' && i && !ui.nav.top) { if (i.pressed('pause')) ui.openPause(); else if (i.pressed('map')) ui.openMap(); else if (i.pressed('phone')) ui.openPhone(); else if (i.pressed('weaponWheel') && !game.player?.vehicle) ui.wheel.open(false); }
  }
  // ---- 毎フレーム
  function frame(alpha, dt) {
    dt = clamp(dt, 0, 0.25);   // 最初のrAFは負になることがある
    ui.nav.poll(dt); if (cardT > 0 && (cardT -= dt) <= 0) R.card.textContent = ''; if (bigT > 0 && (bigT -= dt) <= 0) R.big.textContent = ''; if (ui._grT > 0 && (ui._grT -= dt) <= 0) ui.grade(null); if (stationT > 0 && (stationT -= dt) <= 0) R.radio.classList.add('hide');
    for (const t of [...R.toasts.children]) { t._t -= dt; if (t._t < 0.3) t.classList.add('out'); if (t._t <= 0) t.remove(); } ui.menus.frame(dt); ui.mapv.frame(dt); ui.phone.frame(dt); ui.wheel.frame(dt);
    if (game.state !== 'play' && game.state !== 'cutscene') { for (const [, m] of marks) if (m.mesh) m.mesh.visible = game.state !== 'title'; return; } touch?.update(); hud(dt); project(dt); hudT += dt; if (hudT > (S.quality === 'low' ? 0.05 : 0.03)) { mini.draw(hudT); hudT = 0; }
    if (ui.waypoint && (routeT -= dt) <= 0) { routeT = 1.2; const p = game.player?.actor?.pos; if (p) { const d = hyp(p.x - ui.waypoint.x, p.z - ui.waypoint.z); if (d < 9) { ui.toast('目的地に着いた', 'waypoint'); ui.setWaypoint(null); } else { let r = null; try { r = d > 24 ? game.world?.roadGraph?.path?.(p.x, p.z, ui.waypoint.x, ui.waypoint.z) : null; } catch { /* 道なし */ } ui.wpRoute = [{ x: p.x, z: p.z }, ...(r || []), ui.waypoint]; ui.route(ui.missionRoute); } } }
  }
  function hud(dt) {
    const p = game.player, a = p?.actor, E = game.economy; const y = E?.yen ?? 3000; if (last.yen === undefined) last.yen = y; if (last.yen !== y) { const d = y - last.yen; last.yen = Math.abs(d) < 3 ? y : last.yen + Math.trunc(d * Math.min(1, dt * 7) + Math.sign(d)); } if (last.yenS !== last.yen) { last.yenS = last.yen; R.yen.textContent = yen(last.yen); }
    const hp = clamp((a?.hp ?? p?.hp ?? 100) / (a?.maxHp || 100), 0, 1), st = clamp((p?.stamina ?? 100) / (p?.maxStamina || 100), 0, 1), hs = hp.toFixed(3), ss = st.toFixed(3); if (hs !== last.hp) { last.hp = hs; R.hpS.style.transform = R.hpU.style.transform = `scaleX(${hs})`; R.hp.classList.toggle('low', hp < 0.26); } if (ss !== last.st) { last.st = ss; R.stS.style.transform = `scaleX(${ss})`; } const ex = !!p?.exhausted; if (ex !== last.ex) { last.ex = ex; R.st.classList.toggle('tired', ex); }
    const w = game.wanted, lv = w?.level || 0; if (lv !== last.lv) { const up = lv > (last.lv || 0); last.lv = lv; [...R.stars.children].forEach((s, i) => { const n = 5 - i <= lv; s.classList.toggle('lit', n); s.classList.toggle('new', n && up && 5 - i === lv); }); R.stars.classList.toggle('on', lv > 0); } const seen = !!w?.seen; if (seen !== last.seen) { last.seen = seen; R.stars.classList.toggle('seen', seen); R.stars.classList.toggle('flash', lv > 0 && !seen); } else if (lv !== last.lv2) { last.lv2 = lv; R.stars.classList.toggle('flash', lv > 0 && !seen); }
    const wt = !lv && !!(w?.reporting || w?.witness || w?.pending); if (wt !== last.wt) { last.wt = wt; R.wit.classList.toggle('on', wt); R.wit.lastChild.textContent = typeof w?.witnessText === 'string' ? w.witnessText : '通報されかけている'; }
    ui._vig = Math.max(0, (ui._vig || 0) - dt * 0.9); const vg = Math.max(ui._vig, hp < 0.26 ? 0.35 + 0.2 * Math.sin(game.time.t * 5) : 0).toFixed(2); if (vg !== last.vg) { last.vg = vg; R.vig.style.opacity = vg; }
    // 武器
    const wid = p?.weapon || 'fist', ammo = p?.inventory?.[wid], mag = game.combat?.mag?.[wid], ws = wid + '|' + ammo + '|' + mag; if (wpnT > 0) wpnT -= dt; if (p?.aiming) wpnT = Math.max(wpnT, 1.2); if (ws !== last.wp) { if (last.wp && last.wp.split('|')[0] === wid) wpnT = Math.max(wpnT, 2.5); last.wp = ws; const d = game.data.weapons?.[wid]; R.wpn.innerHTML = `<span class="edge">${esc(d?.name || '素手')}</span>${Number.isFinite(ammo) && ammo !== true ? `<b class="edge">${mag != null && d?.mag > 1 ? `${mag}/` : ''}${ammo}</b>` : ''}${svg(ui.weaponIcon(wid))}`; } const won = (wpnT > 0 || !!game.isTouch) && !p?.vehicle; if (won !== last.won) { last.won = won; R.wpn.classList.toggle('on', won); }
    // 速度計
    const v = p?.vehicle || null; if (v !== last.v) { last.v = v; last.kmh = null; R.spd.classList.toggle('hide', !v); if (v) R.spdL.textContent = v.def?.name || ''; } if (v) { const km = Math.round(Math.abs(v.speed || 0) * 3.6), hk = Math.round(clamp(v.hp / (v.def?.hp || 1), 0, 1) * 20); if (km !== last.kmh || hk !== last.vh) { last.kmh = km; last.vh = hk; R.spdN.textContent = km; dial(km, v.def?.topSpeed || 100, hk / 20); } }
    const r = game.combat?.reticle, ra = !!(r?.active || (p?.aiming && !r)); if (ra !== last.ra) { last.ra = ra; R.ret.classList.toggle('on', ra); } if (ra) { const f = !!r?.target; if (f !== last.rf) { last.rf = f; R.ret.classList.toggle('foe', f); } }
  }
  function dial(km, top, hp) { const c = R.spdC.getContext('2d'), W = R.spdC.width, H = R.spdC.height, s = W / 178, cx = 104 * s, cy = 92 * s, r = 80 * s; c.clearRect(0, 0, W, H); const A0 = Math.PI * 0.98, A1 = Math.PI * 1.92, k = clamp(km / (top * 1.08), 0, 1); c.lineCap = 'butt'; c.beginPath(); c.arc(cx, cy, r, A0, A1); c.lineWidth = 11 * s; c.strokeStyle = 'rgba(10,10,9,.72)'; c.stroke(); c.beginPath(); c.arc(cx, cy, r, A0, A0 + (A1 - A0) * k); c.lineWidth = 7 * s; c.strokeStyle = k > 0.92 ? '#ff5a3c' : '#fff'; c.stroke(); for (let i = 0; i <= 8; i++) { const a = A0 + (A1 - A0) * i / 8; c.beginPath(); c.moveTo(cx + Math.cos(a) * (r - 9 * s), cy + Math.sin(a) * (r - 9 * s)); c.lineTo(cx + Math.cos(a) * (r - 14 * s), cy + Math.sin(a) * (r - 14 * s)); c.lineWidth = 2 * s; c.strokeStyle = 'rgba(255,255,255,.8)'; c.stroke(); } c.beginPath(); c.arc(cx, cy, r + 9 * s, A0, A0 + (A1 - A0) * hp); c.lineWidth = 2.5 * s; c.strokeStyle = hp < 0.35 ? '#ff5a3c' : '#5fcf83'; c.stroke(); }
  function project(dt) {
    const cam = game.camera, W = innerWidth, H = innerHeight, me = game.player?.actor?.pos; if (!me) return; const t = game.time.real || game.time.t;
    for (const [, m] of marks) { const d = hyp(m.x - me.x, m.z - me.z); if (m.mesh) { m.mesh.visible = d < 160; m.mesh.rotation.y = t; const k = 1 + 0.06 * Math.sin(t * 4); m.mesh.scale.set(k, 1 + Math.min(3, d / 30), k); } const lim = m.quiet ? 70 : 2000; _v.set(m.x, m.y + 2.7 + Math.min(4, d * 0.03), m.z).project(cam); const on = d < lim && d > 2.2 && _v.z < 1 && Math.abs(_v.x) < 0.98 && Math.abs(_v.y) < 0.98 && game.state === 'play'; if (on !== m.on) { m.on = on; m.dom.style.display = on ? '' : 'none'; } if (!on) continue; m.dom.style.transform = `translate(${((_v.x + 1) * W / 2).toFixed(1)}px,${((1 - _v.y) * H / 2).toFixed(1)}px) scale(${clamp(1.05 - d / 400, 0.72, 1)})`; const s = d < 1000 ? Math.round(d) + 'm' : (d / 1000).toFixed(1) + 'km'; if (s !== m.ds) { m.ds = s; m.sm.textContent = s; } const off = d > 110 || (m.quiet && d > 45); if (off !== m.off) { m.off = off; m.dom.classList.toggle('off', off); } }
    for (let i = bubbles.length - 1; i >= 0; i--) { const b = bubbles[i], a = b.npc.actor; b.t -= dt; if (b.t <= 0 || !a) { b.dom.remove(); bubbles.splice(i, 1); continue; } _v.set(a.pos.x, a.pos.y + (a.height || 1.6) + 0.25, a.pos.z); const d = _v.distanceTo(cam.position); _v.project(cam); const on = d < 26 && _v.z < 1 && Math.abs(_v.x) < 1; b.dom.style.display = on ? '' : 'none'; b.on = on; if (on) { b.x = (_v.x + 1) * W / 2; b.y = (1 - _v.y) * H / 2; b.k = clamp(1.15 - d / 45, 0.6, 1); if (!b.w) { b.w = b.dom.firstChild.offsetWidth || 160; b.h = b.dom.firstChild.offsetHeight || 28; } } }
    // 隣り合う吹き出しは上へずらして重ねない（最大6個なので総当たり）
    for (let i = 0; i < bubbles.length; i++) { const b = bubbles[i]; if (!b.on) continue; for (let n = 0; n < 5; n++) { let hit = null; for (let j = 0; j < i; j++) { const o = bubbles[j]; if (o.on && Math.abs(o.x - b.x) < (o.w * o.k + b.w * b.k) / 2 && Math.abs(o.y - b.y) < Math.max(o.h * o.k, b.h * b.k)) { hit = o; break; } } if (!hit) break; b.y = hit.y - Math.max(hit.h * hit.k, b.h * b.k) - 2; } b.dom.style.transform = `translate(${b.x.toFixed(1)}px,${b.y.toFixed(1)}px) scale(${b.k})`; }
  }
  game.ui = ui; return ui;
};

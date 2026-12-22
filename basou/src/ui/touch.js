// タッチ操作。左=浮き出る操縦桿、右=視点、状況に合わせて入れ替わるボタン。
import { svg } from './icons.js';
import { el } from './nav.js';
// [アクション, 図案, 札, 右から, 下から, 級]
const FOOT = [['attack', 'fist', '殴る', 22, 28, 'big'], ['jump', 'jump', '跳ぶ', 104, 22, ''], ['sprint', 'run', '走る', 26, 112, ''], ['dodge', 'dodge', 'かわす', 100, 88, ''], ['aim', 'aim', '狙う', 170, 24, 'sm'], ['enter', 'door', '乗る', 168, 80, 'sm'], ['crouch', 'crouch', '屈む', 232, 24, 'sm']];
const CAR = [['throttle', 'pedal', '走る', 20, 26, 'big wide'], ['brake', 'brakep', '止まる', 104, 26, ''], ['handbrake', 'hbrake', 'サイド', 104, 94, ''], ['enter', 'door', '降りる', 30, 128, ''], ['horn', 'horn', '警笛', 172, 30, 'sm'], ['radio', 'radio', '選局', 172, 86, 'sm'], ['boost', 'mod', '加速', 104, 160, 'sm']];
export class Touch {
  constructor(game, ui) {
    this.g = game; this.ui = ui; const r = this.el = el('div', 'hudx tw'); r.style.cssText = 'position:absolute;inset:0'; const L = el('div', 'tz l'), R = el('div', 'tz r'); this.stk = el('div', 'stk', '<i></i>'); this.knob = this.stk.firstChild; r.append(R, L, this.stk); this.btns = new Map(); this.mode = null; this.group = el('div'); r.append(this.group);
    this.id = null; this.look = null; const I = () => game.input;
    const home = () => { this.stk.style.left = innerWidth > innerHeight ? '96px' : '84px'; this.stk.style.top = innerHeight - (innerWidth > innerHeight ? 92 : 108) + 'px'; this.stk.classList.remove('on', 'dash'); this.knob.style.transform = ''; }; this.home = home;
    L.addEventListener('pointerdown', (e) => { if (this.id !== null) return; e.preventDefault(); this.id = e.pointerId; try { L.setPointerCapture(e.pointerId); } catch { /* - */ } this.ox = e.clientX; this.oy = e.clientY; this.stk.style.left = e.clientX + 'px'; this.stk.style.top = e.clientY + 'px'; this.stk.classList.add('on'); });
    L.addEventListener('pointermove', (e) => { if (e.pointerId !== this.id) return; let dx = e.clientX - this.ox, dy = e.clientY - this.oy; const d = Math.hypot(dx, dy), m = 46; if (d > m * 1.7) { const k = (d - m * 1.7) / d; this.ox += dx * k; this.oy += dy * k; this.stk.style.left = this.ox + 'px'; this.stk.style.top = this.oy + 'px'; } if (d > m) { dx *= m / d; dy *= m / d; } this.knob.style.transform = `translate(${dx}px,${dy}px)`; const dead = 0.14, l = Math.min(1, d / m), k = l < dead ? 0 : (l - dead) / (1 - dead) / Math.max(l, 1e-3); I().setVirtual('moveX', dx / m * k); I().setVirtual('moveY', -dy / m * k); });
    const up = (e) => { if (e.pointerId !== this.id) return; this.id = null; I().setVirtual('moveX', 0); I().setVirtual('moveY', 0); home(); }; for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) L.addEventListener(t, up);
    R.addEventListener('pointerdown', (e) => { if (this.look !== null) return; e.preventDefault(); this.look = e.pointerId; try { R.setPointerCapture(e.pointerId); } catch { /* - */ } this.lx = e.clientX; this.ly = e.clientY; });
    R.addEventListener('pointermove', (e) => { if (e.pointerId !== this.look) return; I().addLook((e.clientX - this.lx) * 2.1, (e.clientY - this.ly) * 1.7); this.lx = e.clientX; this.ly = e.clientY; }); const lu = (e) => { if (e.pointerId === this.look) this.look = null; }; for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) R.addEventListener(t, lu);
    home(); addEventListener('resize', home);
  }
  set(mode) {
    if (mode === this.mode) return; this.mode = mode; this.group.textContent = ''; for (const [a] of this.btns) this.g.input?.setVirtual(a, 0); this.g.input?.setVirtual('moveY', 0); this.btns.clear();
    for (const [a, ic, lb, x, y, cls] of mode === 'car' ? CAR : FOOT) { if (x < 0) continue; const b = el('button', 'tb ' + cls, svg(ic) + `<span>${lb}</span>`); b.tabIndex = -1; b.setAttribute('aria-label', lb); b.style.right = `calc(${x}px + var(--sr))`; b.style.bottom = `calc(${y}px + var(--sb))`; this.bind(b, a); this.group.append(b); this.btns.set(a, b); }
  }
  bind(b, a) {
    const I = () => this.g.input, V = (v) => { if (a === 'throttle') I().setVirtual('moveY', v); else if (a === 'brake') I().setVirtual('moveY', -v); else if (a === 'boost') I().setVirtual('sprint', v); else I().setVirtual(a, v); }; const tog = a === 'aim' || (a === 'sprint'); let pid = null;
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); if (pid !== null) return; pid = e.pointerId; try { b.setPointerCapture(pid); } catch { /* - */ } this.lx2 = e.clientX; this.ly2 = e.clientY; if (tog) { b._t = !b._t; V(b._t ? 1 : 0); b.classList.toggle('on', b._t); } else { V(1); b.classList.add('on'); } globalThis.navigator.vibrate?.(8); });
    b.addEventListener('pointermove', (e) => { if (e.pointerId !== pid || (a !== 'attack' && a !== 'aim')) return; I().addLook((e.clientX - this.lx2) * 1.7, (e.clientY - this.ly2) * 1.4); this.lx2 = e.clientX; this.ly2 = e.clientY; });   // 殴る・狙うは押したまま視点も動く
    const up = (e) => { if (e.pointerId !== pid) return; pid = null; if (!tog) { V(0); b.classList.remove('on'); } }; for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, up);
  }
  release(a) { const b = this.btns.get(a); if (b?._t) { b._t = false; b.classList.remove('on'); this.g.input?.setVirtual(a, 0); } }
  update() {
    const p = this.g.player, v = p?.vehicle; this.set(v ? 'car' : 'foot'); if (v) { const b = this.btns.get('boost'), rd = this.btns.get('radio'), hb = this.btns.get('handbrake'), t = v.type; if (b) b.style.display = t === 'seniorcar_mod' || v.def?.boost || v.def?.style === 'horse' ? '' : 'none'; if (rd) rd.style.display = v.def?.style === 'car' && !/senior|tractor|bulldozer/.test(t) ? '' : 'none'; if (hb) hb.style.display = v.def?.style === 'horse' ? 'none' : ''; }
    else { const e = this.btns.get('enter'), s = !!this.ui.vehPrompt; if (e && e._s !== s) { e._s = s; e.style.display = s ? '' : 'none'; } const w = p?.weapon || 'fist', a = this.btns.get('attack'); if (a && a._w !== w + (p?.aiming ? 1 : 0)) { a._w = w + (p?.aiming ? 1 : 0); const k = this.g.data.weapons?.[w]?.kind; a.innerHTML = svg(this.ui.weaponIcon(w)) + `<span>${k === 'gun' || k === 'rocket' ? '撃つ' : k === 'throw' ? '投げる' : '殴る'}</span>`; const am = this.btns.get('aim'); if (am) am.style.display = k && k !== 'melee' ? '' : 'none'; if (k === 'melee') this.release('aim'); } const st = this.btns.get('sprint'); if (st?._t && this.id === null) this.release('sprint'); this.stk.classList.toggle('dash', !!st?._t && this.id !== null); }
  }
}

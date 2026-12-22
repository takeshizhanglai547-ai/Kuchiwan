// キーボード/マウス/ゲームパッド/仮想(タッチ)入力をアクションに統一する。
const KEYS = {
  Space: ['jump', 'handbrake'], ShiftLeft: ['sprint'], ShiftRight: ['sprint'], KeyE: ['interact'], KeyF: ['enter'], KeyQ: ['weaponPrev'], KeyR: ['reload', 'radio'],
  KeyC: ['crouch'], ControlLeft: ['crouch'], KeyV: ['dodge', 'camera'], KeyH: ['horn'], KeyT: ['taunt'], KeyM: ['map'], KeyP: ['phone'], Tab: ['weaponWheel'], Escape: ['pause'], Enter: ['confirm'],
  Digit1: ['weapon1'], Digit2: ['weapon2'], Digit3: ['weapon3'], Digit4: ['weapon4'], Digit5: ['weapon5'], Digit6: ['weapon6'], Digit7: ['weapon7'], Digit8: ['weapon8'], Digit9: ['weapon9'], Digit0: ['weapon10'],
  KeyG: ['drop'], KeyZ: ['aim'], KeyX: ['attack'],
};
const PAD = { 0: ['jump'], 1: ['dodge', 'cancel'], 2: ['attack', 'interact'], 3: ['enter'], 4: ['weaponPrev', 'handbrake'], 5: ['weaponNext'], 6: ['aim', 'brake'], 7: ['attack', 'throttle'], 8: ['map'], 9: ['pause'], 10: ['sprint'], 11: ['crouch'], 12: ['phone'], 13: ['taunt'], 14: ['radio'], 15: ['horn'] };
const AX = { KeyW: ['moveY', 1], KeyS: ['moveY', -1], KeyA: ['moveX', -1], KeyD: ['moveX', 1], ArrowUp: ['moveY', 1], ArrowDown: ['moveY', -1], ArrowLeft: ['moveX', -1], ArrowRight: ['moveX', 1] };
export class Input {
  constructor(game) {
    this.game = game; this.keys = new Set(); this.held = new Set(); this.prev = new Set(); this.queue = new Set(); this.cur = new Set();
    this.virtual = new Map(); this.lookDX = 0; this.lookDY = 0; this.locked = false; this.dragging = false; this.source = game.isTouch ? 'touch' : 'kbm';
    this.pad = { mx: 0, my: 0, lx: 0, ly: 0, btn: new Set(), rt: 0, lt: 0 };
    const c = game.canvas;
    addEventListener('keydown', (e) => {
      if (e.target instanceof HTMLInputElement) return;
      if (['Tab', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
      if (e.repeat) return; this.source = 'kbm'; this.keys.add(e.code); for (const a of KEYS[e.code] || []) this.queue.add(a);
      this.game.events.emit('key', { code: e.code, key: e.key });
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => { this.flush(); });
    c.addEventListener('mousedown', (e) => {
      this.source = 'kbm'; this.dragging = true;
      if (!this.locked && this.game.state === 'play' && !this.game.isTouch) { try { const p = c.requestPointerLock?.(); p?.catch?.(() => {}); } catch { /* 拒否されたらドラッグ操作 */ } }
      const a = e.button === 0 ? 'attack' : e.button === 2 ? 'aim' : 'camera'; this.mouse = this.mouse || new Set(); this.mouse.add(a); this.queue.add(a);
    });
    addEventListener('mouseup', (e) => { this.dragging = false; this.mouse?.delete(e.button === 0 ? 'attack' : e.button === 2 ? 'aim' : 'camera'); });
    addEventListener('mousemove', (e) => { if (this.locked || this.dragging) { this.lookDX += e.movementX || 0; this.lookDY += e.movementY || 0; } });
    addEventListener('wheel', (e) => { this.queue.add(e.deltaY > 0 ? 'weaponNext' : 'weaponPrev'); }, { passive: true });
    c.addEventListener('contextmenu', (e) => e.preventDefault());
    document.addEventListener('pointerlockchange', () => { const was = this.locked; this.locked = document.pointerLockElement === c; if (was && !this.locked && this.game.state === 'play') this.game.events.emit('autopause'); });
  }
  releasePointer() { if (this.locked) document.exitPointerLock(); }
  flush() { this.keys.clear(); this.mouse?.clear(); this.queue.clear(); this.lookDX = this.lookDY = 0; for (const [k] of this.virtual) this.virtual.set(k, 0); }
  /** タッチUI: setVirtual('moveX',0.5) / setVirtual('attack',1) / setVirtual('attack',0)。look は addLook(px,py) */
  setVirtual(name, v) { if (v && !this.virtual.get(name)) this.queue.add(name); this.virtual.set(name, v); if (v) this.source = 'touch'; }
  addLook(dx, dy) { this.lookDX += dx; this.lookDY += dy; }
  _pollPad() {
    const p = this.pad; p.btn.clear(); p.mx = p.my = p.lx = p.ly = p.rt = p.lt = 0;
    const g = navigator.getGamepads?.().find?.((x) => x && x.connected) || null; if (!g) return;
    const dz = (v) => (Math.abs(v) < 0.16 ? 0 : v);
    p.mx = dz(g.axes[0] || 0); p.my = -dz(g.axes[1] || 0); p.lx = dz(g.axes[2] || 0); p.ly = dz(g.axes[3] || 0);
    p.rt = g.buttons[7]?.value || 0; p.lt = g.buttons[6]?.value || 0;
    g.buttons.forEach((b, i) => { if (b.pressed) { for (const a of PAD[i] || []) p.btn.add(a); this.source = 'pad'; } });
  }
  beginStep() {
    this._pollPad(); const cur = this.cur; cur.clear();
    for (const k of this.keys) for (const a of KEYS[k] || []) cur.add(a);
    if (this.mouse) for (const a of this.mouse) cur.add(a);
    for (const a of this.pad.btn) cur.add(a);
    for (const [k, v] of this.virtual) if (v) cur.add(k);
    for (const a of this.queue) cur.add(a);   // 1ステップ未満の短押しを取りこぼさない
    this.queue.clear();
  }
  endStep() { this.prev.clear(); for (const a of this.cur) this.prev.add(a); }
  down(a) { return this.cur.has(a); }
  pressed(a) { return this.cur.has(a) && !this.prev.has(a); }
  released(a) { return !this.cur.has(a) && this.prev.has(a); }
  axis(n) {
    if (n === 'throttle') return Math.max(this.pad.rt, this.axis('moveY') > 0 ? this.axis('moveY') : 0);
    if (n === 'brake') return Math.max(this.pad.lt, this.axis('moveY') < 0 ? -this.axis('moveY') : 0);
    let v = this.virtual.get(n) || 0;
    for (const k of this.keys) { const a = AX[k]; if (a && a[0] === n) v += a[1]; }
    if (n === 'moveX') v += this.pad.mx; if (n === 'moveY') v += this.pad.my;
    return Math.max(-1, Math.min(1, v));
  }
  /** 視点移動量[rad]を消費して返す */
  consumeLook(out, dt) {
    const s = 0.0024 * this.game.settings.sensitivity, inv = this.game.settings.invertY ? -1 : 1;
    out.x = this.lookDX * s + this.pad.lx * 2.8 * dt; out.y = (this.lookDY * s + this.pad.ly * 1.9 * dt) * inv;
    this.lookDX = this.lookDY = 0; return out;
  }
}

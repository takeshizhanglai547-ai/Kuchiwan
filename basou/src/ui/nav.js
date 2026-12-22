// 菜単の層と、キーボード／ゲームパッドでの選択移動。
const SEL = 'button:not(:disabled),input:not(:disabled),textarea,[data-f]';
export const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
/** [[語]] → 赤橙 */
export const rich = (s) => esc(s).replace(/\[\[(.+?)\]\]/g, '<em>$1</em>').replace(/\n/g, '<br>');
export const el = (tag, cls = '', html = '') => { const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; };
export const yen = (n) => Math.round(n).toLocaleString('ja-JP') + '円';
export class Nav {
  constructor(game, root) {
    this.g = game; this.root = root; this.stack = []; this.padPrev = new Set(); this.rep = 0;
    addEventListener('keydown', (e) => this.key(e), true);
  }
  get top() { return this.stack[this.stack.length - 1] || null; }
  /** layer: {el, cancel(), tab(dir), focus:要素|セレクタ, keys(code)→bool} */
  push(l) { l.prev = document.activeElement; this.root.append(l.el); this.stack.push(l); this.focus(l.focus); l.el.addEventListener('pointerover', (e) => { if (e.pointerType === 'mouse') { const b = e.target.closest?.(SEL); if (b && b !== document.activeElement && l.hover !== false) b.focus({ preventScroll: true }); } }); return l; }
  pop(l = this.top) { const i = this.stack.indexOf(l); if (i < 0) return; this.stack.splice(i, 1); l.el.remove(); l.closed?.(); if (this.top) this.focus(l.prev && this.top.el.contains(l.prev) ? l.prev : this.top.focus); else document.activeElement?.blur?.(); }
  focus(f) { const t = this.top; if (!t) return; const e = (typeof f === 'string' ? t.el.querySelector(f) : f) || t.el.querySelector(SEL); try { e?.focus({ preventScroll: true }); e?.scrollIntoView?.({ block: 'nearest' }); } catch { /* - */ } }
  move(dx, dy) {
    const t = this.top; if (!t) return; const cur = t.el.contains(document.activeElement) ? document.activeElement : null; if (cur?.type === 'range' && dx) { cur.value = Number(cur.value) + dx * Number(cur.step || 1); cur.dispatchEvent(new Event('input', { bubbles: true })); return; }
    const L = [...t.el.querySelectorAll(SEL)].filter((e) => e.offsetParent !== null && e.tabIndex >= -1); if (!L.length) return; if (!cur) { this.focus(L[0]); return; }
    const a = cur.getBoundingClientRect(), cx = a.left + a.width / 2, cy = a.top + a.height / 2; let best = null, bs = Infinity;
    for (const e of L) { if (e === cur) continue; const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2; const along = dx ? (x - cx) * dx : (y - cy) * dy; if (along < 4) continue; const ox = Math.max(0, Math.max(r.left - a.right, a.left - r.right)), oy = Math.max(0, Math.max(r.top - a.bottom, a.top - r.bottom)); const s = dx ? along + oy * 4 + Math.abs(y - cy) * 0.4 : along + ox * 4 + Math.abs(x - cx) * 0.15; if (s < bs) { bs = s; best = e; } }
    if (!best && dy && !dx) best = dy > 0 ? L[0] : L[L.length - 1]; if (best) { this.focus(best); this.g.audio?.play?.('ui_move'); } else if (dx && t.tab) t.tab(dx);
  }
  ok() { const e = document.activeElement; if (this.top?.el.contains(e) && e.tagName === 'BUTTON') e.click(); }
  key(e) {
    const t = this.top; if (!t) return; if (e.target?.tagName === 'TEXTAREA' && e.code !== 'Escape' && e.code !== 'Tab') { e.stopImmediatePropagation(); return; } if (t.keys?.(e.code, e)) { e.preventDefault(); e.stopImmediatePropagation(); return; }
    const M = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0], KeyW: [0, -1], KeyS: [0, 1], KeyA: [-1, 0], KeyD: [1, 0] }[e.code];
    if (M) this.move(...M); else if (e.code === 'Enter' || e.code === 'Space' || e.code === 'KeyE') { if (!e.repeat) this.ok(); } else if (e.code === 'Escape' || e.code === 'Backspace') { if (!e.repeat) t.cancel?.(); } else if (e.code === 'Tab') { t.tab?.(e.shiftKey ? -1 : 1); } else if (e.code === 'KeyQ') t.tab?.(-1); else if (!/^(F\d|Meta|Control|Alt)/.test(e.code)) { /* 飲み込む */ } else return;
    e.preventDefault(); e.stopImmediatePropagation();
  }
  /** 毎フレーム: パッド */
  poll(dt) {
    const p = navigator.getGamepads?.(); let g = null; if (p) for (const x of p) if (x?.connected) { g = x; break; } if (!g) return; const now = new Set(); g.buttons.forEach((b, i) => { if (b.pressed) now.add(i); }); const hit = (i) => now.has(i) && !this.padPrev.has(i); const t = this.top;
    if (t) {
      if (hit(0)) this.ok(); else if (hit(1) || hit(9)) t.cancel?.(); else if (hit(4)) t.tab?.(-1); else if (hit(5)) t.tab?.(1); const x = now.has(14) ? -1 : now.has(15) ? 1 : Math.abs(g.axes[0]) > 0.55 ? Math.sign(g.axes[0]) : 0, y = now.has(12) ? -1 : now.has(13) ? 1 : Math.abs(g.axes[1]) > 0.55 ? Math.sign(g.axes[1]) : 0;
      if (t.pad) t.pad(g, dt); else if (x || y) { this.rep -= dt; if (this.rep <= 0 || this.dir !== x + ',' + y) { this.rep = this.dir === x + ',' + y ? 0.13 : 0.34; this.dir = x + ',' + y; y ? this.move(0, y) : this.move(x, 0); } } else { this.dir = null; this.rep = 0; }
      const se = t.el.querySelector('.scr'); if (se && Math.abs(g.axes[3] || 0) > 0.2) se.scrollTop += g.axes[3] * 900 * dt;
    }
    this.padPrev = now;
  }
}

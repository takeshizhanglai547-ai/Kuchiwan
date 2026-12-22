// 武器輪。Tab長押しで開き、離すと決まる。開いている間は時間がゆっくり進む。
import { el, esc } from './nav.js';
import { svg } from './icons.js';
const RAD = Math.PI / 180;
export class Wheel {
  constructor(game, ui) { this.g = game; this.ui = ui; this.active = false; }
  open(sticky) {
    if (this.active || this.g.state !== 'play') return; const g = this.g, W = g.data.weapons || { fist: { name: '素手', slot: 1 } }, inv = g.player?.inventory || { fist: 1 }; this.ids = Object.keys(W); this.sticky = sticky; const n = this.ids.length, arc = 360 / n; this.sel = Math.max(0, this.ids.indexOf(g.player?.weapon || 'fist'));
    const P = (a, r) => [50 + Math.sin(a * RAD) * r, 50 - Math.cos(a * RAD) * r], seg = (i) => { const a = (i - 0.5) * arc + 0.8, b = (i + 0.5) * arc - 0.8, [x1, y1] = P(a, 49), [x2, y2] = P(b, 49), [x3, y3] = P(b, 24), [x4, y4] = P(a, 24); return `<path data-i="${i}" d="M${x1} ${y1}A49 49 0 0 1 ${x2} ${y2}L${x3} ${y3}A24 24 0 0 0 ${x4} ${y4}z"/>`; };
    this.el = el('div', 'whl', `<div class="w"><svg class="r" viewBox="0 0 100 100">${this.ids.map((_, i) => seg(i)).join('')}</svg>${this.ids.map((id, i) => { const [x, y] = P(i * arc, 37), am = inv[id]; return `<div class="wi ${inv[id] === undefined ? 'none' : ''}" style="left:${x}%;top:${y}%">${svg(this.ui.weaponIcon(id))}${Number.isFinite(am) && am !== true ? am : ''}</div>`; }).join('')}<div class="c"></div></div>`); this.ui.root.append(this.el); this.ps = [...this.el.querySelectorAll('path')]; this.c = this.el.querySelector('.c');
    this.active = true; this.ui.root.classList.add('whlon'); this.vx = this.vy = 0; this.ts = g.timeScale; g.timeScale = 0.18; g.audio?.play?.('ui_open'); this.paint();
    const pick = (e) => { const r = this.el.querySelector('.w').getBoundingClientRect(), x = e.clientX - r.left - r.width / 2, y = e.clientY - r.top - r.height / 2; if (Math.hypot(x, y) > r.width * 0.1) this.at(Math.atan2(x, -y)); }; this.el.addEventListener('pointermove', (e) => { if (!this.g.input?.locked) pick(e); }); this.el.addEventListener('pointerdown', (e) => { if (!this.g.input?.locked) pick(e); }); this.el.addEventListener('pointerup', () => this.close(true)); this.mm = (e) => { if (!this.g.input?.locked) return; this.vx = Math.max(-90, Math.min(90, this.vx + e.movementX)); this.vy = Math.max(-90, Math.min(90, this.vy + e.movementY)); if (Math.hypot(this.vx, this.vy) > 26) this.at(Math.atan2(this.vx, -this.vy)); }; addEventListener('mousemove', this.mm);
  }
  at(a) { const n = this.ids.length, i = Math.round(((a / RAD + 360) % 360) / (360 / n)) % n; if (i !== this.sel) { this.sel = i; this.g.audio?.play?.('ui_move'); this.paint(); } }
  paint() { const id = this.ids[this.sel], w = this.g.data.weapons?.[id] || {}, has = this.g.player?.inventory?.[id] !== undefined; this.ps.forEach((p, i) => p.classList.toggle('s', i === this.sel)); this.c.innerHTML = `${esc(w.name || id)}<small>${has ? esc(w.desc || '') : 'まだ持っていない'}</small>`; }
  frame() {
    if (!this.active) return; const i = this.g.input; if (this.g.state !== 'play') { this.close(false); return; } this.g.timeScale = 0.18; if (i) { i.lookDX = i.lookDY = 0; const p = i.pad; if (p && Math.hypot(p.lx, p.ly) > 0.5) this.at(Math.atan2(p.lx, -p.ly)); } if (!this.sticky && i && !i.keys.has('Tab')) this.close(true); else if (this.sticky && i?.keys.has('Escape')) this.close(false);
  }
  close(ok) { if (!this.active) return; this.active = false; this.ui.root.classList.remove('whlon'); removeEventListener('mousemove', this.mm); this.el.remove(); this.g.timeScale = this.ts > 0.18 ? this.ts : 1; const id = this.ids[this.sel], p = this.g.player; if (ok && p?.inventory?.[id] !== undefined) { p.setWeapon?.(id); this.g.audio?.play?.('ui_ok'); } }
}

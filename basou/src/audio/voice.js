// 声。日本語の音声合成が使えればそれを、無ければ「もごもご声」を波形合成する。
import { SR, TAU, mk, bq, norm, fade, VOWEL } from './dsp.js';
/** 人物ごとの声: p=ピッチ r=速さ（音声合成） f0=基本周波数 k=声道の伸縮 rasp=しわがれ */
const WHO = {
  ウメ: { p: 0.72, r: 0.95, f0: 172, k: 1.06, rasp: 0.4 }, キヨ: { p: 1.15, r: 0.9, f0: 228, k: 1.12, rasp: 0.25 }, 防災無線: { p: 1, r: 0.72, f0: 205, k: 1.08, rasp: 0.02 }, ラジオ: { p: 0.95, r: 0.95, f0: 128, k: 1, rasp: 0.04 },
};
const KIND = { ume: 'ウメ', baba: { p: 0.95, r: 0.88, f0: 205, k: 1.1, rasp: 0.34 }, jiji: { p: 0.5, r: 0.82, f0: 118, k: 0.98, rasp: 0.42 }, oyaji: { p: 0.55, r: 1.05, f0: 112, k: 0.95, rasp: 0.18 }, okami: { p: 1.1, r: 1.1, f0: 222, k: 1.1, rasp: 0.1 }, wakamono: { p: 0.85, r: 1.15, f0: 138, k: 1, rasp: 0.05 }, musume: { p: 1.3, r: 1.1, f0: 246, k: 1.14, rasp: 0.03 }, police: { p: 0.7, r: 1.08, f0: 126, k: 0.98, rasp: 0.08 }, riot: { p: 0.55, r: 1.1, f0: 108, k: 0.94, rasp: 0.1 }, saionji: { p: 0.8, r: 0.82, f0: 124, k: 0.93, rasp: 0.02 }, worker: { p: 0.6, r: 1.1, f0: 116, k: 0.96, rasp: 0.25 }, jockey: { p: 1, r: 1.2, f0: 150, k: 1.05, rasp: 0.05 } };
export function profile(who = '', kind = null, hash = 0) {
  if (WHO[who]) return WHO[who]; let v = KIND[kind]; if (typeof v === 'string') v = WHO[v]; if (v) return v;
  if (/駐在|巡査|警官|署長/.test(who)) return KIND.police; if (/西園寺/.test(who)) return KIND.saionji; if (/ばあ|婆|ハナ|ふみ/.test(who)) return KIND.baba; if (/じい|爺/.test(who)) return KIND.jiji;
  const f = 105 + (hash % 13) * 11; return { p: 0.55 + (f - 105) / 190, r: 0.9 + (hash % 5) * 0.06, f0: f, k: f > 180 ? 1.1 : 0.98, rasp: 0.1 + (hash % 3) * 0.08 };
}
const ROWS = [['aiueo', 'アイウエオ', ''], ['', 'カキクケコ', 'k'], ['', 'サシスセソ', 's'], ['', 'タチツテト', 't'], ['', 'ナニヌネノ', 'n'], ['', 'ハヒフヘホ', 'h'], ['', 'マミムメモ', 'm'], ['', 'ラリルレロ', 'r'], ['', 'ガギグゲゴ', 'g'], ['', 'ザジズゼゾ', 'z'], ['', 'ダヂヅデド', 'd'], ['', 'バビブベボ', 'b'], ['', 'パピプペポ', 'k']];
const MORA = new Map(); for (const [, s, c] of ROWS) [...s].forEach((ch, i) => MORA.set(ch, [c, 'aiueo'[i]])); for (const [ch, m] of [['ヤ', ['y', 'a']], ['ユ', ['y', 'u']], ['ヨ', ['y', 'o']], ['ワ', ['w', 'a']], ['ヲ', ['', 'o']], ['ン', ['', 'n']], ['ァ', ['', 'a']], ['ィ', ['', 'i']], ['ェ', ['', 'e']], ['ォ', ['', 'o']], ['ャ', ['y', 'a']], ['ュ', ['y', 'u']], ['ョ', ['y', 'o']]]) MORA.set(ch, m);
/** 文→モーラ列 [{c,v,d}]（v=null は間） */
export function morae(text, r, max = 46) {
  const out = []; let last = 'a'; const C = ['k', 's', 't', 'n', 'h', 'm', '', 'r'];
  for (const ch0 of text.replace(/\[\[|\]\]/g, '')) {
    if (out.length >= max) break; const cp = ch0.codePointAt(0), ch = cp >= 0x3041 && cp <= 0x3096 ? String.fromCodePoint(cp + 0x60) : ch0; const m = MORA.get(ch);
    if (m) { out.push({ c: m[0], v: m[1], d: 1 }); last = m[1]; } else if (ch === 'ー' || ch === '〜') out.push({ c: '', v: last, d: 1 }); else if (ch === 'ッ') out.push({ c: '', v: null, d: 0.7 });
    else if (/[、，]/.test(ch)) out.push({ c: '', v: null, d: 1.5 }); else if (/[。！？!?…]/.test(ch)) out.push({ c: '', v: null, d: 2.4, end: /[？?]/.test(ch) ? 1 : -1 }); else if (/[\u4e00-\u9fff0-9]/.test(ch)) { const n = r.next() < 0.62 ? 2 : 1; for (let i = 0; i < n; i++) { last = 'aiueo'[(cp * (i + 3) + i * 7) % 5]; out.push({ c: C[(cp + i * 5) % 8], v: last, d: 1 }); } }
  }
  while (out.length && out[out.length - 1].v === null) out.pop(); return out;
}
/** もごもご声の波形 */
export function babble(text, who, r) {
  const ms = morae(text, r), u = 0.108 / who.r; if (!ms.length) return mk(0.05); let T = 0.03; for (const m of ms) { m.t = T; T += m.d * u; } const L = T + 0.1, src = mk(L), amp = mk(L), hiss = mk(L); let p = 0, lp = 0, seg = 0, acc = 0;
  for (let i = 0; i < src.length; i++) {
    const t = i / SR; while (seg < ms.length - 1 && t >= ms[seg + 1].t) { seg++; if (ms[seg].v && !ms[seg - 1].v) acc = 0; else acc++; } const m = ms[seg], x = (t - m.t) / (m.d * u), nx = ms[seg + 1];
    const rise = nx && nx.end === 1 ? 1 + 0.35 * x : 1, f = who.f0 * (1.12 - 0.02 * Math.min(12, acc) + (acc % 5 === 1 ? 0.09 : 0) + 0.03 * Math.sin(t * 21)) * rise * (1 + who.rasp * 0.07 * (r.next() - 0.5)); p += f / SR; if (p >= 1) p -= 1;
    const glot = p < 0.62 ? Math.sin(Math.PI * p / 0.62) ** 2 : 0, n = r.next() * 2 - 1; lp += (n - lp) * 0.5; src[i] = (glot - 0.3) * (1 - who.rasp * 0.35) + n * (0.05 + who.rasp * 0.16) * (0.4 + glot);
    let a = m.v && x >= 0 ? 1 : 0, h = 0; if (m.v) { const c = m.c; if (c === 'k' || c === 't') { if (x < 0.18) a = 0; else if (x < 0.32) { a = 0.3; h = 0.55; } } else if (c === 's') { if (x < 0.42) { a = 0.05; h = 0.5; } } else if (c === 'z') { if (x < 0.3) { a = 0.4; h = 0.25; } } else if (c === 'h') { if (x < 0.32) { a = 0.12; h = 0.22; } } else if (c === 'n' || c === 'm' || c === 'g' || c === 'b' || c === 'd' || c === 'r') { if (x < 0.25) a = 0.32; } if (m.v === 'n') a *= 0.5; }
    amp[i] = a; hiss[i] = h * n;
  }
  let e = 0; for (let i = 0; i < src.length; i++) { e += (amp[i] - e) * 0.006; amp[i] = e; src[i] *= 1; }
  const at = (j) => (t) => { let s = 0; while (s < ms.length - 1 && t >= ms[s + 1].t) s++; let a = ms[s]; if (!a.v) a = ms[Math.max(0, s - 1)]; let b = ms[s + 1]; if (!b?.v) b = a; const x = Math.min(1, Math.max(0, ((t - ms[s].t) / (ms[s].d * u) - 0.55) / 0.45)); return ((VOWEL[a.v] || VOWEL.a)[j] * (1 - x) + (VOWEL[b.v] || VOWEL.a)[j] * x) * who.k; };
  const y = mk(L); [[0, 7, 1], [1, 9, 0.62], [2, 10, 0.3]].forEach(([j, q, g]) => { const c = bq(Float32Array.from(src), 'bp', at(j), q); for (let i = 0; i < y.length; i++) y[i] += c[i] * g; });
  const hs = bq(hiss, 'hp', 2600, 0.7); for (let i = 0; i < y.length; i++) y[i] = y[i] * amp[i] + hs[i] * 0.1; return fade(norm(y, 0.8), 0.005, 0.03);
}
export class Voice {
  constructor(hooks) { this.h = hooks; this.last = ''; this.lastT = -9; this.voices = null; this.jp = null; this.cur = null;
    const ss = globalThis.speechSynthesis; if (ss && !hooks.noTTS) { const pick = () => { try { const v = ss.getVoices().filter((x) => /^ja/i.test(x.lang)); this.voices = v; this.jp = v.find((x) => x.localService) || v[0] || null; } catch { /* 使えない */ } }; pick(); ss.addEventListener?.('voiceschanged', pick); } }
  speak(text, who, now, prof, vol) {
    const s = text.replace(/\[\[|\]\]/g, ''); if (!s.trim() || (s === this.last && now - this.lastT < 2.5)) return 0; this.last = s; this.lastT = now; this.stop();
    if (this.jp && vol > 0) { try { const u = new SpeechSynthesisUtterance(s.replace(/…+/g, '、').replace(/[「」『』]/g, '')); u.voice = this.jp; u.lang = 'ja-JP'; u.pitch = prof.p; u.rate = prof.r; u.volume = Math.min(1, vol); u.onstart = () => this.h.duck(true); u.onend = u.onerror = () => { if (this.utter === u) { this.utter = null; this.h.duck(false); } }; this.utter = u; speechSynthesis.speak(u); return s.length * 0.16 / prof.r; } catch { this.jp = null; } }
    return this.h.mumble(s, who, prof);
  }
  stop() { if (this.utter) { this.utter = null; try { speechSynthesis.cancel(); } catch { /* - */ } } this.h.hush?.(); }
}

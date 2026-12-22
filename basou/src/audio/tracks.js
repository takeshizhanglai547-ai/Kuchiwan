// 楽曲データ。全曲このゲームのための書き下ろし（既存曲の引用なし）。
// 記法: 音名+オクターブ[:長さ]  -[:長さ]=休み  (a3 c4 e4):4=和音  !=強く  打楽器は名前。| は読み飛ばす。長さの単位は u（拍）。
const NOTE = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
export const midi = (s) => { const m = /^([a-g])(#|b)?(-?\d)$/.exec(s); if (!m) throw new Error('音名? ' + s); return NOTE[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + (Number(m[3]) + 1) * 12; };
/** 文字列→[{b:拍,m:midi|null,d:拍,v}] */
export function parse(str, u = 0.5, drum = false) {
  const out = []; let b = 0;
  for (const tk of str.replace(/\|/g, ' ').match(/\([^)]*\)\S*|\S+/g) || []) {
    const m = /^(\([^)]*\)|[^:!]+)(!)?(?::([\d.]+))?(!)?$/.exec(tk); if (!m) throw new Error('記法? ' + tk);
    const len = Number(m[3] || 1) * u, v = m[2] || m[4] ? 1 : 0.76; if (m[1] !== '-') for (const n of m[1].replace(/[()]/g, '').trim().split(/\s+/)) out.push({ b, m: drum ? n : midi(n), d: len, v });
    b += len;
  }
  return { ev: out, len: b };
}
const P = (inst, str, o = {}) => ({ inst, str, u: 0.5, vol: 0.5, pan: 0, layer: 0, at: 0, ...o });
const D = (str, o = {}) => ({ inst: null, drum: true, str, u: 0.5, vol: 0.5, pan: 0, layer: 0, at: 0, ...o });
const rep = (s, n) => Array(n).fill(s).join(' | ');
// 和音名→構成音
const CH = { m: [0, 3, 7], M: [0, 4, 7], 7: [0, 4, 10], m7: [0, 3, 10], s: [0, 5, 7], 5: [0, 7, 12], M7: [0, 4, 11], d: [0, 3, 6] };
const N = ['c', 'c#', 'd', 'eb', 'e', 'f', 'f#', 'g', 'ab', 'a', 'bb', 'b'];
const nm = (m) => N[m % 12] + (Math.floor(m / 12) - 1);
const chord = (c, oct) => { const m = /^([a-g](?:#|b)?)(.*)$/.exec(c); const r = midi(m[1] + oct); return CH[m[2] || 'M'].map((i) => r + i); };
/** コード列を分散和音・刻み・ベースに展開。pat: 数字=構成音, -=休み, x=和音, R=根音, 5=五度, 8=上の根音 */
const arp = (chords, oct, pat, len = '') => chords.split(' ').map((c) => { const k = chord(c, oct); return pat.split(' ').map((p) => { const [q, l] = p.split(':'), L = l ? ':' + l : len; if (q === '-') return '-' + L; if (q[0] === 'x') return '(' + k.map(nm).join(' ') + ')' + L + (q[1] || ''); if (q === 'R') return nm(k[0]) + L; if (q === 'v') return nm(k[2]) + L; if (q === 'o') return nm(k[0] + 12) + L; const i = Number(q); return nm(k[i % 3] + 12 * Math.floor(i / 3)) + L; }).join(' '); }).join(' | ');

const chaseCh = 'em em f em am f em b7';
export const TRACKS = {
  // 婆の夜明け — 題名画面
  title: { bpm: 76, name: '婆の夜明け', parts: [
    P('shaku', 'd5:6 eb5 d5 | bb4:4 a4:4 | g4:3 a4 bb4:2 a4:2 | d4:7 - | g4:3 a4 bb4:2 d5:2 | eb5:4 d5:4 | c5:2 bb4 a4 g4:2 bb4:2 | a4:7 - | a5:6 bb5 a5 | g5:4 d5:4 | eb5:3 d5 bb4:2 a4:2 | g4:7 - | bb4:3 a4 g4:2 eb4:2 | d4:4 g4:4 | a4:2 bb4 a4 eb5:2 d5:2 | d5:7 -', { vol: 0.5, pan: -0.1 }),
    P('koto', arp('dm gm eb ds gm cm eb as dm gm eb gm eb gm as dm', 3, '0 2 3 4 5 4 3 2'), { vol: 0.32, pan: 0.35 }),
    P('strings', arp('dm gm eb ds gm cm eb as dm gm eb gm eb gm as dm', 3, 'x:8'), { vol: 0.2 }),
    P('bass', arp('d5 g5 eb5 d5 g5 c5 eb5 a5 d5 g5 eb5 g5 eb5 g5 a5 d5', 2, 'R:6 v:2'), { vol: 0.4 }),
    P('shami', '-:64 | d4 - d4 eb4 g4:2 a4 bb4 | a4 g4 - g4 bb4 a4 g4:2 | eb4 - g4 a4 bb4 a4 g4 eb4 | d4 d4 g4:2 -:4 | bb3 - eb4 g4 a4:2 g4 eb4 | d4 - g4 a4 bb4 d5 bb4 a4 | a4 bb4 a4 g4 eb4 g4 a4 eb4 | d4! - d4! - d4!:2 -:2', { vol: 0.34, pan: -0.35 }),
    D(rep('taiko! -:5 taiko taiko | -:8', 4) + ' | ' + rep('taiko! - fuchi - taiko - fuchi fuchi', 7) + ' | taiko! taiko! taiko! - taiko!:4', { vol: 0.55 }),
    D('gong:128', { vol: 0.25 }) ] },
  // 田んぼ日和 — 散策
  calm: { bpm: 86, name: '田んぼ日和', parts: [
    P('gtr', arp('g d em c g c am7 d g d em bm c g as d', 3, '0 2 3 4 5 4 3 2'), { vol: 0.32, pan: 0.25 }),
    P('bass', arp('g d e c g c a d g d e b c g a d', 2, 'R:5 v:3'), { vol: 0.28 }),
    P('fue', '-:64 | d5:3 e5 g5:2 e5:2 | d5:6 b4 a4 | g4:3 a4 b4:2 d5:2 | b4:7 - | e5:3 g5 a5:2 g5:2 | e5:2 d5:2 b4:4 | a4:2 b4 a4 g4:2 e4:2 | a4:6 -:2', { vol: 0.2, pan: -0.25 }),
    P('koto', '-:32 | - - - d5 e5 g5 - - | -:8 | - - - b4 d5 e5 - - | -:56 | -:8 | g5 e5 d5 b4 a4 g4 -:2', { vol: 0.2, pan: -0.4 }),
    P('strings', '-:64 | ' + arp('g d em bm c g as d', 3, 'x:8'), { vol: 0.1 }),
    D(rep('shaker - fuchi - shaker shaker fuchi -', 16), { vol: 0.09, pan: 0.3 }) ] },
  // 無法のあぜ道 — 逃走。layer = 手配の激しさ
  chase: { bpm: 172, name: '無法のあぜ道', parts: [
    P('bass', arp(chaseCh, 2, 'R R v R o R v R') + ' | ' + arp(chaseCh, 2, 'R R v R o o v R'), { vol: 0.5 }),
    D(rep('taiko! - fuchi taiko - taiko! fuchi - | taiko! - fuchi taiko taiko taiko! fuchi fuchi', 8), { vol: 0.5 }),
    P('shami', rep('e4! e4 f4 e4 a4 b4 a4 f4 | e4 - e4 f4 e4 - b3! - | f4 f4 a4 b4 c5 b4 a4 f4 | e4! - e4! - b4 a4 f4 e4 | a4! a4 b4 a4 c5 b4 a4 b4 | f4 a4 b4 c5 e5 c5 b4 a4 | b4 a4 f4 e4 f4 a4 b4 f4 | e4! e4! - e4! - e4! e4! -', 2), { vol: 0.42, pan: -0.3, layer: 1 }),
    D(rep('kick hat snare! hat kick kick snare! hat', 15) + ' | snare snare! snare snare! snare! snare! snare! snare!', { vol: 0.42, layer: 1 }),
    P('surf', rep('e5 e5 e5 e5 f5 f5 e5 e5 b4 b4 b4 b4 c5 c5 b4 b4 | e5 e5 f5 f5 a5 a5 b5 b5 a5 a5 f5 f5 e5 e5 e5 e5 | f5 f5 f5 f5 a5 a5 a5 a5 c6 c6 b5 b5 a5 a5 f5 f5 | e5 e5 e5 e5 b4 b4 b4 b4 e5 e5 e5 e5 -:4 | a5 a5 a5 a5 b5 b5 a5 a5 e5 e5 e5 e5 f5 f5 e5 e5 | f5 f5 a5 a5 b5 b5 c6 c6 e6 e6 c6 c6 b5 b5 a5 a5 | b5 b5 b5 b5 a5 a5 f5 f5 e5 e5 f5 f5 a5 a5 f5 f5 | e5! e5 e5 e5 e5 e5 e5 e5 e5! -:3 b4! -:3', 2), { u: 0.25, vol: 0.34, pan: 0.32, layer: 2 }),
    P('brass', rep('(e4 b4):1! -:7 | -:4 (f4 c5):2! (e4 b4):2! | (f4 a4 c5)! -:5 (f4 a4 c5):2 | (e4 b4 e5):3! -:5 | (a3 e4 a4)! - (a3 e4 a4)! -:5 | (f4 a4 c5):4 (f4 a4 e5):4 | (e4 g4 b4)! - (e4 g4 b4)! - (f4 a4 c5):4 | (b3 d#4 a4)! (b3 d#4 a4)! - (b3 d#4 b4):5!', 2), { vol: 0.3, layer: 2 }),
    D(rep('kane kane chan! kane kane chan! kane kane', 16), { vol: 0.2, pan: 0.45, layer: 3 }),
    P('trumpet', rep('-:8 | b5:6 a5:2 | c6:4 b5:2 a5:2 | b5:8 | e6:6 c6:2 | b5:4 a5:4 | f5:2 a5:2 b5:4 | e5:6 -:2', 2), { vol: 0.24, pan: 0.1, layer: 3 }),
    D(rep('taiko! taiko taiko taiko taiko! taiko taiko taiko! taiko taiko taiko! taiko taiko taiko! taiko taiko!', 16), { u: 0.25, vol: 0.3, layer: 3 }),
    D('crash! -:63 | sore! -:31 | yo! -:15 | ha! -:3 ha! -:3 yo! -:7', { vol: 0.34, layer: 2 }) ] },
  // 用事がある — 任務中
  mission: { bpm: 112, name: '用事がある', parts: [
    P('pizz', arp('am am f e am dm f e', 2, 'R - 2 - 3 - 2 1') + ' | ' + arp('dm am f e dm am e am', 2, 'R - 2 - 3 - 2 1'), { vol: 0.44 }),
    P('shami', '-:64 | a4! - - c5 b4 - a4 - | e4 - f4 e4 - - - - | -:3 f4 a4 b4 c5 b4 | a4! - e4! -:5 | d5! - - c5 b4 - a4 - | c5 - b4 a4 - - e4 - | f4 - e4 - b3 - e4 - | a3! - a3! -:5', { vol: 0.36, pan: -0.25 }),
    P('marimba', rep('- e4 - e4 - a4 - e4 | - e4 - e4 - c5 b4 a4 | - f4 - f4 - a4 - c5 | - e4 - g#4 - b4 - g#4', 4), { vol: 0.24, pan: 0.35 }),
    P('trumpet', '-:32 | -:4 a4 c5 b4 a4 | f5:3 e5 d5:2 a4:2 | c5:2 b4 a4 f4:2 a4:2 | g#4:5 -:3 | -:64', { vol: 0.15, pan: 0.1 }),
    D(rep('kick - rim - kick kick rim -', 16), { vol: 0.32 }), D(rep('shaker shaker shaker! shaker', 32), { u: 0.5, vol: 0.12, pan: -0.3 }), D(rep('hyo! -:31', 4), { vol: 0.3, pan: 0.2 }) ] },
  // 草競馬の直線
  race: { bpm: 158, name: '第四コーナー', parts: [
    P('bass', arp('c c f g c am f g', 2, 'R - v - R - v v'), { vol: 0.45 }), D(rep('kick hat snare hat kick kick snare hat', 7) + ' | snare snare snare snare! snare snare! snare! snare!', { vol: 0.35 }),
    P('trumpet', 'g4 g4 c5:2 e5:2 g5:2 | e5:3 d5 c5:4 | a4 a4 f5:2 e5:2 d5:2 | d5:3 e5 d5:4 | g4 g4 c5:2 e5:2 g5:2 | a5:3 g5 e5:4 | f5 e5 d5 c5 a4:2 d5:2 | b4:2 d5:2 g5:4', { vol: 0.3 }),
    P('marimba', arp('c c f g c am f g', 4, '3 2 1 2 3 2 1 2', ''), { vol: 0.26, pan: 0.35 }), P('accord', arp('c c f g c am f g', 3, '- x - x - x - x'), { vol: 0.18, pan: -0.3 }) ] },
  // 八重咲音頭 — 盆踊り
  bon: { bpm: 96, name: '八重咲音頭', parts: [
    D(rep('taiko! - - taiko fuchi - fuchi - | taiko! - taiko! - fuchi fuchi fuchi -', 8), { vol: 0.6 }), D(rep('kane - - kane chan! - - - ', 32), { u: 0.25, vol: 0.2, pan: 0.4 }),
    P('shami', arp('e5 e5 a5 e5 b5 a5 e5 e5', 3, 'R - o v o - o -') + ' | ' + arp('e5 e5 a5 e5 b5 a5 e5 e5', 3, 'R - o v o - v o'), { vol: 0.32, pan: -0.3 }),
    P('fue', 'e5:3 g5 a5:2 b5:2 | a5 b5 a5 g5 e5:4 | d5:3 e5 g5:2 a5:2 | g5 e5 d5 g5 e5:4 | b5:3 d6 b5:2 a5:2 | g5 a5 b5 a5 g5:2 e5:2 | d5:2 e5 g5 e5 d5 b4 d5 | e5:6 -:2', { vol: 0.24 }),
    P('utai', '-:64 | e4:3 g4 a4:2 b4:2 | a4 b4 a4 g4 e4:4 | d4:3 e4 g4:2 a4:2 | g4 e4 d4 g4 e4:4 | b4:3 d5 b4:2 a4:2 | g4 a4 b4 a4 g4:2 e4:2 | d4:2 e4 g4 e4 d4 b3 d4 | e4:6 -:2', { vol: 0.36 }),
    D('-:28 sore! -:3 | -:28 ha! - ha! - | -:28 sore! -:3 | -:28 yo! -:3', { vol: 0.36 }) ] },
  // 朝の体操
  taiso: { bpm: 120, name: '八重咲健康体操', parts: [
    P('piano', arp('c f g c am dm g c', 2, 'R:2 x:2 v:2 x:2') + ' | ' + arp('f c g c f c g c', 2, 'R:2 x:2 v:2 x:2'), { vol: 0.36 }),
    P('piano', 'e5 g5 e5 c5 g4:2 c5:2 | f5 a5 f5 c5 a4:2 f5:2 | d5 g5 d5 b4 g4:2 b4:2 | c5:2 e5:2 g5:4 | a5 g5 e5 c5 a4:2 e5:2 | f5 e5 d5 a4 d5:4 | b4 d5 g5 f5 e5 d5 b4 g4 | c5:2 g4:2 c5:4 | a5:3 g5 f5:2 a5:2 | g5:3 e5 c5:4 | d5:3 e5 f5:2 d5:2 | e5:2 g5:2 e5:4 | a5:3 g5 f5:2 c6:2 | g5:3 e5 c5:4 | b4 d5 g5 b5 a5 g5 f5 d5 | c5! - g5! - c6!:4', { vol: 0.42 }) ] },
  // --- ラジオ
  enka: { bpm: 70, name: '八重の坂', parts: [
    P('gtr', arp('am am dm am f g e7 am am am dm am dm am e7 am f f c c dm am e7 am', 3, '0 2 3 4 3 2 3 2'), { vol: 0.26, pan: 0.3 }), P('bass', arp('a a d a f g e a a a d a d a e a f f c c d a e a', 2, 'R:3 R v:3 R'), { vol: 0.42 }),
    P('trumpet', 'a4:2 b4 c5 e5:3 f5 | e5:2 c5 b4 a4:4 | d5:2 e5 f5 a5:3 f5 | e5:7 - | f5:3 e5 c5:2 a4:2 | b4:3 c5 d5:2 b4:2 | e5:2 f5 e5 c5 b4 g#4:2 | a4:7 - | -:128', { vol: 0.24, pan: -0.15 }),
    P('utai', '-:64 | a4:3 b4 c5:2 b4:2 | a4:2 e4:5 - | f4:3 a4 b4:2 c5:2 | e5:7 - | f5:3 e5 c5:2 b4:2 | c5:2 a4:5 - | b4:2 c5 b4 a4:2 g#4:2 | a4:7 - | f5:4 e5:2 c5:2 | a4:3 c5 f5:4 | e5:4 c5:2 b4:2 | e5:7 - | f5:3 e5 c5:2 a4:2 | c5:2 b4 a4 e4:4 | f4:2 a4 b4 e5:2 g#4:2 | a4:7 -', { vol: 0.46 }),
    P('strings', arp('am am dm am f g e7 am am am dm am dm am e7 am f f c c dm am e7 am', 3, 'x:8'), { vol: 0.15 }), D(rep('kick - hat - rim - hat - | kick - hat kick rim - hat -', 12), { vol: 0.22 }) ] },
  minyo: { bpm: 124, name: '民謡ハウス 田植え編', parts: [
    D(rep('kick! kick! kick! kick!', 32), { u: 1, vol: 0.52 }), D(rep('- ohat - ohat - ohat - ohat', 32), { u: 0.5, vol: 0.2, pan: 0.2 }), D(rep('- clap - clap', 32), { u: 1, vol: 0.28 }),
    P('sbass', arp(rep('e5 e5 g5 a5', 8).replace(/ \| /g, ' '), 1, '- R - R - R o R'), { vol: 0.4 }), P('stab', rep('-:64 | - (e4 g4 b4) - (e4 g4 b4) -:2 (e4 g4 b4) - | - (e4 g4 b4) - (e4 g4 b4) -:2 (d4 g4 b4) - | - (d4 g4 b4) - (d4 g4 b4) -:2 (d4 g4 b4) - | - (e4 a4 c5) - (e4 a4 c5) -:2 (e4 a4 d5) - | -:32', 2), { vol: 0.24, pan: 0.25 }),
    P('shami', rep('e4 g4 a4 b4 a4 g4 e4 - | e4 g4 a4 b4 d5 b4 a4 g4 | d4 e4 g4 a4 g4 e4 d4 - | a4 a4 b4 a4 g4 a4 g4 e4', 8), { vol: 0.32, pan: -0.25 }),
    P('utai', '-:128 | e5:3 d5 b4:2 a4:2 | b4:6 -:2 | d5:3 b4 a4:2 g4:2 | a4:6 -:2 | e5:3 g5 e5:2 d5:2 | b4:2 d5 b4 a4:4 | g4:2 a4 b4 a4 g4 e4:2 | e4:6 -:2 | -:64', { vol: 0.42 }), D(rep('-:12 ha! - ha! - | -:12 sore! -:3', 8), { vol: 0.32, pan: 0.1 }) ] },
  agri: { bpm: 100, name: '農業ラジオのテーマ', parts: [
    P('marimba', arp('f c dm bb f c bb c', 4, '0 1 2 3 2 1 2 1'), { vol: 0.24, pan: 0.3 }), P('bass', arp('f c d bb f c bb c', 2, 'R:3 R v:2 R:2'), { vol: 0.28 }), D(rep('rim - shaker shaker rim - shaker -', 8), { vol: 0.12 }),
    P('accord', '-:32 | a4:3 c5 f5:2 e5:2 | d5:2 c5:2 g4:4 | bb4:3 d5 f5:2 d5:2 | c5:6 -:2', { vol: 0.14, pan: -0.3 }) ] },
  classic: { bpm: 104, name: '畦道のメヌエット', parts: [
    P('violin', 'd5:2 f#5 a5 g5 f#5 | e5:2 a4:4 | g5:2 b5 a5 g5 e5 | f#5:6 | b5:2 a5 g5 f#5 e5 | d5:2 e5:2 f#5:2 | e5:2 d5 c#5 b4 c#5 | d5:5 - | a5:2 c#6 b5 a5 g5 | f#5:2 d5:4 | b4:2 e5 d5 c#5 b4 | a4:6 | d5:2 e5 f#5 g5 a5 | b5:2 g5:2 e5:2 | f#5 e5 d5:2 c#5:2 | d5:5 -', { vol: 0.32, pan: -0.35 }),
    P('violin', arp('d a em d g d a d a d em a d g a d', 4, '0:2 1:2 2:2'), { vol: 0.15, pan: -0.1 }), P('cello', arp('d a e d g d a d a d e a d g a d', 2, 'R:4 v:2'), { vol: 0.32, pan: 0.3 }), P('harpsi', arp('d a em d g d a d a d em a d g a d', 3, '- 1 2 1 3 2'), { vol: 0.13, pan: 0.15 }) ] },
  // --- 短いもの
  j_victory: { bpm: 132, once: true, name: '一件落着', parts: [ D('hyo! - hyo! - taiko! taiko taiko! - | taiko! -:3 crash! -:3', { vol: 0.6 }), P('brass', '-:4 (d4 a4 d5) (d4 a4 d5) (e4 b4 e5):2 | (f#4 a4 d5 f#5):6! -:2', { vol: 0.45 }), P('shami', '-:4 a4 b4 d5 e5 | f#5! - d5! - -:4', { vol: 0.4, pan: -0.2 }), P('koto', '-:8 | d4:0.5 a4:0.5 d5:0.5 e5:0.5 f#5:0.5 a5:0.5 b5:0.5 d6:4', { vol: 0.35, pan: 0.3 }), P('bass', '-:4 a2:2 a2:2 | d2:6 -:2', { vol: 0.45 }) ] },
  j_fail: { bpm: 80, once: true, name: '不覚', parts: [ P('shami', 'e4! f4 e4 - b3 c4 b3 -', { vol: 0.5 }), P('shaku', '-:4 e5:2 c5 b4:5', { vol: 0.36 }), D('gong! -:3 taiko! -:3 gong -:5', { vol: 0.55 }) ] },
  j_ko: { bpm: 60, once: true, name: '気絶', parts: [ P('shaku', 'b4:2 a4 f4 e4:6', { vol: 0.42 }), P('strings', '(e3 b3 f4):4 (e3 a3 c4):6', { vol: 0.24 }), D('gong! -:5 hyo -', { vol: 0.55 }) ] },
  j_start: { bpm: 120, once: true, name: '任務開始', parts: [ D('hyo! hyo hyo hyo:0.5 hyo:0.5 hyo:0.5 hyo:0.5 taiko!', { vol: 0.55 }), P('shami', '-:6 e4:0.5 a4:0.5 b4!:3', { vol: 0.4 }) ] },
  j_fanfare: { bpm: 126, once: true, name: '発走', parts: [ P('trumpet', 'c5 c5:0.5 c5:0.5 f5:2 c5 f5 a5:2 | g5 f5 g5 a5 c6:4 | bb5:2 a5 g5 a5:2 f5 g5 | f5:6', { vol: 0.42, pan: -0.15 }), P('trumpet', 'a4 a4:0.5 a4:0.5 c5:2 a4 c5 f5:2 | e5 d5 e5 f5 g5:4 | g5:2 f5 e5 f5:2 d5 e5 | c5:6', { vol: 0.32, pan: 0.2 }), P('brass', '-:4 (f3 c4):4 | (c4 g4):8 | (bb3 f4):4 (c4 g4):4 | (f3 c4 f4):6', { vol: 0.28 }), D('snare snare:0.5 snare:0.5 snare:2 snare snare snare:2 | snare snare snare snare snare!:4 | snare:4 snare:0.5 snare:0.5 snare:0.5 snare:0.5 snare:2 | crash!:6', { vol: 0.24 }) ] },
  j_collect: { bpm: 140, once: true, name: '見つけた', parts: [ P('koto', 'd5:0.5 e5:0.5 f#5:0.5 a5:0.5 b5 a5 d6:3', { vol: 0.5 }), D('-:4 hyo!', { vol: 0.4 }) ] },
  // 午後五時の防災無線（拡声器の加工は audio.js 側）
  j_chime: { bpm: 72, once: true, name: '五時の鐘', parts: [ P('chime', 'c5:2 a4 f4 g4:2 d5:2 | c5:3 bb4 a4:4 | d5:2 bb4 g4 a4:2 e5:2 | f5:3 c5 a4:2 g4:2 | bb4:2 g4 e4 f4:2 a4:2 | g4:3 e4 f4:6', { vol: 0.6 }) ] },
};
export const RADIO = [
  { id: 'enka', name: 'こぶしFM 八重', track: 'enka', sub: '演歌ひとすじ' }, { id: 'minyo', name: '民謡ハウス局', track: 'minyo', sub: '踊れる田植え唄' },
  { id: 'agri', name: '農業ラジオ', track: 'agri', sub: '市況と天気と人生相談' }, { id: 'classic', name: 'あぜ道クラシック', track: 'classic', sub: '牛にも聴かせたい' },
];
/** 農業ラジオの原稿 */
export const AGRI_TALK = [
  '農業ラジオです。本日のきゅうり、曲がっております。繰り返します。曲がっております。', 'つづいて天気です。空をご覧ください。以上です。', '人生相談です。「隣の畑がよく見えます」。それは、よく見えるのです。',
  '大根の市況です。太いものは太く、細いものは細い一日でした。', 'お知らせです。暴走するシニアカーを見かけた方は、道をゆずってください。', '本日のことわざ。「抜いた大根は、戻らない」。では音楽をどうぞ。',
  'リゾート建設の説明会は、またしても延期です。理由は、畑です。', 'いのししが出ました。いのししの方も、びっくりしたそうです。',
];
const compiled = new Map();
/** 曲→{len(拍), ev:[{b,inst,m,d,v,pan,layer}]} */
export function compile(id) {
  if (compiled.has(id)) return compiled.get(id); const t = TRACKS[id]; if (!t) return null; const ev = []; let len = 0; const lens = [];
  for (const p of t.parts) { const q = parse(p.str, p.u, p.drum); lens.push(q.len); len = Math.max(len, q.len); }
  t.parts.forEach((p) => { const q = parse(p.str, p.u, p.drum); if (!q.len) return; const n = t.once ? 1 : Math.max(1, Math.floor(len / q.len + 1e-6));
    for (let k = 0; k < n; k++) for (const e of q.ev) ev.push({ b: e.b + k * q.len, inst: p.drum ? e.m : p.inst, m: p.drum ? 0 : e.m, d: e.d, v: e.v * p.vol, pan: p.pan, layer: p.layer }); });
  ev.sort((a, b) => a.b - b.b); const c = { id, len, ev, bpm: t.bpm, once: !!t.once, name: t.name, lens }; compiled.set(id, c); return c;
}

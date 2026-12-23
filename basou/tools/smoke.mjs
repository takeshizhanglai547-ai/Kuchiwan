#!/usr/bin/env node
// 統合の自動プレイテスト。独立した部分に分割し並列実行できる: node tools/smoke.mjs --part boot|drive|fight|live|mobile [--dist] [--web]
// live は test=1 を使わず、実際のrequestAnimationFrameと本物のキー入力で遊ぶ。
import path from 'node:path'; import fs from 'node:fs'; import { pathToFileURL } from 'node:url';
import { open, pw, ARGS, ROOT } from './shoot.mjs'; import { start } from './serve.mjs';
const arg = (k) => { const i = process.argv.indexOf('--' + k); return i < 0 ? null : process.argv[i + 1]; };
const part = arg('part') || 'boot', dist = process.argv.includes('--dist'), out = path.join(ROOT, '.shots/smoke'); fs.mkdirSync(out, { recursive: true });
let bad = 0; const ok = (c, m, x = '') => { if (!c) bad++; console.log(c ? 'ok  ' : 'FAIL', m, x); };
const T0 = Date.now();
if (part === 'live') {
  let srv = null, url; if (dist) url = pathToFileURL(path.join(ROOT, 'dist/basou.html')).href; else { const web = process.argv.includes('--web'); srv = await start({ root: web ? path.join(ROOT, 'dist/web') : ROOT, headers: web ? { 'Content-Security-Policy': "default-src 'self' blob: data:; script-src 'self' 'unsafe-inline' 'unsafe-eval' 'wasm-unsafe-eval' blob:; style-src 'self' 'unsafe-inline'; connect-src 'self' blob: data:; img-src 'self' data: blob:; font-src 'self' data:; worker-src 'self' blob:" } : {} }); url = srv.url + 'index.html'; }
  const b = await pw().chromium.launch({ args: ARGS }), p = await b.newPage({ viewport: { width: 320, height: 180 } }), errs = [];
  p.on('pageerror', (e) => errs.push(e.stack || e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto(url + '?quality=low&seed=3'); await p.waitForFunction(() => window.__game && ['title', 'play'].includes(window.__game.state), null, { timeout: 150000 });
  ok(true, 'タイトル到達', `${Date.now() - T0}ms`); await p.waitForTimeout(3000);
  await p.keyboard.press('Enter'); await p.waitForFunction(() => window.__game.state !== 'title', null, { timeout: 30000 }).catch(() => {});
  const st = () => p.evaluate(() => ({ s: __game.state, m: __game.missions?.active?.id, t: __game.time.t, x: __game.player.pos.x, z: __game.player.pos.z, f: __game.systems.describe().filter((s) => s.faulted).map((s) => s.name) }));
  ok((await st()).s !== 'title', 'Enterで開始', JSON.stringify(await st()));
  for (let i = 0; i < 25 && (await st()).s === 'cutscene'; i++) { await p.keyboard.press('Escape'); await p.waitForTimeout(2500); }
  if ((await st()).s === 'pause') { await p.keyboard.press('Escape'); await p.waitForTimeout(2500); }
  const a = await st(); await p.keyboard.down('KeyW'); await p.waitForTimeout(9000); await p.keyboard.up('KeyW'); const c = await st();
  ok(Math.hypot(c.x - a.x, c.z - a.z) > 0.5, '本物のWキーで歩く', JSON.stringify([a, c])); ok(c.f.length === 0, '停止したシステムなし', c.f.join());
  await p.screenshot({ path: out + '/live.png', timeout: 60000 }); ok(!errs.length, 'コンソールエラー0', errs.slice(0, 5).join('\n')); await b.close(); await srv?.stop();
} else {
  const s = await open({ w: 640, h: 360, quality: 'low', dist, touch: part === 'mobile' }); const E = (f, a) => s.page.evaluate(f, a); const state = () => E(() => __bs.state());
  let st = await state(); ok(st.state === 'play' && !st.failed.length && !st.faulted.length, '起動', JSON.stringify(st));
  if (part === 'boot') {
    const e = await E(async () => { const g = __game, r = {}; r.data = Object.entries(g.data).filter(([, v]) => !v).map(([k]) => k); r.assets = g.assets.stats; r.audio = !!g.audio; for (const h of [0, 6, 12, 18, 23]) { g.sky.setHour(h); __bs.step(5); } g.sky.setWeather('rain', 0); __bs.step(60); __bs.render(); const n = g.events.listenerCount(); g.systems.reset(); __bs.step(30); r.leak = g.events.listenerCount() - n; return r; });
    ok(!e.data.length, 'データ全読込', e.data.join()); ok(!e.assets.failed, '素材の読込失敗0', JSON.stringify(e.assets)); ok(e.leak === 0, 'リセットで購読が増えない', e.leak);
    const v = await E(() => { const g = __game, bad = []; for (const p of g.data.pois.pois) { g.player.teleport(p.x + Math.sin(p.heading) * 14, p.z + Math.cos(p.heading) * 14, p.heading + Math.PI); __bs.step(45); const y = g.player.pos.y, h = g.world.heightAt(g.player.pos.x, g.player.pos.z); if (!isFinite(y) || Math.abs(y - h) > 4) bad.push([p.id, +y.toFixed(1), +h.toFixed(1)]); } return bad; }); ok(!v.length, '全拠点の前に立てる', JSON.stringify(v));
  }
  if (part === 'drive') {
    const r = await E(() => { const g = __game, o = {}; for (const t of Object.keys(g.data.vehicles).filter((k) => g.data.vehicles[k].mass)) { g.player.teleport(25, -60, Math.PI); __bs.step(5); const v = g.vehicles.spawn(t, { x: 23.5, z: -66, heading: Math.PI, persistent: true }); __bs.step(30); v.enter(g.player, 0); __bs.step(30); const z0 = v.actor.pos.z; g.input.setVirtual('moveY', 1); __bs.step(300); g.input.setVirtual('moveY', 0); o[t] = [+(z0 - v.actor.pos.z).toFixed(0), g.player.vehicle === v]; if (g.player.vehicle) v.exit(g.player, { force: true }); __bs.step(5); g.vehicles.despawn(v); } return o; });
    for (const [k, [d, inside]] of Object.entries(r)) ok(d > 3, `${k} が5秒で北へ走る`, `${d}m 乗車=${inside}`);
  }
  if (part === 'fight' || part === 'mobile') {
    const r = await E(async () => { const g = __game, wait = () => new Promise((f) => setTimeout(f, 300)); g.player.teleport(25, 0, 0); let hit = 0, down = 0; g.events.on('actor:hit', () => hit++); g.events.on('actor:down', () => down++); __bs.step(60);
      let first = null; for (let i = 0; i < 6; i++) { const q = g.npcs.spawn('oyaji', { x: 25 + Math.sin(i) * 2, z: 2 + Math.cos(i) * 2, heading: 0, behavior: 'idle' }); first ||= q; } await wait(); for (const w of Object.keys(g.data.weapons)) { g.player.giveWeapon(w, 20); g.player.setWeapon(w); g.input.setVirtual('aim', 1); __bs.step(20); g.input.setVirtual('attack', 1); __bs.step(4); g.input.setVirtual('attack', 0); __bs.step(50); g.input.setVirtual('aim', 0); __bs.step(10); }
      { const n = first || g.npcs.spawn('oyaji', { x: g.player.pos.x + 0.9, z: g.player.pos.z, heading: 0, behavior: 'idle' }); await wait(); for (let i = 0; i < 25 && !n.ko; i++) { g.player.teleport(n.actor.pos.x - 0.9, n.actor.pos.z, Math.PI / 2); g.player.setWeapon('fist'); g.input.setVirtual('attack', 1); __bs.step(3); g.input.setVirtual('attack', 0); __bs.step(35); } }
      g.wanted.set(5); __bs.step(1200); const L = g.wanted.level; g.wanted.clear(); __bs.step(120); __bs.render(); return { hit, down, L, st: __bs.state() }; });
    ok(r.hit > 3, '武器が当たる', r.hit); ok(r.down > 0, '気絶させられる', r.down); ok(r.st.faulted.length === 0, '手配5で20秒、停止なし', JSON.stringify(r.st));
  }
  await s.page.screenshot({ path: `${out}/${part}.png`, timeout: 60000 }); ok(!s.errors.length, 'コンソールエラー0', [...new Set(s.errors)].slice(0, 5).join('\n')); if (s.warnings.length) console.log('WARN', [...new Set(s.warnings)].slice(0, 5).join('\n')); await s.close();
}
console.log(`${part}: ${bad ? 'SMOKE FAILED ' + bad : 'SMOKE PASSED'} ${((Date.now() - T0) / 1000).toFixed(0)}s`); process.exit(bad ? 1 : 0);

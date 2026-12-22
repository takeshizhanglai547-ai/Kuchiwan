#!/usr/bin/env node
// 場面を撮影: node tools/shoot.mjs --shot name[,name] --out DIR [--w 1280 --h 720] [--cam x,y,z --look x,y,z --fov 60] [--steps n] [--hour h] [--weather w] [--eval js] [--quality high] [--dist] [--touch]
import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath, pathToFileURL } from 'node:url';
import { start } from './serve.mjs';
const require = createRequire(import.meta.url);
export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export function pw() { try { return require('playwright'); } catch { for (const p of ['/opt/node22/lib/node_modules/playwright', '/usr/lib/node_modules/playwright', '/usr/local/lib/node_modules/playwright']) { try { return require(p); } catch { /* 次 */ } } throw new Error('playwright not found'); } }
export const ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'];
export async function open({ w = 1280, h = 720, quality = 'high', seed = 1, skip = true, dist = false, touch = false, extra = '' } = {}) {
  let server = null, base;
  if (dist) base = pathToFileURL(path.join(ROOT, 'dist/basou.html')).href; else { server = await start({ root: ROOT }); base = server.url + 'index.html'; }
  const browser = await pw().chromium.launch({ args: ARGS });
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch });
  const page = await ctx.newPage(); page.setDefaultTimeout(240000);
  const errors = [], warnings = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); else if (m.type() === 'warning' && !/GPU stall|swiftshader|GL Driver/i.test(m.text())) warnings.push(m.text()); });
  page.on('pageerror', (e) => errors.push('pageerror: ' + (e.stack || e.message)));
  page.on('requestfailed', (r) => { if (!/favicon/.test(r.url())) errors.push('requestfailed ' + r.url().slice(0, 120)); });
  await page.goto(`${base}?test=1&seed=${seed}&quality=${quality}${skip ? '&skip=1' : ''}${touch ? '&touch=1' : ''}${extra}`, { waitUntil: 'load', timeout: 240000 });
  try { await page.waitForFunction(() => window.__bs?.ready || document.querySelector('#boot pre'), null, { timeout: 240000 }); } catch (e) { console.error(errors.join('\n')); await browser.close(); await server?.stop(); throw e; }
  return { page, errors, warnings, close: async () => { await browser.close(); await server?.stop(); } };
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const a = { shot: ['village'], out: '.shots' }, v = process.argv.slice(2);
  for (let i = 0; i < v.length; i++) { const k = v[i].replace(/^--/, ''); if (['dist', 'touch', 'noskip'].includes(k)) a[k] = true; else { const x = v[++i]; a[k] = k === 'shot' ? x.split(',') : ['cam', 'look'].includes(k) ? x.split(',').map(Number) : ['out', 'weather', 'eval', 'quality'].includes(k) ? x : Number(x); } }
  fs.mkdirSync(a.out, { recursive: true });
  const t0 = Date.now(), s = await open({ w: a.w, h: a.h, quality: a.quality, dist: a.dist, touch: a.touch, skip: !a.noskip });
  console.log(`boot ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  try {
    for (const n of a.shot) {
      const t = Date.now(), st = await s.page.evaluate(([n, o]) => window.__bs.setShot(n, o), [n, { cam: a.cam, look: a.look, fov: a.fov, steps: a.steps, hour: a.hour, weather: a.weather, eval: a.eval }]);
      const f = path.resolve(a.out, n + '.png'); await s.page.screenshot({ path: f, timeout: 180000 });
      console.log(f, `${((Date.now() - t) / 1000).toFixed(1)}s`, JSON.stringify(st));
    }
  } finally { if (s.warnings.length) console.log('WARN', [...new Set(s.warnings)].slice(0, 10).join('\n')); if (s.errors.length) { console.log('ERRORS', [...new Set(s.errors)].slice(0, 15).join('\n')); process.exitCode = 1; } await s.close(); }
}

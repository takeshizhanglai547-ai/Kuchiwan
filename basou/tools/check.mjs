#!/usr/bin/env node
// 静的検査: バンドル可能・manifest実在・Math.random/Date.now禁止・JSON妥当・サイズ
import { build } from 'esbuild'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath, pathToFileURL } from 'node:url';
const R = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'); let bad = 0; const fail = (m) => { bad++; console.log('FAIL', m); };
const walk = (d) => fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]) : [];
try { await build({ entryPoints: [R + '/src/main.js'], bundle: true, write: false, format: 'esm', target: 'es2022', logLevel: 'silent', alias: { rapier: '@dimforge/rapier3d-compat' }, absWorkingDir: R }); console.log('ok bundle'); } catch (e) { for (const x of e.errors || [e]) fail('bundle: ' + x.text + ' ' + (x.location ? x.location.file + ':' + x.location.line : '')); }
for (const f of walk(R + '/src')) { fs.readFileSync(f, 'utf8').split('\n').forEach((l, i) => { if (/Math\.random|Date\.now/.test(l.replace(/\/\/.*/, ''))) fail(`${path.relative(R, f)}:${i + 1} Math.random/Date.now`); if (/グランド・?セフト|Grand Theft|ババア・?セフト/.test(l)) fail(`${path.relative(R, f)}:${i + 1} 他社名称`); }); }
const { MANIFEST, DATA } = await import(pathToFileURL(R + '/src/manifest.js').href); let bytes = 0;
for (const [id, e] of Object.entries(MANIFEST)) { const f = path.join(R, e.url); if (!fs.existsSync(f)) fail(`manifest ${id}: ${e.url} なし`); else bytes += fs.statSync(f).size; }
for (const d of DATA) { const f = `${R}/data/${d}.json`; if (!fs.existsSync(f)) { fail(`data/${d}.json なし`); continue; } try { JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { fail(`data/${d}.json: ${e.message}`); } }
console.log(`assets ${(bytes / 1e6).toFixed(2)} MB`); console.log(bad ? `CHECK FAILED (${bad})` : 'CHECK PASSED'); process.exit(bad ? 1 : 0);

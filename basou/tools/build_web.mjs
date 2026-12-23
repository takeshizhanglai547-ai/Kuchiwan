#!/usr/bin/env node
// 複数ファイル版（Web公開用）: dist/web/ に index.html, app.js, css, data, assets を書き出す
import { build } from 'esbuild'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath, pathToFileURL } from 'node:url';
const R = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), O = path.join(R, 'dist/web'); fs.rmSync(O, { recursive: true, force: true }); fs.mkdirSync(O, { recursive: true });
await build({ entryPoints: [R + '/src/main.js'], bundle: true, outfile: O + '/app.js', format: 'esm', target: 'es2022', minify: true, legalComments: 'none', alias: { rapier: '@dimforge/rapier3d-compat' }, absWorkingDir: R, define: { 'process.env.NODE_ENV': '"production"' } });
const cp = (f) => { const d = path.join(O, f); fs.mkdirSync(path.dirname(d), { recursive: true }); fs.copyFileSync(path.join(R, f), d); };
const { MANIFEST, DATA } = await import(pathToFileURL(R + '/src/manifest.js').href);
for (const e of Object.values(MANIFEST)) { cp(e.url); if (e.lo) cp(e.lo); } for (const d of DATA) cp(`data/${d}.json`); cp('css/main.css');
for (const m of fs.readFileSync(R + '/css/main.css', 'utf8').matchAll(/url\(["']?([^"')]+)["']?\)/g)) if (!m[1].startsWith('data:')) cp(path.join('css', m[1]));
let h = fs.readFileSync(R + '/index.html', 'utf8').replace(/<script type="importmap">[\s\S]*?<\/script>\s*/, '').replace('src/main.js', 'app.js'); fs.writeFileSync(O + '/index.html', h);
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]); let t = 0; for (const f of walk(O)) { const s = fs.statSync(f).size; t += s; console.log(s, path.relative(O, f)); } console.log('total', (t / 1e6).toFixed(2), 'MB');

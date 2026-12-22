#!/usr/bin/env node
// 造形確認の撮影: node view.mjs out.png "file=..&ids=.." [out2 "q2" ...] (環境変数 W,H)
import { pw, ARGS, ROOT } from '../../tools/shoot.mjs'; import { start } from '../../tools/serve.mjs'; import path from 'node:path';
const a = process.argv.slice(2), s = await start({ root: '/' }), b = await pw().chromium.launch({ args: ARGS }), p = await b.newPage({ viewport: { width: +(process.env.W || 1100), height: +(process.env.H || 700) } }); p.on('console', (m) => { if (m.type() === 'error') console.log('ERR', m.text()); }); p.on('pageerror', (e) => console.log('PERR', e.message));
for (let i = 0; i < a.length; i += 2) { let q = a[i + 1]; await p.goto(`${s.url}${ROOT.slice(1)}/tools/viewer.html?ui=0&${q}`); await p.waitForFunction(() => window.__ready, null, { timeout: 100000 }); await p.screenshot({ path: path.resolve(a[i]), timeout: 90000 }); console.log(a[i], JSON.stringify(await p.evaluate(() => ({ c: __info.calls, t: __info.tris, B: __info.B.map((v) => [v.x, v.y, v.z].map((q) => +q.toFixed(2))), cam: __info.cam })))); }
await b.close(); await s.stop();

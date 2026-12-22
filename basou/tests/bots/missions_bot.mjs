#!/usr/bin/env node
// 実ゲームを起動し、物語任務を全部クリアする。使い方: tools/heavy.sh node tests/bots/missions_bot.mjs [--ids m01,m02] [--fail] [--arrest] [--kind side|gp] [--verbose] [--shots DIR]
import { open } from '../../tools/shoot.mjs'; import { botMain } from './botcore.mjs';
const a = process.argv.slice(2), arg = (k) => { const i = a.indexOf('--' + k); return i >= 0 ? a[i + 1] : null; };
const s = await open({ w: 640, h: 360, quality: 'low' }); let bad = 0;
try {
  const kind = arg('kind') || 'story'; const ids = arg('ids')?.split(',') || await s.page.evaluate((k) => window.__bs.game.missions.list.filter((m) => m.kind === k).map((m) => m.id), kind);
  for (const id of ids) { const r = await s.page.evaluate(([src, o]) => (0, eval)(`(${src})`)(window.__bs, o), [botMain.toString(), { ids: [id], failTest: a.includes('--fail') || a.includes('--arrest'), arrest: a.includes('--arrest'), verbose: a.includes('--verbose') }]); for (const x of r.res) { if (!x.ok) bad++; console.log(x.ok ? 'OK  ' : 'FAIL', JSON.stringify(x)); } if (r.log.length) console.log(r.log.join('\n')); if (r.state?.faulted?.length) console.log('faulted', r.state.faulted); }
} finally { if (s.errors.length) { bad++; console.log('ERRORS', [...new Set(s.errors)].slice(0, 10).join('\n')); } if (s.warnings.length) console.log('WARN', [...new Set(s.warnings)].slice(0, 12).join('\n')); await s.close(); }
console.log(bad ? `BOT FAILED (${bad})` : 'BOT PASSED'); process.exit(bad ? 1 : 0);

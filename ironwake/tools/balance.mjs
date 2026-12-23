#!/usr/bin/env node
// tools/balance.mjs — how long the acts take and who wins (owner: stage lane).
//
//   node tools/balance.mjs [--bots skilled,passive] [--seeds 1,2,3] [--acts all | mt_squad,heavy] [--difficulty normal]
//                          [--rig nightjar|ironwake|caracal] [--god] [--mission] [--out dir] [--verbose]
//
//   default      every act on its own, from its checkpoint state (full AP, 3 kits)
//   --mission    the whole mission in one go (AP, kits and ammo carry over), no checkpoint
// Bots: tools/bots.mjs. Prints one line per run and min / median / max per bot and act.
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { start as startServer } from './serve.mjs';
import { CHROMIUM_ARGS, PAGE_TIMEOUT_MS } from './shoot.mjs';
import { installBots } from './bots.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const arg = (n, d) => { const i = argv.indexOf(n); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };
const ALL = ['mt_squad', 'relays', 'heavy', 'boss'];
const BOTS = arg('--bots', 'skilled,passive').split(','), SEEDS = arg('--seeds', '1,2,3').split(',').map(Number);
const ACTS = arg('--acts', 'all') === 'all' ? ALL : arg('--acts', 'all').split(','), DIFF = arg('--difficulty', 'normal');
const RIG = arg('--rig', '');
const GOD = argv.includes('--god'), MISSION = argv.includes('--mission'), OUT = path.resolve(arg('--out', path.join(ROOT, '.shots')));

/** One run in the page: an act on its own, or the acts in a row. */
function run([kind, seed, acts, god, diff, mission]) {
  const iw = window.__iw, g = iw.game, m = g.mission;
  iw.releaseAll();
  if (g.setDifficulty) g.setDifficulty(diff);
  g.params.seed = seed;                                    // (the bot's own dice)
  iw.startMission({ seed }); iw.godmode(god); iw.step(2, { render: false });
  const out = [];
  const hits = {}, off = g.events.on('actor:hit', (e) => { if (e.target === g.player) { const w = (e.hit.weapon || 'other'); hits[w] = (hits[w] || 0) + Math.round(e.result.damage); } });
  for (const id of acts) {
    if (!mission && id !== 'mt_squad') { iw.startMission({ seed }); iw.godmode(god); iw.step(2, { render: false }); m.forceStage(id); }
    else if (!mission) { iw.startMission({ seed }); iw.godmode(god); iw.step(2, { render: false }); }
    for (const k in hits) delete hits[k];
    const r = window.__bots.play({ kind, act: id, maxSteps: 60 * 400 });
    const T = g.enemies.telemetry;
    out.push({ kind, seed, act: id, ...r, won: r.over && r.status !== 'failed', by: { ...hits }, covers: T.mt.covers, mtStates: T.mt.stateSteps, ttk: T.mt.ttk });
    if (r.status === 'failed' || !r.over) break;
  }
  off(); iw.releaseAll();
  return out;
}

const server = await startServer({ root: ROOT });
const browser = await chromium.launch({ args: CHROMIUM_ARGS });
const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
const errors = [], rows = [];
page.on('console', (e) => { if (e.type() === 'error') errors.push(e.text()); });
page.on('pageerror', (e) => errors.push('pageerror: ' + (e.stack || e.message)));
try {
  await page.goto(`${server.url}index.html?test=1&seed=1${RIG ? '&rig=' + RIG : ''}`, { waitUntil: 'load', timeout: PAGE_TIMEOUT_MS });
  await page.waitForFunction(() => window.__iw && window.__iw.ready === true, null, { timeout: PAGE_TIMEOUT_MS + 60000 });
  await page.evaluate(installBots);
  for (const kind of BOTS) for (const seed of SEEDS) for (const acts of MISSION ? [ACTS] : ACTS.map((a) => [a])) {
    for (const r of await page.evaluate(run, [kind, seed, acts, GOD, DIFF, MISSION])) {
      rows.push(r);
      const by = Object.entries(r.by).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, v]) => `${k} ${v}`).join(', ');
      console.log(`${r.kind.padEnd(8)} seed ${r.seed} ${r.act.padEnd(9)} ${r.won ? 'WON ' : r.over ? 'LOST' : 'TIME'} ${String(r.seconds).padStart(6)} s  dmg ${String(r.damage).padStart(6)}  AP ${String(r.ap).padStart(5)} (min ${r.minAp})  kits ${r.kits}  qb ${r.qbs} hide ${r.hides} quiet ${r.quiet}s  covers ${r.covers}  [${by}]`);
    }
  }
  if (argv.includes('--verbose')) console.log((await page.evaluate(() => window.__bots.trace)).join('\n'));
} catch (e) { errors.push(e.stack || e.message); } finally { await browser.close(); await server.stop(); }
const med = (a) => { const b = [...a].sort((x, y) => x - y); return b.length ? b[Math.floor((b.length - 1) / 2)] : 0; };
console.log(`\nBALANCE (${RIG || 'ironwake'}, ${DIFF}${GOD ? ', godmode' : ''}${MISSION ? ', whole mission' : ', act by act'}): won / runs, seconds and damage as min-median-max`);
for (const kind of BOTS) for (const act of ACTS) {
  const R = rows.filter((r) => r.kind === kind && r.act === act); if (!R.length) continue;
  const f = (k) => `${Math.min(...R.map((r) => r[k]))}-${med(R.map((r) => r[k]))}-${Math.max(...R.map((r) => r[k]))}`;
  console.log(`${kind.padEnd(8)} ${act.padEnd(9)} ${R.filter((r) => r.won).length}/${R.length}  ${f('seconds')} s  damage ${f('damage')}  kits ${f('kits')}`);
}
if (MISSION) for (const kind of BOTS) console.log(`${kind}: finished the mission ${rows.filter((r) => r.kind === kind && r.act === 'boss' && r.won).length}/${SEEDS.length}`);
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'balance.json'), JSON.stringify({ rig: RIG || 'ironwake', difficulty: DIFF, god: GOD, mission: MISSION, rows, errors }, null, 1));
if (errors.length) { console.log('ERRORS:\n' + errors.slice(0, 8).join('\n')); process.exit(1); }

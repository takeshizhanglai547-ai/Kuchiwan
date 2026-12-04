'use strict';const {spawnSync}=require('node:child_process'),path=require('node:path'),assert=require('node:assert/strict');
const cases=[
 ['ally damage too high','companion_tactics_cpu','88_companion_tactics.js','DAMAGE=.075','DAMAGE=1'],
 ['old fragile ally HP','companion_tactics_cpu','88_companion_tactics.js','c.maxHp=r.maxHp=Math.max(1,p.maxHp)','c.maxHp=r.maxHp=28'],
 ['healing does not reach allies','companion_tactics_cpu','88_companion_tactics.js','const ratio=G.pickups.healingRatio(d.kind);','const ratio=0;'],
 ['no native ally commands','companion_tactics_cpu','88_companion_tactics.js','G.published.tick(c);','/* no native step */'],
 ['hero remains on flat floor','terrain_routes_cpu','54_command_moves.js','p.y=ctx.floor+Math.max(0,r.z/S);','p.y=Math.max(0,r.z/S);'],
 ['spikes have no collision','terrain_routes_cpu','99_terrain_routes.js',"hit(a,h,h.kind==='lava'?17:12);",'/* missing collision */;'],
 ['pangolin no longer spins','boss_signatures_cpu','49_boss_signatures.js',"angle:(t-12)*(cat==='roll'?.67:.35)",'angle:0'],
 ['burrow never hands off','enemy_arrivals_cpu','34_enemy_arrivals.js','if(s.age>=50)end(e);','if(false)end(e);']
];
for(const [name,suite,file,from,to]of cases){const r=spawnSync(process.execPath,[path.join(__dirname,suite+'.cjs')],{env:{...process.env,INU25D_CPU_MUTATION:JSON.stringify({file,from,to})},encoding:'utf8',timeout:120000,maxBuffer:1024*1024});assert.equal(r.status,1,name+' survived');assert.match(r.stderr,/AssertionError/,'must fail the behavior: '+r.stderr);assert(!r.stderr.includes('mutation target missing'),name);console.log('PASS detected '+name);}

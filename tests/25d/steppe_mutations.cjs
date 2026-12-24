'use strict';
const assert=require('node:assert/strict'),{spawnSync}=require('node:child_process'),path=require('node:path');
for(const [name,file,from,to,suite='steppe_commands_cpu']of [
 ['wrong air command','57_steppe_archer.js',"hadou:'gwFire',du:'gwAirRain'","hadou:'gwAirDown',du:'gwAirRain'"],
 ['premature rain','57_steppe_archer.js','at:ctx.clock+32','at:ctx.clock'],
 ['narrow rain','57_steppe_archer.js','x=q.left+(q.right-q.left)*','x=q.left+(q.right-q.left)*.2*'],
 ['no thunder pierce','57_steppe_archer.js',"if(q.gwKind!=='fire'&&q.gwKind!=='thunder')return 'remove'","if(true)return 'remove'"],
 ['short slide','57_steppe_archer.js','p.facing*6.8','p.facing*1.6'],
 ['no slide volley','57_steppe_archer.js','if(a.slideVolley>0&&','if(false&&'],
 ['no spiral lift','57_steppe_archer.js','p.vz=d.air?14.2:15.0','p.vz=0'],
 ['no air hover','57_steppe_archer.js','(d.hover||d.bomb&&a.air)','(false)'],
 ['no burning damage','57_steppe_archer.js','ctx.ranged(e,z.damage','ctx.ranged(e,0'],
 ['endless fire','57_steppe_archer.js','if(z.age>=z.duration)','if(z.age>=18000)'],
 ['wrong mounted ultimate','57_steppe_archer.js',"return p.mountT>0?'gwMountedUlt':'gwUlt'","return 'gwUlt'"],
 ['no revolving arrows','64_steppe_fx.js',"G.bus.on('archerOrbit',d=>","G.bus.on('disabledOrbit',d=>"],
 ['tilted falling arrows','63_champion_fx.js','p.vx??.1','p.vx||.1'],
 ['stale owner jobs','57_steppe_archer.js','delete p._gwState;tracked.delete(p);','tracked.delete(p);','steppe_integration_cpu'],
 ['dragged falling arrows','54_command_moves.js','for(const q of ctx.ref.projectiles)q.y-=delta;','','steppe_integration_cpu'],
 ['missing sword carry lift','57_kurokenshi.js','e.z=45;e.vx=e.vz=0','e.z=0;e.vx=e.vz=0','mecha_campaign_cpu']
]){const r=spawnSync(process.execPath,[path.join(__dirname,suite+'.cjs')],{env:{...process.env,INU25D_CPU_MUTATION:JSON.stringify({file,from,to})},encoding:'utf8',timeout:60000,maxBuffer:1024*1024});assert(r.status===1&&r.stderr.includes('AssertionError')&&!r.stderr.includes('mutation target missing'),name+' survived '+r.stderr.slice(-600));console.log('PASS detected '+name);}

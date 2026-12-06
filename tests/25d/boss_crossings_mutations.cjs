'use strict';const assert=require('node:assert/strict'),path=require('node:path'),{spawnSync}=require('node:child_process');
for(const [name,suite,file,from,to]of [
 ['no joint acting','boss_performance_cpu','49_z_boss_performance.js','rig.update=function(actor,dt=1/60){','rig.update=function(actor,dt=1/60){return update(actor,dt);'],
 ['no recoil','boss_performance_cpu','49_z_boss_performance.js',"G.bus.on('hit',d=>","G.bus.on('disabledHit',d=>"],
 ['persistent recoil','boss_performance_cpu','49_z_boss_performance.js','if(t>=26)','if(t>=2600)'],
 ['one attack pose','boss_performance_cpu','49_z_boss_performance.js',"variant=summon?'summon':shoot?","variant=true?'same':summon?'summon':shoot?"],
 ['uncut ground','crossings_cpu','99_z_crossings.js','function cutGround(o,holes){','function cutGround(o,holes){return;'],
 ['no real pit','crossings_cpu','99_z_crossings.js','return pitAt(x,z)?.bottom??floor;','return floor;'],
 ['no gap','crossings_cpu','99_z_crossings.js','gap:1.05+(r.index%3)*.12','gap:-.1'],
 ['free falls','crossings_cpu','99_z_crossings.js','r.hp-damage','r.hp'],
 ['fatal falls','crossings_cpu','99_z_crossings.js','r.hp=Math.max(1,r.hp-damage);','r.hp=0;'],
 ['no return from above','crossings_cpu','99_z_crossings.js','(1-ease(u))*2.8','0'],
 ['endless recovery','crossings_cpu','99_z_crossings.js','if(t>=48)','if(t>=4800)'],
 ['no recovery input guard','crossings_integration_cpu','99_z_crossings.js','if(!p._fallRecovery)return read.call(this,p,ctx);','return read.call(this,p,ctx);'],
 ['stale recovery','crossings_integration_cpu','99_z_crossings.js','for(const p of recovering)delete p._fallRecovery;',''],
 ['frozen ferry','crossings_cpu','99_world_steps.js','p.baseY+Math.sin(age*PI/150)*.40','p.baseY'],
 ['floating props','crossings_cpu','99_z_crossings.js','prop.x=prop.x<center?a-6.7:b+6.7','prop.x=prop.x'],
 ['damage after victory','crossings_integration_cpu','99_z_crossings.js','damage=G.scenes.play?.cleared?0:','damage=']
]){const r=spawnSync(process.execPath,[path.join(__dirname,suite+'.cjs')],{env:{...process.env,INU25D_CPU_MUTATION:JSON.stringify({file,from,to})},encoding:'utf8',timeout:90000,maxBuffer:1024*1024});assert(r.status===1&&r.stderr.includes('AssertionError')&&!r.stderr.includes('mutation target missing'),name+' survived '+r.stderr.slice(-700));console.log('PASS detected '+name);}

 'use strict';const {spawnSync}=require('node:child_process'),assert=require('node:assert/strict'),path=require('node:path');
for(const [name,suite,file,from,to]of [
 ['short sword reach','champion_combat_cpu','57_kurokenshi.js','reach:162,hh:108','reach:80,hh:108'],
 ['light ordinary damage','champion_combat_cpu','57_kurokenshi.js','act:[19,25],dmg:29','act:[19,25],dmg:9'],
 ['no greatsword leap','champion_combat_cpu','57_kurokenshi.js','p.vz=17.8','p.vz=0'],
 ['no slam splash','champion_combat_cpu','57_kurokenshi.js','shock(ctx,damage);',''],
 ['wrong ride duration','champion_combat_cpu','57_steppe_archer.js','p.mountT=600','p.mountT=3600'],
 ['no horse speed','champion_combat_cpu','57_steppe_archer.js','?2.55:1','?1:1'],
 ['no riding spear motion','champion_combat_cpu','57_steppe_archer.js','if(d.lance){Q.aRz=','if(false){Q.aRz='],
 ['no riding spear damage','champion_combat_cpu','57_steppe_archer.js','if(a.def.lance&&a.t>=','if(false&&a.t>='],
 ['free mounted invulnerability','champion_integration_cpu','57_steppe_archer.js','p.mountT=600;','p.mountT=600;p.invuln=9999;']
]){const r=spawnSync(process.execPath,[path.join(__dirname,suite+'.cjs')],{env:{...process.env,INU25D_CPU_MUTATION:JSON.stringify({file,from,to})},encoding:'utf8',timeout:90000,maxBuffer:1024*1024});assert(r.status===1&&r.stderr.includes('AssertionError')&&!r.stderr.includes('mutation target missing'),name+' survived '+r.stderr.slice(-700));console.log('PASS detected '+name);}

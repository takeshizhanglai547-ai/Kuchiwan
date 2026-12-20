'use strict';
const {spawnSync}=require('node:child_process'),path=require('node:path'),assert=require('node:assert/strict');
for(const [from,to,expect] of [
 ['contactRange=h.reach+','contactRange=99+','reach inu/dagger'],
 ['last+h.end+n*2','last+1+n*2','recovery inu/dagger'],
 ['h.start-(src.hold','h.start+1-(src.hold','startup inu/dagger'],
 ['move.pshot={...shot,speed,','move.pshot={...shot,speed:3,','velocity inu/chakram']
]){
 const r=spawnSync(process.execPath,[path.join(__dirname,'handles_cpu.cjs')],{encoding:'utf8',timeout:90000,env:{...process.env,INU25D_CPU_MUTATION:JSON.stringify({file:'88_weapon_arts.js',from,to})}});
 assert(r.status===1&&r.stderr.includes('AssertionError')&&r.stderr.includes(expect),'fault missed '+expect+' '+r.stderr.slice(0,300));
 console.log('PASS detected '+expect);
}

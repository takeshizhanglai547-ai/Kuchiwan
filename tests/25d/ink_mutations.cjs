'use strict';
const {spawnSync}=require('node:child_process'),path=require('node:path'),assert=require('node:assert/strict');
for(const [file,from,to,expect] of [
 ['50_combat.js','(bonus||0)/100','(bonus||0)/200','damage multiplier'],
 ['83_travel_book.js','bonus=pending;pending=0','bonus=0;pending=0','carry'],
 ['94_impact_ink.js',"add('impact',p","add('unused',p",'missing impact']
]){
 const r=spawnSync(process.execPath,[path.join(__dirname,'ink_cpu.cjs')],{encoding:'utf8',timeout:90000,env:{...process.env,INU25D_CPU_MUTATION:JSON.stringify({file,from,to})}});
 assert(r.status===1&&r.stderr.includes('AssertionError')&&r.stderr.includes(expect),'fault missed '+expect+' '+r.stderr.slice(0,320));
 console.log('PASS detected '+expect);
}

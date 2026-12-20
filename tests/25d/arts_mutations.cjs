'use strict';
const {spawnSync}=require('node:child_process'),path=require('node:path'),assert=require('node:assert/strict');
for(const [file,from,to,expect] of [
 ['88_weapon_arts.js','return .62+(max-.62)*extension(m);','return 1;','distant enemy hit'],
 ['88_weapon_handles.js','chain 0 16 22','chain 0 16 2','committed recovery'],
 ['99_zy_encounter_arts.js','(lap+ch-2)%11','0','move repeated in lap'],
 ['99_zy_encounter_arts.js','H.attack(back,cover,22)','H.stop(back)','pair committed complementary moves']
]){
 const r=spawnSync(process.execPath,[path.join(__dirname,'arts_cpu.cjs')],{encoding:'utf8',timeout:90000,env:{...process.env,INU25D_CPU_MUTATION:JSON.stringify({file,from,to})}});
 assert(r.status===1&&r.stderr.includes('AssertionError')&&r.stderr.includes(expect),'fault missed: '+expect+' '+r.stderr.slice(0,300));
 console.log('PASS detected '+expect);
}

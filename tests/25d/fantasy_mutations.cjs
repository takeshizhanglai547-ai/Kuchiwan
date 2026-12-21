'use strict';
const {spawnSync}=require('node:child_process'),path=require('node:path'),assert=require('node:assert/strict');
for(const [file,from,to,expect] of [
 ['83_travel_book.js','const q=deck.pop()','const q=deck[0]','repeat'],
 ['83_travel_book.js','results.length===5','results.length===4','five per event'],
 ['99_zz_landmarks.js','u>=72&&u<108','u>=20&&u<108','warning'],
 ['99_zz_landmarks.js','p.y>y+.46','p.y>=y','contact 0']
]){
 const r=spawnSync(process.execPath,[path.join(__dirname,expect==='five per event'?'mentor_cpu.cjs':'fantasy_cpu.cjs')],{encoding:'utf8',timeout:90000,env:{...process.env,INU25D_CPU_MUTATION:JSON.stringify({file,from,to})}});
 assert(r.status===1&&r.stderr.includes('AssertionError')&&r.stderr.includes(expect),'fault missed '+expect+' '+r.stderr.slice(0,300));
 console.log('PASS detected '+expect);
}

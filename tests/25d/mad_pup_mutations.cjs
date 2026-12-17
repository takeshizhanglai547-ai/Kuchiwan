'use strict';
const path=require('node:path'),{spawnSync}=require('node:child_process'),assert=require('node:assert/strict');
const mad='43_zy_mad_foes.js',casters='38_mystic_foes.js';
for(const [label,file,from,to]of [
 ['damage no longer grows',mad,'(1+.22*e.anger)/(1+.22*before)','1'],
 ['anger stuck on first face',mad,"nodes.get('focus').geometry=faces[k]","nodes.get('focus').geometry=faces[0]"],
 ['misses the new attack',mad,'e.madNext=e.anger;','e.madNext=0;'],
 ['unavoidable shockwave',mad,'y1:.72,dur:6','y1:5,dur:6'],
 ['no old campaign encounters',mad,"wave.foes.push(['madPup',1]);",''],
 ['same outfit throughout a journey',casters,'const [symbol,c]=looks[chapter-1]','const [symbol,c]=looks[0]'],
 ['old wizards in the folktales',casters,'Math.min(roster.length-1,lap-1)','Math.min(7,lap-1)']
]){
 const run=spawnSync(process.execPath,[path.join(__dirname,'mad_pup_cpu.cjs')],{
  encoding:'utf8',timeout:90000,maxBuffer:1024*1024,
  env:{...process.env,INU25D_CPU_MUTATION:JSON.stringify({file,from,to})}});
 assert(run.status===1&&run.stderr.includes('AssertionError')&&!run.stderr.includes('mutation target missing'),
  label+' survived or failed outside the assertions '+run.stderr.slice(-500));
 console.log('PASS detected '+label);
}

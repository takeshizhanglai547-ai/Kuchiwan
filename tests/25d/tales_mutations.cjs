'use strict';
const {spawnSync}=require('node:child_process'),path=require('node:path'),assert=require('node:assert/strict');
const cases=[
 ['43_tales_campaign.js','of chapters.entries()','of chapters.slice(0,4).entries()','complete journey'],
 ['43_tales_campaign.js','_taleCursor=index+1','_taleCursor=0','AI uses every technique'],
 ['43_tales_scenery.js',"c.def.sceneryEdition='storybook-craft-1'","c.def.sceneryEdition=''","crafted scenery loaded"],
 ['98_campaign_presentation.js',"if(e.def.taleShape){","if(false){","distinct phase visuals"],
 ['99_defeat_dialogue.js','farewells.push(s.tale.farewell)','farewells.push("いつものセリフ")','1 !== 5'],
 ['49_boss_signatures.js','if(G.tales)entries.push','if(false)entries.push','signature move registered']
];
for(const [file,from,to,message]of cases){
 const result=spawnSync(process.execPath,[path.join(__dirname,'tales_cpu.cjs')],{encoding:'utf8',env:{...process.env,INU25D_CPU_MUTATION:JSON.stringify({file,from,to})},timeout:90000});
 assert(result.status===1&&result.stderr.includes('AssertionError')&&result.stderr.includes(message),'mutation survived or failed for the wrong reason '+file+' '+result.stderr.slice(0,430));
 console.log('PASS caught '+message);
}

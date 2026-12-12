'use strict';const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{spawnSync}=require('node:child_process');
for(const [name,file,from,to]of [
 ['bosses repeat the first destination line','99_defeat_dialogue.js','return farewells[index];','return farewells[0];'],
 ['rescue never dispatches boss dialogue','30_foes.js','G.defeatDialogue?.line(e)||',''],
 ['puppies repeat one line','30_foes.js','PUP_THANKS[rescueSerial++%PUP_THANKS.length]','PUP_THANKS[0]'],
 ['late puppy borrows the next destination','99_defeat_dialogue.js','e._defeatStage??G.game?.stageIndex','G.game?.stageIndex']
]){const r=spawnSync(process.execPath,[path.join(__dirname,'defeat_dialogue_cpu.cjs')],{encoding:'utf8',env:{...process.env,INU25D_CPU_MUTATION:JSON.stringify({file,from,to})},timeout:90000,maxBuffer:1024*1024});assert(r.status===1&&r.stderr.includes('AssertionError')&&!r.stderr.includes('mutation target missing'),name+' survived or failed before assertions '+r.stderr.slice(-600));console.log('PASS detected '+name);}

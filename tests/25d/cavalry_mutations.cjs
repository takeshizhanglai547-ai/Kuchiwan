'use strict';const {spawnSync}=require('node:child_process'),assert=require('node:assert/strict'),path=require('node:path');
const changes=[
 ['missing placements','stage.waves[1].foes.push([id,1]);','/* omitted */','Expected values'],
 ['stationary vehicle','e.vx=active?aim.face*spec.speed*(G.game?.diff?.frenzy?1.12:1):0;','e.vx=0;','vehicle actually charges'],
 ['cosmetic gunfire','H.shoot(e,{kind:spec.kind', 'if(false)H.shoot(e,{kind:spec.kind','gunner fires while chassis moves'],
 ['missing lane warning','if(e.cool<=0&&H.token(e)&&H.attack(e,move,40)){warning(e);','if(e.cool<=0&&H.token(e)&&H.attack(e,move,40)){','visible lane warning']
];
for(const [name,from,to,failure]of changes){const r=spawnSync(process.execPath,[path.join(__dirname,'cavalry_cpu.cjs')],{encoding:'utf8',env:{...process.env,INU25D_CPU_MUTATION:JSON.stringify({file:'47_cavalry.js',from,to})}}),output=r.stdout+r.stderr;assert.notEqual(r.status,0,name);assert(output.includes(failure),name+' failed for unrelated reason: '+output);assert(!output.includes('SyntaxError'));console.log('PASS mutation detected: '+name);}

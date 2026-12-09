'use strict';const assert=require('node:assert/strict'),{spawnSync}=require('node:child_process'),path=require('node:path');
for(const [name,file,from,to]of [
 ['landing interrupts grab','99_world_steps.js',"touchdown&&['jump','idle','walk','land'].includes(r.state)&&!r.grabEnemy&&!r._kuroCarry&&!r._kuroThrow",'true'],
 ['stale holder stays valid','54_command_moves.js',"if(e.grabbedBy>0&&(r.grabEnemy!==e||", "if(false&&e.grabbedBy>0&&(r.grabEnemy!==e||"],
 ['carrier releases below terrace','34_enemy_arrivals.js','G.U.lerp(s.flightY,s.home.y+e.height+.50,u)','4.6-u*1.9'],
 ['native reactions ignore own floor','54_command_moves.js','return !ctx.referenceMovement?G.platforms?.reactionFrame?.(p,ctx):null;','return null;'],
 ['native throw exits phone arena','99_world_steps.js','if(t.entered&&!t.noClamp){const x=','if(false){const x='],
 ['missing access update','90_game.js','G.encounterAccess?.tick?.(ents,bounds);',''],
 ['buried foe stays buried','99_zzz_encounter_access.js','if(e.y<solid-.08)','if(false)'],
 ['body opacity stays zero','99_zzz_encounter_access.js','r._accessMaterials.some(s=>s.opacity>.1&&s.m.opacity<.05)','false'],
 ['root stays invisible','99_zzz_encounter_access.js','r._accessAlpha!==1||r.root.visible===false||lostMaterial','false'],
 ['offscreen entrant never recovers','99_zzz_encounter_access.js','if(n>180)','if(n>18000)'],
 ['ownerless invisibility never ends','99_zzz_encounter_access.js','if(n>120)','if(n>12000)'],
 ['recovery cheats away enemy HP','99_zzz_encounter_access.js','e.hp=hp;','e.hp=0;'],
 ['legitimate burrow exposed','99_zzz_encounter_access.js','if(e._mobArrival){if(G.time.tick-birth>180)', 'if(e._mobArrival){if(true)']
]){const r=spawnSync(process.execPath,[path.join(__dirname,'encounter_access_cpu.cjs')],{encoding:'utf8',env:{...process.env,INU25D_ACCESS_QUICK:'1',INU25D_CPU_MUTATION:JSON.stringify({file,from,to})},timeout:90000,maxBuffer:1024*1024});assert(r.status===1&&r.stderr.includes('AssertionError')&&!r.stderr.includes('mutation target missing'),name+' survived or startup failed '+r.stderr.slice(-700));console.log('PASS detected '+name);}

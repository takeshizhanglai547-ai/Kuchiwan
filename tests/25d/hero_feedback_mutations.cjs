'use strict';const {spawnSync}=require('node:child_process'),path=require('node:path'),assert=require('node:assert/strict');
for(const [name,suite,file,from,to]of [
 ['missing heavy launch','hero_reaction_cpu','58_hero_damage.js','r.vx=dir*distance*S/(trap?8.0:10.0)','r.vx=0'],
 ['missing hurt face','hero_reaction_cpu','58_hero_damage.js',"eyes:falling||d.heavy?'x':'sq'","eyes:'open'"],
 ['no puppy replacement','puppy_rescue_cpu','30_foes.js','G.foes.rescueRig?.(e)','null'],
 ['transparent puppy','puppy_rescue_cpu','31_zako.js','material.opacity=a;','material.opacity=.2;'],
 ['no ally rest','companion_rest_cpu','88_companion_tactics.js','ASSIST_GAP=240','ASSIST_GAP=0'],
 ['missing blade cue','blade_sound_cpu','71_action_sound.js',"play(name,p.x,p.companion?.16:.82,0);",'/* no blade audio */'],
]){const r=spawnSync(process.execPath,[path.join(__dirname,suite+'.cjs')],{env:{...process.env,INU25D_CPU_MUTATION:JSON.stringify({file,from,to})},encoding:'utf8',timeout:60000,maxBuffer:1024*1024});assert(r.status===1&&r.stderr.includes('AssertionError')&&!r.stderr.includes('mutation target missing'),name+' survived '+r.stderr.slice(-600));console.log('PASS detected '+name);}

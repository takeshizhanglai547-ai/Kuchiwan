 'use strict';const {spawnSync}=require('node:child_process'),path=require('node:path'),assert=require('node:assert/strict');
for(const [name,suite,file,from,to]of [
 ['no native landing','layered_routes_cpu','54_command_moves.js','G.platforms?.native(p,ctx,surfacePrev);',''],
 ['no solid walls','layered_routes_cpu','99_world_steps.js','if(!current||e.dead&&!e.rig?.rescued)return;','if(true)return;'],
 ['no chapter mages','layered_routes_cpu','99_world_steps.js','d.waves[1].foes.push([mage.mage,1]);',''],
 ['unbounded familiars','mystic_foes_cpu','38_mystic_foes.js','live.length>=2||total.length>=4||(e.summonCount||0)>=3','false'],
 ['no pain face','mystic_foes_cpu','49_enemy_reactions.js','e.hurtFaceUntil=G.time.tick+18','e.hurtFaceUntil=0'],
 ['stale rising tornado','residual_visuals_cpu','62_elemental_fx.js',"raw?.state==='attack'&&raw?.atk?.def.ntor","raw?.atk?.def.ntor"],
 ['no abandoned FX expiry','residual_visuals_cpu','62_elemental_fx.js','e.lease<=0||',''],
 ['dead reactive freeze','residual_visuals_cpu','90_game.js','e.team===1&&(e.dead||!e.publishedReactive)','e.team===1&&!e.publishedReactive'],
]){const r=spawnSync(process.execPath,[path.join(__dirname,suite+'.cjs')],{env:{...process.env,INU25D_CPU_MUTATION:JSON.stringify({file,from,to})},encoding:'utf8',timeout:90000,maxBuffer:1024*1024});assert(r.status===1&&r.stderr.includes('AssertionError')&&!r.stderr.includes('mutation target missing'),name+' survived '+r.stderr.slice(-600));console.log('PASS detected '+name);}

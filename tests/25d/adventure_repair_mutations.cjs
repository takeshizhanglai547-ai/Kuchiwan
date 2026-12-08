'use strict';const assert=require('node:assert/strict'),path=require('node:path'),{spawnSync}=require('node:child_process');
for(const [name,suite,file,from,to]of [
 ['orphaned grab on departure','encounter_recovery_cpu','54_command_moves.js','releaseActor(p){G.elementalFx','releaseActor(p){return;G.elementalFx'],
 ['removed owner freezes enemy','encounter_recovery_cpu','90_game.js','if(e.team===1)G.published?.reconcileFoe?.(e);',''],
 ['zero health not finalized','encounter_recovery_cpu','30_foes.js','if(!e.dead&&e.hp<=0&&!e._frenzyShift&&!e.transforming)','if(false)'],
 ['hidden corpse','encounter_recovery_cpu','50_combat.js','t.rig?.setAlpha?.(1);if(t.rig?.root)','if(t.rig?.root)'],
 ['buried puppy','encounter_recovery_cpu','30_foes.js','e.y=e.py=Math.max(0,floor);','e.y=e.py=0;'],
 ['underground spawn','encounter_recovery_cpu','30_foes.js','if(Number.isFinite(support)&&e.y<support)','if(false)'],
 ['removal counted forever','encounter_recovery_cpu','00_core.js','&& !e.removeMe && (e.hp==null||e.hp>0)','&& (e.hp==null||e.hp>0)'],
 ['depth bypass around stairs','adventure_paths_cpu','99_zz_adventure_paths.js','p.d=depth;','p.d=2.35;'],
 ['thin walls can be tunneled','adventure_paths_cpu','99_world_steps.js','const dx=e.x-old.x,dz=e.z-old.z;','if(!inside(p,e.x,e.z,radius))continue;const dx=e.x-old.x,dz=e.z-old.z;'],
 ['blocked depth drags shots','adventure_paths_cpu','99_world_steps.js','const refund=(e.z-p.z)*60;','const refund=0;'],
 ['no high branch','adventure_paths_cpu','99_zz_adventure_paths.js',"put('loft',a+w*.53,-1.55,Math.min(4.2,w*.75),1.10,height+.85,'loft');",''],
 ['small trap artwork','large_traps_cpu','99_world_steps.js','h.moving=moving;','moving.scale.setScalar(.25);h.moving=moving;'],
 ['terrain suppresses big reaction','large_traps_cpu','58_hero_damage.js','const trap=!!info.trapImpact','const trap=false'],
 ['weak pendulum push','large_traps_cpu','58_hero_damage.js','/(trap?8.0:10.0)','/(trap?100.0:10.0)'],
 ['hero leaves viewport','large_traps_cpu','58_hero_damage.js','if(d?.trap&&!d.edgeHit','if(false&&d?.trap&&!d.edgeHit']
]){const r=spawnSync(process.execPath,[path.join(__dirname,suite+'.cjs')],{env:{...process.env,INU25D_REPAIR_QUICK:'1',INU25D_CPU_MUTATION:JSON.stringify({file,from,to})},encoding:'utf8',timeout:120000,maxBuffer:1024*1024});assert(r.status===1&&r.stderr.includes('AssertionError')&&!r.stderr.includes('mutation target missing'),name+' survived '+r.stderr.slice(-700));console.log('PASS detected '+name);}

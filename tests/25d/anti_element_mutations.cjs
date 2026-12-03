'use strict';const {spawnSync}=require('node:child_process'),path=require('node:path'),assert=require('node:assert/strict');
const cases=[
 ['no actual jump','anti_air_motion_cpu.cjs','44_boss_defense.js','actor.vy=G.U.clamp(Math.sqrt(Math.max(2.4,aim.y-.5)*.024),.27,.37);','actor.vy=0;','actual enemy jumps'],
 ['missing dedicated pose','anti_air_motion_cpu.cjs','48_anti_air_motion.js','const v=sample(actor);if(!v)return;','const v=sample(actor);if(v)return;','assert(b.rig.antiPose)'],
 ['generic cone fire','elemental_fx_cpu.cjs','62_elemental_fx.js','const flameGeo=flameGeometry()','const flameGeo=new T.ConeGeometry(.5,1,8)','seven sculpted flame tongues'],
 ['missing lightning branches','elemental_fx_cpu.cjs','62_elemental_fx.js','[[-1,4],[1,8]]','[]','branched, jagged lightning'],
 ['missing native effect connection','elemental_fx_cpu.cjs','54_command_moves.js','G.elementalFx?.native(p,ctx.ref.hazards,ctx.ref.player,ctx.lane,S);','void 0;','actual native action creates tornado']
];
for(const [name,suite,file,from,to,reason]of cases){const r=spawnSync(process.execPath,[path.join(__dirname,suite)],{encoding:'utf8',env:{...process.env,INU25D_CPU_MUTATION:JSON.stringify({file,from,to})}}),out=r.stdout+r.stderr;assert.notEqual(r.status,0,name+' must fail');assert(out.includes(reason),name+' failed for unrelated reason: '+out);assert(!out.includes('SyntaxError'));console.log('PASS mutation detected: '+name);}

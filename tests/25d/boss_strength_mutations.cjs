'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{spawnSync}=require('node:child_process');const root=path.resolve(__dirname,'../..');
for(const [name,file,from,to]of [
 ['previous soft boss HP','92_encounter_balance.js','frenzy?3.65:3.35','frenzy?2.02:2.02'],
 ['normal finisher bypasses armour','44_boss_defense.js','if(info?.armorBreak&&!e.pending&&!e.atk)return false;\n return true;','if(info?.armorBreak&&!e.pending&&!e.atk)return false;\n return (info?.power||1)<3||!!(e.pending||e.atk);'],
 ['native melee armour freezes boss time','54_command_moves.js','source.noStop=source.bossArmor||','source.noStop='],
 ['late native finisher reintroduces freeze','52_published_fighter.js','!context.ranged&&!context.noStop||','!context.ranged||'],
 ['direct melee hitstop remains','50_combat.js','!(armored&&t.def?.boss)&&!G.bossDefense?.ranged(t,info)','!G.bossDefense?.ranged(t,info)'],
 ['retaliation never advances','44_boss_defense.js','e.cool=Math.min(e.cool,6);','e.cool=e.cool;'],
 ['retaliation drops phase cleanup','44_boss_defense.js','boss._meleePressure=0;boss._meleeLast=-999;',''],
 ['HP scales repeatedly','92_encounter_balance.js','if(!e||e._campBalance)return e;','if(!e)return e;']
]){
 const code=fs.readFileSync(path.join(root,'inu25d/src',file),'utf8');assert(code.includes(from),name+' target missing');new vm.Script(code.replace(from,to));
 const r=spawnSync(process.execPath,[path.join(__dirname,'boss_strength_cpu.cjs')],{cwd:root,encoding:'utf8',timeout:60000,env:{...process.env,INU25D_CPU_MUTATION:JSON.stringify({file,from,to})}});
 assert(r.status===1&&r.stderr.includes('AssertionError')&&!r.stderr.includes('mutation target missing'),name+' survived or fixture failed: '+r.stderr.slice(-500));console.log('PASS detected '+name);
}

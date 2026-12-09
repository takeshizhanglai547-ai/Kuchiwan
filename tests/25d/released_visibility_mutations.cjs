'use strict';const assert=require('node:assert/strict'),{spawnSync}=require('node:child_process'),path=require('node:path'),fs=require('node:fs');
for(const [name,suite,file,from,to]of [
 ['released native grab never retires','released_grabs_cpu','54_command_moves.js',"e.controlled&&e.state==='grabbed'&&e.grabbedBy===0","false&&e.controlled&&e.state==='grabbed'&&e.grabbedBy===0"],
 ['body ancestors stay hidden','body_visibility_cpu','99_zzz_encounter_access.js','o.visible=true;','o.visible=false;'],
 ['late animation alpha escapes repair','body_visibility_cpu','99_zzz_encounter_access.js','if(e.team===1&&!e.dead&&!e.removed&&!e.rig?.rescued)visible(e);',''],
 ['helper bodies bypass access repair','body_visibility_cpu','99_zzz_encounter_access.js','e.hp<=0||!e.rig','e.hp<=0||e.ignoreForClear||!e.rig'],
 ['separation happens after access repair','body_visibility_cpu','90_game.js',"separate(ents);\n    // Body separation can push a foe across a solid ledge's footprint. Check\n    // access after that final position change, before any model is drawn.\n    G.encounterAccess?.tick?.(ents,bounds);","G.encounterAccess?.tick?.(ents,bounds);separate(ents);"],
 ]){
 const raw=fs.readFileSync(path.join(__dirname,'../../inu25d/src',file),'utf8'),target=raw.includes('\r\n')?from.replace(/\n/g,'\r\n'):from;
 const r=spawnSync(process.execPath,[path.join(__dirname,suite+'.cjs')],{encoding:'utf8',env:{...process.env,INU25D_RELEASE_QUICK:'1',INU25D_CPU_MUTATION:JSON.stringify({file,from:target,to})},timeout:90000,maxBuffer:1024*1024});
 assert(r.status===1&&r.stderr.includes('AssertionError')&&!r.stderr.includes('mutation target missing'),name+' survived or failed before assertions '+r.stderr.slice(-800));console.log('PASS detected '+name);
}

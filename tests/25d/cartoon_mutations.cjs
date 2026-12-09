'use strict';const assert=require('node:assert/strict'),path=require('node:path'),{spawnSync}=require('node:child_process');
for(const [name,suite,file,from,to]of [
 ['missing hit reaction','cartoon_reactions_cpu','49_zz_cartoon_reactions.js',"G.bus.on('hit',impact)","G.bus.on('disabledHit',impact)"],
 ['no rendered compression','cartoon_reactions_cpu','49_zz_cartoon_reactions.js','body.scale.y*=1-squash+elongate;',''],
 ['no rendered body bend','cartoon_reactions_cpu','49_zz_cartoon_reactions.js','body.rotation.z-=sign*bend;',''],
 ['never-ending reaction','cartoon_reactions_cpu','49_zz_cartoon_reactions.js','if(t>38)','if(t>3800)'],
 ['ranged stunlocks boss','cartoon_reactions_cpu','49_zz_cartoon_reactions.js','&&!d.ranged&&!d.grab&&heavy','&&!d.grab&&heavy'],
 ['no melee accent','cartoon_reactions_cpu','49_zz_cartoon_reactions.js','G.hitStop=Math.max(G.hitStop,(d.power||1)>=3?3:2);',''],
 ['lost native hit strength','cartoon_reactions_cpu','54_command_moves.js','power:source.impactPower','power:1'],
 ['double rider recoil','cartoon_reactions_cpu','49_zz_cartoon_reactions.js','kit.rider._cartoonSuppressed=true;',''],
 ['invisible comic marks','cartoon_reactions_cpu','49_zz_cartoon_reactions.js','mark.visible=true;','mark.visible=false;'],
 ['zero-size comic art','cartoon_reactions_cpu','49_zz_cartoon_reactions.js','mark.scale.setScalar(unit);','mark.scale.setScalar(0);'],
 ['static mushroom face','cartoon_reactions_cpu','49_zz_cartoon_reactions.js','cap.root.visible=true;','cap.root.visible=false;'],
 ['missing tailored bosses','boss_silhouettes_cpu','49_ya_boss_silhouettes.js','d.build=e=>build(c,e);',''],
 ['rounded waist returns','boss_silhouettes_cpu','49_ya_boss_silhouettes.js','[.25,.43,.28]','[.65,.43,.60]']
]){const r=spawnSync(process.execPath,[path.join(__dirname,suite+'.cjs')],{encoding:'utf8',env:{...process.env,INU25D_CARTOON_QUICK:'1',INU25D_CPU_MUTATION:JSON.stringify({file,from,to})},timeout:90000,maxBuffer:1024*1024});assert(r.status===1&&r.stderr.includes('AssertionError')&&!r.stderr.includes('mutation target missing'),name+' survived or failed at startup: '+r.stderr.slice(-700));console.log('PASS detected '+name);}

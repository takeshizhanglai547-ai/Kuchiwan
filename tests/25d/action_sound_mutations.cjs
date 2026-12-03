'use strict';
const {spawnSync}=require('node:child_process'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),vm=require('node:vm');const root=path.resolve(__dirname,'../..');
for(const [name,file,from,to,audio]of [
 ['missing native Mack routing','71_action_sound.js',"if(hero==='mack')sound=","if(false)sound="],
 ['missing grenade ground detonation','52_published_fighter.js','_pubHooks.explosion?.(pr.x,pr.glKind?LANE:pr.y,pr.blastR||90,pr.color,pr);',''],
 ['wrong grenade impact sound','71_action_sound.js',"d.grenade?'grenadeBlast'","d.grenade?'gunshot'"],
 ['sustain no longer follows visible effect','71_action_sound.js','const s=sustain[e.kind];','const s=null;'],
 ['lost duplicate-shot suppression','70_audio.js',"if(G.actionSound?.shot(d))return;","",true],
 ['phase two has no tempo rise','70_audio.js','rage?44:20','20',true],
 ['identical stage ensembles','70_audio.js',"stagePalettes.forEach(([lead,answer,comp,bass,drum],i)=>{","stagePalettes.forEach(([lead,answer,comp,bass,drum],i)=>{lead='pulse';answer='flute';comp='off:pizz';bass='bounce';drum='pop';",true]
]){
 const source=fs.readFileSync(path.join(root,'inu25d/src',file),'utf8');assert(source.includes(from),name+' target missing');new vm.Script(source.replace(from,to));
 const key=audio?'INU25D_AUDIO_MUTATION':'INU25D_CPU_MUTATION';const run=spawnSync(process.execPath,[path.join(__dirname,'action_sound_cpu.cjs')],{cwd:root,encoding:'utf8',timeout:60000,env:{...process.env,[key]:JSON.stringify({file,from,to})}});
 assert(run.status===1&&run.stderr.includes('AssertionError')&&!run.stderr.includes('mutation target missing'),name+' survived: '+run.stderr.slice(-500));console.log('PASS detected '+name);
}

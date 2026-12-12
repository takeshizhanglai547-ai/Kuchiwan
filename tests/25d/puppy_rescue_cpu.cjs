'use strict';const {fixture}=require('./enemy_choreography_cpu.cjs'),assert=require('node:assert/strict');
const f=fixture(),{G,p}=f;const vm=require('node:vm'),{readModule}=require('./input_cpu.cjs');for(const file of ['38_mystic_foes','49_enemy_reactions'])vm.runInContext(readModule(file+'.js'),f.env.c);const types=Object.keys(G.foes.types).filter(k=>!G.foes.types[k].terrainSentry);let checked=0;
for(const type of types){const e=G.foes.spawn(type,8,0,{entrance:'ready'});e.state='idle';e.entered=true;e.onGround=true;e.introDone=true;
 // The final emperor body is the rescuable one; earlier KO transitions remain.
 if(type==='emperor')e.form=3;
 G.combat.publishedDefeat(e,{src:p,dir:1});if(!e.dead){G.world.remove(e);continue;}
 let pop=null,speech=0,run=false,footMotion=false,x0=0,prior=null;const text=G.fx.text;G.fx.text=(word,x,y,z,style)=>{if(style==='say'&&/ありがとう|ワン|兄さん/.test(word))speech++;};
 for(let t=0;t<420&&!e.removed;t++){
  G.foes.tick(e);G.phys(e,{xmin:0,xmax:22,zmin:-2.4,zmax:2.4});e.animT++;e.rig.update(e,1/60);e.rig.root.position.set(e.x,e.y,e.z);e.rig.root.updateMatrixWorld(true);
  if(e.rig.rescued){if(pop===null){pop=t;x0=e.x;}assert(e.rig.root.getObjectByName('smiling-puppy-body'));let opaque=0;e.rig.root.traverse(o=>{if(o.isMesh&&!o.userData.isOutline&&o.visible&&o.material.opacity===1)opaque++;});assert(opaque>=5,type+' opaque puppy and paws');if(e.anim==='run'){run=true;const b=e.rig.root.getObjectByName('smiling-puppy-body'),leg=b.children.find(o=>o.type==='Group');if(leg){if(prior!==null&&Math.abs(leg.rotation.z-prior)>.01)footMotion=true;prior=leg.rotation.z;}}}
  G.world.sweep();assert.deepEqual(Array.from(G.errors),[]);
 }
 G.fx.text=text;assert(pop!==null&&pop<=42,type+' timely actual puppy swap '+pop);assert(speech>=1,type+' gratitude bubble');assert(run&&footMotion,type+' articulated puppy run');assert(Math.abs(e.x-x0)>1,type+' leaves its defeat position');assert(e.removed,type+' exits and disposes');checked++;G.combat.clear();
}
assert(checked>90);console.log('PASS '+checked+' enemy/boss types: bounded rescue delay, real opaque smiling puppy, gratitude, articulated run, movement and disposal');

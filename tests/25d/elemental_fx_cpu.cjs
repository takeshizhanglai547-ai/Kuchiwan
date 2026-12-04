'use strict';const {scene}=require('./motion_visual_cpu.cjs'),{readModule}=require('./input_cpu.cjs'),vm=require('node:vm'),assert=require('node:assert/strict');
function fixture(hero='nuko',foes=[]){const f=scene(hero,false,foes);vm.runInContext(readModule('62_elemental_fx.js'),f.env.c);return f;}
{
 const f=fixture(),{G}=f,T=f.env.c.THREE;const fire=G.elementalFx.firePillar(3,.04,0),wind=G.elementalFx.emit('tornado',6,.05,0),bolt=G.elementalFx.lightning(9,0,0),beam=G.elementalFx.emit('beam',12,1,0,{length:9});
 G.fx.frame(.10);for(const e of [fire,wind,bolt,beam]){e.root.updateMatrixWorld(true);e.root.traverse(o=>assert(o.matrixWorld.elements.every(Number.isFinite)));}
 assert(fire.meshes[0].geometry.getAttribute('position').count>800,'seven sculpted flame tongues');assert(fire.materials[0].isShaderMaterial);assert(new T.Box3().setFromObject(fire.root).getSize(new T.Vector3()).y>3,'fire visibly towers above the hero');
 assert(wind.meshes.filter(m=>m.geometry.getAttribute('position').count>200).length>=3,'continuous helical air ribbons');const angle=wind.root.rotation.y;G.fx.frame(.05);assert(wind.root.rotation.y>angle);
 assert(bolt.meshes.filter(m=>m.geometry.type==='TubeGeometry').length>=9,'branched, jagged lightning with a white core');assert(new T.Box3().setFromObject(bolt.root).getSize(new T.Vector3()).y>6.8);assert(bolt.ground.visible);
 assert.equal(beam.meshes.length,3);assert(beam.materials.every(m=>m.isShaderMaterial));assert(beam.materials.every(m=>m.uniforms.time.value>0),'beam energy flows along the live clock');assert(fire.embers.isPoints,'rising sparks replace overlaid fire icons');assert(new T.Box3().setFromObject(beam.root).getSize(new T.Vector3()).x>8.9,'coherent luminous beam');
 const age=wind.age;G.paused=true;G.fx.frame(.2);assert.equal(wind.age,age);G.paused=false;G.fx.frame(3);assert.equal(G.elementalFx.debug().timed.length,0);console.log('PASS sculpted fire, helical tornado, sky-to-ground branched lightning and coherent beam geometry; pause/expiry');
}
{
 const {G,env}=fixture(),ray=G.fx.makeProjectile('beam');G.scene.add(ray.obj);ray.update({x:4,y:1,z:.3,vx:-.4,vy:.2,vz:.04,r:.25,age:12});ray.obj.updateMatrixWorld(true);
 const tip=ray.obj.children[0].localToWorld(new env.c.THREE.Vector3(1,0,0));assert(tip.distanceTo(new env.c.THREE.Vector3(4,1,.3))<1e-6,'visible laser tip matches the real projectile; trail stays behind');let disposed=0;ray.obj.children[0].children[0].material.addEventListener('dispose',()=>disposed++);ray.dispose();ray.dispose();assert.equal(disposed,1);assert.equal(G.elementalFx.debug().rays.length,0);console.log('PASS enemy laser trails follow real projectile direction/tip and dispose privately once');
}
for(const [hero,slot,kind]of [['nuko','down','fire'],['nuko','up','tornado'],['nuko','du','lightning'],['nuko','dash','beam'],['mack','down','fire']]){
 const actual=fixture(hero,[36,90]),baseline=scene(hero,false,[36,90]),seen=new Set();for(const f of [actual,baseline]){f.motion(slot);f.key('KeyJ');f.step();f.key('KeyJ',false);for(let i=0;i<220;i++){f.step();f.G.fx.frame(1/60);if(f===actual)for(const e of [...f.G.elementalFx.debug().timed,...f.G.elementalFx.debug().hazards])seen.add(e.kind);}}
 assert(seen.has(kind),hero+' '+slot+' actual native action creates '+kind);assert.deepEqual(JSON.parse(JSON.stringify(actual.trace())),JSON.parse(JSON.stringify(baseline.trace())),'visuals preserve native damage/action timing');actual.G.bus.emit('scene',{});assert.equal(actual.G.elementalFx.debug().hazards.length,0);console.log('PASS actual '+hero+'/'+slot+' displays '+kind+' with identical native combat trace');
}
{
 const {G,p}=fixture();let disposed=0;for(let i=0;i<80;i++){G.time.tick++;const e=G.elementalFx.emit('fire',i*2,0,0);e.materials[0].addEventListener('dispose',()=>disposed++);}assert.equal(G.elementalFx.debug().timed.length,24);assert.equal(disposed,56);const h={kind:'ptwister',x:360,y:200,t:1,life:210,dir:1};G.elementalFx.native(p,[h],{},200,60);assert.equal(G.elementalFx.debug().hazards.length,1);G.elementalFx.native(p,[],{},200,60);assert.equal(G.elementalFx.debug().hazards.length,0);G.fx.clear();assert.equal(disposed,80);assert.equal(G.elementalFx.debug().timed.length,0);console.log('PASS bounded effects, moving native vortex lifecycle, scene clear and exact material cleanup');
}
module.exports={fixture};

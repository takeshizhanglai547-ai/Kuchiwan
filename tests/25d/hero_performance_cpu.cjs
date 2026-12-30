'use strict';
// Compare the visible skeleton and the untouched native simulation separately.
const assert=require('node:assert/strict'),vm=require('node:vm');
const {game}=require('./published_harness.cjs'),{readModule}=require('./input_cpu.cjs');
function sample(hero,command,face=1,baseline=false){
 const f=game(hero,{actualRig:true,air:command==='air',face,foes:[face*52]});
 const {G,p,env}=f;
 for(const file of ['88_equipment_visuals','88_weapon_arts','88_weapon_handles','94_hero_combat_fx'])
  vm.runInContext(readModule(file+'.js'),env.c);
 if(face<0)f.step(12); // let the visual turn finish before comparing opposite stances
 if(baseline)G.publishedMotion.performance=null;
 if(command==='dash')f.motion('dash');
 const key=command==='ult'?'KeyO':'KeyJ';
 f.key(key);f.step();f.key(key,false);
 const frames=[],rig=p.rig;
 for(let i=0;i<240&&p.publishedMotion;i++){
  f.step();
  const m=p.publishedMotion;if(!m)break;
  const x=o=>o.getWorldPosition(new env.c.THREE.Vector3()).sub(rig.root.position).x*face;
  const q=rig.st.Q;
  frames.push({time:m.time,tip:x(rig.tip),paw:x(rig.n.handR),body:x(rig.n.hips),chest:q.twist,knee:q.lLz});
 }
 assert(frames.length>3,hero+' '+command);
 assert(frames.every(r=>Object.values(r).every(Number.isFinite)),hero+' invalid matrix');
 return {frames,hits:JSON.stringify(f.trace().hits)};
}
const span=(frames,k)=>Math.max(...frames.map(r=>r[k]))-Math.min(...frames.map(r=>r[k]));
for(const face of [1,-1]){
 const {frames}=sample('inu','normal',face);
 assert(span(frames,'tip')>.7&&span(frames,'paw')>.39,'arm and blade cross the silhouette');
 assert(span(frames,'body')>.09&&span(frames,'chest')>.7,'shift from rear leg then lead from hips');
 assert(frames.some(r=>r.time>=4&&r.time<=8&&r.tip>.90),'contact occurs inside first sword active interval');
}
for(const [hero,command] of [
 ['inu','normal'],['inu','air'],['inu','dash'],['inu','ult'],['shima','normal'],
 ['guard8','normal'],['watch','normal'],['nuko','normal'],['wanden','normal'],
 ['mack','normal'],['kuro','normal'],['genghis','normal'],['trio','normal']
]){
 const a=sample(hero,command),b=sample(hero,command,1,true);
 assert.equal(a.hits,b.hits,hero+' '+command+' native hit timing/damage');
 if(hero!=='trio')assert.notDeepEqual(a.frames,b.frames,hero+' '+command+' motion layer must affect joints');
}
console.log('PASS mirrored blade/paw/hip travel, attack poses and hit timing for all ten heroes');

// Cloth vertices are animated per player, even when both slots use Innu.
{
 const f=game('inu',{actualRig:true}),a=f.p.rig,b=f.G.playerCtl.create('inu',7,0).rig;
 const cloth=a.n.cape.cloth,other=b.n.cape.cloth;
 const positions=g=>g.getAttribute('position').array;
 f.step(2);
 const initial=positions(cloth).slice(),rest=positions(other).slice();
 assert.notEqual(cloth,other);
 f.key('KeyJ');f.step(12);f.key('KeyJ',false);
 const now=positions(cloth);
 assert(now.subarray(0,17*3).every((x,i)=>x===initial[i]),'shoulder seam stays pinned');
 assert(now.some((x,i)=>Math.abs(initial[i]-x)>.025),'cloth follows the swing');
 assert(now.every(Number.isFinite)&&cloth.getAttribute('normal').array.every(Number.isFinite));
 assert.deepEqual(positions(other),rest,'co-op cloth is independent');
 let released=0;
 other.addEventListener('dispose',()=>released++);
 b.dispose();
 assert.equal(released,1);
}
console.log('PASS pinned shoulders, moving hem, separate co-op cape and geometry release');

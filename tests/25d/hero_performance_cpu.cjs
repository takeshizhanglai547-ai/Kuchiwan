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

// The original Innu silhouette and expressions must survive every non-attack pose.
{
 const f=game('inu',{actualRig:true}),rig=f.p.rig,{THREE:T}=f.env.c;
 const colors=node=>{
  const mesh=node.isMesh?node:node.children[0],c=mesh.geometry.getAttribute('color');
  const values=new Set(),sample=new T.Color();
  for(let i=0;i<c.count;i++)values.add(sample.fromBufferAttribute(c,i).getHexString());
  return values;
 };
 for(const [name,color]of Object.entries({body:'6f9fe0',head:'fff8e6',earL:'efe0b8',cape:'e0503e',wpn:'bfe8ff'})){
  assert(colors(rig.n[name]).has(color),'original '+name+' color');
 }
 assert.equal(rig.tip.position.y,.64);
 assert(rig.n.eyes.visible&&!rig.n.mouth.visible);
 for(const [anim,lean,pitch]of [['idle',.04,.8],['run',.24,.8],['jump',-.05,.8],['pose',-.08,-.85]]){
  rig.update({anim,published:true,face:1,animT:3,vx:.08,vy:.11,onGround:anim!=='jump',flashT:0},1/60);
  assert.equal(rig.st.Q.lean,lean,anim+' lean');
  assert.equal(rig.st.Q.wz,pitch,anim+' sword');
  rig.setAlpha(.3);rig.setAlpha(1);
  assert(!rig.n.mouth.visible&&rig.brows.every(b=>!b.arch.visible),anim+' classic face after fade');
 }
 f.key('KeyJ');f.step(4);f.key('KeyJ',false);
 assert(rig.brows.some(b=>b.arch.visible),'attack expression retained');
 f.step(80);
 assert(!rig.n.mouth.visible&&rig.brows.every(b=>!b.arch.visible),'classic face returns after the strike');
}
console.log('PASS classic Innu equipment, non-combat poses, attack expression and return to idle');

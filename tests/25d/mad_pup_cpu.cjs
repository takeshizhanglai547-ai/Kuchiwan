'use strict';
const {fixture}=require('./boss_combat_harness.cjs'),{readModule}=require('./input_cpu.cjs');
const vm=require('node:vm'),assert=require('node:assert/strict'),crypto=require('node:crypto');
function setup(){
 const f=fixture();
 for(const name of ['38_mystic_foes','43_snail_models','43_snail_campaign','43_tales_campaign','43_zy_mad_foes',
  '49_enemy_choreography','49_enemy_reactions','49_zz_cartoon_reactions','99_terrain_routes','99_world_steps','99_zzz_encounter_access'])
  vm.runInContext(readModule(name+'.js'),f.env.c,{filename:name});
 return f;
}
function digest(geometry){
 const h=crypto.createHash('sha256');
 for(const attr of ['position','color'])h.update(Buffer.from(geometry.attributes[attr].array.buffer));
 return h.digest('hex');
}
function ready(e){
 Object.assign(e,{state:'idle',cool:0,entered:true,inv:0,flashT:0,stun:0,onGround:true});
}
function endAttack(G,e){
 G.foes.h.release(e);e.pending=null;G.combat.cancel(e);ready(e);
}
function attack(G,e){
 G.foes.tick(e);
 assert(e.pending?.t>0,'AI gives the player time to evade');
 return e.pending.def;
}
{
 const f=setup(),{G,p,n}=f;
 const a=f.spawn('madPup',.82),b=f.spawn('madPup',3.4),faces=[],strikeDamage=[];
 ready(a);const nodes=a.rig.kit.nodes;
 a.rig.update(a);assert(nodes.get('tongue').visible,'cheerful starting face');
 a.onBeforeHit=()=>false;
 assert.equal(G.combat.damage(a,10,{src:p}),false);delete a.onBeforeHit;
 assert.equal(a.anger,0,'a blocked hit cannot trigger anger');
 for(let k=0;k<=3;k++){
  if(k){
   assert(G.combat.damage(a,2,{src:p,dir:1,power:1,kind:'blunt'}));
   a.rig.update(a);assert(nodes.get('hurt').visible,'pain expression on impact');
   G.time.tick+=41;G.hitStop=0;ready(a);
  }
  assert.equal(b.anger,0,'other pups remain independent');
  a.rig.update(a);assert.equal(nodes.get('idle').visible,true);
  assert.equal(nodes.get('fume').visible,k>0);assert.equal(nodes.get('steam1').visible,k===3);
  faces.push(digest(nodes.get('idle').geometry));
  const choices=new Set();let basic;
  for(let j=0;j<5;j++){
   const m=attack(G,a);choices.add(m.id);
   if(m.id==='mad_paw')basic=m;
   if(j===0)assert.equal(m.id,['mad_paw','mad_spin','mad_rush','mad_slam'][k]);
   endAttack(G,a);
  }
  assert.equal(choices.size,k+1,'each hit unlocks another move');
  assert(basic,'earlier attacks remain available');
  p.inv=n.player.invuln=0;n.player.state=p.state='idle';
  const before=p.hp;G.combat.start(a,basic);
  for(let t=0;t<25;t++)G.combat.tick();
  strikeDamage.push(before-p.hp);endAttack(G,a);
 }
 assert.equal(new Set(faces).size,4,'four distinct visible face geometries');
 assert(strikeDamage[0]>0&&strikeDamage.every((v,i)=>i===0||v>strikeDamage[i-1]),'actual native hero damage grows at every level '+strikeDamage);
 const peak=a.atkMul;
 for(let i=0;i<8;i++)G.combat.damage(a,1,{src:p});
 assert.equal(a.atkMul,peak,'further hits cannot scale damage without bound');
 G.combat.damage(a,10000,{src:p});assert(a.dead);
 let rescued=false;for(let i=0;i<420&&!a.removed;i++){G.foes.tick(a);a.rig.update(a);G.phys(a,G.stage.bounds());G.world.sweep();rescued||=!!a.rig.rescued;}
 assert(rescued&&a.removed,'a furious pup still turns into a rescued puppy and runs off');
 assert.deepEqual(Array.from(G.errors),[]);
 console.log('PASS 4 expressions, 1/2/3/4 AI choices, native paw damage '+strikeDamage.join(' < ')+', bounded anger and rescue');
}
{
 const f=setup(),e=f.spawn('madPup',.76);
 f.key('KeyJ');f.step();f.key('KeyJ',false);f.step(34);
 assert(e.hp<e.maxHp&&e.anger>0,'published Innu sword actually triggers anger');
 console.log('PASS a real native hero attack provokes the pup');
}
// Let the AI commit and finish each unlocked attack. The earthquake has a real
// vertical limit so its visual warning can be answered with a jump.
for(const [hits,air]of [[1,false],[2,false],[3,false],[3,true]]){
 const f=setup(),{G,p,n}=f,e=f.spawn('madPup',.86);
 for(let i=0;i<hits;i++)G.combat.damage(e,1,{src:p});
 ready(e);G.hitStop=0;p.inv=n.player.invuln=0;
 const before=p.hp,start=e.x;
 const move=attack(G,e);let wind=false,swing=false,moved=false;
 if(air){p.y=2;p.onGround=false;n.player.z=120;n.player.state='jump';}
 for(let t=0;t<96;t++){
  G.time.tick++;G.foes.tick(e);G.combat.tick();G.phys(e,G.stage.bounds());e.rig.update(e,1/60);
  wind||=!!e.pending;swing||=!!e.rig.attackPose&&!e.pending;moved||=start-e.x>.8;
  if(!e.atk&&!e.pending)break;
 }
 assert(wind&&swing,move.id+' has both a warning and articulated attack');
 if(hits===2)assert(moved,'rush carries the pup forward');
 if(air)assert.equal(p.hp,before,'an airborne hero clears the shockwave');
 else assert(p.hp<before,move.id+' reaches the grounded hero');
 assert.deepEqual(Array.from(G.errors),[]);
}
console.log('PASS spin, moving rush and slam connect. Jumping clears the slam.');
{
 const f=setup(),{G}=f,visited=new Set(),stageLooks=new Set(),lapDesigns=new Map();
 for(const [i,d]of G.stages.entries()){
  // Use real campaign wave rows; scenery is covered separately by the route suite.
  G.stage.info=d;G.stage.index=G.game.stageIndex=i;const lap=d.lap||1;
  if(d.waves.some(w=>w.foes.some(row=>row[0]==='madPup')))visited.add(lap);
  if(lap===9)assert(d.waves.some(w=>w.foes.some(row=>row[0]==='madPup')),'new stage includes a mad pup');
  const crest=[];
  for(const [wave,kind,prop,mark]of [[1,'Mage','staff','finial'],[2,'Summoner','book','rune']]){
   const id=d.waves[wave].foes.find(row=>row[0].startsWith('mystic'+kind))?.[0];
   assert.equal(id,'mystic'+kind+lap,'right spellcaster for stage '+i);
   const e=f.spawn(id,1.45);ready(e);e.rig.update(e);e.rig.root.updateMatrixWorld(true);
   const nodes=e.rig.kit.nodes;
   for(const key of ['head','hat','diadem','collar',prop,mark]){
    const node=nodes.get(key);assert(node?.visible&&node.material.opacity>.9&&node.matrixWorld.elements.every(Number.isFinite),key+' visible '+i);
   }
   assert.equal(nodes.get(prop).parent,nodes.get('arm1'));assert.equal(nodes.get(mark).parent,nodes.get(prop));
   crest.push(digest(nodes.get(mark).geometry));
   stageLooks.add(digest(nodes.get('hat').geometry)+digest(nodes.get('diadem').geometry)+kind);
   G.world.remove(e);
  }
  assert.equal(crest[0],crest[1],'the two local roles share an emblem');
  if(!lapDesigns.has(lap))lapDesigns.set(lap,new Set());
  assert(!lapDesigns.get(lap).has(crest[0]),'no identical magical props within a journey: '+i);
  lapDesigns.get(lap).add(crest[0]);
 }
 assert.equal(stageLooks.size,112,'each stage and role has a different headdress');
 assert.equal(visited.size,9,'mad pups encountered in all journeys');
 assert.deepEqual(Array.from(G.errors),[]);
 console.log('PASS 56 stage rosters, 112 distinct caster outfits and hand-held magical props, mad pup across 9 journeys');
}

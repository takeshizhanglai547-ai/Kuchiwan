'use strict';
const assert=require('node:assert/strict'),vm=require('node:vm'),{readModule}=require('./input_cpu.cjs');
function include(f,...files){for(const file of files)vm.runInContext(readModule(file+'.js'),f.env.c,{filename:file});}
{
 const f=require('./boss_combat_harness.cjs').fixture('wanden'),{G,n,p}=f;
 include(f,'88_equipment_visuals','88_weapon_arts','88_weapon_handles');
 G.cam.viewRange=()=>[0,15];assert(n.equipStock('kusarigama2',true));
 const edge=f.spawn('wanhei',10),back=f.spawn('wanhei',-2),other=f.spawn('wanhei',7,2.3);
 const joints=[],reach=[];
 f.key('KeyJ');
 for(let t=0;t<62;t++){
  f.step();f.key('KeyJ',false);p.rig.update(p,1/60);p.rig.root.updateMatrixWorld(true);
  joints.push(p.rig.n.armR.rotation.z);
  const v=G.equipmentVisual.inspect(p);
  if(v?.links?.visible)reach.push(v.weight.getWorldPosition(new f.env.c.THREE.Vector3()).x);
  if(t===12)assert.equal(edge.hp,edge.maxHp,'wind-up must not deal damage');
  if(t===39)assert.equal(n.player.state,'attack','committed recovery');
 }
 assert(edge.hp<edge.maxHp,'distant enemy hit');assert.equal(back.hp,back.maxHp);assert.equal(other.hp,other.maxHp);
 assert(Math.max(...reach)>14.65&&Math.max(...reach)<15.35,'weight reached screen edge');
 assert(Math.max(...joints)-Math.min(...joints)>.8,'physical swing');
 assert(!G.equipmentVisual.inspect(p).links.visible);assert.notEqual(n.player.state,'attack');
 console.log('PASS real chain cast, edge hit, lane/direction, hand rotation, recovery and retraction');
}
const f=require('./snail_campaign_harness.cjs').setup('inu',true),{G,p}=f;
include(f,'99_zy_encounter_arts');
const seen=new Map(),crests=new Set(),acts=new Set();
for(const [i,s] of G.stages.entries()){
 G.stage.load(i);G.game.stageIndex=i;
 const wave=s.waves.flatMap(w=>w.foes.map(([type])=>type));
 const lap=s.lap||1,previous=seen.get(lap)||new Set();
 let picked=false;
 for(const type of new Set(wave)){
  const b=f.spawn(type,.84);
  if(b.localMove){
   b.cool=0;const crest=b.rig.root.children.find(o=>o.name.startsWith('crest-'));
   assert(crest?.geometry?.attributes.position.count>50,'physical chapter clothing');
   crests.add(crest.geometry);
   assert(G.encounterArts.act(b)&&b.pending,'attack telegraphed');
   assert(!previous.has(b.pending.def.name),'move repeated in lap');previous.add(b.pending.def.name);seen.set(lap,previous);
   acts.add(b.pending.def.name);
   const m=b.pending.def;b.pending=null;G.combat.start(b,m);
   for(let t=0;t<m.len+2;t++){G.time.tick++;G.combat.tick();b.rig.update(b,1/60);}
   G.combat.clear();G.foes.h.release(b);picked=true;
  }
  G.world.remove(b);if(picked)break;
 }
 assert(picked,'stage '+i+' deploys a fighter with a new attack');
 G.stage.unload();
}
assert.equal(crests.size,56);assert.equal(acts.size,11);
console.log('PASS actual wave deployments across 56 stages; distinct costumes and attack patterns within each lap');
for(const [i,role]of [[11,'warp'],[12,'pair'],[13,'air'],[15,'air'],[27,'pair'],[37,'pair']]){
 G.stage.load(i);G.game.stageIndex=i;
 const b=f.spawn(G.stages[i].boss.type,2);G.bus.emit('bossIntro',{boss:b});
 for(let t=0;t<90;t++)G.foes.tick(b);
 assert.equal(b.artRole,role);b.cool=0;p.hp=p.maxHp;p.dead=false;
 const ally=G.encounterArts.partner(b);
 const ox=b.x;
 if(!ally)assert(G.encounterArts.act(b));
 if(role==='pair'){
  assert(ally?.pending&&b.pending&&ally.pending.def!==b.pending.def,'pair committed complementary moves');
  ally.dead=true;assert(!G.encounterArts.partner(b));G.world.remove(ally);
 }
 let height=0,shots=0;const shoot=G.combat.shoot;G.combat.shoot=function(o){if(o.owner===b)shots++;return shoot.call(this,o);};
 for(let t=0;t<85;t++){G.time.tick++;G.foes.tick(b);G.combat.tick();G.phys(b,G.stage.bounds());height=Math.max(height,b.y);}
 G.combat.shoot=shoot;
 if(role==='air')assert(height>1.75&&shots>=2,'aerial bombing');
 if(role==='warp')assert(Math.abs(b.x-ox)>1.4&&shots>=3,'teleport and volley');
 G.combat.clear();G.world.remove(b);G.stage.unload();
}
assert.deepEqual(Array.from(G.errors),[]);
console.log('PASS warp, aerial bombardment, three tag teams and survivor handoff');

'use strict';
const vm=require('node:vm'),assert=require('node:assert/strict');
const {fixture,place,step}=require('./encounter_access_harness.cjs');
const {ready}=require('./adventure_repair_harness.cjs');
const {readModule}=require('./input_cpu.cjs');
function add(f,names){
 for(const name of names)vm.runInContext(readModule(name+'.js'),f.env.c,{filename:name});
}
function scenario(hero){
 const f=fixture(hero,0,12),{G,p,n}=f;
 const saved=new Map();
 f.env.c.localStorage={getItem:k=>saved.get(k)||null,setItem:(k,v)=>saved.set(k,v)};
 add(f,['85_camp_state','99_breakable_outposts','99_building_loot','99_wall_impacts','99_z_impact_ground','99_impact_events']);
 const x=G.stages[0].waves[0].at;
 place(f,x);step(f);
 const a=G.stage.st.active;a.q=[];a.then=null;
 const e=ready(f,'wanhei',x+.53);
 e.hp=e.maxHp=600;e.cool=1000;
 const [left,right]=G.structures.pair,loot=[],impacts=[];
 G.bus.on('buildingDown',d=>loot.push(d));G.bus.on('wallSlam',d=>impacts.push(d));
 return Object.assign(f,{a,e,left,right,loot,impacts});
}
{
 const f=scenario('shima'),{G,p,e,right,left,loot,impacts}=f;
 f.key('KeyL');step(f);f.key('KeyL',false);step(f,3);
 f.key('KeyJ');step(f);f.key('KeyJ',false);
 assert.equal(right.damage,0,'no damage on release');
 step(f,20);assert.equal(right.damage,2);assert.equal(left.damage,0);
 assert.equal(impacts[0].enemy,e);assert(impacts[0].collapse);
 step(f,66);assert.equal(loot.length,1);
 assert(right.breakers.every(b=>!b.o.visible));assert(right.chest.o.visible);
 assert(right.rubble.count>15);assert(!right.wall.o.visible);
 const reward=G.world.ents.find(e=>e.type==='hiddenWeapon');assert(reward&&reward.delay===0);
 place(f,reward.x,reward.z,reward.y);step(f,3);
 assert(G.camp.profile().weapons.shima.length===1);
 assert.equal(G.structures.impact(impacts[0]),false);
 G.world.remove(e);step(f,30);assert(!G.stage.st.locked);
 assert(!left.wall.o.visible&&right.chest.o.visible);assert.equal(loot.length,1);
 assert(!G.errors.length);G.stage.unload();
 assert(!right.root.parent&&!left.root.parent&&!G.structures.active);
 console.log('PASS actual Shima launch → collapse → unique saved weapon → unlocked exit → cleanup');
}
{
 const f=scenario('inu'),{G,left,right,loot}=f,st=G.stage.st;
 const hit={x:left.x,y:.61,z:0,dir:-1,power:1};
 assert(G.structures.impact(hit));step(f,60);
 assert(left.split.o.visible&&left.seam.o.visible&&!left.chest.o.visible);
 assert.equal(loot.length,0,'minor slam cracks only');
 G.cam.usableW=()=>6.8;G.bus.emit('resize',{});step(f);
 assert.equal(left.x,st.lockA);assert.equal(right.x,st.lockB);
 assert.equal(left.damage,1);
 assert(G.structures.impact({...hit,x:left.x}));step(f,65);
 assert.equal(loot.length,1);assert(left.chest.o.visible);
 G.stage.load(0);assert(!left.root.parent&&!G.structures.active);
 console.log('PASS chip damage, lock refit, repeated hit, one reward and stage retry');
}
{
 const f=require('./snail_campaign_harness.cjs').setup('inu',true,true),{G,p}=f;
 add(f,['99_breakable_outposts']);
 let total=0;const laps=new Set();
 for(let i=0;i<G.stages.length;i++){
  G.stage.load(i);G.game.stageIndex=i;
  const st=G.stage.st;p.x=st.seq[0].at;G.stage.tick();G.structures.tick();
  const pair=G.structures.pair;assert(pair?.length===2);
  for(const s of pair){
   laps.add(s.lap);total++;assert(s.breakers.length===4);
   assert(G.structures.impact({dir:s.dir,x:s.x,y:.6,z:.3,power:2}));
  }
  for(let j=0;j<53;j++)G.structures.tick();
  for(const s of pair){
   s.root.updateMatrixWorld(true);
   s.root.traverse(o=>assert(o.matrixWorld.elements.every(Number.isFinite)));
   assert(s.chest.o.visible&&s.rubble.count>0);
  }
  G.stage.unload();assert(!G.structures.active);
 }
 assert.equal(laps.size,10);assert(!G.errors.length);
 console.log('PASS '+total+' outposts, all ten campaign designs, finite transforms and teardown');
}

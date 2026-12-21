'use strict';
const assert=require('node:assert/strict'),vm=require('node:vm');
const {readModule}=require('./input_cpu.cjs'),{fixture}=require('./boss_combat_harness.cjs');
function battle(hero,correct){
 const f=fixture(hero),{G,p}=f;
 for(const file of ['83_school_japanese','83_school_math','83_school_science','83_school_society','83_school_visuals','83_travel_book','94_impact_ink'])vm.runInContext(readModule(file+'.js'),f.env.c);
 const book=G.travelBook,fx=G.impactInk;
 G.bus.emit('stageStart',{index:0});
 if(correct){book.award(false);book.award(false);}
 const target=f.spawn('wanhei',1.4),seen=new Set();
 f.key('KeyJ');
 for(let i=0;i<65;i++){
  f.step();f.key('KeyJ',false);G.fx.frame(1/60);
  for(const e of fx.live)seen.add(e.type);
  if(fx.mesh?.visible){
   const g=fx.mesh.geometry;
   assert(g.drawRange.count>0&&g.drawRange.count<=g.attributes.position.count);
   assert(g.attributes.position.array.subarray(0,g.drawRange.count*3).every(Number.isFinite));
  }
 }
 assert(seen.has('impact'),'missing impact');
 assert(seen.has(({guard8:'quake',shima:'punch',mack:'shot',genghis:'shot',nuko:'shot'})[hero]||'slash'),hero);
 assert.equal(fx.live.length,0);
 assert.equal(book.percent({companion:true,team:0}),0);
 if(hero==='mack'){
  G.bus.emit('weaponExplosion',{ent:p,x:4,y:.7,z:0,radius:1.4});
  G.fx.frame(1/60);assert.equal(fx.live[0]?.type,'blast');
  for(let i=0;i<24;i++)G.bus.emit('weaponExplosion',{ent:p,x:4,y:.7,z:0});
  assert(fx.live.length<=10);G.fx.frame(.05);
  G.fx.clear();assert(!fx.mesh&&fx.live.length===0);
 }
 book.award(true);G.bus.emit('stageClear',{index:0});
 assert.equal(book.percent(p),0);G.bus.emit('stageStart',{index:1});
 assert.equal(book.percent(p),10,'carry');
 book.award(false);assert.equal(book.percent(p),30);
 G.bus.emit('stageStart',{index:2});assert.equal(book.percent(p),0,'stage expiry');
 assert.deepEqual(Array.from(G.errors),[]);
 return target.maxHp-target.hp;
}
for(const hero of ['inu','wanden','kuro','shima','guard8','mack','nuko','watch','genghis']){
 const plain=battle(hero,false),boost=battle(hero,true);
 assert(plain>0&&Math.abs(boost-plain*1.2)<1e-6,'damage multiplier '+hero);
}
console.log('PASS nine real attacks, +20% damage, +10% carry, +30% stack, stage expiry, ink geometry, explosion and cleanup');

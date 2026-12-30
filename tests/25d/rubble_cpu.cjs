'use strict';
const vm=require('node:vm'),assert=require('node:assert/strict');
const {readModule}=require('./input_cpu.cjs');
const {fixture,place,step}=require('./encounter_access_harness.cjs');
const {ready}=require('./adventure_repair_harness.cjs');
function setup(){
 const f=fixture('inu',0,12);
 for(const name of ['99_breakable_outposts','99_rubble'])
  vm.runInContext(readModule(name+'.js'),f.env.c,{filename:name});
 const {G}=f,hits=[],x=G.stages[0].waves[0].at;
 place(f,x);step(f);
 const wave=G.stage.st.active;
 wave.q=[];wave.then=null;
 for(const e of G.world.ents.slice())if(e.team===1)G.world.remove(e);
 G.bus.on('hit',d=>{if(d.src?.kind==='rubble')hits.push(d);});
 return Object.assign(f,{hits,x,scatter(kind,y=0,z=-2.4){G.bus.emit('wreck',{x,y,z,dir:1,kind});}});
}
{
 const f=setup(),{G,x,p,scatter,hits}=f;
 const a=ready(f,'wanhei',x-1.75),b=ready(f,'wanhei',x+2,.35),far=ready(f,'wanhei',x+7);
 const ghost=ready(f,'wanhei',a.x,a.z);ghost.intangible=true;
 const inv=ready(f,'wanhei',b.x,b.z);inv.inv=99;
 place(f,a.x,a.z);
 const before=[a,b,far,ghost,inv,p].map(e=>e.hp);
 scatter('house');
 G.rubble.tick();
 assert(!hits.length&&G.rubble.active>0);
 const debris=G.scene.getObjectByName('flying-rubble');
 assert.equal(debris.count,10);
 assert(debris.instanceMatrix.array.every(Number.isFinite));
 for(let i=0;i<70;i++)G.rubble.tick();
 assert.equal(G.rubble.active,0);assert.equal(debris.count,0);
 assert.equal(hits.length,2);
 assert.equal(before[0]-a.hp,24);assert.equal(before[1]-b.hp,24);
 assert.deepEqual([far,ghost,inv,p].map(e=>e.hp),before.slice(2));
 assert(!G.errors.length);
 console.log('PASS free-flying masonry, two soldier hits, one hit per body, invulnerability and no friendly fire');
}
{
 const f=setup(),{G,x,scatter,hits}=f;
 const dodger=ready(f,'wanhei',x-1.75),passer=ready(f,'wanhei',x+7);
 scatter('house');
 for(let i=0;i<5;i++)G.rubble.tick();
 assert(!hits.length);
 [dodger.x,passer.x]=[passer.x,dodger.x];
 for(let i=0;i<65;i++)G.rubble.tick();
 assert.equal(hits.length,1);assert.equal(hits[0].target,passer);
 scatter('vehicle');G.stage.load(1);assert.equal(G.rubble.active,0);
 assert(!G.errors.length);
 console.log('PASS debris intercepted by passing enemy after original target moved away; stage switch resets flight');
}
{
 const f=setup(),{G,x,hits,scatter}=f;
 const b=ready(f,'garm',x+1);
 const initial=b.hp;
 assert(b.def.boss);
 for(const kind of ['tree','pillar','vehicle']){
  scatter(kind,kind==='vehicle'?2.6:0);
  for(let i=0;i<70;i++)G.rubble.tick();
 }
 assert.equal(hits.length,3);
 assert.equal(initial-b.hp,36);
 assert(hits.every(d=>d.ranged&&d.armored));
 assert(!G.errors.length);
 console.log('PASS wood, stone and airborne shrapnel respect boss armour and damage cap');
}
{
 const f=setup(),{G,hits}=f;
 const s=G.structures.pair[1],e=ready(f,'wanhei',s.x-2,-.55);e.cool=900;e.hp=1;
 assert(G.structures.impact({dir:1,x:s.x,y:.6,z:-.3,power:2}));
 step(f,12);assert(!hits.length);
 step(f,70);
 assert.equal(hits.length,1);assert(e.dead);assert(!G.stage.st.locked);
 assert.equal(G.rubble.active,0);
 for(let i=0;i<20;i++)f.scatter('house');
 assert(G.rubble.active<=64&&G.rubble.active>0);
 G.stage.unload();assert.equal(G.rubble.active,0);assert(!G.scene.getObjectByName('flying-rubble'));
 assert(!G.errors.length);
 console.log('PASS treasury debris scores KO, wave unlocks, capped draw pool and teardown');
}

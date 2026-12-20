'use strict';
const assert=require('node:assert/strict'),vm=require('node:vm'),{readModule}=require('./input_cpu.cjs');
const {fixture}=require('./boss_combat_harness.cjs');
const timings=new Set(),seen=new Set(),poses=new Set(),ranges=new Set();
for(const hero of 'inu shima nuko guard8 watch wanden mack kuro genghis'.split(' ')){
 const f=fixture(hero),{G,n,p}=f;
 for(const file of ['88_equipment_visuals','88_weapon_arts','88_weapon_handles'])vm.runInContext(readModule(file+'.js'),f.env.c,{filename:file});
 G.cam.viewRange=()=>[p.x-5,p.x+10];
 for(const row of n.equipmentCatalog().filter(w=>w.eligible&&w.owner===hero)){
  const id=hero+'/'+row.id,h=G.handles.book.get(id);
  assert(h,id);assert(n.equipStock(row.id,true),id);seen.add(id);ranges.add(h.reach);timings.add(h.start+'/'+h.end);
  f.key('KeyJ');f.step();f.key('KeyJ',false);
  const a=n.player.atk,d=a.def;
  assert.equal(d.handling?.id,row.id,id);
  assert.equal(d.act[0]+(a.hold||0),h.start,'startup '+id);
  assert.equal(d.dur-d.act[1],h.end,'recovery '+id);
  if(!h.speed&&!d.castChain)assert.equal(d.contactRange,h.reach,'reach '+id);
  let fired=0,idle=0;
  const samples=[];
  for(let t=1;t<=100;t++){
   f.step();
   if(n.player.state!=='attack'){idle=t;break;}
   p.rig.update(p,1/60);
   if([Math.ceil(h.start*.65),h.start,h.start+d.act[1]-d.act[0]].includes(t)){
    const r=p.rig.n.armR.rotation;
    samples.push(...[r.x,r.y,r.z].map(x=>x.toFixed(3)));
   }
   if(!fired&&n.projectiles.length){
    fired=t;
    const q=n.projectiles[0];
    if(h.speed&&!q.boomer){
     assert.equal(Math.abs(q.vx),h.speed,'velocity '+id);
     assert(Math.abs(Math.abs(q.x-n.player.x)+q.life*h.speed-h.reach)<=h.speed+1,'range '+id+' '+q.life);
    }
   }
  }
  if(h.speed)assert.equal(fired,h.start,'shot '+id);
  assert.equal(idle,h.start+d.act[1]-d.act[0]+h.end,'idle '+id);
  assert(!samples.includes('NaN')&&samples.length>=6,id);
  poses.add(samples.join(','));
  for(let i=0;i<110;i++)f.step();
  const target=f.spawn('wanhei',Math.min(4.8,h.reach/60*.75||4));
  target.publishedReactive=true;
  f.key('KeyJ');f.step();f.key('KeyJ',false);
  for(let t=0;t<90&&target.hp===target.maxHp;t++)f.step();
  assert(target.hp<target.maxHp,'failed to damage enemy '+id);
  G.world.remove(target);
  for(let j=0;j<150;j++)f.step();
 }
 assert.deepEqual(Array.from(G.errors),[]);
}
assert.equal(seen.size,118);assert.equal(timings.size,118);assert.equal(ranges.size,118);assert.equal(poses.size,118,'motion');
console.log('PASS 118 first attacks, shot distances, startup, recovery, rig and return to idle');

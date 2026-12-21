'use strict';
const assert=require('node:assert/strict'),vm=require('node:vm'),{readModule}=require('./input_cpu.cjs');
const {fixture}=require('./boss_combat_harness.cjs');
const seen=new Set(),poses=new Set(),signatures=new Set();
for(const hero of 'inu shima nuko guard8 watch wanden mack kuro genghis'.split(' ')){
 const f=fixture(hero),{G,n,p}=f;
 for(const file of ['88_equipment_visuals','88_weapon_arts','88_weapon_handles'])vm.runInContext(readModule(file+'.js'),f.env.c,{filename:file});
 G.cam.viewRange=()=>[p.x-5,p.x+10];
 for(const row of n.equipmentCatalog().filter(w=>w.eligible&&w.owner===hero)){
  const id=hero+'/'+row.id,h=G.handles.book.get(id);
  assert(h,id);assert(n.equipStock(row.id,true),id);seen.add(id);
  const r=n.player;r.dim=1;
  assert.equal(n.cost(false),1);assert.equal(n.cost(true),1);
  f.key('KeyO');f.step();f.key('KeyO',false);
  assert.equal(r.dim,0,id);
  const samples=[];
  for(let t=0;t<480;t++){
   const d=p.publishedMotion?.def;
   if(d?.signature||['seven','gatling','mkRaid'].includes(p.publishedMotion?.id)){
    if(d?.signature)assert.equal(d.signature.id,row.id,id);
    signatures.add(id);
    if(t%4===0){
     p.rig.update(p,1/60);
     const q=p.rig.n.armR.rotation;
     samples.push(...[q.x,q.y,q.z].map(x=>x.toFixed(3)));
    }
   }
   f.step();
  }
  if(samples.length){assert(!samples.includes('NaN'),id);poses.add(samples.join(','));}
  assert.deepEqual(Array.from(G.errors),[]);
 }
}
console.log('Finisher motions',poses.size,signatures.size,'out of',seen.size,[...seen].filter(id=>!signatures.has(id)));
assert.equal(seen.size,118);
assert.equal(poses.size,118);
{
 const f=fixture('shima'),{G,n,p}=f;
 for(const file of ['88_equipment_visuals','88_weapon_arts','88_weapon_handles'])vm.runInContext(readModule(file+'.js'),f.env.c);
 n.equipStock('sansetsu',true);
 const enemy=f.spawn('wanhei',9);enemy.publishedReactive=true;
 f.key('KeyJ');f.step();f.key('KeyJ',false);
 for(let i=0;i<14;i++){assert.equal(enemy.hp,enemy.maxHp);f.step();}
 p.rig.update(p,1/60);
 const staff=G.equipmentVisual.inspect(p).staff;
 assert.equal(staff.children.length,3);
 const tip=staff.children[2].localToWorld(new f.env.c.THREE.Vector3(0,1,0));
 assert(Math.abs((tip.x-p.x)*p.face-11)<.05,'extended staff tip');
 assert(enemy.hp<enemy.maxHp,'staff contact');
}
console.log('PASS 118 one-stock ultimates and three jointed sections');

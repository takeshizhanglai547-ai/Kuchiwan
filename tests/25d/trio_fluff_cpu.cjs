'use strict';
const assert=require('node:assert/strict');
const {game}=require('./published_harness.cjs');
const {p,G,step}=game('trio',{actualRig:true,foes:[]});
const rig=p.rig,dogs=[rig,...rig.brothers];
step(2);
function load(){
 let calls=0,tris=0;
 rig.root.traverseVisible(o=>{
  if(!o.isMesh)return;
  calls++;tris+=(o.geometry.index?.count||o.geometry.attributes.position.count)/3;
 });
 return {calls,tris};
}
const base=load();
assert(base.calls<=45&&base.tris<36000,'the three pups used to need 45 calls and 93,360 triangles in this pose');
const pins=dogs.map(d=>d.pupFace.geometry);
assert.equal(new Set(pins).size,3,'each pup has its own star pin');
const coat=rig.n.head.geometry;
assert(dogs.every(d=>d.n.head.geometry===coat),'only one geometry for all three cloud coats');
const edgeCount=new Map(),v=coat.index.array;
for(let i=0;i<v.length;i+=3)for(let j=0;j<3;j++){
 const a=v[i+j],b=v[i+(j+1)%3],key=a<b?a+' '+b:b+' '+a;
 edgeCount.set(key,(edgeCount.get(key)||0)+1);
}
assert([...edgeCount.values()].every(n=>n===2),'closed surface, including the seam, prevents outline cracks');
const y=rig.n.head.scale.y;step(8);
assert.notEqual(rig.n.head.scale.y,y,'visible springy motion');
const spare=G.heroes.build('trio');
for(const count of [2,1,3]){
 p.trioCount=count;
 step(2);
 for(let j=0;j<count;j++)assert.equal(dogs[j].pupFace.geometry,pins[3-count+j]);
 assert.equal(spare.pupFace.geometry,pins[0],'a different trio keeps its own leader');
 assert.equal(rig.n.head.geometry,coat);
}
const head=rig.n.head;
head.geometry=rig.underHood;step(1);
assert(!pins.includes(rig.pupFace.geometry),'no detached pin when wearing a hood');
head.geometry=coat;step(1);assert.equal(rig.pupFace.geometry,pins[0]);
spare.dispose();
assert.deepEqual(load(),base);
assert.equal(G.errors.length,0);
console.log('PASS continuous coats, independent star pins, wardrobe, same draw budget and '+base.tris+' triangles in trio stance');

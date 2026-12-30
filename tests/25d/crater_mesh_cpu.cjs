'use strict';
const vm=require('node:vm'),assert=require('node:assert/strict');
const {readModule}=require('./input_cpu.cjs');
const {fixture}=require('./encounter_access_harness.cjs');
const f=fixture(),{env,G}=f,T=env.c.THREE;
for(const file of ['99_z_impact_ground','99_zzzz_skyway'])vm.runInContext(readModule(file+'.js'),env.c);
const active=()=>G.scene.getObjectByName('impact-terrain');
function ray(x,z){
 const caster=new T.Raycaster(new T.Vector3(x,6,z),new T.Vector3(0,-1,0));
 const meshes=active().children.filter(o=>o.name==='fractured-road');
 meshes.push(G.scene.getObjectByName('surround'));
 return caster.intersectObjects(meshes,false)[0]?.point.y;
}
function check(x,z){
 const y=ray(x,z),ground=G.terrain.heightAt(x,z);
 assert(Math.abs(y-ground-.002)<.006,'rendered surface '+y+' vs collider '+ground+' at '+x+', '+z);
}
let gorges=0;
for(const r of G.terrain.profiles){
 G.stage.load(r.index);
 const x=r.events.at(-1).at,z=.18;
 const belt=G.scene.getObjectByName('belt'),slope=G.scene.getObjectByName('continuous-painted-slope');
 assert(!active()&&belt.visible&&slope.visible);
 const sky=r.skyway;
 assert.equal(G.craters.strike(sky.ramps[0].x,0,2,0),false);
 assert.equal(G.craters.strike(x,z,2,2),false,'hit well above the ground');
 const crate=G.props.spawn('crate',x-.2,z);
 assert(G.craters.strike(x,z,2,0));
 assert.equal(crate.y,G.terrain.heightAt(crate.x,crate.z),'props follow the broken road');
 G.world.remove(crate);
 assert(!belt.visible&&!slope.visible);
 G.scene.updateMatrixWorld(true);
 check(x,z);check(x-.29,z+.39);check(x+.71,z-.58);
 assert(G.terrain.heightAt(x,z)<-.5);
 const h=r.hills[0],u=(h.topA+h.a)*.5;
 assert(G.craters.strike(u,.31,1.6,G.terrain.baseAt(u,.31)));
 check(u,.31);check(u+.461,.12);check(h.topA+.05,.23);
 const c=r.crossings?.[0];
 if(c){
  const mid=(c.a+c.b)*.5;
  assert.equal(ray(mid,c.z),undefined,'no invisible surface in a gap');
  assert.equal(G.craters.strike(mid,c.z,2,0),false);
  assert(G.craters.strike(c.a-.85,0,2,0));
  assert.equal(ray(mid,c.z),undefined);
  check(c.a-.68,-.05);gorges++;
 }
 if(r.index===0){
  let d=G.terrain.heightAt(x,z);
  assert(!G.craters.strike(x,z,2,d),'simultaneous hit');
  G.time.tick+=30;assert(G.craters.strike(x,z,2,d));
  const y=G.terrain.heightAt(x,z);assert(y<d);
  for(let i=0;i<20;i++){
   G.time.tick+=30;
   G.craters.strike(x-4-i*2.9,0,2);
  }
  assert.equal(G.terrain.heightAt(x,z),y,'oldest pit persists after FX recycling');
  check(x,z);
  G.stage.load(r.index);assert.equal(G.craters.offset(x,z),0);
  assert(!active()&&belt.visible);
 }
 G.stage.unload();assert(!active());assert.equal(G.craters.offset(x,z),0);
}
console.log('PASS '+G.terrain.profiles.length+' stages with ray-tested depressions on flat ground + slopes, '+gorges+' open gorges, repeat impacts, retry, cleanup');

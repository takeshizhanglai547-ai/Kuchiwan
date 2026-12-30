'use strict';
const assert=require('node:assert/strict');
const {fixture}=require('./enemy_choreography_cpu.cjs');
const f=fixture(),{G,env}=f,T=env.c.THREE;
const checkFinite=rig=>rig.root.traverse(n=>assert(n.matrixWorld.elements.every(Number.isFinite)));
for(const type of ['wanhei','kuroinu','lap5Boss5']){
 const foe=G.foes.spawn(type,8,0,{entrance:'ready'}),rig=foe.rig;
 foe.face=1;foe.state='idle';foe.entered=true;
 const def={id:'strike',pose:'slash',len:50,hits:[{at:10}]};
 foe.atk={t:0,def};
 function draw(t){
  foe.atk.t=t;rig.update(foe,1/60);rig.root.updateMatrixWorld(true);
  const pose=rig.attackPose,tip=rig.tip||pose.weapons[0];
  checkFinite(rig);assert.equal(foe.atk.t,t);
  return {pose,tip:tip.getWorldPosition(new T.Vector3()),arm:pose.arms[0].rotation.z};
 }
 const load=draw(0),strike=draw(10);
 assert.equal(load.pose.brace,1);assert.equal(strike.pose.contact,1);
 assert(strike.tip.x>foe.x+.32,type+' attack reaches in front, not along the depth axis');
 assert(strike.tip.x>load.tip.x+.69,type+' tip travels from windup to contact');
 if(type==='kuroinu'){
  assert.equal(strike.pose.weapons.length,1,'blade cannot rotate independently of sword grip');
  assert(strike.tip.y<load.tip.y-.45);
 }
 if(type==='wanhei')assert.equal(rig._r.face.geometry,rig._r.bp.face.squeeze);
 const after=draw(15),settle=draw(43);
 assert(after.pose.follow>.72&&settle.pose.power===0);
 assert(Math.abs(after.arm-strike.arm)>.15,type+' does not freeze on contact');
 const x=foe.x;
 for(let i=0;i<60;i++)draw(10);
 assert(Math.abs(draw(10).arm-strike.arm)<.01,type+' sampling the same swing cannot accumulate wrist rotation');
 assert.equal(foe.x,x);
 foe.atk=null;rig.update(foe,1/60);assert.equal(rig.attackPose,null);
 G.world.remove(foe);
}
console.log('PASS forward contact, weapon grip, effort face, follow-through and repeated pose sampling');
const reactions=require('./cartoon_reactions_cpu.cjs');
{
 const f=reactions.fixture(),e=reactions.ready(f,'wanhei'),{G,p}=f;
 const {bp,B}=e.rig._r,center=new f.env.c.THREE.Vector3();
 e.face=-1;e.anim='down';e.animT=12;e.state='down';e.onGround=true;e.y=0;
 const start=[e.x,e.y,e.z];
 G.platforms={floorAt:x=>Math.max(0,(x-e.x)*.27)};
 e.rig.root.position.set(...start);
 G.bus.emit('hit',{target:e,src:p,dmg:26,power:3,dir:1});
 let peakSlope=0;
 for(let frame=0;frame<28;frame++){
  G.hitStop=0;G.time.tick++;e.rig.update(e,1/60);
  B.head.localToWorld(center.fromArray(bp.headCenter));
  const floor=G.platforms.floorAt(center.x);
  peakSlope=Math.max(peakSlope,floor);
  assert(center.y>=floor+.20,'face above the uphill ground at frame '+frame);
  assert.deepEqual([e.x,e.y,e.z],start);
 }
 assert(peakSlope>.08,'knockdown extended up the incline');
}
console.log('PASS dog soldier knockdown on a rising slope without moving the hit box');

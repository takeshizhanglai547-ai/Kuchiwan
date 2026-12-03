'use strict';const {setup}=require('./snail_campaign_harness.cjs'),{readModule}=require('./input_cpu.cjs'),vm=require('node:vm'),assert=require('node:assert/strict');
function fixture(){const f=setup();vm.runInContext(readModule('48_anti_air_motion.js'),f.env.c);return f;}
let checked=0;const styles=new Set();
for(const id of ['wanhei','hyena','garm','cerbe','lap2Boss1','lap2Boss3','lap3Boss1','lap4Boss1','lap5Boss1','lap6Boss1','lap7Boss1','lap7Boss2','lap7Boss3','lap7Boss4','lap7Boss6','lap7Boss7','lap7Boss9','lap8Boss1','lap8Boss4','lap8Boss5']){
 const {G,p,n}=fixture();p.y=3;p.onGround=false;p.refAttack={air:true};n.player.state='jump';n.player.z=180;
 const b=G.foes.spawn(id,p.x+1.6,0,{entrance:'ready',face:-1});b.state='idle';b.entered=true;b.cool=0;b._antiPressure=99;
 assert(G.bossDefense.respond(b));const move=b.pending.def;styles.add(move.antiMotion);b.rig.update(b,1/60);assert(b.rig.antiPose);assert(b._antiMark.root.children.every(o=>o.geometry.type!=='CylinderGeometry'),'no vertical light-column substitute');
 const before=p.hp,baseY=b.y;b.pending=null;G.combat.start(b,move);let peak=baseY,raised=false,hit=false;
 for(let t=0;t<80;t++){G.combat.tick();G.phys(b,G.stage.bounds());b.rig.update(b,1/60);peak=Math.max(peak,b.y);hit||=p.hp<before;const pose=b.rig.antiPose;
  if(pose?.phase==='rise'){for(const node of [...pose.arms,...pose.weapons,...pose.legs])if(Math.abs(node.rotation.z)>.8)raised=true;}
  b.rig.root.updateMatrixWorld(true);b.rig.root.traverse(o=>assert(o.matrixWorld.elements.every(Number.isFinite)));
 }
 if(move.antiMotion!=='aimUp'){assert(peak>baseY+2,'actual enemy jumps more than two world units');assert(raised,id+' actual arm/weapon/leg articulates for the rising move');assert(b.y<.1,'enemy lands after its counter');}
 assert(hit,id+' physical strike/projectile actually reaches airborne hero');assert(!b._antiMark&&!b._antiMotion);G.world.remove(b);checked++;
}
assert.equal(checked,20);assert(styles.size>=6);console.log('PASS20 enemy rigs: dedicated limbs/weapons, actual rise/landing, real aerial damage, finite poses and no column substitute');
{
 const {G,p,n}=fixture(),b=G.foes.spawn('wanhei',p.x+2,0,{entrance:'ready'});b.state='idle';b.entered=true;b.cool=0;p.y=3;p.onGround=false;n.player.state='jump';n.player.z=180;b._antiPressure=99;assert(G.bossDefense.respond(b));
 p.z=1.9;const hp=p.hp;G.combat.start(b,b.pending.def);b.pending=null;for(let t=0;t<80;t++){G.combat.tick();G.phys(b,G.stage.bounds());b.rig.update(b,1/60);}assert.equal(p.hp,hp,'lateral escape avoids the actual body/hand, rather than a remote hit');
 const arm=b.rig._r.B.armF;b.rig.update(b,1/60);const a=arm.quaternion.clone();for(let t=0;t<20;t++)b.rig.update(b,1/60);assert(arm.quaternion.angleTo(a)<.05,'pose offsets do not accumulate after counter');
 console.log('PASS locked jump lane permits evasion and pose offsets settle without drift');
}
module.exports={fixture};

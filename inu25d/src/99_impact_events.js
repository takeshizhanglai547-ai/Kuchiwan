// Contact effects are resolved after physics. A native hit arrives before its
// throw victim has been copied back into the 3D world. Never move an actor,
// change its combat clock or lower the floor in the middle of that copy.
(function(){
'use strict';
const G=window.G;
const queued=[],thrown=new Map();
let struck=new WeakSet(),dives=new WeakMap(),blasts=new WeakMap();
function clear(){
 queued.length=0;thrown.clear();
 struck=new WeakSet();dives=new WeakMap();blasts=new WeakMap();
}
G.bus.on('scene',clear);
G.bus.on('stageStart',clear);
const floorAt=(x,z,y)=>G.platforms?.floorAt(x,z,y+.06)??G.terrain?.heightAt(x,z)??0;
function queue(x,z,strength,y,action){
 if(!Number.isFinite(x+z+y)||action&&struck.has(action))return;
 if(action)struck.add(action);
 queued.push({x,z,strength,y});
}
function hammer(a){
 return a&&!a.air&&(a.type==='gslamdown'||a.def?.bighammer&&a.def.to>0);
}
function dive(r){
 if(r?.state==='gquake')return 2;
 if(r?.state==='jump'&&r.jAtk>0){
  if(r.jHammer||r.jKabuto||r.jDrop||r.jBolt)return r.jHammer?1.65:1.25;
  if(r.jDown)return 1;
 }
 const d=r?.state==='attack'&&r.atk?.def;
 if(d?.airSlam||d?.airDive&&d.ultMove)return 2;
 if(d?.diveBoom||d?.dropCut)return 1.5;
 return 0;
}
G.bus.on('kuroGroundSlam',({ent,x,z,y})=>{
 if(!ent?.companion)queue(x,z,2,y);
});
G.bus.on('swing',({ent})=>{
 if(!ent||ent.companion||ent.team!==0)return;
 const r=ent._publishedCtx?.ref.player,a=r?.atk;
 if(!hammer(a)||r.z>0)return;
 // The hammer strikes the floor at its forward reach even on a miss.
 const x=(r.x+r.facing*Math.min(90,a.def.len||70))/60;
 queue(x,ent.z,a.def.ultMove||a.def.superFx?2:1.55,ent.y,a);
});
G.bus.on('hit',d=>{
 const p=d.src,e=d.target;
 if(!p||!e||p.companion||d.prop||d.blocked||d.ranged||!(d.dmg>0))return;
 const ctx=p._publishedCtx,r=ctx?.ref.player,a=r?.atk||p.atk;
 if(a?.def?.kuroVault||a?.def?.kuroThrow||hammer(a)||dive(r))return;
 if(d.grab){
  if(!d.launch)return; // holding, a jab or a bite
  if(r&&(r.state==='dunk'||r.state==='screw'||r.state==='gpound')){
   // Grab splash hits carry the grab flag too. Only strike under the
   // captured body, using its new native position even on a lethal hit.
   const grip=r.grabEnemy;
   if(grip?.target===e)queue(grip.x/60,p.z+(grip.y-ctx.lane)/60,
    r.state==='gpound'&&r.gpT<40?1.1:2,ctx.floor);
   return;
  }
  if(r?.grabEnemy&&r.grabEnemy.target!==e)return;
  thrown.set(e,90);
  return;
 }
 if(!(d.power>=3)||!e.onGround||p.atk?.def?.id?.startsWith('bossGrab-'))return;
 // A single strong swing can connect with an entire group. Do not
 // duplicate its epicentre for each victim or each frame of hit stop.
 queue(e.x,e.z,a?.def?.ultMove?1.85:1.2,e.y,a);
});
G.bus.on('bossGrabThrow',({player})=>{if(player)thrown.set(player,90);});
G.bus.on('weaponExplosion',d=>{
 const p=d.ent;
 if(!p||p.companion||!Number.isFinite(d.y)||!(d.radius>=1.35||d.grenade))return;
 const y=floorAt(d.x,d.z,d.y);
 if(d.y-y>1||d.y<y-.15)return;
 // Filter volleys at their source, including several blasts in one tick.
 const now=G.time.tick;
 if(now-(blasts.get(p)??-100)<16)return;
 blasts.set(p,now);queue(d.x,d.z,d.grenade?1.15:1.4,y);
});
function trackActor(e){
 if(e.dead||e.removed||e.companion)return;
 if(e.team===0){
  // Native dives usually clear the attack before emitting land. Keep only
  // the immediately preceding airborne frame; interrupts cancel the dive.
  const r=e._publishedCtx?.ref.player,last=dives.get(e);
  if(e.onGround&&last&&(r?.state==='land'||r?.state==='idle'))queue(e.x,e.z,last,e.y);
  const next=!e.onGround&&dive(r);
  if(next)dives.set(e,next);else if(last)dives.delete(e);
 }else if(e.def?.boss&&e.atk){
  const a=e.atk,id=a.def?.id,s=e._signatureState;
  if((id==='slime_slam'&&e.slamLand)||(id==='dragon_dive'&&e.diveLand)){
   queue(e.x,e.z,2,e.y,a);
  }else if(s?.cat==='leap'&&a.def.signature){
   // Signature move timings are authored on the attack definition. Each
   // impact uses the endpoint of the leap, just like the ground hurt area.
   const index=a.def.motion?.findIndex(m=>m.at===a.t-1);
   const point=index>=0&&s.points[index*2];
   if(point)queue(point.x,point.z,1.5,G.terrain?.heightAt(point.x,point.z)??0);
  }
 }
}
function tick(){
 for(const e of G.world.ents)trackActor(e);
 for(const [e,left] of thrown){
  if(e.removed||e.removeMe||e.grabbedBy||left<=0){thrown.delete(e);continue;}
  if(e.onGround||e.vy<=0&&e.y<=floorAt(e.x,e.z,e.y)+.01){
   queue(e.x,e.z,1.35,e.y);thrown.delete(e);
  }else thrown.set(e,left-1);
 }
 for(const q of queued)G.craters?.strike(q.x,q.z,q.strength,q.y);
 queued.length=0;
}
G.impactEvents={tick,clear};
})();

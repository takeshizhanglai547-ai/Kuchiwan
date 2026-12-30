// The stones seen tumbling across the belt ARE the hitboxes. A collapse can
// clip several enemies, but never deal repeated damage to one large body.
(function(){
'use strict';
const G=window.G,T=window.THREE,MAX=64,gravity=.015;
const styles={
 house:   {n:10,damage:24,range:4.6,tints:['#cf5644','#fff1c1','#bd845a','#98583c']},
 treasury:{n:11,damage:26,range:4.9,tints:['#ffac40','#ea694d','#ac7950','#ffe5ae']},
 pillar:  {n:7, damage:18,range:3.8,tints:['#9093aa','#e8d2af','#cac5be','#7e7587']},
 tree:    {n:6, damage:14,range:3.5,tints:['#995337','#ffcb7a','#b97746','#8caa52']},
 vehicle: {n:11,damage:28,range:4.9,tints:['#597698','#ffc957','#a6b6c7','#e16144']}
};
const stones=[],pose=new T.Object3D(),up=new T.Vector3(0,1,0),vector=new T.Vector3(),color=new T.Color();
let chunks,streaks,shadows;
function layer(name,geometry,material){
 const m=new T.InstancedMesh(geometry,material,MAX);
 m.name=name;m.count=0;m.frustumCulled=false;m.instanceMatrix.setUsage(T.DynamicDrawUsage);
 G.scene.add(m);
 return m;
}
// Three draw calls for the whole stage, including simultaneous collapses.
function build(){
 chunks=layer('flying-rubble',new T.DodecahedronGeometry(1),new T.MeshLambertMaterial({flatShading:true}));
 streaks=layer('rubble-streaks',new T.ConeGeometry(1,1,5),
  new T.MeshBasicMaterial({transparent:true,opacity:.73,depthWrite:false,blending:T.AdditiveBlending}));
 shadows=layer('rubble-shadows',new T.CircleGeometry(1,9),
  new T.MeshBasicMaterial({color:'#422c32',transparent:true,opacity:.25,depthWrite:false}));
}
function clear(){
 stones.length=0;
 if(!chunks)return;
 for(const m of [chunks,streaks,shadows]){
  m.removeFromParent();m.dispose();m.geometry.dispose();m.material.dispose();
 }
 chunks=streaks=shadows=null;
}
G.bus.on('scene',clear);
const load=G.stage.load,unload=G.stage.unload;
G.stage.load=function(...args){clear();return load.apply(this,args);};
G.stage.unload=function(){clear();return unload.call(this);};
const floorAt=(x,z,y)=>G.platforms?.floorAt(x,z,y)??G.terrain?.heightAt(x,z)??0;
function eligible(e){
 if(e.team!==1||e.dead||e.removed||e.removeMe||e.hp<=0||e.inv>0||e.intangible||e.happy||
    e._frenzyShift||e.transforming||e._mobArrival||e.grabbedBy>0||e.entered===false||
    e.state==='spawn'&&!e.hittableSpawn)return false;
 const a=e.atk,inv=a?.def?.inv;
 return !inv||a.t<inv[0]||a.t>inv[1];
}
function scatter({x,y,z,dir,kind,backZ}){
 const style=styles[kind];
 if(!style||G._arena||G.sceneName!=='play'||!Number.isFinite(x+y+z))return;
 if(!chunks)build();
 const body={x,y,z,team:2,type:kind,kind:'rubble'},hit=new Set();
 const dist=e=>Math.hypot(e.x-x,e.z-z);
 // Sample the crowd once. Stones travel in free flight from here on: a
 // sidestep can dodge one, and a passing soldier can intercept another.
 const near=G.world.ents.filter(e=>eligible(e)&&dist(e)<=style.range&&Math.abs(e.y-y)<4)
  .sort((a,b)=>dist(a)-dist(b)).slice(0,Math.ceil(style.n/2));
 const vehicle=kind==='vehicle',wood=kind==='tree';
 const forward=dir<0?-1:1;
 for(let i=0;i<style.n&&stones.length<MAX;i++){
  const target=near[i],side=(i%2?-1:1)*forward;
  const sx=x+side*(.1+i%3*.13),sy=y+(vehicle?.45:1.1)+.17*(i%4),sz=Number.isFinite(backZ)?backZ+.74:z+.1;
  const tx=target?.x??x+side*style.range*(.20+.75*((i*3+1)%style.n)/style.n);
  const tz=target?.z??G.U.clamp(z+(z<-.9?1:side)*(1.15+i%4*.88),G.cfg.ZMIN,G.cfg.ZMAX);
  const ty=target?target.y+target.height*.45:floorAt(tx,tz,sy)+.15;
  const frames=13+i%4*2+Math.round(Math.hypot(tx-sx,tz-sz)*2);
  const r=.17+.026*(i%4);
  stones.push({body,hit,damage:style.damage,x:sx,y:sy,z:sz,age:0,r,
   vx:(tx-sx)/frames,vz:(tz-sz)/frames,vy:(ty-sy)/frames+gravity*(frames+1)/2,
   tint:style.tints[i%4],spin:side*(.14+i%3*.06),length:wood?2.25:1.24,flat:vehicle?.42:.72});
 }
}
G.bus.on('wreck',scatter);
function strike(s){
 for(const e of G.world.ents){
  if(s.hit.has(e)||!eligible(e))continue;
  const dx=s.x-e.x,dz=s.z-e.z,dy=s.y-G.U.clamp(s.y,e.y,e.y+e.height);
  const r=s.r+.1;
  if((dx/(e.radius+r))**2+(dz/(e.radius*.7+r))**2+(dy/r)**2>1)continue;
  s.hit.add(e);
  // Environmental provenance keeps this from arming another player throw,
  // spending a combo perk or recursively smashing the next row of houses.
  const boss=e.def?.boss,dir=Math.sign(s.vx)||1;
  G.combat.damage(e,boss?Math.min(12,s.damage):s.damage,{src:s.body,kind:'blunt',
   power:2,dir,up:boss?0:.145,kb:.104,stop:2,ranged:true,grab:false});
  G.fx?.burst?.('stars',s.x,s.y,s.z,{count:4,color:'#ffdc80',scale:.55});
  return true;
 }
 return false;
}
function draw(s,floor){
 const scale=s.r*(s.rest?1-s.rest/10:1);
 pose.position.set(s.x,s.y,s.z);
 pose.rotation.set(s.spin*s.age,s.age*.17,s.age*s.spin*.73);
 pose.scale.set(scale*s.length,scale*s.flat,scale);
 pose.updateMatrix();chunks.setMatrixAt(chunks.count,pose.matrix);
 chunks.setColorAt(chunks.count++,color.set(s.tint));
 pose.position.y=floor+.028;
 pose.rotation.set(-Math.PI/2,0,0);
 pose.scale.set(scale*1.4,scale*.95,1);
 pose.updateMatrix();shadows.setMatrixAt(shadows.count++,pose.matrix);
 if(s.rest||s.bounced||G.feedback?.reduced)return;
 vector.set(-s.vx,-s.vy,-s.vz);
 pose.position.set(s.x,s.y,s.z).addScaledVector(vector,1.6);
 pose.scale.set(scale*.56,vector.length()*3.5,scale*.56);
 pose.quaternion.setFromUnitVectors(up,vector.normalize());
 pose.updateMatrix();streaks.setMatrixAt(streaks.count,pose.matrix);
 streaks.setColorAt(streaks.count++,color.set(s.body.kind==='vehicle'?'#ff963b':'#ffe19d'));
}
function tick(){
 if(!stones.length||G.story?.blocked)return;
 chunks.count=streaks.count=shadows.count=0;
 for(let i=stones.length-1;i>=0;i--){
  const s=stones[i];
  const oldY=s.y;
  if(!s.rest){
   s.age++;s.x+=s.vx;s.z+=s.vz;s.vy-=gravity;s.y+=s.vy;
  }
  const floor=floorAt(s.x,s.z,oldY+.05);
  if(s.age>65||s.rest>=9){stones.splice(i,1);continue;}
  if(s.rest){
   s.rest++;s.y=floor+s.r*.6;
  }else if(s.age>1&&strike(s)){
   stones.splice(i,1);continue;
  }else if(s.y<=floor+s.r*.6&&s.vy<0){
   s.y=floor+s.r*.6;
   if(s.bounced)s.rest=1;
   else{
    s.bounced=true;s.vy=-s.vy*.33;s.vx*=.53;s.vz*=.53;
    G.fx?.burst?.('dust',s.x,floor+.08,s.z,{count:2,scale:.32});
   }
  }
  draw(s,floor);
 }
 for(const m of [chunks,streaks,shadows])if(m.count){
  m.instanceMatrix.needsUpdate=true;
  if(m.instanceColor)m.instanceColor.needsUpdate=true;
 }
}
G.rubble={tick,clear,get active(){return stones.length;}};
})();

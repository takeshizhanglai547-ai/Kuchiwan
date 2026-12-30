// Observe real wall contacts after both the published fighter and the world
// have resolved knockback. Never use the camera zoom to choose a wall.
(function(){
'use strict';
const G=window.G,flights=new Map();
const encounter=()=>!G._arena&&G.stage?.st?.locked&&G.stage.st.active;
function clear(){flights.clear();}
for(const name of ['scene','stageStart','waveClear'])G.bus.on(name,clear);

function watch(e,dir,power,slam=false){
 const fight=encounter();
 if(!fight||e?.team!==1||!e.entered||e.removed||e.noClamp||e.happy||e._mobArrival||e.intangible)return;
 flights.set(e,{fight,dir,power,slam,x:e.x,speed:0,age:0,left:fight.lockA,right:fight.lockB});
}
G.bus.on('hit',d=>{
 const e=d.target;
 if(!encounter()||d.src?.team!==0||e?.team!==1||d.blocked||d.prop||d.armored||!(d.dmg>0))return;
 // Each accepted blow replaces an earlier flight, including a weaker jab
 // that interrupts it. Ignore chip ticks and ordinary short jabs.
 flights.delete(e);
 const native=d.src._publishedCtx?.foes.get(e);
 if(!d.launch&&!d.grab&&!(d.power>=2)&&!(Math.abs(native?.vx)>=8))return;
 const strong=d.grab||d.power>=3||d.src._publishedCtx?.ref.player.atk?.def?.wallCrush;
 watch(e,Math.sign(d.dir||d.src.face),strong?2:1);
});
// A carried enemy can be released and KO'd at the wall in the same tick.
G.bus.on('kuroWallSlam',({enemy,face})=>watch(enemy,face,2,true));

function tick(ents,bounds){
 const fight=encounter();
 if(!fight||!bounds){clear();return;}
 for(const [e,a] of flights){
  // If the window changed size an actor can be clamped to a newly fitted
  // edge without having travelled to it. That isn't a collision.
  if(a.fight!==fight||a.left!==fight.lockA||a.right!==fight.lockB||
     e.removed||e.removeMe||e.happy||e.intangible||e._frenzyShift||e.transforming||
     e._mobArrival||e.noClamp||!e.entered||e.grabbedBy||++a.age>96){
   flights.delete(e);continue;
  }
  const dx=e.x-a.x,dir=a.slam?a.dir:Math.sign(Math.abs(dx)>.001?dx:a.dir);
  const wall=dir<0?bounds.xmin:bounds.xmax;
  const gap=(wall-e.x)*dir;
  // Native air rebounds can reverse vx before we see the post-physics
  // position. They use a half-unit centre pad instead of the dog's radius.
  const reversed=dir*e.vx<0&&dir*a.speed>=0;
  const reach=reversed?Math.max(.5,e.radius):e.radius;
  const speed=Math.max(Math.abs(dx),Math.abs(e.vx),Math.abs(a.speed));
  if(dir&&gap>=-.03&&gap<=reach+.015&&(a.slam||speed>=.052)){
   flights.delete(e);
   G.structures?.impact({enemy:e,x:wall,z:e.z,y:e.y+e.height*.52,dir,power:speed>=.25?2:a.power});
   continue;
  }
  // A recovery, landing or cancelled launch must not arm an ordinary walk
  // into a wall several seconds later. Allow the launch frame to settle.
  if(a.slam||a.age>2&&(!e.dead&&!e.publishedReactive&&e.state!=='down'&&e.state!=='hurt'||
     speed<.028&&e.onGround)){flights.delete(e);continue;}
  a.x=e.x;a.speed=e.vx;
 }
}
G.wallImpacts={tick,clear};
})();

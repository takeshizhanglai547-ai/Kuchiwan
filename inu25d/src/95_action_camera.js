// Compose combat shots at render time. Observing accepted actions keeps failed
// button presses, companions and ordinary combos out of the camera controller.
(function(){
'use strict';
const G=window.G,{clamp,lerp,damp,smooth}=G.U;
const techniques=new Set();
for(const row of G.publishedCatalog?.rows||[]){
 if(['hadou','dp','du'].includes(row.slot))techniques.add(row.hero+':'+row.id);
}
const signature=new Set(['sgact','mugetsu','ichimonji','fworks']);
const throws=new Set(['dunk','screw','wheel','gswing','gupper','gpound','wthrow','mthrow','tkick']);
const presets={
 // magnification, lead-in, held until, ease-out frames, change in pitch
 ultimate:[1.76,10,19,23,-.105],
 special:[1.47,6,11,16,-.062],
 command:[1.25,6,10,14,-.032],
 throw:[1.56,7,14,16,.035],
 wall:[1.37,6,15,19,-.055]
};
let current=null,seen=new WeakMap(),last=null;
const output={};
const usable=p=>p&&!p.companion&&!p.dead&&!p.removed&&Number.isFinite(p.x+p.y+p.z);
const players=()=>G.coop?.enabled?G.coop.players:[G.player];
function clear(){current=last=null;seen=new WeakMap();}
function start(kind,p,target,wall){
 if(!usable(p)||G.sceneName!=='play'||G.feedback?.reduced||G.story?.blocked)return;
 const prev=current;
 if(prev){
  // One optical track for the whole screen. A group hit or a repeated
  // wall bounce cannot multiply the zoom or reset it to the wide shot.
  if(prev.kind==='wall'&&prev.age<14&&kind!=='ultimate')return;
  // A launched victim may already have reached a wall under the cut-in.
  // The first clear frame must still reveal the hero at full magnification.
  if(prev.kind==='ultimate'&&(kind==='special'||kind==='command'||kind==='wall'&&prev.age<13||kind==='ultimate'&&prev.age<5))return;
  if(kind==='command'&&prev.age<16)return;
  if(kind==='throw'&&prev.kind==='throw'&&prev.p===p&&prev.age<12)return;
 }
 current={kind,p,target,wall,dir:p.face||1,age:0,contact:-1,hold:presets[kind][2],
  from:prev&&last?{...last}:null,wait:kind==='ultimate'};
}
G.bus.on('ult',d=>start('ultimate',d.ent));
G.bus.on('horseMount',d=>start('special',d.ent));
G.bus.on('wallSlam',d=>{
 if(!Number.isFinite(d.x+d.y+d.z))return;
 const p=d.enemy?._publishedOwner||G.player;
 start('wall',p,d.enemy,{x:d.x,y:d.y,z:d.z,dir:d.dir||1});
});
G.bus.on('hit',d=>{
 const p=d.src;
 if(p?.team!==0||p.companion||!d.target||d.blocked||d.prop||!(d.dmg>0))return;
 if(d.grab&&d.launch&&current?.kind!=='throw')start('throw',p,d.target);
 const s=current;
 if(!s||s.p!==p||s.kind==='wall'||s.contact>=0||d.ranged)return;
 s.contact=s.age;s.target=d.target;
});
for(const name of ['scene','stageStart','stageClear','bossDown','heroKO'])G.bus.on(name,clear);

function detect(p){
 if(!usable(p))return;
 const m=p.publishedMotion,prev=seen.get(p);
 if(!m){seen.delete(p);return;}
 const a=p.refAttack;
 if(prev&&prev.id===m.id&&prev.attack===a&&prev.t<=m.t){
  prev.t=m.t;return;
 }
 seen.set(p,{id:m.id,attack:a,t:m.t});
 const state=p.publishedState,id=m.id,d=m.def;
 if(throws.has(state)||d?.kuroThrow||/^(begin|grab[A-Z])/.test(id)&&id!=='grabStrike'){
  start('throw',p,p.publishedVictim);
 }else if(signature.has(state)||id==='trioSpin'||id==='kuroBreaker'){
  start('special',p);
 }else if(!d?.ultMove&&!d?.isUlt&&techniques.has(p.type+':'+id)){
  start('command',p);
 }
}
// Fit a box around the live actors in camera-local coordinates. The vertical
// term accounts for both jumping and separation between belt lanes. On a
// phone the near edge of the usable frame stops just short of the buttons.
function compose(s,c,base,pitch,amount){
 const p=s.p,co=G.coop?.enabled,wall=s.wall;
 const tan=Math.tan(G.camera.fov*Math.PI/360),aspect=G.camera.aspect;
 const angle=pitch+presets[s.kind][4]*amount,sin=Math.sin(angle),cos=Math.cos(angle);
 let l=Infinity,r=-Infinity,b=Infinity,t=-Infinity,near=-Infinity;
 function include(x,y,z,w,h){
  const dz=z-p.z,cy=y*cos-dz*sin;
  l=Math.min(l,x-w);r=Math.max(r,x+w);
  b=Math.min(b,cy-.16);t=Math.max(t,cy+h*cos+.15);
  near=Math.max(near,(y+h)*sin+dz*cos);
 }
 function actor(a){include(a.x,a.y,a.z,Math.max(.57,a.radius||0),a.height||1.35);}
 actor(p);
 if(co)for(const a of G.coop.players)if(a!==p&&usable(a))actor(a);
 if(usable(s.target)&&(wall||s.kind==='throw'||Math.abs(s.target.x-p.x)<3.1))actor(s.target);
 if(wall){
  include(wall.x+wall.dir*.2,wall.y-.8,Math.min(-2.8,wall.z),.72,3.6);
  include(wall.x,wall.y-.8,wall.z,.65,1.7);
 }
 const lead=wall?0:s.dir*(s.kind==='throw'?.11:.34);
 const bias=c.rightCover()*.34;
 const dx=(r-l)*.5+Math.abs(lead),dy=(t-b)*.5,mid=(t+b)*.5;
 const aimY=mid/cos,depth=near-aimY*sin;
 const need=depth+Math.max(dx/(aspect*(.87-bias)),dy/(co?.56:.69))/tan;
 const ideal=Math.max(base/presets[s.kind][0],need);
 const distance=Math.min(base*1.27,ideal);
 const x=(l+r)*.5+lead+bias*distance*tan*aspect;
 const y=aimY-distance*tan*(co?.14:.058);
 return {x,y,z:p.z,pitch:angle,distance};
}
function frame(c,d,pitch,dt,snap){
 if(G.sceneName!=='play'||G.feedback?.reduced||G.story?.blocked||c.focusT>0||!c.followEnt||G.scenes.play?.cleared){
  if(current)clear();return null;
 }
 if(G.paused)return last;
 for(const p of players())detect(p);
 const s=current;
 if(!s||!usable(s.p)){current=last=null;return null;}
 const delta=snap?0:Math.min(4,dt*60);
 // Keep the close-up for the reveal, even if the portrait covers a long
 // ultimate animation. Normal play and all move timers are untouched.
 if(s.wait&&G.fx?.cutinActive)s.age=Math.min(presets.ultimate[1],s.age+delta);
 else{s.wait=false;s.age+=delta;}
 const [,ramp,,tail]=presets[s.kind],age=s.age;
 if(s.kind==='throw'&&age<84&&(throws.has(s.p.publishedState)||s.p.publishedMotion?.def?.kuroThrow)){
  s.hold=Math.max(s.hold,age+5);s.target=s.p.publishedVictim||s.target;
 }
 // Multi-step rushes can outrun the ordinary follow on portrait screens.
 // Stay with the hero until the wide camera has caught up, then pull out.
 if(s.kind==='ultimate'&&age<110&&Math.abs(s.p.x-c.x)>c.halfW*.78)s.hold=Math.max(s.hold,age+2);
 if(age>=s.hold+tail){current=last=null;return null;}
 const enter=smooth(age,0,ramp),exit=smooth(age,s.hold,s.hold+tail);
 const amount=enter*(1-exit),base=(c.baseDist||16)-c.zc;
 const wide={x:c.x,y:c.y,z:c.z,pitch,distance:d};
 const goal=compose(s,c,base,pitch,amount);
 // A light accent on first contact, never a per-hit zoom on a multi-hit move.
 if(s.contact>=0&&age-s.contact<8&&goal.distance<base*.90)
  goal.distance*=1-.045*Math.sin((age-s.contact)*Math.PI/8);
 for(const key of ['x','y','z','pitch','distance']){
  const start=s.from||wide;
  const dest=lerp(lerp(start[key],goal[key],enter),wide[key],exit);
  // Fast vertical throws need the actual frame's height at landing. Horizontal
  // smoothing keeps changing targets from jolting the camera on a wall bounce.
  output[key]=last&&key==='x'?damp(last[key],dest,35+exit*100,dt):dest;
 }
 // Keep the lead actor in view even when a teleport occurs between frames.
 const p=s.p;
 const front=output.distance-(p.y+(p.height||1.35)-output.y)*Math.sin(output.pitch)-(p.z-output.z)*Math.cos(output.pitch);
 const edge=Math.max(.4,front*Math.tan(G.camera.fov*Math.PI/360)*G.camera.aspect*.87-(p.radius||.4));
 output.x=clamp(output.x,p.x-edge,p.x+edge);
 output.shake=1-amount*.68;
 output.scale=base/output.distance;
 last=output;return output;
}
G.actionCamera={frame,clear,get kind(){return current?.kind||null;},get scale(){return last?.scale||1;}};
})();

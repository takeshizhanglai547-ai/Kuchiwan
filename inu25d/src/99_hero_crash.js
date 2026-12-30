// A collision pass for accepted heavy recoil. The native fighter still owns
// gravity, air recovery, HP, invulnerability and the duration of the knockdown.
(function(){
'use strict';
const G=window.G,S=60,flights=new Map(),clamp=G.U.clamp;
const active=()=>G.stage?.st?.locked&&G.stage.st.active;
function clear(){
 for(const [p,f] of flights)if(p.hurtPresentation===f.d)delete f.d.crash;
 flights.clear();
}
for(const name of ['stageStart','scene','stageClear'])G.bus.on(name,clear);
for(const name of ['heroKO','revive'])G.bus.on(name,({ent})=>flights.delete(ent));

G.bus.on('heroRecoil',({ent:p,heavy,dir})=>{
 flights.delete(p);
 if(!heavy||p.dead||p.companion||G._arena)return;
 const n=G.published.native(p),r=n?.player,d=p.hurtPresentation;
 if(!d||!r||r.state!=='down'||!r.tumble)return;
 // A boss can launch its victim after the hero's own physics tick. Keep
 // the generic throw tracker from counting the release as a landing.
 if(r.z>0)p.onGround=false;
 const fight=active(),wall=fight&&(dir>0?fight.lockB:fight.lockA);
 // Native horizontal drag normally brings the hero to rest just *short*
 // of the camera's safe margin. Only aim at a real barrier in throw range.
 if(fight){
  const edge=wall-dir*p.radius,dist=(edge-p.x)*dir;
  if(dist>=-.01&&dist<=(d.trap?10:5.5)){
   // Sum of 0.91^t over the first 16 frames is just under eight.
   r.vx=dir*Math.max(Math.abs(r.vx),dist*S/7.8);
   p.vx=r.vx/S;
   if(d.trap)d.edge=edge;
  }
 }
 const impact=d.crash={land:null,side:null,wall:false};
 flights.set(p,{n,d,impact,fight,wall,x:p.x,dir});
});

function contact(p,kind,x,y,dir){
 const ground=kind==='ground',reduced=!!G.feedback?.reduced;
 if(!reduced){
  G.fx?.burst?.('hitBig',x,y,p.z+.1,{kind:'blunt',dir:-dir,scale:ground?.72:1.05,count:7,color:'#ffaf54'});
  if(ground)G.fx?.burst?.('shock',x,y,p.z,{scale:1.08,color:'#ffe1a2'});
  G.fx?.burst?.('stars',p.x,p.y+.97,p.z+.18,{count:4,scale:.64});
  G.cam?.shake?.(ground?2.35:3.6,ground?8:11);
  if(!G.coop?.enabled)G.hitStop=Math.max(G.hitStop||0,ground?2:3);
 }
 G.fx?.burst?.('dust',x,y,p.z,{count:reduced?3:7,scale:1.15,dir:-dir});
 G.audio?.sfx?.(ground?'earthSlam':'hitBig',{pitch:ground?.81:.79,vol:ground?.55:.42});
 G.bus.emit('heroCrash',{ent:p,kind,x,y,z:p.z,dir});
}

function tick(){
 for(const [p,f] of flights){
  const {n,d,dir,impact,fight,wall}=f,r=n.player,t=n.clock-d.at;
  if(p.dead||p.removed||p.removeMe||p.hurtPresentation!==d||t>100||
     (r.state!=='down'&&r.state!=='getup')||r.recovUsed||r.grabbedByEnemy){
   flights.delete(p);continue;
  }
  // Do not mistake the position at release for a wall collision.
  if(t<=0)continue;
  const dx=(p.x-f.x)*dir;
  const sameFight=fight===active()&&(!fight||wall===(dir>0?fight.lockB:fight.lockA));
  if(!impact.wall&&sameFight&&Math.abs(dx)<1.65){
   const atWall=fight&&Math.abs((wall-p.x)*dir-p.radius)<.018;
   const y=p.y+p.height*.49;
   if(atWall&&(dx>.005||r.vx*dir>.85||d.edgeHit)){
    // Ricochet inward, retaining downward momentum if already descending.
    impact.wall=true;impact.side=t;
    G.structures?.impact({actor:p,hero:true,x:wall,y,z:p.z,power:2,dir});
    r.vx=-dir*clamp(Math.abs(r.vx)*.46,5.8,10);p.vx=r.vx/S;
    if(r.z>0){r.vz=Math.min(r.vz,3.2);p.vy=r.vz/S;}
    contact(p,'wall',wall,y,dir);
   }else if(dx>.025&&G.sceneryDamage?.sweep({actor:p,fromX:f.x,toX:p.x,z:p.z,y,dir,power:2,hero:true})){
    impact.side=t;
    contact(p,'scenery',p.x+dir*p.radius,y,dir);
   }
  }
  f.x=p.x;
  if(!p.onGround||r.z>0)continue;
  flights.delete(p);
  impact.land=t;
  G.craters?.strike(p.x,p.z,impact.wall||d.trap?1.68:1.24,p.y);
  contact(p,'ground',p.x,p.y+.08,dir);
 }
}

function pose(p,Q,d,n){
 const c=d.crash;
 if(!c||G.feedback?.reduced||n.player.state!=='down')return;
 const push=d.dir*p.face,t=n.clock-d.at;
 if(c.land!=null){
  // Squash into the hit, skip off the road once and settle on the back.
  const u=clamp((t-c.land)/9,0,1),hop=Math.sin(Math.PI*u);
  Q.roll=push*(Math.PI/2+.43*hop);
  Q.y=-.14+.36*hop;Q.nod=.48*(1-u);Q.lean=push*.27*hop;
  Q.lLz=1.45-.94*u;Q.lRz=.88-1.29*u;
  Q.aLz=2.4+hop*.58;Q.aRz=2.1-hop*.69;
  return;
 }
 // Lead with the head, tuck into one somersault, then splay the paws.
 const u=clamp(t/(d.trap?31:23),0,1),curve=Math.sin(Math.PI*u);
 Q.roll=push*(.42+(Math.PI*2.5-.42)*(u*u*(3-2*u)));
 Q.twist=.57*curve;Q.nod=.14+.33*curve;
 Q.lLz=.5+curve;Q.lRz=-.46+1.36*curve;
 Q.aLz=2.54-1.65*curve;Q.aRz=2.26-.96*curve;
 if(c.side==null)return;
 const v=clamp((t-c.side)/9,0,1),k=1-v*v*(3-2*v);
 // A folded spine at contact, then peel away from the wall.
 if(c.wall)Q.roll=push*((1-k)*Math.PI/2-.27*k);
 else Q.roll+=push*.47*k;
 Q.lean=push*(.98*k-.28);Q.nod+=.69*k;Q.twist+=.42*k;
 Q.aLz+=1.17*k;Q.aRz+=.46*k;Q.lRz-=1.12*k;
 Q.fx=-push*.15*k;
}
G.heroCrash={tick,pose,clear};
})();

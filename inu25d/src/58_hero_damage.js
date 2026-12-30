// Accepted hits drive native recoil; the rig reads the same clock for its face/pose.
// Guard, dodge, poison ticks, revival and ally input channels keep their ownership.
(function(){'use strict';const G=window.G,S=60,clamp=G.U.clamp;const receive=G.published.receiveDamage;
function react(p,damage,info={}){const n=G.published.native(p),r=n?.player;if(!r||damage<=0)return;
 const dir=Math.sign(info.dir||p.x-(info.src?.x??info.projectile?.x??p.x-p.face))||-p.face;
 const trap=!!info.trapImpact,heavy=!!(trap||info.src?.def?.boss||(info.power||0)>=2),minor=!!(info.terrain&&!trap||info.statusTick||info.noRecoil||r.fortT>0&&!trap||r.grabbedByEnemy);
 p.hurtDir=dir;p.hurtPresentation={at:n.clock,until:n.clock+(heavy?58:32),dir,heavy:heavy&&!minor,startX:p.x};
 if(p.dead||p.companion||minor)return;
 const b=G.stage?.bounds?.()||{xmin:0,xmax:1000},view=G.cam.viewRange(),edge=clamp(dir>0?view[1]-.8:view[0]+.8,b.xmin+p.radius,b.xmax-p.radius);
 const distance=clamp((edge-p.x)*dir,.6,trap?10:heavy?5.5:2.2);
 if(trap){p.hurtPresentation.trap=true;p.hurtPresentation.edge=edge;}
 if(r.grabEnemy&&!r._kuroCarry){const state=r.state;r.state='grab';n.gripControl('release');r.state=state;p.publishedVictim=null;}
 r.atk=null;r.charge=0;r.atkHeld=false;r.comboStep=0;r.comboTimer=0;
 if(heavy){r.state='down';r.tumble=true;r.recovUsed=false;r.tumbleT=0;r.downTimer=trap?45:34;r.z=Math.max(r.z,5);r.vz=Math.max(r.vz||0,trap?17.5:13.5);r.vx=dir*distance*S/(trap?8.0:10.0);r.invuln=Math.max(r.invuln,trap?90:54);
  // Hold the current view only briefly so the launch can actually reach its edge.
  if(!G.coop?.enabled&&!G.cam.focusT)G.cam.focus(G.cam.x,G.cam.y,G.cam.z,trap?30:15,0);
 }else{r.state='hurt';r.hurtTimer=20;r.vx=dir*distance*S/6.0;if(r.z>0)r.vz=Math.max(r.vz||0,4.5);}
 p.publishedMotion=null;p.publishedState=r.state;p.state=r.state;p.vx=r.vx/S;p.vy=r.vz/S;
 G.setAnim(p,heavy?'down':'hurt',heavy?34:20);G.bus.emit('heroRecoil',{ent:p,heavy,dir,distance});
}
G.published.receiveDamage=function(p,amount,info={}){const before=p.hp,result=receive.call(this,p,amount,info);if(before>p.hp)react(p,before-p.hp,info);return result;};
const tick=G.published.tick;G.published.tick=function(p){const result=tick.call(this,p),d=p.hurtPresentation,r=G.published.native(p)?.player;
 if(d?.trap&&!d.edgeHit&&r&&['down','hurt','jump'].includes(r.state)&&(p.x-d.edge)*d.dir>=0){r.x=d.edge*S;p.x=d.edge;r.vx=-d.dir*1.2;d.edgeHit=true;G.fx?.burst?.('sparkle',p.x,p.y+.8,p.z,{count:6,scale:1.0,color:'#ffe1a0'});}
 return result;};
function pose(rig,p,Q,rest){const d=p.hurtPresentation,n=G.published.native(p);if(!d||!n)return null;const t=n.clock-d.at,r=n.player;if(n.clock>d.until&& !['hurt','down','getup','dead'].includes(r.state)){p.hurtPresentation=null;return null;}
 const hit=['hurt','down','getup','dead'].includes(r.state)||!d.crash&&n.clock<=d.until;if(!hit)return null;
 const falling=r.state==='down'||r.state==='dead',recover=r.state==='getup',k=recover?clamp((r.getT||0)/12,0,1):r.state==='hurt'?clamp((r.hurtTimer||0)/20,0,1):clamp((d.until-n.clock)/12,0,1),push=d.dir*p.face;
 const weight=falling?1:k;for(const key of Object.keys(Q))if(typeof Q[key]==='number')Q[key]=rest[key]||0;
 Q.aLz=rest.aLz+(2.3-rest.aLz)*weight;Q.aRz=rest.aRz+(2.0-rest.aRz)*weight;Q.aLx=.75*weight;Q.aRx=.68*weight;
 Q.lLz=.66*weight;Q.lRz=-.34*weight;Q.lean=-push*.38*weight;Q.nod=.20*weight;Q.tilt=.13*Math.sin(t*.14)*weight;
 Q.mouth=.9*weight;Q.sq=0;Q.fx=0;Q.y=0;
 if(falling){Q.roll=r.z>1?push*(.45+Math.min(t*.025,.75)):push*Math.PI/2;Q.wz=.4;G.heroCrash?.pose(p,Q,d,n);}
 else if(recover){Q.roll=push*Math.PI/2*k;Q.y=-.12*k;}
 return {id:'hero-damage',aim:.05,eyes:falling||d.heavy?'x':'sq',glow:0};
}
G.bus.on('revive',d=>{if(d.ent)d.ent.hurtPresentation=null;});G.bus.on('scene',()=>{for(const p of G.world.ents)if(p.team===0)p.hurtPresentation=null;});
G.heroDamageMotion={react,pose};
})();

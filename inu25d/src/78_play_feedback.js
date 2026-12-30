// Visual cues only. Never alter input, projectile simulation, damage or the wallet.
(function(){
'use strict';
const G=window.G,T=window.THREE,reduce=window.matchMedia?.('(prefers-reduced-motion: reduce)');
const flights=new Set(),echoes=[],players=new WeakMap(),TAU=2*Math.PI;
let wallet,dots,count=0,lastShot=-10;
const active=p=>p?.kind==='hero'&&!p.companion&&!p.dead&&!p.removed;
function fly(d){
 if(d.kind!=='coin'||!wallet?.isConnected||reduce?.matches||flights.size>=7||
    G.time.tick-lastShot<3||!wallet.animate)return;
 const from=G.toScreen(d.x,d.y,d.z);if(!from.visible)return;
 const box=wallet.getBoundingClientRect();if(!box.width)return;
 lastShot=G.time.tick;
 const x=box.left+box.height*.51,y=box.top+box.height*.5;
 const el=document.createElement('div');
 el.textContent='★';el.setAttribute('aria-hidden','true');
 el.style.cssText='pointer-events:none;position:fixed;left:-10px;top:-10px;z-index:90;width:20px;height:20px;border-radius:50%;font:bold 13px/20px sans-serif;text-align:center;color:#a45312;box-shadow:0 0 0 2px #ce801e,inset 0 0 0 2px #fff2a3,0 0 12px #ffdb65;background:linear-gradient(#fffaac,#ffb626)';
 document.body.appendChild(el);
 const frames=[];
 for(let i=0;i<=12;i++){
  const t=i/12,u=t*t,arc=4*t*(1-t);
  const px=from.x+(x-from.x)*u+(from.x<x?-1:1)*arc*Math.min(36,from.x*.35,(G.view.w-from.x)*.35);
  const py=from.y+(y-from.y)*u-arc*Math.min(65,from.y*.18);
  frames.push({transform:'translate('+px+'px,'+py+'px) scale('+(1+arc*.23-u*.35)+') rotate('+360*t+'deg)'});
 }
 const a=el.animate(frames,{duration:410,fill:'forwards'});
 flights.add(a);
 a.oncancel=a.onfinish=()=>{el.remove();flights.delete(a);};
}
function squash(p){
 if(!active(p)||reduce?.matches||!p.onGround)return 0;
 const age=G.game.stageTime-(p._landingTick??-100);
 return age<0||age>=11?0:age<4?-.115*(1-age/4):.046*Math.sin((age-4)*Math.PI/7);
}
G.bus.on('land',({ent})=>{if(active(ent))ent._landingTick=G.game.stageTime;});
G.bus.on('pickup',fly);
G.bus.on('hurt',({ent:p,dmg,switched})=>{
 if(!p?.published||p.companion||!(dmg>0))return;
 p._hurtGlow=true;p._flashAt=G.game.stageTime;
 if(!switched)G.fx.text(String(Math.round(dmg)),p.x,p.y+p.height+.16,p.z,'hurt');
 G.fx.burst('sparkle',p.x,p.y+p.height*.55,p.z+.3,{color:'#ff966f',count:6});
});
G.bus.on('hit',d=>{
 if(d.dmg>0&&active(d.target))d.target._hurtGlow=true;
});
G.bus.on('revive',({ent})=>{if(active(ent))ent._hurtGlow=true;});
function pulse(p){
 if(!active(p)||!p._hurtGlow||!(p.inv>0))return 0;
 if(G.game.stageTime-p._flashAt<3&&!reduce?.matches)return .64;
 return reduce?.matches ? .1 : .14+.13*Math.cos(G.game.stageTime*TAU/22);
}
// Borrow the real posed meshes. Pool three translucent silhouettes, without
// cloning the rig, its animation controller, materials or texture resources.
function echo(p){
 const n=p.rig?.n;if(!n?.head?.geometry)return;
 let slot=echoes.find(s=>!s.root.visible);
 if(!slot){
  if(echoes.length>=3)return;
  const root=new T.Group(),mat=new T.MeshBasicMaterial({transparent:true,depthWrite:false});
  root.name='dash-echo';G.scene.add(root);slot={root,mat};echoes.push(slot);
 }
 p.rig.root.updateMatrixWorld(true);
 const {root,mat}=slot;root.visible=true;slot.born=G.game.stageTime;mat.opacity=.27;mat.color.set(p.trailColor||'#9ffaff');
 const parts=[n.head,n.body,...[n.armL,n.armR,n.legL,n.legR].map(node=>node?.children[0])];
 for(let i=0;i<parts.length;i++){
  let copy=root.children[i];const src=parts[i];
  if(!src?.geometry){if(copy)copy.visible=false;continue;}
  if(!copy){copy=new T.Mesh(src.geometry,mat);copy.matrixAutoUpdate=false;root.add(copy);}
  copy.visible=true;copy.geometry=src.geometry;copy.matrix.copy(src.matrixWorld);copy.matrixWorldNeedsUpdate=true;
 }
}
const transform=new T.Matrix4(),tint=new T.Color();
function point(x,y,z,r,color){
 if(count>=112)return;
 if(!dots){
  dots=new T.InstancedMesh(new T.SphereGeometry(1,8,5),new T.MeshBasicMaterial({transparent:true,opacity:.86,depthWrite:false}),112);
  dots.name='trajectory-and-charge';dots.frustumCulled=false;G.scene.add(dots);
 }
 transform.makeScale(r,r,r).setPosition(x,y,z);dots.setMatrixAt(count,transform);
 dots.setColorAt(count++,tint.set(color));
}
function hero(p,t){
 if(!active(p))return;
 const before=players.get(p),c=p.charge||0;
 if(!p.inv)p._hurtGlow=false;
 if(!before||before.t!==t){
  if(before&&t>before.t&&t-before.t<=3){
   const speed=Math.hypot(p.x-before.x,p.z-before.z)/(t-before.t);
   if(!reduce?.matches&&speed>.145&&speed<.95&&t%3===0&&!p.skyClimb)echo(p);
  }
  if(c>=.45&&!(before?.c>=.45)){
   G.fx.burst('ring',p.x,p.y+.66,p.z+.22,{color:'#ffde65',scale:1.1,life:13});
   G.fx.burst('sparkle',p.x,p.y+.82,p.z+.2,{color:'#fff1a6',count:7});
  }
  players.set(p,{x:p.x,z:p.z,t,c});
 }
 if(c>.015){
  const ready=c>=.45;
  for(let i=0;i<18;i++){
   const a=i*TAU/18;
   point(p.x+.65*Math.sin(a),p.y+.12,p.z+.58*Math.cos(a),
    i<Math.ceil(c*18/.45) ? .066 : .032,ready?'#ffce41':i<c*40?'#52ecff':'#556580');
  }
 }
 const q=p.refAttack?.preview;
 if(q){
  const floor=p._publishedCtx?.floor||0;
  for(let i=2;i<=q.ticks;i+=2){
   point((q.x+q.vx*i)/60,floor+(q.zz+q.vzz*i-q.grav*i*(i+1)/2)/60+.05,p.z+q.vy*i/60,i===q.ticks ? .115 : .048,i===q.ticks?'#ffbb41':'#fff8bf');
  }
 }
}
function frame(){
 if(G.paused||G.story?.blocked||G.fx.worldFrozen)return;
 const t=G.game.stageTime;count=0;
 for(const s of echoes)if(s.root.visible){
  const age=t-s.born;s.root.visible=age<9;s.mat.opacity=.27*Math.max(0,1-age/9);
 }
 if(G.coop?.enabled){for(const p of G.coop.players)hero(p,t);}else hero(G.player,t);
 // Only ballistic threats. Stop before a bounce, reversal or impact.
 for(const b of G.combat.projectiles){
  if(count>=104)break;
  if(b.dead||b.team!==1||!b.grav||b.homing||b.age>24)continue;
  let {x,y,z,vx,vy,vz}=b;
  for(let i=1;i<=30&&i+b.age<b.life;i++){
   if(i+b.age===b.returnAt)break;
   vy+=b.grav;vx*=b.drag;vz*=b.drag;x+=vx;y+=vy;z+=vz;
   if(y<=0)break;
   if(i%4===0)point(x,y,z,.052,'#ff8451');
  }
 }
 if(dots){
  dots.count=count;dots.visible=count>0;
  if(count){dots.instanceMatrix.needsUpdate=true;dots.instanceColor.needsUpdate=true;}
 }
}
function clear(){
 for(const a of flights)a.cancel();flights.clear();lastShot=-10;
 for(const s of echoes.splice(0)){s.root.removeFromParent();s.mat.dispose();}
 if(dots){dots.removeFromParent();dots.geometry.dispose();dots.material.dispose();dots.dispose();dots=null;}
}
G.bus.on('scene',clear);
G.feedback={frame,squash,pulse,wallet:node=>{wallet=node;},get reduced(){return !!reduce?.matches;}};
})();
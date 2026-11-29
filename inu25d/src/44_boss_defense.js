// Boss commitments survive light hits. Ranged hits deal damage without freezing
// the boss; sustained aerial pressure provokes a readable, avoidable response.
(function(){'use strict';
const G=window.G,T=window.THREE,H=G.foes.h;
const vulnerable=e=>e.dead||e.grabbedBy>0||e.transforming||e._frenzyShift||['ko','down','getup','grabbed','dizzy'].includes(e.state);
const ranged=(e,info)=>!!e?.def?.boss&&!info?.grab&&!!(info?.projectile||info?.ranged);
function steady(e,info){
 if(!e?.def?.boss||e.dead||e.grabbedBy>0||e.transforming||e._frenzyShift||info?.grab)return false;
 if(ranged(e,info))return true;
 if(vulnerable(e))return false;
 return ranged(e,info)||(info?.power||1)<3||!!(e.pending||e.atk);
}
const markerGeo=new T.RingGeometry(.88,1,36),columnGeo=new T.CylinderGeometry(.13,.13,1,12,1,true),owners=new Set();
function release(e){const mark=e?._antiMark;if(mark){mark.root.removeFromParent();mark.mat.dispose();delete e._antiMark;owners.delete(e);}if(e)delete e._antiAim;}
const bound=(value,lo,hi)=>G.U.clamp(value,lo??-10000,hi??10000);
function target(e){
 const list=G.coop?.enabled?G.coop.players:[G.player];let best=null,value=-Infinity;
 for(const p of list){
  if(!p||p.dead||p.grabbedBy>0||p.y<.55||Math.abs(p.x-e.x)>8.5||Math.abs(p.z-e.z)>2.6)continue;
  const firing=(p._airFireUntil||0)>=G.time.tick||p.refAttack?.air||p.publishedMotion?.air||p._publishedCtx?.ref.player.jAtk>0;
  const score=(firing?10:0)-Math.abs(p.x-e.x)*.2;if(score>value){best=p;value=score;}
 }
 return best;
}
function profile(e){
 const hero=e.def.bitterHero,id=e.type,shape=e.rig?.shape;
 if(hero==='621')return {kind:'coral',name:'コーラル・対空パルス',color:'#ff8a91'};
 if(hero==='nuko'||hero==='watch'||/ghost|slime|lap4/.test(id)||['mothQueen','arachne','queenBee','bioCore','greyKing'].includes(shape))
  return {kind:'seal',name:hero==='nuko'?'黒星・空縛りの術':'天空を包む封印陣',color:'#c6a0ec'};
 if(hero==='mack'||e.def.frenzyStyle==='mecha'||/dragon|lap3/.test(id))
  return {kind:'flak',name:hero==='mack'?'空を狙う三連砲':id==='dragon'?'天を焼く火炎弾':'対空・迎撃斉射',color:e.def.frenzyColor||'#f5bf95'};
 if(hero==='guard8')return {kind:'upper',name:'黒鉄・空割りハンマー',color:'#e6bf8c'};
 if(hero==='shima')return {kind:'upper',name:'黒烈・対空昇龍脚',color:'#efabb9'};
 if(hero==='inu'||hero==='wanden'||hero==='kuro'||/kuroinu|emperor/.test(id))return {kind:'upper',name:'天を裂く迎撃斬り',color:e.def.frenzyColor||'#d7b8ed'};
 return {kind:'pounce',name:'跳ね上がり・迎撃アタック',color:e.def.frenzyColor||'#b7d5ed'};
}
function telegraph(e,aim,p){
 const root=new T.Group(),mat=new T.MeshBasicMaterial({color:p.color,transparent:true,opacity:.74,side:T.DoubleSide,depthWrite:false});
 const ring=new T.Mesh(markerGeo,mat);ring.rotation.x=-Math.PI/2;ring.scale.setScalar(p.kind==='seal'?1.25:1.0);root.add(ring);
 const tube=new T.Mesh(columnGeo,mat);tube.position.y=2.5;tube.scale.y=5;root.add(tube);
 root.position.set(aim.x,.045,aim.z);G.scene.add(root);e._antiMark={root,mat};owners.add(e);
}
function area(e,aim,p,atBoss=false){
 const boss=!!e.def.boss,r=atBoss?2.0:p.kind==='coral'?1.45:1.18;
 const x=atBoss?e.x+e.face*.65:aim.x,z=atBoss?e.z:aim.z;
 G.fx?.burst?.(p.kind==='upper'||p.kind==='pounce'?'slash':p.kind==='coral'?'shock':'magic',x,Math.min(3,aim.y),z,{color:p.color,scale:1.5,dir:e.face});
 // Grounded heroes are safe from the air seal; uppercuts cover nearby space.
 G.combat.area({owner:e,x,y:0,z,r,zr:atBoss?.85:.72,y0:p.kind==='seal'||p.kind==='coral'?.65:.25,y1:7.1,
  airOnly:p.kind==='seal'||p.kind==='coral',dmg:boss?(p.kind==='upper'?23:20):10,power:2,up:.13,kb:.10,dur:5,fx:'ring',color:p.color});
}
function fire(e,aim,p,offset=0){
 const x=e.x+e.face*.62,y=e.y+Math.min(1.2,e.height*.5),z=e.z;
 const frames=18,dx=aim.x-x,dz=aim.z-z,dy=aim.y+.45-y;
 const kind=p.kind==='coral'?'coral':e.type==='dragon'?'fire':e.def.frenzyStyle==='mecha'?'bolt':'star';
 G.combat.shoot({owner:e,kind,x,y,z,vx:dx/frames,vz:dz/frames+offset,vy:dy/frames,grav:0,
  r:.25,dmg:e.def.boss?18:9,power:2,life:45});
 G.fx?.burst?.('stars',x,y,z,{color:p.color,count:4,scale:.6});
}
function moveFor(e,p){
 const upper=p.kind==='upper'||p.kind==='pounce';
 return {id:'antiAir-'+e.type,name:p.name,antiAir:true,pose:p.kind==='seal'||p.kind==='flak'?'cast':upper?'rush':'spin',
  anim:upper?'jump':'throw',heroAnim:upper?'specialUp':'special',len:upper?39:47,recover:e.def.boss?45:52,armor:true,
  fn(actor,t){
   const aim=actor._antiAim;if(!aim)return;
   if(t===0&&upper){actor.vy=.19;actor.onGround=false;}
   if(t===8){
    if(p.kind==='flak'){fire(actor,aim,p,-.035);fire(actor,aim,p,.035);}
    else if(p.kind==='coral'){fire(actor,aim,p);area(actor,aim,p);}
    else area(actor,aim,p,upper);
   }
   if(t===21&&p.kind==='flak')fire(actor,aim,p);
   if(t===22&&p.kind==='upper')area(actor,aim,p,true);
  },onEnd:release};
}
function tick(e){
 if(e._antiMark&&(!e.pending?.def.antiAir&&!e.atk?.def.antiAir||e.dead||e.removed))release(e);
 const p=target(e),firing=p&&((p._airFireUntil||0)>=G.time.tick||p.refAttack?.air||p.publishedMotion?.air||p._publishedCtx?.ref.player.jAtk>0);
 if(!e.def?.boss&&!e.def?.elite&&e.def?.squad!=='ranged')return;
 if(p){if(e._antiTarget!==p.id)e._antiPressure=0;e._antiTarget=p.id;e._antiPressure=Math.min(90,(e._antiPressure||0)+(firing?2:1));}
 else e._antiPressure=Math.max(0,(e._antiPressure||0)-4);
}
function respond(e){
 if(vulnerable(e)||e.scared||e.intangible||!e.entered||e.cool>0||e.atk||e.pending||G.time.tick<(e._antiNext||0))return false;
 const boss=!!e.def.boss;if(!boss&&!e.def.elite&&e.def.squad!=='ranged')return false;
 const t=target(e);if(!t||(e._antiPressure||0)<(boss?30:48))return false;
 const p=profile(e),upper=p.kind==='upper'||p.kind==='pounce',dx=Math.abs(t.x-e.x);
 // Close-range uppercuts require an approach, rather than hitting across the map.
 if(upper&&(dx>2.45||Math.abs(t.z-e.z)>.85)){H.walkTo(e,t.x-e.face*1.25,t.z);return true;}
 if(!boss&&!H.token(e))return false;
 H.face(e,t);const bounds=G.stage?.bounds?.()||{};
 const aim={x:bound(t.x,bounds.xmin,bounds.xmax),y:Math.min(6.2,t.y),z:bound(t.z,bounds.zmin??G.cfg.ZMIN,bounds.zmax??G.cfg.ZMAX)};
 e._antiMove||=moveFor(e,p);
 const windup=G.game?.diff?.frenzy?27:34;
 if(!H.attack(e,e._antiMove,windup))return false;
 release(e);e._antiAim=aim;telegraph(e,aim,p);
 e._antiNext=G.time.tick+(boss?(G.game?.diff?.frenzy?142:185):245);e._antiPressure=0;
 H.say(e,p.name+'！');G.bus.emit('antiAir',{boss:e,target:t,aim:{...aim},kind:p.kind});return true;
}
G.bossDefense={steady,ranged,tick,respond,release,profile};
G.bus.on('shoot',({ent})=>{if(ent?.team===0&&ent.y>.45)ent._airFireUntil=G.time.tick+70;});
for(const event of ['bossFrenzyStart','bossForm'])G.bus.on(event,({boss})=>release(boss));
G.bus.on('scene',()=>{for(const e of [...owners])release(e);});
const remove=G.world.remove;G.world.remove=function(e){release(e);return remove.call(this,e);};
})();

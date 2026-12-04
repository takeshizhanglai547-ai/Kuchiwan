// Boss armour absorbs stagger, never HP damage. Ordinary combo finishers and
// critical hits must not take over the boss's AI or freeze its retaliation.
(function(){'use strict';
const G=window.G,T=window.THREE,H=G.foes.h;
const vulnerable=e=>e.dead||e.grabbedBy>0||e.transforming||e._frenzyShift||['ko','down','getup','grabbed','dizzy'].includes(e.state);
const threshold=e=>e.def?.boss?18:30+(e.id%3)*6;
const scripted=e=>!!(e.def?.flightAI&&e.skyPhase);
const armed=e=>!scripted(e)&&(e.pending?.def.antiAir||e.atk?.def.antiAir||
 (e._antiPressure||0)>=threshold(e)&&G.time.tick>=(e._antiNext||0)&&!!target(e));
const ranged=(e,info)=>!!e&&!e.dead&&!info?.grab&&!!(info?.projectile||info?.ranged)&&!!(e.def?.boss||armed(e));
function steady(e,info){
 if(!e||e.dead||e.grabbedBy>0||e.transforming||e._frenzyShift||info?.grab)return false;
 if(!e.def?.boss)return ranged(e,info);
 if(ranged(e,info))return true;
 // A deliberate close ultimate may break an idle boss's stance. Its ordinary
 // button-chain finisher is not an armour break; thrown bosses still react.
 if(info?.armorBreak&&!e.pending&&!e.atk)return false;
 return true;
}
const meleeLimit=()=>G.game?.diff?.frenzy?3:4;
function absorb(e,info){
 if(!e?.def?.boss||info?.grab||info?.projectile||info?.ranged||e.dead||e._frenzyShift)return;
 if(e._meleeHitTick===G.time.tick)return;e._meleeHitTick=G.time.tick;
 if(G.time.tick-(e._meleeLast??-999)>150)e._meleePressure=0;
 e._meleeLast=G.time.tick;e._meleePressure=Math.min(8,(e._meleePressure||0)+1);
}
function commit(e,def){
 if(!e.def?.boss||(e._meleePressure||0)<meleeLimit()||G.time.tick-(e._meleeLast??-999)>150||G.time.tick<(e._meleeNext||0))return;
 e._meleePressure=0;e._meleeNext=G.time.tick+(G.game?.diff?.frenzy?120:160);
 H.say(e,'その連打、見切ったワン！');G.bus.emit('bossRetaliation',{boss:e,move:def.id||def.name});
}
const markerGeo=new T.RingGeometry(.88,1,36),owners=new Set();
function release(e){const mark=e?._antiMark;if(mark){mark.root.removeFromParent();mark.mat.dispose();delete e._antiMark;owners.delete(e);}if(e){delete e._antiAim;if(e._antiMotion){e.gravScale=e._antiMotion.gravity;e.vx=e.vz=0;delete e._antiMotion;}}}
const bound=(value,lo,hi)=>G.U.clamp(value,lo??-10000,hi??10000);
function target(e){
 const list=G.coop?.enabled?G.coop.players:[G.player];let best=null,value=-Infinity;
 for(const p of list){
  if(!p||p.dead||p.grabbedBy>0||p.y-(G.terrain?.heightAt(p.x,p.z)||0)<.55||Math.abs(p.x-e.x)>(e.def?.boss?11:5.8)||Math.abs(p.z-e.z)>2.6)continue;
  const firing=(p._airFireUntil||0)>=G.time.tick||p.refAttack?.air||p.publishedMotion?.air||p._publishedCtx?.ref.player.jAtk>0;
  const score=(firing?10:0)-Math.abs(p.x-e.x)*.2;if(score>value){best=p;value=score;}
 }
 return best;
}
function profile(e){
 const hero=e.def.bitterHero,id=e.type,shape=e.rig?.shape;
 if(!e.def.boss&&(['sniper','mecha','thrower'].includes(id)||e.def.squad==='ranged'))return {kind:'flak',motion:'aimUp',name:'構え上げ・迎撃ショット',color:e.def.frenzyColor||'#f5bf95'};
 if(hero==='621')return {kind:'coral',motion:'jetRise',name:'コーラル噴射・昇空爪',color:'#ff8a91'};
 if(hero==='nuko'||hero==='watch'||/ghost|slime|lap4/.test(id)||['mothQueen','arachne','queenBee','bioCore','greyKing'].includes(shape))
  return {kind:'seal',motion:'spellRise',name:hero==='nuko'?'黒星まとい・昇空アッパー':'魔力旋回・昇空アッパー',color:'#c6a0ec'};
 if(hero==='mack'||e.def.frenzyStyle==='mecha'||/dragon|lap3/.test(id))
  return {kind:'flak',motion:'aimUp',name:hero==='mack'?'空を狙う三連砲':id==='dragon'?'天を焼く火炎弾':'対空・迎撃斉射',color:e.def.frenzyColor||'#f5bf95'};
 if(hero==='guard8')return {kind:'upper',motion:'hammerRise',name:'黒鉄・空割りハンマー',color:'#e6bf8c'};
 if(hero==='shima')return {kind:'upper',motion:'risingKick',name:'黒烈・対空昇龍脚',color:'#efabb9'};
 if(hero==='inu'||hero==='wanden'||hero==='kuro'||/kuroinu|emperor/.test(id))return {kind:'upper',motion:'risingSlash',name:'天を裂く迎撃斬り',color:e.def.frenzyColor||'#d7b8ed'};
 return {kind:'pounce',motion:/garm|cerbe|hound|pangolin|beast/.test(id+' '+shape)?'clawLeap':'uppercut',name:'踏み込み・昇空アッパー',color:e.def.frenzyColor||'#b7d5ed'};
}
function telegraph(e,aim,p){
 const root=new T.Group(),mat=new T.MeshBasicMaterial({color:p.color,transparent:true,opacity:.74,side:T.DoubleSide,depthWrite:false});
 const ring=new T.Mesh(markerGeo,mat);ring.rotation.x=-Math.PI/2;ring.scale.setScalar(p.kind==='seal'?1.25:1.0);root.add(ring);
 root.position.set(e.x+e.face*.60,.085,e.z);G.scene.add(root);e._antiMark={root,mat};owners.add(e);
}
function contact(e,p){
 const a=e.atk;if(!a)return;const h=Math.min(2.4,e.height||1.5),x=e.x+e.face*(.38+h*.23),y=e.y+h*.35;
 const area=G.combat.area({owner:e,x,y,z:e.z,r:.70+h*.20,zr:.64,y0:-.18,y1:h*.67,airOnly:true,
  dmg:e.def.boss?(p.kind==='upper'?29:26):14,power:3,up:.18,kb:.10,dur:1});
 area.sets=a.antiContacts||=(new Set());
}
function fire(e,aim,p,offset=0){
 const x=e.x+e.face*.62,y=e.y+Math.min(1.2,e.height*.5),z=e.z;
 const frames=G.game?.diff?.frenzy?10:12,dx=aim.x-x,dz=aim.z-z,dy=aim.y+.45-y;
 const kind=e.type==='dragon'?'fire':e.type==='warCavalry'?'arrow':e.type==='thrower'?'bone':e.def.frenzyStyle==='mecha'||/^mecha|^lap3/.test(e.type)||e.type==='sniper'||e.def.bitterHero==='mack'?'bolt':'star';
 G.combat.shoot({owner:e,kind,x,y,z,vx:dx/frames,vz:dz/frames+offset,vy:dy/frames,grav:0,
  r:e.def.boss?.34:.27,dmg:e.def.boss?23:12,power:3,life:45});
 G.fx?.burst?.('stars',x,y,z,{color:p.color,count:4,scale:.6});
}
function moveFor(e,p){
 const upper=p.kind!=='flak';
 return {id:'antiAir-'+e.type,name:p.name,antiAir:true,antiMotion:p.motion||'uppercut',windup:24,pose:upper?'rise':'cast',
  anim:upper?'jump':'throw',heroAnim:upper?'specialUp':'special',len:upper?73:43,recover:e.def.boss?48:52,armor:true,
  fn(actor,t){
   const aim=actor._antiAim;if(!aim)return;
   if(t===0)actor._antiMotion={gravity:actor.gravScale,style:p.motion||'uppercut',face:actor.face};
   if(upper&&t<7){actor.vx=actor.face*.055;actor.vz=0;}
   if(t===7&&upper){actor.gravScale=1;actor.vy=G.U.clamp(Math.sqrt(Math.max(2.4,aim.y-.5)*.024),.27,.37);actor.onGround=false;actor.vx=G.U.clamp((aim.x-actor.x)/15,-.22,.22);actor.vz=G.U.clamp((aim.z-actor.z)/15,-.045,.045);
    G.fx?.burst?.('dustRing',actor.x,.08,actor.z,{scale:1.15,color:p.color});}
   if(upper&&t>=8&&t<=29){contact(actor,p);if(t===9||t===15)G.fx?.burst?.('slash',actor.x+actor.face*.65,actor.y+actor.height*.65,actor.z,{color:p.color,scale:1.2,angle:-1.25,dir:actor.face});}
   if(t===7&&p.kind==='flak'){fire(actor,aim,p,-.035);fire(actor,aim,p,.035);}
   if(t===18&&p.kind==='flak')fire(actor,aim,p);
   if(t===24&&upper)actor.vx=0;
  },onEnd:release};
}
function observe(e){
 const p=target(e),firing=p&&((p._airFireUntil||0)>=G.time.tick||p.refAttack?.air||p.publishedMotion?.air||p._publishedCtx?.ref.player.jAtk>0);
 if(e.team!==1||e.dead||e.scared||scripted(e))return;
 const down=p&&(p._airDownUntil||0)>G.time.tick;
 if(p){if(e._antiTarget!==p.id)e._antiPressure=0;e._antiTarget=p.id;e._antiPressure=Math.min(90,(e._antiPressure||0)+(down?3:firing?2:1));}
 else e._antiPressure=Math.max(0,(e._antiPressure||0)-4);
}
function prepare(e){if(e._antiObservedTick===G.time.tick)return;e._antiObservedTick=G.time.tick;observe(e);}
function tick(e){
 if(e._antiMark&&(!e.pending?.def.antiAir&&!e.atk?.def.antiAir||e.dead||e.removed))release(e);
 if(e._antiObservedTick!==G.time.tick)observe(e);
 if(e.def?.boss&&!vulnerable(e)&&!scripted(e)&&!e.scared&&!e.intangible&&e.entered&&!e.pending&&!e.atk&&
   (e.state==='idle'||e.state==='move')&&(e._meleePressure||0)>=meleeLimit()&&
   G.time.tick-(e._meleeLast??-999)<=150&&G.time.tick>=(e._meleeNext||0)&&G.time.tick>=(e._bossRecoveryUntil||0)){
  // Retaliate with the boss's own authored move. Preserve its warning and a
  // real recovery interval; never replace an attack already in progress.
  e.cool=Math.min(e.cool,6);
 }
}
function respond(e){
 if(vulnerable(e)||scripted(e)||e.scared||e.intangible||!e.entered||e.cool>0||e.atk||e.pending||G.time.tick<(e._antiNext||0))return false;
 const boss=!!e.def.boss;
 const t=target(e);if(!t||(e._antiPressure||0)<threshold(e))return false;
 let p=profile(e);const dx=Math.abs(t.x-e.x);
 if(boss&&p.kind!=='flak'&&dx>3.1)p={kind:'flak',motion:'aimUp',name:'構え上げ・迎撃弾',color:p.color};
 const upper=p.kind!=='flak';
 // Close-range uppercuts require an approach, rather than hitting across the map.
 if(upper&&(dx>3.1||Math.abs(t.z-e.z)>.85)){H.walkTo(e,t.x-e.face*1.5,t.z);return true;}
 if(!boss&&!H.token(e))return false;
 H.face(e,t);const bounds=G.stage?.bounds?.()||{};
 const aim={x:bound(t.x,bounds.xmin,bounds.xmax),y:Math.min(6.2,t.y),z:bound(t.z,bounds.zmin??G.cfg.ZMIN,bounds.zmax??G.cfg.ZMAX)};
 if(e._antiKind!==p.kind){e._antiMove=moveFor(e,p);e._antiKind=p.kind;}
 const windup=G.game?.diff?.frenzy?20:24;
 if(!H.attack(e,e._antiMove,windup))return false;
 release(e);e._antiAim=aim;telegraph(e,aim,p);
 e._antiNext=G.time.tick+(boss?(G.game?.diff?.frenzy?105:130):(G.game?.diff?.frenzy?150:180));e._antiPressure=0;
 G.bus.emit('antiAir',{boss:e,target:t,aim:{...aim},kind:p.kind});return true;
}
// Briefly read an airborne target instead of committing a ground-only swipe
// one tick before the counter becomes ready. Existing moves are never cut off.
function anticipate(e){
 if(vulnerable(e)||scripted(e)||e.scared||e.intangible||!e.entered||e.cool>0||e.atk||e.pending||G.time.tick<(e._antiNext||0))return false;
 const p=target(e);if(!p)return false;
 H.face(e,p);if(!e.def.boss&&Math.abs(p.x-e.x)>2.8)H.walkTo(e,p.x-e.face*1.5,p.z);else H.stop(e);
 return true;
}
G.bossDefense={steady,ranged,absorb,commit,tick,prepare,respond,anticipate,release,profile};
G.bus.on('shoot',({ent,airborne,downward})=>{if(ent?.team===0&&(ent.y-(G.terrain?.heightAt(ent.x,ent.z)||0)>.45||airborne)){ent._airFireUntil=G.time.tick+70;if(downward)ent._airDownUntil=G.time.tick+85;}});
for(const event of ['bossFrenzyStart','bossForm'])G.bus.on(event,({boss})=>{release(boss);if(boss){boss._meleePressure=0;boss._meleeLast=-999;}});
G.bus.on('scene',()=>{for(const e of [...owners])release(e);});
const remove=G.world.remove;G.world.remove=function(e){release(e);return remove.call(this,e);};
})();

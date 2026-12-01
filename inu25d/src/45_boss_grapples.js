// Boss wrestling: throws remain useful, but holding a boss forever is unsafe.
// All timing uses combat ticks, so pause, hitstop and story events freeze it.
(function(){'use strict';
const G=window.G,H=G.foes.h,active=new Set();
const players=()=>G.coop?.enabled?G.coop.players:[G.player];
const rage=()=>!!G.game?.diff?.frenzy;
function resists(e){return !!e?.def?.boss&&(e._gripResistUntil||0)>G.time.tick;}
function release(e,escaped=false){
 const p=e?._bossVictim;if(!p)return false;
 const held=G.published?.releaseEnemyHold(p,e)||false;
 delete e._bossVictim;active.delete(e);
 if(escaped&&!p.dead){
  const r=G.published.native(p)?.player;if(r){r.invuln=Math.max(r.invuln,22);p.inv=r.invuln;}
  G.fx?.text?.('ぬけた！',p.x,p.y+1.6,p.z,'say',{life:65});
  G.bus.emit('bossGrabEscape',{boss:e,player:p});
 }
 return held;
}
function tick(e){
 if(e._bossVictim&&(e.dead||e.removed||e.scared||e._frenzyShift||e._bossVictim.dead||e._bossVictim.removed||!e.atk&&!e.pending))release(e,true);
}
function breakGrip(p,ctx,e,native){
 ctx.ref.gripControl('release');
 native.controlled=false;native.grabbedBy=0;native.state='walk';native.stun=0;native.vx=native.vz=0;native.z=0;
 e.grabbedBy=0;e.publishedReactive=false;e._gripHold=0;e._gripResistUntil=G.time.tick+90;e._gripOwner=null;
 e.vx=e.vz=e.vy=0;e.y=0;e.onGround=true;e.stun=0;G.combat.cancel(e);e.pending=null;
 G.setState(e,'idle');G.setAnim(e,'roar',24);e.cool=32;
 const r=ctx.ref.player,away=p.x<e.x?-1:1;r.vx=away*6;
 G.fx?.burst?.('shock',e.x,.65,e.z,{color:'#ffd6a6',scale:1.25});H.say(e,'つかみを 振りほどいた！');
 G.bus.emit('bossGripBreak',{boss:e,player:p});
}
function afterPlayer(p,ctx){
 const r=ctx.ref.player;
 for(const [e,native]of ctx.foes){
  if(!e.def?.boss)continue;
  if(r.state!=='grab'||r.grabEnemy!==native||e.dead||e._frenzyShift){if(e._gripOwner===p){e._gripHold=0;e._gripOwner=null;}continue;}
  if(e._gripOwner!==p){e._gripOwner=p;e._gripHold=0;}
  const limit=rage()?56:76;e._gripHold++;
  if(e._gripHold===limit-26)H.say(e,'ぐぐっ… 振りほどくぞ！');
  if(e._gripHold>=limit)breakGrip(p,ctx,e,native);
 }
 for(const e of [...active]){
  if(e._bossVictim!==p)continue;
  const grip=r.grabbedByEnemy;
  if(e.dead||e.removed||e.scared||e._frenzyShift||p.dead||p.removed||!e.atk&&!e.pending){release(e,true);continue;}
  if(grip?.owner!==e){release(e,true);continue;}
  const bounds=G.stage?.bounds?.()||{};
  p.x=G.U.clamp(e.x+e.face*(e.radius+p.radius*.6),bounds.xmin??0,bounds.xmax??10000);p.z=e.z;p.y=0;
  r.x=p.x*60;r.z=0;r.vx=r.vz=0;p.vx=p.vy=p.vz=0;
 }
}
function profile(e){
 const hero=e.def.bitterHero;
 if(hero==='621')return {name:'コーラル・キャッチ',color:'#ff8a91',fx:'magic'};
 if(hero==='nuko'||/ghost|lap4/.test(e.type))return {name:'魔力のわっか・つかみ',color:'#c8adf5',fx:'magic'};
 if(e.def.frenzyStyle==='mecha'||hero==='mack')return {name:'メカアーム・ホールド',color:'#a8e5f0',fx:'shock'};
 if(hero==='kuro'||hero==='guard8'||/emperor|garm/.test(e.type))return {name:'剛腕・つかみ投げ',color:'#ffd5a2',fx:'shock'};
 return {name:'肉球キャッチ・投げ',color:e.def.frenzyColor||'#f4bbd0',fx:'ring'};
}
function moveFor(e){const theme=profile(e);return {
 id:'bossGrab-'+e.type,name:theme.name,len:66,recover:64,armor:true,anim:'throw',heroAnim:'grab',pose:'rush',bossGrab:true,
 fn(b,t){
  if(t===8){
   const p=b._grabAim;b._grabAim=null;
   if(p&&!p.dead&&!p.removed&&p.y<.4&&Math.abs(p.z-b.z)<.72&&H.dist(b,p)<1.65&&G.published?.holdByEnemy(p,b)){
    b._bossVictim=p;b._gripRescue=0;active.add(b);H.say(b,'つかまえた！ 連打で脱出！');
    G.fx?.burst?.(theme.fx,p.x,.8,p.z,{color:theme.color,scale:1.2});G.bus.emit('bossGrabStart',{boss:b,player:p});
   }
  }
  if(t>8&&t<46&&b._bossVictim&&t%12===0)G.fx?.burst?.('ring',b.x+b.face*.5,.8,b.z,{color:theme.color,scale:.65});
  if(t===46){const p=b._bossVictim;if(p&&release(b)){
   G.combat.damage(p,26,{src:b,dir:b.face,kind:'blunt',power:3,unblockable:true});
   G.fx?.burst?.(theme.fx,p.x,.15,p.z,{color:theme.color,scale:1.6});G.cam?.shake?.(4,16);
   G.bus.emit('bossGrabThrow',{boss:b,player:p});
  }}
 },onEnd(b){release(b,true);delete b._grabAim;}
};}
function respond(e){
 if(!e.def?.boss||!e.entered||e.dead||e.scared||e.intangible||e._frenzyShift||e.grabbedBy||e.cool>0||e.atk||e.pending)return false;
 e._bossGrabNext??=G.time.tick+110;
 if(G.time.tick<e._bossGrabNext)return false;
 const p=H.target(e);if(!p||p.dead||p.y>.35||Math.abs(p.z-e.z)>.6||H.dist(e,p)>1.5||G.published?.native(p)?.player.grabbedByEnemy)return false;
 H.face(e,p);e._bossGrabMove||=moveFor(e);
 if(!H.attack(e,e._bossGrabMove,rage()?28:36))return false;
 e._grabAim=p;e._bossGrabNext=G.time.tick+(rage()?310:400);
 H.say(e,e._bossGrabMove.name+'！ よけて！');return true;
}
G.bossGrapples={tick,afterPlayer,respond,resists,release,profile};
G.bus.on('hit',d=>{const e=d.target;if(e?._bossVictim&&d.src?.team===0&&d.dmg>0){e._gripRescue=(e._gripRescue||0)+d.dmg;if(e._gripRescue>=35||e.dead)release(e,true);}});
for(const event of ['bossFrenzyStart','bossForm','bossDown'])G.bus.on(event,({boss})=>{if(boss)release(boss,true);});
G.bus.on('scene',()=>{for(const e of [...active])release(e);for(const p of players()){if(!p)continue;const r=G.published?.native(p)?.player;if(r?.grabbedByEnemy?.owner?.def?.boss)G.published.releaseEnemyHold(p,r.grabbedByEnemy.owner);}});
const remove=G.world.remove;G.world.remove=function(e){release(e,true);return remove.call(this,e);};
})();

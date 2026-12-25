// The local guard uniform, stance and opening pattern follow the destination.
// Modify individual actors only. The same soldier can visit multiple chapters.
(function(){'use strict';
const G=window.G,T=window.THREE,F=G.foes,H=F.h,PI=Math.PI;
const palettes=['#e36060','#77a64e','#539dd9','#298e96','#a04354','#5e718c','#994e78','#9377bb','#c75037','#ff9f55'];
const ornaments=new Map();
function dress(e,lap,ch,k){
 const rig=e.rig;if(!rig?.root)return;
 const key=lap+'-'+ch;
 if(!ornaments.has(key)){
  const b=G.look.builder(),g=G.look.geo,c=palettes[lap-1],rim=['#ffce67','#b4edeb','#ffe6eb','#fff4cb','#ff978f'][ch%5];
  const ell=(col,x,y,z,w,h,a=0)=>b.add(g.sphere(1,10,7),col,[x,y,z],[0,0,a],[w,h,.063]);
  const rod=(col,x,y,z,w,h,a=0)=>b.add(g.cylinder(w,w,h,8),col,[x,y,z],[0,0,a]);
  for(const d of [-1,1]){
   const x=d*.21;
   if(k>=6){const a=(k-6)*.19;rod(c,x,.116,0,.039,.34,-d*a);ell(rim,x+d*.16*Math.sin(a),.256,0,.09,.079);for(let i=0;i<=k-6;i++)ell(c,x+d*(.064+i*.038),.12+i*.042,.02,.067,.032,d*.52);}
   if(k===0){for(let j=0;j<3;j++)ell(j===1?rim:c,x+d*j*.062,.11+j*.034,0,.06,.174,-d*(.24+j*.44));}
   if(k===1){rod(c,x,.12,0,.023,.30,-d*.4);ell(rim,x+d*.064,.27,0,.075,.071);}
   if(k===2){b.add(g.cone(.089,.33,8),rim,[x,.16,0],[0,0,-d*.42]);rod(c,x,.064,0,.09,.066,-d*.42);}
   if(k===3){b.add(g.box(.155,.28,.065),c,[x,.145,0],[0,0,-d*.48]);ell(rim,x,.17,.045,.048,.048);}
   if(k===4){for(let j=0;j<5;j++){const a=j*PI*.4;ell(c,x+Math.sin(a)*.081,.135+Math.cos(a)*.081,0,.051,.09,-a);}ell(rim,x,.135,.05,.056,.054);}
   if(k===5){ell(c,x,.08,0,.18,.125,-d*.37);ell(rim,x,.08,.043,.105,.073,-d*.37);}
  }
  ell(c,0,0,0,.285,.076);
  for(let j=0;j<1+(ch-1)%3;j++)ell(rim,(j-(ch-1)%3*.5)*.075,.015,.047,.032,.042);
  const geo=b.build();geo.userData.shared=true;ornaments.set(key,geo);
 }
 const mat=G.look.vmat({instance:true}),crest=new T.Mesh(ornaments.get(key),mat);
 crest.name='crest-'+key;rig.root.add(crest);crest.scale.setScalar(e.height*.67);
 const update=rig.update.bind(rig),dispose=rig.dispose?.bind(rig);
 rig.update=(a,dt)=>{
  update(a,dt);const v=rig.attackPose;
  crest.visible=!a.dead&&!a.intangible&&!a.burrowed&&a.state!=='down'&&!a.grabbedBy;
  crest.position.set(0,e.height*(.87+(v?.hit||0)*.028),0);
  crest.rotation.z=.05*Math.sin(a.animT*.11)-.13*(v?.wind||0)*e.face;
  mat.opacity=rig._accessAlpha??1;
 };
 rig.dispose=()=>{mat.dispose();dispose?.();};
}
const patterns=['旋回斬り','跳び込み','かち上げ','三つ矢','花火投げ','二段突き','返し扇','地走り','星降らし','大車輪','三連射'];
function missile(e,p,kind,speed,dmg,angle=0,drop=false){
 const a=Math.atan2(p.z-e.z,p.x-e.x)+angle;
 const q={kind,x:e.x,y:e.y+.76,z:e.z,vx:Math.cos(a)*speed,vz:Math.sin(a)*speed,dmg,r:.29,life:90,power:2};
 if(drop)Object.assign(q,{vy:-.055,grav:-.012,onGround:'die',boom:{fx:'flame',r:1.25,dmg,power:2}});
 H.shoot(e,q);
}
function localMove(k,lap,ch){
 const shot=[3,4,6,8,10].includes(k),heavy=k===2||k===7,speed=.17+ch*.007,damage=6+Math.min(lap,6)+ch%4;
 const times=k===10?[7,15,23]:k===9?[6,13,20]:k===5?[8,19]:k===0?[9,21]:[k===1?15:12];
 const m={id:'route-'+lap+'-'+ch,name:patterns[k],pose:['spin','rush','slam','cast','cast','thrust','cast','slam','cast','spin','cast'][k],anim:shot?'throw':'swipe',len:times.at(-1)+15,recover:36+ch%4*4,
  motion:times.map(at=>({at,kind:shot?'shot':'hit'})),fn(e,t){
   if(k===9&&t>=4&&t<=20)e.vx=e.face*.102;
   if(k===1&&t===2){e.vy=.207;e.onGround=false;}
   if(k===1&&t>=2&&t<=15)e.vx=e.face*.133;
   if(k===5&&[5,16].includes(t))e.vx=e.face*.17;
   if(!times.includes(t))return;
   const p=H.target(e);if(!p)return;
   if(k===6)H.shoot(e,{kind:'wave',x:e.x,y:e.y+.72,z:e.z,vx:e.face*.235,vz:0,life:56,returnAt:16,pierce:1,dmg:damage,r:.33});
   else if(k===7){G.fx.burst('shock',e.x,.1,e.z,{scale:1.3});G.combat.area({owner:e,x:e.x+e.face*.95,z:e.z,y:e.y,y1:.45,r:1.43,zr:.92,dur:5,dmg:damage,power:2});}
   else if(k===8)H.shoot(e,{kind:'star',x:p.x,y:3.35,z:p.z,vx:0,vz:0,vy:-.115,life:32,r:.34,dmg:damage});
   else if(k===10)missile(e,p,'ball',speed,damage*.65,(t-15)*.018);
   else if(k===3){for(const a of [-1,0,1])missile(e,p,lap===3?'beam':'arrow',speed,damage,a*(.11+ch*.009));}
   else if(k===4)H.shoot(e,{kind:'grenade',x:e.x,y:e.y+.86,z:e.z,vx:(p.x-e.x)/31,vz:(p.z-e.z)/31,vy:.134,grav:-.011,life:44,dmg:damage,r:.29,boom:{r:1.1,dmg:damage,fx:'flame',power:2}});
   else G.fx.burst(heavy?'shock':k===1?'dustRing':'slash',e.x+.6*e.face,e.y+.65,e.z,{dir:e.face,scale:1.05,color:palettes[lap-1]});
  }};
 if(!shot&&k!==7)m.hits=times.map(at=>({at,dur:4,x0:k===0||k===9?-1.22:-.1,x1:k===5?1.68:1.39,zr:k===0?.95:.59,y0:-.25,y1:heavy?2.45:1.45,dmg:times.length>1?Math.ceil(damage*.65):damage,power:heavy?2:1,kind:'blunt',up:heavy?.22:.07,kb:.12,stun:12}));
 return m;
}
const profiles=new Map();
G.bus.on('foeSpawn',({ent:e})=>{
 const s=G.stage?.info;
 if(!s||G._arena||e.def.boss||e.minion||e.def.terrainSentry||e.def.flightAI||e.type==='kosodoro'||/^(madPup|mystic|mikoshi|horseCrew|vampire)|Cavalry$/.test(e.type))return;
 const lap=s.lap||1,ch=s.chapter||s.no,k=(lap+ch-2)%11;
 if(!profiles.has(s))profiles.set(s,localMove(k,lap,ch));
 e.localMove=profiles.get(s);
 e.hp=e.maxHp=Math.max(1,Math.round(e.maxHp*(.94+.023*ch+(k===2?.17:0))));
 e.atkMul=(e.atkMul||1)*(.97+ch*.02);
 e.def={...e.def,spd:e.def.spd*(k===1?1.2:k===2?.88:1+ch*.012)};
 dress(e,lap,ch,k);
});
const partners={lap2Boss4:['lap2Boss1','大あごと双鎌、今度は一緒に森を手入れするワン！'],lap5Boss7:['lap5Boss8','六文銭に誓って、次は二人で村を守るワン！'],lap7Boss1:['lap7Boss2','相棒の剣はもう怖くない。拳で握手だワン！']};
const warp=new Set(['lap2Boss3','lap3Boss1','lap4Boss3','lap7Boss3','lap8Boss4','lap9Boss4']);
const air=new Set(['lap2Boss5','lap3Boss2','lap6Boss3','lap8Boss2']);
function partner(e){const b=e?.tagMate;return b&&!b.dead&&!b.removed&&b.hp>0?b:null;}
G.bus.on('bossIntro',({boss:e,mid})=>{
 if(mid||!e||e.tagMate)return;
 if(warp.has(e.type))e.artRole='warp';
 if(air.has(e.type))e.artRole='air';
 const tag=partners[e.type];if(!tag)return;
 const b=G.stage.bounds(),q=F.spawn(tag[0],G.U.clamp(e.x+1.45,b.xmin+.7,b.xmax-.7),1.25,{entrance:'ready',boss:true,face:-1});
 q.entered=q.introDone=true;q.state='idle';q.cool=107;q.inv=100;q.intangible=true;q.waitForPair=true;q.tagFarewell=tag[1];
 for(const [a,m,r]of [[e,q,.79],[q,e,.56]]){
  a.hp=a.maxHp=Math.round(a.maxHp*r);a.tagMate=m;a.artRole='pair';a.hpShowT=99999;
 }
 e.tagLeader=true;
});
// Start together, before independent reactive moves can desynchronise the pair.
G.bus.on('bossEntranceReady',({boss:e})=>{
 const mate=partner(e);
 if(!e?.tagLeader||!mate?.waitForPair)return;
 mate.waitForPair=false;mate.intangible=false;mate.inv=0;
 mate.cool=e.cool=0;
 act(e);
});
const charge=(id,pose,len,frames,fn)=>({id,name:id,pose,len,anim:pose==='cast'?'throw':'swipe',motion:frames.map(at=>({at,kind:pose==='cast'?'shot':'hit'})),recover:34,fn});
function slide(e,p,t,from,to,flight){
 const u=G.U.clamp((t-from)/(to-from),0,1);
 const a=e.atk;
 if(!a.line){const b=G.stage.bounds();a.line=[e.x,e.z,G.U.clamp(p.x+e.face*1.55,b.xmin+.6,b.xmax-.6),p.z];}
 const [x,z,x2,z2]=a.line;
 e.x=x+(x2-x)*u;e.z=z+(z2-z)*u;
 if(flight)e.y=.18+2.1*(1-u)**2;
 if(t%5===0){G.fx.burst('windRibbon',e.x,e.y+.4,e.z,{dir:e.face});G.combat.area({owner:e,x:e.x,y:e.y,z:e.z,r:1.04,zr:.72,y1:1.48,dmg:16,power:2,dur:2});}
}
const phase=charge('影渡り・挟撃','cast',57,[18,36],(e,t)=>{
 const p=H.target(e);if(!p)return;
 if(t===2){
  const b=G.stage.bounds();G.fx.burst('smoke',e.x,.55,e.z);
  const a=Math.max(b.xmin+.82,p.x-4.3),d=Math.min(b.xmax-.82,p.x+4.3);
  e.x=Math.abs(a-p.x)>Math.abs(d-p.x)?a:d;e.z=p.z*.52;H.face(e,p);G.fx.burst('stars',e.x,.85,e.z,{scale:1.35});
 }
 if(t===18||t===36){H.face(e,p);for(const a of t===18?[-.22,0,.22]:[-.1,.1])missile(e,p,e.type==='lap9Boss4'?'star':'shadow',.245,15,a);}
});
const bombs=charge('雲上爆撃','cast',65,[10,27,44],(e,t)=>{
 const p=H.target(e);if(!p)return;H.face(e,p);
 if([10,27,44].includes(t))missile(e,p,'grenade',Math.min(.25,H.dist(e,p)/20),17,0,true);
});
const dive=charge('疾風急降下','rush',54,[19],(e,t)=>{
 const p=H.target(e);if(!p)return;if(t>=4&&t<=24)slide(e,p,t,4,24,true);
});
const pincer=charge('双陣・切り込み','rush',43,[12],(e,t)=>{const p=H.target(e);if(p&&t>=5&&t<=21)slide(e,p,t,5,21,false);});
const cover=charge('双陣・援護射撃','cast',49,[9,28],(e,t)=>{const p=H.target(e);if(p&&(t===9||t===28)){H.face(e,p);missile(e,p,'star',.246,14);}});
function free(e){return !e.dead&&!e._arrival&&!e._frenzyShift&&!e.grabbedBy&&!e.transforming&&!e.pending&&!e.atk&&['idle','move'].includes(e.state)&&e.cool<=0&&!e._bossVictim;}
function act(e){
 if(!free(e)||!e.entered)return false;
 const p=H.target(e);if(!p)return false;
 if(e.localMove){
  if(G.time.tick<(e.nextRegional||0)||H.dist(e,p)>(e.localMove.pose==='cast'?5.3:e.localMove.pose==='rush'?2.46:1.52)||Math.abs(e.z-p.z)>.62||!H.token(e))return false;
  H.face(e,p);if(H.attack(e,e.localMove,27))e.nextRegional=G.time.tick+245;return true;
 }
 if(!e.artRole||G.time.tick<(e._bossRecoveryUntil||0))return false;
 const mate=partner(e);
 if(mate){
  if(G.time.tick<(e.nextPair||0))return false;
  if(!free(mate)){if((mate.cool<36||mate.atk||mate.pending)&&!mate.grabbedBy&&!mate._frenzyShift){H.walkTo(e,p.x+(e.tagLeader?-2:2),p.z);return true;}return false;}
  const front=e.tagLeader!==!!e.pairSwap?e:mate,back=front===e?mate:e;
  H.face(front,p);H.face(back,p);H.attack(front,pincer,35);H.attack(back,cover,22);
  e.nextPair=mate.nextPair=G.time.tick+240;e.pairSwap=mate.pairSwap=!e.pairSwap;
  G.bus.emit('pairAttack',{front,back});return true;
 }
 if(e.artRole==='pair')return false;
 const n=e.artCycle||0;e.artCycle=n+1;
 if(n%3===2)return false;
 const m=e.artRole==='warp'?phase:n%3===0?bombs:dive;
 H.face(e,p);return H.attack(e,m,30);
}
function fly(e){
 if(e.artRole!=='air'||!e.entered||e.dead||e._arrival||e._frenzyShift||e.transforming||e.grabbedBy||e._bossVictim||e._signatureState||e.publishedReactive||['hurt','down','getup','ko'].includes(e.state))return;
 const a=e.atk;if(a?.def===dive&&a.t>=4&&a.t<=24)return;
 const cruise=e.pending?.def===bombs||a?.def===bombs||e.pending?.def===dive;
 const y=cruise?2.21+Math.sin(G.time.tick*.08)*.24:.36+Math.sin(G.time.tick*.09)*.14;
 e.y+=G.U.clamp(y-e.y,-.16,.12);e.vy=0;e.onGround=false;
}
const tick=F.tick;
F.tick=function(e){
 if(e.waitForPair){
  if(partner(e)?._arrival)return;
  e.intangible=e.waitForPair=false;
 }
 const out=tick.call(this,e);fly(e);return out;};
G.encounterArts={act,partner,profiles};
})();

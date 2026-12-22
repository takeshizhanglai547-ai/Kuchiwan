// Read the real fighter attack clock. Wind-up and recovery belong to this
// instance only: never mutate the reference moves or another player's gear.
(function(){'use strict';
const G=window.G,T=window.THREE,PI=Math.PI,C=t=>Math.max(0,Math.min(1,t)),ease=t=>C(t)**2*(3-2*C(t));
const styles={
 snipe:['sniper railgun laserrifle coilgun crossbow','照準を絞る高速弾',1,1,4],
 volley:['minigun smg gatling2 nailgun','連射・反動を抑える',1,1,-1],
 shell:['grenadel plasma bombsatchel flamethr flamer autoshot','重い一発・広い弾道',1,1,3],
 frost:['icerod gravrod mirrorw crystal','結晶をかざす広域魔法',1.1,1.05,1],
 rune:['bell grimoire bloomrod censer tarot voodoo','両手で広げる魔法陣',1.04,1,2],
 comet:['flamerod orb thunderod starbow','速い魔力の放出',1.12,1,1],
 thrust:['rapier estoc lance yari pilebunker','踏み込み突き',1.23,.91,0],
 quick:['kodachi wakizashi gladius kali tekko jitte emeici nunchaku2 lockpick','速い切り返し',.95,.91,-2],
 great:['gsword zweihander claymore otachi nodachi zanbatou2 pillar anchor breaker wreckball chui','溜めて叩き割る',1.12,1.27,7],
 sweep:['naginata2 nagamaki guandao bostaff shaolin ironfan tessen2 dadao broom','横薙ぎ・奥まで届く',1.07,1.08,3],
 draw:['iaito shirasaya katana tachi muramasa canesword','抜き打ちの一閃',1.13,1.14,3],
 tether:['whipchain whip rope grapple fishhook meteorh sansetsu urumi yoyo','しなる遠打ち',1.36,1,4],
 hook:['khopesh hookswd sickle','かぎ爪で引き斬り',1.04,1.12,1],
 power:['bshield ironfist ramplate junkarm jackdrill turbine magnetarm chainsaw','体重を乗せた押し込み',1,1.13,3],
 castChain:['kusarigama2','分銅を画面端まで投げる。戻す間は隙が大きい',1,1.12,15]
};
const names={gun:'反動を受けて発射',magic:'魔力を練って放つ',fan:'回転投げ',gadget:'低い姿勢で投げる',sword:'大きく振り抜く',bow:'弦を引き絞る',cane:'手首を返す',katana:'袈裟斬り'};
const table=new Map();
for(const [s,[ids]]of Object.entries(styles))for(const id of ids.split(' '))table.set(id,s);
function style(w){return table.get(w.id)||G.equipmentVisual.family(w);}
function stats(w){
 const k=style(w),v=styles[k];
 if(!v)return w;
 return {...w,dmg:w.dmg*v[3],reach:w.reach*v[2]};
}
function label(w){const h=G.handles?.find(w.owner||w.who,w.id);if(h)return h.title;const k=style(w);return styles[k]?.[1]||names[k]||'踏み込んで振り抜く';}
function tune(a,r){
 if(!a?.def?.act||a.artSet)return;
 const h=G.handles?.find(r.kind,r.weapon);
 if(h&&(a.armory?.ultimate||a.def.ultMove||a.def.isUlt)){
  const d=a.def,melee=!h.speed&&!d.noMelee&&!d.cast;
  a.artSet=true;
  // Keep scripted projectile and ride clocks intact. Only change weapon contact volumes.
  a.def={...d,signature:h,castChain:h.path==='chain',
   contactRange:melee&&h.reach?Math.max(d.reach||0,h.reach):d.contactRange,
   hh:melee?(d.hh||48)*(['wheel','lash','sweep'].includes(h.path)?1.65:1.1):d.hh};
  return;
 }
 if(h&&(a.def.combo||a.type==='mgshot')){
  a.artSet=true;
  const src=a.def,n=(src.combo||1)-1,chain=h.path==='chain';
  const lead=Math.max(2,h.start-(src.hold||0)+n*(h.start>=14?4:1));
  const shift=lead-src.act[0],last=src.act[1]+shift+(chain?4:0);
  const factor=styles[table.get(h.id)]?.[3]||1;
  const move=a.def={...src,handling:h,act:[lead,last],dur:last+h.end+n*2,
    dmg:src.dmg?Math.max(1,Math.round(src.dmg*factor)):src.dmg,castChain:chain};
  if(src.shots)move.shots=src.shots.map(t=>t+shift);
  if(!h.speed){
   if(!chain)move.contactRange=h.reach+Math.round(n*h.reach*.045);
   if(['sweep','wheel','fan'].includes(h.path))move.hh=(src.hh||48)*1.48;
  }else if(!src.shots&&!src.cast&&!src.revolver){
   const shot=src.pshot||{dmg:move.dmg||16,color:a.armory?.color||src.trail,r:11,
    explode:['grenadel','bombsatchel','smokebomb'].includes(h.id),
    pierce:['coilgun','harpoon','thunderod'].includes(h.id),
    style:h.path==='toss'?'spike':'ball'};
   // The returning shot loses 0.62 units per tick until its apex.
   const speed=shot.boomer?Math.sqrt(1.24*(h.reach-46))+.31:h.speed;
   move.pshot={...shot,speed,life:shot.boomer?Math.ceil(2*speed/.62)+4:Math.ceil((h.reach-46)/speed)};
   move.noMelee=true;
  }
  return;
 }
 if(!a.armory)return;
 a.artSet=true;
 const k=style(a.armory),d=a.def,v=styles[k];if(!v||!d.act)return;
 const chain=k==='castChain',long=a.armory.ultimate;
 const delay=k==='snipe'?3:chain?(long?10:12):k==='great'?5:k==='draw'?3:0;
 const recover=long&&!chain?0:v[4];
 a.def={...d,act:[d.act[0]+delay,d.act[1]+delay+(chain?4:0)],dur:Math.max(d.act[1]+delay+3,d.dur+delay+recover),
   reach:d.reach*v[2],hh:(d.hh||48)*(k==='frost'||k==='rune'||k==='sweep'?1.48:k==='thrust'?.84:1),
   pshot:d.pshot?{...d.pshot,speed:(d.pshot.speed||10)*({snipe:1.32,comet:1.2,shell:.91}[k]||1),r:(d.pshot.r||10)*({shell:1.28,rune:1.24,frost:1.15}[k]||1)}:d.pshot,
   dmg:d.dmg?Math.max(1,Math.round(d.dmg*v[3])):d.dmg,castChain:chain};
}
function extension(m){
 const [a,b]=m.def.act;
 return ease((m.t-a+2)/6)*(1-ease((m.t-b)/Math.max(1,m.def.dur-b-2)));
}
function range(p,m){
 const [left,right]=G.cam?.viewRange?.()||[p.x-9,p.x+9];
 const max=Math.max(.65,p.face>0?right-p.x:p.x-left);
 return .62+(max-.62)*extension(m);
}
// Drive the skeleton from the same active interval as collision. The blade
// crosses the centre of its arc during contact; the off hand counterbalances.
function handlePose(q,m,h){
 const [a,b]=m.act,t=m.t,finish=m.def.dur;
 const load=ease((t+(m.chargeTicks||0))/Math.max(1,a*.7+(m.holdMax||0)));
 const out=ease((t-a+Math.min(4,a*.35))/(b-a+Math.min(4,a*.35)));
 const w=load*(1-ease((t-b)/(finish-b))),dir=m.def.combo%2===0?-1:1;
 const arc=(1-2*out)*dir,hit=Math.sin(out*PI),kick=Math.sin(PI*ease((t-a)/Math.max(4,b-a+3)));
 let arm=1.45+h.arm*arc,hand=-1.3+h.wrist*arc,side=.22,free=.7-.5*arc;
 let lean=.14*hit-.09*arc,turn=-h.turn*arc;
 switch(h.path){
  case 'cut':arm+=.35*arc;break;
  case 'draw':side=1.15*arc;free=1.1-out;hand-=.65*arc;break;
  case 'stab':case 'jab':arm-=.68*(1-hit);side+=.72*(1-hit);lean+=.22*hit;break;
  case 'lift':arm-=.58*arc;lean+=.18*arc;break;
  case 'chop':arm+=.58*arc;free=arm*.87;lean-=.22*arc;break;
  case 'sweep':side+=1.3*arc;hand+=.46*hit;break;
  case 'hook':arm+=.74*out;hand-=.98*out;free+=out;break;
  case 'lash':side+=.75*arc;hand+=.72*Math.sin(2*PI*out);break;
  case 'wheel':q.wspin+=2*PI*out*dir;side+=.6*hit;break;
  case 'fan':q.wx+=1.26*arc*w;free+=.86*hit;break;
  case 'toss':arm+=.85*arc;side+=.8*(1-out);lean+=.21*out;break;
  case 'drill':q.wspin+=4*PI*out;free=arm;lean+=.3*hit;break;
  case 'orb':free=arm;side+=.93*arc;q.aLx+=w*(1+arc*.75);break;
  case 'cast':arm+=.68*arc;free+=.72*(1-out);hand+=.46;break;
  case 'bow':free=1.57;side+=1.22*(1-out);arm=1.45+.45*h.arm*arc;hand=-1.45+h.wrist*arc;break;
  default:{
   const brace=h.path==='brace',aim=h.path==='aim',spray=h.path==='spray';
   const recoil=kick*(brace?.84:aim?.18:.39)+(h.path==='burst'?.18*Math.sin(3*t)*hit:0);
   arm=1.52+h.arm*(1-out)*.48+recoil;hand=-1.52+h.wrist*(1-out)*.48;
   free=h.path==='shot'?.42:arm-.12;side+=spray?.87*arc:.12;
   lean=(aim?.24:.07)-recoil*.49;turn*=.56;
  }
 }
 q.aRz+=(arm-q.aRz)*w;q.wz+=(hand-q.wz)*w;q.aRy+=(side-q.aRy)*w;
 q.aLz+=(free-q.aLz)*w;q.twist+=(turn-q.twist)*w;q.lean+=(lean-q.lean)*w;
 q.nod+=w*.1*arc;q.lLz+=w*(.12+.2*hit);q.lRz-=w*(.17+.16*hit);
}
// A second motion layer for finishers. Wind up, release, then unwind the
// joints before returning to the native stance, including on multi-hit arts.
function finishPose(q,m,h){
 const [a,b]=m.act,t=m.t,load=ease(t/Math.max(1,a)),u=C((t-a)/Math.max(7,b-a));
 const w=load*(1-ease((t-b)/Math.max(1,m.def.dur-b)));
 const phase=2*PI*u,dir=Math.sign(h.arm)||1;
 const cycles=Math.min(5,1+Math.floor(Math.abs(h.wrist)*1.5+h.start/16));
 const wave=Math.sin(phase*cycles),swing=Math.cos(phase*cycles),snap=Math.sin(PI*ease(u*1.5));
 q.lLz+=w*(.22+snap*.23);q.lRz-=w*(.18+snap*.28);
 q.twist+=w*h.turn*(.6-swing);q.nod-=.16*w*swing;
 q.aRz+=w*h.arm*swing;q.wz+=w*h.wrist*wave;
 switch(h.path){
 case 'wheel':case 'lash':case 'chain':case 'drill':
  q.wspin+=dir*phase*cycles;q.aRy+=w*wave;q.aRz+=w*.85*swing;q.lean+=.25*w*wave;break;
 case 'jab':case 'stab':case 'brace':
  q.aRz+=w*(1.42-q.aRz-.85*swing);q.aLz+=w*(.5+.82*swing);q.lean+=w*(.16-.26*swing);break;
 case 'lift':case 'chop':{
  const drop=dir*w*(1-2*ease(u*2));
  q.aRz+=drop;q.aLz+=drop*.93;q.lean-=drop*.45;q.wz-=drop*.65;break;}
 case 'cast':case 'orb':case 'fan':
  q.aLz+=w*(1.27+.65*swing);q.aRx+=w*(1-snap);q.aLx-=w*(1-snap);q.wspin+=dir*phase*cycles;break;
 case 'bow':case 'shot':case 'burst':case 'aim':case 'spray':{
  const recoil=w*Math.max(0,wave)*(.19+h.end*.012);
  q.aRy+=w*(h.path==='bow'?1.24*(1-snap):h.path==='spray'?wave:.25*swing);
  q.aRz+=recoil;q.aLz+=w*.68+recoil;q.lean-=recoil;q.wz+=recoil*.45;break;}
 default:
  q.aRy+=dir*w*(1.3*swing);q.twist+=w*.68*wave;q.lean+=w*.24*snap;
  q.aLz-=w*.8*swing;q.wspin+=dir*phase;
 }
}
function pose(e,q){
 const m=e.publishedMotion,d=m?.def;
 if(!d&&m&&['seven','gatling','mkRaid'].includes(m.id)){
  const t=m.t,w=ease(t/5)*ease((m.duration-t)/8),s=w*Math.sin(t*.95);
  if(m.id==='seven'){q.aRz+=s;q.aLz-=s;q.twist+=s*.76;q.lean+=w*.25;}
  if(m.id==='gatling'){q.aRy+=w*Math.sin(t*.14);q.aLz+=.69*w;q.wz+=.28*s;q.lean-=Math.abs(s)*.24;}
  if(m.id==='mkRaid'){q.aRz+=w*Math.cos(t*.085);q.aLz+=.72*w;q.twist+=.54*w*Math.sin(t*.085);q.nod+=.22*s;}
  return;
 }
 if(!d?.act||!Number.isFinite(m.t)||!d.dur||!e.rig?.n)return;
 const k=m.armory?style(m.armory):({inu:'sword',wanden:'draw',kuro:'great',mack:'gun',nuko:'magic',genghis:'bow',shima:'quick',watch:'cane',guard8:'power'})[e.type];
 const [a,b]=d.act,t=m.t,prep=ease(t/Math.max(1,a-1)),follow=ease((t-a+2)/Math.max(3,Math.min(9,b-a+3))),rest=1-ease((t-b)/Math.max(1,d.dur-b));
 const weight=rest*prep,swing=weight*(2*follow-1),strike=weight*Math.sin(follow*PI),reverse=(d.combo===2||d.from>d.to)?-1:1;
 if(d.signature)return finishPose(q,m,d.signature);
 if(d.castChain){
  const cast=extension(m),wind=t/Math.max(1,a)*PI*2,coil=(1-cast)*weight;
  q.aRz=1.42*cast+(.96+.96*Math.cos(wind))*coil;q.aRy=-.4*cast+.8*coil*Math.sin(wind);
  q.wz=-1.34*cast+coil*Math.cos(wind);q.twist=.57*cast-.49*coil;
  q.aLz=.45+1.24*coil-.65*cast;q.lean+=.30*cast-.13*coil;q.lLz+=.27*weight;q.lRz-=.25*weight;
  return;
 }
 if(d.handling&&!d.kick)return handlePose(q,m,d.handling);
 const kick=d.kick||/kick|slide|throw|grab/i.test(m.id);
 if(kick)return;
 const recoil=['snipe','shell','volley','rune','comet','frost','gun','bow','magic','gadget'].includes(k);
 const heavy=k==='great'||k==='power',thrust=k==='thrust',wide=['draw','sweep','tether','fan'].includes(k);
 const power=heavy?1.24:k==='quick'?.67:1;
 q.lean+=power*(recoil?-.15*strike:.16*swing);q.twist+=reverse*(wide?.68:.33)*swing;
 q.aLz+=weight*.31-swing*.46;q.lLz+=.17*weight;q.lRz-=.19*weight;
 if(recoil){
  if(k==='snipe'){q.aLz+=weight*.9;q.lean+=.22*weight;q.aRy-=.35*weight;}
  if(k==='volley')q.aRy+=.17*Math.sin(t*1.55);
  if(k==='shell'){q.lean-=.24*strike;q.aRz+=.46*strike;}
  if(k==='rune'){q.aLx+=.85*weight;q.aRx+=.76*weight;q.wspin+=2*PI*follow;}
  if(k==='comet')q.aRz-=.64*swing;
  if(k==='frost')q.aLz+=1.24*weight;
  q.aRz+=.30*(weight-strike);q.aRy+=.26*swing;q.wz+=.3*strike;return;}
 if(thrust){q.aRz+=(1.5-q.aRz)*strike;q.wz+=(-1.5-q.wz)*strike;q.lean+=strike*.16;return;}
 q.aRx+=.23*weight;q.aRy+=reverse*(wide?.86:.35)*swing;
 q.aRz-=reverse*power*(wide?.40:.68)*swing;
 q.wz-=reverse*power*.44*swing;q.nod+=.09*swing;
 if(k==='hook')q.aRz+=.75*follow*rest;
}
const dummy=new T.Object3D(),origin=new T.Vector3(),point=new T.Vector3(),prev=new T.Vector3(),axis=new T.Vector3(1,0,0),pointDirection=new T.Vector3(),delta=new T.Vector3();
function drawStaff(p,v,m,rig){
 const h=m?.def?.signature||m?.def?.handling,active=h?.id==='sansetsu'&&!p.dead;
 if(v.staff)v.staff.visible=active;
 v.mesh.visible=!active;
 if(!active)return;
 if(!v.staff){
  const group=v.staff=new T.Group(),g=G.look.geo;v.root.add(group);
  group.name='three-section-staff';
  for(let i=0;i<3;i++){
   const section=new T.Group();group.add(section);
   for(const [color,r,len,y] of [
    ['#6b212e',.066,.9,.5],['#f7ba47',.083,.07,.1],['#f7ba47',.083,.07,.9],
    ['#ffefae',.072,.023,.18],['#ffefae',.072,.023,.82],['#384764',.039,.98,.5]]){
    const piece=new T.Mesh(g.cylinder(r,r,len,10),G.look.mat(color,{metal:.38}));
    piece.position.y=y;section.add(piece);
   }
   section.add(new T.Mesh(g.sphere(.094,10,8),G.look.mat('#ffd173')));
  }
 }
 const group=v.staff,[a,b]=m.act,ult=!!m.def.signature;
 const u=ease((m.t-a+Math.min(8,a))/Math.min(8,a))*(1-ease((m.t-b)/Math.max(1,m.def.dur-b)));
 const phase=(m.t-a)/Math.max(1,b-a)*PI*(ult?6:1);
 group.updateWorldMatrix(true,false);group.getWorldPosition(origin);prev.set(0,0,0);
 const dx=p.face*m.def.contactRange/60+rig.root.position.x-origin.x;
 for(let j=1;j<=3;j++){
  const f=j/3,fold=(1-u)*Math.sin(m.t*.25-j*1.6);
  point.copy(origin);point.x+=dx*f*u+p.face*fold;
  point.y+=u*f*(p.y+.9-origin.y+(ult?.86*Math.sin(phase):.64*Math.cos(phase)))+(1-u)*(.52*j+.44*fold);
  point.z+=.54*Math.sin(phase-j*.8)*(ult?1:.5);
  group.worldToLocal(point);delta.subVectors(point,prev);
  const part=group.children[j-1];part.position.copy(prev);
  part.quaternion.setFromUnitVectors(up,pointDirection.copy(delta).normalize());
  part.scale.y=delta.length();prev.copy(point);
 }
}
const up=new T.Vector3(0,1,0);
// Swing in the outside half-space of the shoulder, even during torso turns.
// Move the paw with the grip and rotate the long axis away from the chest.
const paw=new T.Vector3(),outward=new T.Vector3(),rot=new T.Quaternion(),inv=new T.Quaternion();
function clearBody(rig,v){
 const {armR:arm,handR:hand,wpn}=rig.n,weapon=wpn||v?.root;
 if(!arm||!hand)return;
 if(!weapon){arm.position.z=.185;arm.scale.setScalar(1);return;}
 if(!wpn)weapon.quaternion.identity();
 const reach=hand.position.length();
 if(!reach)return;
 paw.copy(hand.position).normalize().applyQuaternion(arm.quaternion);
 outward.copy(paw);outward.z=Math.max(.75,outward.z);outward.normalize();
 rot.setFromUnitVectors(paw,outward);arm.quaternion.premultiply(rot);
 arm.scale.setScalar(1.18);
 arm.position.z=Math.max(.205,.395-outward.z*reach*1.18);
 inv.copy(arm.quaternion).invert();
 paw.copy(up).applyQuaternion(weapon.quaternion).applyQuaternion(arm.quaternion);
 if(paw.z<.11){
  outward.copy(paw);outward.z=.12;outward.normalize();
  rot.setFromUnitVectors(paw.applyQuaternion(inv),outward.applyQuaternion(inv));
  weapon.quaternion.premultiply(rot);
 }
}
function draw(p,rig){
 const m=p.publishedMotion,v=G.equipmentVisual?.inspect(p);
 clearBody(rig,v);
 if(v?.id==='sansetsu'&&v.rig===rig)return drawStaff(p,v,m,rig);
 if(!v||v.id!=='kusarigama2'||v.rig!==rig)return;
 const active=!!m?.def?.castChain&&!p.dead;
 if(v.links)v.links.visible=active;
 v.mesh.visible=!active;
 if(!active)return;
 if(!v.links){
  const group=v.links=new T.Group();group.name='nowaki-chain';v.root.add(group);
  const g=G.look.geo,mat=G.look.mat('#718498',{metal:.6}),links=v.instances=new T.InstancedMesh(g.torus(1,.21,5,10),mat,100);
  links.frustumCulled=false;group.add(links);
  const weight=v.weight=new T.Group();group.add(weight);
  weight.add(new T.Mesh(g.sphere(.155,13,9),G.look.mat('#3e455e')));
  weight.add(new T.Mesh(g.torus(.158,.025,6,16),G.look.mat('#ffcb64')));
  const hook=new T.Mesh(g.torus(.235,.043,6,22,PI*1.32),G.look.mat('#b7e8ff'));hook.position.x=.13;weight.add(hook);
  const handle=new T.Mesh(g.cylinder(.043,.043,.48,9),G.look.mat('#755138'));group.add(handle);
 }
 const group=v.links,u=extension(m),reach=range(p,m),theta=PI*2*m.t/m.act[0];
 group.updateWorldMatrix(true,false);group.getWorldPosition(origin);
 const x=reach*p.face-(origin.x-rig.root.position.x),y=.82+p.y-origin.y;
 const dx=x+(1-u)*(.88*Math.cos(theta)*p.face-.62*p.face+origin.x-rig.root.position.x),dy=y*u+(1-u)*.84*Math.sin(theta);
 const count=Math.min(100,Math.max(8,Math.ceil(Math.hypot(dx,dy)/.142)));v.instances.count=count;
 prev.set(0,0,0);
 for(let j=1;j<=count;j++){
  const t=j/count;point.copy(origin);point.x+=dx*t;point.y+=dy*t+(.64*u-.21)*Math.sin(t*PI);group.worldToLocal(point);
  delta.subVectors(point,prev);dummy.position.lerpVectors(prev,point,.5);
  dummy.quaternion.setFromUnitVectors(axis,pointDirection.copy(delta).normalize());dummy.rotateX(j%2?.99:0);
  dummy.scale.set(delta.length()*.65,.052,.05);dummy.updateMatrix();v.instances.setMatrixAt(j-1,dummy.matrix);prev.copy(point);
 }
 v.instances.instanceMatrix.needsUpdate=true;v.weight.position.copy(point);v.weight.rotation.z=theta;
}
G.weaponArts={pose,tune,draw,label,range,stats};
})();

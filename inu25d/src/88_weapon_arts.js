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
function label(w){const k=style(w);return styles[k]?.[1]||names[k]||'踏み込んで振り抜く';}
function tune(a,r){
 if(!a?.armory||a.artSet)return;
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
function pose(e,q){
 const m=e.publishedMotion,d=m?.def;
 if(!d?.act||!Number.isFinite(m.t)||!d.dur||!e.rig?.n)return;
 const k=m.armory?style(m.armory):({inu:'sword',wanden:'draw',kuro:'great',mack:'gun',nuko:'magic',genghis:'bow',shima:'quick',watch:'cane',guard8:'power'})[e.type];
 const [a,b]=d.act,t=m.t,prep=ease(t/Math.max(1,a-1)),follow=ease((t-a+2)/Math.max(3,Math.min(9,b-a+3))),rest=1-ease((t-b)/Math.max(1,d.dur-b));
 const weight=rest*prep,swing=weight*(2*follow-1),strike=weight*Math.sin(follow*PI),reverse=(d.combo===2||d.from>d.to)?-1:1;
 if(d.castChain){
  const cast=extension(m),wind=t/Math.max(1,a)*PI*2,coil=(1-cast)*weight;
  q.aRz=1.42*cast+(.96+.96*Math.cos(wind))*coil;q.aRy=-.4*cast+.8*coil*Math.sin(wind);
  q.wz=-1.34*cast+coil*Math.cos(wind);q.twist=.57*cast-.49*coil;
  q.aLz=.45+1.24*coil-.65*cast;q.lean+=.30*cast-.13*coil;q.lLz+=.27*weight;q.lRz-=.25*weight;
  return;
 }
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
function draw(p,rig){
 const m=p.publishedMotion,v=G.equipmentVisual?.inspect(p);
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

// Cavalry: one mounted enemy/HP pool, moving chassis and independent gunner.
(function(){'use strict';const G=window.G,T=window.THREE,F=G.foes,H=F.h,PI=Math.PI,cache=new Map(),warnings=new Set();
const specs={
 mechaCavalry:{name:'機銃装甲車わんこ',kind:'armored',hp:156,speed:.158,bursts:8,spacing:7,damage:8,color:'#e5b479',rider:'scout'},
 warCavalry:{name:'双駒弓戦車わんこ',kind:'chariot',hp:134,speed:.145,bursts:5,spacing:11,damage:12,color:'#ddb3ce',rider:'yoshimoto'}
};
function geometry(draw){const b=G.look.builder(),g=G.look.geo;
 const orb=(c,x,y,z,s)=>b.add(g.sphere(1,14,10),c,[x,y,z],null,s);
 const box=(c,x,y,z,s,rot)=>b.add(g.rbox(...s,Math.min(.055,...s.map(v=>v*.27)),2),c,[x,y,z],rot);
 const rod=(c,x,y,z,r,h,rot)=>b.add(g.cylinder(r,r,h,12),c,[x,y,z],rot);
 draw({orb,box,rod,b,g});const geo=b.build();geo.userData.shared=true;return geo;
}
function sculpt(kind){const car=kind==='armored';
 const chassis=geometry(({orb,box,rod})=>{
  box(car?'#70858b':'#97704f',0,.53,0,[car?2.12:1.48,.34,1.08]);
  box(car?'#9ba8a0':'#cda16d',-.08,.76,0,[car?1.66:1.34,.22,1.0]);
  for(const s of [-1,1]){
   box(car?'#5b6e79':'#b96e80',-.12,.83,s*.49,[car?1.65:1.45,.34,.105]);
   box('#e4c18c',-.13,1.015,s*.49,[car?1.68:1.48,.06,.12]);
   for(let i=0;i<5;i++)orb('#ead3a4',-.70+i*.29,.87,s*.553,[.027,.028,.018]);
   if(car){box('#c08e76',-.48,.70,s*.55,[.26,.13,.026],[0,0,-.15]);box('#c08e76',.48,.86,s*.55,[.20,.10,.026]);
    orb('#f7eed0',.10,.81,s*.55,[.075,.06,.015]);for(const x of [.01,.11,.20])orb('#f7eed0',x,.92,s*.55,[.03,.03,.015]);
    orb('#fff2bd',1.065,.72,s*.31,[.045,.105,.11]);
   }else{rod('#d6b479',.13,.56,s*.34,.04,2.24,[0,0,-PI/2]);rod('#b58c68',-.65,.38,s*.49,.065,.94,[PI/2,0,0]);}
  }
  if(car){box('#526272',.97,.53,0,[.18,.23,1.15]);for(let i=0;i<4;i++)box('#403b4b',1.073,.57,-.21+i*.14,[.02,.12,.06]);
   box('#d2b99a',-.87,.91,0,[.28,.18,.58]);rod('#534958',-.88,1.13,-.37,.026,.79,[0,0,.14]);orb('#e6b9bb',-.93,1.53,-.37,[.06,.045,.06]);
  }else{box('#b6687b',-.77,.92,0,[.12,.40,1.01]);box('#e6c38c',-.80,1.14,0,[.14,.065,1.1]);
   rod('#816146',-.82,1.22,-.45,.028,1.45);box('#ad617c',-.82,1.75,-.20,[.03,.46,.47]);box('#f1d293',-.80,1.75,-.20,[.035,.18,.17],[PI/4,0,0]);}
 });
 const wheel=geometry(({box,rod,b,g})=>{rod(car?'#42414b':'#775640',0,0,0,car?.29:.40,.15,[PI/2,0,0]);
  b.add(g.torus(car?.25:.36,.055,7,20),car?'#b8b1aa':'#dfbc7d');
  for(let i=0;i<4;i++)box(car?'#8c969c':'#e0bb7f',0,0,.09,[.045,car?.43:.66,.04],[0,0,i*PI/4]);rod('#f0d7a2',0,0,.115,.08,.075,[PI/2,0,0]);});
 const gun=car?geometry(({box,rod,orb})=>{box('#596775',0,0,0,[.54,.23,.34]);for(let i=0;i<3;i++){const a=i*PI*2/3;rod('#423f50',.54,Math.sin(a)*.075,Math.cos(a)*.075,.037,.87,[0,0,-PI/2]);rod('#ad9997',.94,Math.sin(a)*.075,Math.cos(a)*.075,.047,.10,[0,0,-PI/2]);}orb('#c1bbb6',-.11,.14,0,[.20,.14,.19]);}):null;
 const pony=car?null:geometry(({orb,box,rod})=>{orb('#f0dfc2',0,.57,0,[.44,.27,.22]);orb('#fff1d9',.36,.81,0,[.19,.34,.19]);orb('#f0dfc2',.48,1.06,0,[.25,.22,.22]);orb('#fff7e8',.66,1.0,0,[.18,.12,.19]);
  for(const s of [-1,1]){orb('#eed1c3',.39,1.29,s*.135,[.06,.15,.06]);orb('#493b4a',.59,1.1,s*.187,[.040,.055,.025]);orb('#fff8e8',.60,1.12,s*.207,[.012,.018,.012]);orb('#e9a6af',.64,1.0,s*.17,[.04,.025,.015]);}
  orb('#655064',.80,1.04,0,[.025,.035,.065]);for(let i=0;i<5;i++)orb('#ad8fae',.24,1.20-i*.085,0,[.11,.07,.23-i*.025]);orb('#b59ba9',-.45,.63,0,[.22,.09,.075]);box('#b97084',-.1,.79,0,[.45,.035,.46]);rod('#d4ad70',.28,.79,0,.027,.48,[PI/2,0,0]);});
 const leg=car?null:geometry(({orb,rod})=>{rod('#e9d4b8',0,-.13,0,.055,.27);orb('#9d7785',.035,-.275,0,[.10,.065,.075]);});
 return {chassis,wheel,gun,pony,leg};
}
function release(e){const mark=e?._cavalryWarning;if(mark){mark.root.removeFromParent();mark.material.dispose();delete e._cavalryWarning;warnings.delete(e);}if(e){e._cavalryCharging=false;delete e._cavalryAim;}}
const stripGeo=new T.BoxGeometry(1,.015,1),arrowGeo=new T.ConeGeometry(.13,.35,3);
function warning(e){release(e);const root=new T.Group(),material=new T.MeshBasicMaterial({color:e.def.cavalryColor,transparent:true,opacity:.33,depthWrite:false});
 const strip=new T.Mesh(stripGeo,material);strip.scale.set(8.7,1,1.25);strip.position.x=e.face*4.0;root.add(strip);
 for(let i=1;i<=4;i++){const a=new T.Mesh(arrowGeo,material);a.rotation.set(PI/2,0,-e.face*PI/2);a.position.set(e.face*i*1.6,.04,0);root.add(a);}
 root.position.set(e.x,.085,e.z);G.scene.add(root);e._cavalryWarning={root,material};warnings.add(e);
}
function build(kind,owner){if(!cache.has(kind))cache.set(kind,sculpt(kind));const spec=cache.get(kind),car=kind==='armored',root=new T.Group(),body=new T.Group(),wheels=[],legs=[],mat=G.look.vmat({instance:true,rough:.66,metal:car?.22:.04,rim:.65});root.add(body);
 const add=(geo,parent=body)=>{const mesh=new T.Mesh(geo,mat);mesh.castShadow=true;parent.add(mesh);return mesh;};const chassis=add(spec.chassis);G.look.outline(chassis,.014,'#514556');
 for(const s of [-1,1])for(const x of car?[-.76,0,.76]:[-.50]){const wheel=add(spec.wheel);wheel.position.set(x,car?.30:.41,s*(car?.59:.57));if(s<0)wheel.rotation.y=PI;wheels.push({wheel,side:s});}
 if(!car)for(const s of [-1,1]){const pony=new T.Group();pony.position.set(1.00,0,s*.37);pony.scale.setScalar(.79);body.add(pony);add(spec.pony,pony);
  for(const x of [-.27,.25])for(const z of [-.13,.13]){const leg=add(spec.leg,pony);leg.position.set(x,.40,z);legs.push({leg,phase:x*4+z*7});}}
 const turret=new T.Group();turret.position.set(car?-.13:-.28,car?1.23:.63,0);body.add(turret);
 if(car)add(spec.gun,turret);
 const rider=car?G.mechaCampaign.build('scout',.64,1.05):G.roundModels.build('yoshimoto',.64,1.12);rider.root.position.set(car?-.43:0,car?-.58:0,0);(car?body:turret).add(rider.root);if(car)rider.root.position.y=.66;
 const flashMaterial=new T.MeshBasicMaterial({color:'#ffe0a3',transparent:true,opacity:.85}),flash=new T.Mesh(G.look.geo.cone(.13,.34,7),flashMaterial);flash.rotation.z=-PI/2;flash.position.set(car?1.04:.53,car?0:1.0,0);flash.visible=false;turret.add(flash);
 let wheelAngle=0;return {root,shape:kind,height:car?1.92:2.04,radius:1.05,kit:{body,wheels,legs,turret,rider},
  update(e,dt=1/60){const t=e.animT||0,a=e.atk?.t??-1,drive=!!e._cavalryCharging,yaw=-.30;body.rotation.set(0,yaw,e.dead?Math.min(.65,(e.deadT||0)*.024):e.flashT>0?.035:0);body.scale.x=e.face<0?-1:1;body.position.y=drive?Math.sin(t*.63)*.022:0;
   wheelAngle+=(e.vx||0)*(e.face||1)*(dt*60)/(car?.30:.41);for(const {wheel,side}of wheels)wheel.rotation.z=-wheelAngle*side;for(const {leg,phase}of legs)leg.rotation.z=drive?Math.sin(t*.55+phase)*.70:Math.sin(t*.10+phase)*.035;
   const p=H.target(e),dx=p?p.x-e.x:e.face,dz=p?p.z-e.z:0,localX=(Math.cos(yaw)*dx-Math.sin(yaw)*dz)*(e.face||1),localZ=Math.sin(yaw)*dx+Math.cos(yaw)*dz;turret.rotation.y=drive?Math.atan2(-localZ,localX):0;turret.position.x=(car?-.13:-.28)-(e._cavalryFlash>0?.055:0);
   flash.visible=!e.dead&&(e._cavalryFlash||0)>0;e._cavalryFlash=Math.max(0,(e._cavalryFlash||0)-1);mat.userData.uFlash.value=e.flashT>0?.38:0;
   rider.update({...e,face:1,vx:0,vz:0,state:e.dead?'ko':e.flashT>0?'hurt':'idle',anim:drive?'throw':e.anim,animT:a>=0?a:t},dt);
  },setAlpha(alpha){mat.transparent=alpha<1;mat.opacity=alpha;flashMaterial.opacity=alpha*.85;rider.setAlpha?.(alpha);},dispose(){release(owner);mat.dispose();flashMaterial.dispose();rider.dispose();}};
}
function fire(e,p,spec){const aimFace=Math.sign(p.x-e.x)||e.face,x=e.x+aimFace*(spec.kind==='armored'?1.0:.4),y=e.y+(spec.kind==='armored'?1.26:1.45),distance=Math.max(1,Math.abs(p.x-x)),speed=spec.kind==='armored'?.35:.30;
 const angle=Math.atan2(p.z-e.z,distance),vy=G.U.clamp((p.y+.65-y)*speed/distance,-.06,.09),spread=spec.kind==='armored'?[-.10,0,.10]:[-.065,.065];
 for(const offset of spread){const a=angle+offset;H.shoot(e,{kind:spec.kind==='armored'?'bolt':'arrow',x,y,z:e.z,vx:aimFace*Math.cos(a)*speed,vz:Math.sin(a)*speed,vy,dmg:spec.damage*(e.atkMul||1),r:spec.kind==='armored'?.13:.16,life:65,stun:13,power:1});}e._cavalryFlash=3;
}
function moveFor(id,spec){return {id:id+'Rush',name:spec.kind==='armored'?'機銃掃射・装甲突撃':'双駒疾走・連ね矢',cavalryRush:true,windup:40,len:91,recover:68,anim:'run',pose:'rush',armor:true,
 hits:[{at:8,dur:54,x0:-.70,x1:1.55,zr:.53,y0:0,y1:1.14,dmg:22,power:2,kb:.18,up:.16,stun:23,kind:'blunt'}],
 fn(e,t){if(t===0){release(e);e._cavalryAim={face:e.face,z:e.z};}const aim=e._cavalryAim;if(!aim)return;
  const active=t>=8&&t<62;e._cavalryCharging=active;e.face=aim.face;e.vz=0;e.vx=active?aim.face*spec.speed*(G.game?.diff?.frenzy?1.12:1):0;
  if(active&&(t-8)%spec.spacing===0&&(t-8)/spec.spacing<spec.bursts){const p=H.target(e);if(p)fire(e,p,spec);}
  if(active&&t%12===0)G.fx?.burst?.('dust',e.x-e.face*.7,.12,e.z,{scale:.6});
 },onEnd(e){e.vx=e.vz=0;release(e);}};}
const moves={};for(const [id,spec]of Object.entries(specs)){const move=moves[id]=moveFor(id,spec);
 F.define(id,{name:spec.name,category:'cavalry',cavalry:true,cavalryColor:spec.color,hp:spec.hp,spd:.048,height:spec.kind==='armored'?1.92:2.04,radius:1.05,weight:3.4,armor:3,elite:true,squad:'ranged',score:650,xp:32,
  build:e=>build(spec.kind,e),init(e){e.onInterrupt=()=>{release(e);e.vx=e.vz=0;};},onKOTick:e=>release(e),rescueLine:'乗り物の中から、助かったワン！',
  ai(e){const p=H.target(e);if(!p){H.stop(e);return;}H.face(e,p);
   if(Math.abs(p.x-e.x)>6.8||Math.abs(p.z-e.z)>.44){H.walkTo(e,p.x-e.face*4.5,p.z);return;}H.stop(e);
   if(e.cool<=0&&H.token(e)&&H.attack(e,move,40)){warning(e);H.say(e,spec.kind==='armored'?'機銃騎兵、突撃だワン！':'弓戦車、矢をそろえよ！');}
  }});
}
const ranged=G.bossDefense.ranged,steady=G.bossDefense.steady;
const committed=(e,info)=>!!(e?.def?.cavalry&&!e.dead&&!e.grabbedBy&&!info?.grab&&(e._cavalryCharging||e.pending?.def.cavalryRush));
G.bossDefense.ranged=(e,info)=>committed(e,info)&&!!(info?.projectile||info?.ranged)||ranged(e,info);
G.bossDefense.steady=(e,info)=>committed(e,info)&&((info?.power||1)<3||!!(info?.projectile||info?.ranged))||steady(e,info);
const tick=F.tick;F.tick=function(e){const w=e?._cavalryWarning;if(w){if(!e.pending?.def.cavalryRush||e.dead||e.grabbedBy)release(e);else w.material.opacity=.40+Math.sin(G.time.tick*.28)*.10;}return tick.call(this,e);};
const stages=[];for(const [i,stage]of G.stages.entries()){if(stage.lap!==5&&stage.lap!==6)continue;const id=stage.lap===6?'mechaCavalry':'warCavalry';stage.waves[1].foes.push([id,1]);
 stage.hints||=[];stage.hints.push({at:Math.max(9,stage.waves[1].at-6),name:'チャム',text:'騎兵隊が来るにゃ！ 光った道から横へよけて、走り終わりを狙おう。'});stages.push(i);}
G.bus.on('scene',()=>{for(const e of [...warnings])release(e);});
G.cavalry={category:'cavalry',types:Object.keys(specs),moves,build,release,stages,warnings};
})();

// Chingiswaan: distinct command dispatch, finite rain/fire jobs and native
// ranged damage provenance. Delayed attacks retain world positions per owner.
(function(){'use strict';const G=window.G,T=window.THREE,C='#e5c574',PI=Math.PI,S=60,tracked=new Set(),clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v)),ease=v=>{v=clamp(v);return v*v*(3-2*v);};
const defs={
 gwShot1:{name:'草原の一矢',dur:32,act:[13,15],shots:[13],damage:14,combo:1},
 gwShot2:{name:'つがえ返し',dur:35,act:[12,20],shots:[12,20],damage:10,combo:2},
 gwShot3:{name:'金鷹・貫き矢',dur:48,act:[23,25],shots:[23],damage:26,pierce:true,combo:3,finisher:true},
 gwPierce:{name:'炸裂・爆弾矢',dur:43,act:[19,22],shots:[19],damage:34,explosive:true,special:true},
 gwHigh:{name:'天弓・山なり射ち',dur:48,act:[18,24],shots:[18],damage:36,high:true,special:true},
 gwRain:{name:'アローレイン',dur:70,act:[21,31],rain:true,damage:14,special:true},
 gwThunder:{name:'サンダーアロー',dur:65,act:[25,28],shots:[25],damage:52,element:'thunder',pierce:true,special:true,finisher:true},
 gwRush:{name:'旋弓・突進駆け',dur:56,act:[15,37],damage:16,rush:true,special:true},
 gwSlide:{name:'草原滑り・追い矢',dur:62,act:[7,44],damage:10,slide:true,special:true},
 gwSpiral:{name:'旋矢・昇天弓',dur:62,act:[13,36],damage:11,spiral:true,special:true},
 gwCharged:{name:'満月弓・大鷹',dur:62,act:[31,34],shots:[31],damage:46,pierce:true,charged:true,finisher:true},
 gwAir:{name:'空翔・斜め射ち',dur:37,act:[11,19],shots:[11,19],damage:11,air:true,special:true},
 gwAirDown:{name:'落羽・五連射',dur:29,act:[6,22],shots:[6,10,14,18,22],damage:11,air:true,downArrow:true,gwDownward:true,special:true},
 gwAirRain:{name:'空中アローレイン',dur:66,act:[17,27],rain:true,hover:true,damage:13,air:true,special:true},
 gwFire:{name:'紅蓮・火矢散らし',dur:53,act:[18,27],shots:[18,25],damage:13,fire:true,air:true,fan:4,gwDownward:true,special:true},
 gwAirSpiral:{name:'旋矢・飛天弓',dur:57,act:[9,31],damage:11,spiral:true,air:true,special:true},
 gwUlt:{name:'アローボムレイン',dur:112,act:[29,43],rain:true,bomb:true,damage:19,ultMove:true,special:true},
 gwMountedUlt:{name:'馬上乱射射撃',dur:150,act:[15,137],damage:10,rideUlt:true,ultMove:true,special:true},
 gwMounted:{name:'騎射・走り矢',dur:29,act:[10,12],shots:[10],damage:16,mounted:true},
 gwMountedFan:{name:'騎射・飛鷹三連',dur:40,act:[13,25],shots:[13,19,25],damage:11,mounted:true,special:true},
 gwLance:{name:'馬上槍・大薙ぎ',dur:46,act:[16,27],damage:25,lance:true,mounted:true,special:true},
 gwLanceRush:{name:'馬上槍・穿ち駆け',dur:40,act:[13,22],damage:30,lance:true,mounted:true,special:true,finisher:true}
};
const slots={up:'gwHigh',fwd:'gwPierce',down:'gwSlide',dash:'gwRush',hadou:'gwThunder',dp:'gwSpiral',du:'gwRain'},airSlots={dp:'gwAirSpiral',hadou:'gwFire',du:'gwAirRain'};
function install(api){for(const [id,d]of Object.entries(defs))api.ATK[id]={reach:154,hh:90,kb:5,len:75,dmg:0,trail:C,from:-.6,to:.6,...d,genghis:true};
 for(const [id,name,col,dmg]of [['genghisBow','草原の角弓','#c39765',1],['genghisEagle','金鷹の複合弓','#e1bd72',1.17],['genghisSky','蒼天の角弓','#81c9c6',1.30]]){api.WEAPONS[id]={name,col,who:'genghis',snd:'bow',dmg,reach:1,kb:1,trail:col};api.WEAPON_COMBO[id]=['gwShot1','gwShot2','gwShot3'];api.WEAPON_SPECIAL[id]={fwd:'gwPierce',ult:'gwUlt',air:'gwAir'};}
 api.SPECIAL_BASE.genghis={...slots};api.SPECIAL_UP.genghis={};api.AIR_SPECIAL.genghis={...airSlots};api.AIR_ULT.genghis='gwUlt';
}
const riding=p=>p.mountT>0||p.state==='attack'&&p.atk?.def.rideUlt;
function ultimate(p){return p.mountT>0?'gwMountedUlt':'gwUlt';}
function request(actor,ctx){if(actor?.type!=='genghis')return false;const p=ctx.ref.player;
 if(p.mountT>0)hint('騎乗はあと '+Math.ceil(p.mountT/60)+'秒');else if(p.mountCd>0)hint('再騎乗まで '+Math.ceil(p.mountCd/60)+'秒');else if(!['idle','walk'].includes(p.state)||p.z>0||p.hp<=0)hint('地上で構えてから、騎乗しよう');else p.mountRequested=true;return true;
}
function hint(text){G.bus.emit('controlHint',{text});}
function speed(p){return p.kind==='genghis'&&p.mountT>0?2.55:1;}
function runtime(p){tracked.add(p);return p._gwState||(p._gwState={jobs:[],zones:[],serial:0,fireHit:new Map()});}
function begin(ctx,id,air){ctx.pressed.atk=false;ctx.consume();ctx.attack(id);ctx.p.atk.air=!!air;ctx.p.atkHeld=true;}
function step(ctx){const p=ctx.p;if(p.kind!=='genghis')return false;runtime(p);
 if(p.mountCd>0)p.mountCd--;if(p.mountT>0){p.mountT--;if(!p.mountT){p.mountCd=720;G.bus.emit('horseDismount',{ent:ctx.actor});}}
 if(p.hp<=0){p.mountT=0;p.mountRequested=false;delete p._gwState;return false;}
 if(p.mountRequested){p.mountRequested=false;if(['idle','walk'].includes(p.state)&&p.z<=0&&!(p.mountCd>0)){p.mountT=600;p._horseX=p.x;p._ramAt=new Map();G.bus.emit('horseMount',{ent:ctx.actor});}}
 const airborne=p.z>0||p.state==='jump',free=['idle','walk','jump'].includes(p.state),a0=p.state==='attack'?p.atk:null;
 if(ctx.pressed.atk&&(ctx.rotation()||airborne&&ctx.keys.grab)&& (free||a0?.def.genghis&&!a0.def.ultMove&&a0.t>=a0.def.act[0])){
  ctx.pressed.atk=false;ctx.pressed.grab=false;ctx.consume();const cost=ctx.cost(airborne);if(p.dim>=cost){ctx.ult(ultimate(p),cost);p.atk.air=airborne;}else hint('奥義ストックが足りません');return true;
 }
 if(free&&ctx.pressed.atk&&!ctx.pressed.grab&&!ctx.keys.grab){const command=ctx.command();let id;
  if(command)id=airborne?(airSlots[command]||'gwAir'):slots[command];
  else if(airborne)id=ctx.keys.down?'gwAirDown':'gwAir';
  else if(p.mountT>0){const forward=p.facing>0?ctx.keys.right:ctx.keys.left;id=ctx.keys.down?'gwLance':forward?'gwLanceRush':ctx.keys.up?'gwMountedFan':'gwMounted';}
  else if(ctx.keys.down)id='gwSlide';
   else if(ctx.keys.up)id='gwHigh';
   else if(p.facing>0?ctx.keys.right:ctx.keys.left)id='gwPierce';
  if(id){begin(ctx,id,airborne);return true;}
 }
 const a=p.state==='attack'?p.atk:null;if(!a?.def.genghis)return false;if(a.hold>0){a.hold--;return true;}a.t++;if(p.invuln>0)p.invuln--;if(p.sgCd>0)p.sgCd--;const d=a.def,t=a.t;
 if(!a.gwInit){a.gwInit=true;a.startZ=p.z;a.startX=p.x;a.rideDir=p.facing;a.rideBounds=[ctx.left,ctx.right];a.scale=(p.atkMul||1)*(ctx.weapon?.dmg||1)*(a.evo||1);a.nextSlideShot=0;}
 if(d.rideUlt){if(t>=15&&t<=137){const [lo,hi]=a.rideBounds;if(p.x>=hi-2)a.rideDir=-1;if(p.x<=lo+2)a.rideDir=1;p.facing=a.rideDir;p.x=clamp(p.x+a.rideDir*22,lo,hi);p.vz=0;p.z=Math.max(0,Math.min(p.z,12));if((t-15)%6===0)strafe(ctx,a);}}
 else if(d.slide){if(t>=7&&t<=44){p.x=clamp(p.x+p.facing*6.8,ctx.left,ctx.right);strike(ctx,a,90,10,16);if(ctx.pressed.atk){ctx.pressed.atk=false;a.slideVolley=Math.min(42-t,22);a.nextSlideShot=t;}
   if(a.slideVolley>0&&t>=a.nextSlideShot){shoot(ctx,{...a,def:{...d,damage:8,low:true}});a.nextSlideShot=t+5;a.slideVolley-=5;}}
 }
 else if(d.rush){if(t>=15&&t<=37){p.x=clamp(p.x+p.facing*13.2,ctx.left,ctx.right);strike(ctx,a,114,16,11);}}
 else if(d.spiral){const launch=d.air?9:13;if(t===launch){p.vz=d.air?14.2:15.0;G.bus.emit('archerOrbit',{ent:ctx.actor,life:d.act[1]-launch+3});}if(t>=launch&&t<=d.act[1]){p.x=clamp(p.x+p.facing*4.8,ctx.left,ctx.right);strike(ctx,a,96,11,12,true);}}
 else if(p.mountT>0){const mx=ctx.keys.right?1:ctx.keys.left?-1:0;if(mx){p.facing=mx;p.x=clamp(p.x+ctx.walk(mx),ctx.left,ctx.right);}ctx.lane(airborne);}
 if(d.downArrow&&t<=22){p.vz=0;}
  else if((d.hover||d.bomb&&a.air)&&t<=34){p.z=Math.max(a.startZ,p.z);p.vz=0;}
 else if(d.air||p.z>0||d.spiral&&t>=d.act[0]){p.z+=p.vz;p.vz-=.62;if(p.z<0)p.z=p.vz=0;}
 if(d.rain&&t===d.act[0])rain(ctx,a);
 if(d.high)a.preview=t<d.act[0]?arcPath(p,aimTarget(ctx)):null;
  if(d.shots?.includes(t))shoot(ctx,a);
 if(a.def.lance&&a.t>=a.def.act[0]&&a.t<=a.def.act[1]){for(const e of ctx.enemies){if(e.dead||e.protected||e.grabbedBy||a.hitSet.has(e)||Math.abs(e.y-p.y)>84||Math.abs(e.z-p.z)>120)continue;const dx=(e.x-p.x)*p.facing;if(a.type==='gwLance'?Math.abs(dx)>170:dx<0||dx>188)continue;a.hitSet.add(e);ctx.damage(e,Math.round(a.def.damage*a.scale),p.facing*8,!!a.def.finisher);}if(a.t===a.def.act[0])G.bus.emit('horseLance',{ent:ctx.actor});}
 if(t>=d.dur){p.comboTimer=34;p.comboStep=d.combo||0;p.atk=null;p.state=p.z>0?'jump':'idle';p.atkHeld=true;}return true;
}
function strike(ctx,a,r,damage,gap,ranged=false){const p=ctx.p;a.gwHits||=new Map();for(const e of ctx.enemies){if(e.dead||e.protected||e.grabbedBy||Math.abs(e.y-p.y)>65||Math.abs(e.z-p.z)>105)continue;const dx=(e.x-p.x)*p.facing;if(ranged?Math.abs(dx)>r:dx< -24||dx>r)continue;if(ctx.clock-(a.gwHits.get(e)||-999)<gap)continue;a.gwHits.set(e,ctx.clock);const hit=ranged?ctx.ranged:ctx.damage;hit(e,Math.round(damage*a.scale),p.facing*5,false,{hero:'genghis',move:a.type,air:!!a.air});}}
function origin(a){return {hero:'genghis',state:'attack',move:a.type,air:!!a.air,down:!!a.def.gwDownward};}
function spawn(ctx,x,y,vx,vy,options,kind,from){if(ctx.projectiles.length>=64)return null;const q=ctx.shoot(x,y,vx,vy,{owner:'player',r:7,life:115,noLaunch:true,nostop:true,...options});if(q){q.gwKind=kind;q._pubOrigin=from||q._pubOrigin;q.gwBorn=ctx.clock;q.gwHits=new Set();}return q;}
function aimTarget(ctx){
 const p=ctx.p;
 return ctx.enemies.filter(e=>!e.dead&&!e.protected&&(e.x-p.x)*p.facing>20&&Math.abs(e.y-p.y)<90).sort((a,b)=>Math.abs(a.x-p.x)-Math.abs(b.x-p.x))[0];
}
function arcPath(p,target){
 const ticks=28,g=.82,x=p.x+p.facing*26,zz=p.z+55;
 const dx=target?clamp((target.x-x)*p.facing,0,470):336;
 return {x,y:p.y,zz,vx:p.facing*dx/ticks,vy:target?(target.y-p.y)/ticks:0,
  vzz:g*(ticks+1)/2+((target?.z||0)-zz)/ticks,grav:g,ticks};
}
function shoot(ctx,a){const p=ctx.p,d=a.def,mounted=riding(p),originZ=p.z+(mounted?88:d.low?21:55),target=aimTarget(ctx);
 if(d.high){
  // Integrate gravity before each step, reaching the chosen lane on descent.
  const q=arcPath(p,target);
  spawn(ctx,q.x,q.y,q.vx,q.vy,
   {zz:q.zz,vzz:q.vzz,grav:q.grav,dmg:Math.round(d.damage*a.scale),color:C,r:10},'arc',origin(a));
  G.bus.emit('bowRelease',{ent:ctx.actor,mounted});return;
 }
 const velocity=d.low?17:d.handling?.speed||(d.element==='thunder'?24:12.2),frames=target?Math.max(6,Math.abs(target.x-p.x)/velocity):20,vy=target?clamp((target.y-p.y)/frames,-2.6,2.6):0,vertical=d.downArrow?-15:d.fire?-6.8:d.air?-4.5:target?clamp((target.z+(target.target?.height*S||target.h)*.48-originZ)/frames,-3.4,3.4):0,fan=d.fan||1;
 for(let i=0;i<fan;i++){const spread=i-(fan-1)/2,kind=d.explosive?'bomb':d.element==='thunder'?'thunder':d.fire?'fire':d.downArrow?'down':null;
  const q=spawn(ctx,p.x+p.facing*(d.downArrow?5:34),p.y,p.facing*(d.downArrow?[0,-2,2,-1,1][d.shots.indexOf(a.t)]:d.fire?7.4+i*1.4:velocity),(d.downArrow?0:vy)+spread*(d.fire?2.0:1.7),{zz:originZ,vzz:vertical+(d.fire?-i*.55:0),dmg:Math.round(d.damage*(a.type==='gwAir'?.25:1)*(a.scale||(p.atkMul||1)*(ctx.weapon?.dmg||1)*(a.evo||1))),color:d.element==='thunder'?'#a2efff':d.fire?'#ffb26c':C,pierce:!!d.pierce,r:d.element==='thunder'?12:7,life:d.handling?.speed?Math.ceil((d.handling.reach-34)/velocity):d.element==='thunder'?54:100,grav:d.fire?.20:0},kind,origin(a));if(q&&d.explosive)q.gwBlast=144;if(q?.gwKind==='fire')q.gwFireDamage=Math.max(2,Math.round(3*(a.scale||1)));
 }
 G.bus.emit('bowRelease',{ent:ctx.actor,mounted,ultimate:!!d.ultMove,element:d.element|| (d.fire?'fire':null)});
}
function world(ctx,x,y,z){const a=ctx.actor;return{x:x/S,z:(a?.z||0)+(y-ctx.p.y)/S,y:(a?._publishedCtx?.floor||0)+z/S};}
function rain(ctx,a){const p=ctx.p,s=runtime(p),o=origin(a),view=G.cam?.viewRange?.(),[left,right]=[Math.max(ctx.left,(view?.[0]??ctx.left/S)*S),Math.min(ctx.right,(view?.[1]??ctx.right/S)*S)],actor=ctx.actor,span=G.stage?.bounds?.(),z0=span?.zmin??-2.4,z1=span?.zmax??2.0;
 const job={id:++s.serial,at:ctx.clock+32,age:0,count:a.def.bomb?32:81,done:0,step:a.def.bomb?2:1,left:left/S,right:right/S,z0,z1,damage:Math.round(a.def.damage*a.scale),bomb:!!a.def.bomb,origin:o};
 if(s.jobs.length>=3)s.jobs.shift();s.jobs.push(job);
 for(let i=0;i<9;i++){const q=spawn(ctx,p.x+(i-4)*5,p.y+(i%3-1)*14,(i-4)*.65,0,{zz:p.z+52,vzz:17+(i%3)*1.5,dmg:1,life:23,color:a.def.bomb?'#ffd1a0':C},'signal',o);if(q)q.gwBombSignal=job.bomb;}
 G.bus.emit('archerRainLaunch',{ent:actor,bomb:job.bomb});
}
function jobs(ctx){const p=ctx.p,s=runtime(p),actor=ctx.actor;if(actor?.removed||actor?.dead||p.hp<=0){s.jobs.length=s.zones.length=0;return;}
 for(let j=s.jobs.length-1;j>=0;j--){const q=s.jobs[j];if(ctx.clock<q.at)continue;if(q.done>=q.count){s.jobs.splice(j,1);continue;}const i=q.done++,cols=q.bomb?8:9,lane=Math.floor(i/cols)%(q.bomb?4:3),x=q.left+(q.right-q.left)*((i%cols+.5)/cols),z=q.z0+(q.z1-q.z0)*(lane+.55)/(q.bomb?4:3),y=p.y+(z-(actor?.z||0))*S,floor=G.platforms?.floorAt(x,z,Infinity)??G.terrain?.heightAt(x,z)??0;
  const r=spawn(ctx,x*S,y,0,0,{zz:(floor-(actor?._publishedCtx?.floor||0))*S+440+(i%3)*21,vzz:-17.5,dmg:q.damage,life:85,color:q.bomb?'#ffc581':C},q.bomb?'bomb':'rain',q.origin);if(r){r.gwScheduled=true;r.gwGroundY=floor;r.gwBlast=q.bomb?100:0;
   if(!q.bomb){
    if(i%27===0||!q.wave)q.wave=new Set();
    r.waveHits=q.wave;r.rx=(q.right-q.left)*S/18+10;r.ry=(q.z1-q.z0)*S/6+12;
   }}q.at=ctx.clock+q.step;
 }
 for(let i=s.zones.length-1;i>=0;i--){const z=s.zones[i];z.age++;z.r=.52+Math.min(1,z.age/55)*.67;if(z.age>=z.duration){s.zones.splice(i,1);continue;}if(z.age%24!==1)continue;for(const e of ctx.enemies){if(e.dead||e.protected||e.grabbedBy)continue;const w=world(ctx,e.x,e.y,e.z),height=e.target?.height||e.h/S;if(Math.hypot(w.x-z.x,(w.z-z.z)*1.2)>z.r+(e.target?.radius||.3)||w.y>z.y+1.0||w.y+height<z.y)continue;if(ctx.clock-(s.fireHit.get(e)||-999)<24)continue;s.fireHit.set(e,ctx.clock);ctx.ranged(e,z.damage,0,false,z.origin);}}
 if(s.fireHit.size>128)for(const e of s.fireHit.keys())if(e.dead||!ctx.enemies.includes(e))s.fireHit.delete(e);
 G.bus.emit('archerFireZones',{ent:actor,zones:s.zones});
}
function swept(q,e,old){const r=q.r,center=e.target?.radius*S||e.w*.5,h=e.target?.height*S||e.h;let lo=0,hi=1;for(const [v,a,b]of [['x',e.x-center-r,e.x+center+r],['y',e.y-30-r,e.y+30+r],['zz',e.z-r,e.z+h+r]]){const d=q[v]-old[v];if(Math.abs(d)<1e-9){if(old[v]<a||old[v]>b)return false;continue;}lo=Math.max(lo,Math.min((a-old[v])/d,(b-old[v])/d));hi=Math.min(hi,Math.max((a-old[v])/d,(b-old[v])/d));if(lo>hi)return false;}return true;}
function projectile(q,ctx){if(!q.gwKind)return null;if(ctx.p.hp<=0||ctx.actor?.removed||ctx.actor?.dead)return 'remove';const old={x:q.x,y:q.y,zz:q.zz};q.vzz-=q.grav||0;q.x+=q.vx;q.y=ctx.laneClamp(q.y+q.vy);q.zz+=q.vzz;q.life--;q.gwAge=(q.gwAge||0)+1;
 if(q.gwKind==='signal')return q.life<=0?'remove':'skip';
 const floor=ctx.floor(q);
 if(q.gwKind==='rain'){
  // One hit per enemy per sweep, even at the boundary of two footprints.
  for(const e of ctx.enemies){
   if(e.dead||e.protected||e.grabbedBy||q.waveHits.has(e)||Math.abs(e.x-q.x)>q.rx||Math.abs(e.y-q.y)>q.ry)continue;
   if(q.zz>e.z+(e.target?.height*S||e.h)||old.zz<e.z-8)continue;
   q.waveHits.add(e);ctx.damage(e,q.dmg,0,false);
  }
  return q.zz<=floor+2||q.life<=0?'remove':'skip';
 }
 if(q.vzz<0&&q.zz<=floor+2){const w=world(ctx,q.x,q.y,floor);if(q.gwKind==='fire'){const s=runtime(ctx.p);if(s.zones.length>=8)s.zones.shift();s.zones.push({...w,r:.52,age:0,duration:360,damage:q.gwFireDamage||3,origin:q._pubOrigin,id:++s.serial});G.bus.emit('archerFireImpact',{ent:ctx.actor,...w});}
  if(q.gwKind==='bomb'){blast(q,ctx,floor);G.bus.emit('archerBombImpact',{ent:ctx.actor,...w});}return 'remove';}
 for(const e of ctx.enemies){if(e.dead||e.protected||e.grabbedBy||q.gwHits.has(e)||!swept(q,e,old))continue;q.gwHits.add(e);ctx.damage(e,q.dmg,Math.sign(q.vx)||ctx.p.facing,q.gwKind==='thunder');if(q.gwKind==='bomb'){blast(q,ctx,q.zz,e);const w=world(ctx,q.x,q.y,q.zz);G.bus.emit('archerBombImpact',{ent:ctx.actor,...w});}if(q.gwKind!=='fire'&&q.gwKind!=='thunder')return 'remove';}
 return q.life<=0||q.x<ctx.left-150||q.x>ctx.right+150||q.zz<floor-30?'remove':'skip';
}
function blast(q,ctx,z,skip){for(const e of ctx.enemies){if(e===skip||e.dead||e.protected||e.grabbedBy||Math.abs(e.x-q.x)>(q.gwBlast||100)||Math.abs(e.y-q.y)>74||Math.abs(e.z-z)>120)continue;ctx.damage(e,Math.max(10,Math.round(q.dmg*1.25)),(e.x<q.x?-1:1)*7,true);}}
function strafe(ctx,a){const p=ctx.p;for(const dir of [-1,1])for(const lane of [-1,1])spawn(ctx,p.x+dir*38,p.y,dir*17,lane*2.8,{zz:p.z+85,vzz:-1.2,dmg:Math.round(a.def.damage*a.scale),color:C,life:52,pierce:true},'strafe',origin(a));G.bus.emit('bowRelease',{ent:ctx.actor,mounted:true,ultimate:true});}
function mountedVolley(ctx){
 const p=ctx.p,damage=Math.round(8*(p.atkMul||1)*(ctx.weapon?.dmg||1));
 for(let i=0;i<12;i++){
  const angle=(i+(p.mountT%48===0?.5:0))*PI/6;
  spawn(ctx,p.x,p.y,16*Math.cos(angle),16*Math.sin(angle),
   {zz:p.z+57,vzz:-.75,dmg:damage,color:C,life:32},'auto',{hero:'genghis',move:'gwAuto',state:'attack',air:false});
 }
 G.bus.emit('bowRelease',{ent:ctx.actor,mounted:true});
}
function after(ctx){const p=ctx.p;if(p.kind!=='genghis')return;jobs(ctx);
 if(p.mountT>0&&p.mountT%24===0&&p.hp>0&&!ctx.actor?.removed&&!ctx.actor?.dead)mountedVolley(ctx);
 const old=p._horseX??p.x;p._horseX=p.x;if(!riding(p)||p.hp<=0||p.z>24||!['walk','idle','attack'].includes(p.state))return;if(Math.abs(p.x-old)<1.4)return;p._ramAt||=new Map();
 for(const e of ctx.enemies){if(e.dead||e.protected||e.grabbedBy||Math.abs(e.x-p.x)>66||Math.abs(e.y-p.y)>49||Math.abs(e.z-p.z)>75||ctx.clock-(p._ramAt.get(e)||-999)<50)continue;p._ramAt.set(e,ctx.clock);ctx.damage(e,Math.round(16*(p.atkMul||1)),p.facing*6,false);G.bus.emit('horseRam',{ent:ctx.actor});}
}
function pose(rig,e,Q){if(rig.heroId!=='genghis')return null;const r=G.published?.native(e)?.player,m=e.publishedMotion,mounted=r&&riding(r);if(!m&&!mounted){if(['idle','move','walk'].includes(e.state)){Q.aRz=.8;Q.wz=-.3;Q.aLz=.7;}return null;}
 if(m?.def?.genghis){const d=m.def,t=m.t,start=d.act[0],load=ease(t/start),release=ease((t-start)/7),out=ease((t-d.act[1])/Math.max(1,d.dur-d.act[1]));Q.twist=-.32*load+.24*release*(1-out);Q.aRz=1.30;Q.aRy=-.4;Q.aRx=.12;Q.aLz=1.5;Q.aLy=.2+.9*load-.85*release;Q.aLx=-.25;Q.wz=-1.15;Q.lean=-.09*load+.07*release;
  if(d.high){Q.aRz+=.68*load;Q.wz+=.68*load;Q.nod=-.19*load;Q.lean=-.22*load;}
  if(d.rain){Q.aRz=1.4+.7*load;Q.aLz=2.1;Q.wz=-.45;Q.lean=-.1;Q.aLy=.7-.55*release;Q.nod=-.14;}
  if(d.element==='thunder'){Q.lean=-.2*load+.25*release;Q.aLy=.1+1.3*load-1.0*release;Q.aRz=1.5;Q.wz=-1.55;}
  if(d.slide){const down=ease(t/7)*(1-ease((t-44)/18));Q.y=-.30*down;Q.lean=-.65*down;Q.lLz=1.1*down;Q.lRz=-1.25*down;Q.wz=-.85;Q.aLz=.9;}
  if(d.rush){Q.lean=.45;Q.wspin=t>=15&&t<=37?(t-15)*.48:0;Q.aRz=1.1;Q.wz=-.8;Q.lLz=Math.sin(t*.5)*.7;Q.lRz=-Q.lLz;}
  if(d.spiral){Q.lean=-.18;Q.lLz=-.7;Q.lRz=.8;Q.aRz=1.3;Q.wspin=t>=start?(t-start)*.40:0;Q.twist=Math.sin(t*.25)*.18;Q.roll=0;}
  if(d.downArrow||d.fire){Q.aRz=.45+(d.downArrow?.16*Math.sin(t*PI/2):0);Q.wz=-2.1;Q.aLz=1.0;Q.lean=.20;Q.lLz=-.6;Q.lRz=.6;}
  if(d.rideUlt){Q.aRz=1.4;Q.wz=-1.3;Q.twist=Math.sin(t*.30)*.55;Q.lean=.25;}
  if(d.lance){Q.aRz=.9+.7*load-.3*release;Q.aLz=1.25;Q.wz=.1+1.45*load-2.5*release;Q.twist=-.6*load+1.3*release;if(m.id==='gwLanceRush'){Q.aRz=1.3;Q.wz=-1.15;Q.twist=.08;Q.lean=.22+.15*release;Q.fx=.12*release;}}
 }
 if(mounted){Q.lLz=-.98;Q.lRz=-.98;Q.lLx=-.45;Q.lRx=.45;Q.lean=(Q.lean||0)+.10;Q.y=0;}
 return {id:m?.id||'horseRide',aim:.6,eyes:'open',glow:m?.def?.ultMove?.25:0};
}
function release(actor){const p=G.published?.native(actor)?.player;if(p){delete p._gwState;tracked.delete(p);}}
G.bus.on('scene',()=>{for(const p of tracked)delete p._gwState;tracked.clear();});
let horseGeo=null;function horseParts(){if(horseGeo)return horseGeo;const g=G.look.geo,parts=[];function part(name,p,fn){const b=G.look.builder(),orb=(c,x,y,z,s)=>b.add(g.sphere(1,14,10),c,[x,y,z],null,s);fn(b,orb);const geo=b.build();geo.userData.shared=true;parts.push({name,p,geo});}
 part('body',[0,.56,0],(b,o)=>{o('#c7a17d',-.10,0,0,[.66,.35,.29]);o('#edceaa',.42,.10,0,[.26,.39,.25]);o('#8d6857',-.04,.30,0,[.34,.08,.33]);o('#6a9d9e',-.08,.25,0,[.30,.20,.35]);for(const s of [-1,1])b.add(g.rbox(.32,.31,.035,.035,2),'#b2d0c0',[-.06,.14,s*.33]);});
 part('head',[.56,.96,0],(b,o)=>{o('#c7a17d',0,.02,0,[.27,.32,.23]);o('#f4d9b2',.20,-.12,0,[.28,.18,.21]);for(const s of [-1,1]){o('#c7a17d',-.04,.32,s*.16,[.07,.17,.055]);o('#edb5ae',-.01,.34,s*.18,[.033,.10,.022]);o('#3f3540',.15,.10,s*.20,[.038,.055,.020]);o('#fff6e4',.164,.12,s*.213,[.014,.019,.009]);o('#966f60',.40,-.10,s*.10,[.024,.025,.016]);o('#edb5ae',.22,-.02,s*.21,[.06,.033,.015]);}for(let i=0;i<5;i++)o('#74584f',-.20,.22-i*.11,0,[.14,.095,.24]);b.add(g.torus(.22,.018,7,20),'#7d5d51',[.10,-.14,0],[0,0,.5],[1,.65,1]);});
 for(const s of [-1,1])for(const x of [-.48,.36])part('leg'+s+x,[x,.48,s*.21],(b,o)=>{b.add(g.capsule(.065,.24,3,9),'#bc9474',[0,-.15,0]);o('#5b4b49',.03,-.38,0,[.12,.075,.09]);});
 part('tail',[-.73,.65,0],(b,o)=>{for(let i=0;i<4;i++)o('#806150',-.05-i*.045,-i*.09,0,[.09,.13,.07]);});return horseGeo=parts;}
function attach(rig){if(rig.horse)return rig.horse;const root=new T.Group(),mat=G.look.vmat({instance:true,rough:.8}),nodes=new Map();root.name='steppe-pony';rig.n.mir.add(root);for(const p of horseParts()){const o=new T.Mesh(p.geo,mat);o.name=p.name;o.position.fromArray(p.p);root.add(o);o.castShadow=true;G.look.outline(o,.015,'#594b4c');nodes.set(p.name,o);}root.rotation.y=-.32;root.visible=false;
 const spearB=G.look.builder(),g=G.look.geo;spearB.add(g.cylinder(.023,.023,1.65,10),'#936849',[0,.55,0]);spearB.add(g.cone(.08,.30,6),'#e7dfc7',[0,1.50,0],null,[1,1,.35]);spearB.add(g.rbox(.03,.26,.15,.012,2),'#a75b69',[0,1.20,.08]);const spear=new T.Mesh(spearB.build(),mat);spear.name='horse-lance';rig.n.wpn.add(spear);G.look.outline(spear,.012);spear.visible=false;
 const original=rig.dispose.bind(rig);rig.dispose=()=>{if(rig.disposed)return;root.removeFromParent();spear.geometry.dispose();mat.dispose();original();};return rig.horse={root,nodes,spear,mat,baseHeight:rig.height};}
function postPose(rig,e){if(rig.heroId!=='genghis')return;const h=attach(rig),r=G.published?.native(e)?.player,mounted=e.published&&!e.dead&&r&&riding(r);if(!h.wasMounted&&rig.height>h.baseHeight)h.baseHeight=rig.height;h.wasMounted=mounted;h.root.visible=!!mounted;rig.height=h.baseHeight+(mounted?.55:e.publishedMotion?.def?.slide?-.28:0);e.height=rig.height;h.spear.visible=!!mounted&&!!e.publishedMotion?.def?.lance;
 for(const o of rig.n.wpn.children)if((o.isMesh&&o!==h.spear&&!o.userData.isOutline)||o.userData.equipmentId)o.visible=!h.spear.visible;for(const o of rig.n.wpn.children)if(o.userData.isOutline)o.visible=!h.spear.visible;
 if(!mounted)return;rig.n.act.position.y+=.55;const running=e.anim==='run'||Math.abs(e.x-(h.x??e.x))>.012;h.x=e.x;const gait=running?G.time.tick*.42:0;h.root.position.y=running?Math.abs(Math.sin(gait))*.045:0;let i=0;for(const [key,o]of h.nodes)if(key.startsWith('leg'))o.rotation.z=running?Math.sin(gait+(i++%2)*PI)*.65:0;
 h.nodes.get('head').rotation.z=running?Math.sin(gait)*.05:0;h.nodes.get('tail').rotation.z=running?.2+Math.sin(gait)*.18:0;
}
const badges=new Map();function hud(p){if(!G.ui||typeof document.body?.append!=='function')return;const r=G.published.native(p)?.player,slot=p.coopSlot||0;let badge=badges.get(slot);if(!badge&&p.type!=='genghis')return;if(!badge){badge=document.createElement('div');badge.className='steppe-ride-status';badge.style.cssText='position:fixed;left:12px;top:184px;z-index:35;border:2px solid #e9d3a4;border-radius:12px;background:#fdf2dce8;color:#62504b;padding:5px 9px;font:700 12px system-ui;pointer-events:none';badge.style.top=(184+slot*30)+'px';document.body.append(badge);badges.set(slot,badge);}badge.hidden=G.sceneName!=='play'||p.type!=='genghis'||!(r&&riding(r)||r?.mountCd>0);badge.textContent=r?.atk?.def.rideUlt?'馬上乱射射撃！':r&&riding(r)?'騎乗 '+Math.ceil(r.mountT/60)+'秒　↓攻撃：槍':'再騎乗まで '+Math.ceil((r?.mountCd||0)/60)+'秒';}
G.bus.on('scene',()=>{for(const badge of badges.values())badge.hidden=true;});G.horseArcher={install,request,speed,step,after,pose,postPose,hud,defs,slots,airSlots,ultimate,projectile,release,debug:actor=>G.published?.native(actor)?.player._gwState};
G.playerCtl.MOVES.genghis={...G.playerCtl.MOVES.inu,stats:{hp:1.0,atk:1.0,spd:1.03,jump:1.0},trail:C};
const commandName={up:'↑＋攻撃',fwd:'前＋攻撃',down:'↓＋攻撃（動作中に攻撃で追い矢）',dash:'後ろ→前＋攻撃',hadou:'↓↘→＋攻撃',dp:'→↓↘＋攻撃',du:'↓↑＋攻撃'};
for(const [slot,id]of Object.entries(slots))G.publishedCatalog.rows.push({hero:'genghis',group:'ground',slot,id,level:1,name:defs[id].name,duration:defs[id].dur,active:defs[id].act,command:commandName[slot]});
for(const [slot,id]of Object.entries(airSlots))G.publishedCatalog.rows.push({hero:'genghis',group:'air-command',slot,id,level:1,name:defs[id].name,duration:defs[id].dur,active:defs[id].act,command:'空中 '+commandName[slot]});
G.publishedCatalog.rows.push({hero:'genghis',group:'air-direction',slot:'down',id:'gwAirDown',level:1,name:defs.gwAirDown.name,command:'空中 ↓＋攻撃',duration:29,active:[8,10]});
for(const [slot,id,command]of [['mount','gwMounted','必殺：10秒騎乗（終了後12秒で再使用）'],['lance','gwLance','騎乗中 ↓＋攻撃'],['rider','gwMountedFan','騎乗中 ↑＋攻撃'],['ult','gwUlt','奥義ボタン'],['rider-ult','gwMountedUlt','騎乗中 奥義ボタン'],['charge','gwCharged','攻撃を長押しして離す']])G.publishedCatalog.rows.push({hero:'genghis',group:slot.includes('ult')?'ground-ultimate':slot==='charge'?'charge':'chord',slot,id,level:1,name:slot==='mount'?'草原の相棒・10秒騎乗':defs[id].name,duration:defs[id].dur,active:defs[id].act,command});
for(const [i,id]of ['gwShot1','gwShot2','gwShot3'].entries())G.publishedCatalog.rows.push({hero:'genghis',group:'combo',slot:String(i+1),id,level:1,name:defs[id].name,command:'攻撃を押し直す '+(i+1)+'段目',duration:defs[id].dur,active:defs[id].act});
G.publishedCatalog.costs.genghis=[{level:1,ground:1,air:1},{level:6,ground:2,air:2}];
})();

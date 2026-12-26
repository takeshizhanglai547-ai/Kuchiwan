'use strict';
const species=[
 ['もちスラ',0x9176de,'pulse',36,1.67],
 ['はねウサ',0xff8d9e,'pounce',34,2.05],
 ['みつバチ',0xffc333,'fan',26,1.78],
 ['つのまる',0xd78c51,'dash',48,1.8],
 ['ねむり茸',0xf16e68,'seeds',35,1.33],
 ['はさみん',0xea6549,'guard',65,1.6],
 ['こゆき',0x76c6ff,'burst',34,2.24],
 ['わたげ',0x8ad674,'heal',38,1.74],
 ['ぽん火',0xff9851,'boom',32,2.8],
 ['こあくま',0xa27aea,'blink',45,1.6]
];
const sprites=['flower','bunny','crab','mushroom','bear','fox','king'];
const forms=['cloud','bunny','bee','horn','mushroom','crab','fox','flower','fire','bat'];
const enemies=[],bolts=[],zones=[],drops=[],popups=[];
let bossPrize=null, boss=null,wave=0,delay=0,clock=0,down=false,won=false,volcano=3.8;
const baseGeo=new Map();
function bodyOf(type,c,big){
 const id=type+'-'+c+'-'+big;
 const mat=G.look.vmat({instance:true,rough:.87,rim:.57});
 if(!baseGeo.has(id)){
  const b=G.look.builder(),dark=0x4f3044,white=0xfff4cc;
  function part(shape,col,x,y,z,w,h=w,d=w,r=0){b.add(shapes[shape],col,[x,y,z],[0,0,r],[w,h,d])}
  const orb=(...a)=>part('s',...a);
  const flat=type==='crab'||type==='cloud';
  orb(c,0,.62,0,.63,flat?.48:.595,.55);
  for(const s of [-1,1]){

   orb(dark,s*.214,.704,.514,.062,.087,.044);orb(0xffffff,s*.198,.734,.551,.019);
   orb(0xff96a1,s*.344,.573,.46,.082,.038,.021);
   orb(big?dark:0x86495c,s*.21,.845,.478,.104,.026,.032,s*.31);
   if(type==='bunny'){orb(c,s*.25,1.41,0,.144,.51,.153,-s*.22);orb(white,s*.25,1.43,.081,.084,.37,.09,-s*.22)}
   if(type==='cloud'||type==='king')for(let j=0;j<3;j++)orb(c,s*(.52-.13*j),.43+j*.29,-.06,.29);
   if(type==='crab'){
    orb(white,s*.25,.26,.37,.21,.13,.124)
   }
   if(type==='bee'||type==='bat'){
    if(type==='bee'){part('pole',dark,s*.19,1.21,0,.018,.38,.018,-s*.37);orb(dark,s*.26,1.4,0,.07)}
    else part('cone',0xffec85,s*.32,1.24,0,.106,.395,.13,-s*.28)
   }
   if(type==='fox'){part('cone',c,s*.36,1.18,.03,.222,.56,.162,-s*.23);part('cone',0xffb3b1,s*.36,1.21,.14,.106,.32,.067,-s*.23);orb(white,s*.149,.511,.515,.167,.107,.06)}
   if(type==='bear'){orb(c,s*.417,1.026,0,.235);orb(white,s*.42,1.027,.162,.128,.128,.066);orb(c,s*.578,.44,.284,.201,.245,.181)}
   if(type==='flower'||type==='king')orb(0x58ac63,s*.49,.4,-.19,.32,.135,.102,s*.56);
  }
  orb(dark,0,.577,.563,.057,.04,.028);
  if(type==='cloud'){orb(leaf,.075,1.21,0,.196,.071,.09,.63);orb(0x8fdd47,-.115,1.168,0,.136,.063,.081,-.44)}
  if(type==='bee')part('pole',dark,0,.394,0,.567,.134,.521);
  if(type==='horn')part('cone',white,0,1.235,.28,.17,.54,.17,-.18);
  if(type==='mushroom'){
   orb(c,0,1.17,0,.85,.41,.77);
   for(let i=0;i<8;i++)orb(white,sin(i*PI/4)*.62,1.397,cos(i*PI/4)*.58,.139,.077,.125)
  }
  if(type==='fire')for(let i=-1;i<=1;i++)part('cone',i?0xff5826:0xffca20,i*.269,1.216-i*i*.12,0,.23,.733,.266,-i*.33);
  if(type==='flower')for(let i=0;i<10;i++)orb(i%2?0xffafc2:0xff638f,.647*sin(i*PI/5),.71+.625*cos(i*PI/5),-.124,.23,.27,.165);
  if(big){
   const h=type==='mushroom'?1.59:type==='flower'?1.52:1.177;
   part('pole',gold,0,h,0,.275,.146,.264);
   for(let i=-1;i<=1;i++){part('cone',gold,i*.19,h+.135,.09,.122,.278,.1,-i*.4);orb(0xffeb76,i*.235,h+.28,.09,.046)}
   orb(0x62eafa,0,h,.256,.066);
  }
  baseGeo.set(id,b.build());
 }
 const obj=new T.Mesh(baseGeo.get(id),mat);G.look.outline(obj,.014,0x603d4c);return obj
}
function bound(o){
 if(stage===3)o.z=Math.min(o.z,85);
 const d=coast(o.x,o.z);
 if(d>reachEdge){const f=stage===1||stage===6?reachEdge/d:1-(d-reachEdge)/hypot(o.x,o.z);o.x*=f;o.z*=f}
}
function spawn(id,x,z,big=false){
 const [name,color,kind,hp,spd]=species[id],type=big?sprites[stage]:forms[id];
 const root=group(),body=bodyOf(type,big?[0xffcf36,0xff9fbd,0xfa765e,0xb486ea,0xff783c,0x8ac4ff,0x925dc9][stage]:color,big);
 const s=big?2.13:1.04,life=Math.round((big?430+stage*207+stage**2*18:hp*(1.09+stage*.257))*(1+data.loop*.52)*(data.soft?.77:1));
 root.add(body);root.scale.setScalar(s);
 const e={id,name:big?region.lord:name,type,kind,x,z,y:floorAt(x,z),root,body,s,spd:big?2.12+stage*.133:spd,hp:life,max:life,big,shadow:shadow(.88*s),dir:-PI/2,wait:rand(.65,1.46),stun:0,freeze:0,flash:0,turn:0,broken:0,guard:0,kx:0,kz:0,wind:0,rush:0,offset:rand(0,6),lift:0,v:0};
 if(big){boss=e;e.phase=0;e.ward=0;e.powerDelay=3.8;e.armorTime=0}
 const bar=document.createElement('div');bar.className='foehp';bar.innerHTML='<i></i>';$('markers').append(bar);e.bar=bar;
 rigFoe(e,big?region.color:color);collide(e);bound(e);root.position.set(e.x,e.y,e.z);enemies.push(e);
 burst(x,e.y+.28,z,region.color,8);
 return e
}
function beginWave(){
 wave=1;wild.begin();
}
function alive(e){return !e.dead}
function nearest(o,list,max){let best=null;for(let e of list)if(!e.dead&&dist(e,o)<max){best=e;max=dist(e,o)}return best}
function aim(r){return nearest(p,enemies,r)}
function boundsFlash(x,z,r,c,d=.36){ripple(x,floorAt(x,z)+.19,z,r,c,d)}
// Rings sample the floor so a slope never conceals the red warning.
function zone(x,z,r,delay,mode,amount,owner=null,safe=0){
 const hostile=mode!=='magic'&&mode!=='heal',c=hostile?0xff3541:mode==='heal'?0x4cf68c:0x65dfff;
 const n=48,geo=new T.BufferGeometry(),verts=[],idx=[];
 for(let i=0;i<=n;i++){
  for(let w of [r-.105,r+.05]){
   const a=i*TAU/n,xx=x+w*cos(a),zz=z+w*sin(a);
   verts.push(xx,floorAt(xx,zz)+.109,zz)
  }
  if(i){let k=i*2;idx.push(k-2,k-1,k,k,k-1,k+1)}
 }
 geo.setAttribute('position',new T.Float32BufferAttribute(verts,3));geo.setIndex(idx);
 const mat=new T.MeshBasicMaterial({color:c,side:T.DoubleSide,transparent:true,depthWrite:false});
 const ring=new T.Mesh(geo,mat);scene.add(ring);
 const o=mesh(scene,'ring',c,x,floorAt(x,z)+.156,z,.1);o.rotation.x=-PI/2;
 zones.push({x,z,r,t:delay,d:delay,mode,amount,owner,ring,o,c,safe})
}
function vanishZone(a){scene.remove(a.ring,a.o);a.ring.material.dispose();a.ring.geometry.dispose()}
function projectile(x,z,dir,v,n,style,enemy=false,life=1.13,pierce=false){
 const o=group(),c=enemy?0xff5359:style==='frost'?0x75ffff:style==='fire'?0xff9238:0xffdf3c;
 if(style==='arrow'||style==='electric'){
  mesh(o,'pole',style==='electric'?0x51efff:0xe7ab41,0,0,0,.045,.94,.045,-PI/2);
  mesh(o,'cone',0xeaffff,.53,0,0,.134,.3,.134,-PI/2);
  mesh(o,'stone',c,-.415,0,0,.17,.111,.09)
 }else{
  mesh(o,enemy?'s':'star',c,0,0,0,enemy?.205:.296);
  mesh(o,'s',0xfff3bf,0,.067,.097,.118)
 }
 o.position.set(x,floorAt(x,z)+.73,z);bolts.push({o,x,z,dir,v,n,style,enemy,life,pierce,hit:new Set(),c})
}
function fan(e,count,wide=1.25,radial=false){
 for(let i=0;i<count;i++)projectile(e.x,e.z,e.dir+(radial?i*TAU/count:wide*(i/Math.max(1,count-1)-.5)),e.big?6.6:5.1,e.big?13:9,'berry',true,2.7)
}
function telegraph(e,mode){
 const hard=e.big&&e.hp<e.max*.5,delay=(hard?.76:1.02)*(data.soft?1.3:1),n=e.big?17+stage:10+stage;
 e.recover=0;e.mode=mode;e.wind=e.total=delay;e.dir=toward(e,p);e.tx=p.x;e.tz=p.z;e.turn++;
 if(mode==='pulse'||mode==='boom'||mode==='guard')zone(e.x,e.z,e.big?4.55:mode==='boom'?2.95:2.14,delay,'hit',n,e);
 if(mode==='pounce')zone(e.tx,e.tz,e.big?3.25:1.91,delay,'hit',n,e);
 if(mode==='seeds'){
  const count=e.big?5:2;
  for(let i=0;i<count;i++){
   let a=i*2.4+time;
   zone(p.x+(i?sin(a)*3.62:0),p.z+(i?cos(a)*3.62:0),e.big?2.2:1.57,delay+i*.18,'hit',n,e)
  }
 }
 if(mode==='heal')zone(e.x,e.z,4.55,delay,'heal',18,e);
 if(mode==='ring'){zone(e.x,e.z,7.2,delay,'hit',n,e,2.8);boundsFlash(e.x,e.z,2.8,0x58f3cb,delay)}
 if(mode==='dash'||mode==='cross'){
  const a=e.dir;
  for(let j=0;j<(mode==='cross'?4:1);j++)for(let i=1;i<5;i++)
   zone(e.x+cos(a+j*PI/2)*i*1.96,e.z-sin(a+j*PI/2)*i*1.96,1.12,delay+.07*i,'hit',n,e)
 }
}
function fireFoe(e){
 e.recover=.43;
 const m=e.mode,hard=e.big&&e.hp<=e.max/2;
 e.wait=(e.big?(hard?.47:.79):1.46+rand(.04,.71))*(data.soft?1.4:1);
 if(m==='dash')e.rush=.42;
 if(m==='fan'||m==='burst')fan(e,m==='fan'?e.big?9:3:e.big?16:7,1.65,m==='burst');
 if(m==='blink'){
  e.x=p.x+sin(time)*4.5;e.z=p.z+cos(time)*4.5;bound(e);e.dir=toward(e,p);fan(e,e.big?7:3,1.14)
 }
 if(m==='call'&&enemies.filter(f=>alive(f)&&!f.patrol).length<5)for(let i of [-1,1])spawn(stage===3?4:stage===1?1:6,e.x+i*2.1,e.z);
 if(m==='boom'){e.stun=1.15;e.guard=0}
 if(hard&&e.turn%2===0&&m!=='burst')fan(e,8,TAU,true)
}
function think(e,dt){
 const d=dist(p,e);
 e.recover=Math.max(0,(e.recover||0)-dt);
 if(e.home&&d>15&&!e.wind&&!(e.rush>0)){
  const a=toward(e,e.home),k=Math.min(dist(e,e.home),dt*4);
  if(k)e.dir=turn(e.dir,a,clamp(dt*8));
  e.x+=cos(a)*k;e.z-=sin(a)*k;
  e.stun=e.broken=e.flash=e.freeze=e.reaction=e.lift=e.kx=e.kz=0;
  e.body.material.userData.uTint.value.set(0xffffff);e.body.material.userData.uFlash.value=0;
  e.root.visible=e.shadow.visible=d<32;
  e.y=floorAt(e.x,e.z);e.root.position.set(e.x,e.y,e.z);
  e.root.rotation.y=e.dir+PI/2;placeShade(e.shadow,e.x,e.z,e.y);
  if(d<32)poseFoe(e,k?2:0,0);return
 }
 e.root.visible=e.shadow.visible=true;
 for(let k of ['wait','stun','freeze','broken'])e[k]=Math.max(0,e[k]-dt);
 e.flash=Math.max(0,e.flash-dt/impact.scale);
 let v=0,extra=0;
 if(e.big){
  e.armorTime-=dt;e.ward=Math.max(0,e.ward-dt/impact.scale);
  if(e.phase&&!e.broken&&(e.powerDelay-=dt)<=0){
   signature(e);e.powerDelay=data.soft?10.5:7.5
  }
 }
 if(e.wind>0){
  e.wind=Math.max(0,e.wind-dt);
  if(e.mode==='pounce'){
   const k=clamp(1-e.wind/e.total);extra=sin(clamp((k-.24)/.76)*PI)*3.05;if(k>.24){
   e.x=mix(e.x,e.tx,clamp(dt/(Math.max(e.wind,0)+dt)));e.z=mix(e.z,e.tz,clamp(dt/(Math.max(e.wind,0)+dt)))}
  }
  if(e.wind<=0)fireFoe(e)
 }else if(!e.stun&&!e.broken&&(e.rush>0||e.recover<.15)){
  if(e.rush>0){v=17;e.rush=Math.max(0,e.rush-dt)}
  else{
   const m=e.big?region.pattern[e.turn%region.pattern.length]:e.kind;
   const reach=({seeds:12,fan:11,pounce:7,burst:7,dash:8,blink:13,heal:15,call:14,cross:8,ring:7,boom:2.4})[m]||(e.big?3.9:1.68);
   e.dir=turn(e.dir,toward(e,p),clamp(dt*9));
   if(d<reach&&e.wait<=0)telegraph(e,m);
   else if(d>Math.min(reach*.76,5))v=e.spd;
   else if(d<3&&['seeds','fan','heal','blink'].includes(m))v=-e.spd*.74
  }
 }
 v*=e.freeze?.36:1;
 e.x+=(cos(e.dir)*v+e.kx)*dt;e.z+=(-sin(e.dir)*v+e.kz)*dt;const drag=Math.pow(.87,dt*60);e.kx*=drag;e.kz*=drag;
 e.v-=dt*18;e.lift=Math.max(0,e.lift+e.v*dt);if(e.lift===0)e.v=0;
 for(const b of enemies)if(b!==e&&!b.dead){
  const gap=dist(e,b),m=.56*(b.s+e.s);
  if(gap<m&&gap>.001){const k=(m-gap)/gap*(e.big?.04:.39);e.x+=(e.x-b.x)*k;e.z+=(e.z-b.z)*k}
 }
 const ox=e.x,oz=e.z;
 collide(e);bound(e);
 if(v>0&&hypot(e.x-ox,e.z-oz)>.005&&!e.wind){
  const a=e.dir+(sin(e.offset)>0?1.36:-1.36);
  e.x+=cos(a)*dt*1.94;e.z-=sin(a)*dt*1.94;
  collide(e);bound(e)
 }
 e.y=floorAt(e.x,e.z);const hop=sin(impact.enemyTime*6+e.offset);
 e.root.position.set(e.x,e.y+extra+e.lift+(e.type==='bee'||e.type==='bat'?.48+hop*.1:abs(hop)*.086),e.z);e.root.rotation.y=e.dir+PI/2;
 e.reaction=Math.max(0,(e.reaction||0)-dt*5.9);
 const squash=e.reaction*cos((1-e.reaction)*6.28);
 e.body.scale.set(1+.19*squash,e.broken?.57:e.wind>0?.82+.1*sin(impact.enemyTime*25):1+.047*hop-.27*squash,1+.1*squash);
 e.body.rotation.z=e.broken?.31:hop*.045+.21*squash;
 poseFoe(e,v,squash);
 const u=e.body.material.userData;u.uFlash.value=.61*clamp(e.flash/.1);
 u.uTint.value.set(e.ward>0&&!impact.nice()?0xffd550:e.freeze?0x6bdfff:e.wind>0?0xff755f:e.phase?0xffbded:0xffffff);
 placeShade(e.shadow,e.x,e.z,e.y)
}
function hazards(playerDt,worldDt=playerDt*impact.scale){
 for(let i=bolts.length-1;i>=0;i--){
  const a=bolts[i],dt=a.enemy?worldDt:playerDt;a.life-=dt;a.x+=cos(a.dir)*a.v*dt;a.z-=sin(a.dir)*a.v*dt;
  a.o.position.set(a.x,floorAt(a.x,a.z)+.76,a.z);
  if(['arrow','electric'].includes(a.style))a.o.rotation.y=a.dir;else{a.o.rotation.y=angle;a.o.rotation.z+=dt*7}
  if(!a.enemy&&wild.hit(a,.22,a.n,true,a.hit)&&!a.pierce)a.life=0;
  if(solids.some(b=>dist(a,b)<b.r+.045))a.life=0;
  if(a.life>0&&a.enemy&&dist(a,p)<.59&&p.y-floorAt(p.x,p.z)<.92){damage(a.n);a.life=0}
  if(a.life>0&&!a.enemy)for(const e of enemies)if(!e.dead&&!a.hit.has(e)&&dist(e,a)<.63*e.s+.3){
   hurt(e,a.n,a.style);a.hit.add(e);if(!a.pierce){a.life=0;break}
  }
  if(won)return;
  if(a.life<=0){scene.remove(a.o);bolts.splice(i,1)}
 }
 for(let i=zones.length-1;i>=0;i--){
  const a=zones[i],dt=a.mode==='magic'?playerDt:worldDt,stop=a.owner?.dead||a.owner?.broken>0;a.t-=dt;
  const r=a.safe?mix(a.r,a.safe,clamp(1-a.t/a.d)):mix(0,a.r,clamp(1-a.t/a.d));a.o.scale.set(r,r,.19);
  a.ring.material.opacity=.81+sin(a.t*16)*.18;
  if(a.t>0&&!stop)continue;
  if(!stop){
   const d=dist(a,p);
   if(a.mode==='hit'&&d<a.r&&d>=a.safe&&p.y-floorAt(p.x,p.z)<.9)damage(a.amount);
   if(a.mode==='heal')for(let e of enemies)if(!e.dead&&dist(e,a)<a.r)e.hp=Math.min(e.max,e.hp+a.amount);
   if(a.mode==='magic')wild.hit(a,a.r,a.amount,true);
   if(a.mode==='magic')for(let e of enemies)if(!e.dead&&dist(e,a)<a.r+e.s*.49)hurt(e,a.amount,'magic');
   if(won)return;
   boundsFlash(a.x,a.z,a.r,a.c);burst(a.x,floorAt(a.x,a.z)+.32,a.z,a.c,6)
  }
  vanishZone(a);zones.splice(i,1)
 }
 if(stage===4&&dist(p,keep)<14&&(volcano-=worldDt)<=0){
  volcano=3;for(let i of [-1,1])for(let j of [-1,1])zone(i*4,j*4,2.24,1.03,'hit',14)
 }
}

// Each guardian has one signature sequence in addition to its normal pattern.
const finishers=['花びらの輪','月うさぎの三段とび','うずしお回廊','きのこの花道','噴火リレー','氷の分身','流星かくれんぼ'];
function transformBoss(e){
 e.phase=1;e.broken=0;e.guard=0;e.ward=1.05;e.armorTime=2.6;
 e.wind=0;e.rush=0;e.wait=1.1;e.powerDelay=.34;
 burst(e.x,e.y+1.46,e.z,region.color,24);
 boundsFlash(e.x,e.z,4,gold,.8);
 toast('本気モード！　'+finishers[stage],1.62)
}
function signature(e){
 e.castUntil=impact.enemyTime+1.15;
 const difficult=!data.soft,wait=difficult?1.21:1.72;
 const strike=(x,z,r,t,n=17)=>zone(x,z,r,t,'hit',n,e);
 if(stage===0){
  for(let i=0;i<6;i++)strike(e.x+cos(i*PI/3)*4,e.z+sin(i*PI/3)*4,1.88,wait+i*.082);
  strike(e.x,e.z,2.6,wait+.63)
 }else if(stage===1){
  for(let i=0;i<3;i++)strike(p.x+clamp(p.ex,-4,4)*.62*i,p.z+clamp(p.ez,-4,4)*.62*i,2.65,wait+i*.58)
 }else if(stage===2){
  for(const i of [-1,1])for(let j=-2;j<=2;j++)strike(e.x+2*j,e.z+i*4,1.32,wait+i*.44+j*.105);
  fan(e,10,TAU,true)
 }else if(stage===3){
  const a=toward(e,p);
  for(const side of [-1,1])for(let i=0;i<5;i++){
   const x=p.x+side*cos(a+.82)*2.42*(i-2),z=p.z-side*sin(a-.82)*2.42*(i-2);
   if(i===2&&side<0)continue;
   strike(x,z,1.83,wait+i*.167)
  }
  if(enemies.filter(f=>alive(f)&&!f.patrol).length<3)spawn(7,e.x+2,e.z-2)
 }else if(stage===4){
  for(let i=0;i<8;i++){const a=i*PI/4;strike(e.x+cos(a)*5,e.z+sin(a)*5,2.74,wait+i*.23)}
  strike(e.x,e.z,3.6,wait+1.27,23)
 }else if(stage===5){
  if(enemies.filter(f=>alive(f)&&!f.patrol).length<4)for(let i of [-1,1]){
   const clone=spawn(6,e.x+i*4,e.z-3);clone.hp=clone.max=Math.ceil(clone.max*.65);
   clone.body.material.userData.uTint.value.set(0xa8d7ff);clone.wait=.23
  }
  strike(p.x,p.z,2.51,wait)
 }else{
  for(let i=0;i<9;i++){
   const a=i*TAU/9;strike(e.x+cos(a)*6,e.z+sin(a)*6,2.47,wait+abs(i-4)*.17,21)
  }
  strike(e.x,e.z,3.74,wait+.86,25);fan(e,14,TAU,true)
 }
}

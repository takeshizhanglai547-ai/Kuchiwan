// A signature set-piece per boss. Telegraphed routes, real projectiles/body
// contacts and finite summons; no dialogue pause or invisible full-screen hit.
(function(){'use strict';const G=window.G,T=window.THREE,F=G.foes,H=F.h,PI=Math.PI,active=new Set();
const entries=[
 ['garm','鋼爪・三角跳び','pounce','wave','#94c9ed'],['shark','地底鮫・うず潮奇襲','burrow','ball','#80dbe2'],['ghost','三兄弟・影送り','mirrors','shadow','#c5a6ef'],['cerbe','三つ首の回転輪舞','heads','flame','#f3b39a'],
 ['slime','ぷるぷる大跳躍','bounce','ball','#b4e3b1'],['dragon','翼竜の火の雨','flight','flame','#ffb367'],['kuroinu','黒刀・十文字抜刀','cross','wave','#c7b2ee'],['emperor','闇冠・王の星環','crown','shadow','#c4a0dc'],
 ['lap2Boss1','双鎌・葉隠れ輪舞','scythes','wave','#b4d48a'],['lap2Boss2','女王蜂・六角護衛陣','bees','star','#ffd28b'],['lap2Boss3','蜘蛛姫・宙吊り糸牢','web','web','#d7b6e8'],['lap2Boss4','大顎・坑道連続突破','stag','wave','#aabfe7'],['lap2Boss5','月蛾・夢の羽吹雪','moon','note','#e7b7d8'],
 ['lap3Boss1','王冠重力・浮遊星落とし','gravity','ball','#a9dac4'],['lap3Boss2','母艦・軌道周回レーザー','orbit','beam','#98d7eb'],['lap3Boss3','生命核・細胞の連鎖','cells','ball','#b9c0e8'],['lap3Boss4','星帝・星座砲列','constellation','beam','#bbabdb'],
 ['lap4Boss1','雷神・雷雲渡り','storm','star','#eed28c'],['lap4Boss2','海神・潮乗り三叉槍','tide','wave','#91d4ce'],['lap4Boss3','冥王・魂の灯籠流し','lantern','shadow','#bca8d7'],
 ['lap5Boss1','信長・三段火縄包囲','rifles','ball','#e8a6a1'],['lap5Boss2','秀吉・黄金扇の大返し','fans','wave','#e8c78a'],['lap5Boss3','家康・葵盾の反撃陣','shield','wave','#aebf91'],['lap5Boss4','義元・輿上の流鏑馬','chariot','arrow','#c7acd8'],['lap5Boss5','謙信・倒立燕返し','flip','wave','#c6c8e6'],
 ['lap5Boss6','信玄・騎兵の風林火山','cavalry','ball','#e0b29c'],['lap5Boss7','政宗・双月の交差砲','twin','wave','#a9bfe1'],['lap5Boss8','幸村・三段飛槍','lance','arrow','#e8aca7'],['lap5Boss9','元就・三矢の挟み撃ち','arrows','arrow','#b4c794'],['lap5Boss10','氏康・城門三重崩し','gates','ball','#d5c59b'],['lap5Boss11','義弘・火口の捨て身駆け','volcano','flame','#dcaaa8'],
 ['lap6Boss1','破砕腕・瓦礫の大跳躍','crusher','ball','#b2bdbd'],['lap6Boss2','兵器工場・回転砲座','factory','ball','#adccc4'],['lap6Boss3','迎撃機・八の字空襲','interceptor','beam','#b4c8dc'],['lap6Boss4','炉心・溶鉱の脈動','furnace','flame','#e9b28b'],['lap6Boss5','ジェット・クルクル闇斬り零式','jet','grenade','#d1b2d9'],
 ['lap7Boss1','闇聖剣・黒き天翔','holy','wave','#bf9bcf'],['lap7Boss2','黒肉球・百裂走破','paws','shadow','#c9a3c1'],['lap7Boss3','黒星魔法・炎旋の大渦','vortex','flame','#cf9bd7'],['lap7Boss4','黒鉄槌・断崖落とし','hammer','ball','#bba6b2'],['lap7Boss5','黒怪盗・カードの迷宮','cards','card','#ac9dc5'],['lap7Boss6','黒桜・裏返る居合い','blackcross','wave','#c19cc7'],['lap7Boss7','黒保安官・交差爆撃','barrage','grenade','#c5a3b1'],['lap7Boss8','黒大剣・闇を割る巨刃','greatsword','wave','#b3a0c5'],['lap7Boss9','６２１・赤い海の共鳴','coral','coral','#f099a2'],
 ['lap8Boss1','センザン流・超高速トゲ玉乱舞','spinball','wave','#d8c69b'],['lap8Boss2','犬鳥・翼の連続急降下','bird','feather','#b6d1de'],['lap8Boss3','雑魚アーミー・キノコ大行進','army','snailSpore','#dca8aa'],['lap8Boss4','スネイル・偽王の召喚回廊','portal','shadow','#c9b2df'],['lap8Boss5','シッヌ・白夜双星連撃','twins','star','#ebc2e8']
];
if(G.tales)entries.push(
 ['lap9Boss1','鬼ヶ島の大だんご祭り','dumplings','candy','#ff9d79'],
 ['lap9Boss2','足柄山・天下の大一番','sumo','rock','#eabe78'],
 ['lap9Boss3','千年の潮騒・真珠の舞','pearls','ball','#8fe1de'],
 ['lap9Boss4','月の舟・竹林渡り','crescent','star','#e8d3ff'],
 ['lap9Boss5','花咲かの奇跡・五弁の桜','sakura','heart','#ffa8cf']);
const groups={roll:['spinball','stag'],leap:['sumo','pounce','bounce','crusher','hammer','lance'],rush:['tide','shield','chariot','paws','volcano'],cross:['crescent','cross','blackcross','flip','twin','holy','greatsword','twins'],flight:['flight','interceptor','jet','bird','orbit'],summon:['bees','cavalry','army','portal'],zones:['sakura','web','gravity','cells','storm','gates','vortex','cards'],volley:['mirrors','heads','crown','scythes','moon','lantern','rifles','fans','arrows','constellation','factory','furnace','barrage','coral','burrow']};
const ringGeo=new T.RingGeometry(.82,1,32);
function category(style){return Object.entries(groups).find(([,list])=>list.includes(style))?.[0]||'volley';}
function clear(e){const s=e._signatureState;if(s?.mark){s.mark.removeFromParent();s.material.dispose();s.geometry?.dispose();}delete e._signatureState;delete e.signaturePose;active.delete(e);}
function limits(){const b=G.stage.bounds(),vr=G.cam.viewRange?.()||[b.xmin,b.xmax];return {a:Math.max(b.xmin+.9,vr[0]+.65),b:Math.min(b.xmax-.9,vr[1]-.65),z0:G.cfg.ZMIN+.45,z1:G.cfg.ZMAX-.45};}
function prepare(e,spec){clear(e);const b=limits(),p=H.target(e)||G.player,cat=category(spec.style),points=[];
 if(cat==='roll'||cat==='flight'){for(let i=0;i<6;i++)points.push({x:i%2?b.a:b.b,z:i%3===0?b.z0:i%3===1?b.z1:0});}
 else if(cat==='cross'||cat==='rush'){for(let i=0;i<4;i++)points.push({x:i%2?b.a:b.b,z:i%2?b.z1:b.z0});}
 else for(let i=0;i<5;i++)points.push({x:G.U.clamp(p.x+(i-2)*(spec.style==='gates'?1.8:1.3),b.a,b.b),z:G.U.clamp(p.z+(i%2?.8:-.8),b.z0,b.z1)});
 if(spec.style==='sakura')points.forEach((q,i)=>{
  const a=i*PI*.4-PI*.5;
  q.x=G.U.clamp(p.x+Math.cos(a)*1.72,b.a,b.b);
  q.z=G.U.clamp(p.z+Math.sin(a)*1.12,b.z0,b.z1);
 });
 if(spec.style==='sakura')points.push({x:p.x,z:p.z});
 const mark=new T.Group(),material=new T.MeshBasicMaterial({color:spec.color,transparent:true,opacity:.5,side:T.DoubleSide,depthWrite:false});mark.name='signature-route-'+e.type;
 for(const point of points){const m=new T.Mesh(ringGeo,material);m.rotation.x=-PI/2;m.position.set(point.x,.035,point.z);m.scale.setScalar(cat==='zones'?.75:.48);mark.add(m);}
 G.scene.add(mark);const s=e._signatureState={spec,cat,b,points,mark,material,start:{x:e.x,z:e.z,y:e.y},aim:{x:p.x,z:p.z},warnings:0};active.add(e);return s;
}
function area(e,x,y,z,r,zr,damage,height=1.5){G.combat.area({owner:e,x,y,z,r,zr,y0:-.15,y1:height,dmg:damage,power:2,dur:3,up:.13,kind:'blunt'});}
function fire(e,s,angle,damage=12,speed=.25,kind=s.spec.shot){const isGrenade=kind==='grenade',p=H.target(e),aimY=s.cat==='flight'&&p?G.U.clamp((p.y+.55-e.y-.85)/Math.max(1,Math.hypot(p.x-e.x,p.z-e.z))*speed,-.22,.16):0;G.combat.shoot({owner:e,kind,x:e.x+Math.cos(angle)*.4,y:e.y+.85,z:e.z+Math.sin(angle)*.4,vx:Math.cos(angle)*speed,vz:Math.sin(angle)*speed,vy:isGrenade?.13:aimY,grav:isGrenade?-.009:0,dmg:damage,r:kind==='beam'?.22:.32,life:isGrenade?95:120,power:2,boom:isGrenade?{r:1.05,dmg:13,power:2,fx:'flame'}:null,color:s.spec.color});}
function particle(e,s,kind='windRibbon'){G.fx?.burst?.(kind,e.x,e.y+.6,e.z,{count:4,color:s.spec.color,scale:.8});}
function execute(e,t,spec){
 // Recovery frames must not rebuild the telegraph cleared at the end of the move.
 if(t>134)return;
 const s=e._signatureState||prepare(e,spec),p=H.target(e)||G.player;if(!p)return;
 const n=spec.seed,cat=s.cat,points=s.points;e.vx=e.vz=0;
 if(t===0){s.mark.visible=true;G.bus.emit('bossSignatureStart',{boss:e,name:spec.name});}
 if(t<12)return;
 if(cat==='roll'||cat==='flight'){
  const speed=cat==='roll'?15:19,i=Math.min(5,Math.floor((t-12)/speed)),u=G.U.clamp((t-12-i*speed)/speed,0,1),a=i?points[i-1]:s.start,b=points[i];
  e.x=G.U.lerp(a.x,b.x,u);e.z=G.U.lerp(a.z,b.z,u);e.y=cat==='roll'?.25+Math.sin(u*PI)*(spec.style==='spinball'?.95:.12):spec.style==='bird'?.25+Math.sin(u*PI)*3.6:1.3+Math.sin(u*PI)*.85;e.vy=0;e.onGround=false;
  e.signaturePose={kind:cat==='roll'?(spec.style==='spinball'?'curl':'ram'):'jet',angle:(t-12)*(cat==='roll'?.67:.35)};
  if(spec.style==='interceptor'){const a=(t-12)*.064;e.x=(s.b.a+s.b.b)/2+Math.sin(a)*(s.b.b-s.b.a)*.46;e.z=Math.sin(a*2)*(s.b.z1-s.b.z0)*.44;}
  if((t-12)%(cat==='roll'?2:6)===0)area(e,e.x,e.y,e.z,.85,.70,cat==='roll'?15:13,1.45);if((t-12)%6===0)particle(e,s);
  if(cat==='flight'&&t%19===0){const a=Math.atan2(p.z-e.z,p.x-e.x);fire(e,s,a,12,.26,spec.style==='flight'?'flame':spec.shot);}
 }else if(cat==='leap'){
  const i=Math.min(2,Math.floor((t-12)/30)),u=((t-12)%30)/30,a=i?points[Math.min(4,i*2-2)]:s.start,b=points[Math.min(4,i*2)];e.x=G.U.lerp(a.x,b.x,u);e.z=G.U.lerp(a.z,b.z,u);e.y=Math.sin(u*PI)*(spec.style==='hammer'?3.2:2.4);e.vy=0;e.onGround=false;
  if(spec.style==='pounce')e.y*=.68;if(spec.style==='bounce')e.y*=1+i*.20;if(spec.style==='crusher'&&i===0)e.y*=1.5;
  if((t-12)%30===27){area(e,b.x,0,b.z,1.2,.95,22,1.3);particle(e,s,'shock');if(spec.style==='lance'||spec.style==='pounce')fire(e,s,Math.atan2(p.z-e.z,p.x-e.x),13,.3);if(spec.style==='bounce'||spec.style==='crusher')for(const a of [-.25,.25])fire(e,s,Math.atan2(p.z-e.z,p.x-e.x)+a,10,.17);}
 }else if(cat==='cross'||cat==='rush'){
  const i=Math.min(3,Math.floor((t-12)/24)),q=((t-12)%24),u=G.U.clamp((q-6)/11,0,1),a=i?points[i-1]:s.start,b=points[i];e.x=G.U.lerp(a.x,b.x,u);e.z=G.U.lerp(a.z,b.z,u);H.face(e,p);
  if(spec.style==='flip')e.signaturePose={kind:'flip',angle:u*PI*2};if(spec.style==='holy'||spec.style==='twins'){e.y=Math.sin(u*PI)*1.65;e.vy=0;}
  if(q>=6&&q<=17&&q%4===0){area(e,e.x,.2,e.z,spec.style==='greatsword'?1.75:1.15,.68,19,2.1);particle(e,s,'slash');}
  if(q===19&&['twin','holy','greatsword','twins','chariot'].includes(spec.style)){const a=Math.atan2(p.z-e.z,p.x-e.x);fire(e,s,a,14,.31);if(spec.style==='twin'||spec.style==='chariot')for(const d of [-.18,.18])fire(e,s,a+d,10,.26);}if(q===20&&spec.style==='volcano')G.elementalFx?.firePillar(e.x,0,e.z,{height:2.8,life:24});
 }else if(cat==='zones'){
  if(spec.style==='web')e.y=1.7+Math.sin(t*.05)*.15;
  for(let i=0;i<points.length;i++)if(t===22+i*17){const q=points[spec.style==='sakura'?i:(i+n)%points.length],fireStyle=['vortex'].includes(spec.style),light=spec.style==='storm';
   if(light)G.elementalFx?.lightning(q.x,0,q.z,{color:spec.color});else if(fireStyle){G.elementalFx?.firePillar(q.x,0,q.z,{height:3.5,life:32});G.elementalFx?.emit('tornado',q.x,0,q.z,{radius:1,life:34});}else G.fx?.burst?.(spec.style==='gates'?'dustRing':'magic',q.x,.2,q.z,{scale:1.2,color:spec.color});
   area(e,q.x,0,q.z,spec.style==='gates'?1.15:.85,.7,18,light?6:fireStyle?3.8:1.2);if(spec.style==='cards')fire(e,s,Math.atan2(p.z-e.z,p.x-e.x)+i*.13,10,.19);}
 }else if(cat==='summon'){
  if(t===18||t===54){const kind=spec.style==='bees'?'beePup':spec.style==='cavalry'?'warCavalry':spec.style==='army'?'snailSporePup':'snailImp',count=G.world.ents.filter(a=>a.signatureSummoner===e&&!a.dead&&!a.removed).length;
   if(count<3&&F.types[kind]){const q=points[(t===18?0:4)],a=H.spawnMinion(kind,q.x,q.z,{y:2,hpMul:.6});if(a)a.signatureSummoner=e;}}
  if(t%23===9)for(const offset of [-.16,0,.16])fire(e,s,Math.atan2(p.z-e.z,p.x-e.x)+offset,11,.23);
 }else{
  const interval=spec.style==='rifles'?19:spec.style==='factory'?11:22,shotAt=t-18;
  if(shotAt>=0&&shotAt%interval===0){const burst=Math.floor(shotAt/interval),aim=Math.atan2(p.z-e.z,p.x-e.x),count=spec.style==='heads'||spec.style==='arrows'?3:spec.style==='coral'?8:3+n%3;
   for(let i=0;i<count;i++){const ring=['crown','furnace','coral','lantern'].includes(spec.style),spread=spec.style==='fans'?.27:.13+(n%3)*.035,angle=ring?i*PI*2/count+burst*.24:aim+(i-(count-1)/2)*spread+(burst%2?.07:-.07);fire(e,s,angle,11+n%4,.20+(burst%3)*.035);}
   particle(e,s,'magic');}
  if(spec.style==='burrow'){e.signaturePose={kind:'burrow',angle:0};if(t===46){e.x=points[4].x;e.z=points[4].z;particle(e,s,'dustRing');}if(t===53)area(e,e.x,0,e.z,1.2,.9,19,2.3);}
 }
 if(spec.style==='dumplings'&&t===51)for(const a of [-.34,0,.34])fire(e,s,Math.atan2(p.z-e.z,p.x-e.x)+a,13,.28,'star');
 if(spec.style==='sumo'&&(t-12)%30===27&&t<103)for(const a of [0,PI])fire(e,s,a,14,.21,'rock');
 if(spec.style==='pearls'&&t<109&&t%26===0)for(let d=0;d<6;d++)fire(e,s,t*.009+PI*d/3,12,.14);
 if(spec.style==='crescent'&&t<108&&(t-12)%24===18)fire(e,s,Math.atan2(p.z-e.z,p.x-e.x),15,.26);
 if(spec.style==='sakura'&&t===107)G.fx?.burst?.('hearts',s.aim.x,.45,s.aim.z,{count:16,scale:1.2});
 if(t>=120){const u=G.U.clamp((t-120)/15,0,1);e.y*=1-u;e.vy=0;if(t===134){e.y=0;e.onGround=true;clear(e);}}
}
const catalog=new Map();entries.forEach(([type,name,style,shot,color],seed)=>{const spec={type,name,style,shot,color,seed},m={id:type+'Signature',name,signature:true,signatureStyle:style,pose:['roll','flight'].includes(category(style))?'spin':category(style)==='zones'||category(style)==='volley'||category(style)==='summon'?'cast':category(style)==='leap'?'slam':'rush',anim:category(style)==='volley'?'special':'attack',windup:44+(seed%3)*4,len:136,recover:40,hits:[],onEnd:clear,fn:(e,t)=>execute(e,t,spec)};catalog.set(type,{spec,move:m});if(F.types[type])F.types[type].signatureMove=m;});
for(const {spec,move}of catalog.values()){const cat=category(spec.style),times=cat==='leap'?[39,69,99]:cat==='cross'||cat==='rush'?[22,46,70,94]:cat==='summon'?[18,54]:cat==='zones'?[22,39,56,73,90]:cat==='roll'?[18,33,48,63,78,93]:cat==='flight'?[19,38,57,76,95,114]:Array.from({length:5},(_,i)=>18+i*(spec.style==='rifles'?19:spec.style==='factory'?11:22));move.motion=times.map(at=>({at,kind:cat==='summon'?'call':cat==='zones'?'zone':cat==='flight'||cat==='volley'?'shot':'hit'}));if(cat==='summon')move.pose='summon';}
const spawn=F.spawn,tick=F.tick;F.spawn=function(type,...args){const e=spawn.call(this,type,...args);if(e&&catalog.has(type))e.signatureNext=G.time.tick+200+(catalog.get(type).spec.seed%4)*24;return e;};
F.tick=function(e){const entry=catalog.get(e.type),idle=!e.dead&&!e.grabbedBy&&!e._arrival&&!e._frenzyShift&&!e.pending&&!e.atk&&['idle','move'].includes(e.state);
 if(entry&&idle&&e.entered&&e.cool<=0&&G.time.tick>=(e._bossRecoveryUntil||0)&&G.time.tick>=(e.signatureNext??G.time.tick+1)){
  const p=H.target(e);if(p&&p.y<1.8){prepare(e,entry.spec);H.attack(e,entry.move,entry.move.windup);e.signatureNext=G.time.tick+(G.game?.diff?.frenzy?430:560);}}
 const out=tick.call(this,e);if(e._signatureState&&e.pending?.def!==entry?.move&&e.atk?.def!==entry?.move)clear(e);return out;};
G.bus.on('alert',({ent})=>{const entry=catalog.get(ent?.type);if(entry&&ent.pending?.def===entry.move&&!ent._signatureState)prepare(ent,entry.spec);});
G.bus.on('bossFrenzyStart',({boss})=>clear(boss));G.bus.on('scene',()=>{for(const e of [...active])clear(e);});
G.bossSignatures={catalog,start(e){const q=catalog.get(e.type);if(!q)return false;prepare(e,q.spec);H.attack(e,q.move,q.move.windup);return true;},clear,active};
})();

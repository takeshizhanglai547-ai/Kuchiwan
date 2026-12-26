'use strict';
let time=0,paused=false,mode='',infoTime=0,angle=0,tilt=.54,started=false,zoom=0,hitStop=0,shake=0,dashHeld=false,dashGrace=0,queued=null,lastDir='',combo=0,comboTime=0,serial=0,comboMax=0,sprint=0,autoFace=0;
const p={x:startCamp.x,z:startCamp.z+8,y:floorAt(startCamp.x,startCamp.z+8),dir:-1.2,vy:0,grounded:true,speed:0,hp:0,counter:0,power:30,mp:100,inv:0,cool:0,chain:0,combo:0,act:null,roll:0,ex:0,ez:0};
let hero,camY=p.y,playerShadow=shadow(.78);
const faces=heroes.map(id=>G.heroes.portrait(id,{size:144}));
const tiers=['ふつう','上質','レア','伝説'],slots=['牙','お守り','くつ'],prefix=['若葉','月光','流星','夕焼け','白雪','虹色'],extras=['会心率','魔力回復','奥義回収','HP吸収','必殺短縮','追加攻撃'],hues=['#795640','#167458','#4450b9','#ac5200'];
function worn(i){return data.bag.find(a=>a.id===data.load[i])}
function stat(i){const a=worn(i);return a?a.value+a.level*(i===1?4:1):0}
function effect(k){return data.load.reduce((s,id)=>{let a=data.bag.find(f=>f.id===id);return s+(a?.affix===k?(a.rank+1):0)},0)}
function maxHP(){return roles[data.hero][2]+stat(1)}
function atk(){return roles[data.hero][3]+stat(0)+effect(5)*1.5}
function speed(){return roles[data.hero][4]*(1+stat(2)*.01)}
function equip(i){
 const k=hero?p.hp/maxHP():1;
 if(hero){heroAction.finish();hero.dispose()}data.hero=i;hero=G.heroes.build(heroes[i]);scene.add(hero.root);p.hp=Math.max(1,Math.round(k*maxHP()));
 $('photo').src=faces[i];$('who').textContent=names[i];p.act=null;p.chain=0;queued=null;
}
function wear(a){
 const prev=maxHP();data.load[a.slot]=a.id;
 p.hp=clamp(p.hp+maxHP()-prev,1,maxHP());save()
}
function titleOf(a){return prefix[a.affix]+'の'+slots[a.slot]+(a.level?' +'+a.level:'')}
function itemStat(a){return ['攻撃','体力','速さ'][a.slot]+' +'+(a.value+a.level*(a.slot===1?4:1))+(a.slot===2?'%':'')}
function reward(big){
 const u=Math.random(),rank=big?(u<.25+stage*.04?3:2):u<.035?3:u<.18?2:u<.47?1:0;
 const slot=Math.floor(Math.random()*3),value=(1+rank+Math.floor((stage+data.loop*3)/2)+Math.floor(Math.random()*2))*[1,5,2][slot];
 const a={id:data.next++,slot,rank,value,affix:Math.floor(Math.random()*6),level:0};
 const prev=worn(slot);
 data.bag.push(a);let best=!prev||data.auto&&value>stat(slot);
 if(best)wear(a);
 if(data.bag.length>32){
  const worst=data.bag.filter(f=>!data.load.includes(f.id)&&f.id!==a.id).sort((a,b)=>(a.rank+a.level)-(b.rank+b.level))[0];
  data.bag.splice(data.bag.indexOf(worst),1);data.coins+=2+worst.rank
 }
 $('result').textContent=(best?'装備！ ':'入手！ ')+tiers[rank]+'・'+titleOf(a)+'　'+itemStat(a);
 $('result').style.color=hues[rank];$('result').classList.add('on');clearTimeout(reward.timer);reward.timer=setTimeout(()=>$('result').classList.remove('on'),2400);save();
 return a
}
function pickDrop(d){
 impact.token(d);
 data.coins+=d.big?25:3+stage;
 p.hp=Math.min(maxHP(),p.hp+(d.big?20:data.soft?6:2));p.mp=Math.min(100,p.mp+9);
 if(d.rare)d.item=reward(d.big);if(d.big)bossPrize=d.item;
 sound('pop');burst(d.x,d.y,d.z,0xffd13b,6);scene.remove(d.o);save()
}
function treasure(e){
 const rare=e.big||Math.random()<.57||data.kills===1;
 let o=rare?group():gem(e.x,e.z,e.y+.6);
 if(rare){
  mesh(o,'box',0xbc5e37,0,0,0,.59,.37,.42);mesh(o,'box',gold,0,.17,0,.64,.11,.47);
  for(let i of [-1,1])mesh(o,'box',gold,.23*i,0,0,.058,.42,.45);
  mesh(o,'star',0xffe340,0,.47,0,.16)
 }
 o.position.set(e.x,e.y+.4,e.z);drops.push({x:e.x,z:e.z,y:e.y+.4,big:e.big,rare,o,t:0})
}
function collect(dt){
 for(let i=drops.length-1;i>=0;i--){
  const a=drops[i];a.t+=dt;
  if(a.t>.47&&(dist(a,p)<5||a.t>2.5)){a.x=mix(a.x,p.x,clamp(dt*6));a.z=mix(a.z,p.z,clamp(dt*6))}
  a.o.position.set(a.x,floorAt(a.x,a.z)+.55+.14*sin(a.t*6),a.z);a.o.rotation.y=angle+sin(time*2)*.51;
  if(a.t>.33&&dist(a,p)<1.05){pickDrop(a);drops.splice(i,1)}
 }
}
const arrows={'2':'↓','3':'↘','4':'←','6':'→','8':'↑','1':'↙','7':'↖','9':'↗'};
const directions=[],cmdLabel={up:'↑',fwd:'→',down:'↓',dash:'←→',hadou:'↓↘→',dp:'→↓↘',du:'↓↑'};
const cmdOrder=Object.keys(cmdLabel);
const bowTech=[['gwHigh','天弓・対空射'],['gwPierce','疾風・遠矢'],['gwSlide','草原滑り・追い矢'],['gwRush','旋弓・突進駆け'],['gwThunder','サンダーアロー'],['gwSpiral','旋矢・昇天弓'],['gwRain','アローレイン'],['gwFire','紅蓮・火矢散らし'],['gwAirSpiral','旋矢・飛天弓'],['gwAirRain','空中アローレイン']];
function technique(slot,air=false){
 if(data.hero===4){const [id,name]=bowTech[cmdOrder.indexOf(slot)+(air?3:0)];return {id,name,slot}}
 return G.publishedCatalog.rows.find(r=>r.hero===heroes[data.hero]&&r.slot===slot&&r.group===(air?'air-command':'ground'))
}
function remember(){
 const v=vector(),a=v.dir-angle;
 const dir=v.v<.34?'':['6','9','8','7','4','1','2','3'][(Math.round(a*4/PI)+8)%8];
 if(dir!==lastDir&&dir){directions.push({dir,at:performance.now()});if(directions.length>12)directions.shift()}
 lastDir=dir
}
function command(){
 remember();
 const now=performance.now(),hist=directions.filter(k=>now-k.at<730);
 const path=hist.map(k=>k.dir).join(''),fresh=now-(hist.at(-1)?.at??-1e5)<280;
 let s='';
 if(fresh){
  if(/(63?23?6|6323|623|41?21?4|4121|421)$/.test(path))s='dp';
  else if(/(23?6|21?4)$/.test(path))s='hadou';
  else if(/2[13]?[79]?8$/.test(path))s='du';
  else if(/(46|64)$/.test(path))s='dash';
 }
 if(!s&&p.grounded)s=(dashHeld||dashGrace>0)&&vector().v>.2?'dash':({8:'up',6:'fwd',4:'fwd',2:'down'})[lastDir]||'';
 directions.length=0;
 return s
}
function start(action,slot=null,auto=false){
 if(paused||down||won)return;
 const v=vector();
 if(!started){started=true;p.dir=PI/2}
 if(action==='dash'){dashHeld=true;dashGrace=1.08;if(!v.v)sprint=.29;return}
 if(action==='roll'){
  if(p.roll>0||p.act?.action==='ult')return;
  if(v.v>.08)p.dir=v.dir;
  p.act={name:'dodge',t:0,d:.37};p.inv=Math.max(.45,p.inv);p.ex=p.ez=0;p.roll=.58;queued=null;impact.dodge();sound('swish');return
 }
 if(action==='hit'&&slot===null)slot=auto?'':command();
 if(p.act){
  if(!auto)queued={action,slot,until:time+.46};
  return
 }
 if(action==='jump'){
  if(p.grounded){p.vy=stage===3&&platforms.some(b=>dist(p,b)<b.r+.08)?12.5:9.4;p.grounded=false;sound('hop');burst(p.x,p.y+.1,p.z,0xffffff,4)}
  return
 }
 if(action==='special'&&p.cool>0)return toast('あと '+Math.ceil(p.cool)+' 秒',.74);
 if(action==='ult'&&p.power<100)return toast('水色のゲージを ためよう',1.05);
 const i=data.hero,air=!p.grounded,ult=action==='ult',special=action==='special';
 if(air&&slot&&!['hadou','dp','du'].includes(slot))slot='';
 const tech=slot?technique(slot,air):null;
 const cost=i===2&&!ult?(special?46:tech?({up:16,fwd:16,down:18,dash:22,hadou:24,dp:26,du:32})[slot]:0):0;
 if(cost>p.mp){
  toast('魔力が 足りない！ ふつうの攻撃で回復',1.15);
  if(special)return;return start('hit','',true)
 }
 p.mp-=cost;
 const target=aim(i===4?18:i===2||special||slot?13:4.2);
 if(target)p.dir=toward(p,target);else if(v.v>.1)p.dir=v.dir;
 p.chain=p.combo>0?p.chain%(i===4?3:4)+1:1;
 const name=ult?'ult':special?'special':tech?slot==='up'||slot==='dp'?'specialUp':slot==='dash'?'specialDash':'special':air?p.chain%2?'airAtk':'airAtk2':'atk'+p.chain;
 const d=ult?1.04:special?.64:tech?(slot==='fwd'?.42:slot==='up'||slot==='down'?.49:.64)*(i===1?.83:i===3?1.15:1):roles[i][5]+(p.chain===4?.094:0);
 if(ult){p.power=0;p.inv=1.28}
 if(special){p.cool=4.8/(1+.09*effect(4));p.inv=.43}
 if(tech||ult||special)toast(tech?tech.name:roles[i][ult?7:6],.81);
 p.combo=d+.58;p.act={name,action,slot,tech,d,t:0,air,target,hitAt:heroAction.contact(i,action),uid:++serial,fired:0,step:.33};
 if(tech&&['dp','up'].includes(slot)&&!air&&i!==4&&i!==3){p.vy=6.3;p.grounded=false}
 if(tech&&air&&slot==='hadou'&&i===1)p.vy=-9;
 if(tech&&slot==='dash')p.inv=Math.max(p.inv,.32);
 queued=null;sound(tech||special||ult?'wave':'swish')
}
function numberAt(x,y,z,value,c){
 const el=document.createElement('b');el.className='number'+(String(value).endsWith('!')?' critical':'');el.textContent=value;el.style.color=c;
 $('markers').append(el);popups.push({el,x:x+rand(-.3,.3),y,z,life:.76})
}
function hurt(e,amount,style=''){
 if(e.dead||won||down||e.ward>0&&!impact.nice())return;
 const crit=p.counter>0||Math.random()<.07+effect(0)*.037;
 let n=amount*(crit?1.65:1)*(data.hero===1?1+Math.min(combo,24)*.021:1);
 const front=cos(toward(e,p)-e.dir)>.28;
 if(!e.big&&e.kind==='guard'&&front&&!e.stun&&style==='basic'){n*=.39;numberAt(e.x,e.y+1.92,e.z,'ガード','#caffff')}
 if(e.broken)n*=1.36;
 n=Math.max(1,Math.round(n));e.hp-=n;
 if(e.big&&!e.phase&&e.hp<e.max*.5){e.hp=Math.ceil(e.max*.5);transformBoss(e)}
 if(style==='frost')e.freeze=2.4;
 if(!e.big){e.stun=e.kind==='guard'?.065:.145;if(style==='lift')e.v=6.83;
 const a=toward(p,e),k=style==='pull'?-14:style==='heavy'?11:2.2;e.kx=cos(a)*k;e.kz=-sin(a)*k}
 else if(!e.broken&&e.armorTime<=0){
  e.guard+=n*(data.hero===3?1.54:1);
  if(e.guard>=e.max*.42){e.broken=1.25;e.armorTime=5;e.guard=0;e.wind=e.rush=0;e.wait=1.32;numberAt(e.x,e.y+2.85,e.z,'ブレイク！','#fff197')}
 }
 e.flash=.11;combo++;comboMax=Math.max(comboMax,combo);comboTime=2.2;
 p.power=clamp(p.power+(p.act?.action==='ult'?0:3+effect(2)*.39),0,100);
 if(style==='basic')p.mp=Math.min(100,p.mp+9);
 p.hp=Math.min(maxHP(),p.hp+effect(3)*.12);
 numberAt(e.x,e.y+e.s*1.22,e.z,n+(crit?'!':''),crit?'#ffde21':'white');
 impact.strike(e,style,crit);
 if(e.hp<=0){
  e.dead=true;e.bar.remove();rescues.start(e);data.kills++;
  treasure(e);
  if(e.big){
   $('toast').style.opacity=0;infoTime=0;
   won=true;impact.release();music.set('lobby');
   for(const other of enemies)if(alive(other)&&!other.patrol){other.dead=true;other.bar.remove();rescues.start(other)}
   for(const b of bolts.splice(0))scene.remove(b.o);
   for(const a of zones.splice(0))vanishZone(a)
  }
  save()
 }
}
function damage(n){
 if(won||down||impact.nice())return;
 if(p.inv>0){impact.activate();return}
 p.inv=data.soft?1.65:.82;
 const loss=Math.round(n*(1+.22*data.loop)*(data.soft?.51:1)*(data.hero===3?.83:1));p.hp=Math.max(0,p.hp-loss);
 numberAt(p.x,p.y+1.52,p.z,'−'+loss,'#ff8875');combo=0;shake=.17;sound('hit');
 if(data.hero!==3||!p.act)p.act={name:'hurt',t:0,d:.26};p.power=Math.min(100,p.power+10);queued=null;
 if(!p.hp){down=true;delay=0;p.act=null}
}
function slash(r,n,style='heavy',all=true){
 if(data.hero===1||data.hero===4||p.act?.action==='ult')arc();
 wild.hit(p,r,n,all);for(let e of enemies)if(alive(e)&&dist(e,p)<r+e.s*.53&&(all||cos(toward(p,e)-p.dir)>.1))hurt(e,n,style)
}
function shoot(n,count,style,spread=.19,pierce=false){
 for(let i=0;i<count;i++)projectile(p.x,p.z,p.dir+spread*(i-(count-1)*.5),style==='arrow'||style==='electric'?20:15,n,style,false,1.14,pierce)
}
function shower(x,z,n,r,count){
 for(let j=0;j<count;j++){
  const a=j*2.4,d=j===0?0:r*.46;
  zone(x+sin(a)*d,z+cos(a)*d,r,.15+j*.16,'magic',n)
 }
}
function swing(a){
 const i=data.hero,s=a.slot,n=atk(),target=a.target&&!a.target.dead?a.target:aim(15),x=target?.x??p.x+cos(p.dir)*2,z=target?.z??p.z-sin(p.dir)*2;
 if(a.action==='ult'){
  const k=[7.5,6.2,11,6.6,8][i];
  if(i===4||i===2)shower(x,z,n*(i===2?2.7:2.25),k,5);
  else{slash(k,n*(i===1?2.15:5.5),'heavy');boundsFlash(p.x,p.z,k,0xff90d6);if(i===1)a.repeat=4}
  burst(p.x,p.y+1,p.z,0xffcd52,22);return
 }
 if(a.action==='special'){
  if(i===0)shoot(n*2.6,3,'electric',.23,true);
  if(i===1){a.repeat=3;slash(3.36,n*1.33,'lift')}
  if(i===2)shower(x,z,n*2.77,5.8,3);
  if(i===3){slash(4.9,n*3.14,'heavy');boundsFlash(p.x,p.z,5,0xffc34f)}
  if(i===4)shoot(n*2.11,5,'arrow',.125,true);
  return
 }
 if(!s){
  const pow=n*(p.chain===(i===4?3:4)?1.62:1);
  if(i===4)shoot(pow,1,'arrow',0,p.chain===3);
  else if(i===2)shoot(pow,1,'basic');
  else slash(i===3?2.74:2.25,pow,'basic',p.chain===4||a.air);
  return
 }
 if(i===4){
  if(s==='du')shower(x,z,n*1.1,3.1,4);
  else if(s==='dp'){slash(3.1,n*1.7,'lift');shoot(n,3,'arrow')}
  else if(s==='hadou'&&a.air)shoot(n*1.8,5,'fire',.22);
  else if(s==='dash'){slash(2.4,n*2.25);shoot(n,1,'arrow')}
  else shoot(n*({up:1.31,fwd:1.91,down:1.7,hadou:3.45}[s]),s==='up'?3:1,s==='hadou'?'electric':'arrow',.19,s!=='up');
 }else if(i===2){
  if(s==='up')slash(3.56,3.2*n,'lift');
  if(s==='fwd')shower(x,z,n*3.77,2.7,1);
  if(s==='down')zone(x,z,4,.83,'magic',n*5.7);
  if(s==='dash')shoot(n*4.9,1,'electric',0,true);
  if(s==='hadou'){if(a.air)shower(x,z,n*3,3.8,2);else shoot(n*2.15,3,'frost',.15,true)}
  if(s==='dp'){slash(4.1,n*2.3,'lift');shower(x,z,n*2.6,2.55,1)}
  if(s==='du')shower(x,z,n*(a.air?1.48:1.91),4.5,a.air?5:4)
 }else if(i===0){
  if(s==='hadou')shoot(n*(a.air?2.85:2.5),1,'electric',0,true);
  else if(s==='du'&&!a.air)shower(x,z,n*1.16,2.88,3);
  else if(s==='dp'&&a.air){slash(3,n*1.8,'lift');shoot(n*1.64,1,'electric',0,true)}
  else{slash(s==='du'?4.7:s==='dp'?3.26:2.61,n*({up:1.83,fwd:1.64,down:1.41,dash:2.15,dp:2.83,du:2.8}[s]),['up','dp'].includes(s)?'lift':'heavy');if(s==='du')boundsFlash(p.x,p.z,4.7,0x9ce9ff)}
 }else if(i===1){
  if(s==='hadou'&&a.air){slash(3.48,n*3.15);boundsFlash(p.x,p.z,3.48,gold)}
  else if(s==='hadou'||s==='dash'){slash(2.6,n*.98);a.repeat=s==='dash'?2:4}
  else if(s==='du'&&a.air){slash(3.36,n*1.7);a.repeat=1}
  else slash(s==='du'?2:2.85,n*({up:2.3,fwd:1.98,down:2.04,dp:3.37,du:4.8}[s]),['up','dp'].includes(s)?'lift':'heavy')
 }else{
  if(a.air&&(s==='hadou'||s==='du')){slash(s==='du'?5.3:7,n*1.82,'pull');if(s==='du')shower(p.x,p.z,n*1.66,3.1,1)}
  else{
   const r=({up:2.8,fwd:3.2,down:2.3,dash:3.4,hadou:3.3,dp:4,du:5.32})[s];
   slash(r,n*({up:1.46,fwd:1.83,down:1.61,dash:1.18,hadou:2,dp:2.38,du:2.86}[s]),s==='up'?'lift':'heavy');
   if(s==='dash'||s==='dp'&&a.air)a.repeat=1;boundsFlash(p.x,p.z,r,0xffd975)
  }
 }
 burst(p.x,p.y+.68,p.z,region.color,6)
}

function motion(a){
 if(!a?.action)return {};
 const bow=data.hero===4;
 if(!bow&&!a.tech)return {};
 const duration=36,t=duration*heroAction.phase(a);
 const id=a.tech?.id||'gwShot1',act=[12,22];
 const def={genghis:bow,act,dur:duration,rain:a.slot==='du'||a.action==='ult',slide:a.slot==='down',spiral:a.slot==='dp',rush:a.slot==='dash',fire:a.air&&a.slot==='hadou',element:a.slot==='hadou'?'thunder':''};
 return {published:true,type:heroes[data.hero],x:p.x,y:p.y,z:p.z,publishedMotion:{id,t,time:t,def,duration,air:a.air,act,serial:a.uid,chargeTicks:0}}
}
function move(dt){
 const v=vector(),i=data.hero;
 if(keys.has('KeyQ')||keys.has('KeyE'))autoFace=time+2;
 if(keys.has('KeyQ'))angle-=dt*2.54;if(keys.has('KeyE'))angle+=dt*2.54;
 if(v.v>.13&&!started){started=true;p.dir=v.dir}
 for(const k of ['inv','combo','cool','roll'])p[k]=Math.max(0,p[k]-dt);
 p.mp=Math.min(100,p.mp+dt*(5+effect(1)*1.5));
 if(data.soft)p.hp=Math.min(maxHP(),p.hp+dt*2.1);
 if(!p.act){
  if(queued?.until>=time){const q=queued;queued=null;start(q.action,q.slot)}
  else if(held)start('hit','',true)
 }
 let a=p.act;
 const running=dashHeld||dashGrace>0;
 dashGrace-=dt;sprint-=dt;
 let s=speed()*(running?1.92:1)*(sprint>0?1:v.v);
 if(running&&!aim(11))s*=1.57;
 if(stage===2&&p.y<.1){
  s*=running?1.45:.7;
  if(running&&s>1&&stepTime<=0)burst(p.x,.2,p.z,0xbcffff,4)
 }
 if(stage===1&&road(p.x,p.z)<2.42)s*=1.37;
 if(a){
  a.t+=dt;
  if(a.name==='dodge')s=10.4;
  else if(a.name==='hurt')s=-1.8;
  else{
   const k=a.t/a.d,advance=i!==2&&['fwd','dash','down','hadou'].includes(a.slot);
   s=a.air?v.v*speed()*.66:advance?(a.slot==='dash'?10:6.1)*(k<.55?1:0):i===4?v.v*speed()*.57:i===2?0:k<.34?3.8:0;
   if(aim(i===3?1.85:1.4)&&!(a.air||i===4))s=0;
   if(a.action==='ult')s=0;
   if(!a.fired&&k>=a.hitAt){a.fired=true;swing(a);a.step=.46}
   if(a.repeat>0&&k>=a.step){a.repeat--;a.step+=.128;slash(a.action==='ult'?6.2:3.5,atk()*(a.action==='ult'?1.95:1.14),'heavy')}
  }
  if(a.t>=a.d)p.act=null
 }else if(v.v>.02)p.dir=turn(p.dir,v.dir,clamp(dt*28));
 let direction=a&&!a.air&&!(i===4&&a.action==='hit'&&!a.tech)||v.v<.1?p.dir:v.dir;
 let sliding=stage===5&&p.grounded&&hypot(abs(p.x)-4,abs(p.z)-4)<2.21;
 p.ex=mix(p.ex,cos(direction)*s,sliding?dt*4:1);p.ez=mix(p.ez,-sin(direction)*s,sliding?dt*4:1);
 p.x+=p.ex*dt;p.z+=p.ez*dt;p.speed=s;
 collide(p);
 for(const e of enemies)if(!e.dead&&a?.name!=='dodge'&&p.y<e.y+e.s){
  const d=dist(p,e),r=.55*e.s+.29;
  if(d<r&&d>.0001){p.x=e.x+(p.x-e.x)*r/d;p.z=e.z+(p.z-e.z)*r/d}
 }
 bound(p);
 p.vy-=22.5*dt;p.y+=dt*p.vy;
 let y=floorAt(p.x,p.z,p.y);
 if(p.y<y||p.grounded&&p.y<y+.34){
  if(!p.grounded&&p.vy< -4){impact.land();burst(p.x,y+.05,p.z,0xffefbc,6)}
  p.y=y;p.vy=0;p.grounded=true
 }else p.grounded=false;
 if(s>.3&&p.grounded&&(stepTime-=dt)<=0){
  const water=y<.13;sound(water?'splash':'step');stepTime=running?.104:.215;
  if(water)ripple(p.x,y+.06,p.z,.56,0xe5ffff);
  else if(running)burst(p.x,y+.09,p.z,0xfff3a4,3)
 }
 const anim=won?'cheer':down?'dizzy':a?a.name:!p.grounded?p.vy>0?'jump':'fall':s>.2?'run':'idle';
 pose(hero,p.x,p.y,p.z,p.dir,anim,dt,1,{vx:s/92,vy:p.vy/60,animT:a?a.t*60:time*60,animLen:a?a.d*60:0,animHit:a?.hitAt??.33,flashT:p.inv>.5&&sin(time*24)>0?1:0,...motion(a)});
 if(running&&!a&&s>1)hero.n.hips.rotation.z-=.16;
 impact.stance(dt);heroAction.step(a);
 placeShade(playerShadow,p.x,p.z,y);playerShadow.scale.setScalar(.79-.083*(p.y-y))
}
function simulate(dt){
 const enemyDt=impact.step(dt);wild.tick(dt);
 if(!won&&!down){
  move(dt);
  if(!started)for(const e of enemies)if(alive(e)&&e.root.visible)poseFoe(e,0,0);
  if(started){
   clock+=dt;
   if((comboTime-=dt)<=0)combo=0;
   for(const e of enemies)if(!e.dead)think(e,enemyDt);
   if(!won)hazards(dt,enemyDt);
   if(!won&&!down)wild.check();
  }
 }else{
  delay+=dt;heroAction.step(null);
  pose(hero,p.x,p.y,p.z,p.dir,won?'cheer':'dizzy',dt);
  if(won?delay>1.14&&!rescues.live.length:delay>1.14){if(won)finishStage();else retryPanel()}
 }
 collect(dt)
}

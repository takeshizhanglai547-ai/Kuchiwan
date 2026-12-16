'use strict';
const heroes=['inu','shima','nuko','guard8'],names=['イッヌ','シマダックス','ヌコ','ガードワン８号'];
const quests=[
 {x:-21,z:5,name:'さくらの花畑',who:1,task:'もやもやを はらう',intro:'お花が まっくろな 雲につつまれたよ。\nピンクの「こうげき」で ３つの雲を ふきとばして！',thanks:'ほら、花びらの中に 小さな子がいた！\nいっしょに お花のかんむりを 作ろうね。'},
 {x:22,z:5,name:'ほたるの川辺',who:2,task:'ほたるを あつめる',intro:'小さな ほたるが まいごなの。\n川の東がわの 青い光に 近づいて、３びき いっしょに ここへ もどってきてね。',thanks:'ひとりぼっちの夜は こわいよね。\nみんなで となりにいたら、もう あったかいね。'},
 {x:-16,z:-16,name:'そよかぜの丘',who:3,task:'あかりを ともす',intro:'丘にのぼる まるい石を 見つけた？\nジャンプで 石にのって、３つの お星さまに あかりを ともそう。',thanks:'ぴょん、ぴょん、できたね！\nゆっくりで いいんだ。ぼくも キミと いっしょに のぼれたよ。'}
];
const key='inu3D.hoshishizuku.v1';
let data={done:[false,false,false],flies:0,lamps:0,clouds:0,stars:[],met:[],win:false,hero:0,quiet:false,soft:false,savePos:[0,22]};
try{let d=JSON.parse(localStorage.getItem(key));if(d&&d.done?.length===3)Object.assign(data,d)}catch{}
let saved=true;
function save(){try{localStorage.setItem(key,JSON.stringify(data))}catch{saved=false}}
const sum=()=>data.done.filter(Boolean).length,bits=n=>(n&1)+((n>>1)&1)+((n>>2)&1),progress=i=>bits(data[['clouds','flies','lamps'][i]]);
let time=0,paused=false,mode='',mark=-1,infoTime=0,angle=0,tilt=.36,camY=0,away=0,started=false,zoom=0,hitStop=0,shake=0,interact=null,lastArea='',autoTime=0;
let [sx,sz]=data.savePos;
const p={x:sx,z:sz,y:floorAt(sx,sz),dir:-1.18,vy:0,grounded:true,speed:0,hp:6,power:40,inv:0,cool:0,chain:0,combo:0,act:null,queue:0,air:0};
let hero,playerShadow=shadow(.78);
const faces=heroes.map(id=>G.heroes.portrait(id,{size:160}));
function equip(i){
 if(hero)hero.dispose();data.hero=i;hero=G.heroes.build(heroes[i]);scene.add(hero.root);
 $('photo').src=faces[i];$('who').textContent=names[i];p.act=null;p.chain=0;
}
equip(data.hero);
function pose(rig,x,y,z,dir,anim,dt,s=1,extra={}){
 rig.root.position.set(x,y,z);rig.root.rotation.y=dir;rig.root.scale.setScalar(s);
 rig.update({anim,animT:time*60,face:1,...extra},dt);
 if(rig.heroId==='inu'&&anim==='idle'){rig.n.armR.rotation.y-=1.07;rig.n.armR.rotation.x-=.25;}
 rig.n.yaw.rotation.y=0;rig.n.neck.rotation.y+=.22+.28*rig.st.aim;
}
const icon=(body,view=32)=>'<svg viewBox="0 0 '+view+' '+view+'" fill="currentColor" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">'+body+'</svg>';
const paw='<ellipse cx="5" cy="14" rx="3.3" ry="4.5" transform="rotate(-23 5 14)"/><ellipse cx="12" cy="7.5" rx="3.45" ry="4.75"/><ellipse cx="21" cy="7.5" rx="3.45" ry="4.75"/><ellipse cx="28" cy="14" rx="3.2" ry="4.5" transform="rotate(23 28 14)"/><path d="M6 24 Q16 4 27 24 Q30 32 19 29 Q16 28 12 29 Q1 32 6 24"/>';
const star='<path d="M14 3Q16 -1 18 3L22 10 30 12Q33 13 30 16L25 21 26 29Q26 32 23 30L16 27 9 30Q6 32 6 28L7 21 2 16Q-1 12 3 12L10 10Z"/>';
const goldIcon=icon('<g fill="#ffca27" stroke="#a85b1a" stroke-width="2">'+star+'</g><path fill="#fff7ae" d="M16 5 13 15 6 14 12 12Z"/><path stroke="#8e431d" stroke-width="2.5" d="M13 16v3M19 16v3"/>');
const heart=c=>icon('<path stroke="#973a36" stroke-width="2" fill="'+c+'" d="M16 29C11 26 1 18 1 10 1 1 12 0 16 7 21 0 31 1 31 10 31 18 21 26 16 29Z"/><path fill="none" stroke="#ffebe0" stroke-width="3" d="M6 12q0 -5 4 -5"/>');
const icons={
 hit:paw,jump:'<path d="M1 16 16 2 31 16H22V26H10V16Z"/><rect x="10" y="28" width="12" height="3" rx="1"/>',
 roll:'<path d="M27 16a11 11 0 1 1-7-10" fill="none" stroke="white" stroke-width="4"/><path d="M30 1 30 13 18 11Z"/><circle cx="16" cy="16" r="4"/>',
 special:'<path d="M14 1 Q15 13 27 15 Q15 16 14 31 Q12 17 1 15 Q12 13 14 1M26 1 28 6 32 8 28 10 26 15 24 10 20 8 24 6Z"/>',
 ult:'<path d="M2 8 10 14 16 4 22 14 30 8 27 25H5Z"/><path stroke="white" stroke-width="3" d="M6 29H26"/><circle cx="2" cy="7" r="2"/><circle cx="16" cy="4" r="2"/><circle cx="30" cy="7" r="2"/>'
};
$('menu').innerHTML=icon('<path stroke="currentColor" stroke-width="4.5" d="M4 7h24M4 16h24M4 25h24"/>');
function soundUI(){$('sound').innerHTML=icon('<path d="M2 11H9L17 4V28L9 21H2Z"/><path fill="none" stroke="currentColor" stroke-width="3" d="'+(data.quiet?'M21 12l9 9m0-9-9 9':'M22 10q6 6 0 12M26 6q10 10 0 20')+'"/>')}
soundUI();$('star').innerHTML=goldIcon;$('purse').firstElementChild.innerHTML=goldIcon;
$('knob').innerHTML=icon(paw);
$('joystick').insertAdjacentHTML('afterbegin',icon([0,90,180,270].map(a=>'<path transform="rotate('+a+' 50 50)" fill="#fffde8" d="M43 15 50 6 57 15Z"/>').join(''),100));
const spec=[
 ['hit','こうげき',1,0,.13,'#ff8f9c','#f23c61'],
 ['jump','ジャンプ',.78,1.1,0,'#74dfff','#169df3'],
 ['roll','よける',.66,1.32,.9,'#78e9b3','#14b98c'],
 ['special','ひっさつ',.77,.22,1.29,'#ffdb52','#ff931c'],
 ['ult','おうぎ',.62,1.08,1.75,'#e298ff','#9c55eb']
];
for(const [id,label,s,x,y,a,b] of spec){
 const el=document.createElement('button');el.id=id;el.className='skill';el.style.cssText='--s:'+s+';--x:'+x+';--y:'+y+';--c:'+a+';--d:'+b;
 el.innerHTML=icon('<g fill="white">'+icons[id]+'</g>')+'<span>'+label+'</span><em></em>';$('buttons').append(el)
}
let audioCtx,noise;
function unlock(){
 if(!(window.AudioContext||window.webkitAudioContext))return;
 if(!audioCtx){audioCtx=new (window.AudioContext||window.webkitAudioContext)();noise=audioCtx.createBuffer(1,audioCtx.sampleRate*.7,audioCtx.sampleRate);
 const a=noise.getChannelData(0);for(let j=0;j<a.length;j++)a[j]=Math.random()*2-1}
 if(audioCtx.state==='suspended'||audioCtx.state==='interrupted')audioCtx.resume().catch(()=>{})
}
// Short filtered noise bursts for rustles, steps, splashes and impacts.
function sound(type){
 if(!audioCtx||data.quiet)return;
 const [from,to,d,v,q]=({swish:[3800,380,.22,.18,1],hit:[580,68,.16,.44,.6],pop:[620,2800,.13,.16,6],hop:[340,1530,.19,.13,4],step:[640,120,.064,.09,.6],wave:[390,3300,.5,.19,1],splash:[3400,920,.18,.085,.8]})[type];
 let src=audioCtx.createBufferSource(),filter=audioCtx.createBiquadFilter(),g=audioCtx.createGain(),t=audioCtx.currentTime;
 src.buffer=noise;filter.type='bandpass';filter.Q.value=q;filter.frequency.setValueAtTime(from,t);filter.frequency.exponentialRampToValueAtTime(to,t+d);
 g.gain.setValueAtTime(v,t);g.gain.exponentialRampToValueAtTime(.001,t+d);src.connect(filter).connect(g).connect(audioCtx.destination);src.start();src.stop(t+d)
}
function toast(msg,t=2){$('toast').textContent=msg;$('toast').style.opacity=1;infoTime=t}
const tags=[];
function tag(text){let a=document.createElement('div');a.className='tag';a.textContent=text;$('markers').append(a);tags.push(a);return a}
const npcs=quests.map((q,i)=>{let rig=G.heroes.build(heroes[q.who]);scene.add(rig.root);let s=shadow(.7);let y=floorAt(q.x,q.z);placeShade(s,q.x,q.z,y);
 return {...q,rig,s,y,tag:tag(names[q.who])}});
const host={x:1.97,z:14.35,rig:G.heroes.build('watch'),tag:tag('！ ワッチ'),s:shadow(.7)};
host.y=floorAt(host.x,host.z);scene.add(host.rig.root);placeShade(host.s,host.x,host.z,host.y);
const trail=[[.57,18.4],[.5,15.8],[0,12.9],[-4,9.8],[-8,9],[-12,6.8],[-16,5.5],[-21.6,1.6],[-25,-4],[-22,-11],[-18,-15],[-10,-18],[0,-17],[5,-16],[11,-12],[18,-11],[23,-7],[24,0],[21,7],[16,8],[12,8],[8,8],[4,8],[-2.55,6.7],[-6,-1],[-9,-6],[1,-8],[-1,-2],[0,27],[0,31]];
function gem(x,z,y,c=0xffbc14,shape='star'){
 const root=group();mesh(root,shape,c,0,0,0,.276);mesh(root,shape,0xffec62,0,0,.05,.222);
 for(let i of [-1,1])mesh(root,'small',0x70331f,.052*i,0,.106,.016,.043,.014);
 root.position.set(x,y,z);return root
}
const stars=trail.map(([x,z],i)=>({x,z,y:floorAt(x,z)+.67,o:data.stars.includes(i)?null:gem(x,z,0)}));
const lamps=platforms.map((a,i)=>({...a,o:gem(a.x,a.z,a.y+.52,0xffb324),ring:mesh(scene,'ring',0xffdc47,a.x,a.y+.06,a.z,.94)}));
for(let l of lamps)l.ring.rotation.x=-PI/2;
const flies=[[19.75,11.5],[18,-3],[28,3]].map(([x,z])=>{
 const o=group();mesh(o,'s',0x32eafd,0,0,0,.23);
 for(let i of [-1,1]){mesh(o,'s',0xe3fdff,.22*i,.16,0,.107,.19,.087,-.73*i);mesh(o,'s',0x353349,.08*i,0,.21,.028,.047,.023)}
 mesh(o,'spark',0xfff480,0,.55,0,.13);o.position.set(x,ground(x,z)+.9,z);return {x,z,o}
});
function mochi(x,z,boss=false,id=0){
 const o=group(),body=group(o),s=boss?2.35:1,c=boss?0x7853ae:0x9270c8;
 mesh(body,'s',c,0,.57,0,.69,.62,.61);
 for(let k=0;k<8;k++){let a=k*TAU/8;mesh(body,'s',c,.5*sin(a),.39,.45*cos(a),.27,.28,.24)}
 for(let i of [-1,1]){
  mesh(body,'s',0x392847,i*.233,.68,.562,.074,.104,.054);
  mesh(body,'s',0xffffff,i*.221,.711,.61,.022);
  mesh(body,'s',0xff97b7,i*.374,.535,.52,.096,.05,.036);
  mesh(body,'s',0x50347d,i*.21,.846,.517,.135,.033,.037,i*.34)
 }
 mesh(body,'s',0x483259,0,.539,.618,.064,.049,.033);
 if(boss){mesh(body,'pole',gold,0,1.19,0,.32,.19,.32);for(let i=-1;i<=1;i++)mesh(body,'cone',gold,i*.225,1.37,.09,.14,.3,.113,-i*.35)}
 else{mesh(body,'s',leaf,.115,1.21,0,.216,.092,.103,.56);mesh(body,'s',0x8ddd4f,-.088,1.205,0,.16,.088,.088,-.62)}
 o.scale.setScalar(s);const warn=mesh(scene,'ring',0xff5138,x,0,z,1);warn.rotation.x=-PI/2;warn.visible=false;
 const e={x,z,ox:x,oz:z,y:floorAt(x,z),o,body,boss,id,s,shadow:shadow(s),hp:boss?32:4,wait:1,wind:0,flash:0,stun:0,warn,dir:0,phase:0,dead:boss?data.win:!!(data.clouds&(1<<id))};
 return e
}
const enemies=[mochi(-18,3),mochi(-23,7,false,1),mochi(-19,8,false,2),mochi(0,-20,true)];
const boss=enemies[3];
const particles=[],shots=[],swings=[];
function burst(x,y,z,c=0xffe039,n=12){
 for(let i=0;i<n;i++){
  let o=mesh(scene,i%3?'small':'spark',i%2?c:0xfffcc4,x,y,z,.1),a=rand(0,TAU),v=rand(.9,3);
  particles.push({o,vx:v*sin(a),vz:v*cos(a),vy:rand(1.5,4),life:rand(.35,.68)})
 }
}
function ripple(x,y,z,r,c,d=.36){
 let o=mesh(scene,'ring',c,x,y,z,.2);o.rotation.x=-PI/2;swings.push({o,r,d,t:0})
}
function arc(){impact.ribbon()}
function updateFX(dt){
 for(let i=particles.length-1;i>=0;i--){
  const a=particles[i];a.life-=dt;a.vy-=10*dt;a.o.position.x+=a.vx*dt;a.o.position.z+=a.vz*dt;a.o.position.y+=a.vy*dt;a.o.scale.setScalar(Math.max(0,a.life*.24));a.o.rotation.y=angle;a.o.rotation.z+=dt*4;
  if(a.life<0){scene.remove(a.o);particles.splice(i,1)}
 }
 for(let i=swings.length-1;i>=0;i--){
  let a=swings[i],k=clamp((a.t+=dt)/a.d);a.o.scale.setScalar(a.r*(.4+.6*Math.sin(k*PI/2)));
  if(a.pivot){a.o.material.opacity=1-k*k;a.o.rotation.y=(k-.43)*(a.reverse?-1:1)*1.92}else a.o.scale.z=.18;
  if(k>=1){scene.remove(a.pivot||a.o);if(a.pivot){a.o.geometry.dispose();a.o.material.dispose()}swings.splice(i,1)}
 }
}
const keys=new Set(),stick={id:null,x:0,z:0},drag={id:null};
let held=false,stepTime=0,boost=0,joyRadius=1;
function clearInput(){
 keys.clear();stick.id=drag.id=null;stick.x=stick.z=0;held=false;p.queue=0;
 $('knob').style.transform='';$('joystick').style.left=$('joystick').style.top='';document.querySelectorAll('.down').forEach(e=>e.classList.remove('down'))
}
function vector(){
 let x=stick.x+Number(keys.has('KeyD')||keys.has('ArrowRight'))-Number(keys.has('KeyA')||keys.has('ArrowLeft'));
 let z=stick.z+Number(keys.has('KeyS')||keys.has('ArrowDown'))-Number(keys.has('KeyW')||keys.has('ArrowUp')),l=hypot(x,z);
 return {dir:heading(x*cos(angle)+z*sin(angle),-x*sin(angle)+z*cos(angle)),v:clamp(l)}
}
// Direction is the rotation that carries the rig's local +X axis to the travel vector.
function heading(dx,dz){return atan2(-dz,dx)}
function toward(a,b){return heading(b.x-a.x,b.z-a.z)}
function turn(a,b,k){return a+atan2(sin(b-a),cos(b-a))*k}
function visibleFoe(e){return !e.dead&&(!e.boss||sum()===3)}
function aim(max){
 return enemies.filter(e=>visibleFoe(e)&&dist(e,p)<max).sort((a,b)=>dist(a,p)-dist(b,p))[0]
}
function start(action){
 if(paused)return;
 let v=vector();started=true;
 if(action==='jump'){
  if(p.grounded&&!p.act){p.vy=8.9;p.grounded=false;
   p.landOn=platforms.filter((b,i)=>!(data.lamps&(1<<i))&&dist(p,b)<3.65&&dist(p,b)>1.17&&b.y<p.y+2.55&&(v.v<.13||cos(v.dir-toward(p,b))>.12)).sort((a,b)=>dist(p,a)-dist(p,b))[0];
   if(p.landOn){p.vy=Math.sqrt(42*Math.max(2.04,p.landOn.y-p.y+.68));p.dir=toward(p,p.landOn)}
   sound('hop');burst(p.x,p.y+.1,p.z,0xffffff,4)}
  return
 }
 if(action==='roll'){
  if(p.act?.name==='dodge')return;
  if(v.v>.08)p.dir=v.dir;
  p.act={name:'dodge',t:0,d:.38};p.inv=.46;p.queue=0;impact.dodge(true);sound('swish');return
 }
 if(p.act){if(action==='hit')p.queue=.35;return}
 if(action==='special'&&p.cool>0)return toast('あと '+Math.ceil(p.cool)+' びょうで つかえるよ',1);
 if(action==='ult'&&p.power<100)return toast('星をひろって 水色のゲージを ためよう');
 const e=aim(action==='special'||data.hero===2?10:3.7);
 if(e)p.dir=toward(p,e);else if(v.v>.1)p.dir=v.dir;
 let name,d;
 if(action==='special'){name=data.hero===1?'specialDash':data.hero===3?'specialUp':'special';p.cool=5;d=.62;p.inv=.63;toast(G.heroes.get(heroes[data.hero]).specials.n,1.1)}
 else if(action==='ult'){name='ult';d=1.1;p.power=data.stars.length===trail.length?100:0;p.inv=1.3;toast(G.heroes.get(heroes[data.hero]).ultName,1.2)}
 else{
  p.chain=p.combo>0?p.chain%4+1:1;name=p.grounded?'atk'+p.chain:p.chain%2?'airAtk':'airAtk2';
  d=[.32,.27,.395,.46][data.hero]+(p.chain===4?.15:0);p.combo=d+.48
 }
 p.act={name,d,t:0,action};p.queue=0;sound(action==='hit'?'swish':'wave')
}
function hurt(e,n){
 if(!visibleFoe(e))return;
 if(impact.nice())n=Math.ceil(n*1.65);e.hp-=n;e.flash=.13;e.stun=e.boss?0:.25;p.power=clamp(p.power+9,0,100);impact.strike(e,n>=4?'heavy':'basic',impact.nice());
 if(e.hp<=0){
  e.dead=true;e.warn.visible=false;rescues.start(e,true);
  if(!e.boss){
   data.clouds|=1<<e.id;save();toast(data.clouds===7?'お花が さいたよ！ シマに はなそう':'お花が さいたよ　'+progress(0)+' / 3')
  }else{
   data.win=true;mark=-1;save();impact.release();pendingThanks=true
  }
 }
}
function damage(){
 if(impact.nice())return;
 if(p.inv>0){impact.activate();return}
 p.inv=data.soft?3:1.5;p.hp--;p.power=Math.min(100,p.power+13);shake=.23;sound('hit');p.act={name:'hurt',t:0,d:.3};p.queue=0;
 if(!p.hp){
  home(0,22);p.hp=6;p.inv=4;p.power=100;toast('ちょっと ひとやすみ。ハートも おうぎも まんたん！',3)
 }
}
function swing(a){
 const special=a.action==='special',ult=a.action==='ult',ranged=data.hero===2||special&&data.hero===0;
 if(ult||special){ripple(p.x,p.y+.33,p.z,ult?7:4.3,ult?0xffc8fa:0xfff99d,.5);burst(p.x,p.y+.66,p.z,0x54ebff,18);shake=.14}
 if(ranged&&!ult){
  const o=mesh(scene,'star',special?0x89fcff:0xffe535,p.x,p.y+.74,p.z,special?.58:.28);
  shots.push({o,x:p.x,z:p.z,dir:p.dir,life:.92,n:special?6:2,hit:new Set()});return
 }
 arc();
 for(let e of enemies)if(visibleFoe(e)&&dist(p,e)<(ult?7:special?4.4:1.8)+e.s*.61&&(ult||special||cos(toward(p,e)-p.dir)>-.18)){
  hurt(e,ult?11:special?6:p.chain===4?4:data.hero===3?3:2)
 }
}
function battle(playerDt,dt){
 for(let j=shots.length-1;j>=0;j--){
  const dt=playerDt,a=shots[j];a.life-=dt;a.x+=cos(a.dir)*dt*14;a.z-=sin(a.dir)*dt*14;
  a.o.position.set(a.x,floorAt(a.x,a.z)+.86,a.z);a.o.rotation.z+=dt*9;a.o.rotation.y=angle;
  for(let e of enemies)if(visibleFoe(e)&&!a.hit.has(e)&&dist(a,e)<.48+e.s*.68){a.hit.add(e);hurt(e,a.n)}
  if(a.life<0){scene.remove(a.o);shots.splice(j,1)}
 }
 for(let e of enemies){
  const d=dist(e,p);e.warn.visible=false;e.o.visible=e.shadow.visible=visibleFoe(e)&&d<32;
  if(!e.o.visible)continue;
  e.wait-=dt;e.flash-=playerDt;e.stun-=dt;
  const r=e.boss?(e.hp<17?4.7:3.9):1.96;
  if(e.wind>0){
   e.wind-=dt;e.warn.visible=true;e.warn.position.set(e.x,e.y+.16,e.z);e.warn.scale.set(r,r,.22);
   if(e.wind<=0){
    ripple(e.x,e.y+.28,e.z,r,0xff9b51);if(d<r&&p.y-floorAt(p.x,p.z)<.78)damage();
    e.wait=(e.boss?1.45:2.1)*(data.soft?1.55:1);e.phase++
   }
  }else if(e.stun<=0){
   const chase=d<(e.boss?11:6.8)&&hypot(p.x-e.ox,p.z-e.oz)<(e.boss?13:9);
   let a=chase?toward(e,p):toward(e,{x:e.ox,z:e.oz});
   if(chase&&d<r*.81&&e.wait<=0)e.wind=(e.boss?1.17:.89)*(data.soft?1.35:1);
   else if(chase?d>r*.54:hypot(e.x-e.ox,e.z-e.oz)>.12){
    let v=dt*(e.boss?(e.hp<17?2.05:1.53):1.23);e.x+=cos(a)*v;e.z-=sin(a)*v
   }
   e.dir=turn(e.dir,a,clamp(dt*8))
  }
  if(e.kx||e.kz){
   e.x+=e.kx*dt;e.z+=e.kz*dt;
   e.kx*=Math.pow(.87,dt*60);e.kz*=Math.pow(.87,dt*60)
  }
  e.y=floorAt(e.x,e.z);e.o.position.set(e.x,e.y+.085*abs(sin(impact.enemyTime*3+e.id)),e.z);e.o.rotation.y=e.dir+PI/2;
  e.body.scale.set(e.flash>0?1.16:1,e.flash>0?.69:e.wind>0?.74+.08*sin(impact.enemyTime*24):1+.055*sin(impact.enemyTime*6),1);e.body.rotation.z=e.flash>0?.27:0;placeShade(e.shadow,e.x,e.z,e.y)
 }
}
function move(dt){
 if(keys.has('KeyQ'))angle-=dt*2;if(keys.has('KeyE'))angle+=dt*2;
 let v=vector(),s=v.v*5.55*[1,1.1,.99,.92][data.hero],a=p.act;
 for(const k of ['inv','combo','queue','cool'])p[k]=Math.max(0,p[k]-dt);
 if(!a&&(p.queue>0||held)){start('hit');a=p.act}
 if(a){
  a.t+=dt;
  if(a.name==='dodge')s=9.7;
  else if(a.name==='hurt')s=-2;
  else{
   s=(!p.grounded?s*.7:a.action==='hit'&&data.hero!==2&&a.t<a.d*.38?2.7:0);
   if(!a.fired&&a.t>=a.d*.35){a.fired=true;swing(a)}
  }
  if(a.t>=a.d)p.act=null
 }else if(v.v>.02){p.dir=turn(p.dir,v.dir,clamp(dt*29));started=true}
 if(v.v>.02||a)away=0;else away+=dt;
 p.speed=s;
 if(a&&a.action==='hit'&&aim(1.35))s=0;
 let dir=a?p.dir:v.dir;
 if(p.landOn&&!p.grounded){dir=toward(p,p.landOn);s=Math.min(5.85,dist(p,p.landOn)/dt);if(a?.name==='dodge')p.landOn=null}
 p.x+=cos(dir)*s*dt;p.z-=sin(dir)*s*dt;
 for(let o of solids){
  let dx=p.x-o.x,dz=p.z-o.z,d=hypot(dx,dz),r=o.r+.33;
  if(d<r&&d>.0001){p.x=o.x+r*dx/d;p.z=o.z+r*dz/d}
 }
 for(const b of platforms){
  const d=dist(p,b);
  if(d<b.r+.09&&d>0&&p.y<b.y-.24){
   p.x=b.x+(p.x-b.x)*(b.r+.09)/d;p.z=b.z+(p.z-b.z)*(b.r+.09)/d;
  }
 }
 for(const e of enemies)if(visibleFoe(e)&&a?.name!=='dodge'&&p.y<e.y+e.s){
  const d=dist(p,e),m=e.s*.57+.31;
  if(d<m&&d>.001){p.x=e.x+(p.x-e.x)*m/d;p.z=e.z+(p.z-e.z)*m/d}
 }
 const rad=hypot(p.x,p.z);if(rad>36){p.x*=36/rad;p.z*=36/rad}
 p.vy-=21*dt;p.y+=p.vy*dt;
 let y=floorAt(p.x,p.z,p.y);
 if(p.y<=y||(p.grounded&&p.y<y+.42)){
  if(!p.grounded&&p.vy< -3){impact.land();burst(p.x,y+.05,p.z,0xffefbc,4)}
  p.y=y;p.vy=0;p.grounded=true;p.landOn=null
 }else p.grounded=false;
 if(s>.3&&p.grounded&&(stepTime-=dt)<=0){
  let water=y<.09;sound(water?'splash':'step');stepTime=.225;if(water)ripple(p.x,y+.06,p.z,.56,0xe5ffff)
 }
 if(data.soft&&p.hp<6&&(boost-=dt)<=0){p.hp++;boost=5}
 pose(hero,p.x,p.y,p.z,p.dir,a?a.name:!p.grounded?p.vy>0?'jump':'fall':s>.2?'run':'idle',dt,1,
 {vx:s/90,vy:p.vy/60,animT:a?a.t*60:time*60,animLen:a?a.d*60:0,animHit:.35,flashT:p.inv>.6&&sin(time*26)>0?1:0});
 impact.stance(dt);placeShade(playerShadow,p.x,p.z,y);playerShadow.scale.setScalar(.74-.095*(p.y-y))
}
function home(x,z){
 p.landOn=null;p.x=x;p.z=z;p.y=floorAt(x,z);p.vy=0;p.grounded=true;p.dir=PI/2;p.act=null;camY=p.y;angle=0;tilt=.36;data.savePos=[x,z];save()
}
function camera(dt){
 let portrait=cam.aspect<1;
 zoom=mix(zoom,started?1:0,1-Math.exp(-3*dt));
 let pitch=mix(data.win?.063:portrait?.4:.24,tilt+(portrait?.22:.09),zoom),r=mix(data.win?5.2:portrait?10.2:6.5,portrait?13.6:8.84,zoom)*[.83,1,1.23][data.range??1];
 let dx=sin(angle),dz=cos(angle);
 camY=mix(camY,p.y-(p.grounded?0:clamp((p.y-floorAt(p.x,p.z))*.69,0,1.3)),1-Math.exp(-10*dt));
 const danger=visibleFoe(boss)?clamp((12-dist(p,boss))/5):0;r+=danger*2.1;
 let h=camY+mix(.96,.79,zoom)+danger*.37;
 let minPitch=pitch;
 for(let i=.18;i<1.05;i+=.1){
  let x=p.x+r*i*dx,z=p.z+r*i*dz,top=ground(x,z)+.5;

  minPitch=Math.max(minPitch,Math.atan2(top-h,r*i))
 }
 camera.extra=mix(camera.extra||0,clamp(minPitch-pitch,0,1.21-pitch),1-Math.exp(-dt*12));pitch+=camera.extra;
 shake=data.lightFX?0:Math.max(0,shake-dt);
 cam.position.set(p.x+dx*r*cos(pitch)+shake*.23*sin(time*122),h+sin(pitch)*r+shake*.125*cos(time*99),p.z+dz*r*cos(pitch));
 focus.value.set(p.x,p.y+.69,p.z);cam.rotation.set(-pitch,angle,0,'YXZ');cam.updateMatrixWorld();atmosphere(time,p.x,p.z)
}
function pickup(x,y,z,c){
 burst(x,y,z,c,10);sound('pop');p.power=Math.min(100,p.power+12);p.hp=Math.min(6,p.hp+1);save()
}
function collect(){
 stars.forEach((a,i)=>{
  if(!a.o)return;
  a.o.visible=dist(p,a)<23;a.o.rotation.y=angle+sin(time*2+i)*.72;a.o.position.y=a.y+.102*sin(time*3+i);
  if(dist(p,a)<.85&&abs(p.y+.63-a.y)<1.21){
   scene.remove(a.o);a.o=null;data.stars.push(i);pickup(a.x,a.y,a.z,0xffbd12);
   if(data.stars.length===1)toast('右をなぞって 見まわそう。地図の ★ へ！',3);
   if(data.stars.length===trail.length){p.power=100;toast('星を ぜんぶ みつけたよ！ おうぎが 何度でも つかえるよ',4)}
  }
 });
 lamps.forEach((a,i)=>{
  const lit=(data.lamps&(1<<i))!==0;a.ring.material.color.set(lit?0x34ffdc:0xff9c25);a.o.visible=!lit;a.o.rotation.y=angle+.5*sin(time*2);
  if(!lit&&dist(p,a)<a.r+.06&&p.grounded&&p.y>a.y-.18){data.lamps|=1<<i;pickup(a.x,a.y+.4,a.z,0x65f5ff);toast(data.lamps===7?'丘の ８号に はなそう':'あかりが ついたよ　'+progress(2)+' / 3')}
 });
 flies.forEach((f,i)=>{
  if(!(data.flies&(1<<i))&&dist(p,f)<1.63){data.flies|=1<<i;pickup(f.x,p.y+.76,f.z,0x52f7ff);toast(data.flies===7?'ヌコのところへ かえろう！':'ほたるが ついてきた！　'+progress(1)+' / 3')}
  let found=data.flies&(1<<i),a=time*1.7+i*TAU/3,b=found?(data.done[1]?npcs[1]:p):f,r=found?1.14:.32;
  f.o.position.set(b.x+sin(a)*r,(b.y??floorAt(b.x,b.z))+.95+.26*sin(a*2),b.z+cos(a)*r);f.o.rotation.y=angle;
 });
}


const garden=enemies.map(e=>{
 const o=group();o.position.set(e.x,e.y,e.z);
 mesh(o,'pole',leaf,0,.4,0,.045,.8,.045);
 for(let j=0;j<7;j++)mesh(o,'s',e.boss?0xb1e8ff:0xff95b5,.25*sin(j*TAU/7),.85+.25*cos(j*TAU/7),0,.18);
 mesh(o,'s',0xffce28,0,.85,.074,.21);return o
});
function chooseTarget(i){
 if(i===3)return boss;
 if(!data.met.includes(i)||progress(i)===3)return npcs[i];
 if(i===0)return enemies.find(e=>!e.dead);
 return (i===1?flies:lamps).find((a,j)=>!(data[i===1?'flies':'lamps']&(1<<j)))
}
function nextQuest(){
 if(data.win)return -1;
 if(sum()===3)return 3;
 if(mark>=0&&mark<3&&!data.done[mark])return mark;
 let a=0,d=Infinity;
 for(let j=0;j<3;j++)if(!data.done[j]&&dist(p,npcs[j])<d){a=j;d=dist(p,npcs[j])}
 return a
}
function project(el,x,y,z,show){
 const v=new V(x,y,z).project(cam);
 el.hidden=!show||v.z>1||v.z<0||abs(v.x)>1||abs(v.y)>1;
 if(!el.hidden){el.style.left=(v.x+1)*50+'%';el.style.top=(1-v.y)*50+'%'}
}
function friends(dt){
 let nearest=Infinity;interact=null;
 [...npcs,host].forEach((n,i)=>{
  const d=dist(n,p),see=d<18;
  n.rig.root.visible=n.s.visible=see;
  const can=d<2.6;
  if(can&&d<nearest){nearest=d;interact=i}
  if(see)pose(n.rig,n.x,n.y,n.z,d<10?toward(n,p):-PI/2,data.done[i]||i===3&&data.win?'cheer':'idle',dt,.95);
  n.tag.textContent=i===3?'ワッチ':(data.done[i]?'✓ ':progress(i)===3?'★ ':'！')+names[i+1];
  project(n.tag,n.x,n.y+n.rig.height+.23,n.z,d<(i===3?6.65:13)&&d>1.03)
 });
 garden.forEach((o,i)=>{o.visible=enemies[i].dead;if(o.visible)o.rotation.y=angle});
 $('context').style.display=interact!==null?'flex':'none';
 if(interact!==null)$('context').textContent='はなす　'+(interact===3?'ワッチ':names[interact+1]);
}
function drawMap(canvas,large=false){
 const c=canvas.getContext('2d'),sz=canvas.width;
 c.save();c.scale(sz/300,sz/300);c.translate(150,150);c.fillStyle='#5bcbe7';c.fillRect(-150,-150,300,300);
 const factor=large?3.76:6.1;
 if(!large)c.rotate(angle);
 c.scale(factor,factor);if(!large)c.translate(-p.x,-p.z);
 c.save();c.beginPath();c.arc(0,0,36.8,0,TAU);c.clip();c.fillStyle='#b3e37f';c.fillRect(-37,-37,74,74);
 c.beginPath();for(let z=-38;z<=38;z++)c.lineTo(river(z),z);c.strokeStyle='#58cdeb';c.lineWidth=4;c.stroke();
 c.lineCap='round';c.lineJoin='round';
 for(let path of paths){c.beginPath();for(let [x,z] of path)c.lineTo(x,z);c.strokeStyle='#ffe69d';c.lineWidth=1.93;c.stroke()}
 for(let o of solids){
  if(o.r<.7){c.fillStyle=o.x< -12&&o.z>0?'#ff8da4':'#63b86e';c.beginPath();c.arc(o.x,o.z,.96,0,TAU);c.fill()}
  else{c.fillStyle='#db7865';c.fillRect(o.x-o.r,o.z-o.r,2*o.r,2*o.r)}
 }
 c.restore();
 function dot(x,z,r,color,label,txt='#543433'){
  c.save();c.translate(x,z);if(!large)c.rotate(-angle);
  c.fillStyle=color;c.strokeStyle='#774935';c.lineWidth=large?.34:.31;c.beginPath();c.arc(0,0,r,0,TAU);c.fill();c.stroke();
  if(label){c.fillStyle=txt;c.textAlign='center';c.textBaseline='middle';c.font='1000 '+(r*1.54)+'px sans-serif';c.fillText(label,0,.12)}
  c.restore()
 }
 if(data.win||large)for(let a of stars)if(a.o)dot(a.x,a.z,.49,'#fff45b');
 if(!data.done[1])flies.forEach((f,i)=>{if(!(data.flies&(1<<i)))dot(f.x,f.z,.97,'#43f8ff')});
 if(!data.done[2])lamps.forEach((l,i)=>{if(!(data.lamps&(1<<i)))dot(l.x,l.z,.88,'#ffbb03')});
 for(let e of enemies)if(visibleFoe(e))dot(e.x,e.z,e.boss?2.4:1.1,'#b588ef',e.boss?'!':'');
 const k=nextQuest();
 npcs.forEach((n,i)=>dot(n.x,n.z,large?2.55:1.94,data.done[i]?'#fff7df':k===i?'#ffca37':'#fffbd9',data.done[i]?'✓':String(i+1)));
 if(k>=0&&!large){
  const t=chooseTarget(k),d=dist(p,t),q=Math.min(1,20/(d||1));
  if(d>4){let x=mix(p.x,t.x,q),z=mix(p.z,t.z,q);dot(x,z,2.27,'#ffce19','★')}
 }
 c.translate(p.x,p.z);c.rotate(PI/2-p.dir);
 c.beginPath();c.moveTo(0,-2.55);c.lineTo(1.79,1.68);c.lineTo(0,1.11);c.lineTo(-1.79,1.68);c.closePath();
 c.lineWidth=.81;c.strokeStyle='white';c.stroke();c.fillStyle='#f44254';c.fill();c.restore()
}
let lastUI='',mapTimer=0;
function ui(dt){
 let k=nextQuest(),near=sum()===3&&!data.win&&dist(p,boss)<13;
 let key=[k,data.win,data.stars.length,p.hp,p.power,Math.ceil(p.cool),boss.hp,near,data.flies,data.lamps,data.clouds,data.met.length,sum()].join('/');
 if(key!==lastUI){
  lastUI=key;
  $('hearts').innerHTML=Array.from({length:6},(_,i)=>heart(i<p.hp?'#ff4666':'#c8ada1')).join('');
  $('gauge').firstChild.style.width=p.power+'%';
  $('goal').textContent=k<0?'島の 星さがし':k===3?'おしろ前の 雲を はらう':!data.met.includes(k)?'なかまを たすけよう':progress(k)===3?names[k+1]+'に はなそう':quests[k].task;
  $('count').textContent=k<0?data.stars.length+'/'+stars.length:k===3?'':data.met.includes(k)?progress(k)+'/3':sum()+'/3';
  $('purse').lastElementChild.textContent=data.stars.length;
  $('special').classList.toggle('dim',p.cool>0);$('special').lastElementChild.textContent=p.cool>0?Math.ceil(p.cool):'';
  $('ult').classList.toggle('dim',p.power<100);
  $('boss').style.display=near?'block':'none';$('boss').querySelector('i').style.width=100*boss.hp/32+'%'
 }
 if((mapTimer-=dt)<=0){drawMap($('mini'));mapTimer=.09}
 if((infoTime-=dt)<=0)$('toast').style.opacity=0
}
function btn(txt,id,main=false){return '<button class="'+(main?'primary':'')+'" data-id="'+id+'">'+txt+'</button>'}
function panel(id,html,actions={},close=true){
 clearInput();paused=true;mode=id;$('shade').hidden=false;
 $('panel').innerHTML=(close?'<button aria-label="とじる" class="back" data-id="back">×</button>':'')+html;
 $('panel').scrollTop=0;
 $('panel').querySelectorAll('button').forEach(b=>b.onclick=actions[b.dataset.id]||resume)
}
function resume(){paused=false;mode='';$('shade').hidden=true;clearInput();last=performance.now()}
function talk(){
 if(interact===null)return;
 const i=interact,n=npcs[i],done=data.done[i],ok=i<3&&!done&&progress(i)===3;
 if(i<3&&!done){
  mark=i;if(!data.met.includes(i))data.met.push(i);
  if(ok){data.done[i]=true;mark=-1;p.hp=6;p.power=100;sound('pop');burst(p.x,p.y+1,p.z,0xff70a5,32)}
  save()
 }
 const name=i===3?'ワッチ':names[i+1],msg=i===3?(data.win?'ほら、島に にじがかかったよ！\nまだ のこっている星も 地図で さがしてね。':'おしろの モックは さびしがりや。\n３人の おねがいを かなえて、みんなで モックを むかえに行こう！'):ok||done?n.thanks:n.intro;
 panel('talk','<img src="'+(i===3?G.heroes.portrait('watch',{size:160}):faces[i+1])+'"><h2>'+name+'</h2><p>'+msg.replaceAll('\n','<br>')+'</p><small>'+(ok?name+' が なかまに なった！　'+(sum()===3?'おしろの前へ 行こう！':'顔をタップして こうたいできるよ。'):i===3?'右上の 地図をひらくと 行き先を えらべるよ。':'')+'</small><div class="row">'+btn('うん！','ok',true)+(ok?btn('こうたい','change'):btn('ちず','map'))+'</div>',{change:party,map:mapPanel})
}
function party(){
 const actions={};let h='';
 heroes.forEach((id,i)=>{
  const open=i===0||data.done[i-1];
  h+=btn('<img src="'+faces[i]+'">'+names[i]+'<small>'+(open?['月のけん・４れんぞく','すばやい パンチ','遠くまで 星のまほう','大きな ハンマー'][i]:quests[i-1].name+' で あおう')+'</small>',i,data.hero===i).replace('class="','class="choice ');
  actions[i]=()=>{if(!open){mark=i-1;mapPanel();return}equip(i);save();resume();toast(names[i]+' に こうたい！')}
 });
 panel('party','<h2>なかまを えらぼう</h2><div class="row">'+h+'</div>',actions)
}
function mapPanel(){
 let h='',actions={};
 quests.forEach((q,i)=>{
  h+=btn((data.done[i]?'✓ ':i+1+' ')+q.name,i,nextQuest()===i);
  actions[i]=()=>{if(data.done[i])home(q.x+1.9,q.z+1.7);else mark=i;resume();toast(data.done[i]?q.name+' に ついたよ':names[i+1]+' の ところへ 行こう！')}
 });
 panel('map','<h2>ほしのしずく島</h2><canvas id="map" width="650" height="650"></canvas><div class="row">'+h+btn('風車の村','home')+'</div><small>★ が 行き先。✓ の場所と 村には すぐ行けるよ。<br>水色は ほたる、むらさきは 雲。おしろは 北だよ。</small>',{...actions,home:()=>{home(0,18);resume()}});
 drawMap($('map'),true)
}
function help(){
 panel('help','<h2>あそびかた</h2><p class="hint">左を なぞって いどう。右を なぞって 見まわそう。<br>なかまに 近づくと「はなす」が 出るよ。<br>こうげきを おしたままで れんぞくわざ！<br>赤いわっかは ジャンプか「よける」で かわせるよ。<br>星をひろうと ハートが かいふく。水色のゲージが いっぱいに なったら「おうぎ」だよ。</p><small>移動　WASD・矢印　／　視点　Q・E・ドラッグ<br>こうげき　J・Z　／　ジャンプ　I・スペース　／　よける　K・X<br>ひっさつ　H・C　／　おうぎ　O・V　／　はなす　L・Enter<br>ちず　M　／　メニュー　Esc</small><div class="row">'+btn('もどる','menu',true)+'</div>',{menu})
}
function menu(){
 panel('menu','<h2>もふもふイッヌ 3D</h2><p>ほしのしずく島</p><div class="row">'+btn('つづける','back',true)+btn('ちず','map')+btn('なかま','party')+btn('あそびかた','help')+btn('むずかしさ　'+(data.soft?'やさしい':'ふつう'),'diff')+btn('カメラ　'+['近め','標準','広め'][data.range??1],'range')+btn('BGM　'+music.text,'music')+btn('画面ゆれ　'+(data.lightFX?'なし':'あり'),'light')+btn('大きな画面','full')+btn('はじめから','reset')+'</div><small>'+(data.soft?'やさしい　ハートが 少しずつ もどるよ。<br>':'')+(saved?'このブラウザに 自動で きろくするよ。':'このブラウザでは きろくできないよ。')+'</small>',{
  party,map:mapPanel,help,light:()=>{data.lightFX=!data.lightFX;save();menu()},range:()=>{data.range=((data.range??1)+1)%3;save();menu()},music:()=>{music.cycle();menu()},diff:()=>{data.soft=!data.soft;save();menu()},
  full:async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();resume()}catch{resume();toast('このブラウザでは 全画面に できないよ')}},
  reset:()=>panel('reset','<h2>きろくを けす？</h2><p>星と なかまの きろくも きえるよ。</p><div class="row">'+btn('やめる','no',true)+btn('けして はじめる','yes')+'</div>',{no:menu,yes:()=>{try{localStorage.removeItem(key)}catch{}location.reload()}})
 })
}
const rainbow=group();
for(let i=0;i<6;i++){
 let m=new T.Mesh(new T.RingGeometry(10+i*.5,10.54+i*.5,64,1,0,PI),new T.MeshBasicMaterial({color:[0xdca6ff,0x7bafff,0x68edfb,0x8bea82,0xffeb61,0xff808d][i],side:T.DoubleSide}));rainbow.add(m)
}
rainbow.position.set(0,2,-27);rainbow.visible=data.win;
// The little cloud keeps pace with the party once the sky clears.
const pal=group(),palShadow=shadow(.53);
mesh(pal,'s',0xf4faff,0,.22,0,.39,.345,.35);
for(let s of [-1,1]){
 mesh(pal,'s',0xd3f6ff,s*.31,.14,0,.223,.22,.25);
 mesh(pal,'s',0x583a4a,s*.135,.245,.324,.037,.052,.022);
 mesh(pal,'s',0xff8da7,s*.239,.164,.29,.059,.035,.025);
}
mesh(pal,'s',0x843744,0,.154,.34,.049,.031,.023);
mesh(pal,'star',0xffc729,0,.593,0,.144);
const team=heroes.map((id,i)=>{const r=G.heroes.build(id),s=shadow(.75);scene.add(r.root);return {r,s}});
function companions(dt){
 pal.visible=palShadow.visible=data.win;
 if(data.win){
  const x=p.x+cos(angle)*1.04+sin(angle)*.25,z=p.z-sin(angle)*1.04+cos(angle)*.25;
  const k=pal.position.distanceTo(hero.root.position)>5?1:1-Math.exp(-dt*5);
  pal.position.x=mix(pal.position.x,x,k);pal.position.z=mix(pal.position.z,z,k);
  const y=floorAt(pal.position.x,pal.position.z);
  pal.scale.setScalar(.76);pal.position.y=Math.max(p.y,y)+.39+.13*sin(time*4);
  pal.rotation.y=angle+.33*sin(time*2);placeShade(palShadow,pal.position.x,pal.position.z,y);
 }
 for(let i=0,j=0;i<team.length;i++){
  const {s,r}=team[i];
  s.visible=r.root.visible=data.win&&i!==data.hero&&hypot(p.x,p.z-3)<12;
  if(!s.visible)continue;
  const x=[-1.84,-.92,1.98][j],z=[4.51,3.66,3.79][j++],y=floorAt(x,z);
  pose(r,x,y,z,-PI/2-.24*x,'cheer',dt,.9,{animT:time*60+i*13});placeShade(s,x,z,y)
 }
}
function victory(){
 boss.dead=true;rainbow.visible=true;
 panel('end','<h2>にじが かかったよ！</h2><p>「ぼくも いっしょに あそんでいい？」</p><p>雲から かおを出した モックに、<br>みんなが 手をふったよ。</p><p>「もちろん！　ここ、あけておいたよ」</p><small>おねがい　３ / ３　　 星　'+data.stars.length+' / '+stars.length+'</small><div class="row">'+btn('にじを 見にいく','back',true)+'</div>',{back:()=>{home(0,5);p.dir=-1.33;started=false;zoom=0;tilt=.32;p.inv=0;resume()}})
}

$('sound').onclick=()=>{data.quiet=!data.quiet;soundUI();save();unlock();sound('pop')};
$('face').onclick=party;$('task').onclick=$('purse').onclick=$('radar').onclick=mapPanel;$('menu').onclick=menu;$('context').onclick=talk;
window.addEventListener('pointerdown',e=>{if(e.pointerType!=='touch')unlock()},{passive:true});window.addEventListener('touchend',unlock,{passive:true});window.addEventListener('contextmenu',e=>e.preventDefault());
const canvas=$('world');
function stickTo(x,z){
 const dx=x-stick.ox,dz=z-stick.oz,l=Math.max(joyRadius,hypot(dx,dz));
 stick.x=dx/l;stick.z=dz/l;
 $('knob').style.transform='translate('+stick.x*joyRadius+'px,'+stick.z*joyRadius+'px)'
}
canvas.onpointerdown=e=>{
 if(paused)return;
 canvas.setPointerCapture(e.pointerId);
 if(e.clientX-canvas.getBoundingClientRect().left<canvas.clientWidth*.46&&stick.id===null){
  const el=$('joystick'),w=el.offsetWidth,b=el.getBoundingClientRect(),x=b.x+w*.5,z=b.y+w*.5,near=hypot(x-e.clientX,z-e.clientY)<w*.67;
  stick.id=e.pointerId;stick.ox=near?x:e.clientX;stick.oz=near?z:e.clientY;joyRadius=w*.285;
  const rect=canvas.getBoundingClientRect();stick.ox=clamp(stick.ox,rect.left+w/2,rect.right-w/2);stick.oz=clamp(stick.oz,rect.top+w/2,rect.bottom-w/2);
  el.style.left=stick.ox-w*.5-rect.left+'px';el.style.top=stick.oz-w*.5-rect.top+'px';stickTo(e.clientX,e.clientY)
 }else if(drag.id===null)Object.assign(drag,{id:e.pointerId,x:e.clientX,y:e.clientY})
};
canvas.onpointermove=e=>{
 if(paused)return;
 if(stick.id===e.pointerId)stickTo(e.clientX,e.clientY);
 if(drag.id===e.pointerId){
  angle-=(e.clientX-drag.x)*.007;tilt=clamp(tilt-(e.clientY-drag.y)*.004,.05,.88);drag.x=e.clientX;drag.y=e.clientY;started=true
 }
};
canvas.onlostpointercapture=canvas.onpointerup=canvas.onpointercancel=e=>{
 if(stick.id===e.pointerId){stick.id=null;stickTo(stick.ox,stick.oz);$('joystick').style.top=$('joystick').style.left=''}
 if(drag.id===e.pointerId)drag.id=null
};
for(let [id] of spec){
 const b=$(id);
 b.onpointerdown=e=>{if(paused)return;e.preventDefault();b.setPointerCapture(e.pointerId);b.classList.add('down');if(id==='hit')held=true;start(id)};
 b.onlostpointercapture=b.onpointercancel=b.onpointerup=()=>{b.classList.remove('down');if(id==='hit')held=false}
}
const bindings={KeyZ:'hit',KeyJ:'hit',Space:'jump',KeyI:'jump',KeyK:'roll',KeyX:'roll',KeyH:'special',KeyC:'special',KeyO:'ult',KeyV:'ult'};
addEventListener('keydown',e=>{
 if(e.metaKey||e.ctrlKey||e.altKey||e.repeat)return;
 const k=e.code;
 if(k==='Escape'){if(paused)resume();else menu();return}
 if(paused){if(k==='Enter'&&mode==='talk')resume();if(k==='KeyM'&&mode==='map')resume();return}
 unlock();e.preventDefault();keys.add(k);
 if(k==='KeyM')mapPanel();if(k==='KeyL'||k==='Enter'||k==='KeyU')talk();
 let id=bindings[k];if(id){if(id==='hit')held=true;$(id).classList.add('down');start(id)}
});
addEventListener('keyup',e=>{keys.delete(e.code);let id=bindings[e.code];if(id){if(id==='hit')held=false;$(id).classList.remove('down')}});
function record(){
 if(p.grounded&&!aim(7)&&!p.act){data.savePos=[p.x,p.z];save()}
}
addEventListener('blur',clearInput);addEventListener('pagehide',record);
document.addEventListener('visibilitychange',()=>{clearInput();if(document.hidden){record();if(!paused&&started)menu()}});
function size(){
 const vv=window.visualViewport,root=$('playframe');
 const w=Math.max(1,Math.floor(vv?.width||innerWidth)),h=Math.max(1,Math.floor(vv?.height||innerHeight));
 root.style.left=(vv?.offsetLeft||0)+'px';root.style.top=(vv?.offsetTop||0)+'px';
 if(root.style.width===w+'px'&&root.style.height===h+'px')return;
 if(root.style.width!==w+'px')clearInput();
 root.style.width=w+'px';root.style.height=h+'px';
 root.style.setProperty('--x1',w/100+'px');root.style.setProperty('--y1',h/100+'px');
 root.classList.toggle('portrait',w<h);root.classList.toggle('short',w>=h&&h<530);
 renderer.setPixelRatio(Math.min(devicePixelRatio||1,2,Math.sqrt(1800000/(w*h))));
 renderer.setSize(w,h,false);cam.aspect=w/h;cam.fov=cam.aspect<1?60:49;cam.updateProjectionMatrix()
}
window.visualViewport?.addEventListener('scroll',size);window.visualViewport?.addEventListener('resize',size);addEventListener('resize',size);size();camY=p.y;
let pendingThanks=false;
function frame(dt){
 const live=impact.advance(dt,s=>{
  const world=impact.step(s);move(s);battle(s,world);
  if(pendingThanks&&!rescues.live.length){pendingThanks=false;victory()}
 });
 collect();camera(live);impact.cameraKick();friends(live);companions(live);ui(dt);impact.draw(dt);music.set(visibleFoe(boss)&&dist(p,boss)<13?'boss':'lobby');
 if((autoTime+=dt)>3){record();autoTime=0}
 renderer.render(scene,cam)
}
let last=performance.now();
function loop(now){
 const dt=clamp((now-last)/1000,.001,.083);last=now;
 if(!paused)frame(dt);
 requestAnimationFrame(loop)
}
frame(.016);$('loading').hidden=true;requestAnimationFrame(loop);

'use strict';
const impact=(()=>{
 const fx=document.createElement('canvas'),ctx=fx.getContext('2d');
 fx.id='hitArt';fx.setAttribute('aria-hidden','true');$('world').after(fx);
 const flashes=[],ghosts=[],flight=[];
 let dirty=false;
 const niceLength=2.2,windowSec=.2;
 let w=0,h=0,dpr=0,now=0,punch=0,shock=0,tap=0,lastSound=-1,ghostDelay=0,enemyTime=0,trailAge=0;
 const tint=['#5beaff','#ffc345','#df99ff','#ff9b42','#a7ff76'];
 const settings=()=>!data.lightFX&&!matchMedia('(prefers-reduced-motion: reduce)').matches;
 const nice=()=>p.counter>0;
 function point(x,y,z){
  const v=new T.Vector3(x,y,z).project(cam);
  return {x:(1+v.x)*w*.5,y:(1-v.y)*h*.5,ok:v.z>0&&v.z<1}
 }
 function size(){
  const width=$('world').clientWidth,height=$('world').clientHeight,scale=Math.min(2,devicePixelRatio||1,Math.sqrt(1850000/(width*height)));
  if(width===w&&height===h&&dpr===scale)return;
  w=width;h=height;dpr=scale;fx.width=Math.round(w*dpr);fx.height=Math.round(h*dpr);ctx.setTransform(dpr,0,0,dpr,0,0)
 }
 function playImpact(weight){
  if(now-lastSound<.054)return;
  lastSound=now;sound('hit');
  if(!audioCtx||data.quiet||audioCtx.state!=='running')return;
  // A short, filtered crack and a low impact transient.
  const t=audioCtx.currentTime;
  for(const top of [true,false]){
   const src=audioCtx.createBufferSource(),band=audioCtx.createBiquadFilter(),g=audioCtx.createGain();
   src.buffer=noise;band.type=top?'bandpass':'lowpass';band.Q.value=top?.65:3.2;
   band.frequency.setValueAtTime(top?3400:370,t);band.frequency.exponentialRampToValueAtTime(top?920:84,t+.055);
   g.gain.setValueAtTime((top?.112:.56)*weight,t);g.gain.exponentialRampToValueAtTime(.0001,t+(top?.063:.17));
   src.connect(band).connect(g).connect(audioCtx.destination);src.start(t,.12);src.stop(t+.19)
  }
 }
 function strike(e,style,crit=false){
  const killed=e.hp<=0,big=e.big||e.boss;
  const heavy=style==='heavy'||style==='lift'||data.hero===3||p.act?.action==='ult'||p.chain===4;
  const power=killed?1.34:crit?1.12:heavy?1:.73;
  const ranged=['magic','arrow','electric','frost','fire'].includes(style);
  let stop=killed?.1:heavy?.079:crit?.066:ranged?.035:.048;
  if(nice()&&!killed)stop*=.45;
  if(tap>0&&now-tap<.15&&!killed)stop=Math.min(stop,.03);
  hitStop=Math.max(hitStop,stop);tap=now;
  shock=Math.max(shock,power);punch=Math.max(punch,power);
  const root=e.root||e.o,a=toward(p,e);
  const x=e.x-.22*e.s*cos(a),y=root.position.y+e.s*.73,z=e.z+.22*e.s*sin(a);
  const u=e.body.material?.userData;
  if(u?.uFlash)u.uFlash.value=.96;
  e.body.scale.set(1.19,.72,1.09);e.body.rotation.z=cos(a-angle)>.01?-.23:.23;
  const c=crit?'#ffe846':tint[data.hero];
  flashes.push({x,y,z,c,t:0,d:killed?.41:.29,k:power,phase:rand(0,TAU),crit,killed});
  if(flashes.length>15)flashes.shift();
  if(!big&&style!=='pull'){
   const k=heavy?13.6:crit?9:5.3;
   e.kx=cos(a)*k;e.kz=-sin(a)*k;
   if(style!=='lift')e.v=Math.max(e.v||0,heavy?3.18:1.46)
  }
  e.reaction=1;
  playImpact(power);
  burst(x,y,z,parseInt(c.slice(1),16),killed?10:5)
 }
 // Judge the contact that would have happened at the roll's origin.
 function dodge(walk=false){
  if(nice())return;
  const y=p.y-floorAt(p.x,p.z);
  if(y>.91)return;
  if(walk){
   if(enemies.some(e=>visibleFoe(e)&&e.wind>0&&e.wind<=windowSec&&dist(e,p)<(e.boss?(e.hp<17?4.7:3.9):1.96)))activate();
   return
  }
  if(zones.some(a=>a.mode==='hit'&&!a.owner?.dead&&!a.owner?.broken&&a.t>0&&a.t<=windowSec&&dist(p,a)>=a.safe&&dist(p,a)<a.r&&y<.9)){
   activate();return
  }
  for(const a of bolts){
   if(!a.enemy)continue;
   const vx=cos(a.dir),vz=-sin(a.dir),dx=p.x-a.x,dz=p.z-a.z;
   const along=dx*vx+dz*vz,side=abs(dx*vz-dz*vx);
   if(along<0||side>.58)continue;
   const travel=Math.max(0,along-sqrt(.59**2-side**2));
   if(travel>Math.min(windowSec,a.life)*a.v)continue;
   const blocked=solids.some(b=>{
    const k=clamp((b.x-a.x)*vx+(b.z-a.z)*vz,0,travel);
    return hypot(a.x+vx*k-b.x,a.z+vz*k-b.z)<b.r+.045
   });
   if(!blocked){activate();return}
  }
 }
 function activate(){
  if(nice()||p.act?.name!=='dodge'||p.act.perfect||p.act.t>windowSec)return;
  if(vector().v<.16){const threat=aim(9);if(threat)p.dir=toward(threat,p)}
  p.act.perfect=true;p.act.d=.205;p.counter=niceLength;p.power=Math.min(100,p.power+18);
  if(Number.isFinite(p.mp))p.mp=Math.min(100,p.mp+15);
  p.cool=Math.max(0,p.cool-1.5);p.inv=Math.max(p.inv,.48);
  ripple(p.x,p.y+.22,p.z,2.45,0x75ffff,.5);
  burst(p.x,p.y+.84,p.z,0x52fadd,13);sound('wave');
  $('toast').style.opacity=0;infoTime=0
 }
 function release(){p.counter=0}
 function step(dt){
  const slow=nice();
  if(slow){
   p.counter=Math.max(0,p.counter-dt);
   if(!p.counter)p.inv=Math.max(p.inv,.16)
  }
  const enemyDt=dt*(slow?.16:1);
  enemyTime+=enemyDt;
  rescues.update(dt);
  return enemyDt
 }
 function stance(dt){
  if(!hero)return;
  const air=clamp(abs(p.vy)/10),land=Math.sin(Math.min(1,trailAge/.175)*PI);
  trailAge=Math.max(0,trailAge-dt);
  const scale=1+.068*air-.134*land;
  hero.root.scale.set(1/sqrt(scale),scale,1/sqrt(scale));
  ghostDelay-=dt;
  if(settings()&&ghostDelay<=0&&(p.act?.name==='dodge'||abs(p.speed)>7.6||nice()&&p.speed>2)){
   ghostDelay=.052;
   ghosts.push({x:p.x,y:p.y+.58,z:p.z,t:0,c:nice()?'#4bffe0':tint[data.hero]})
  }
 }
 function land(){
  trailAge=.175;
  ripple(p.x,p.y+.135,p.z,.8,0xffedb6,.18)
 }
 function cameraKick(){
  if(!settings())return;
  const a=now*119;
  cam.translateX(sin(a)*shock*.073);
  cam.translateY(cos(a*1.31)*shock*.052);
  cam.translateZ(-punch*.31);
  cam.rotateZ(.004*shock*sin(a*.7));cam.updateMatrixWorld()
 }
 // Freeze simulation for the exact remaining duration, independent of render rate.
 function advance(dt,simulate){
  let live=0;
  for(let left=dt;left>1e-7&&!paused;){
   if(hitStop>0){
    const freeze=Math.min(hitStop,left);hitStop-=freeze;left-=freeze;
    continue
   }
   const s=Math.min(1/60,left);
   time+=s;simulate(s);live+=s;left-=s
  }
  updateFX(live);return live
 }
 function ribbon(){
  const pivot=group();pivot.position.set(p.x,p.y+.72,p.z);pivot.rotation.y=p.dir;
  const heavy=data.hero===3||p.act?.action==='ult';
  pivot.rotateX([.18,-.27,-.97,.51,1.17][p.chain]||.19);
  const reverse=p.chain%2===0;
  const geo=new T.BufferGeometry(),pos=[],cols=[],idx=[],c=new T.Color(tint[data.hero]);
  for(let k=0;k<=40;k++){
   const t=k/40,a=(t-.5)*3.24*(reverse?-1:1),s=sin(t*PI)**.73;
   for(let j=0;j<3;j++){
    const r=1-[heavy?.32:.236,.062,0][j]*s;
    pos.push(cos(a)*r,0,sin(a)*r);
    cols.push(...(j===0?[c.r*.67,c.g*.67,c.b*.67]:j===1?[c.r,c.g,c.b]:[1,1,.94]));
    const m=k*3+j;if(k&&j)idx.push(m-4,m-3,m,m-4,m,m-1)
   }
  }
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));geo.setAttribute('color',new T.Float32BufferAttribute(cols,3));geo.setIndex(idx);
  const o=new T.Mesh(geo,new T.MeshBasicMaterial({vertexColors:true,transparent:true,side:T.DoubleSide,depthWrite:false}));
  pivot.add(o);swings.push({o,r:heavy?2.52:2.02,d:heavy?.29:.214,t:0,pivot,reverse})
 }
 function pulse(el){
  if(!el||!settings())return;
  el.getAnimations?.().forEach(a=>a.cancel());
  el.animate?.([{scale:'1.38'},{scale:'.94',offset:.64},{scale:'1'}],{duration:245,easing:'ease-out'})
 }
 function token(d){flight.push({x:d.x,y:d.y+.68,z:d.z,t:0})}
 function star2(x,y,r,c,n=4){
  ctx.fillStyle=c;ctx.beginPath();for(let i=0;i<2*n;i++){
   const a=i*PI/n,k=i%2?.38:1;ctx.lineTo(x+sin(a)*r*k,y-cos(a)*r*k)
  }ctx.closePath();ctx.fill()
 }
 function spark(a){
  const v=point(a.x,a.y,a.z);
  if(!v.ok)return;
  const k=clamp(a.t/a.d),r=clamp(Math.min(w,h)*.137,37,99)*a.k,reach=1-(1-k)**3;
  ctx.save();ctx.translate(v.x,v.y);ctx.rotate(a.phase);
  ctx.globalAlpha=1-k*k;
  for(let i=0;i<11;i++){
   ctx.rotate(TAU/11);
   const len=r*(.43+reach*.8)*(.76+.23*sin(i*5.7)),s=r*(.072-.053*k);
   const d=reach*len*.85;
   ctx.fillStyle=i%2?a.c:'#fff9bd';
   ctx.beginPath();ctx.moveTo(d,0);ctx.lineTo(d+s*1.6,s);ctx.lineTo(len,0);ctx.lineTo(d+s*1.6,-s);ctx.fill();
   if(!(i%3))star2(len*1.08,0,r*(1-k)*.15,'#fffccd',5)
  }
  const core=Math.max(0,1-2.09*k);
  if(core>0){star2(0,0,r*core*.81,a.c,8);star2(0,0,r*core*.6,'#fffdf3',8)}
  ctx.restore()
 }
 function niceArt(){
  if(!nice())return;
  const k=p.counter/niceLength,age=niceLength-p.counter,alpha=clamp(p.counter*5),s=clamp(Math.min(w,h)/393,.77,1.47);
  ctx.save();ctx.globalAlpha=alpha;
  const g=ctx.createRadialGradient(w*.5,h*.5,Math.min(w,h)*.21,w*.5,h*.5,Math.hypot(w,h)*.55);
  g.addColorStop(0,'#00e6dc00');g.addColorStop(.78,'#31eae52c');g.addColorStop(1,'#0481bba1');ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
  if(settings())for(let i=0;i<38;i++){
   const a=i*TAU/38,r=1.14+.105*sin(i*7.1+age*5);
   ctx.fillStyle='#cefffc98';ctx.beginPath();
   for(let j of [-1,0,1]){
    let d=j?1.43:r-.32*clamp(1-age*2);ctx.lineTo(w*(1+d*cos(a+j*.009))/2,h*(1+d*sin(a+j*.009))/2)
   }ctx.fill()
  }
  const punch=clamp((age-.31)*4),portrait=h>w;
  const hasBoss=$('boss')?.style.display==='block';
  const saving=rescues.live.length>0;
  ctx.translate(w/2,h*(portrait?(hasBoss?.381:saving?.228:.285):(hasBoss?.285:saving?.12:.177)));
  ctx.scale(s*(1.26-.56*punch),s*(1.26-.56*punch));ctx.rotate(-.075);
  ctx.lineJoin='round';ctx.textAlign='center';ctx.font='1000 31px "Hiragino Sans","Yu Gothic UI",sans-serif';
  ctx.strokeStyle='#13506d';ctx.lineWidth=8;ctx.strokeText('ナイス！',0,2);
  ctx.strokeStyle='#ffffeb';ctx.lineWidth=5;ctx.strokeText('ナイス！',0,0);
  ctx.fillStyle='#087f90';ctx.fillText('ナイス！',0,0);
  for(let side of [-1,1])star2(73*side,-13,11,'#ffda44',5);
  ctx.fillStyle='#12475f';ctx.fillRect(-62,10,124,8);ctx.fillStyle='#8fffdf';ctx.fillRect(-60,12,k*120,4);
  if(saving){ctx.restore();return}
  ctx.font='900 15px "Hiragino Sans","Yu Gothic UI",sans-serif';
  ctx.strokeStyle='#125875';ctx.lineWidth=4;ctx.strokeText('いまが チャンス！',0,35);ctx.fillStyle='white';ctx.fillText('いまが チャンス！',0,35);
  ctx.restore()
 }

 function speech(){
  const used=[];
  const px=clamp(Math.min(w,h)*.031,12,19);
  ctx.save();ctx.textAlign='center';ctx.lineJoin='round';
  ctx.font='900 '+px+'px "Hiragino Maru Gothic ProN","Yu Gothic UI",sans-serif';
  for(const q of rescues.live){
   if(q.age<.36)continue;
   const pos=q.dog.root.position;
   const v=point(pos.x,pos.y+q.dog.root.scale.y*1.66,pos.z);
   if(!v.ok)continue;
   const t=q.age-.36;
   ctx.globalAlpha=clamp(t*8)*clamp((q.life-q.age)*3);
   const bw=Math.min(w*.8,ctx.measureText(q.text).width+px*2.15),bh=px*1.98;
   const x=clamp(v.x,bw*.5+6,w-bw*.5-6);
   let y=clamp(v.y-bh*.68,h*.19,h*.65);
   for(let j=0;j<6;j++){
    if(!used.some(b=>abs(b.x-x)<(b.w+bw)/2+4&&abs(b.y-y)<bh+3))break;
    y-=bh+4;if(y<bh*.65){y=bh*.65;break}
   }
   if(used.length>=4&&q.age>1.38)continue;
   used.push({x,y,w:bw});
   ctx.fillStyle='#fff9e7';ctx.lineWidth=2.3;ctx.strokeStyle='#744037';
   const left=x-bw*.5,top=y-bh*.5;
   const ax=clamp(v.x,left+bh*.55,left+bw-bh*.55);
   if(v.y-y>bh*1.46){
    ctx.fillStyle='#fffcde';
    for(let s=0;s<3;s++){
     ctx.beginPath();ctx.arc(mix(ax,v.x,s*.29),mix(y+bh*.98,v.y-.1*bh,s*.36),px*(.186-.036*s),0,TAU);ctx.fill();ctx.stroke()
    }
    ctx.fillStyle='#fff9e7'
   }
   ctx.beginPath();ctx.moveTo(ax-6,y+bh*.38);ctx.lineTo(ax+clamp(v.x-ax,-10,10),y+bh*.81);ctx.lineTo(ax+6,y+bh*.38);
   ctx.stroke();ctx.fill();
   ctx.beginPath();
   if(ctx.roundRect)ctx.roundRect(left,top,bw,bh,bh*.48);else ctx.rect(left,top,bw,bh);
   ctx.stroke();ctx.fill();
   ctx.fillStyle='#683836';ctx.fillText(q.text,x-px*.42,y+px*.356,bw-2*px);
   ctx.fillStyle='#ef5282';ctx.fillText('♥',x+bw*.5-px*.96,y+px*.34);
   for(let j=0;j<2;j++){
    const k=(t*1.17+j*.5)%1;
    ctx.fillStyle=j?'#f64f88':'#ff83ae';
    ctx.fillText('♥',v.x+(j?1:-1)*px*(1.66+.69*k),v.y+px*(2-2.2*k))
   }
  }
  ctx.restore()
 }
 function draw(dt){
  size();now+=dt;
  $('hud').classList.toggle('rescuing',rescues.live.length>0);
  shock=Math.max(0,shock-dt*6.8);punch=Math.max(0,punch-dt*5.4);
  const active=nice()||ghosts.length||flashes.length||flight.length||rescues.live.length;
  if(!dirty&&!active)return;
  ctx.clearRect(0,0,w,h);dirty=!!active;
  for(let i=ghosts.length-1;i>=0;i--){
   const a=ghosts[i];a.t+=dt;
   const v=point(a.x,a.y,a.z),k=clamp(a.t/.235);
   if(k>=1){ghosts.splice(i,1);continue}
   if(!v.ok||hypot(p.x-a.x,p.z-a.z)<.46)continue;
   const r=Math.min(w,h)*.047*(1-k*.48);
   ctx.save();ctx.globalAlpha=.34*(1-k);
   ctx.fillStyle=a.c;ctx.beginPath();ctx.arc(v.x,v.y,r,0,TAU);ctx.fill();
   star2(v.x,v.y,r*.68,'#fffce6');ctx.restore()
  }
  for(let i=flashes.length-1;i>=0;i--){
   const a=flashes[i];spark(a);a.t+=Math.min(.05,dt);
   if(a.t>=a.d)flashes.splice(i,1)
  }
  for(let i=flight.length-1;i>=0;i--){
   const a=flight[i],v=point(a.x,a.y,a.z);a.t+=dt;
   const k=clamp(a.t/.37),rect=$('purse').getBoundingClientRect(),fr=fx.getBoundingClientRect();
   const x=mix(v.x,rect.x+rect.width*.37-fr.x,k*k),y=mix(v.y,rect.y+rect.height*.5-fr.y,k)-sin(k*PI)*h*.1;
   if(v.ok){star2(x,y,14,'#c37412',5);star2(x,y,11,'#ffdf35',5)}
   if(k>=1){pulse($('purse'));flight.splice(i,1)}
  }
  niceArt();speech()
 }
 return {advance,step,draw,stance,land,cameraKick,token,release,nice,activate,dodge,strike,ribbon,pulse,
  get enemyTime(){return enemyTime},get scale(){return nice()?.16:1},get visible(){return flashes.length}};
})();

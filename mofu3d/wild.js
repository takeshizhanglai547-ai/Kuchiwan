'use strict';
// Limbs use local +Z as forward. The body and its outline share a pivot.
function rigFoe(e,c){
 const arms=[],feet=[],wings=[];
 const pivot=group(e.root);pivot.position.y=.62;pivot.add(e.body);e.body.position.y=-.62;
 for(const s of [-1,1]){
  const arm=group(e.body);arm.position.set(s*.48,.61,.1);arms.push(arm);
  mesh(arm,'s',c,s*.12,0,.14,.16,.16,.26);
  mesh(arm,'s',e.type==='crab'?0xff5339:c,s*.18,0,.4,.211,.206,.213);
  if(e.type==='crab')for(const j of [-1,1])mesh(arm,'cone',cream,s*.18+j*.094,0,.59,.091,.24,.095).rotation.x=1.57;
  else mesh(arm,'s',cream,s*.18,.012,.583,.099,.091,.034);
  const foot=mesh(e.root,'s',c,s*.295,.13,.04,.214,.14,.26);feet.push(foot);
  if(['bee','bat'].includes(e.type)){
   const wing=group(e.body);wing.position.set(s*.43,.78,-.19);wings.push(wing);
   for(const j of [0,1])mesh(wing,'s',e.type==='bee'?0xcaffff:0x7555aa,s*.38,-.2*j,0,.47-j*.1,.18,.08,s*(.54-j*.58))
  }
 }
 const charge=mesh(e.root,'star',0xffda55,0,1,.78,.01);
 const slash=new T.Mesh(new T.RingGeometry(.83,1,24,1,.12,2.9),new T.MeshBasicMaterial({color:0xffac55,side:T.DoubleSide}));
 slash.rotation.x=PI/2;e.root.add(slash);slash.visible=charge.visible=false;
 e.rig={pivot,arms,feet,wings,charge,slash}
}
function poseFoe(e,v,shock){
 const {arms,feet,wings,charge,slash}=e.rig;
 const t=impact.enemyTime,beat=t*10+e.offset,step=clamp(abs(v)/2);
 const mode=e.mode,wind=e.wind>0?clamp(1-e.wind/e.total):0;
 const ready=e.wind>0?Math.sin(wind*1.57):0,release=(e.recover||0)/.43;
 const slam=sin(PI*clamp((1-release)*2))*release;
 const leap=mode==='pounce',rush=mode==='dash'||mode==='cross',spin=['ring','burst','cross','blink'].includes(mode);
 const magic=['fan','seeds','call','heal','burst','blink'].includes(mode)||e.castUntil>t;
 const lift=leap?sin(PI*clamp((wind-.24)/.76)):0;
 const crouch=leap?Math.min(wind*5,1-lift):ready;
 const b=e.body;
 e.rig.pivot.rotation.x=leap&&wind>.24?TAU*clamp((wind-.24)/.76):0;
 b.rotation.x=e.broken?.69:step*.13+(rush?.74:magic?-.45:-.38)*ready+slam*.78+(e.rush>0?.52:0);
 b.rotation.y=spin?(ready*1.5+TAU*(1-release)*(release?1:0)):0;

 b.position.set(0,-.62+.05*abs(sin(beat))*step+lift*.2+ready*.13,slam*.43-(rush?.22:.12)*ready);
 const squash=e.broken?.55:1-.25*crouch+.21*lift-.26*slam-.25*shock+.036*sin(beat);
 b.scale.set(1/sqrt(squash),squash,1/sqrt(squash)+.21*slam);
 for(let i=0;i<2;i++){
  const side=2*i-1,a=arms[i],f=feet[i],s=sin(beat)*side;
  a.rotation.x=1.03-s*.58*step-ready*(magic?2.63:rush?.12:2.25)-slam*1.23;
  a.rotation.y=side*(.24+ready*(spin?1.31:mode==='guard'?-.96:.47)-slam*.59);
  a.scale.z=1+ready*.34+slam*1.08;
  f.position.y=.13+Math.max(0,s)*step*.23+lift*.3;f.position.z=.06-s*.26*step+lift*side*.39;
  f.rotation.x=s*.64*step+lift;
  if(wings[i])wings[i].rotation.z=side*sin(t*27)*.86
 }
 charge.visible=magic&&(wind>0||e.castUntil>t);
 charge.position.y=(e.big?2.07:1.54)+ready*.56;charge.position.z=.18;charge.rotation.z=t*6;charge.scale.setScalar(.16+.23*ready+.04*sin(beat));
 slash.visible=release>.41&&!magic;
 if(slash.visible){slash.position.set(0,.55,.36);slash.scale.setScalar(.66+(1-release)*2.54);slash.rotation.z=PI+(1-release)*3.3}
}

const wild=(()=>{
 let selected=-1,mask=checkpoint(),startedBoss=false;
 const patrols=[];
 const props=[],pieces=[],shaking=new Set(),temp=new T.Matrix4();
 const colors=[0xff9147,0xef689c,0x887cff,0xffb211];
 const cleared=q=>!!(mask&(1<<q.i));
 const remaining=q=>enemies.filter(e=>!e.dead&&e.camp===q).length;
 function target(){
  if(mask===7)return keep;
  if(selected>=0&&!cleared(camps[selected]))return camps[selected];
  return camps.slice(0,3).filter(q=>!cleared(q)).sort((a,b)=>dist(a,p)-dist(b,p))[0]
 }
 function status(){
  const q=target();
  if(dist(p,q)<15)return q===keep?'ボス':'あと'+remaining(q)+'ひき';
  return Math.round(dist(p,q))+' m'
 }
 function beacon(q){
  q.y=floorAt(q.x,q.z);
  const o=q.flag=group();o.position.set(q.x-2.4,floorAt(q.x-2.4,q.z-4.8),q.z-4.8);
  mesh(o,'pole',wood,0,2,0,.067,4,.067);
  mesh(o,'s',gold,0,4,0,.15);
  q.banner=mesh(o,'box',colors[q.i],.76,3.23,0,1.51,1.04,.095);
  mesh(o,'star',cream,.76,3.23,0,.32,.32,.34);
  q.light=mesh(o,'star',gold,0,5.2,0,.66);
  const ray=new T.Mesh(shapes.pole,new T.MeshBasicMaterial({color:colors[q.i],transparent:true,opacity:.23,depthWrite:false}));
  ray.scale.set(.39,17,.39);ray.position.y=12;o.add(ray);q.ray=ray
 }
 function begin(){
  for(const q of camps){
   beacon(q);
   if(cleared(q)||q===keep)continue;
   const pack=region.waves[q.i]||[stage===0?3:5,stage===0?2:7,...region.waves[0].slice(0,3)];
   pack.forEach((id,i)=>{
    const a=(i-(pack.length-1)*.5)*.86;
    const e=spawn(id,q.x+sin(a)*3.9,q.z+cos(a)*1.6);
    e.home={x:e.x,z:e.z};e.camp=q;e.root.visible=e.shadow.visible=dist(e,p)<32
   })
  }
  if(mask&&data.lastCamp?.[stage]!=null)travelTo(camps[data.lastCamp[stage]]);
  for(const [x,z] of [[-23,46],[32,35],[-26,-32],[25,-23],[-19,6],[20,8],[-48,-13],[46,-26],[2,-54],[-64,36],[61,53],[12,-76]]){
   if(coast(x,z)>reachEdge-6||camps.some(q=>hypot(q.x-x,q.z-z)<19))continue;
   const e=spawn((stage+patrols.length*3+1)%10,x,z);
   e.home={x,z};e.patrol={x,z};patrols.push(e);e.root.visible=e.shadow.visible=false
  }
  decorate()
 }
 function travelTo(q){
  p.x=q.x;p.z=q.z+5;p.y=camY=floorAt(p.x,p.z);
  p.ex=p.ez=p.vy=0;p.act=null;p.inv=1.4;angle=0;selected=-1
 }
 function check(){
  for(const q of camps.slice(0,3))if(!cleared(q)&&!remaining(q)){
   mask|=1<<q.i;(data.trails??={})[stage]=mask;(data.lastCamp??={})[stage]=q.i;
   p.hp=Math.min(maxHP(),p.hp+Math.ceil(maxHP()*.25));save();
   toast(mask===7?'３つの旗が そろった！ ★へ':q.name+' を解放！　'+camps.filter(cleared).length+' / 3',2.6);
   sound('pop');burst(q.x,q.y+1,q.z,gold,19);impact.release()
  }
  if(mask===7&&!startedBoss&&dist(p,keep)<13){
   startedBoss=true;spawn(0,keep.x,keep.z-1,true);music.set('boss');toast(region.lord+' が あらわれた！',2)
  }
 }
 function map(canvas,mini){
  const c=canvas.getContext('2d'),n=canvas.width;
  c.save();c.translate(n/2,n/2);c.scale(n/(mini?54:2.22*spanWorld),n/(mini?54:2.22*spanWorld));
  if(mini){c.rotate(angle);c.translate(-p.x,-p.z)}
  c.fillStyle='#6fd7e7';c.fillRect(-160,-160,320,320);c.drawImage(atlas,-spanWorld,-spanWorld,2*spanWorld,2*spanWorld);
  {
   c.beginPath();c.rect(-195,-195,390,390);
   for(let i=0;i<=160;i++){const a=i*TAU/160;let r=reachEdge;for(let j=0;j<7;j++)r+=reachEdge-coast(r*cos(a),r*sin(a));c[i?"lineTo":"moveTo"](r*cos(a),r*sin(a))}
   c.fill('evenodd')
  }
  if(!stage){
   c.beginPath();for(let z=-reachEdge;z<=reachEdge;z++)c.lineTo(river(z),z);
   c.strokeStyle='#66c9f5';c.lineWidth=4;c.stroke();
   for(const z of bridges){c.fillStyle='#ac7440';c.fillRect(river(z)-4,z-1,8,2)}
  }
  function dot(o,r,col,edge='#fff9dc'){
   c.beginPath();c.arc(o.x,o.z,r,0,TAU);c.fillStyle=col;c.fill();c.lineWidth=r*.19;c.strokeStyle=edge;c.stroke()
  }
  for(const q of camps){
   const r=mini?2.6:5.3*worldSize;dot(q,r,cleared(q)?'#2cb484':q===keep&&mask!==7?'#827987':'#e46738',q===target()?'#ffe73e':'#fff');
   c.save();c.translate(q.x,q.z);if(mini)c.rotate(-angle);c.scale(r/10,r/10);c.font='bold 14px sans-serif';c.textAlign='center';c.fillStyle='white';c.fillText(cleared(q)?'✓':q===keep?'★':q.i+1,0,5);c.restore()
  }
  if(mini)for(const e of enemies)if(alive(e))dot(e,1*e.s,'#ff2948');
  c.translate(p.x,p.z);c.rotate(-p.dir);if(!mini)c.scale(1.65*worldSize,1.65*worldSize);
  c.beginPath();c.moveTo(3.1,0);c.lineTo(-1.9,1.9);c.lineTo(-1.13,0);c.lineTo(-1.9,-1.9);c.closePath();c.fillStyle='#1b63de';c.fill();c.strokeStyle='#fff';c.lineWidth=.54;c.stroke();c.restore()
 }
 function open(){
  const actions={stages:stagePanel};
  const buttons=camps.map(q=>{
   actions['q'+q.i]=()=>{
    if(cleared(q)){if(boss&&alive(boss)){resume();toast("ボス戦中は ワープできないよ");return}travelTo(q)}
    else if(q===keep&&mask!==7){resume();toast('３つの旗を 先に助けよう');return}
    else selected=q.i;
    started=true;resume()
   };
   return btn((cleared(q)?'✓ ':q===keep?'★ ':q.i+1+' ')+q.name+'<small>'+(cleared(q)?'ワープ':q===keep&&mask!==7?'封印中':Math.round(dist(q,p))+' m')+'</small>','q'+q.i,target()===q)
  });
  panel('map','<h2>'+region.name+'　'+camps.filter(cleared).length+' / 3</h2><canvas id="atlasMap" width="600" height="600" style="display:block;margin:auto;width:min(100%,39dvh);border-radius:20px;border:3px solid #93563d"></canvas><small>目的地をえらぼう。３つの旗を助けて★へ！</small>'+menuRow(...buttons)+menuRow(btn('地域をえらぶ','stages'),btn('もどる','back')),actions);
  map($('atlasMap'),false)
 }
 function prop(x,z,type){
  if((stage===3&&z>76)||ground(x,z)<.23||enemies.some(e=>dist(e,{x,z})<1.4)||solids.some(b=>hypot(b.x-x,b.z-z)<b.r+.85)||platforms.some(b=>hypot(b.x-x,b.z-z)<2))return;
  const o=group(),y=floorAt(x,z);o.position.set(x,y,z);o.rotation.y=rand(-.32,.32);
  const c=[0xe49745,0xef7160,0x9098bb][type];
  if(!type){
   mesh(o,'box',c,0,.51,0,.98,.98,.98);
   for(const s of [-1,1]){
    mesh(o,'box',wood,0,.51+s*.4,0,1.08,.14,1.08);
    mesh(o,'box',cream,0,.51,.5,.1,1.1,.05,s*.78)
   }
  }else if(type===1){
   mesh(o,'s',c,0,.43,0,.49,.49,.49);
   mesh(o,'pole',cream,0,.45,0,.5,.14,.5);mesh(o,'pole',gold,0,.86,0,.37,.16,.37);mesh(o,'pole',wood,0,.945,0,.28,.02,.28)
  }else{
   mesh(o,'stone',c,0,.3,0,.75,.67,.72);mesh(o,'stone',0x76e6ff,.22,.78,0,.2,.45,.21,-.45);mesh(o,'stone',0xffed87,-.17,.7,.23,.17,.32,.14,.34)
  }
  o.visible=dist(p,{x,z})<24;
  const q={x,y,z,o,c,type,r:type===2?.62:.45,hp:type===2?20:8};props.push(q);solids.push(q)
 }
 function decorate(){
  for(const q of camps){
   prop(q.x+1.65,q.z+6.6,0);prop(q.x+2.9,q.z+6.4,1);prop(q.x-3,q.z+4,2);
   for(let j=0;j<5;j++)prop(q.x+5-j*2.45,q.z-4,j%3)
  }
  for(let j=0;j<240;j++){
   const x=rand(-reachEdge,reachEdge),z=rand(-reachEdge,reachEdge);if(coast(x,z)<reachEdge-4&&road(x,z)>1.91)prop(x,z,j%3)
  }
 }
 function shakePlant(q,t){
  const s=sin(t*18)*Math.max(0,1-t/.56);
  for(const {o,i,m} of q.parts){
   temp.copy(m);const a=temp.elements;
   a[12]+=s*(a[13]-q.base)*.136;a[14]+=s*.09;
   o.setMatrixAt(i,temp);o.instanceMatrix.needsUpdate=true
  }
 }
 function hit(src,r,n,all,seen){
  const inside=(q,d)=>!q.dead&&dist(q,src)<r+d&&(all||cos(toward(src,q)-src.dir)>.06)&&!seen?.has(q);
  let contact=terrainStrike(src,r,n,all,seen);
  for(const b of props)if(inside(b,b.r)){
   seen?.add(b);contact=true;b.hp-=n;b.bounce=.29;
   burst(b.x,b.y+.6,b.z,b.c,6);sound('hit');
   if(b.hp>0)continue;
   b.dead=true;scene.remove(b.o);solids.splice(solids.indexOf(b),1);
   for(let j=0;j<7;j++){
    const o=mesh(scene,b.type?'stone':'box',j%3?b.c:cream,b.x,b.y+.46,b.z,.14,.12,.28);
    pieces.push({o,dir:j*2.4,v:rand(2,5),age:0})
   }
   const reward=b.type===2?6:2;
   data.coins+=reward;impact.token(b);numberAt(b.x,b.y+1,b.z,'★ +'+reward,'#ffda41');save()
  }
  for(const q of foliage)if(inside(q,.45)&&(!shaking.has(q)||q.kind==='tree')){
   seen?.add(q);shaking.delete(q);
   if(q.kind==='tree'&&(n>=30||data.hero===3&&src===p||((q.cuts=(q.cuts||0)+1)>=3))){
    q.dead=true;
    const idx=solids.indexOf(q.trunk);if(idx>=0)solids.splice(idx,1);
    const y=ground(q.x,q.z);
    mesh(scene,'pole',wood,q.x,y+.12,q.z,q.trunk.r,.32,q.trunk.r);
    mesh(scene,'pole',cream,q.x,y+.29,q.z,q.trunk.r*.84,.024,q.trunk.r*.84);
    burst(q.x,y+1.44,q.z,leaf,14);sound('pop');
    for(const {o,i} of q.parts){o.setMatrixAt(i,temp.makeScale(.0001,.0001,.0001));o.instanceMatrix.needsUpdate=true}
    const amount=Math.min(4,maxHP()-p.hp);
    if(amount>0){p.hp+=amount;numberAt(q.x,y+1,q.z,'♥ +'+amount,'#ff8195')}
    continue
   }
   if(q.kind==='fence'||q.kind==='sign'){
    q.dead=true;
    for(const {o,i} of q.parts){o.setMatrixAt(i,temp.makeScale(.0001,.0001,.0001));o.instanceMatrix.needsUpdate=true}
    burst(q.x,ground(q.x,q.z)+.74,q.z,wood,9);sound('hit');continue
   }
   q.base=ground(q.x,q.z);q.t=0;shaking.add(q);
   burst(q.x,q.base+(q.kind==='tree'?2.3:.46),q.z,q.kind==='tree'?0xffaa84:leaf,5)
  }
  return contact
 }
 function tick(dt){
  for(const e of patrols)if(!e.dead){
   e.home.x=e.patrol.x+sin(impact.enemyTime*.62+e.offset)*3;
   e.home.z=e.patrol.z+cos(impact.enemyTime*.62+e.offset)*3
  }
  for(const q of camps){
   if(!q.flag)continue;
   const done=cleared(q),locked=q===keep&&mask!==7;
   const t=q.flag.position,camX=sin(angle),camZ=cos(angle),dx=t.x-p.x,dz=t.z-p.z;
   q.flag.visible=(q!==keep||!startedBoss)&&!(dx*camX+dz*camZ>0&&abs(dx*camZ-dz*camX)<2.1&&dist(t,p)<17);
   q.light.visible=q.ray.visible=!done&&!locked;
   q.light.rotation.y=time*1.9;q.light.position.y=5.2+.25*sin(time*3);
   q.banner.material=cache[done?0x39bc8a:locked?0x857b94:colors[q.i]]??=new T.MeshLambertMaterial({color:done?0x39bc8a:0x857b94})
  }
  for(const q of shaking){q.t+=dt;shakePlant(q,q.t);if(q.t>=.56)shaking.delete(q)}
  for(const b of props)if(!b.dead){
   b.o.visible=dist(p,b)<24;if(b.o.visible)b.o.position.y=floorAt(b.x,b.z);
   if(b.bounce>0){b.bounce=Math.max(0,b.bounce-dt);b.o.rotation.z=.3*sin(b.bounce*23)}
  }
  for(let j=pieces.length-1;j>=0;j--){
   const q=pieces[j],o=q.o;q.age+=dt;
   o.position.x+=cos(q.dir)*dt*2.8;o.position.z+=sin(q.dir)*dt*2.8;
   o.position.y+=(q.v-13*q.age)*dt;o.rotation.x+=dt*10;o.rotation.z+=dt*8;
   o.scale.multiplyScalar(Math.exp(-dt*3));
   if(q.age>.7){scene.remove(o);pieces.splice(j,1)}
  }
 }
 return {begin,check,target,status,map,open,hit,tick}
})();
function mapPanel(){wild.open()}

// One combat owner, three independently posed bichons. Coordinates in native pixels.
(function(){
'use strict';
const G=window.G,T=window.THREE,pi=Math.PI,clamp=(v,l,h)=>Math.max(l,Math.min(h,v));
const moves={
 trioPaw:['せーの！ 肉球パンチ',23,6,9,'攻撃','combo','1'],
 trioAir:['ふわふわパンチ',22,4,7,'空中 攻撃','air-direction','air'],
 trioToss:['兄弟投げ・ガブッ',55,6,43,'→＋攻撃 → 追加入力','ground','fwd'],
 trioSlide:['おなかすべり',42,6,30,'↓＋攻撃','ground','down'],
 trioRush:['ぐるぐる突進',49,8,36,'←→＋攻撃','ground','dash'],
 trioCloud:['もくもく大げんか',59,7,46,'↓↘→＋攻撃','ground','hadou'],
 trioRise:['三段肩ぐるまアッパー',49,10,26,'→↓↘＋攻撃','ground','dp'],
 trioWheel:['手つなぎ大車輪',46,5,36,'空中 ↓↘→＋攻撃','air-command','hadou'],
 trioDive:['順番とび蹴り',49,6,36,'空中 →↓↘＋攻撃','air-command','dp'],
 trioSpin:['ワンコダブルラリアット',92,8,78,'必殺 → 連打で加速','ground','spin'],
 trioParade:['もふもふ大行進',111,13,97,'奥義','ground','ult']
};
const ground={},air={};
for(const [id,[name,duration,start,end,command,group,slot]] of Object.entries(moves)){
 (group==='ground'?ground:air)[slot]=id;
 G.publishedCatalog.rows.push({hero:'trio',group,slot,id,level:1,name,duration,active:[start,end],command});
}
G.publishedCatalog.costs.trio=[{level:1,ground:1,air:1}];
G.playerCtl.MOVES.trio={...G.playerCtl.MOVES.shima,stats:{hp:1,atk:1,spd:1,jump:1}};
function install(api){
 for(const [id,[name,dur,start,end]] of Object.entries(moves))
  api.ATK[id]={name,dur,act:[start,end],fist:true,reach:94,hh:90,kb:2,len:45,trail:'#ffbc71',from:0,to:1,dmg:6,trio:true,
   combo:id==='trioPaw'?1:0,special:!['trioPaw','trioAir'].includes(id),ultMove:id==='trioParade'};
 api.SPECIAL_BASE.trio={...ground,up:'trioRise',du:'trioRise'};api.SPECIAL_UP.trio={};
 api.AIR_SPECIAL.trio=air;api.AIR_ULT.trio='trioParade';
}
function request(actor,ctx){
 if(actor.type!=='trio')return false;
 ctx.ref.player.spinTap=true;return true;
}
function step(c){
 const p=c.p;if(p.kind!=='trio')return false;
 const tap=p.spinTap;p.spinTap=false;
 const free=['idle','walk','jump'].includes(p.state),flying=p.z>0||p.state==='jump';
 let a=p.state==='attack'?p.atk:null;
 if(p.hp<=0)return false;
 if(c.pressed.atk&&c.rotation()&&(free||a?.def.trio&&!a.def.ultMove)){
  c.consume();c.pressed.atk=false;
  if(p.dim>=1){c.ult('trioParade',1);p.atk.air=flying;return true;}
  G.bus.emit('controlHint',{text:'奥義ストックが足りません'});
 }
 if(free&&(tap||c.pressed.atk&&!c.keys.grab&&!c.pressed.grab)){
  const cmd=c.command(),k=c.keys;
  const id=tap?'trioSpin':flying?air[cmd]||'trioAir':ground[cmd]||
   (k.down?'trioSlide':k.up?'trioRise':(p.facing>0?k.right:k.left)?'trioToss':'trioPaw');
  c.consume();c.pressed.atk=false;c.attack(id);p.atk.air=flying;p.atkHeld=true;
  if(tap)p.invuln=Math.max(p.invuln,10);return true;
 }
 if(!a?.def.trio)return false;
 const t=++a.t,id=a.type,f=p.facing,press=c.pressed.atk;
 c.pressed.atk=false;p.invuln=Math.max(0,p.invuln-1);p.sgCd=Math.max(0,p.sgCd-1);
 if(t===1){a.lo=c.left;a.hi=c.right;a.start=p.z;a.angle=0;a.boost=0;a.flights=[];a.seen=new Map();}
 const move=v=>p.x=clamp(p.x+v*f,c.left,c.right);
 const valid=e=>e&&!e.dead&&!e.protected&&!e.grabbedBy&&e.hp>0&&c.enemies.includes(e);
 function hit(e,d,k=1,fall=false,bind=0){
  const hp=e.hp;
  c.damage(e,Math.max(1,Math.round(d*(p.atkMul||1)*(a.evo||1)*(c.weapon?.dmg||1))),f*k,fall);
  if(e.hp>=hp)return false;
  if(bind&&e.controlled&&!e.dead&&!e.target?.def?.boss){
   e.state='hurt';e.hurtTimer=bind;e.vx=e.vz=0;
  }
  return true;
 }
 function sweep(d,reach,gap,k=1,fall=false,behind=25,height=95){
  for(const e of c.enemies){
   const x=(e.x-p.x)*f;
   if(!valid(e)||x< -behind||x>reach||Math.abs(e.y-p.y)>67||Math.abs(e.z-p.z)>height||t-(a.seen.get(e)??-999)<gap)continue;
   if(hit(e,d,k,fall))a.seen.set(e,t);
  }
 }
 const active=t>=a.def.act[0]&&t<=a.def.act[1];
 if(id==='trioPaw'||id==='trioAir'){
  if(t===a.def.act[0])for(let i=0;i<3;i++)sweep(a.air?1.5:6,96,0,i===2?3:0);
 }else if(id==='trioSpin'){
  if(tap||press)a.boost=Math.min(7,a.boost+1);
  a.angle+=.19+.052*a.boost;
  if(active){if(c.keys.left||c.keys.right)move((c.keys.right?1:-1)*f*2.8);sweep(6,121,13-a.boost,2,false,121);}
 }else if(id==='trioToss'){
  if(press&&t<=23)a.second=true;
  if(t===6||t===20&&a.second)a.flights.push({x:p.x,age:0});
  for(const b of a.flights){
   b.age++;
   if(b.age<=23){
    if(b.target){if(valid(b.target))b.x=b.target.x;else b.age=24;}
    else{
     b.x=clamp(b.x+f*14,c.left,c.right);
     for(const e of c.enemies)if(valid(e)&&Math.abs(e.x-b.x)<31&&Math.abs(e.y-p.y)<60&&Math.abs(e.z-p.z)<80&&hit(e,14,0,false,35)){
      b.target=e;b.x=e.x;break;
     }
    }
   }
  }
 }else if(id==='trioSlide'&&active){move(10);sweep(17,93,99,7,true);}
 else if(id==='trioRush'&&active){move(11);sweep(8,105,7,4);}
 else if(id==='trioCloud'&&active){
  if(!a.victim&&t<=21){
   move(13);
   for(const e of c.enemies)if(valid(e)&&Math.abs(e.x-p.x-35*f)<47&&Math.abs(e.y-p.y)<57&&Math.abs(e.z-p.z)<65&&hit(e,4,0,false,12)){
    a.victim=e;a.caught=t;break;
   }
  }
  const e=a.victim;
  if(valid(e)&&Math.abs(e.x-p.x)<105&&Math.abs(e.y-p.y)<75){
   a.cx=(e.x-p.x)*f/60;
   if((t-a.caught)%4===0&&t>a.caught)hit(e,5,0,false,10);
   if(t===46)hit(e,13,10,true);
   if(t%3===0){
    G.fx?.burst?.('smoke',e.x/60,c.actor.y+.58,c.actor.z,{count:6,scale:1.35});
    G.fx?.burst?.('paws',e.x/60+.41*Math.cos(t),c.actor.y+.96,c.actor.z,{count:2,scale:.8});
   }
  }else a.cx=null;
 }else if(id==='trioRise'&&active){
  if(t===10)p.vz=12;move(4);sweep(12,101,6,2,false,20,124);
 }else if(id==='trioWheel'&&active){move(8);sweep(9,107,6,3,false,107,128);}
 else if(id==='trioDive'){
  if(t===6||t===17||t===28){move(32);sweep(13,119,1,3,t===28,32,400);}
 }else if(id==='trioParade'){
  p.invuln=Math.max(4,p.invuln);
  if(active)for(let i=0;i<6;i++){
   const u=(t-13-i*8)/44;if(u<0||u>1)continue;
   const x=a.lo-90+(a.hi-a.lo+180)*u;
   for(const e of c.enemies)if(valid(e)&&e.x>=a.lo-30&&e.x<=a.hi+30&&Math.abs(e.x-x)<Math.max(58,(a.hi-a.lo+180)/80)&&!((a.seen.get(e)||0)&(1<<i))){
    if(hit(e,14,1,i===5))a.seen.set(e,(a.seen.get(e)||0)|(1<<i));
   }
  }
 }
 if((id==='trioDive'&&t<28)||(id==='trioWheel'&&t<26))p.vz=0;
 else if(id==='trioDive'&&t===28){p.z=p.vz=0;}
 else if(p.z>0||p.vz>0){p.z+=p.vz;p.vz-=.62;if(p.z<=0)p.z=p.vz=0;}
 if(t>=a.def.dur){p.atk=null;p.state=p.z>0?'jump':'idle';p.atkHeld=true;}
 return true;
}
// The two smaller rigs have no collision or input of their own.
const colors=[0xfb5958,0x39abed,0xffbd21],cloth=[],collar=new T.TorusGeometry(.19,.047,6,16);
collar.userData.shared=true;
function dress(r,opts,build){
 const i=opts.pup||0;
 const band=new T.Mesh(collar,cloth[i]||=new T.MeshStandardMaterial({color:colors[i]}));
 band.rotation.x=pi/2;band.position.y=.205;r.n.hips.add(band);
 if(i)return;
 r.brothers=[1,2].map(pup=>{
  const b=build('trio',{pup});b.scale=pup===1?.74:.68;
  r.root.add(b.root);return b;
 });
}
// Batch the eighteen guest dogs, keeping one draw per body part.
function parade(r,e,a){
 if(!r.pack){
  const b=r.brothers[0],pack=r.pack=new T.Group();
  b.root.updateWorldMatrix(true,true);
  const inv=b.root.matrixWorld.clone().invert();
  b.root.traverseVisible(o=>{
   if(!o.isMesh||o.userData.isOutline)return;
   const m=new T.InstancedMesh(o.geometry,o.material,18);
   m.frustumCulled=false;m.userData.local=inv.clone().multiply(o.matrixWorld);
   m.userData.step=o.parent===b.n.legL?1:o.parent===b.n.legR?-1:0;
   pack.add(m);
  });
  r.root.add(pack);
 }
 const pack=r.pack;pack.visible=true;
 const stamp=new T.Object3D(),mx=new T.Matrix4();let count=0;
 for(let i=0;i<6;i++){
  const u=(a.t-13-i*8)/44;if(u<0||u>1)continue;
  for(let j=-1;j<=1;j++){
   const beat=a.t*.52+i+j;
   stamp.position.set((a.lo-90+(a.hi-a.lo+180)*u)/60-e.x-.36*Math.abs(j),.25*Math.abs(Math.sin(beat))-e.y+(e._publishedCtx?.floor||0),j*1.48-e.z+.21*Math.cos(beat));
   stamp.scale.set((e.face||1)*1.07,1+.1*Math.sin(beat),1);
   stamp.rotation.z=.16*Math.cos(beat);stamp.updateMatrix();
   for(const m of pack.children){
    mx.multiplyMatrices(stamp.matrix,m.userData.local);
    mx.elements[12]+=m.userData.step*.13*Math.sin(beat);
    m.setMatrixAt(count,mx);
   }
   count++;
  }
 }
 for(const m of pack.children){m.count=count;m.instanceMatrix.needsUpdate=true;}
}
function pose(r,e,dt){
 const a=e.refAttack?.def?.trio&&e.refAttack.t?e.refAttack:null,t=a?.t||0,id=a?.type,f=e.face||1;
 if(r.pack)r.pack.visible=false;
 const run=Math.abs(e.vx||0)>.01,beat=(e.animT||0)*.26;
 for(let i=0;i<3;i++){
  const b=i?r.brothers[i-1]:r,s=i===1?-1:1;
  if(i){b.setAlpha(r.alpha);b.update(e,dt);}
  const n=b.n,body=n.mir;
  if(!id){
   n.neck.rotation.y-=.36+.05*i;
   n.neck.rotation.x+=.072*Math.sin(beat*.32+i*2)+.08*(i===1?-1:i===2?1:0);
  }
  let x=i?s*1.04:0,y=i?.045*Math.abs(Math.sin(beat+i)):0,z=i?-.39:0,roll=0,yaw=0;
  const k=clamp(Math.min(t/7,((a?.def.dur||0)-t)/9),0,1);
  if(id==='trioSpin'||id==='trioWheel'||id==='trioSlide'){
   n.yaw.rotation.y=0;n.hips.rotation.y=0;n.act.rotation.z=0;
  }
  if(i&&run)y+=.1*Math.abs(Math.sin(beat*2+i));
  if(id==='trioSpin'){
   if(i){
    x=s*.63*Math.cos(a.angle);z=s*.63*k*Math.sin(a.angle)-.39*(1-k);
    y+=k*.35;yaw=-a.angle+(s<0?pi:0);roll=-.92*k;
   }else{yaw=-a.angle-pi/2;n.armL.rotation.x=-1.6;n.armR.rotation.x=1.6;}
  }else if(id==='trioToss'&&!i){
   // The eldest draws the paw back, releases on the actual throw frame,
   // then reaches with the opposite paw on a second press.
   const left=a.second&&t>=14,frame=t-(left?20:6);
   const wind=clamp((frame+6)/5,0,1),cast=clamp((frame+2)/3,0,1);
   const settle=1-clamp((frame-1)/7,0,1),u=wind*settle;
   yaw=(left?-1:1)*u*(1.1*cast-.5);roll=u*(.28-.52*cast);
   const arm=left?n.armL:n.armR,free=left?n.armR:n.armL;
   arm.rotation.z=(2.8-1.56*cast)*u;free.rotation.z=(1.28-1.65*cast)*u;
   n.legL.rotation.z=.45*cast*settle;n.legR.rotation.z=-.28*u;
  }else if(id==='trioToss'&&i){
   const q=a.flights?.[i-1];
   if(q){const w=clamp((33-q.age)/10,0,1);
    x+=(f*(q.x/60-e.x)-x)*w;y=w*(q.target?.32+.06*Math.sin(t*2):.82*Math.sin(pi*q.age/33));
    roll=w*(q.target?-.65:-.14*q.age);z=.32*w;}
  }else if(id==='trioSlide'){
   roll=1.57*k;y=.31*k;z=(i-1)*.48;
   n.legR.rotation.z=.55*Math.cos(t);n.legL.rotation.z=-n.legR.rotation.z;
  }else if(id==='trioCloud'&&a.cx!=null){
   const v=t*.26+i*2*pi/3;x=a.cx+.61*Math.cos(v);z=.58*Math.sin(v);yaw=pi-v;y=.19*Math.abs(Math.sin(t+i));
   n.armR.rotation.z=1.5+Math.sin(t+i);
  }else if(id==='trioRush'){
   n.armR.rotation.z=t*.61+i;n.armL.rotation.z=t*.61+i+pi;roll=-.22*k;
   y=.14*Math.abs(Math.sin(t*.52+i));
  }else if(id==='trioRise'){
   const stack=clamp(Math.min(t/8,(26-t)/10),0,1);
   if(i){x*=1-stack;y+=stack*((i===1?0:.65)-(e.y-(e._publishedCtx?.floor||0)));z*=1-stack;}
   else{y+=stack*Math.max(0,1.31-t*.012-Math.max(0,e.y-(e._publishedCtx?.floor||0)));n.armR.rotation.z=3*k;}
  }else if(id==='trioWheel'){
   const u=i*2*pi/3-t*.25;
   x=x*(1-k)+.68*k*Math.cos(u);y=k*(.55+.68*Math.sin(u));z*=1-k;
   roll=u-pi/2;n.armL.rotation.z=-1.35;n.armR.rotation.z=1.35;
  }else if(id==='trioDive'){
   const q=clamp((t-11*i)/6,0,1);
   y=(a.start||0)/60*(1-q)-Math.max(0,e.y-(e._publishedCtx?.floor||0));x+=.55*q*k;
   roll=.74*k;n.legR.rotation.z=.81*k;
  }else if(id==='trioPaw'||id==='trioAir'){
   const punch=Math.max(0,1-Math.abs(t-a.def.act[0])/7);
   x=x*(1-punch)+punch*(i?.35:1.08);z=i?s*.54:0;
   const left=i===1,lead=left?n.armL:n.armR,guard=left?n.armR:n.armL;
   lead.rotation.z=.25+(1.33+.23*i)*punch;guard.rotation.z=1.39-1.54*punch;
   yaw=(left?-1:1)*(.82*punch-.37);roll=(i===2?.25:-.23)*punch;
   n.legL.rotation.z=.51*punch;n.legR.rotation.z=-.36*punch;
   y+=i===2?.44*punch:i===1?.15*punch:0;
  }else if(id==='trioParade'){
   // Three slightly offset cheers as the guests cross the arena.
   const cheer=Math.max(0,Math.sin(t*.28-i*.85))*k;
   y+=.25*cheer;roll=s*.15*cheer;
   n.armL.rotation.z=n.armR.rotation.z=1.5*k+1.26*cheer;
   n.legL.rotation.z=.6*cheer;n.legR.rotation.z=-.48*cheer;
  }
  body.position.set(f*x,y,z);body.rotation.set(0,f*yaw,f*roll,'YXZ');
 }
 if(id==='trioParade'&&t>0)parade(r,e,a);
 linkPaws(r,id,t);
}
// Stretch the actual sleeves to a shared handhold, using each dog's current pose.
const down=new T.Vector3(0,-1,0),point=new T.Vector3(),other=new T.Vector3();
function reach(arm,target){
 const local=arm.parent.worldToLocal(target.clone()).sub(arm.position);
 arm.scale.y=clamp(local.length()/.17,.8,6);
 arm.quaternion.setFromUnitVectors(down,local.normalize());
}
function linkPaws(r,id,t){
 const all=[r,...r.brothers];
 for(const b of all)b.n.armL.scale.y=b.n.armR.scale.y=1;
 if(id==='trioSpin'&&t>=5&&t<=85){
  for(const [j,b] of r.brothers.entries()){
   b.n.hips.localToWorld(point.set(-.245,.19,0));
   reach(j?r.n.armL:r.n.armR,point);
  }
 }else if(id==='trioWheel'&&t>=5&&t<=38){
  for(let i=0;i<3;i++){
   const left=all[i].n.armL,right=all[(i+1)%3].n.armR;
   left.getWorldPosition(point);right.getWorldPosition(other);
   point.lerp(other,.5);reach(left,point);reach(right,point);
  }
 }
}
G.trio={install,request,step,dress,pose};
})();

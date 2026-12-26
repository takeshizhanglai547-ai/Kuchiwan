'use strict';
// Main game only. The original character rigs use +X forward and the grip's +Y along the blade.
// Every pose is sampled on the same simulation clock as the hit. A freeze holds the grip and trail too.
const heroAction=(()=>{
 const ease=(x,a,b)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t)};
 const amber=0xffad3b,mint=0x54ffd5,ice=0x69f1ff,lilac=0xea9aff;
 const rot=new T.Euler(),q=new T.Quaternion(),inv=new T.Quaternion(),tip=new V(),base=new V();
 const fx=group(),circle=group(fx),bow=group(fx),aura=group(fx);
 const lights=new Map();
 function bright(owner,kind,c,x,y,z,w,h=w,d=w,rz=0){
  const o=mesh(owner,kind,c,x,y,z,w,h,d,rz);
  if(!lights.has(c))lights.set(c,new T.MeshBasicMaterial({color:c}));
  o.material=lights.get(c);return o
 }
 // Cast seal, star staff halo and six orbiting sparks.
 for(const r of [.77,1]){
  const rim=new T.Mesh(new T.RingGeometry(r-.024,r,48),new T.MeshBasicMaterial({color:r===1?lilac:0xfff3aa,side:T.DoubleSide}));
  rim.rotation.x=-PI/2;circle.add(rim)
 }
 for(let j=0;j<6;j++){
  const a=j*PI/3;
  bright(circle,'star',j%2?lilac:0xffffb1,cos(a),0,sin(a),.13).rotation.set(-PI/2,0,-a);
  bright(circle,'box',0xffebff,.38*cos(a),0,.38*sin(a),.022,.018,1.33).rotation.y=-a;
  bright(aura,'spark',j%2?0xffdf44:0xffaaff,cos(a)*.32,sin(a)*.32,0,.092)
 }
 bright(aura,'ring',0xffe6f6,0,0,0,.225,.225,.076);
 bright(aura,'star',0xfffbc4,0,0,0,.158);
 // Bow has a flexible string. Its center follows the drawing paw until release.
 const tips=[-1,1].map(s=>bright(bow,'pole',0xfff7b6,0,s*.3,0,.012,.6,.012));
 const arrow=group(bow);
 bright(arrow,'pole',0xffc641,.42,0,0,.024,.88,.024,-PI/2);
 bright(arrow,'cone',0xdbffff,.95,0,0,.096,.28,.096,-PI/2);
 bright(arrow,'stone',mint,.08,0,0,.17,.067,.075);
 // Reused dynamic strip. Inner-edge and tip positions come from the real grip transform.
 const samples=Array.from({length:10},()=>({a:new V(),b:new V(),t:-1}));
 let count=0,lastId=-1;
 const stripGeo=new T.BufferGeometry(),xyz=new T.BufferAttribute(new Float32Array(90),3),colors=new T.BufferAttribute(new Float32Array(90),3),indices=[];
 for(let i=1;i<samples.length;i++)for(let j=0;j<2;j++){
  const k=3*i+j;indices.push(k-3,k-2,k,k-2,k+1,k)
 }
 stripGeo.setAttribute('position',xyz);stripGeo.setAttribute('color',colors);stripGeo.setIndex(indices);
 const strip=new T.Mesh(stripGeo,new T.MeshBasicMaterial({vertexColors:true,depthWrite:false,side:T.DoubleSide,transparent:true}));
 strip.frustumCulled=false;fx.add(strip);
 const hue=new T.Color(),white=new T.Color(0xfff7c9);
 function trail(a,color,from,to){
  if(a.uid!==lastId){count=0;lastId=a.uid;hue.setHex(color)}
  if(count===samples.length){samples.push(samples.shift());count--}
  const s=samples[count++];s.t=time;s.a.copy(from);s.b.copy(to)
 }
 function paintTrail(){
  while(count&&time-samples[0].t>.149){samples.push(samples.shift());count--}
  strip.visible=count>1;if(!strip.visible)return;
  for(let i=0;i<count;i++){
   const {a,b,t}=samples[i],k=clamp(1-(time-t)/.15);
   for(let j=0;j<3;j++){
    const n=i*3+j,w=j===2?1:1-k*(j===1?.14:.68),c=j===2?white:hue;
    xyz.setXYZ(n,mix(a.x,b.x,w),mix(a.y,b.y,w),mix(a.z,b.z,w));
    colors.setXYZ(n,c.r,c.g,c.b)
   }
  }
  strip.material.opacity=.87*clamp(1-(time-samples[count-1].t)/.15);
  xyz.needsUpdate=colors.needsUpdate=true;
  stripGeo.setDrawRange(0,12*(count-1))
 }
 // A radial fissure pattern hugs uneven terrain. Use one geometry for every impact.
 const cracks=new T.BufferGeometry(),coords=new T.BufferAttribute(new Float32Array(9*4*6*3),3);
 cracks.setAttribute('position',coords);
 const fault=new T.Mesh(cracks,new T.MeshBasicMaterial({color:0xffc540,transparent:true,side:T.DoubleSide,depthWrite:false}));
 fx.add(fault);fault.frustumCulled=false;
 let crackTime=-2;
 function quake(a,{x,z}){
  const y=floorAt(x,z),r=a.action==='ult'?4.65:a.tech||a.action==='special'?3.35:2.22;
  if(p.y>y+1.3)return;
  let n=0;
  const vertex=(u,v)=>coords.setXYZ(n++,u,floorAt(u,v)+.082,v);
  for(let i=0;i<9;i++){
   const t=i*TAU/9+p.dir,c=cos(t),s=sin(t);
   let ax=x,az=z,aw=.092;
   for(let j=1;j<=4;j++){
    const d=r*j*.25*(.89+.11*sin(i*7)),off=.178*sin(j*3.6+i);
    const bx=x+c*d+s*off,bz=z+s*d-c*off,bw=aw*.63;
    vertex(ax+s*aw,az-c*aw);vertex(ax-s*aw,az+c*aw);vertex(bx+s*bw,bz-c*bw);
    vertex(ax-s*aw,az+c*aw);vertex(bx+s*bw,bz-c*bw);vertex(bx-s*bw,bz+c*bw);
    ax=bx;az=bz;aw=bw
   }
   const o=mesh(scene,'stone',i%2?0xba7a4e:0xffc764,x+c*.44,y+.21,z+s*.44,.14);
   particles.push({o,vx:c*3.4,vz:s*3.4,vy:2.5+abs(s)*1.7,life:.52})
  }
  coords.needsUpdate=true;crackTime=time;
  ripple(x,y+.095,z,r,amber,.34);burst(x,y+.3,z,0xff913d,10);
  if(!data.lightFX&&!matchMedia('(prefers-reduced-motion: reduce)').matches)shake=Math.max(shake,r*.061);
  if(!impact.visible)sound('hit')
 }
 function faceWeapon(n,azimuth,elevation,roll){
  // Counter-rotate the wrist so preceding torso and elbow movement cannot turn a strike off-target.
  inv.copy(n.act.quaternion).multiply(n.hips.quaternion).multiply(n.armR.quaternion).multiply(n.handR.quaternion).invert();
  q.setFromEuler(rot.set(0,-azimuth,elevation-PI/2,'YXZ'));
  q.multiply(twistQ.setFromAxisAngle(axis,roll));
  n.wpn.quaternion.copy(inv.multiply(q))
 }
 const axis=new V(0,1,0),downAxis=new V(0,-1,0),twistQ=new T.Quaternion();
 const contacts=[.39,.33,.45,.49,.43];
 const contact=i=>contacts[i];
 const phase=a=>{
  const t=clamp(a.t/a.d),h=a.hitAt;
  return t<h?t*.33/h:.33+.67*(t-h)/(1-h)
 };
 function reset(){
  aura.visible=circle.visible=bow.visible=false;
  if(hero?.n.wpn)hero.n.wpn.visible=true
 }
 function finish(){
  reset();count=0;strip.visible=false
 }
 function poseAttack(a,i){
  const n=hero.n,k=phase(a),ult=a.action==='ult',large=ult||a.action==='special'||a.tech;
  const rise=ease(k,0,.16),away=ease(k,.61,1),hold=rise*(1-away),swing=ease(k,.15,.5);
  const charge=rise*(1-ease(k,.17,.33)),strike=ease(k,.16,.33)*(1-ease(k,.36,.84));
  const side=p.chain%2?1:-1,up=a.slot==='up'||a.slot==='dp';
  const fresh=a.fired&&!a.visualReleased;
  if(fresh)a.visualReleased=true;
  if(i===0){
   // Cross-cuts alternate their direction; launchers climb from the hip. Fourth cut cleaves down.
   const overhead=p.chain===4&&!a.slot&&!large,spin=ult||a.air&&a.slot==='du';
   const angle=side*(1.94-3.89*swing);
   const az=spin?1.94-TAU*ease(k,.14,.74):overhead?.15:angle;
   const elevation=overhead?mix(1.91,-.25,ease(k,.16,.35)):up?mix(-.37,1.14,swing):mix(.02+side*.35,.11-side*.26,swing);
   const twist=spin?-az:overhead?-.25+strike*.44:-az*.49;
   n.hips.rotation.set(-.12*side*hold,twist*hold,.2*charge-.34*strike);
   n.neck.rotation.y=spin?0:-twist*hold*.65;
   n.act.rotation.z=0;n.act.position.x=.15*strike-.066*charge;
   n.armR.rotation.set(-.76+.37*strike,.18,1.14+.69*hold+.75*charge);
   n.armL.rotation.set(.69,-.5,.54+.3*charge-.78*strike);
   n.legR.rotation.z=.48*hold;n.legL.rotation.z=-.47*hold;
   n.wpn.scale.set(1.44,1.34+hold*(large?1.28:.89),1.41);
   faceWeapon(n,mix(.7,az,hold),mix(.34,elevation,hold),.31*side);
   if(k>.12&&k<(spin?.75:.56)){
    hero.base.getWorldPosition(base);hero.tip.getWorldPosition(tip);
    trail(a,ice,base,tip)
   }
  }else if(i===1){
   // A jab, reverse punch, high kick and spinning finish. Keep command-specific throws and kicks.
   const kick=up||a.slot==='down'||(!a.slot&&p.chain===3&&a.action==='hit');
   const rapid=ult||a.action==='special'||['dash','hadou'].includes(a.slot);
   const swingTime=rapid?Math.max(0,(k-.33)/.128+1):1;
   const jab=rapid?cos(PI*(swingTime-1))*ease(k,.14,.33)*(1-away):side*strike;
   if(!a.tech){
    n.hips.rotation.set(-.17*jab,.88*jab-.37*side*charge,-.27*strike);
    n.neck.rotation.y=-.64*jab;
    n.act.position.x=.19*strike-.056*charge;n.act.rotation.z=0;
    for(const [arm,s] of [[n.armR,1],[n.armL,-1]]){
     const punch=clamp(jab*s);
     arm.rotation.set(-s*(.74-.58*punch),s*.29,.55+1.27*punch);
     arm.scale.set(1+.3*punch,1+1.11*punch,1+.3*punch)
    }
    if(kick){n.legR.rotation.z=2.07*strike;n.hips.rotation.z=.42*strike}
   }
   if(k>.15&&k<.69){
    const limb=kick?n.legR:jab>0?n.armR:n.armL;
    limb.getWorldPosition(base);limb.localToWorld(tip.set(.13,-.28,0));
    tip.sub(base).multiplyScalar(1.82).add(base);trail(a,amber,base,tip)
   }
  }else if(i===2){
   const send=ease(k,.22,.36),casting=rise*(1-away);
   n.act.rotation.z=0;n.act.position.y=.55+(large?.18:.065)*charge;
   n.hips.rotation.set(.12*hold,-.6*charge+.52*strike,.24*charge-.36*strike);
   n.neck.rotation.y=.37*charge-.33*strike;n.neck.rotation.z=.15*charge;
   n.armR.rotation.set(-.97+.52*strike,-.26,1.18+1.36*charge+.55*strike);
   n.armL.rotation.set(.93,.2,.35+1.41*charge+.95*strike);
   n.wpn.scale.setScalar(1.5+.26*casting);
   faceWeapon(n,.34+.58*charge,mix(.95,1.42,charge)-.81*strike,.3);
   hero.tip.getWorldPosition(tip);
   aura.visible=k<.65;aura.position.copy(tip);aura.rotation.copy(cam.rotation);aura.rotateZ(k*TAU);
   aura.scale.setScalar((.47+rise*.95+.71*send)*(1-ease(k,.33,.63)));
   circle.visible=true;circle.position.set(p.x,floorAt(p.x,p.z)+.14,p.z);
   circle.rotation.y=k*2.4;circle.scale.setScalar((large?2.14:1.08)*hold);
   if(fresh){burst(tip.x,tip.y,tip.z,lilac,large?11:5);ripple(tip.x,tip.y,tip.z,large?.92:.5,lilac,.29)}
  }else if(i===3){
   const spin=a.slot==='dash',lift=a.slot==='up',tackle=['down','hadou'].includes(a.slot);
   const down=ease(k,.153,.334),drop=down*(1-ease(k,.49,.89));
   const theta=spin?TAU*ease(k,.18,.78):0;
   n.hips.rotation.set(-.14*hold,-.5*charge+.38*drop+theta,.32*charge-.48*drop);
   n.neck.rotation.set(0,.21*charge-.32*drop,.22*drop);
   n.act.rotation.z=0;n.act.position.set(.13*drop-.084*charge,.55+.06*charge-.04*drop,0);
   n.armR.rotation.set(-.8+.48*drop,-.15,1.36+1.24*charge-.18*drop);
   n.armL.rotation.set(.36,-.66,1.24+1.08*charge+.22*drop);
   n.legL.rotation.z=.62*hold;n.legR.rotation.z=-.47*hold;
   n.wpn.scale.setScalar(1.39+hold*(large?.36:.20));
   const elevation=lift?mix(-.2,1.55,down):spin||tackle?.071:mix(.7,1.86,charge)-.82*drop;
   const bearing=.13+.73*charge-theta;
   faceWeapon(n,bearing,elevation,0);
   // Adjust just the final wrist angle at impact to seat the hammer head on the hillside.
   const slam=!spin&&!lift&&!tackle;
   if(slam&&drop>0&&p.grounded){
    hero.tip.getWorldPosition(tip);
    const size=n.wpn.scale.x*hero.scale;
    const dy=floorAt(tip.x,tip.z)+.174*size-tip.y;
    const seat=Math.asin(clamp(sin(elevation)+dy/(.72*size),-.65,.68));
    faceWeapon(n,bearing,mix(elevation,seat,drop**3),0)
   }
   if(k>.14&&k<(spin?.8:.46)){
    hero.base.getWorldPosition(base);hero.tip.getWorldPosition(tip);
    trail(a,amber,base,tip)
   }
   if(fresh&&slam)quake(a,hero.tip.getWorldPosition(tip))
  }else{
   const draw=ease(k,.01,.3)*(1-ease(k,.315,.373)),recoil=ease(k,.33,.4)*(1-ease(k,.4,.7));
   const sky=a.slot==='du'||ult;
   n.wpn.visible=false;
   n.hips.rotation.set(0,.85*hold,-.06*hold+.16*recoil);
   n.neck.rotation.y=-.72*hold;
   n.armR.rotation.set(-.29,.61,1.39+.39*hold);
   n.armL.rotation.set(.44,.1,1.4-1.68*draw);
   bow.visible=true;bow.rotation.set(-.31,p.dir,sky?.66:0,'YXZ');
   n.handR.getWorldPosition(bow.position);
   bow.scale.setScalar(1+.12*hold);
   for(let j=0;j<2;j++){
    const s=2*j-1,dx=.44*draw+.1-.07*recoil;
    tips[j].position.set(-.2-dx/2,.31*s,0);
    tips[j].scale.y=hypot(dx,.62);tips[j].rotation.z=-s*atan2(dx,.62)
   }
   arrow.visible=k<.34;arrow.position.x=-.3-.44*draw;
   // The near paw holds the grip. The other paw draws the nock, then recoils.
   if(k<.38){
    bow.localToWorld(base.set(arrow.position.x,0,0));n.hips.worldToLocal(base);base.sub(n.armL.position);
    const reach=clamp(base.length()/.175,1,2.1);
    n.armL.quaternion.setFromUnitVectors(downAxis,base.normalize());
    n.armL.scale.y=reach
   }
  }
 }
 for(let i of [-1,1]){
  for(let j=0;j<3;j++){
   const x=[0,-.06,-.22,-.2],y=[0,.26,.49,.62];
   const u=x[j+1]-x[j],v=y[j+1]-y[j];
   mesh(bow,'pole',j===2?0xffc652:0xb15e28,x[j]+u*.5,i*(y[j]+v*.5),0,.036,hypot(u,v)+.024,.036,-i*atan2(u,v))
  }
 }
 function step(a){
  reset();
  const n=hero.n;
  n.armL.scale.setScalar(1);n.armR.scale.setScalar(1);
  const i=data.hero;
  if(n.wpn)n.wpn.scale.setScalar([1.34,1,1.5,1.39,1.24][i]);
  if(a?.action&&a.t<a.d)poseAttack(a,i);
  paintTrail();
  fault.visible=time-crackTime<.44;
  if(fault.visible)fault.material.opacity=1-ease(time-crackTime,.12,.44)
 }
 finish();fault.visible=false;
 return {contact,phase,step,finish}
})();

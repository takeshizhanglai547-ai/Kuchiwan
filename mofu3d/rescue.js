'use strict';
// After leaving combat an actor remains visible for its recoil, then becomes a friendly dog.
const rescues=(()=>{
 const live=[],cache=new Map();
 const coats=[
  [0xffdc97,0xae582c,0xe86342],[0xfff3df,0xdd9772,0xff7698],
  [0xf5bb68,0x8b503b,0x5099db],[0xfdf2dc,0x785451,0x21baa0],
  [0xffe1bc,0xbb7443,0xa77af2],[0xffc9a3,0xd26948,0x609eef]
 ];
 const words=['ありがとう！','たすかったよ！','ありがとワン！','ありがとっ！','たすけてくれて ありがとう！','どうも ありがとう！'];
 const bosses=['お花を ありがとう！','ありがとう、元気だよ！','ありがとうだワン！','助けてくれて ありがとう！','ありがと、ぽかぽか！','ありがとう、安心したよ！','ともだちに なってくれて ありがとう！'];
 const ink=0x4e302b,white=0xfff9e8;
 function pieces(id,crown){
  const key=id+':'+crown;
  if(cache.has(key))return cache.get(key);
  const [fur,ear,ribbon]=coats[id];
  function part(fn){
   const b=G.look.builder();
   const add=(k,c,x,y,z,w,h=w,d=w,rz=0,rx=0)=>b.add(shapes[k],c,[x,y,z],[rx,0,rz],[w,h,d]);
   fn((...v)=>add('s',...v),add);
   const mesh=b.mesh({outline:.009,outlineColor:0x714135});
   return mesh
  }
  const face=part((ball,add)=>{
   ball(fur,0,0,0,.51,.445,.435);
   ball(white,0,-.098,.39,.251,.158,.079);
   for(const side of [-1,1]){
    ball(fur,side*.354,-.119,.143,.17,.153,.16);
    ball(0xff98a0,side*.333,-.078,.323,.091,.051,.035);
    // Smile arcs are geometry so they stay visible from an elevated camera.
    for(let j=-3;j<=3;j++)ball(ink,side*.195+j*.023,.052+.057*(1-j*j/9),.411-side*j*.011,.022,.024,.023);
    ball(ear,side*.41,.216,0,.132,.119,.131)
   }
   ball(ink,0,-.057,.482,.064,.043,.026);
   ball(ink,0,-.144,.475,.096,.061,.019);
   ball(0xff7b8e,0,-.185,.488,.057,.062,.016);
   ball(white,-.025,-.04,.507,.014);
   ball(fur,-.026,.408,.058,.14,.098,.13,-.26);
   if(crown){
    add('pole',gold,0,.495,0,.186,.096,.186);
    for(let j=-1;j<=1;j++){add('cone',gold,j*.11,.594,.042,.087,.183,.078,-.4*j);ball(0xffed87,j*.139,.683,.042,.033)}
    ball(0x72efff,0,.49,.18,.048)
   }else if(id%2){
    for(let i=0;i<5;i++)ball(ribbon,-.34+sin(i*TAU/5)*.073,.303+cos(i*TAU/5)*.073,.226,.056);
    ball(gold,-.34,.303,.282,.046)
   }
  });
  const torso=part((ball,add)=>{
   ball(fur,0,.35,-.101,.33,.285,.391);
   ball(white,0,.317,.209,.198,.199,.093);
   add('pole',ribbon,0,.512,.046,.294,.093,.29);
   ball(gold,0,.427,.335,.066,.071,.032);
  });
  const paw=part(ball=>{ball(fur,0,-.08,0,.104,.16,.115);ball(white,0,-.165,.034,.106,.087,.119)});
  const flap=part(ball=>{ball(ear,0,-.146,.039,.133,.257,.137);ball(ear,.022,-.288,.06,.132,.13,.117)});
  const tail=part(ball=>{ball(fur,0,.118,-.117,.106,.186,.119,0,-.7);ball(white,0,.253,-.178,.103,.125,.104)});
  const kit={face,torso,paw,flap,tail};cache.set(key,kit);return kit
 }
 function puppy(id,big){
  const kit=pieces(id,big),root=group(),body=group(root),head=group(body);
  body.add(kit.torso.clone());head.add(kit.face.clone());head.position.set(0,.857,.098);
  const ears=[],feet=[],tail=kit.tail.clone();body.add(tail);tail.position.set(0,.332,-.376);
  for(const side of [-1,1]){
   let ear=kit.flap.clone();head.add(ear);ear.position.set(.448*side,.21,.007);ears.push(ear);
   for(const end of [-1,1]){let paw=kit.paw.clone();body.add(paw);paw.position.set(.182*side,.251,end*.194-.079);feet.push(paw)}
  }
  return {root,body,head,tail,feet,ears,shade:shadow(.7)}
 }
 let serial=0;
 function start(e,walk=false){
  const big=!!(e.big||e.boss),src=walk?e.o:e.root,dir=toward(p,e),id=serial++;
  const dog=puppy(id%coats.length,big);
  dog.root.visible=dog.shade.visible=false;
  const copy=walk?src.clone():src;
  if(walk){src.visible=e.shadow.visible=false;scene.add(copy)}
  copy.visible=true;
  const delay=Math.min(.46,.123*live.filter(q=>q.age<.085).length);
  const sign=((e.x-p.x)*cos(angle)-(e.z-p.z)*sin(angle))>0?1:-1;
  const text=big?(walk?'ありがとう！':bosses[stage]):words[id%words.length];
  live.push({src:copy,enemy:e,dog,walk,big,text,id,dir,sign,age:-delay,x:e.x,z:e.z,y:src.position.y,scale:src.scale.x,exit:big?2.13:1.57,life:big?3.56:2.84});
 }
 function detach(q){
  scene.remove(q.src);
  if(!q.walk){scene.remove(q.enemy.shadow);q.enemy.body.material.dispose()}
  q.src=null
 }
 function update(dt){
  for(let i=live.length-1;i>=0;i--){
   const q=live[i],d=q.dog,t=q.age+=dt;
   if(t<0)continue;
   if(t<.276){
    const k=t/.276,r=(1-(1-k)**2)*(q.big?.51:.91);
    q.src.position.set(q.x+r*cos(q.dir),q.y+sin(PI*k)*.6,q.z-r*sin(q.dir));
    q.src.rotation.z=q.sign*k*.69;
    q.src.scale.setScalar(q.scale*(1-k**3));
    continue
   }
   if(q.src){
    q.x=q.src.position.x;q.z=q.src.position.z;detach(q);
    const c=cos(angle),s=sin(angle);
    // Bring a distant rescue into the visible part of the arena.
    const limit=clamp(cam.aspect*4.5,2,4.15);
    const right=clamp((q.x-p.x)*c-(q.z-p.z)*s,-limit,limit);
    const depth=clamp((q.x-p.x)*s+(q.z-p.z)*c,-3.35,1.1);
    q.x=p.x+right*c+depth*s;q.z=p.z-right*s+depth*c;
    if(hypot(right,depth)<1.26){q.x+=c*q.sign*1.04;q.z-=s*q.sign*1.04}
    q.exitAngle=angle+q.sign*.86;
    d.shade.visible=d.root.visible=true;
    burst(q.x,floorAt(q.x,q.z)+.76,q.z,0xffb4ca,13);
    ripple(q.x,floorAt(q.x,q.z)+.1,q.z,1.19,0xfff9dc);
    sound('pop')
   }
   const run=clamp((t-q.exit)/.22),u=Math.max(0,t-q.exit),step=u*19;
   const x=q.x+sin(q.exitAngle)*u*3.6*run,z=q.z+cos(q.exitAngle)*u*3.6*run;
   const y=floorAt(x,z),b=clamp((t-.276)/.265),fade=clamp((q.life-t)/.43);
   const appear=1+(2.4*(b-1)+1.4)*(b-1)**2;
   const scale=(q.big?1.38:1.04)*(cam.aspect<1?1.08:1)*appear*fade;
   const hop=.32*sin(b*PI)+.094*abs(sin(step))*run+.061*abs(sin((t-.3)*6))*(1-run);
   d.root.position.set(x,y+hop,z);d.root.scale.setScalar(scale);
   d.root.rotation.y=angle+q.sign*(.081+.74*run);
   d.body.rotation.z=.046*sin(t*8);
   d.head.rotation.x=-.38-.16*(cam.aspect<1?1:0)+.23*Math.exp(-((t-.81)**2)/.016)+sin(step)*run*.056;
   d.head.rotation.z=.125*sin(t*4.6);
   d.tail.rotation.y=sin(t*22)*1.04;
   for(let a=0;a<2;a++)d.ears[a].rotation.z=(2*a-1)*(.22+.15*sin(t*11)+.18*run);
   for(let a=0;a<4;a++)d.feet[a].rotation.x=run*sin(step+(a===1||a===2?PI:0))*.73;
   placeShade(d.shade,x,z,y);d.shade.scale.setScalar(scale*.66);
   if(t>=q.life){scene.remove(d.shade,d.root);live.splice(i,1)}
  }
 }
 return {start,update,live}
})();

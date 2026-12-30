// The second and third street fights bring a troop truck and a low-flying
// transport. Seated pups belong to the chassis, not hidden world entities.
// One can disembark if the driver gets time to open the hatch.
(function(){
'use strict';
const G=window.G,T=window.THREE,F=G.foes,H=F.h,{clamp}=G.U;
const PI=Math.PI,sides=[-1,1],types=['convoyLandCavalry','convoyAirCavalry'];
const themes=[
 ['王立','女王蜂','星雲','白波','陣羽織','鋼鉄','南海','巻貝','鬼ヶ島','脱獄阻止'],
 ['#af393c','#d18023','#363478','#126982','#831f34','#536476','#7b4433','#b34779','#ab3230','#354355'],
 ['#f2bf57','#423441','#59e7fc','#f9e197','#e8b44e','#f77e4b','#68dcac','#ffe2a3','#ffda59','#ffc236']
];
const lacquers=['#275f89','#cb6043','#4b8873','#7351b3','#3d8299','#91bbc9','#64325c','#b14539','#ec8a37','#374461','#7d8e4b'];
const ink='#352b3b',ivory='#fff1cf',brass='#edb150',glass='#96eff9';
function style(stage={},air){
 const lap=stage.lap||1,ch=stage.chapter||stage.no||1;
 return {lap,ch,hull:themes[1][lap-1],trim:lap===2?'#ffe273':themes[2][lap-1],paint:lacquers[(ch-1+(air?3:0))%lacquers.length],
  name:themes[0][lap-1]+(air?'輸送機':'装甲輸送車'),wing:(ch-1)%3,crest:3+(ch-1)%5};
}
function build(air,stage=G.stage?.info){
 const phone=G.quality.tier>0,low=G.quality.tier===2;
 const s=style(stage||{},air),{lap,ch,hull,trim,paint}=s;
 const root=new T.Group(),body=new T.Group(),mat=G.look.vmat({instance:true,rough:.57,metal:.12,rim:.63});
 const parts=[],crew=[],wheels=[],rotors=[],wings=[],geo=G.look.geo;
 root.add(body);root.name=s.name;
 // Each animated module is a merged mesh. The vehicle is disposed at rescue,
 // including its chapter-specific geometries; there is no 120-model cache.
 function part(name,x,y,z,draw,line=0){
  const b=G.look.builder();
  // Preserve the animated crew and silhouettes. A rivet or a cheek
  // highlight need not be tessellated like the full-size airframe.
  const oval=(c,x,y,z,w,h,d,a)=>{
   const fine=Math.max(w,h,d)>.175;
   const shape=phone?(fine?geo.sphere(1,low?8:9,low?5:6):geo.sphere(1,6,4)):geo.sphere(1,10,7);
   b.add(shape,c,[x,y,z],a,[w,h,d]);
  };
  const box=(c,x,y,z,w,h,d,a)=>{
   if(phone&&(low||Math.min(w,h,d)<.21))b.add(geo.box(),c,[x,y,z],a,[w,h,d]);
   else b.add(geo.rbox(w,h,d,Math.min(.045,w*.26,h*.26,d*.26),2),c,[x,y,z],a);
  };
  const tube=(c,x,y,z,r,h,a)=>b.add(geo.cylinder(r,r,h,phone&&r<.14?7:12),c,[x,y,z],a);
  const star=(c,x,y,z,r,n=5,a)=>b.add(geo.star(r,.53,.035,n),c,[x,y,z],a);
  draw({oval,box,tube,star,b});
  const m=b.mesh({material:mat,castShadow:!phone||name==='cargo-deck',outline:phone?0:line,outlineColor:ink});m.name=name;m.position.set(x,y,z);
  body.add(m);parts.push({m,x,y,z});return m;
 }
 // Open cargo well with a reinforced side coaming, round lamps and steel ribs.
 const deck=air?.58:.83;
 const frame=part('cargo-deck',0,0,0,({oval,box,tube,star,b})=>{
  if(air){
   oval(hull,0,.38,0,1.39,.40,.62);oval(paint,.97,.43,0,.52,.35,.51);
   box(hull,-1.19,.54,0,.99,.28,.29,[0,0,-.19]);box(paint,-1.67,.89,0,.4,.77,.1,[0,0,.32]);
   box(trim,-1.76,1.13,0,.39,.095,.12,[0,0,.32]);box(paint,-1.53,.65,0,.46,.095,1.42);
   oval(trim,1.36,.44,0,.18,.24,.25);
  }else{
   box(ink,0,.33,0,2.44,.24,1.24);box(hull,0,.58,0,2.68,.48,1.27);
   box(paint,1.02,.81,0,.67,.39,1.17,[0,0,-.14]);box(ink,1.338,.60,0,.105,.27,.76);
   for(let i=-2;i<=2;i++)box(trim,1.395,.60,i*.13,.026,.19,.044);
   box(ink,1.39,.37,0,.20,.15,1.39);box(trim,1.49,.38,0,.04,.063,1.43);
   for(const d of sides){
    oval(brass,1.33,.79,.45*d,.075,.132,.127);oval(ivory,1.38,.8,.45*d,.056,.095,.093);
    box(paint,0,.56,d*.68,2.54,.12,.29);box(ink,-1.19,.93,d*.5,.145,.85,.136);
    tube(trim,-1.19,1.35,d*.50,.1,.11);
   }
  }
  box(hull,-.13,deck,0,2.09,.31,1.23);box(ink,-.13,deck+.16,0,1.96,.045,1.09);
  for(const d of sides){
   const z=.61*d;
   box(paint,-.1,deck+.14,z,2.2,.37,.09);box(trim,-.1,deck+.327,z,2.26,.063,.108);
   for(let i=-2;i<=2;i++){
    box(hull,-.11+i*.41,deck+.113,z+d*.051,.063,.341,.04);
    oval(ivory,-.11+i*.41,deck+.2,z+d*.08,.026,.026,.019);
   }
   for(const i of [-1,1])box(ivory,i*.67,deck+.139,z+d*.087,.097,.29,.023,[0,0,-.36]);
   tube(ink,0,deck+.141,d*.7,.20,.035,[PI/2,0,0]);
   star(trim,0,deck+.142,d*.736,.16,s.crest);
  }
  // A different silhouette in each world. Chapter-specific pennants, colours,
  // hub crests and wings keep consecutive fights in the same region distinct.
  const y=deck+.37;
  if(lap===1){
   box(trim,1.05,y-.09,0,.14,.13,.51);
   for(let i=-1;i<=1;i++){b.add(geo.cone(.102,i?.22:.36,5),brass,[1.055,y+.049,i*.177]);oval('#fb5372',1.057,y+(i?.17:.24),i*.177,.042,.044,.043);}
  }else if(lap===2){
   oval('#e95844',1.14,y-.18,0,.33,.28,.5);
   for(const d of sides){tube(ink,1.28,y+.19,d*.26,.024,.49,[.31*d,0,-.36]);oval(trim,1.365,y+.41,d*.34,.078,.078,.078);oval(ink,1.26,y-.12,d*.41,.083,.11,.08);}
  }else if(lap===3){
   oval(glass,1.13,y-.13,0,.31,.30,.45);
   b.add(geo.torus(.403,.041,6,20),trim,[1.13,y-.05,0],[PI/2,0,.27]);
   for(const d of sides)for(let i=-2;i<=2;i++)oval(trim,i*.426,deck-.111,.60*d,.081,.044,.068);
  }else if(lap===4){
   for(const d of sides){oval(glass,1.18,y-.21,d*.42,.23,.175,.116);
    oval(ink,1.24,y-.184,d*.50,.053,.071,.04);
    for(let i=-1;i<=1;i++)box(ivory,1.085+i*.103,y-.44,d*.48,.043,.115,.046,[0,0,-.37]);}
   b.add(geo.cone(.19,.39,4),paint,[1.08,y+.063,0],[0,0,.24]);
  }else if(lap===5){
   for(const d of sides){b.add(geo.cone(.105,.57,6),trim,[1.07,y+.13,d*.23],[d*.75,0,0]);
    box(hull,-1.05,y+.205,d*.58,.109,1.03,.08);
    box(paint,-1.161,y+.592,d*.579,.312,.578,.038);star(trim,-1.15,y+.64,d*.607,.12,4);}
  }else if(lap===6){
   for(const d of sides){for(let i=0;i<3;i++)box(ink,1.04+i*.104,y-.29,.554*d,.057,.19,.074,[0,0,-.35]);
    tube(ink,-1.08,y+.17,.45*d,.129,.586);tube(trim,-1.08,y+.41,.45*d,.134,.084);}
   box('#ff4f36',1.206,y-.115,0,.13,.139,.74);
  }else if(lap===7){
   tube('#735239',-1.14,y+.24,0,.052,1.12,[0,0,-.09]);
   for(let i=0;i<7;i++)oval(i%2?'#87bc4d':'#3d9a69',-1.09,y+.777,0,.57,.059,.154,[0,i*PI/7,.17]);
   oval('#d39856',-1.04,y+.64,.075,.16,.17,.13);
  }else if(lap===8){
   for(const d of sides){oval(hull,-.93,y-.142,.58*d,.37,.374,.126);
    b.add(geo.torus(.237,.055,6,14),trim,[-.93,y-.14,.70*d]);oval(ivory,-.93,y-.139,.725*d,.104,.109,.038);
    tube(trim,1.19,y+.039,d*.26,.038,.45,[d*.29,0,-.22]);oval(ivory,1.24,y+.25,d*.32,.125,.137,.13);oval(ink,1.29,y+.27,d*.42,.064,.082,.04);}
  }else if(lap===9){
   for(const d of sides){tube(brass,-1.14,y+.13,.5*d,.034,.71);
    oval('#ff7960',-1.14,y+.41,.53*d,.17,.22,.17);for(const u of sides)tube(ink,-1.14,y+.41+.198*u,.53*d,.106,.046);
    b.add(geo.cone(.111,.323,7),trim,[1.11,y+.09,.24*d],[d*.21,0,-.13]);}
  }else{
   box(ink,1.065,y-.14,0,.25,.13,.99);
   for(const d of sides){oval(d>0?'#e34845':'#468bff',1.065,y-.055,d*.25,.111,.131,.218);
    for(let i=-2;i<=2;i++)box(ink,.425*i,y-.23,.70*d,.046,.41,.05);}
  }
  if(lap!==5&&lap!==7){
   tube(ink,-1.042,y+.23,-.48,.024,1.153);
   const n=1+(ch-1)%3;
   for(let i=0;i<n;i++)box(i===1?trim:paint,-1.18,y+.706-i*.16,-.484,.309,.133,.046,[0,0,-.09]);
   oval(brass,-1.042,y+.823,-.48,.051,.055,.049);
  }
 },.013);

 const tracks=lap===6||lap===10,chariot=lap===5||lap===9;
 for(const d of sides){
  if(!air){
   if(tracks)part('armour-track',0,.318,d*.777,({box,tube})=>{
    box(ink,0,0,0,1.78,.592,.25);
    for(const x of [-.87,.87])tube(ink,x,0,0,.31,.25,[PI/2,0,0]);
    for(let i=-5;i<=5;i++)for(const k of sides)box(hull,i*.18,k*.281,0,.138,.072,.272);
   });
   for(const x of chariot?[-.69,.69]:[-.85,0,.85]){
    const r=chariot?.447:.316;
    const wheel=part('drive-wheel',x,r,d*(tracks?.874:.752),({tube,box,b,oval})=>{
     if(chariot){
      tube('#744832',0,0,0,.428,.18,[PI/2,0,0]);
      b.add(geo.torus(.402,.045,6,19),trim,[0,0,d*.098]);
      for(let i=0;i<6;i++)box('#deac6d',0,0,d*.096,.053,.761,.048,[0,0,i*PI/6]);
     }else{
      tube(ink,0,0,0,tracks?.235:.304,.19,[PI/2,0,0]);
      if(lap===2||lap===8)for(let i=0;i<6;i++)oval(lap===2?'#f36a41':hull,Math.cos(i*PI/3)*.252,Math.sin(i*PI/3)*.252,d*.086,.078,.078,.054);
      if(lap===3)b.add(geo.torus(.271,.027,6,18),glass,[0,0,.11*d]);
     }
     tube(hull,0,0,d*.098,.205,.045,[PI/2,0,0]);
     b.add(geo.torus(.192,.031,6,16),trim,[0,0,d*.123]);
     for(let i=0;i<3;i++)box(paint,0,0,d*.117,.041,.341,.043,[0,0,i*PI/3]);
     tube(ivory,0,0,d*.148,.074,.043,[PI/2,0,0]);
    });
    wheels.push(wheel);
   }
  }else{
   if(lap===2||lap===4||lap===7||lap===9){
    const wing=part('membrane',0,.45,d*.54,({oval,box})=>{
     const wingColour=lap===2?'#d6f6f6':lap===7?'#80d491':lap===9?'#ffe8d3':paint;
     for(let i=0;i<4;i++){
      const a=(i-1.75)*.344;
      oval(i%2?wingColour:trim,-.14+Math.sin(a)*.93,.045,d*.94,.325,.077,.963-i*.061,[0,a*d,0]);
      oval(paint,-.14+Math.sin(a)*1.48,.087,d*(1.47-i*.064),.14,.044,.16);
     }
    },.009);
    wings.push({wing,d});continue;
   }
   if(lap===3){
    part('saucer-rim',0,.36,d*.76,({oval,box})=>{
     oval(paint,0,0,0,1.72,.231,.862);
     oval(hull,0,.12,0,1.46,.175,.694);
     for(let i=-3;i<=3;i++)oval(trim,i*.41,.095,(.79-.041*i*i)*d,.112,.087,.116);
    },.01);continue;
   }
   if(lap===10){
    part('lift-pylon',0,.395,d*1.05,({tube,box,oval})=>{
     box(hull,0,0,0,.423,.141,1.42);tube(ink,0,.151,d*.59,.209,.381);
     tube(trim,0,.297,d*.59,.217,.072);
    },.011);
    const rotor=part('lift-rotor',0,.831,d*1.64,({box,oval})=>{
     for(let i=0;i<3;i++)box(ink,0,0,0,1.74,.061,.101,[0,i*PI/3,0]);
     oval(paint,0,.032,0,.161,.113,.163);
    });
    rotors.push(rotor);continue;
   }
   part('wing',0,.39,d*.42,({box,oval,star,tube})=>{
    const a=s.wing*.196;
    box(paint,-.012,-.03,.691*d,.91,.12,1.62,[d*.09,-d*a,0]);
    oval(hull,.16,-.023,.784*d,.509,.192,.189);tube(trim,.505,-.023,.784*d,.18,.14,[0,0,-PI/2]);
    box(trim,-.15*s.wing,-.092,1.38*d,.83,.145,.099,[d*.09,-d*a,0]);
    star(ivory,-.161*s.wing,-.05,1.184*d,.143,s.crest,[PI/2,0,0]);
    if(lap===2||lap===4||lap===7)for(let i=0;i<3;i++)oval(lap===2?glass:trim,-.44-i*.107,.016,.42*d+i*.347*d,.36,.047,.164,[0,-d*.33,0]);
   },.01);
   if(lap===6||lap===8){
    part('wing-pod',.002,.425,1.35*d,({tube,oval,b})=>{
     if(lap===6){
      tube(ink,0,0,0,.253,1.39,[0,0,PI/2]);
      for(const x of [-.483,.48])tube(hull,x,0,0,.265,.183,[0,0,PI/2]);
      tube(trim,-.644,0,0,.266,.09,[0,0,PI/2]);
      oval('#ffc976',-.805,0,0,.33,.183,.195);
     }else{
      oval(hull,0,0,0,.641,.394,.292);
      b.add(geo.torus(.236,.064,6,17),trim,[0,0,d*.261]);
      oval(ivory,0,0,d*.263,.1,.104,.065);
     }
    },.012);continue;
   }
   const fan=part('propeller',.694,.368,1.204*d,({box,oval})=>{
    for(let i=0;i<2+(ch%2);i++)box(ink,0,0,0,.06,.776,.074,[i*PI/(2+ch%2),0,0]);
    oval(trim,0,0,0,.131,.094,.094);
   });
   rotors.push(fan);
  }
 }
 const barrel=air?null:part('howitzer',1.06,.725,.643,({tube})=>{
  tube(ink,.211,0,0,.135,.628,[0,0,-PI/2]);tube(trim,.431,0,0,.152,.086,[0,0,-PI/2]);
  tube(hull,.519,0,0,.163,.097,[0,0,-PI/2]);tube(ink,.568,0,0,.089,.033,[0,0,-PI/2]);
 },.012);
 // Three at the rail, two peeking over their shoulders. Each pup has its own
 // uniform, paws, ears and expression so the crew remains legible on a phone.
 for(let i=0;i<5;i++){
  const coat=['#ffc078','#ffe9c3','#b68265','#903e32','#ffc078'][i],ears=['#9c543c','#d49c67','#663b39','#63303b','#9c543c'][i];
  const front=i<3,x=front?-.75+.635*i:-.456+.687*(i-3),y=deck+(front?.553:.83),z=front?.302:-.25;
  const pup=part('soldier-'+i,x,y,z,({oval,box,star,tube})=>{
   oval(i%2?hull:paint,0,-.234,0,.198,.196,.185);
   oval(coat,0,0,0,.265,.256,.227);
   for(const d of sides){
    oval(ears,.243*d,.008,.016,.09,.161,.102,[0,0,d*.29]);
    oval(ink,.092*d,.014,.211,.031,.052,.023);
    oval('#fffef0',.092*d-.007,.034,.234,.01,.011,.007);
    oval('#f58575',.163*d,-.055,.176,.044,.025,.023);
    oval(ivory,.045*d,-.075,.209,.067,.065,.051);
    oval(ivory,.168*d,-.218,.245,.073,.074,.07);
   }
   oval(ink,0,-.047,.262,.046,.032,.026);
   oval(i%2?'#bd5352':ink,0,-.126,.219,.037,.037,.022);
   oval(i%2?paint:hull,0,.182,0,.285,.147,.254);
   tube(trim,0,.145,.015,.282,.035);
   oval(i%2?paint:hull,0,.13,.176,.254,.035,.168);
   if(air){
    for(const d of sides){oval(ink,.097*d,.207,.219,.095,.078,.046);
      oval(glass,.097*d,.21,.244,.071,.057,.035);}
   }else star(trim,0,.22,.25,.074,s.crest);
   if(i===1)oval(ivory,0,.361,0,.058,.072,.054);
  },.008);
  crew.push(pup);
 }
 let roll=0;
 function update(e,dt=1/60){
  const t=e.convoyAge||0,k=e.atk?.t??-1,fall=e.dead?clamp((e.deadT||0)/29,0,1):0;
  const charge=e.pending?.def?.convoy,fire=!air&&k>=0&&k<11;
  const yaw=e.face<0?-1:1;
  body.scale.set(yaw,1,1);
  body.rotation.set(0,-.225*yaw,fall?0:charge?-.085:fire?.10*(1-k/11):air?Math.sin(t*.092)*.036:0);
  body.position.y=air?0:Math.sin(t*.71)*Math.min(.031,Math.abs(e.vx||0)*.58);
  mat.userData.uFlash.value=e.dead?Math.max(0,.59-fall*2):e.flashT>0?.43:0;
  if(e.dead){
   // Blast the deck into independent spinning modules. Dead passengers are
   // visual only and never contribute to the enemy count or hit detection.
   for(let i=0;i<parts.length;i++){
    const {m,x,y,z}=parts[i],dog=crew.includes(m);
    const v=clamp(fall*(dog?1:1.45),0,1),spin=i%2?-1:1;
    m.position.set(x+spin*(.84+(i%3)*.44)*v,y+(dog?1.22+.27*(i%3):1.09)*4*v*(1-v)-v*v*.60,z+(i%3-1)*v*.69);
    m.rotation.set(v*spin*(dog?.44:2.1),v*(dog?.60:2.3),v*spin*(dog?4.4+i%3:6.7));
    m.scale.setScalar(1-clamp((v-.71)/.29,0,1));m.visible=v<1&&!(e.unloaded&&m===crew[3]);
   }
   return;
  }
  roll+=(e.vx||0)*yaw*dt*60/.314;
  for(const w of wheels)w.rotation.z=-roll;
  for(const fan of rotors)fan.rotation[lap===10?'y':'x']=t*.43;
  for(const {wing,d} of wings)wing.rotation.x=d*(Math.sin(t*(lap===2?.46:.21))*.305-.156);
  if(barrel)barrel.position.x=1.06-(fire?.18*(1-k/11):0);
  for(let j=0;j<crew.length;j++){
   const m=crew[j],w=t*.13+j*1.97;
   m.visible=!(e.unloaded&&j===3);
   m.rotation.set(charge?.22:0,.22+.17*Math.sin(w*.33),.095*Math.sin(w));
   m.position.y=deck+(j<3?.553:.83)+Math.sin(w)*.037-(charge?.086:fire?.052:0);
  }
 }
 return {root,height:air?1.73:2,radius:1.07,kit:{body,frame,crew,wheels,rotors},style:s,update,
  setAlpha(a){if(mat.transparent!==(a<1)){mat.transparent=a<1;mat.needsUpdate=true;}mat.opacity=a;},
  dispose(){for(const {m} of parts)m.geometry.dispose();mat.dispose();}};
}

const fx=(name,x,y,z,options)=>G.fx?.burst?.(name,x,y,z,options);
const moves=[{
 id:'convoyCannon',name:'重砲・突進',convoy:true,anim:'rush',pose:'rush',len:47,recover:69,
 hits:[{at:16,dur:23,x0:-.43,x1:1.27,zr:.49,y0:0,y1:1.16,dmg:10,power:2,kb:.165,up:.14,stun:18,kind:'blunt'}],
 fn(e,t){
  if(t===0){
   const x=e.x+.98*e.face,y=e.y+.76,z=e.z;
   H.shoot(e,{kind:'ball',x,y,z,vx:e.face*.199,life:51,dmg:7,r:.215,power:1,stun:9});
   fx('flame',x+.4*e.face,y,z,{count:5,scale:.54});
  }
  e.vx=t<7?-.025*e.face:t>=16&&t<39?.143*e.face:0;e.vz=0;
  if(t>=16&&t<=39&&t%5===0)fx('dust',e.x-e.face*.75,e.y+.08,e.z,{count:3,scale:.52});
 }
},{
 id:'convoyBombing',name:'低空爆撃',convoy:true,anim:'throw',pose:'cast',len:60,recover:72,
 fn(e,t){
  e.vx=t<44?e.face*.116:0;e.vz=0;
  if(t!==7&&t!==23&&t!==39)return;
  const y=e.y+.062;
  H.shoot(e,{kind:'grenade',x:e.x,y,z:e.z,vx:e.face*.027,vy:-.049,grav:-.012,life:40,r:.18,dmg:7,power:1,
   boom:{fx:'flame',r:.76,zr:.61,y1:.95,dmg:7,power:1,stun:12}});
  fx('smoke',e.x,y,e.z,{count:2,scale:.39});
 }
}];
function drive(e){
 const p=H.target(e);if(!p){H.stop(e);return;}
 const air=e.def.air;
 H.face(e,p);
 const dx=Math.abs(p.x-e.x),dz=Math.abs(p.z-e.z);
 if(dx>4.35||dz>.51||e.cool>0&&dx>2.2){
  H.walkTo(e,p.x-e.face*1.79,p.z);
 }else{
  H.stop(e);
  if(e.cool<=0&&H.token(e))H.attack(e,moves[+air],air?38:35);
 }
}
function explode(e){
 if(e.wrecked)return;
 e.wrecked=true;e.gravScale=1;e.vx=e.vy=e.vz=e.bounce=0;e.koLand=19;
 const {x,z}=e,y=e.y+.78;
 fx('hitBig',x,y,z,{power:3,scale:1.41,kind:'blunt'});
 fx('flame',x,y,z,{scale:1.14,count:13});
 fx('shock',x,y,z,{scale:1.37,color:'#ffba43'});
 G.audio?.sfx?.('earthSlam',{vol:.55,pitch:1.31});
 if(!G.feedback?.reduced)G.cam?.shake?.(.69,11);
 G.bus.emit('wreck',{kind:'vehicle',air:e.def.air,ent:e,x,y,z});
}
function unload(e){
 const b=G.stage.bounds(),x=clamp(e.x-.84*e.face,b.xmin+.55,b.xmax-.55),z=clamp(e.z-.36,G.cfg.ZMIN+.31,G.cfg.ZMAX-.31);
 e.unloaded=true;
 // Use the reserved local unit, once, without letting assault vehicles spawn
 // further transports or turning the whole crew into an extra wave.
 const trooper=H.spawnMinion(e.manifest,x,z,{face:e.face,y:e.y+1.42,hpMul:.51,entrance:'drop'});
 if(trooper){
  trooper.vx=-e.face*.042;trooper.vy=.068;trooper.hittableSpawn=true;
  fx('poof',x,e.y+1.11,z,{count:4,scale:.54});
 }
}
function tick(){
 for(const e of G.world.ents){
  if(!e.def?.convoy||e.removed||e.removeMe||e.happy)continue;
  if(e.dead){
   if(!e.wrecked)explode(e);
   const t=e.deadT;
   if(t===5||t===11){
    const x=e.x+(t===5?.73:-.65);
    fx('flame',x,e.y+.78,e.z,{count:6,scale:.8});
    fx('smoke',x,e.y+.72,e.z,{count:4,scale:.78});
   }
   if(t===23)fx('confetti',e.x,e.y+.87,e.z,{scale:.9,count:13});
   continue;
  }
  if(e.scared||e._mobArrival||!e.entered||e.intangible||e.grabbedBy||e.publishedReactive||e.hp<=0)continue;
  e.convoyAge++;
  if(e.hp<e.maxHp*.48&&e.convoyAge%16===0)fx('smoke',e.x-e.face*.87,e.y+.93,e.z,{count:2,scale:.48});
  if(!['idle','move','act'].includes(e.state))continue;
  if(e.def.air){
   // A genuine airborne hitbox. The pilot descends into basic sword range
   // between bombing passes, without disabling gravity during launches.
   const pass=e.atk?.def?.id==='convoyBombing'&&e.atk.t<44,climb=e.pending?.def?.id==='convoyBombing';
   const floor=G.platforms?.floorAt(e.x,e.z,e.y+.07)??G.terrain?.heightAt(e.x,e.z)??0;
   const y=floor+(pass||climb?1.59:.273)+.081*Math.sin(e.convoyAge*.13);
   e.vy=clamp((y-e.y)*.184,-.116,.106);
  }
  if(e.manifest&&!e.unloaded&&e.convoyAge>=209&&e.state!=='act')unload(e);
 }
}
for(const [i,id] of types.entries()){
 const air=i===1;
 F.define(id,{name:air?'わんこ空挺輸送機':'わんこ装甲輸送車',convoy:true,air,squad:'ranged',
  hp:air?43:51,spd:air?.058:.048,radius:1.07,height:air?1.73:2,weight:2.45,armor:1,score:450,xp:18,
  rescueLine:air?'着陸せいこう！ 助かったワン！':'車からみんな出られたよ！ ありがとう！',
  build:()=>build(air),ai:drive,onKO:explode,
  init(e){
   const fight=G.stage?.st?.active;
   e.manifest=fight?.transport===id?fight.passenger:null;
   e.convoyAge=0;e.cool=56;e.entered=true;e.hittableSpawn=true;
   if(air){e.y=e.py=Math.max(0,e.y)+1.89;e.vy=-.064;e.onGround=false;}
   e.def={...e.def,name:e.rig.style?.name||e.def.name};
  },
  onKOTick(e){
   // The ordinary rescue rig takes over at 29, including the coin drop and
   // farewell. The wreck itself can never hold the combat gate closed.
   return e.deadT<29;
  }
 });
}
function schedule({index}){
 const a=G.stage?.st?.active;
 if(G._arena||!a||a.kind!=='wave'||a.transport||a.qi!==0||!a.q.length||!(index===1||index===2))return;
 const id=types[index-1],q=a.q;
 const slot=q.findIndex(({type},i)=>!/(Crew|Cavalry)$/.test(type)&&q.some((v,j)=>j!==i&&v.type===type));
 if(slot>=0){
  a.passenger=q[slot].type;
  q[slot].type=q[0].type;
 }else{
  // A few story waves have only unique roles. Preserve them all.
  q.unshift({t:q[0].t});
  for(let i=1;i<q.length;i++)q[i].t+=18;
  a.passenger='wanhei';
 }
 a.transport=id;
 q[0]={t:q[0].t,type:id,entrance:'ready',side:1};
}
// Keep the low aircraft in range when struck by basic shots: the native
// airborne reaction otherwise bounces the whole craft for several seconds.
// Armour never blocks damage, grabs or heavy finishers.
if(G.bossDefense){
 const steady=G.bossDefense.steady;
 G.bossDefense.steady=(e,info)=>e?.def?.convoy&&!e.dead&&!e.grabbedBy&&!info?.grab&&!info?.armorBreak&&(info?.power||1)<3||steady(e,info);
}
G.bus.on('wave',schedule);
G.convoy={types,build,tick,moves};
})();

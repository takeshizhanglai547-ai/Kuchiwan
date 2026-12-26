'use strict';
// Sculpt a local patch of the live collision grid and the corresponding visible vertices.
function sculpt(x,z,r,depth){
 if(!stage&&bridges.some(b=>abs(z-b)<2.5&&riverDist(x,z)<5))return;
 if(stage===2&&road(x,z)<2.2)return;
 if(stage===3&&hypot(x,z-82)<10)return;
 const a=(x+spanWorld)/cell,b=(z+spanWorld)/cell,L=r/cell;
 const color=landGeo.attributes.color;
 for(let j=Math.max(0,Math.floor(b-L));j<=Math.min(gridN,b+L);j++)
 for(let i=Math.max(0,Math.floor(a-L));i<=Math.min(gridN,a+L);i++){
  const k=j*(gridN+1)+i,d=hypot(i-a,j-b)/L;
  if(d>=1)continue;
  const X=pos.getX(k),Z=pos.getZ(k),base=rawGround(X,Z);
  if(stage===2&&road(X,Z)<2)continue;
  const delta=depth*(d<.75?-(1-d*d/.5625):.22*sin((d-.75)*PI*4));
  scars[k]=clamp(scars[k]+delta,-Math.min(1.13,Math.max(0,base-.06)),.41);
  pos.setY(k,base+scars[k]);
  const v=clamp(-scars[k]*2.4,-.44,1);
  color.setXYZ(k,1-v*.45,.98-v*.66,.97-v*.62)
 }
 changedLand=pos.needsUpdate=color.needsUpdate=true
}
function terrainStrike(src,r,n,all,seen){
 let contact=false;
 if(!seen&&(src!==p||data.hero===3||p.act?.action==='ult'||p.act?.slot==='du'||p.chain===4)){
  const d=src===p?1.55:0,x=src.x+d*cos(p.dir),z=src.z-d*sin(p.dir);
  const size=clamp(r*.83,1.98,5.7);
  if(src===p&&p.y-ground(x,z)>2.5)return false;
  sculpt(x,z,size,size*.212);
  burst(x,floorAt(x,z)+.21,z,stage===1?0xd4c9ff:0xe89c4e,9);
  if(stage===2&&ground(x,z)<0)ripple(x,.12,z,size,0x71ffff,.48)
 }
 for(const w of faultLines){
  if(w.broken||seen?.has(w)||dist(src,w)>r+w.r||(!all&&cos(toward(src,w)-src.dir)<.05))continue;
  seen?.add(w);contact=true;w.hp-=n;w.hit=.27;
  burst(w.x,w.y+1,w.z,0xffbd56,10);
  if(w.hp>0)continue;
  w.broken=true;w.age=0;solids.splice(solids.indexOf(w),1);
  sculpt(w.x,w.z,3.27,.96);
  sound('wave');impact.token(w);data.coins+=10;save();numberAt(w.x,w.y+2,w.z,'★ +10','#fff58b')
 }
 return contact
}
const skyway=(()=>{
 const fort=stage!==1?makeFortress():null;
 let elapsed=0,playing=false,ride=false,clockSky=0;
 const easing=t=>clamp(t)**2*(3-2*clamp(t));
 const platform=group(),wheel=group(platform),blades=[];
 if(fort){
  scene.add(fort.root);fort.root.rotation.y=-.32;fort.root.visible=stage!==6;
  fort.root.traverse(m=>{if(m.isMesh&&!m.material.userData.haze){
   m.material.userData.haze=true;
   m.material.onBeforeCompile=s=>{s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>','outgoingLight=mix(outgoingLight,vec3(.54,.82,1.),.19);\n#include <opaque_fragment>')}
  }})
 }
 for(const q of camps)if(stage===1)faultLines.push({x:q.x+5.6,z:q.z+2.8});
 for(const q of camps)if(!stage)faultLines.push({x:q.x+2.8,z:q.z-6.6});
 for(const w of faultLines){
  w.o=group();w.y=ground(w.x,w.z);w.r=1.32;w.hp=30;w.hit=0;
  w.o.position.set(w.x,w.y,w.z);solids.push(w);
  for(let j=0;j<6;j++){
   const i=j%3-1,a=j<3?.48:1.38;
   const b=mesh(w.o,'stone',j%2?0x78859a:0x96a6bd,i*.82,a,-.16*sin(j),.84,j===4?1.21:.87,.77,i*.16);
   b.userData.start=b.position.clone()
  }
  for(let j=0;j<4;j++)mesh(w.o,'box',0xffd346,.11*(j%2),.51+j*.46,.793,.094,.58,.069,(j%2?1:-1)*.48);
  mesh(w.o,'star',0xffd346,0,2.37,.57,.31);
  w.o.visible=false
 }
 function giant(x,z,s){
  const root=group();root.position.set(x,ground(x,z)-.22,z);root.scale.setScalar(s);root.rotation.y=x>0?-.6:.6;
  const mantle=0x4489af,skin=0xe7b069,white=0xffebbe,dark=0x54312e;
  mesh(root,'s',mantle,0,2,0,1.84,1.95,1.34);mesh(root,'s',white,0,1.94,1.09,1.12,1.24,.36);
  mesh(root,'s',skin,0,4.23,0,1.98,1.67,1.62);
  mesh(root,'s',white,0,3.69,1.39,1.04,.69,.46);mesh(root,'s',dark,0,3.99,1.89,.312,.21,.17);
  mesh(root,'pole',0xb4503a,0,2.93,0,1.85,.46,1.55);mesh(root,'star',gold,0,2.8,1.65,.38);
  for(const side of [-1,1]){
   mesh(root,'s',skin,side*1.83,4.38,0,.63,1.31,.74,.28*side);
   mesh(root,'s',dark,side*.81,4.36,1.499,.146,.19,.118);
   mesh(root,'s',white,side*.79,4.42,1.61,.043);
   mesh(root,'s',0xf08b72,side*1.16,4,1.298,.26,.115,.09);
   mesh(root,'s',skin,side*1.22,.58,1.16,.96,.73,1.08);
   const arm=group(root);arm.position.set(side*1.48,2.54,0);
   mesh(arm,'s',mantle,0,-.54,0,.65,.92,.72);mesh(arm,'s',skin,0,-1.38,0,.63,.76,.62);
   arm.rotation.z=.61*side;if(side===1)giantFriends.push(arm)
  }
  mesh(root,'s',mantle,0,5.4,0,1.86,.84,1.76);mesh(root,'pole',gold,0,5.22,0,2.01,.17,1.85);mesh(root,'star',gold,0,5.61,1.84,.39);
  solid(x,z,1.94*s,6.3*s)
 }
 if(stage===3){
  giant(-36,24,8.4);giant(40,11,10.4);giant(-80,-72,8);
  mesh(platform,'pole',0x463559,0,-1,0,8,1.94,8);
  mesh(platform,'pole',gold,0,-.17,0,8.2,.28,8.2);
  mesh(platform,'pole',0x267392,0,-.04,0,7.73,.11,7.73);
  for(let j=0;j<28;j++){
   const a=j*TAU/28;
   mesh(wheel,'box',j%2?gold:0xffe7a1,sin(a)*7.71,-.84,cos(a)*7.71,.81,.77,1.89).rotation.y=a;
   mesh(platform,'box',0xffdf78,sin(a)*6,.04,cos(a)*6,.18,.035,j%2?1:2).rotation.y=a
  }
  for(const r of [3,4.1,7.32])mesh(platform,'ring',gold,0,.04,0,r,r,.41).rotation.x=PI/2;
  for(const i of [-1,1])for(const z of [93,103]){
   mesh(scene,'pole',0x674762,i*8,-51,z,.67,131,.67);
   for(let j=0;j<10;j++)mesh(scene,'pole',gold,i*8,6-j*12,z,.89,.77,.89)
  }
  platform.position.set(0,3,97)
 }else platform.visible=false;
 if(stage===6){
  for(const s of [-1,1])for(const z of [-60,0,60]){
   const o=group();o.position.set(s*94,6,z);
   mesh(o,'s',0xffde53,0,0,0,3);
   for(let j=0;j<3;j++)mesh(o,'box',0xbbe3ff,0,0,0,30,.73,1.85).rotation.y=j*PI/3;
   blades.push(o)
  }
 }
 // Thin specular bands on the water. No reflection pass or extra texture reads.
 sea.material.onBeforeCompile=s=>{
  s.uniforms.wTime=sundial;
  s.vertexShader='varying vec2 wavePlane;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nwavePlane=position.xz;');
  s.fragmentShader='varying vec2 wavePlane;uniform float wTime;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
    vec2 u=wavePlane;
    float v=sin(2.7*u.y+cos(.8*u.x+wTime)+wTime*1.3)+.68*sin(u.y*5.+.6*u.x-wTime);
    float q=.56+.24*sin(u.x*.29+u.y*.44+wTime*.8)+.17*sin(u.y*1.4-wTime*.5);
    outgoingLight=mix(outgoingLight*vec3(.18,.51,.97),outgoingLight*vec3(1.18,1.22,1.28),q);
    outgoingLight+=vec3(.86,1.,1.)*smoothstep(1.56,1.66,v)*smoothstep(.1,.72,q);
    #include <opaque_fragment>`)
 };
 // Silhouettes beyond the playfield. Keep their colors even at the far clipping plane.
 const normalFog=scene.fog.density;
 if(fort){
  const clouds=[],ridges=[];
  const blue=stage===5,cream=blue?0xffddff:0xfffef1,shadow=blue?0xa19add:0xc1ecff;
  for(let j=0;j<38;j++){
   const a=j*2.4,x=j<16?(j-7.5)*109:825*sin(a),z=j<16?-814:829*cos(a);
   const h=38+175*(.5+.5*sin(j*5.61)),r=29+20*(1+cos(a));
   if(blue&&h>100)continue;
   clouds.push([shadow,x,h,z,r*2.21,r*.35,r]);
   for(let b=-2;b<=2;b++){
    const v=r*(1-.22*abs(b)+.23*cos(b*7+a));
    clouds.push([cream,x+b*r*.78,h+.41*v,z+14,v,v*.82,v*.82])
   }
  }
  if(stage===6)for(let j=0;j<23;j++){
   const x=(j-11)*76;
   clouds.push([0xefe7ff,x,-47,-506+cos(j)*34,93,32+19*sin(j),81])
  }
  const low=stage===3?-110:stage===6?-84:0;
  for(let j=0;j<49;j++){
   const x=(j-24)*36,h=(.24+.76*clamp(abs(x)/340))*(17+33*(1+sin(j*2.59)));
   const z=-300+sin(j*4)*36;
   ridges.push([blue?0x8585d7:0x82bccf,x,low-6,z,61,h,54]);
   ridges.push([blue?0xb7c2f5:0x88d6d7,x+15,low-5,z+40,53,h*.57,46])
  }
  if(stage===3){
   for(let j=-8;j<=8;j++){
    const x=j*32;
    ridges.push([0x86c9eb,x,-121,364+sin(j)*40,60,36+22*cos(j*4),64])
   }
  }
  for(const list of [clouds,ridges]){
   const m=new T.InstancedMesh(list===clouds?new T.SphereGeometry(1,11,7):shapes.stone,new T.MeshBasicMaterial({fog:false}),list.length);
   list.forEach(([c,x,y,z,w,h,d],i)=>{
    dummy.position.set(x,y,z);dummy.rotation.set(0,0,0);dummy.scale.set(w,h,d);dummy.updateMatrix();
    m.setColorAt(i,new T.Color(c));m.setMatrixAt(i,dummy.matrix)
   });
   scene.add(m)
  }
 }
 function update(dt){
  clockSky+=dt;sundial.value=clockSky;const t=clockSky;
  if(fort){
   fort.root.visible=stage!==6||playing&&elapsed<3.4;
   const a=t*.031;
   fort.root.position.set(425*sin(a)-54,stage===3?-82:-7,-456+24*sin(t*.06));
   fort.root.rotation.y=-.42+PI*easing((sin(a-PI*.5)+.12)/.24);
   fort.update(t*.71)
  }
  for(const o of giantFriends)o.rotation.z=2.42+.37*sin(t*1.7+o.parent.position.x);
  for(const o of blades)o.rotation.y=t*1.54;
  for(const w of faultLines){
   if(w.age>.88)continue;
   w.o.visible=dist(w,p)<45;
   if(!w.broken){
    w.hit=Math.max(0,w.hit-dt);w.o.rotation.z=sin(w.hit*29)*w.hit*.48;
    w.o.position.y=ground(w.x,w.z)
   }else{
    w.age+=dt;const a=w.age;
    w.o.children.forEach((b,i)=>{
     if(i>5){b.visible=false;return}
     const s=b.userData.start;
     b.position.set(s.x+sin(i*4)*a*3,s.y+4.4*a-9*a*a,s.z+cos(i*4)*a*3);
     b.rotation.x=i*a;b.rotation.z=-3*a
    });
    if(a>.88)scene.remove(w.o)
   }
  }
 }
 function vista(ascent=false){
  elapsed=0;ride=ascent;playing=true;clearInput();
  if(fort)scene.fog.density=.0039;
  $('chapter').textContent=ride?'雲つらぬく大昇降機':region.name;
  $('overture').textContent='第 '+(stage+1)+' 章　✦　'+(tour?'世界をみる':'ワンワン王国と空あるく城');
  $('chapterHint').textContent=ride?'湖から巨人の山嶺へ':[
   '城下町のむこうに、空あるく城が見えるよ。','光の回廊をぬけて、玉座の奥へ。','湖の向こうの大昇降機をめざそう。','雲の上で巨人たちが手を振っているよ。','炎の山で星の鍵をきたえよう。','星の明かりをたどって、要塞を追いかけよう。','空あるく城の背中で、最後の試練！'
  ][stage];
  $('journey').hidden=false;$('hud').hidden=true;$('hitArt').hidden=true;
  const early=!started;
  if(early){pose(hero,p.x,p.y,p.z,p.dir,'idle',0);placeShade(playerShadow,p.x,p.z,p.y)}
 }
 function skip(){
  if(!playing)return;
  playing=false;scene.fog.density=normalFog;$('journey').hidden=true;$('hud').hidden=false;$('hitArt').hidden=false;
  if(ride){platform.position.set(0,3.024,82);ride=false;camY=p.y;pose(hero,p.x,p.y,p.z,p.dir,'idle',0);playerShadow.visible=true}
  clearInput();last=performance.now()
 }
 function arrive(){
  if(stage===3&&!checkpoint())vista(true);
  else if(tour||(!checkpoint()&&(stage||!data.kills)&&!matchMedia('(prefers-reduced-motion: reduce)').matches))vista()
 }
 function animate(dt){
  elapsed+=dt;update(dt);const k=clamp(elapsed/(ride?8.3:5.5)),s=easing(k),por=cam.aspect<1;
  if(ride){
   const up=easing(k/.68),forward=easing((k-.67)/.19),y=mix(-108,3,up),z=mix(98,82,forward);
   platform.position.set(0,y-.02,z);wheel.rotation.y=up*13;
   pose(hero,0,y,z,-1.54+forward*PI,'idle',dt,1,{animT:elapsed*60});
   playerShadow.visible=false;
   const yaw=(1-easing((k-.46)/.44))*2.51,r=(por?20:16)+sin(k*PI)*9;
   cam.position.set(r*sin(yaw),y+6.4+sin(PI*k)*4,z+r*cos(yaw));
   cam.lookAt(0,y+3,z);
   const reveal=easing((k-.81)/.18);if(reveal){cam.position.lerp(new V(-14,21,85),reveal);cam.lookAt(-35*reveal,y+3+24*reveal,z-60*reveal)}
   if(k>.78)$('chapter').textContent=region.name
  }else if(stage===1){
   cam.position.set(2*cos(k*PI),9-5*s,46-9*s);cam.lookAt(0,6-2*s,-15)
  }else if(stage===6){
   if(k<.54){
    const f=fort.root.position;
    cam.position.set(f.x+174,162,f.z+(por?632:408)-k*93);cam.lookAt(f.x,88,f.z)
   }else{
    const v=easing((k-.54)/.46);cam.position.set(19-19*v,30-23*v,60-18*v);cam.lookAt(0,8,0)
   }
  }else if(stage===3){
   cam.position.set(12*cos(k*PI),19-9*s,76);cam.lookAt(-9,27,0)
  }else{
   const survey=stage===2;
   const height=survey?79:30;
   const t=easing((k-.48)/.52);
   const u=fort.root.position;
   cam.position.set(mix(-18+30*s,0,t),mix(height+5*s,survey?9:7,t),mix(por?139:72,p.z+12,t));
   cam.lookAt(mix(survey?-5:u.x,0,t),mix(survey?33:por?65:47,survey?5:3,t),mix(survey?-154:u.z,startCamp.z,t))
  }
  cam.updateMatrixWorld();focus.value.copy(cam.position);atmosphere(clockSky,p.x,p.z);renderer.render(scene,cam);
  if(k>=1)skip()
 }
 function travelMenu(){
  const a={back:()=>{$('shade').hidden=true;mode='';if(front.state==='game')resume()}};
  panel('worlds','<h2>世界をみる</h2><small>気になる地域で自由に遊べるよ。見学中は記録が変わりません。</small><div class="routes">'+regions.map((r,i)=>{
   a[i]=()=>location.href='?v=621&view='+(i+1);
   return '<button class="pick" data-id="'+i+'"><strong style="background:#'+r.color.toString(16)+'">'+(i+1)+'</strong><span>'+r.name+'<small>'+['花の市場と動く城','大理石の回廊','湖と帆船','大昇降機に乗る','炎の山','極光と氷の柱','空を行く甲板'][i]+'</small></span></button>'
  }).join('')+'</div>'+menuRow(btn('冒険のタイトルへ','home')), {...a,home:()=>location.href='?v=621'})
 }
 $('worldsBtn').onclick=travelMenu;
 // Wait for the synthesized tap before revealing the HUD below the skip button.
 $('journey').onclick=e=>{e.preventDefault();e.stopPropagation();skip()};
 return {arrive,animate,skip,update,vista,travelMenu,get playing(){return playing}}
})();

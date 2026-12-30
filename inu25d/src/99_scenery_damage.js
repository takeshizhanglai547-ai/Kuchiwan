// Keep the intact street in the normal batched, wind-animated stage meshes.
// Only a struck object gets moving parts. Index spans include the outline,
// lit windows and trim, even when a building straddles two scenery chunks.
(function(){
'use strict';
const G=window.G,T=window.THREE,PI=Math.PI;
const sites=[],moving=[],flights=new Map(),bursts=[];
let root=null,casts=new WeakMap(),lastLaunch=new WeakMap();
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x));
const active=()=>root&&!G._arena&&G.sceneName==='play'&&G.stage?.info&&!G.stage.st.title;
function prepare(c,parent){
 clear();root=parent;
 c.beginSite=(kind,x,z,size)=>{
  if(x<-.8||x>c.L+1||z< -11.5)return;
  const s=c.site={x,y:c.h(x,z),z,size,kind,bins:[[],[],[]],ranges:[],broken:false,
   w:kind==='tree'?.49:kind==='pillar'?.45:clamp(1.6*size,.8,1.96),
   record(b,p){
    const y=p[1]-s.y;
    const j=kind==='tree'?0:kind==='pillar'?y<.5?0:y>1.75?2:1:y>2.24*size?2:p[0]<x-.02?0:1;
    (b.street??=new Map()).set(b.parts.length,{s,j});
   }};
  sites.push(s);
 };
 c.endSite=()=>{c.site=null;};
}
function append(g,s,j,start,count,vo,nv){
 const rows=g.street??=[],prev=rows[rows.length-1];
 if(prev?.s===s&&prev.j===j&&prev.start+prev.count===start){
  prev.count+=count;prev.nv+=nv;
 }else rows.push({s,j,start,count,vo,nv});
}
function bake(g,b){
 if(!b.street)return;
 let offset=0,vo=0;
 for(let i=0;i<b.parts.length;i++){
  const v=b.parts[i].g,nv=v.attributes.position.count,n=v.index?.count??nv,part=b.street.get(i);
  if(part)append(g,part.s,part.j,offset,n,vo,nv);
  offset+=n;vo+=nv;
 }
}
function join(g,list){
 let base=0,vo=0;
 for(const [part] of list){
  for(const r of part.street||[])append(g,r.s,r.j,r.start+base,r.count,vo+r.vo,r.nv);
  base+=part.index.count;vo+=part.attributes.position.count;
 }
}
function bind(parent){
 parent.traverse(o=>{
  const g=o.geometry;
  if(!g?.street)return;
  for(const r of g.street){
   const span={index:g.index,start:r.start,count:r.count,vo:r.vo,nv:r.nv,geo:g};
   r.s.ranges.push(span);
   if(!o.userData.isOutline)r.s.bins[r.j].push(span);
  }
  delete g.street;
 });
}
function mask(s,hide){
 for(const r of s.ranges){
  const a=r.index.array.subarray(r.start,r.start+r.count);
  if(hide){r.saved=a.slice();a.fill(0);}
  else if(r.saved){a.set(r.saved);r.saved=null;}
  r.index.addUpdateRange?.(r.start,r.count);
  r.index.needsUpdate=true;
 }
}
function reset(){
 for(const s of sites)if(s.broken){
  mask(s,false);s.broken=false;s.group.removeFromParent();
  for(const m of s.group.children)m.geometry.dispose();
  s.group=s.pieces=s.source=null;
 }
 moving.length=bursts.length=0;flights.clear();casts=new WeakMap();lastLaunch=new WeakMap();
}
function clear(){reset();sites.length=0;root=null;}

// Carved milestones and small waystations in the gaps in the original
// skyline. The cap, cut of the column, inlay and foliage follow the chapter.
const stone=[
 ['#ebc8a2','#b4775c','#ca5250'],['#ead592','#986d4f','#e58636'],
 ['#a1b3e2','#545589','#71ecff'],['#e9e4ca','#699997','#31cbc5'],
 ['#b8b8ba','#565565','#d84435'],['#a9babe','#485164','#ffa53c'],
 ['#efd2a5','#bc855c','#18b5a3'],['#ebe0d4','#935588','#f680a0'],
 ['#dfc19d','#896757','#ff7150'],['#b1b3c5','#57506a','#ff7552']
];
function roadside(c,p,kit){
 const d=c.def,lap=d.lap||1,index=G.stages.indexOf(d),n=d.chapter||index+1;
 const [light,shade,base]=stone[lap-1]||stone[0],gem=c.th.journeyAccent||base;
 function place(kind,x,z,scale,i){
  const y=c.h(x,z);
  c.beginSite(kind,x,z,scale);c.at(x);
  function put(g,col,xx,yy,zz,a,b,e,rz=0,rx=0,ry=0){
   c.S(g,col,[x+scale*xx,y+scale*yy,z+scale*zz],[rx,ry,rz],[scale*a,scale*b,scale*e]);
  }
  const box=(color,xx,yy,zz,w,h,b,rz,rx,ry)=>put(p.box,color,xx,yy,zz,w,h,b,rz,rx,ry);
  const disk=(col,h,r,t)=>put(p.cyl,col,0,h,0,r,t,r);
  const bead=(col,xx,yy,zz,w,h=w,b=w)=>put(p.lo,col,xx,yy,zz,w,h,b);
  const style=(i+n)%3;
  if(kind==='pillar'){
   const h=1.44+style*.28,round=[1,3,4,7,8].includes(lap);
   const course=(col,t,w,d)=>round?disk(col,t,w,d):box(col,0,t,0,w*1.75,d,w*1.75);
   box(shade,0,.065,0,1,.2,1);
   course(light,.24,.52,.15);course(shade,.36,.42,.1);
   course(light,.4+h/2,.31,h);course(shade,h+.39,.36,.12);
   for(let k=0;k<3;k++)box(shade,(k-1)*.134,.39+h*.49,.277,.041,h*.79,.047);
   course(light,h+.51,.47,.16);course(shade,h+.63,.49,.078);
   if(lap===5||lap===9||lap===10){
    box(gem,0,h+.86,0,.49,.43,.49);
    for(const t of [-1,1])box(shade,t*.24,h+.86,.24,.063,.46,.065);
    put(p.pyr,shade,0,h+1.19,0,.75,.32,.75);
    bead('#ffd376',0,h+1.38,0,.09);
   }else if(lap===6||lap===3){
    disk(light,h+.71,.36,.12);
    put(p.ring,shade,0,h+1.12,0,.4,.4,.4,0,.06,.2);
    put(p.oct,gem,0,h+1.12,0,.18,.28,.19);
   }else if(lap===4||lap===2){
    for(let j=-1;j<=1;j++)put(p.oct,j===0?gem:light,j*.21,h+.92,0,.13,j===0?.49:.33,.15,-j*.42);
   }else{
    disk(light,h+.72,.25,.14);
    bead(gem,0,h+.99,0,.29,.28,.29);
    bead('#fff6c5',-.1,h+1.07,.22,.061);
   }
   put(p.oct,gem,0,h+.185,.319,.143,.205,.068);
  }else if(kind==='tree'){
   if([3,6,10].includes(lap)){
    disk(shade,1.02,.16,2.06);
    for(let j=0;j<3;j++){
     disk(j===1?light:gem,.55+j*.53,.2,.115);
     put(p.oct,j===1?gem:light,(j-1)*.42,1.93,0,.34,.87,.41,(1-j)*.54);
    }
   }else{
    const sun=lap===7||lap===4;
    disk('#9f6947',.87,.153,1.82);
    for(let j=0;j<7;j++){
     const a=2*PI*j/7;
     put(p.mid,j%2?'#498678':'#82ae70',Math.cos(a)*.56,1.64+.34*Math.sin(j),Math.sin(a)*.56,
      sun?.88:.61,sun?.13:.56,.43,0,.05,-a);
    }
    if(!sun)bead('#8dbc76',0,2.08,0,.75,.76,.71);
    for(let j=0;j<4;j++)bead(j%2?'#ffbd42':'#ee7360',Math.sin(j*3.8)*.64,1.46+.37*Math.cos(j*2.3),.88,.116);
   }
  }else{
   // Wayside stalls for roads with sparse houses, including the bamboo wood.
   box(shade,0,.14,0,2.73,.38,1.87);
   box(light,0,.98,0,2.42,1.56,1.64);
   for(const sign of [-1,1]){
    box(shade,sign*1.09,1,.85,.125,1.81,.12);
    box(base,sign*.67,2.14,0,1.79,.24,2.21,-sign*.48);
    for(let j=0;j<4;j++)box(shade,sign*.67,2.28,(j-1.5)*.67,1.79,.056,.065,-sign*.48);
    box(shade,sign*1.16,1.36,.92,.13,.72,.17);
    bead(gem,sign*1.16,1.31,1.04,.18,.24,.19);
   }
   box(shade,0,2.63,0,.28,.18,2.38);
   box(shade,0,1.29,.84,1.75,.83,.12);
   box('#ffda95',0,1.27,.915,1.54,.67,.05);
   for(let j=-1;j<=1;j++)box(shade,j*.43,1.27,.958,.06,.78,.063);
   box(shade,0,.89,.99,1.98,.115,.45);
   for(let j=-3;j<=3;j++)box(j%2?gem:'#ffefce',j*.277,1.75,1.03,.28,.11,.68,0,.34);
  }
  c.endSite();
 }
 // Put a visible object just inside every battle. Keep it clear of the
 // doors, which move with the screen width on phones.
 for(const [i,wave] of [...d.waves,d.mid,d.boss].filter(Boolean).entries()){
  const x=wave.at+1.16;
  if(sites.some(s=>s.z>=-7.6&&Math.abs(s.x-x)<s.w+1.02))continue;
  const kind=['tree','pillar','house'][(n+i+lap)%3];
  place(kind,x,kind==='house'?-5.66:-4.13,kind==='house'?.77:.89,i);
 }
 // Fill only the open stretches.
 const crowded=x=>sites.some(s=>s.z> -8.6&&Math.abs(s.x-x)<s.w+1.34);
 for(let i=0,x=4.4;x<c.L-1.2;x+=5.4+((index*7+i*3)%7)*.32,i++){
  if(crowded(x))continue;
  const needHouse=!sites.some(s=>s.kind==='house'&&Math.abs(s.x-x)<10);
  const kind=i===0?'pillar':needHouse?'house':(i+n)%3===0?'tree':'pillar';
  place(kind,x,kind==='house'?-4.96:-3.25-.29*((i+n)%3),.81+.075*((n+i)%4),i);
 }
 // Some themed roads (machine hangars, space stations, dense forests)
 // have a single dominant shape. Always make the other two available.
 for(const kind of ['tree','house','pillar']){
  if(sites.some(s=>s.kind===kind&&s.x>0&&s.x<c.L))continue;
  for(let x=5.9;x<c.L;x+=22)place(kind,x,kind==='house'?-5.6:-3.63,.94,n);
 }
}

// The same primitives that were in the street become a loose roof, walls
// and beams. Each pivots about its own base instead of shrinking in place.
function mesh(s,b){
 const m=b.mesh({outline:false,castShadow:false,receiveShadow:true,rough:.86,rim:.4});
 s.group.add(m);return m;
}
function fracture(s){
 const tree=s.kind==='tree',post=s.kind==='pillar';
 s.group=new T.Group();s.group.position.set(s.x,s.y,s.z);root.add(s.group);
 s.pieces=[];
 s.bins.forEach((bin,j)=>{
  if(!bin.length)return;
  const y=tree?0:post?.1+j*.68:j===2?1.9*s.size:0;
  const geo=G.stage.movingGeometry(bin,s.x,s.y+y,s.z);
  const m=new T.Mesh(geo,G.look.vmat({rough:.86,rim:.4}));
  m.receiveShadow=true;s.group.add(m);
  m.position.y=y;
  s.pieces.push({m,j,y});
 });
 const b=G.look.builder(),g=G.look.geo;
 let seed=(Math.round(s.x*172)+13)>>>0;
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 if(tree){
  b.add(g.cylinder(.137,.21,.38,9),'#986343',[0,.16,0]);
  b.add(g.cylinder(.127,.137,.036,9),'#ffd48a',[0,.36,0]);
  for(let k=0;k<5;k++)b.add(g.cone(.044,.12+rand()*.2,5),'#cc8d51',[Math.sin(k)*.108,.39,Math.cos(k)*.112]);
 }else{
  b.add(g.box(),'#80706c',[0,.03,0],null,[s.w*1.78,.19,post?.72:1.47]);
 }
 const colors=tree?['#765137','#82b463','#e3ab74']:['#a6887b','#d9bfa0','#9e6c59','#897883'];
 for(let j=0;j<(tree?9:post?12:21);j++){
  const u=rand(),x=(rand()-.5)*(s.w*1.94+.68);
  b.add(g.box(),colors[j%colors.length],[x,rand()*.15+.074,(rand()-.46)*(post?1.3:1.94)],
   [rand()*.72,rand()*3,rand()-.5],tree?[.26,.085,.11]:[.22+u*.27,.19+u*.14,.26]);
 }
 s.stump=mesh(s,b);s.stump.visible=false;
}
function burst(k,x,y,z,opts){G.fx?.burst?.(k,x,y,z,opts);}
function destroy(s,dir,actor){
 if(s.broken||!s.ranges.length)return false;
 s.broken=true;s.age=0;s.dir=dir||1;
 mask(s,true);fracture(s);moving.push(s);
 const tree=s.kind==='tree',color=tree?'#ffdd91':'#ffb966';
 const y=s.y+1.1;
 const z=Math.max(s.z,-6.8);
 burst('hitBig',s.x,y,s.z+.64,{color,scale:1.26,dir:s.dir,kind:'blunt'});
 burst('dust',s.x,s.y+.26,s.z+.65,{scale:1.25,dir:s.dir,count:6});
 if(!G.feedback?.reduced){
  G.cam?.shake?.(tree?.86:1.38,9);
  // Carry the force from the belt into the facade along the depth axis.
  for(let j=0;j<3;j++)burst('sparkle',s.x-(2-j)*s.dir*.22,y+j*.14,
   -1.42+(z+1.42)*j*.45,{color,dir:s.dir,count:3,scale:.48+j*.17});
 }
 G.audio?.sfx?.('hitBig',{pitch:tree?1.27:.8,vol:.4});
 G.bus.emit('sceneryBreak',{kind:s.kind,x:s.x,y:s.y,z:s.z,actor,dir:s.dir});
 return true;
}
function move(s){
 const t=++s.age,tree=s.kind==='tree',post=s.kind==='pillar',dir=s.dir;
 const small=G.feedback?.reduced;
 if(t===7){
  s.stump.visible=true;
  G.bus.emit('wreck',{kind:s.kind,x:s.x,y:s.y,z:Math.max(-2.78,s.z),dir,backZ:s.z});
  if(!tree)G.audio?.sfx?.('earthSlam',{pitch:post?1.27:.93,vol:.42});
 }
 for(const {m,j,y} of s.pieces){
  const u=clamp((t-(j===2?6:1))/(tree?29:post?24:28)),sq=u*u;
  const side=tree?dir:post?(j===2?-dir:dir):j===0?-1:j===1?1:dir;
  const a=small?0:side,cap=j===2;
  const angle=tree?1.51:post?1.4:.58;
  m.rotation.z=-a*(angle*sq+.034*Math.sin(t*1.4)*(1-u));
  m.rotation.x=small?0:Math.sin(u*PI)*.22;
  m.position.x=a*(tree?.12:cap?1.13:.77)*u;
  m.position.z=(small?0:cap?.79:.38)*u;
  m.position.y=y+(small?0:cap?.48:.14)*Math.sin(u*PI)-sq*(tree?.04:cap?y+.34:1.46);
  if(u===1){
   m.position.y-=(t-29)*.19;
   if(t>=42)m.visible=false;
  }
 }
 if(t===22||t===32){
  const x=tree?s.x+1.46*dir:s.x;
  burst('dust',x,s.y+.21,s.z+.68,{scale:t===22?1.5:.8,dir,count:6});
  if(tree&&t===22)burst('sparkle',x,s.y+.34,s.z+.91,{count:10,color:'#acdf57',scale:1.05});
 }
 if(t<43)return false;
 for(const {m} of s.pieces){m.removeFromParent();m.geometry.dispose();}
 s.pieces=null;
 return true;
}

// Resolve against the back edge of the playable belt; scenery is set back
// by a varying distance for perspective. A long launch crosses multiple
// posts. An ordinary punch, a walking actor or a reposition is never a hit.
function sweep({actor,fromX,toX,z,y,dir,power,hero=false,radius=.22,all=false}){
 if(!active()||!(power>=2)||!Number.isFinite(fromX+toX+z+y+radius))return false;
 if(z<G.cfg.ZMIN-1.35||z>(hero||all?G.cfg.ZMAX+.2:1.16))return false;
 const l=Math.min(fromX,toX)-radius,r=Math.max(fromX,toX)+radius;
 let hit=false;
 // A player can also smash the actual vault by aiming a heavy attack at
 // the door in the rear lane. Keep ordinary centre-lane play unchanged.
 if(!hero&&actor?.team===0&&z<=-1.16&&G.structures?.active){
  for(const wall of G.structures.pair){
   const x=wall.x-wall.dir*.78;
   if(wall.damage<2&&x+.64>=l&&x-.64<=r&&y-wall.root.position.y<=2.72){
    if(G.structures.impact({actor,x:wall.x,y,z,dir:wall.dir,power:2}))hit=true;
   }
  }
 }
 for(const s of sites){
  if(s.broken||s.x+s.w<l||s.x-s.w>r||y>s.y+(s.kind==='house'?4.1:3.48)||y<s.y-1.04)continue;
  if(!destroy(s,dir,actor))continue;
  hit=true;
 }
 return hit;
}
const live=p=>p?.team===0&&!p.dead&&!p.companion&&!p.removed;
function shock(p,x,z,y,radius){
 if(live(p))bursts.push({actor:p,fromX:x,toX:x,y,z,dir:p.face,power:2,radius,all:true});
}
G.bus.on('weaponExplosion',d=>{
 if(d.radius>=.74||d.grenade)shock(d.ent,d.x,d.z,d.y,clamp(d.radius,.95,3.65));
});
G.bus.on('kuroGroundSlam',d=>shock(d.ent,d.x,d.z,d.y,2.62));
G.bus.on('ult',({ent:p})=>{
 if(live(p)&&active())casts.set(p,0);
});
G.bus.on('hit',d=>{
 const p=d.src,e=d.target;
 if(!live(p)||!active()||d.blocked||d.prop||!(d.dmg>0)||e?.team!==1)return;
 if(!d.armored&&(d.launch||d.power>=2||d.grab)){
  flights.set(e,{x:e.x,z:e.z,age:0,started:false,grab:!!d.grab});
 }else flights.delete(e);
 if(!d.grab&&!d.launch&&d.power>=3)shock(p,e.x,e.z,e.y,1);
});
G.bus.on('kuroWallSlam',({ent,enemy})=>{
 if(enemy)shock(ent||G.player,enemy.x,enemy.z,enemy.y,.98);
});
function track(){
 for(const [e,f] of flights){
  const dx=e.x-f.x;
  if(e.removed||e.removeMe||e.happy||e._mobArrival||e.transforming||e._frenzyShift||
   ++f.age>86||Math.abs(dx)>1.75||e.entered===false){flights.delete(e);continue;}
  if(Math.abs(dx)>.055&&!e.grabbedBy){
   f.started=true;
   const hit=sweep({actor:e,fromX:f.x,toX:e.x,z:e.z,y:e.y+e.height*.45,
    dir:Math.sign(dx),power:2,radius:e.radius,all:true});
   if(hit)lastLaunch.set(e,G.game.stageTime);
  }else if(f.age>4&&!e.grabbedBy&&(e.onGround||f.started)){flights.delete(e);continue;}
  f.x=e.x;f.z=e.z;
 }
}
// Called in the same active frames as weapon/prop contact. A dash checks
// the entire sweep on each tick. Long weapons use their true equipped range.
function attack(p,ctx,a){
 if(!active()||!live(p))return;
 const r=ctx.ref.player,dir=p.face||1;
 if(casts.has(p)){
  const t=casts.get(p)+1;
  if(t>46||r.state==='down'||r.state==='hurt')casts.delete(p);
  else{
   if(t===11||t===25)shock(p,p.x+dir*.82,p.z,p.y,2.6);
   casts.set(p,t);
  }
 }
 const d=a?.def;
 if(d&&a.t>=d.act[0]&&a.t<=d.act[1]&&
   (d.finisher||d.special||d.ultMove||d.bighammer||d.dmg>=18||d.kuroVault||
    d.hammerImpact||a.type==='trioSpin'||d.knock&&d.dmg>0)){
  const length=d.castChain?G.weaponArts.range(p,a):(d.contactRange??d.reach??72)/60;
  if(!d.mkBazooka&&!d.mkGL&&!d.mkGrenade&&!(d.cast&&!(d.dmg>0))){
   const reach=clamp(length,.77,10);
   sweep({actor:p,fromX:p.x-(d.omni?reach:.09)*dir,toX:p.x+dir*reach,z:p.z,
    y:p.y+.54,dir,power:2,all:!!(d.ultMove||d.hammerImpact)});
  }
 }
 if(['mugetsu','ichimonji','sgact','fworks','gquake','nrailfire'].includes(r.state)){
  sweep({actor:p,fromX:p.x-.68*dir,toX:p.x+dir*1.44,z:p.z,y:p.y+.51,dir,power:2});
 }
 for(const q of ctx.ref.projectiles){
  if(q.owner!=='player'||q.glKind||!(q.blast||q.wave||q.dmg>=17||q.pierce&&q.dmg>=12))continue;
  const x=q.x/60,z=p.z+(q.y-ctx.lane)/60,y=ctx.floor+(q.zz||0)/60;
  sweep({actor:p,fromX:x-(q.vx||0)/60,toX:x,z,y,dir:Math.sign(q.vx||dir),
   power:2,radius:clamp((q.r||16)/60,.14,1.25)});
 }
}
function depth(e){
 const start=lastLaunch.get(e);
 if(start==null||G.feedback?.reduced)return 0;
 const u=(G.game.stageTime-start)/12;
 if(u<0||u>=1||e.dead||e.team===0&&!e.hurtPresentation){lastLaunch.delete(e);return 0;}
 return -Math.sin(PI*u)*clamp(e.z+2.89,0,2.32);
}
G.bus.on('heroCrash',({ent,kind})=>{
 if(kind==='scenery'&&ent)lastLaunch.set(ent,G.game.stageTime);
});
function tick(){
 if(!active())return;
 track();
 for(const q of bursts)sweep(q);
 bursts.length=0;
 for(let i=moving.length-1;i>=0;i--)if(move(moving[i]))moving.splice(i,1);
}
G.sceneryDamage={prepare,bake,join,bind,roadside,reset,clear,sites,attack,depth,sweep,tick};
})();

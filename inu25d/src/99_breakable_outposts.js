// Treasure houses sit behind the belt. Their coursed side walls rise only
// while the fight is locked. Positive local X always points into the arena.
(function(){
'use strict';
const G=window.G,T=window.THREE,PI=Math.PI,TAU=PI*2;
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const ease=t=>1-(1-clamp(t))**3;
const gold='#ffbe4e',cream='#fff3c7',charcoal='#382638';
const styles=[
 // wall, quoins, beam, roof, roof edge, door
 ['#f6d294','#d69166','#773d35','#bd4051','#fa7751','#328898'],
 ['#ffeaa8','#d59465','#724338','#da4755','#fff0bb','#508861'],
 ['#b3d6e7','#6a89ad','#39385e','#6468c9','#87ffff','#28678b'],
 ['#c2f2df','#75b8c3','#3c647f','#dd6b90','#ffd2aa','#409caa'],
 ['#fff6dc','#d2967c','#732e35','#324766','#e4a550','#be363e'],
 ['#a5b7c8','#69788a','#37374c','#994039','#ff9144','#446078'],
 ['#ffe2ac','#d5945e','#99553b','#e98b39','#ffdc69','#2c998b'],
 ['#ffded0','#d3958c','#88445c','#d6658a','#fff1af','#7f9d62'],
 ['#fff1cf','#b3a483','#743e2e','#497d7f','#f2c15c','#c94942'],
 ['#a8a6bd','#7c7b94','#383449','#4a5674','#fa7450','#55597b']
];
const CX=.78,CZ=-3.64,FZ=-2.69;
let current=null;
const sites=new Map();
// Twins and later gates share a single set of static buffers per stage.
// Only each wall's crack seams (which depend on the hit) are unique.
const templates=[];
function piece(s,part,data){
 const {geo,pivot}=data,o=new T.Mesh(geo,s.mat);
 o.position.copy(pivot);o.name=part;
 o.castShadow=!s.light;
 o.receiveShadow=true;s.root.add(o);
 const slot={o,pivot,shared:data.shared};
 s.parts.push(slot);return slot;
}
function masonry(s,part,fn){
 const share=!s.built,index=s.parts.length;
 if(share&&templates[index])return piece(s,part,templates[index]);
 const phone=s.light;
 const b=G.look.builder(),g=G.look.geo;
 const box=(c,x,y,z,w,h,d,rz=0,ry=0,rx=0)=>b.add(g.box(),c,[x,y,z],[rx,ry,rz],[w,h,d]);
 const ball=(c,x,y,z,w,h=w,d=w,rz=0)=>b.add(phone&&Math.max(w,h,d)<.38?g.sphere(1,7,4):g.sphere(1,12,8),c,[x,y,z],[0,0,rz],[w,h,d]);
 const cyl=(c,x,y,z,rt,rb,h,segments=16)=>b.add(g.cylinder(rt,rb,h,segments),c,[x,y,z]);
 const disk=(c,x,y,z,r,h=.045)=>b.add(g.cylinder(r,r,h,phone?(r<.1?7:14):20),c,[x,y,z],[PI/2,0,0]);
 const ring=(c,x,y,z,r,t)=>b.add(g.torus(r,t,phone?4:5,phone?(r<.1?9:16):24),c,[x,y,z]);
 const paw=(x,y,z,v)=>{
  ball(gold,x,y-.025*v,z,.115*v,.087*v,.04*v);
  for(let i=0;i<4;i++){
   const a=(i-1.5)*.64;
   ball(cream,x+Math.sin(a)*v*.18,y+(.02+Math.cos(a)*.145)*v,z,.041*v,.055*v,.033*v,-a*.65);
  }
 };
 fn({box,ball,cyl,disk,ring,paw,b,g});
 const geo=b.build();geo.computeBoundingBox();
 const pivot=geo.boundingBox.getCenter(new T.Vector3());
 geo.translate(-pivot.x,-pivot.y,-pivot.z);
 const data={geo,pivot,shared:share};
 if(share)templates[index]=data;
 return piece(s,part,data);
}
// Merge the intact facade, crest, roof and step into one draw. The
// independent animated pieces take over on the first frame of a collapse.
function exterior(s){
 const entry=s.parts.length;
 if(!templates[entry]){
  const spans=[s.base,...s.breakers].map(({o,pivot})=>{
   const geo=o.geometry;
   return {geo,pivot,vo:0,nv:geo.attributes.position.count,count:geo.index.count};
  });
  const geo=G.stage.movingGeometry(spans);
  templates[entry]={geo,pivot:new T.Vector3(),shared:true};
 }
 s.exterior=piece(s,'intact-vault',templates[entry]);
 for(const {o} of [s.base,...s.breakers])o.visible=false;
}
function house(s){
 const [stone,brick,wood,roof,trim,door]=s.colors;
 const lap=s.lap,x=CX,z=CZ,f=FZ;
 const industrial=lap===3||lap===6||lap===10;
 s.base=masonry(s,'vault-footing',({box,ball})=>{
  box(wood,x,.07,z,2.44,.23,2.06);
  box(brick,x,.20,z,2.33,.16,1.99);
  for(let i=0;i<3;i++)box(i===2?stone:brick,x,.045+i*.072,f+.18-.085*i,1.15-i*.12,.10,.52-.11*i);
  for(const side of [-1,1]){
   for(let i=0;i<5;i++){
    const u=x+side*(.69+i*.098);
    ball(industrial?brick:i%2?'#478e63':'#77af63',u,.13+i%2*.064,f+.12,.16,.15,.13);
    if(!industrial&&i%2)ball(i===1?cream:gold,u,.34,f+.17,.072);
   }
  }
 });
 for(const side of [-1,1]){
  const panel=masonry(s,'vault-facade',({box,ball,disk,ring})=>{
   const u=x+side*.555;
   box(stone,u,1.17,z,1.108,1.83,1.90);
   box(wood,u,2.05,z,1.14,.16,2.06);
   for(let i=0;i<6;i++){
    box(i%2?brick:stone,x+side*1.03,.39+i*.283,f+.016,.24+(i%2)*.11,.26,.14);
    box(i%2?stone:brick,x+side*1.096,.39+i*.283,z-.77,.13,.26,.31+(i%2)*.14);
   }
   box(wood,x+side*.97,1.15,f+.081,.085,1.79,.076);
   box(wood,x+side*.697,1.28,f+.058,.46,.72,.10);
   box('#563045',x+side*.697,1.30,f+.11,.355,.56,.04);
   for(const row of [-1,1])for(const col of [-1,1]){
    box(row>0?'#ffec99':'#ffb448',x+side*.697+col*.088,1.30+row*.14,f+.137,.128,.23,.026);
   }
   box(wood,x+side*.697,.89,f+.11,.53,.076,.22);
   if(lap===10)for(let i=-1;i<=1;i++)box(charcoal,x+side*.697+i*.096,1.3,f+.18,.032,.76,.06);
   // Recessed double door with braces, studs and a sunlit lock.
   box(wood,x+side*.24,.914,f+.06,.48,1.35,.17);
   for(let i=0;i<3;i++)box(door,x+side*(.077+i*.13),.86,f+.163,.122,1.15,.048);
   for(const y of [.43,1.31]){
    box(wood,x+side*.226,y,f+.198,.39,.074,.061);
    for(const dx of [.09,.33])disk(gold,x+side*dx,y,f+.24,.023);
   }
   disk(gold,x+side*.11,.87,f+.249,.05);ring(wood,x+side*.11,.818,f+.26,.052,.012);
   for(let i=0;i<4;i++){
    const a=side*(i+.5)*PI/8;
    box(i%2?brick:wood,x+Math.sin(a)*.455,1.36+Math.cos(a)*.455,f+.13,.17,.15,.215,-a);
   }
   if(lap===5||lap===9||lap===4){
    box(wood,x+side*1.14,1.90,f+.095,.08,.34,.07);
    ball(lap===4?'#ffae95':'#f34a3e',x+side*1.14,1.63,f+.11,.135,.205,.135);
    for(const h of [1.44,1.82])box(wood,x+side*1.14,h,f+.11,.14,.052,.13);
   }
  });
  s.breakers.push({...panel,side,role:'panel'});
 }
 const crest=masonry(s,'vault-paw-seal',({disk,ring,paw,box})=>{
  box(wood,x,1.94,f+.13,1.01,.24,.14);
  disk(wood,x,1.94,f+.224,.324,.085);ring(gold,x,1.94,f+.286,.282,.036);paw(x,1.92,f+.303,1.10);
 });
 s.breakers.push({...crest,side:.5,role:'crest'});
 const cap=masonry(s,'vault-crown',({box,cyl,disk,ring,ball,b,g})=>{
  box(wood,x,2.17,z,2.52,.15,2.19);
  box(trim,x,2.26,z,2.48,.065,2.16);
  if(lap===2||lap===8){
   const mush=lap===2;
   ball(roof,x,2.38,z,1.42,.81,1.31);
   ball(trim,x,2.32,z,1.46,.13,1.37);
   for(let i=-2;i<=2;i++)ball(mush?cream:'#fba8ad',x+i*.45,2.60+.15*Math.cos(i*3),z+1.158-.11*i*i,.136,.128,.096);
   if(!mush){
    for(let k=0;k<31;k++){
     const a=.39*k,r=.04+.013*k;
     ball(cream,x+r*Math.sin(a),2.73+r*Math.cos(a),z+1.27,.054);
    }
   }
   for(const i of [-1,1])ball(i<0?'#619556':'#83b356',x+i*.21,3.25,z,.30,.116,.15,i*.49);
  }else if(lap===3||lap===4){
   cyl(wood,x,2.37,z,1.19,1.31,.17,24);
   ball(roof,x,2.42,z,1.14,.75,1.02);
   for(let k=-3;k<=3;k++){
    const u=x+k*.30;
    ball(lap===4?trim:door,u,2.55,z+.93-.08*k*k,.097,.32,.12,-k*.15);
   }
   if(lap===3){
    b.add(g.torus(1.20,.046,5,30),trim,[x,2.68,z],[PI*.5,.27,.06]);
    cyl(gold,x,3.26,z,.02,.047,.37);
    ball(trim,x,3.48,z,.114);
   }else{
    ball(cream,x,3.27,z,.239);ball('#ffffff',x-.07,3.35,z+.19,.054);
   }
  }else if(industrial){
   box(roof,x,2.42,z,2.35,.32,1.91);
   for(let i=-2;i<=2;i++){
    box(brick,x+i*.48,2.64,z+.80,.35,.24,.33);
    box(trim,x+i*.48,2.43,f+.055,.19,.095,.05);
   }
   for(const side of [-1,1]){
    cyl(wood,x+side*.83,2.87,z-.51,.19,.22,.75,10);
    cyl(brick,x+side*.83,3.2,z-.51,.24,.24,.13,10);
   }
   if(lap===10)ball('#ff5140',x,2.72,z,.19,.24,.19);
   else for(let j=-2;j<=2;j++)box(gold,x+.157*j,2.61,z+.36,.09,.26,.16,-.48);
  }else if(lap===5||lap===9){
   for(let q=0;q<2;q++){
    const k=1-q*.34,h=2.28+q*.52;
    box(stone,x,h+.18,z,1.73*k,.40,1.55*k);
    for(let i=-6;i<=6;i++){
     const rise=.14*Math.pow(i/6,4);
     box(roof,x+i*.212*k,h+.22+rise,z+.55*k,.216*k,.16,1.36*k,0,0,.40);
     box(trim,x+i*.212*k,h+.013+rise,z+1.12*k,.215*k,.063,.096);
     box(roof,x+i*.212*k,h+.22+rise,z-.55*k,.216*k,.16,1.36*k,0,0,-.40);
    }
    box(wood,x,h+.49,z,2.54*k,.14,.22);
   }
   for(const i of [-1,1])ball(gold,x+i*.80,3.38,z,.078,.17,.10,-i*.45);
  }else if(lap===7){
   cyl(roof,x,2.75,z,.08,1.56,1.04,12);
   for(let i=0;i<18;i++){
    const a=i*TAU/18;
    ball(i%2?'#e3a347':'#ecbf5b',x+1.35*Math.cos(a),2.28,z+1.14*Math.sin(a),.24,.14,.19);
   }
   for(let j=-2;j<=2;j++)ball(j%2?'#479474':'#66ab67',x+j*.224,3.28,z,.31,.083,.155,-j*.4);
  }else{
   for(const i of [-1,1]){
    const a=-i*.535;
    box(wood,x+i*.67,2.63,z,1.65,.17,2.29,a);
    for(let row=0;row<4;row++)for(let k=-3;k<=3;k++){
     const u=.21+row*.34;
     box(row%2?roof:trim,x+i*u,3.185-u*.574,z+.342*k,.48,.105,.34,a);
    }
   }
   box(wood,x,3.09,z,.18,.18,2.48);
   box(brick,x+.66,3.01,z-.4,.32,.75,.34);box(wood,x+.66,3.38,z-.4,.41,.14,.41);
   for(let k=-4;k<=4;k++)box(stone,x+.195*k,2.47,f,.20,.91-.146*Math.abs(k),.14);
   disk(wood,x,2.57,f+.089,.223);ring(gold,x,2.57,f+.129,.17,.024);
   b.add(g.star(.119,.50,.022),cream,[x,2.57,f+.145]);
  }
 });
 s.breakers.push({...cap,role:'roof',side:-1});
 // The doors conceal a little coffer. Its open lid stays behind in the rubble.
 s.chest=masonry(s,'open-coffer',({box,ball,disk})=>{
  box(wood,x,.54,z+.52,1.04,.55,.59);
  box('#9d4734',x,.56,z+.56,.95,.42,.6);
  box(wood,x,.99,z+.24,1.01,.58,.11,0,0,-.28);
  box('#522236',x,.99,z+.295,.88,.44,.073,0,0,-.28);
  for(const side of [-1,1]){
   box(gold,x+.42*side,.57,z+.57,.075,.52,.65);
   box(gold,x+.42*side,.99,z+.24,.071,.63,.16,0,0,-.28);
  }
  for(const y of [.33,.79])box(gold,x,y,z+.55,1.04,.064,.68);
  box(gold,x,.62,z+.92,.20,.22,.044);
  disk(charcoal,x,.63,z+.955,.043);
  for(let j=0;j<9;j++)ball(j%3?gold:cream,x+.37*Math.cos(j*3.7),.82+j%3*.045,z+.52+.17*Math.sin(j),.091,.052,.094);
 });
 s.chest.o.visible=false;
}

function rampart(s){
 const [stone,brick,wood,roof,trim]=s.colors;
 const w=masonry(s,'lock-wall',({box,ball,disk})=>{
  // A stepped parapet keeps fighters visible in the foreground lane.
  for(let i=0;i<8;i++){
   const z=-2.42+i*.637,h=i<3?1.11:i<6?.91:.72;
   box(wood,-.23,h*.5,z,.40,h,.64);
   for(let j=0;j<4;j++)box((i+j)%3?brick:stone,-.211,(j+.5)*h/4,z,.49,h/4-.021,.619);
   box(stone,-.22,h+.041,z,.565,.11,.638);
  }
  for(const k of [-2.50,-.31,2.10]){
   const h=k>0?.96:k===-2.50?1.43:1.21;
   box(wood,-.254,h*.5,k,.599,h,.39);
   for(let j=0;j<4;j++)box(j%2?brick:stone,-.25,(j+.5)*h/4,k,.626,h/4-.026,.446);
   box(wood,-.24,h,k,.69,.11,.51);
   box(roof,-.24,h+.10,k,.62,.097,.48);
   ball(trim,-.24,h+.21,k,.098);
   if(k>0){
    disk(wood,-.24,.56,k+.228,.174);
    box(gold,-.24,.56,k+.27,.156,.156,.029,PI*.25);
   }
  }
 });
 s.wall=w;
}
// Forked dark seams edged with freshly exposed pale stone. Draw on the
// inside wall at the actual Z of the hit and propagate into the vault.
function fracture(s,hit){
 const z=clamp(hit.z,-2.32,1.97),y=clamp(hit.y-s.root.position.y,.23,.85);
 const build=frontOnly=>masonry(s,frontOnly?'cracked-doorway':'wall-fracture',({box})=>{
  function line(front,u,v,a,b){
   const l=Math.hypot(a-u,b-v),angle=Math.atan2(b-v,a-u);
   for(let i=0;i<2;i++){
    const col=i?'#2d1824':'#ffe0a5',w=i?.047:.072;
    if(front)box(col,(a+u)/2,(v+b)/2,FZ+.284+i*.009,l+.022,w,.012,angle);
    else box(col,.079+i*.01,(v+b)/2,(u+a)/2,.012,w,l+.02,0,0,-angle);
   }
  }
  if(!frontOnly)for(let j=0;j<7;j++){
   const a=j*TAU/7;
   let u=z,v=y;
   for(let k=1;k<=3;k++){
    const r=k*.245,q=a+.24*(k%2?1:-1);
    const dx=clamp(z+Math.cos(q)*r,-2.62,2.25),dy=clamp(y+Math.sin(q)*r,.06,z>1.15?.74:.95);
    line(false,u,v,dx,dy);u=dx;v=dy;
   }
  }
  if(frontOnly)for(const side of [-1,1]){
   let u=CX+side*.43,v=1.6;
   for(let k=0;k<5;k++){
    const dx=u+side*(k%2?-.065:.244),dy=v-(k===2?.39:.225);
    line(true,u,v,dx,dy);
    if(k===2)line(true,u,v,u-side*.16,v-.18);
    u=dx;v=dy;
   }
  }
 });
 s.seam=build(false);s.seam.o.castShadow=false;
 s.split=build(true);s.split.o.castShadow=false;
}
function create(ev,dir,x){
 const root=new T.Group();root.name=dir<0?'left-treasure-house':'right-treasure-house';
 root.scale.x=-dir;G.scene.add(root);
 const lap=G.stage.info.lap||1;
 const s={dir,ev,id:G.stage.index+':'+G.stage.st.seq.indexOf(ev)+':'+(dir<0?'L':'R'),
  root,lap,light:G.quality.tier>0,colors:styles[lap-1]||styles[0],parts:[],breakers:[],damage:0,gate:0,age:0,
  mat:G.look.vmat({instance:true,rough:.86})};
 house(s);rampart(s);s.wall.o.visible=false;
 exterior(s);s.built=true;
 s.rockGeo=s.light?new T.IcosahedronGeometry(1,0):new T.DodecahedronGeometry(1,0);
 s.rockGeo.setAttribute('color',new T.BufferAttribute(new Float32Array(s.rockGeo.attributes.position.count*3).fill(1),3));
 const rubble=s.rubble=new T.InstancedMesh(s.rockGeo,s.mat,45);
 rubble.name='fallen-masonry';rubble.count=0;rubble.frustumCulled=false;
 rubble.castShadow=!s.light;root.add(rubble);s.chips=[];
 position(s,x);return s;
}
function position(s,x){
 if(x===s.x)return;
 s.x=x;s.root.position.set(x,G.terrain?.baseAt?.(x,0)||0,0);
}
function dispose(s){
 s.root.removeFromParent();s.rubble.dispose();s.rockGeo.dispose();s.mat.dispose();
 for(const p of s.parts)if(!p.shared)p.o.geometry.dispose();
}
function clear(){
 for(const pair of sites.values())for(const s of pair)dispose(s);
 for(const t of templates)t.geo.dispose();
 templates.length=0;sites.clear();current=null;
}
const dummy=new T.Object3D(),tint=new T.Color();
function spawnStones(s,collapse){
 const n=s.light?(collapse?19:6):(collapse?34:10);
 for(let i=0;i<n;i++){
  const phase=i*2.4,size=.065+.12*(.5+.5*Math.sin(i*8.17));
  const house=collapse&&i>7;
  const x=house?CX+Math.cos(phase)*.84:0;
  const z=house?FZ-.75+Math.sin(phase):s.z;
  s.chips.push({x,z,y:house?1.2+1.13*Math.abs(Math.sin(i)):s.y,
   size:house?size*1.48:size,angle:phase,life:18+(i%7)*2,age:0,
   endX:house?x+.68*Math.cos(i*7.3):.07+Math.abs(Math.cos(phase))*.64,
   endZ:house?CZ+.75+Math.sin(i*7.11)*.98:z+.8*Math.sin(phase)});
  s.rubble.setColorAt(s.chips.length-1,tint.set(s.colors[i%4]));
 }
 s.rubble.instanceColor.needsUpdate=true;
 s.rubble.count=s.chips.length;
}
function stones(s){
 let i=0;
 for(const a of s.chips){
  const t=G.feedback?.reduced?1:clamp(++a.age/a.life);
  const x=a.x+(a.endX-a.x)*t,z=a.z+(a.endZ-a.z)*t;
  const floor=G.terrain?.heightAt(s.x-s.dir*x,z)||0;
  const y=(a.y+3.8*t)*(1-t)+t*(a.size*.30+floor-s.root.position.y);
  dummy.position.set(x,y,z);dummy.rotation.set((1-t)*4+a.angle,a.angle*.35,t*6);
  dummy.scale.set(a.size*1.4,a.size*.77,a.size);
  dummy.updateMatrix();s.rubble.setMatrixAt(i++,dummy.matrix);
 }
 s.rubble.instanceMatrix.needsUpdate=true;
}
function burst(kind,x,y,z,options){G.fx?.burst?.(kind,x,y,z,options);}
function release(s){
 const x=s.x-s.dir*1.23,z=clamp(s.z*.48,-1.55,1.33);
 const y=G.platforms?.floorAt(x,z,1.8)??G.terrain?.heightAt(x,z)??0;
 const originX=s.x-s.dir*CX,originY=s.root.position.y+1.22,originZ=FZ+.3;
 burst('sparkle',originX,originY,originZ,{color:'#ffe68a',count:12,scale:1.33});
 G.buildingLoot?.drop({x,y,z,dir:s.dir,stage:G.stage.index,id:s.id,originX,originY,originZ});
 G.bus.emit('buildingDown',{x,y,z,id:s.id,dir:s.dir});
}
function impact(hit){
 if(!current||!G.stage.st.locked||current[0].ev!==G.stage.st.active?.ev)return false;
 const s=current[hit.dir<0?0:1];
 if(s.damage>=2||!Number.isFinite(hit.x+hit.z+hit.y)||Math.abs(hit.x-s.x)>.65)return false;
 const power=hit.power>=2?2:1;
 s.z=clamp(hit.z,G.cfg.ZMIN,G.cfg.ZMAX);s.y=clamp(hit.y-s.root.position.y,.38,1.21);
 s.age=0;s.damage=Math.min(2,s.damage+power);
 const collapse=s.damage===2;
 if(!s.seam)fracture(s,hit);
 spawnStones(s,collapse);
 const x=s.x-s.dir*.08,y=s.root.position.y+s.y;
 G.bus.emit('wallSlam',{...hit,x,y,z:s.z,power,collapse});
 burst('dust',x,y,s.z,{count:5,dir:-s.dir,scale:.83});
 burst('stars',x,y,s.z,{count:4,scale:.44});
 G.audio?.sfx?.('hitBig',{pitch:.68,vol:.57});
 if(!G.feedback?.reduced)G.cam.shake(collapse?.77:.45,11);
 return true;
}

function animate(s,locked){
 const reduced=G.feedback?.reduced;
 s.age++;
 const falling=s.damage===2,t=s.age;
 const open=locked&&(!falling||t<10);
 s.gate=clamp(s.gate+(open?.093:-.075));
 const w=s.wall;
 w.o.visible=s.gate>0;
 w.o.position.y=w.pivot.y-(1-ease(s.gate))*1.82;
 if(s.seam){
  s.seam.o.visible=open;
  s.split.o.visible=!falling||t<10;
  s.chest.o.visible=falling&&t>=12;
 }
 if(!s.damage)return;
 if(t<=33)stones(s);
 if(t<=20){
  s.mat.userData.uFlash.value=.44*Math.max(0,1-t/8);
  s.root.rotation.z=reduced?0:.037*Math.sin(t*1.39)*Math.max(0,1-t/20);
 }
 if(!falling||t>53)return;
 if(t===1){s.exterior.o.visible=false;s.base.o.visible=true;}
 if(t===12){
  G.bus.emit('wreck',{kind:'treasury',x:s.x-s.dir*CX,z:FZ+.3,y:s.root.position.y,dir:-s.dir});
  G.audio?.sfx?.('earthSlam',{pitch:1.17,vol:.54});
  burst('dust',s.x-s.dir*CX,1.02,FZ,{count:7,dir:-s.dir,scale:1.26});
 }
 if(t===16)release(s);
 if(t===31)burst('dustRing',s.x-s.dir*CX,.19,FZ,{scale:.95,count:7});
 for(const {o,pivot,side,role} of s.breakers){
  const cap=role==='roof',seal=role==='crest';
  const u=clamp((t-(cap?12:seal?5:9))/(cap?38:29));
  o.position.copy(pivot);
  const tilt=reduced?0:1;
  o.position.x+=side*u*(cap?.61:.79)*tilt;
  o.position.z+=u*(seal?1.56:cap?-.26:.08)*tilt;
  o.position.y+=u*(1-u)*(cap?1.68:seal?4:.87)*tilt-u*u*(pivot.y+1.31);
  o.rotation.z=-side*u*tilt*(seal?4:cap?.54:.96);
  o.rotation.x=u*tilt*(cap?-.51:.31);
  o.visible=u<1;
 }
}
function tick(){
 const st=G.stage.st;
 if(G._arena||!st?.def||st.title||!G.stage.info)return;
 const fight=st.active,ev=fight?.ev||st.seq[st.ptr];
 if(ev&&(fight||ev.at-G.player.x<17)){
  const bounds=fight?[fight.lockA,fight.lockB]:G.stage.fightRange(ev);
  if(!sites.has(ev))sites.set(ev,[-1,1].map((d,j)=>create(ev,d,bounds[j])));
  const pair=sites.get(ev);
  if(!fight||st.locked)pair.forEach((s,j)=>position(s,bounds[j]));
 }
 current=st.locked&&fight?sites.get(fight.ev):null;
 for(const pair of sites.values())for(const s of pair){
  animate(s,current===pair);
  s.root.visible=current===pair||Math.abs(s.x-G.cam.x)<(G.cam.halfW||9)+6;
 }
}
const load=G.stage.load,unload=G.stage.unload;
G.stage.load=function(...args){clear();return load.apply(this,args);};
G.stage.unload=function(){clear();return unload.call(this);};
G.bus.on('scene',d=>{if(d.name!=='play')clear();});
G.structures={tick,impact,clear,get active(){return !!current;},get pair(){return current;}};
})();

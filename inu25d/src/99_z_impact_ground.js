// A stage-local height field. The collider and painted road sample the same
// two triangles per cell. Only tiles that actually take a hit need a fine mesh.
(function(){
'use strict';
const G=window.G,T=window.THREE,{ZMIN,ZMAX}=G.cfg;
const Z0=ZMIN-.6,Z1=ZMAX+.8,NZ=48,DZ=(Z1-Z0)/NZ,DX=.125,TILE=12,ROWS=NZ+1;
const MAX_DEPTH=.78,TAU=Math.PI*2;
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const hash=(x,z)=>{const f=Math.sin(x*82.7+z*57.1)*42528.54;return f-Math.floor(f);};
let field=null;
function offset(x,z=0){
 const f=field;
 if(!f||x<0||x>=f.nx*DX||z<=Z0||z>=Z1)return 0;
 const gx=x/DX,gz=(z-Z0)/DZ,i=Math.floor(gx),j=Math.min(NZ-1,Math.floor(gz));
 const k=i*ROWS+j,u=gx-i,v=gz-j,h=f.depth;
 return -(u+v<=1 ? h[k]*(1-u-v)+h[k+ROWS]*u+h[k+1]*v
   : h[k+ROWS+1]*(u+v-1)+h[k+ROWS]*(1-v)+h[k+1]*(1-u));
}
function base(x,z){return G.terrain.baseAt(x,z);}
function surface(x,z){return base(x,z)+offset(x,z);}
function buildTile(f,tile,fine){
 const geo=new T.BufferGeometry(),pos=[],uv=[],idx=[],col=[];
 const {a,b}=tile,xx=[];
 for(let x=a;x<b;x+=fine?DX:1)xx.push(x);
 xx.push(b);
 // Include the exact corners of every incline and the two lips of a gorge.
 const holes=f.route.crossings||[];
 for(const h of f.route.hills)for(const x of [h.a,h.topA,h.topB,h.b])if(x>a&&x<b)xx.push(x);
 for(const h of holes)for(const x of [h.a,h.b])if(x>a&&x<b)xx.push(x);
 const xs=xx.sort((a,b)=>a-b).filter((x,i)=>!i||x-xx[i-1]>1e-5);
 const stride=fine?1:8,rows=NZ/stride+1;
 for(let i=0;i<xs.length;i++){
  const x=xs[i],gap=i&&holes.some(c=>(x+xs[i-1])*.5>c.a&&(x+xs[i-1])*.5<c.b);
  for(let j=0;j<=NZ;j+=stride){
   const z=Z0+j*DZ,dx=-offset(x,z),v=f.shade(x,z);
   pos.push(x,base(x,z)-dx+.002,z);uv.push(x/8,1-j/NZ);
   // The exposed inner wall has a rough, warmer broken edge and a dark bed.
   const cover=clamp(dx*13),tone=clamp(.86-dx*.94+.17*(hash(x,z)-.5),.19,.95);
   for(const channel of f.soil)col.push(v*(1-cover+channel*tone*cover));
   if(i&&j&&!gap){
    const k=pos.length/3-1;
    idx.push(k-rows-1,k-rows,k-1,k-1,k-rows,k);
   }
  }
 }
 geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
 geo.setAttribute('color',new T.Float32BufferAttribute(col,3));
 geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 geo.setIndex(idx);geo.computeVertexNormals();geo.computeBoundingSphere();
 if(tile.mesh){tile.mesh.geometry.dispose();tile.mesh.geometry=geo;}
 else{
  const m=tile.mesh=new T.Mesh(geo,f.belt.material);
  m.name='fractured-road';m.receiveShadow=true;f.root.add(m);
 }
 tile.fine=fine;
}
function start(route){
 const belt=G.stage.env?.root?.getObjectByName('belt');
 if(!belt)return null;
 const root=new T.Group();root.name='impact-terrain';G.scene.add(root);
 const nx=Math.ceil((route.length+14)/DX),cold=[3,4,6,10].includes(route.lap);
 const f=field={route,belt,root,nx,depth:new Float32Array((nx+1)*ROWS),tiles:[],hidden:[],marks:[],flying:[],recent:[],
  shade:belt.userData.shadeAt||(()=>1),soil:cold?[.66,.76,.94]:[.89,.59,.42],
  rock:cold?0x79849b:0x996848,edge:cold?0xb4c7df:0xeac594,
  fissure:cold?0x282338:0x482720};
 // Reuse the exact painted road material and align its UVs through the hills.
 // The bridge decks, skyway and the scenery beside the path are independent.
 function hide(o){if(o.visible){f.hidden.push(o);o.visible=false;}}
 hide(belt);
 G.scene.traverse(o=>{if(o.name==='continuous-painted-slope')hide(o);});
 for(let a=-TILE*2;a<nx*DX;a+=TILE)f.tiles.push({a,b:Math.min(a+TILE,nx*DX)});
 f.cutMaterial=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
 f.rockMaterial=new T.MeshStandardMaterial({roughness:.97});
 f.rockGeo=new T.DodecahedronGeometry(1,0);
 const chips=f.chips=new T.InstancedMesh(f.rockGeo,f.rockMaterial,72);
 chips.name='broken-turf';chips.frustumCulled=false;chips.count=0;root.add(chips);
 return f;
}
function clear(){
 const f=field;if(!f)return;
 for(const obj of f.hidden)obj.visible=true;
 for(const tile of f.tiles)tile.mesh?.geometry.dispose();
 f.seams?.geometry.dispose();f.cutMaterial.dispose();f.chips.dispose();
 f.rockGeo.dispose();f.rockMaterial.dispose();f.root.removeFromParent();field=null;
}
// Chips kick out in short arcs. Their final position is on the newly exposed
// surface, including when a second blow knocks away part of the rim.
const dummy=new T.Object3D(),color=new T.Color();
function scatter(f,mark){
 const {x,z,r,seed}=mark;
 const count=G.feedback?.reduced?6:15;
 for(let i=0;i<count;i++){
  const a=i*TAU/count+seed,dist=r*(.50+.66*hash(seed,i)),dx=Math.cos(a)*dist,dz=Math.sin(a)*dist*.8;
  if(z+dz<Z0+.2||z+dz>Z1-.2||G.crossings?.pitAt(x+dx,z+dz))continue;
  if(f.flying.length>=72)f.flying.shift();
  f.flying.push({x,z,dx,dz,a,age:G.feedback?.reduced?30:0,
   loft:.4+hash(i,seed)*.87,size:(.048+hash(16+i,seed)*.095)*r*.71,
   tint:i%4===0?f.edge:f.rock});
 }
}
function chips(f,advance){
 let moving=false,k=0;
 for(const c of f.flying){
  if(advance)c.age++;
  const t=Math.min(1,c.age/24),s=c.size;
  const x=c.x+c.dx*(.21+.79*t),z=c.z+c.dz*(.21+.79*t);
  const y=surface(x,z)+s*.20+4*t*(1-t)*c.loft;
  dummy.position.set(x,y,z);dummy.rotation.set((1-t)*5,c.a,(1-t)*7+c.a*.26);
  dummy.scale.set(s*1.26,s*(.55+.25*(1-t)),s*.81);dummy.updateMatrix();
  f.chips.setMatrixAt(k,dummy.matrix);if(!advance)f.chips.setColorAt(k,color.setHex(c.tint));k++;
  if(t<1)moving=true;
 }
 f.chips.count=k;f.chips.instanceMatrix.needsUpdate=true;
 if(!advance&&k)f.chips.instanceColor.needsUpdate=true;
 f.moving=moving;
}

// Split fissures follow the displaced surface. Both lips are sampled in 3D.
function cracks(f){
 const points=[],colors=[],indices=[];
 function segment(x,z,u,v,w,w2){
  const dx=u-x,dz=v-z,l=Math.hypot(dx,dz)||1,n=Math.ceil(l/.075);
  const ax=-dz/l,az=dx/l;
  for(let i=0;i<=n;i++){
   const s=i/n,cx=x+dx*s,cz=z+dz*s,b=w+(w2-w)*s,k=points.length/3;
   if(cz<=Z0+.08||cz>=Z1-.08||G.crossings?.pitAt(cx,cz))break;
   for(let j=0;j<3;j++){
    const h=j===0?-b:j===1?b:b*1.62,px=cx+ax*h,pz=cz+az*h;
    points.push(px,surface(px,pz)+.011,pz);
    color.setHex(j===2?f.edge:f.fissure);colors.push(color.r,color.g,color.b);
   }
   if(i)for(let j=k;j<k+2;j++)indices.push(j-3,j-2,j,j,j-2,j+1);
  }
 }
 for(const {x,z,r,seed} of f.marks){
  for(let i=0;i<8;i++){
   const a=seed+i*TAU/8+hash(i,seed)*.31;
   let px=x,pz=z;
   for(let j=1;j<=4;j++){
    const d=r*(.22*j+.14*hash(i,j+seed)),q=a+.22*(hash(j,i+seed)-.5);
    const u=x+Math.cos(q)*d,v=z+Math.sin(q)*d*.81;
    segment(px,pz,u,v,(5-j)*.0075,(4-j)*.0075);
    if(j===3&&i%2===0)segment(px,pz,px+.28*Math.cos(q+1),pz+.25*Math.sin(q+1),.016,0);
    px=u;pz=v;
   }
  }
 }
 const geo=new T.BufferGeometry();
 geo.setAttribute('position',new T.Float32BufferAttribute(points,3));
 geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 geo.setIndex(indices);
 if(!f.seams){f.seams=new T.Mesh(geo,f.cutMaterial);f.seams.name='ground-fissures';f.root.add(f.seams);}
 else{f.seams.geometry.dispose();f.seams.geometry=geo;}
}
function protection(route,x,z){
 let distance=Math.min(z-Z0-.20,Z1-z-.2);
 function rect(cx,cz,w,d){distance=Math.min(distance,Math.max(Math.abs(x-cx)-w,Math.abs(z-cz)-d));}
 for(const c of route.crossings||[])distance=Math.min(distance,Math.max(c.a-x,x-c.b));
 for(const h of route.hazards||[])rect(h.x,h.z,h.width*.5+.12,h.zr);
 const sky=route.skyway;
 if(sky){
  for(const a of sky.ramps)rect(a.x,a.z,1.65,1.125);
  for(const cx of [sky.x,sky.end])rect(cx,sky.z,.52,.45);
 }
 return clamp(distance/.53);
}
function strike(x,z,strength=1,y){
 const route=G.terrain.current;
 if(!route||G._arena||!Number.isFinite(x+z+strength)||x<0||x>route.length||
    z<ZMIN-.1||z>ZMAX+.1||G.crossings?.pitAt(x,z)||protection(route,x,z)<=0)return false;
 const floor=surface(x,z);
 if(y!=null&&(!Number.isFinite(y)||y>base(x,z)+.49||y<floor-.35))return false;
 const f=field||start(route);if(!f)return false;
 const now=G.time.tick;
 f.recent=f.recent.filter(p=>now-p.t<9);
 if(f.recent.some(p=>(p.x-x)**2+(p.z-z)**2<.95))return false;
 const amt=clamp(strength,1,2),r=1.32+.63*(amt-1),depth=.33+.22*(amt-1),seed=hash(x+now,z)*TAU;
 const radius=r*1.14;
 let changed=false;
 for(let i=Math.max(0,Math.floor((x-radius)/DX));i<=Math.ceil((x+radius)/DX);i++){
  const u=i*DX;
  for(let j=0;j<=NZ;j++){
   const v=Z0+DZ*j,dx=u-x,dz=(v-z)/.81;
   const d2=dx*dx+dz*dz;
   if(d2>radius*radius)continue;
   const a=Math.atan2(dz,dx),q=Math.sqrt(d2)/(r*(1+.058*Math.cos(7*a+seed)+.044*Math.sin(4*a-seed)));
   if(q>=1)continue;
   const wall=clamp((q-.21)/.79),drop=depth*(1-wall*wall*(3-2*wall));
   const k=i*ROWS+j,old=f.depth[k],mask=protection(route,u,v);
   // Accumulate damage rather than replacing an old pit with a new one.
   const next=Math.min(MAX_DEPTH*mask,old+drop*mask*(1-old/MAX_DEPTH));
   if(next>old+.00001){f.depth[k]=next;changed=true;}
  }
 }
 if(!changed){
  if(!f.tiles[0].mesh)clear();
  return false;
 }
 // Props bypass the physics pass. Seat existing crates and jars on the
 // changed road just as newly spawned ones sample the current floor.
 for(const e of G.world.ents){
  if(e.kind==='prop'&&!e.dead&&Math.abs(e.x-x)<radius&&Math.abs(e.z-z)<radius&&
     e.y<=base(e.x,e.z)+.04)e.y=e.py=surface(e.x,e.z);
 }
 f.recent.push({x,z,t:now});
 for(const tile of f.tiles){
  if(tile.a<=x+radius&&tile.b>=x-radius)buildTile(f,tile,true);
  else if(!tile.mesh)buildTile(f,tile,false);
 }
 // Only the small decorative overlays are budgeted. The entire height
 // field and all deformed tiles persist until the stage itself is reset.
 const mark={x,z,r,seed};
 f.marks=f.marks.filter(m=>(m.x-x)**2+(m.z-z)**2>.38);
 if(f.marks.length>=14)f.marks.shift();
 f.marks.push(mark);cracks(f);scatter(f,mark);chips(f,false);
 if(!G.feedback?.reduced)G.fx?.burst?.('dustRing',x,floor+.06,z,{count:10,scale:r*.83});
 return true;
}
function tick(){if(field?.moving&&!G.paused&&!G.story?.blocked&&G.hitStop<=0)chips(field,true);}
const load=G.stage.load,unload=G.stage.unload;
G.stage.load=function(...args){clear();return load.apply(this,args);};
G.stage.unload=function(){clear();return unload.call(this);};
G.bus.on('scene',d=>{if(d.name!=='play')clear();});
G.craters={strike,offset,tick,clear};
})();

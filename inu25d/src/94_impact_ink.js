// World-space comic strokes. One dynamic mesh for all players and foes.
// No full-screen flash, no extra hit-stop or shared combat random numbers.
(function(){'use strict';
const G=window.G,T=window.THREE,pi=Math.PI,cos=Math.cos,sin=Math.sin;
const live=[],last=new WeakMap(),colors=new Map(),limit=24576;
const palettes={
 inu:[0x492054,0xf24439,0xffdd4c],wanden:[0x271039,0xd0093e,0xff6452],
 kuro:[0x160f24,0x9b1747,0xff7727],shima:[0x551239,0xff610b,0xffed4a],
 guard8:[0x2e2257,0xff9f17,0xffee9c],mack:[0x36172a,0xff4012,0xffbd21],
 watch:[0x2c144f,0x9d46fb,0xffa3ee],nuko:[0x252b79,0x39bdfd,0x9ffffb],
 genghis:[0x103c4b,0x20dca4,0xffec6a],foe:[0x371133,0xe72865,0xffb656]
};
let mesh,pos,col,count=0,ink,alpha,X,Y,Z,face,size;
function init(){
 if(mesh)return;
 const g=new T.BufferGeometry();
 pos=new T.BufferAttribute(new Float32Array(limit*3),3).setUsage(T.DynamicDrawUsage);
 col=new T.BufferAttribute(new Float32Array(limit*4),4).setUsage(T.DynamicDrawUsage);
 g.setAttribute('position',pos);g.setAttribute('color',col);
 mesh=new T.Mesh(g,new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,depthTest:false,side:T.DoubleSide,toneMapped:false}));
 mesh.frustumCulled=false;mesh.renderOrder=28;mesh.name='painted-attack-strokes';G.scene.add(mesh);
}
function clear(){
 live.length=0;
 if(mesh){mesh.removeFromParent();mesh.material.dispose();mesh.geometry.dispose();mesh=null;pos=col=null;}
}
function paint(hex,a=1){
 if(!colors.has(hex))colors.set(hex,new T.Color(hex));
 ink=colors.get(hex);alpha=a;
}
function dot(x,y){
 pos.setXYZ(count,X+face*x*size,Y+y*size,Z);
 col.setXYZW(count++,ink.r,ink.g,ink.b,alpha);
}
function tri(a,b,c,d,e,f){if(count+3>limit)return;dot(a,b);dot(c,d);dot(e,f);}
function taper(x,y,a,len,w){
 const u=cos(a),v=sin(a);
 tri(x-v*w,y+u*w,x+u*len,y+v*len,x+v*w,y-u*w);
}
// Offset centres and tapered endpoints give each ribbon a brush tip.
function arc(x,y,r,ratio,start,end,width,n=22){
 let ax,ay,bx,by;
 for(let i=0;i<=n;i++){
  const s=i/n,a=start+(end-start)*s,c=cos(a),d=sin(a);
  const h=width*sin(pi*s)*(.68+.56*s);
  const u=x+c*r,v=y+d*r*ratio,l=u-c*h,k=v-d*h*ratio;
  if(i){tri(ax,ay,bx,by,l,k);tri(ax,ay,l,k,u,v);}
  ax=u;ay=v;bx=l;by=k;
 }
}
function add(type,p,x,y,z,s,dir,life,angle=0){
 if(!Number.isFinite(x+y+z)||G.story?.blocked||G.paused)return;
 const who=p?.team===1?'foe':p?.type||'inu';
 if(p?.companion)s*=.6;
 if(live.length>=10)live.shift();
 live.push({type,who,x,y,z,s,dir:dir||1,life,t:0,angle});
}
function slash(e,t,f,p){
 const heavy=e.who==='kuro',quick=e.who==='wanden',up=e.angle>0;
 const a=(up?-1:1)*(heavy?1.96:1.48),to=a*(1-2*Math.min(1,.23+t*1.6));
 const from=a*(1-2*Math.max(0,(t-.32)*1.38));
 const r=1.54+.25*t,b=heavy?.53:quick?.29:.36;
 paint(p[0],f);arc(-.26,0,r+.05,.88,from+.1*a,to,b+.12);
 paint(p[1],f);arc(-.26,0,r,.88,from,to,b);
 paint(p[2],f);arc(-.26,0,r-.04,.88,from,to,b*.47);
 paint(0xfff9e9,f);arc(-.26,0,r-.035,.88,from,to,b*.19);
 for(let i=0;i<4;i++){
  paint(i%2?p[1]:0xfff7ca,f*.86);
  arc(-.26,0,r+.12+i*.068,.88,from-a*i*.16,to+a*.08,.017+i*.005,12);
 }
 if(quick){
  const cut=.18*e.angle;
  paint(p[0],f);taper(-.75,-cut,cut,3.64,.135);
  paint(0xfff8eb,f);taper(-.6,-cut,cut,3.69,.052);
 }
}
function star(t,f,p,n,angle){
 // Jagged bolts arc away from the impact, pulling apart as the core fades.
 for(let j=0;j<3;j++){
  const a=j*2.094+angle,c=cos(a),s=sin(a);
  let x=c*.23,y=s*.23;
  for(let i=0;i<5;i++){
   const r=(i+1)*.39*(.76+t*.73),v=(i%2?-.16:.1)+.08*sin(19*t+i);
   const u=c*r-s*v,w=s*r+c*v;
   paint(p[1],f);tri(x-s*.086,y+c*.086,x+s*.086,y-c*.086,u,w);
   paint(0xfffbdc,f);tri(x-s*.034,y+c*.034,x+s*.034,y-c*.034,u,w);
   x=u;y=w;
  }
 }
 const r=.6+Math.min(.4,t*2);
 for(let i=0;i<n;i++){
  const a=i*2.4+angle,l=r*(i%4===0?1.92:i%3===0?1.17:.65)+.25*sin(i*13);
  const x=cos(a)*t*.65,y=sin(a)*t*.65;
  paint(p[0],f*.9);taper(x,y,a,l*1.09,.16*f);
  paint(p[1],f);taper(x,y,a,l,.134*f);
  paint(p[2],f);taper(x,y,a,l*.87,.09*f);
  paint(0xffffee,f);taper(x,y,a,l*.7,.05*f);
 }
 for(let i=0;i<13;i++){
  const a=i*2.4+.3,r=(.32+t*1.95)*(1+.23*cos(i*9));
  paint(i%2?p[2]:0xffffff,f);taper(cos(a)*r,sin(a)*r-t*t*.55,a,.18+.37*(1-t),.028);
 }
}
function shock(t,f,p){
 for(let j=0;j<3;j++){
  const r=(.45+1.85*t)*(1-.16*j);
  paint(j===1?0xffffff:p[j],f);arc(0,-.22,r,.28,.1,pi*2+.1,.13,28);
 }
 for(let i=0;i<8;i++){
  const x=(i%2?1:-1)*(.15+i*.19)*(.55+t);
  paint(i%2?0x493343:0x935b36,f);taper(x,-.33+3*t*(1-t)*(1+.53*sin(i*7)),i+t*4,.26,.09);
 }
}
function plume(x,y,r,phase){
 for(let j=0;j<3;j++){
  const a=phase+j*1.65,h=r*(1-.15*j),u=x+.27*r*cos(a),v=y+.25*r*sin(a);
  for(let i=0;i<12;i++){
   const b=i*pi/6,c=b+pi/6;
   tri(u,v,u+h*cos(b),v+h*sin(b),u+h*cos(c),v+h*sin(c));
  }
 }
}
function blast(t,f,p){
 const rise=Math.min(1,t*3),spread=Math.sqrt(t);
 for(let i=0;i<7;i++){
  const a=.14+i*.47,r=(.48+.21*sin(13*i))*(.4+rise*.65);
  const x=cos(a)*spread*1.88,y=sin(a)*spread*1.93+t*.57-.1;
  paint(0xff571c,f);plume(x,y,r*1.07,a);
  paint(i%2?0x301928:0x231927,f);plume(x,y,r,a);
  paint(0xb9371e,f);arc(x,y,r*.89,.81,a+1,a+3.7,.077,9);
 }

 // Expanding banks of soot, scalloped orange edges and a white-hot centre.
 for(let j=0;j<4;j++){
  paint([0x251827,0xaa2630,0xff6810,0xffdc43][j],f);
  const r=(.31+rise)*(1-.14*j)*(1-t*j*.22)*(1-.57*t);
  for(let i=0;i<52;i++){
   const a=i*pi/26,b=a+pi/26;
   const u=r*(1+.15*sin(9*a+t*5)+.09*cos(5*a)),v=r*(1+.15*sin(9*b+t*5)+.09*cos(5*b));
   tri(0,t,cos(a)*u,sin(a)*u+t,cos(b)*v,sin(b)*v+t);
  }
 }
 for(let i=0;i<17;i++){
  const a=i*2.4+.62,r=(.7+.31*sin(i*7))*(.55+spread*2.35);
  const x=r*cos(a),y=r*sin(a)+t*.45;
  paint(0xf9490f,f);taper(x,y,a,.43,.061);
  paint(0xffea6b,f);taper(x,y,a,.31,.036);
 }
 if(t<.65)star(t,f*(1-t/.65),p,15,.45);
 for(let j=0;j<3;j++){paint(j===1?0xfff6c6:p[1],f);arc(0,.12,.5+t*2.65,.76,j*2+t,j*2+1.7+t,.07,14);}
}
function frame(dt){
 if(!live.length){if(mesh)mesh.visible=false;return;}
 init();count=0;
 const step=G.paused||G.fx.worldFrozen||G.story?.blocked?0:Math.min(3,dt*60)*(G.hitStop>0?.34:1);
 for(let i=live.length-1;i>=0;i--){
  const e=live[i],t=e.t/e.life,p=palettes[e.who]||palettes.inu,f=Math.min(1,(1-t)*2);
  X=e.x;Y=e.y;Z=e.z+.16;face=e.dir;size=e.s;
  if(e.type==='slash')slash(e,t,f,p);
  else if(e.type==='blast')blast(t,f,p);
  else if(e.type==='quake')shock(t,f,p);
  else if(e.type==='shot'){
   paint(p[1],f);taper(0,0,e.angle,1.65,.15*f);
   paint(0xffffd6,f);taper(0,0,e.angle,1.9,.07*f);
   for(let j=-1;j<=1;j+=2){paint(p[2],f);taper(0,0,e.angle+j*.45,.69,.064);}
  }else{
   if(e.type==='punch'){
    for(let j=-1;j<=1;j++){paint(j===0?0xffffff:p[1],f);taper(.65,j*.1,pi+j*.17,1.8,.075*f);}
    paint(p[2],f);arc(.2,0,.3+t*.81,1.1,0,2*pi,.135);
   }
   star(t,f,p,e.type==='punch'?7:10,e.angle);
  }
  e.t+=step;if(e.t>=e.life)live.splice(i,1);
 }
 mesh.visible=count>0;mesh.geometry.setDrawRange(0,count);
 for(const a of [pos,col]){if(a.addUpdateRange){a.clearUpdateRanges();a.addUpdateRange(0,count*a.itemSize);}else if(a.updateRange)a.updateRange.count=count*a.itemSize;a.needsUpdate=true;}
}
G.bus.on('swing',({ent:p,def:d={}})=>{
 if(!p||p.team!==0||d.pshot||d.cast||d.noMelee||d.revolver||d.mkBazooka||d.mkGL)return;
 const dir=p.face||1,s=d.ultMove?1.22:d.finisher||d.special?1:.86,up=d.combo===2||d.handling?.path==='lift'||d.up;
 if(p.type==='shima'||d.fist||d.kick)add('punch',p,p.x+dir*.93,p.y+.78,p.z,.68*s,dir,10,up?.6:.04);
 else if(p.type==='guard8')add('quake',p,p.x+dir*1.18,p.y+.36,p.z,s,dir,17);
 else if(p.type!=='mack'&&p.type!=='nuko')add('slash',p,p.x+dir*.63,p.y+.91,p.z,s*(p.type==='kuro'?1.38:1),dir,p.type==='kuro'?16:11,up?1:-1);
});
G.bus.on('hit',d=>{
 const p=d.src,v=d.target;if(!v||!p||d.blocked||d.prop||d.dmg<=0)return;
 const now=G.time.tick;if(now-(last.get(v)??-100)<3)return;last.set(v,now);
 const s=(p.team===1?.53:p.type==='kuro'?1.06:p.type==='guard8'?.95:.74)*(d.power>=3?1.26:1);
 const x=d.x??v.x,y=d.y??v.y+.7,z=d.z??v.z;
 add('impact',p,x,y,z,s,d.dir||p.face,12,p.type==='wanden'?.17:p.type==='kuro'?-1.04:.53);
 if(!d.ranged&&(p.type==='kuro'||p.type==='guard8'))add('quake',p,x,v.y+.3,z,s,p.face,17);
});
G.bus.on('shoot',d=>{
 const p=d.ent;if(!p||p.team!==0)return;
 add('shot',p,d.x??p.x,d.y??p.y+.8,d.z??p.z,p.type==='mack'?.78:.52,p.face,7,d.downward?-.67:0);
});
G.bus.on('weaponExplosion',d=>add('blast',d.ent,d.x,d.y??.7,d.z,Math.min(1.65,Math.max(1,d.radius||1.2))*(d.grenade?.82:1),1,24));
const old=G.fx.frame,reset=G.fx.clear;
G.fx.frame=function(dt=1/60){old?.call(this,dt);frame(dt);};
G.fx.clear=function(){clear();reset?.call(this);};
G.bus.on('scene',clear);
G.impactInk={live,clear,get mesh(){return mesh;}};
})();

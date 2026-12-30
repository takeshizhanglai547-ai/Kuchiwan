// World-space comic strokes. One dynamic mesh for all players and foes.
// No full-screen flash, no extra hit-stop or shared combat random numbers.
(function(){'use strict';
const G=window.G,T=window.THREE,pi=Math.PI,cos=Math.cos,sin=Math.sin;
const live=[],last=new WeakMap(),colors=new Map(),limit=24576;
const palettes={
 inu:[0xab5318,0xffae27,0xffdf77],trio:[0x713041,0xff804d,0xffdc63],wanden:[0x271039,0xd0093e,0xff6452],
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
function add(type,p,x,y,z,s,dir,life,angle=0,mode=null){
 if(!Number.isFinite(x+y+z)||G.story?.blocked||G.paused)return;
 const who=p?.team===1?'foe':p?.type||'inu';
 if(p?.companion)s*=.6;
 const limit=G.quality?.tier===2?5:G.isTouch?7:10;
 while(live.length>=limit)live.shift();
 live.push({type,who,x,y,z,s,dir:dir||1,life,t:0,angle,mode});
}
// Falling pinpoints, each with a different velocity and lifetime. No
// particles or geometries allocated per fleck, even in large encounters.
function glint(x,y,r,rotation,f){
 paint(0xffbc46,f*.66);
 for(let i=0;i<4;i++)taper(x,y,rotation+i*pi/2,r*1.25,.023);
 paint(0xfffce4,f);
 for(let i=0;i<4;i++)taper(x,y,rotation+i*pi/2,r,.013);
}
function luminousHit(t,f,p,angle){
 const burst=Math.min(1,.5+t*3),glow=.78*f*(1-t);
 for(let i=0;i<12;i++){
  const a=angle+i*pi/6,offset=t*t*.32,l=burst*(i%3===0?1.54:i%2?.57:.89)*(1+.28*cos(a));
  const x=cos(a)*offset,y=sin(a)*offset;
  paint(p[1],glow*.44);taper(x,y,a,l*1.08,.155*glow);
  paint(p[2],glow);taper(x,y,a,l,.105*glow);
  paint(0xfffce8,f);taper(x,y,a,l*.84,.062*glow);
 }
 for(let i=0;i<17;i++){
  const a=angle+2.4*i,r=.12+(1.58+.68*sin(i*11))*Math.sqrt(t);
  const x=cos(a)*r+t*.31,y=sin(a)*r-t*t*.51;
  if(i%4===1)glint(x,y,.087+.084*sin(i+t*13),a*.5,f*.85);
  else{paint(i%2?p[2]:0xfffcde,f);taper(x,y,a,.11+.37*(1-t),.018);}
 }
}
// Sweep along the belt plane on low cuts. Lift the path on uppercuts and
// tilt the entire curve down on jump attacks. The weapon itself leaves a
// separately sampled trail from the live hand and edge transforms.
function goldCut(e,t,f,p){
 const air=e.mode==='air',rise=e.mode==='rise',low=e.mode==='low',rush=e.mode==='rush';
 const sign=e.angle>0?-1:1,open=Math.min(1,.19+t*1.98);
 const a=sign*(1.58-2.91*Math.max(0,(t-.38)*1.56)),end=sign*(1.58-3.05*open);
 const r=1.24+.34*t,ratio=rise||air?.83:rush?.17:low?.25:.36;
 const tilt=air?-.63:rise?.52:rush?-.08:.01;
 // Draw a feathered outer rim, a luminous spine and staggered hairlines.
 const c=cos(tilt),d=sin(tilt);
 function line(rad,head,tail,width){
  let u,v,h,k;
  for(let i=0;i<=24;i++){
   const q=i/24,b=tail+(head-tail)*q,w=width*sin(q*pi)*(.45+q),x=cos(b),y=sin(b)*ratio;
   const px=x*c-y*d,py=x*d+y*c;
   const ax=px*rad,ay=py*rad,bx=px*(rad-w),by=py*(rad-w);
   if(i){tri(u,v,h,k,bx,by);tri(u,v,bx,by,ax,ay);}
   u=ax;v=ay;h=bx;k=by;
  }
 }
 paint(p[1],.25*f);line(r+.085,end,a,.49);
 paint(p[2],.61*f);line(r+.035,end,a,.26);
 paint(0xfffdd4,.97*f);line(r,end,a,.081);
 paint(0xffd05c,.84*f);line(r+.147,end+.21*sign,a-.12*sign,.028);
 paint(0xffecaf,.81*f);line(r-.27,end+.16*sign,a+.02*sign,.024);
 for(let i=0;i<10;i++){
  const b=sign*(1.4-i*.29*open),q=r+.14*sin(11*i)+.39*t;
  const x=q*cos(b),y=q*sin(b)*ratio,px=x*c-y*d,py=x*d+y*c+.09*sin(i*9+t*4);
  if(i%3===0)glint(px,py,.085+.05*sin(i+t*18),t*.45,f);
  else{paint(i%2?0xffe58e:0xfffeea,f);taper(px,py,b-sign*1.5,.12,.016);}
 }
}
function foeCut(e,t,f,p){
 const edge=Math.min(1,.24+1.85*t),fade=Math.max(0,(t-.33)*1.38);
 const reverse=e.angle,start=(1.34-2.62*fade)*reverse,end=(1.34-2.62*edge)*reverse;
 const ratio=e.mode==='claw'?.53:.86;
 for(let i=0;i<(e.mode==='claw'?3:1);i++){
  const y=i*.15,r=.99+.09*t-i*.064,w=i?.074:.13;
  paint(0x74263c,.54*f);arc(0,y,r+.02,ratio,start,end,w+.06,16);
  paint(0xff7050,.96*f);arc(0,y,r,ratio,start,end,w,16);
  paint(0xffebc7,.93*f);arc(0,y,r-.016,ratio,start,end,w*.38,16);
 }
}
function slash(e,t,f,p){
 if(e.who==='inu'&&e.mode)return goldCut(e,t,f,p);
 if(e.who==='foe')return foeCut(e,t,f,p);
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
  else if(e.type==='impact'&&e.who==='inu')luminousHit(t,f,p,e.angle);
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
G.bus.on('swing',({ent:p,def:d={},kind,power})=>{
 if(p?.team===1){
  if(p.dead||p.intangible||p.burrowed||p._mobArrival)return;
  const h=d.hits?.find(h=>p.atk?.t>=h.at&&p.atk.t<h.at+h.dur)||d.hits?.[0];
  if(!h||!['slash','blunt','wind'].includes(kind))return;
  const dir=p.face||1,size=Math.min(1.82,Math.max(.45,h.x1||p.radius||.9)),y=p.y+((h.y0||0)+(h.y1??1.35))/2;
  if(kind==='blunt'){
   add('shot',p,p.x+dir*size*.56,y,p.z,.34*size,dir,7,.12);
  }else add('slash',p,p.x,y,p.z,size,dir,power>1?12:9,h.up>0?-1:1,/claw|cat|bite|fang/i.test(d.id||'')?'claw':'edge');
  return;
 }
 if(!p||p.team!==0||d.pshot||d.cast||d.noMelee||d.revolver||d.mkBazooka||d.mkGL)return;
 const dir=p.face||1,s=d.ultMove?1.22:d.finisher||d.special?1:.86,up=d.combo===2||d.handling?.path==='lift'||d.up;
 if(p.type==='inu'&&!p.refAttack?.armory&&!d.fist&&!d.kick){
  const move=p.refAttack?.type,mode=move==='shoryu'||move==='idragon'||d.rise?'rise':p.refAttack?.air?'air':move==='slide'?'low':move==='iaidash'||d.dash?'rush':'cut';
  add('slash',p,p.x+dir*.24,p.y+(mode==='low'?.35:mode==='rise'?.77:.63),p.z,s,dir,13,up||mode==='rise'?1:-1,mode);
 }else if(p.type==='shima'||d.fist||d.kick)add('punch',p,p.x+dir*.93,p.y+.78,p.z,.68*s,dir,10,up?.6:.04);
 else if(p.type==='guard8')add('quake',p,p.x+dir*1.18,p.y+.36,p.z,s,dir,17);
 else if(p.type!=='mack'&&p.type!=='nuko')add('slash',p,p.x+dir*.63,p.y+.91,p.z,s*(p.type==='kuro'?1.38:1),dir,p.type==='kuro'?16:11,up?1:-1);
});
G.bus.on('hit',d=>{
 const p=d.src,v=d.target;if(!v||!p||d.blocked||d.prop||d.dmg<=0)return;
 const now=G.time.tick;if(now-(last.get(v)??-100)<3)return;last.set(v,now);
 const s=(p.team===1?.53:p.type==='kuro'?1.06:p.type==='guard8'?.95:p.type==='inu'?.63:.74)*(d.power>=3?1.26:1);
 const x=d.x??v.x,y=d.y??v.y+.7,z=d.z??v.z;
 add('impact',p,x,y,z,s,d.dir||p.face,12,p.type==='wanden'?.17:p.type==='kuro'?-1.04:.53);
 if(!d.ranged&&(p.type==='kuro'||p.type==='guard8'))add('quake',p,x,v.y+.3,z,s,p.face,17);
});
const muzzles=new WeakMap();
G.bus.on('shoot',d=>{
 const p=d.ent;if(!p)return;
 if(p.team===1){
  if(p.intangible||p.dead||p.burrowed||p._mobArrival||G.time.tick-(muzzles.get(p)??-10)<5)return;
  muzzles.set(p,G.time.tick);
  add('shot',p,d.x??p.x,d.y??p.y+.7,d.z??p.z,.34,p.face,6,0);
  return;
 }
 if(p.team!==0)return;
 add('shot',p,d.x??p.x,d.y??p.y+.8,d.z??p.z,p.type==='mack'?.78:.52,p.face,7,d.downward?-.67:0);
});
G.bus.on('weaponExplosion',d=>add('blast',d.ent,d.x,d.y??.7,d.z,Math.min(1.65,Math.max(1,d.radius||1.2))*(d.grenade?.82:1),1,24));
const old=G.fx.frame,reset=G.fx.clear;
G.fx.frame=function(dt=1/60){old?.call(this,dt);frame(dt);};
G.fx.clear=function(){clear();reset?.call(this);};
G.bus.on('scene',clear);
G.impactInk={live,clear,get mesh(){return mesh;}};
})();

'use strict';
const T=THREE, {sin,cos,abs,hypot,atan2,sqrt,PI}=Math, V=T.Vector3;
let seed=55571;
function rand(a=0,b=1){seed=(Math.imul(1664525,seed)+1013904223)>>>0;return mix(a,b,seed/4294967296)}
const choose=a=>a[Math.floor(rand(0,a.length))],dist=(a,b)=>hypot(a.x-b.x,a.z-b.z);
const renderer=G.renderer=new T.WebGLRenderer({canvas:$('world'),antialias:true,alpha:false,powerPreference:'high-performance'});
const scene=G.scene=new T.Scene(),cam=new T.PerspectiveCamera(46,1,.09,1550);
scene.background=new T.Color(0xfff7d7);
scene.fog=new T.FogExp2(region.fog,stage===1?.013:.008);
scene.add(new T.HemisphereLight(0xfff8f3,0xffe1ce,1.69));
const sun=new T.DirectionalLight(0xffefca,2.1);sun.position.set(-5,9,4);scene.add(sun);
const fill=new T.DirectionalLight(0xc2eaff,1.2);fill.position.set(3,4,-4);scene.add(fill);
const sky=new T.Mesh(new T.SphereGeometry(1350,48,36),new T.ShaderMaterial({side:T.BackSide,depthWrite:false,
vertexShader:'varying vec3 d; void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
fragmentShader:`varying vec3 d;void main(){vec3 n=normalize(d); float y=max(n.y,0.);
vec3 c=mix(vec3(1.,.95,.78),vec3(.28,.785,.999),smoothstep(-.05,.205,y));c=mix(c,vec3(.079,.35,.87),smoothstep(.11,.64,y));
${stage===5?'c=mix(vec3(.78,.68,.94),vec3(.054,.12,.39),smoothstep(-.1,.51,y));float stripe=sin(n.x*10.+n.z*6.+sin(n.x*13.))*.064+.31;c+=vec3(.11,.58,.37)*exp(-abs(y-stripe)*14.);':''}
float f=distance(n,normalize(vec3(-.54,.36,-1.)));c+=vec3(.42,.23,.04)*exp(-6.*f);
gl_FragColor=vec4(c*vec3(${region.sky}),1.);}`}));
scene.add(sky);
const river=z=>stage===2?4*sin(z*.2):12.5+sin(z*.18)*1.7;
const riverDist=(x,z)=>abs(x-river(z));
const bridges=stage===2?[4,-5]:[8,-11];
const hill=(x,z)=>.9+.36*sin(x*.21+z*.12)+.48*sin(z*.119)+.23*cos(x*.36-z*.25)
  +3.6*Math.exp(-((x+15)**2+(z+17)**2)/87)+3.1*Math.exp(-(x*x+(z+30)**2)/86)
  +1.48*Math.exp(-(x*x+(z-24)**2)/66)+1.45*Math.exp(-((x-25)**2+(z-1)**2)/82);
const spanWorld=stage===1?70:stage===6?104:144;
const gridN=stage===1?172:324, cell=2*spanWorld/gridN;
const scars=new Float32Array((gridN+1)**2);let changedLand=false;
function rawGround(x,z){
 if(stage===1)return 1.1;
 if(stage===6)return 1.35-3*clamp(coast(x,z)-reachEdge-1);
 if(stage===2)return islandY(x,z);
 if(stage===3&&z>86)return mix(3,-114,clamp((z-86)/4));
 if(stage===3&&hypot(x,z-82)<9)return 3;

 const d=riverDist(x,z),r=hypot(x,z),t=clamp((d-1.45)/2.2);
 const h=hill(x,z)+1.36+relief(x,z)*clamp((r-17)/24);
 const bank=stage===2||!stage?mix(1.25,h,clamp((d-4.5)/6)):h;
 const outer=mix(-.44,bank,t*t*(3-2*t));
 let y=stage?mix(fieldHeight(x,z),outer,clamp((r-12)/8)):outer;
 if(stage&&stage!==2)y=mix(y,h,clamp((r-20)/6));
  if(stage===0&&abs(x)<11&&z> -96&&z<38)y=mix(1.9+.18*sin(z*.09),y,clamp((abs(x)-5)/6));
 if(stage===3)y=mix(y+8*clamp((-z+40)/115),3,clamp((19-hypot(x,z-82))/10));
 return mix(y,stage===3?-110:-3,clamp((coast(x,z)-reachEdge+1)/6));
}
function ground(x,z){
 const y=rawGround(x,z);
 if(!changedLand)return y;
 const a=(x+spanWorld)/cell,b=(z+spanWorld)/cell,i=Math.floor(a),j=Math.floor(b);
 if(i<0||i>=gridN||j<0||j>=gridN)return y;
 const k=i+j*(gridN+1),l=k+gridN+1;
 return y+mix(mix(scars[k],scars[k+1],a-i),mix(scars[l],scars[l+1],a-i),b-j)
}
function bridgeY(x,z){return 1.53-(x-river(z))**2*.032}
const steps=region.rocks;
const platforms=steps.map(([x,z,h])=>({x,z,y:ground(x,z)+h,r:1.33}));
function floorAt(x,z,y=99){
 let g=Math.max(.064,ground(x,z));
 if(stage===2&&road(x,z)<1.94)g=Math.max(g,1.26);
 if(!stage&&bridges.some(b=>abs(z-b)<1.36)&&riverDist(x,z)<4.5)g=Math.max(g,bridgeY(x,z));
 for(const p of platforms)if(hypot(x-p.x,z-p.z)<p.r+.11&&y>=p.y-.24)g=Math.max(g,p.y);
 return g;
}
const paths=routes;
function road(x,z){
 let d=100;
 for(const path of paths)for(let i=1;i<path.length;i++){
  const [a,b]=path[i-1],[c,e]=path[i],dx=c-a,dz=e-b,k=clamp(((x-a)*dx+(z-b)*dz)/Math.max(.001,dx*dx+dz*dz));
  d=Math.min(d,(x-a-k*dx)**2+(z-b-k*dz)**2);
 }
 return sqrt(d);
}
// A painted ground atlas keeps the trails and soft contact shadows in a single draw.
const atlas=document.createElement('canvas');atlas.width=atlas.height=2048;
const ctx=atlas.getContext('2d');
ctx.translate(1024,1024);ctx.scale(1024/spanWorld,1024/spanWorld);
function patch(x,z,w,h,c){
 ctx.fillStyle=c;ctx.beginPath();ctx.ellipse(x,z,w,h,0,0,TAU);ctx.fill();
}
function occlude(x,z,r,a=.38){
 const g=ctx.createRadialGradient(x,z,0,x,z,r);g.addColorStop(0,'rgba(37,69,65,'+a+')');g.addColorStop(.57,'rgba(45,86,55,'+a*.62+')');g.addColorStop(1,'rgba(37,86,54,0)');patch(x,z,r,r,g)
}
ctx.fillStyle=region.grass;ctx.fillRect(-spanWorld,-spanWorld,spanWorld*2,spanWorld*2);
for(let i=0;i<2400;i++){
 const x=rand(-spanWorld,spanWorld),z=rand(-spanWorld,spanWorld),r=rand(.4,4);
 patch(x,z,r,r*.72,choose(['#cbef612e','#2bb88622','#ffed6633','#34b79518']));
}
ctx.lineJoin=ctx.lineCap='round';
for(const [w,c] of [[3.7,'#beda5a'],[3.27,'#ecd077'],[2.95,'#ffdf92']])for(const path of paths){
 ctx.strokeStyle=stage===5?['#9ad2ea','#bce9ee','#e0f3fa'][[3.7,3.27,2.95].indexOf(w)]:stage===6?['#ce9b73','#ffc75c','#ffeeb7'][[3.7,3.27,2.95].indexOf(w)]:c;ctx.lineWidth=w;ctx.beginPath();for(const [x,z] of path)ctx.lineTo(x,z);ctx.stroke()
}
for(let i=0;i<21500;i++){
 let x=rand(-spanWorld,spanWorld),z=rand(-spanWorld,spanWorld),d=road(x,z),s=rand(.025,.14);
 patch(x,z,s,s*.61,d<1.54?choose(['#e3a86565','#fff5c7a0']):choose(['#fff49360','#abd84e88','#469d5c44']))
}
for(const path of paths)for(let j=1;j<path.length;j++){
 const [a,b]=path[j-1],[c,d]=path[j];
 for(let i=0;i<hypot(a-c,b-d)*13;i++){
  let k=rand(),x=mix(a,c,k)+rand(-1.7,1.7),z=mix(b,d,k)+rand(-1.7,1.7);
  if(road(x,z)>1.4)patch(x,z,rand(.05,.26),rand(.06,.18),choose(['#eaCf77','#abda57','#eddb7c']))
  else if(rand()<.24)patch(x,z,rand(.1,.3),rand(.06,.15),'#fff2bd88')
 }
}
paintField(ctx);paintRealm();
const landGeo=new T.PlaneGeometry(spanWorld*2,spanWorld*2,gridN,gridN).rotateX(-PI/2),pos=landGeo.attributes.position,col=[];
for(let i=0;i<pos.count;i++){
 const x=pos.getX(i),z=pos.getZ(i),y=ground(x,z);pos.setY(i,y);
 const slope=clamp((ground(x-.24,z+.2)-ground(x+.24,z-.2))*.7,-.42,.25);
 col.push(.98+slope,.97+slope*.72,.96+slope*.41)
}
landGeo.setAttribute('color',new T.Float32BufferAttribute(col,3));
const tex=new T.CanvasTexture(atlas);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;
// Frustum-cull the landscape in patches. Shared attributes let strikes cross patch edges.
const landMat=new T.MeshBasicMaterial({map:tex,vertexColors:true});
for(let j=0;j<gridN;j+=54)for(let i=0;i<gridN;i+=54){
 const geo=new T.BufferGeometry(),ids=[];
 let lo=1e5,hi=-1e5;
 const bottom=Math.min(j+54,gridN),right=Math.min(i+54,gridN);
 for(let v=j;v<=bottom;v++)for(let u=i;u<=right;u++){
  const a=u+v*(gridN+1),b=a+gridN+1;
  lo=Math.min(lo,pos.getY(a));hi=Math.max(hi,pos.getY(a));
  if(v<bottom&&u<right)ids.push(a,b,a+1,b,b+1,a+1)
 }
 for(const k of ['position','uv','color'])geo.setAttribute(k,landGeo.attributes[k]);
 geo.setIndex(ids);
 geo.boundingSphere=new T.Sphere(new V((i+right)*cell*.5-spanWorld,(hi+lo)*.5,(j+bottom)*cell*.5-spanWorld),hypot((right-i)*cell,(bottom-j)*cell,hi-lo+3)*.5);
 scene.add(new T.Mesh(geo,landMat))
}
const sea=new T.Mesh(new T.PlaneGeometry(1200,1200).rotateX(-PI/2),new T.MeshBasicMaterial({color:region.water||0x4cdbec}));scene.add(sea);
if(stage===1)sea.visible=false;
if(stage===3||stage===6)sea.position.y=-111;
if(stage===4)sea.position.y=.14;
const foliage=[];
let plant=null;
const batches=new Map(),cache={},dummy=new T.Object3D(),solids=[],rotors=[],glints=[];
const shapes={s:new T.SphereGeometry(1,12,9),small:new T.IcosahedronGeometry(1,0),stone:new T.DodecahedronGeometry(1,0),box:new T.BoxGeometry(),pole:new T.CylinderGeometry(1,1,1,12),cone:new T.CylinderGeometry(.035,1,1,14),roof:new T.CylinderGeometry(.27,1,1,18),ring:new T.TorusGeometry(1,.1,6,24),blade:new T.ConeGeometry(1,1,4)};
const focus={value:new V()};let canopy=null;
const matte=new T.MeshBasicMaterial();
matte.onBeforeCompile=s=>{
 s.uniforms.focus=focus;
 s.vertexShader='uniform vec3 focus; attribute vec4 anchor; varying vec3 tint; varying float clipDepth;\n'+s.vertexShader.replace('#include <begin_vertex>',`
 #include <begin_vertex>
 clipDepth=length(cameraPosition-focus);
 if(anchor.w>0.){
   vec2 ray=cameraPosition.xz-focus.xz;
   vec2 dif=anchor.xy-focus.xz;
   float k=dot(dif,ray)/max(.001,dot(ray,ray));
   float gap=length(dif-ray*clamp(k,0.,1.));
   if(k>.025 && gap<anchor.w && mix(focus.y,cameraPosition.y,clamp(k,0.,1.))<anchor.z+.42){
     transformed*=0.;
   }
 }
 vec3 n=normal;
 #ifdef USE_INSTANCING
 mat3 m=mat3(instanceMatrix);n=m*(n/vec3(dot(m[0],m[0]),dot(m[1],m[1]),dot(m[2],m[2])));
 #endif
 n=normalize(mat3(modelMatrix)*n);
 float d=dot(n,vec3(-.48,.78,.4));
 tint=mix(vec3(.39,.49,.72),vec3(.87,.89,1.02),smoothstep(-.10,.018,d));
 tint+=vec3(.34,.24,.085)*smoothstep(.47,.58,d)+vec3(.06,.072,.067)*max(0.,n.y);
 `);
 s.fragmentShader='varying float clipDepth; varying vec3 tint;\n'+s.fragmentShader.replace('#include <opaque_fragment>','if (gl_FragCoord.w*clipDepth>1.15 && gl_FragCoord.w>0.5) discard; outgoingLight*=tint;\n#include <opaque_fragment>');
};
function add(kind,c,x,y,z,w,h=w,d=w,rz=0,ry=0,rx=0){
 if(!batches.has(kind))batches.set(kind,[]);
 dummy.position.set(x,y,z);dummy.scale.set(w,h,d);dummy.rotation.set(rx,ry,rz,'YXZ');dummy.updateMatrix();
 batches.get(kind).push([dummy.matrix.clone(),c,canopy,plant])
}
function mesh(parent,kind,c,x,y,z,w,h=w,d=w,rz=0){
 const mat=cache[c]??=new T.MeshLambertMaterial({color:c});
 const m=new T.Mesh(shapes[kind],mat);m.position.set(x,y,z);m.scale.set(w,h,d);m.rotation.z=rz;parent.add(m);return m
}
function group(parent=scene){const o=new T.Group();parent.add(o);return o}
function solid(x,z,r,h){solids.push({x,z,r,h,y:ground(x,z)});occlude(x+.22*r,z-.25*r,r*2.5,.5)}
const cream=0xfff0bc,wood=0xa65b39,rose=0xff6580,gold=0xffb328,leaf=0x399f5e;
function tree(x,z,s=1,kind=0){
 plant={x,z,parts:[],kind:'tree'};foliage.push(plant);
 let y=ground(x,z);
 const colors=[[0x39b974,0x60d65d,0x9fe44d],[0xff7e9e,0xffa3bf,0xffc0ce],[0x209e82,0x32bc84,0x59d98a],[0xf19033,0xffb645,0xffd849]][kind];
 canopy=[x,z,y+4.68*s,2.1*s+.54];solid(x,z,.36*s,4.45*s);plant.trunk=solids[solids.length-1];occlude(x+.55*s,z-.45*s,2.35*s,.45);
 add('pole',wood,x,y+s,z,.25*s,2.5*s,.25*s);
 for(let i of [-1,1])add('pole',wood,x+i*.34*s,y+1.58*s,z,.12*s,1.3*s,.12*s,-i*.65);
 if(kind===2){
  for(let i=0;i<3;i++)add('cone',stage===5&&i?0xf0fbff:colors[i],x,y+(2+i*.87)*s,z,(1.45-i*.24)*s,2.35*s,(1.45-i*.24)*s);
 }else{
  add('s',colors[0],x,y+2.52*s,z,1.52*s,1.28*s,1.46*s);
  for(let i=0;i<7;i++){
   let a=i*TAU/7,b=rand(.79,1.06)*s;
   add('s',colors[i%2],x+cos(a)*.95*s,y+rand(2.34,3.12)*s,z+sin(a)*.9*s,b,b*.97,b);
  }
  add('s',colors[2],x,y+3.42*s,z,1.35*s,1.24*s,1.32*s);
  for(let i=0;i<12;i++){
   let a=rand(0,TAU),q=rand(1.49,1.76)*s;
   add('small',kind===1?0xffeddb:choose([0xff6448,0xffc335]),x+sin(a)*q,y+rand(2,2.86)*s,z+cos(a)*q,.126*s);
  }
 }
 plant=null;canopy=null;
}
function bush(x,z,s){
 if(x>1&&x<4&&z>3&&z<7)x+=3;
 plant={x,z,parts:[],kind:'bush'};foliage.push(plant);
 const y=ground(x,z);occlude(x,z,s*1.28);
 for(let i=0;i<4;i++)add('small',[0x31ad69,0x5dcc50,0x7ad744,0xa0dc42][i],x+rand(-.44,.44)*s,y+rand(.05,.38)*s,z+rand(-.41,.41)*s,.59*s,rand(.39,.65)*s,.57*s)
 plant=null
}
function flower(x,z,s,c){
 let y=ground(x,z);
 add('blade',leaf,x,y+.17*s,z,.036*s,.44*s,.036*s);
 add('small',0x4abe59,x-.071*s,y+.115*s,z,.124*s,.046*s,.055*s,.45);
 for(let i=0;i<5;i++){
  let a=i*TAU/5;
  add('small',c,x+sin(a)*s*.092,y+(.346+cos(a)*.075)*s,z-cos(a)*.055*s,.074*s,.078*s,.067*s)
 }
 add('small',0xffb516,x,y+.38*s,z+.034*s,.075*s)
}
function flag(x,y,z,c,s=1){add('pole',wood,x,y+.63*s,z,.037*s,1.5*s,.037*s);add('s',gold,x,y+1.4*s,z,.1*s);add('cone',c,x+.46*s,y+1.08*s,z,.32*s,.86*s,.073*s,-PI/2)}
function tower(x,z,s,c,castle=false,mill=false){
 let y=ground(x,z),h=(castle?3.95:mill?3.15:1.55)*s;
 canopy=[x,z,y+h+s*2.1,1.85*s+.55];solid(x,z,s*1.22,h+s*2.1);
 add('pole',cream,x,y+h*.47,z,1.18*s,h*1.16,1.18*s);
 for(let k of [.05,.9,1])add('pole',k===1?wood:0xe19358,x,y+h*k,z,1.26*s,.13*s,1.26*s);
 add('roof',c,x,y+h+.76*s,z,1.65*s,1.63*s,1.65*s);
 add('pole',c,x,y+h-.036*s,z,1.67*s,.16*s,1.67*s);
 add('s',gold,x,y+h+1.63*s,z,.43*s,.18*s,.43*s);
 flag(x,y+h+1.65*s,z,c,s*.94);
 add('box',wood,x,y+.43*s,z+1.165*s,.74*s,1*s,.21*s);add('s',wood,x,y+.94*s,z+1.17*s,.38*s,.36*s,.115*s);
 add('s',gold,x+.19*s,y+.57*s,z+1.29*s,.065*s);
 for(let i of [-1,1]){
  add('s',wood,x+i*.76*s,y+.88*s,z+.92*s,.29*s,.33*s,.105*s,0,i*.66);
  add('s',0x69d5e2,x+i*.77*s,y+.88*s,z+.95*s,.23*s,.26*s,.128*s,0,i*.66);
  add('box',cream,x+i*.85*s,y+.88*s,z+1.057*s,.047*s,.5*s,.047*s);
  bush(x+i*1.15*s,z+.91*s,.72*s)
 }
 if(castle){
  add('s',0x467e9e,x,y+h*.73,z+1.16*s,.24*s,.44*s,.08*s);
  for(let i=0;i<10;i++)add('box',cream,x+sin(i*TAU/10)*s*1.12,y+h*.96,z+cos(i*TAU/10)*s*1.12,.39*s,.54*s,.38*s,0,i*TAU/10)
 }
 if(mill){
  const o=group();rotors.push(o);o.userData.anchor=canopy;o.position.set(x,y+h*.81,z+1.76*s);
  for(let i=0;i<4;i++){
   let a=i*PI/2;
   mesh(o,'box',wood,sin(a)*s*1.05,cos(a)*s*1.05,0,.105*s,2.2*s,.08*s,-a);
   mesh(o,'box',cream,sin(a)*s*1.35,cos(a)*s*1.35,.033,.47*s,1.35*s,.08*s,-a);
   mesh(o,'box',c,sin(a)*s*1.93,cos(a)*s*1.93,.085,.48*s,.18*s,.054*s,-a)
  }mesh(o,'s',gold,0,0,.15,.25*s)
 }
}
function fence(x,z,n,angle){
 for(let i=0;i<=n;i++){
  const dx=cos(angle)*1.17,dz=sin(angle)*1.17,a=x+i*dx,b=z+i*dz,y=ground(a,b);
  plant={x:a,z:b,parts:[],kind:'fence'};foliage.push(plant);
  add('pole',0xc98248,a,y+.39,b,.089,.94,.089);add('s',cream,a,y+.84,b,.102,.09,.102);
  if(i)for(let k of [.3,.62])add('box',0xe19b56,a-dx*.5,ground(a-dx*.5,b-dz*.5)+k,b-dz*.5,1.21,.11,.075,0,-angle);
  plant=null;
 }
}
if(stage!==1&&stage!==6)for(let k=0;k<36;k++){
 let a=k*TAU/36,d=rand(159,198),s=rand(5,16);
 add('s',choose([0x39b599,0x43c2ba,0x79cdb3,0x78bce3]),sin(a)*d,-3,cos(a)*d,s*.82,s*1.18,s*.87);
}
if(stage!==6&&stage!==3)for(let k=0;k<720;k++){
 let z=rand(-44,44),x=k<300?river(z)+rand(-2.2,2.2):rand(-53,53);
 if(ground(x,z)<0)add('box',choose([0xb5ffff,0x80f6ff,0x41ccdf]),x,.026,z,rand(.12,1.18),.018,rand(.03,.11))
}
for(let z of (stage?[]:bridges)){
 let x=river(z);
 for(let i=-9;i<=9;i++){
  let a=x+i*.46,y=bridgeY(a,z);
  add('box',i%2?0xde914f:0xf3b861,a,y-.09,z,.449,.18,2.69,-(a-x)*.064);
  for(let k of [-1,1]){
   if(i%3===0){add('pole',wood,a,y+.29,z+1.31*k,.086,1.04,.086);add('s',gold,a,y+.82,z+1.31*k,.1)}
   add('box',wood,a,y+.64,z+1.31*k,.49,.081,.086,-(a-x)*.064)
  }
 }
}
for(let p of platforms){
 add('pole',stage===3?0xffefd1:0xab9291,p.x,p.y-1.14,p.z,p.r*.91,2.17,p.r*.91);
 add('pole',0xffdf97,p.x,p.y-.157,p.z,p.r,.294,p.r);
 add('pole',stage===3?0xffbe38:stage===4?0xffb324:stage===5?0xe4ffff:0x99df59,p.x,p.y-.04,p.z,p.r*.995,.08,p.r*.995);occlude(p.x,p.z,1.82)
}
if(!stage){tower(-7.3,12.9,1.47,0xf14d48,false,true);

tower(-24,1,1.1,0xe85371);tower(24,-3,1.25,0x3987cd);
}
if(!stage)for(const t of [[-5.45,17.6,1.03,1],[5.9,18,1.16,0],[-10,22,1,0],[9,23,1.2,1],[-4.7,6,.99,0],[5,5,.96,1],[-9,-4,1.3,3],[8,-2,1,2],[18,11,1.4,1],[-26,8,1.25,1],[-21,0,1.4,1],[-16,2,1.2,1],[-18,10,1.26,1],[7,-17,1.35,2],[-8,-21,1.5,2]])tree(...t);
if(!stage){fence(-3,18,4,1.94);fence(3.3,18.6,4,1.19);fence(-5,11,3,-.51);fence(4,10.2,4,.25);
}
function sign(x,z){
 const y=ground(x,z);
 plant={x,z,parts:[],kind:'sign'};foliage.push(plant);
 add('pole',wood,x,y+.58,z,.084,1.27,.084);add('box',0xc4793e,x,y+.98,z,1.11,.49,.151,.065);
 add('box',0xffdc96,x,y+1,z+.08,.99,.386,.02,.065);
 add('s',wood,x,y+.94,z+.11,.1,.071,.024);
 for(let i=-1;i<2;i++)add('s',wood,x+i*.119,y+1.05-abs(i)*.04,z+.107,.042,.055,.023)
 plant=null;
}
if(!stage){sign(-2.16,16.9);sign(2.27,7);sign(-8.4,-9.3);
}
buildField();buildRealm();
if(stage===4||stage===5)for(const q of camps){
 const {x,z,i}=q;
 if(i===3){
  for(const s of [-1,1])tower(x+s*6,z-8,1.65,region.color,true);
  tower(x,z-11,2.06,0xff546c,true);
 }else{
  if(i||stage)tower(x-6,z-5,1.55,i===1?rose:0x419cd2,i===2,!i);
  tower(x+6,z-6,1.04,region.color);
  for(const s of [-1,1])flag(x+s*3,floorAt(x+s*3,z+5),z+5,region.color,1.8);
 }
}

const clearings=[[-21,5,5],[22,5,6],[0,-20,7],[-13,-13,6],[0,21,12],[0,10,9],[-3,0,6]];
if(stage!==1&&stage!==6)for(let i=0;i<1900;i++){
 let x=rand(-reachEdge,reachEdge),z=rand(-reachEdge,reachEdge);
 if((stage&&hypot(x,z)<14)||coast(x,z)>reachEdge-2||ground(x,z)<.35||stage===3&&z>75||(!stage&&abs(x)<16&&z>-110&&z<35)||camps.some(q=>hypot(q.x-x,q.z-z)<8)||riverDist(x,z)<3.45||road(x,z)<3||clearings.some(([a,b,r])=>hypot(x-a,z-b)<r)||solids.some(o=>hypot(o.x-x,o.z-z)<o.r+2.44))continue;
 tree(x,z,rand(.64,1.35),stage===1?choose([1,1,1,0]):stage===4?3:stage===5?2:x< -10&&z>0?1:z<-5?2:x>16?3:choose([0,0,2,1]));
}
if(stage===4||stage===5)for(const [x,z] of [[-26,31],[22,-24],[27,30],[-19,-32],[0,52]]){
 if(ground(x,z)<.45)continue;
 if(stage===4||stage===5){
  for(let j=0;j<5;j++){
   const a=x+j*1.4,b=z+sin(j*2),y=ground(a,b),h=2+sin(j*3.8)*1.7;
   if(road(a,b)<2)continue;
   solid(a,b,.68,h);canopy=[a,b,y+h,1.14];
   add('stone',stage===5?0x78dafa:0x994036,a,y,b,1.1,h,.94,j*.136);
   add('stone',stage===5?0xedffff:0xffb12e,a,y+h*.68,b,.69,h*.43,.66);
   canopy=null
  }
 }
}
if(stage!==1&&stage!==6)for(let i=0;i<1350;i++){
 let x=rand(-reachEdge,reachEdge),z=rand(-reachEdge,reachEdge);
 if((stage&&hypot(x,z)<11)||coast(x,z)>reachEdge-2||ground(x,z)<.24||stage===3&&z>75||road(x,z)<2.37)continue;
 if(i%3===0||ground(x,z)<.35)add('stone',choose([0xa5b9b5,0x829aaf,0xc7c5b0]),x,ground(x,z),z,.61,.48,.5,rand());
 else bush(x,z,rand(.45,1.23));
}
const petals=[0xfffdfa,0xff7195,0xffce16,0xffffff,0xff9460,0xbb88ff];
if(stage!==1&&stage!==6)for(let k=0;k<1120;k++){
 const x=k<64?startCamp.x+rand(-5,5):rand(-reachEdge,reachEdge),z=k<64?rand(startCamp.z,startCamp.z+10):rand(-reachEdge,reachEdge),c=choose(petals);
 for(let j=0;j<5;j++){
  let a=x+rand(-.8,.8),b=z+rand(-.75,.75);
  if(ground(a,b)>.15&&road(a,b)>1.47&&!(stage===3&&b>76))flower(a,b,rand(.48,1.12),j?c:0xffffff)
 }
}
if(stage!==1&&stage!==6)for(let k=0;k<11100;k++){
 let x=rand(-reachEdge,reachEdge),z=rand(-reachEdge,reachEdge);
 if(stage>0&&hypot(x,z)<10||stage===3&&z>76)continue;if(ground(x,z)<.14||road(x,z)<1.59)continue;
 for(let j=-1;j<2;j++)add('blade',choose([0x6abb37,0x7acd40,0xbdea54]),x+j*.078,ground(x,z)+.08,z,.041,rand(.12,.32),.036,-j*.42)
}
const roundFoliage=new T.SphereGeometry(1,8,6),midRange=[];
for(const [kind,data] of batches){
 const bins=new Map();for(const item of data){const e=item[0].elements,s=kind==='blade'||kind==='small'?10:32,k=Math.floor(e[12]/s)+','+Math.floor(e[14]/s);if(!bins.has(k))bins.set(k,[]);bins.get(k).push(item)}
 for(const data of bins.values()){
 const geo=(kind==='s'?roundFoliage:shapes[kind]).clone(),anchors=new Float32Array(data.length*4);data.forEach((a,i)=>{if(a[2])anchors.set(a[2],i*4)});geo.setAttribute('anchor',new T.InstancedBufferAttribute(anchors,4));const o=new T.InstancedMesh(geo,matte,data.length);
 data.forEach(([m,c,,plant],i)=>{if(plant)plant.parts.push({o,i,m});o.setMatrixAt(i,m);o.setColorAt(i,new T.Color(c))});scene.add(o);if(kind==='small'||kind==='blade'){o.computeBoundingSphere();glints.push(o)}else{o.computeBoundingSphere();midRange.push(o)}
 }}
batches.clear();
const shadowTex=(()=>{const a=document.createElement('canvas');a.width=a.height=64;
 const c=a.getContext('2d'),g=c.createRadialGradient(32,32,0,32,32,32);
 g.addColorStop(0,'#312037cc');g.addColorStop(.5,'#3b263778');g.addColorStop(1,'#2f302400');c.fillStyle=g;c.fillRect(0,0,64,64);return new T.CanvasTexture(a)})();
const shadeGeo=new T.PlaneGeometry(2,2).rotateX(-PI/2),shadeMat=new T.MeshBasicMaterial({map:shadowTex,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2});
function shadow(r){let s=new T.Mesh(shadeGeo,shadeMat);scene.add(s);s.scale.setScalar(r);return s}
function placeShade(s,x,z,y){
 s.position.set(x,y+.05,z);s.rotation.z=Math.atan((floorAt(x+.16,z,y)-floorAt(x-.16,z,y))/.32);
 s.rotation.x=-Math.atan((floorAt(x,z+.16,y)-floorAt(x,z-.16,y))/.32)
}
function starShape(n=5){
 const path=new T.Shape();
 for(let j=0;j<2*n;j++){
  let a=j*PI/n,r=j%2?.49:1;
  path[j?'lineTo':'moveTo'](r*sin(a),r*cos(a))
 }path.closePath();
 return new T.ExtrudeGeometry(path,{depth:.16,bevelSegments:3,bevelSize:.1,bevelThickness:.13}).center()
}
shapes.star=starShape();shapes.spark=starShape(4);
const dust=new T.InstancedMesh(shapes.spark,new T.MeshBasicMaterial({color:0xfff8bd}),170);scene.add(dust);
function atmosphere(t,x,z){
 sky.position.copy(cam.position);for(const o of midRange)o.visible=cam.position.distanceToSquared(o.boundingSphere.center)<((cam.position.y>22?167:72)+o.boundingSphere.radius)**2;for(const o of glints)o.visible=cam.position.distanceToSquared(o.boundingSphere.center)<850;
 for(const m of rotors){
  m.rotation.z=t*.37;
  const a=m.userData.anchor,dx=cam.position.x-x,dz=cam.position.z-z,k=((a[0]-x)*dx+(a[1]-z)*dz)/Math.max(.001,dx*dx+dz*dz);
  m.visible=k<.025||hypot(a[0]-x-dx*clamp(k),a[1]-z-dz*clamp(k))>=a[3]
 }
 for(let j=0;j<dust.count;j++){
  const a=x+((j*31.3-x+264)%28)-14,b=z+((j*5.19-z+264)%28)-14,s=.019*(1+sin(t*2.4+j))*clamp((hypot(a-cam.position.x,b-cam.position.z)-1.7)/3);
  dummy.position.set(a+.36*sin(t+j),ground(a,b)+.2+(j*.79)%4+.31*sin(t+j),b);
  dummy.rotation.copy(cam.rotation);dummy.scale.set(s*.7,s,s);dummy.updateMatrix();dust.setMatrixAt(j,dummy.matrix)
 }dust.instanceMatrix.needsUpdate=true
}

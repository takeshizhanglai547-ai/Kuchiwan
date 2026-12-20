// Local-space light and filaments ride the original spell, including a
// horizontal flamethrower. Share geometry and release materials with its owner.
(function(){'use strict';
const G=window.G,T=window.THREE,quad=new T.PlaneGeometry(1,1),crystal=new T.OctahedronGeometry(1,0);
const frag=`
varying vec2 v;
uniform float clock,fade,mode;
float hash(vec2 p){return fract(sin(dot(p,vec2(47.7,31.1)))*1481.13);}
float noise(vec2 p){
 vec2 a=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(hash(a),hash(a+vec2(1,0)),f.x),mix(hash(a+vec2(0,1)),hash(a+1.),f.x),f.y);
}
void main(){
 float x=v.x*2.-1.,y=v.y,t=clock;
 float halo=exp(-6.*x*x-5.*(y-.36)*(y-.36));
 vec3 light=vec3(0.);
 if(mode<.5){
  vec2 p=vec2(x*6.,y*4.-t*3.);
  float f=noise(p)+.42*noise(p*2.7)+.2*noise(p*6.);
  float r=abs(x+.12*sin(y*9.-t*6.)*y+.11*(f-.75));
  float tongue=1.-smoothstep(.12,.52,r+y*.52-f*.21);
  light=vec3(1.,.18,.025)*(halo*.56+tongue*.75)+vec3(1.,.77,.26)*tongue*tongue*f;
 }else if(mode<1.5){
  float a=floor(t*16.);
  float jag=noise(vec2(y*14.,a))-.5;
  float line=x+.37*jag+.11*(noise(vec2(y*45.,a))-.5);
  float fork=abs(line)-.74*fract(y*2.5+t*.35);
  light=vec3(.24,.44,1.)*(halo+.75*exp(-11.*abs(line)))+vec3(.85,.94,1.)*(exp(-160.*abs(line))+exp(-145.*abs(fork))*.83);
 }else if(mode<2.5){
  float r=length(vec2(x,y-.2));
  float star=pow(abs(cos(atan(y-.2,x)*3.)),14.)*exp(-5.*r);
  light=vec3(.22,.72,1.)*(halo*.86+star*1.7+exp(-70.*abs(r-.52))*.4);
 }else{
  float r=.17+.57*y;
  float arc=sin(y*27.-t*10.+x*2.6)+.31*sin(y*43.-t*9.);
  float band=exp(-14.*abs(arc))*smoothstep(0.,.21,r-abs(x));
  light=vec3(.22,.89,.9)*(.48*halo+.32*exp(-18.*abs(abs(x)-r)))+vec3(.86,1.,1.)*band;
 }
 float edge=smoothstep(0.,.09,y)*(1.-smoothstep(.74,1.,y))*(1.-smoothstep(.76,1.,abs(x)));
 gl_FragColor=vec4(light,fade*edge);
}`;
G.bus.on('elementStart',({effect:e})=>{
 const mode=['fire','lightning','ice','tornado'].indexOf(e.kind);if(mode<0)return;
 const m=new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,toneMapped:false,blending:T.AdditiveBlending,
  uniforms:{clock:{value:0},fade:{value:0},mode:{value:mode}},
  vertexShader:'varying vec2 v; void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:frag});
 const o=e.options,light=e.aura=new T.Mesh(quad,m);
 light.renderOrder=22;light.scale.set(mode===1?3.2:3.55,mode===1?7:1.25,1);
 light.position.y=mode===1?3.5:.49;e.root.add(light);e.materials.push(m);
 if(mode!==2)return;
 e.root.scale.set(o.radius||1.15,o.height||2.6,o.radius||1.15);
 const glass=new T.MeshStandardMaterial({color:0x89e4ff,emissive:0x2865ac,metalness:.25,roughness:.14,transparent:true,flatShading:true,depthWrite:false});
 e.materials.push(glass);e.shards=new T.InstancedMesh(crystal,glass,13);e.shards.frustumCulled=false;e.root.add(e.shards);
});
// Projectiles land through the combat bus on either side, independently
// of the ground-zone telegraphs. Limit extra flashes on multi-hit spells.
const lastHit=new WeakMap();
G.bus.on('hit',d=>{
 const p=d.target,kind=({fire:'fire',ice:'ice',wind:'tornado',thunder:'lightning'})[d.kind];
 if(!p||!kind||!G.elementalFx||G.time.tick-(lastHit.get(p)??-100)<18)return;
 lastHit.set(p,G.time.tick);
 G.elementalFx.emit(kind,p.x,p.y,p.z,{radius:.7,height:1.95,y:p.y,life:18});
});
const dummy=new T.Object3D();
G.bus.on('elementPulse',({effect:e})=>{
 if(!e.aura)return;
 const u=e.aura.material.uniforms,k=e.age/e.life;
 u.clock.value=e.age/60;u.fade.value=Math.min(1,e.age*.4,(1-k)*4);
 if(e.kind==='tornado')e.aura.rotation.y=-e.age*.16;
 if(!e.shards)return;
 e.shards.material.opacity=u.fade.value*.94;
 for(let i=0;i<13;i++){
  const a=i*2.4,r=i/15,h=(.53-.28*r)*Math.min(1,Math.max(.01,(k-r*.19)*5));
  dummy.position.set(Math.cos(a)*r,h*.76,Math.sin(a)*r);
  dummy.rotation.set(.28*Math.sin(a),a,-.34*Math.cos(a));
  dummy.scale.set(.18,h,.17);dummy.updateMatrix();e.shards.setMatrixAt(i,dummy.matrix);
 }
 e.shards.instanceMatrix.needsUpdate=true;
});
G.bus.on('elementStop',({effect:e})=>e.shards?.dispose?.());
})();

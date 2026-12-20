// Shared, bounded elemental visuals for both teams. No damage or native clocks.
(function(){'use strict';const G=window.G,T=window.THREE,PI=Math.PI,timed=[],hazards=new Map(),rays=new Set(),recent=new Map();
const rayGeo=new T.CylinderGeometry(1,1,1,24,8,true).rotateZ(-PI/2).translate(.5,0,0),discGeo=new T.RingGeometry(.72,1,32),chipGeo=new T.OctahedronGeometry(.09);
function flameGeometry(){const positions=[],indices=[],normals=[];
 for(let k=0;k<7;k++){const base=positions.length/3,a=k*PI*2/7,height=.75+.25*Math.cos(k*2.1),cx=Math.cos(a)*.35,cz=Math.sin(a)*.35;
  for(let j=0;j<=10;j++)for(let i=0;i<=10;i++){const y=j/10,angle=i*PI*2/10,r=(.20+.16*Math.sin(y*PI))*(1-y)**.65;
   positions.push(cx*(1-y)+Math.cos(angle)*r+Math.sin(y*5+k)*y*.10,y*height,cz*(1-y)+Math.sin(angle)*r);normals.push(Math.cos(angle),.2,Math.sin(angle));}
  for(let j=0;j<10;j++)for(let i=0;i<10;i++){const n=base+j*11+i;indices.push(n,n+1,n+12,n,n+12,n+11);}}
 const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));geo.setAttribute('normal',new T.Float32BufferAttribute(normals,3));geo.setIndex(indices);geo.computeBoundingSphere();return geo;
}
function helix(){const pos=[],idx=[];for(let i=0;i<=140;i++){const y=i/140,a=y*PI*7,r=.17+y*.82;for(const side of [-1,1]){const angle=a+side*.16;pos.push(Math.cos(angle)*r,y,Math.sin(angle)*r);}if(i<140){const n=i*2;idx.push(n,n+1,n+3,n,n+3,n+2);}}
 const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));geo.setIndex(idx);geo.computeVertexNormals();return geo;
}
const flameGeo=flameGeometry(),helixGeo=helix(),funnelGeo=new T.CylinderGeometry(1,.16,1,26,8,true).translate(0,.5,0);
const emberGeo=new T.BufferGeometry(),emberPositions=[];for(let i=0;i<28;i++){const a=i*2.39996,r=.12+(i%7)*.08;emberPositions.push(Math.cos(a)*r,(i*.137)%1,Math.sin(a)*r);}emberGeo.setAttribute('position',new T.Float32BufferAttribute(emberPositions,3));
const lightningGeo=[0,1,2].map(seed=>{const paths=[];const pts=[];for(let i=0;i<=14;i++)pts.push(new T.Vector3(i===0||i===14?0:Math.sin(i*5.7+seed)*.25,7-i*.5,Math.cos(i*3+seed)*.06));paths.push(pts);
 for(const [side,at]of [[-1,4],[1,8]]){const start=pts[at];paths.push([start.clone(),new T.Vector3(side*.55,start.y-.4,.04),new T.Vector3(side*.36,start.y-.85,.08),new T.Vector3(side*.97,start.y-1.5,0)]);}
 return paths.map(p=>[.088,.044,.021].map(radius=>new T.TubeGeometry(new T.CatmullRomCurve3(p, false,'centripetal'),p.length*3,radius,5,false)));});
function basic(color,alpha=1){return new T.MeshBasicMaterial({color,transparent:alpha<1,opacity:alpha,depthWrite:false,side:T.DoubleSide});}
const noiseShader=`float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.)),f.x),f.y);}float fbm(vec2 p){return noise(p)*.57+noise(p*2.03+7.1)*.28+noise(p*4.07-3.4)*.15;}`;
function fireMaterial(color,core){return new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,toneMapped:false,uniforms:{time:{value:0},alpha:{value:.96},tint:{value:new T.Color(color)},core:{value:core?1:0}},
 vertexShader:'uniform float time;varying vec3 vp;varying vec3 vn;varying vec3 eye;void main(){vec3 p=position;p.x+=sin(p.y*10.0-time*7.0+p.z*8.0)*.10*p.y;p.z+=cos(p.y*12.0-time*6.0+p.x*7.0)*.08*p.y;vp=p;vn=normalize(normalMatrix*normal);vec4 mv=modelViewMatrix*vec4(p,1.0);eye=normalize(-mv.xyz);gl_Position=projectionMatrix*mv;}',
 fragmentShader:'uniform vec3 tint;uniform float alpha;uniform float core;uniform float time;varying vec3 vp;varying vec3 vn;varying vec3 eye;'+noiseShader+'void main(){float n=fbm(vec2(vp.x*8.0+vp.z*3.0,vp.y*6.0-time*4.2));float tongues=fbm(vec2(vp.x*13.0,vp.y*3.0-time*2.8));float heat=clamp(1.12-vp.y*.83+(n-.5)*.48,0.,1.);vec3 c=mix(tint,vec3(1.,.66,.08),smoothstep(.18,.72,heat));c=mix(c,vec3(1.,.96,.68),smoothstep(.65,1.,heat)*(.6+core*.4));float rim=smoothstep(.02,.65,abs(dot(normalize(vn),normalize(eye))));float dissolve=1.0-smoothstep(.58+tongues*.38,.98,vp.y);float a=alpha*rim*dissolve*smoothstep(.10,.52,n+core*.22);gl_FragColor=vec4(c,a);}'});}
function beamMaterial(color,layer){return new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,toneMapped:false,blending:layer===2?T.NormalBlending:T.AdditiveBlending,uniforms:{time:{value:0},alpha:{value:1},tint:{value:new T.Color(color)},layer:{value:layer}},
 vertexShader:'varying vec3 vp;varying vec2 tex;varying vec3 vn;varying vec3 eye;void main(){vp=position;tex=uv;vn=normalize(normalMatrix*normal);vec4 mv=modelViewMatrix*vec4(position,1.);eye=normalize(-mv.xyz);gl_Position=projectionMatrix*mv;}',
 fragmentShader:'uniform vec3 tint;uniform float time;uniform float alpha;uniform float layer;varying vec3 vp;varying vec2 tex;varying vec3 vn;varying vec3 eye;'+noiseShader+'void main(){float facing=abs(dot(normalize(vn),normalize(eye)));float edge=smoothstep(.0,.65,facing);float flow=fbm(vec2(vp.x*19.-time*19.,tex.x*7.));float spiral=pow(.5+.5*sin(tex.x*18.85-vp.x*34.+time*21.),5.);float ends=smoothstep(0.,.085,vp.x)*(1.-smoothstep(.91,1.,vp.x));float hot=layer>1.5?.94:.08+flow*.35+spiral*.45;vec3 c=mix(tint,vec3(1.,.99,.88),hot);float a=(layer<.5?.25:layer<1.5?.52:.96)*edge*ends*(.56+.44*flow);gl_FragColor=vec4(c,alpha*a);}'});}
function create(kind,x,y,z,options={}){const root=new T.Group();root.name='element-'+kind;root.position.set(x,y,z);G.scene.add(root);const e={kind,root,age:0,life:options.life||30,materials:[],meshes:[],options,disposed:false};
 const material=m=>{e.materials.push(m);return m;},add=(geo,m)=>{const mesh=new T.Mesh(geo,m);mesh.renderOrder=18;root.add(mesh);e.meshes.push(mesh);return mesh;};
 if(kind==='fire'){const outer=material(fireMaterial(options.color||'#ff5a18',false)),core=material(fireMaterial('#ffcf55',true));add(flameGeo,outer);const heart=add(flameGeo,core);heart.scale.set(.58,.83,.58);heart.renderOrder=19;
  e.embers=new T.Points(emberGeo,material(new T.PointsMaterial({color:'#ffcb73',size:.055,transparent:true,opacity:.8,depthWrite:false,toneMapped:false,blending:T.AdditiveBlending})));e.embers.renderOrder=20;root.add(e.embers);root.scale.set(options.radius||.85,options.height||4.2,options.radius||.85);}
 else if(kind==='tornado'){const teal=material(basic('#399b9c',.28)),white=material(basic('#e5fff5',.90)),mint=material(basic('#75d8cd',.78));add(funnelGeo,teal);for(let i=0;i<3;i++){const ribbon=add(helixGeo,i%2?white:mint);ribbon.rotation.y=i*PI*2/3;}
  for(let i=0;i<8;i++){const leaf=add(chipGeo,i%2?mint:white);leaf.userData.debris=i;}root.scale.set(options.radius||1.3,options.height||4.3,options.radius||1.3);}
 else if(kind==='lightning'){const blue=material(basic(options.color||'#649bff',.90)),white=material(basic('#fffef4')),ink=material(basic('#4d5e9c',.50));const variant=lightningGeo[Math.abs(Math.round(x*3))%3];
  ink.blending=T.AdditiveBlending;blue.blending=T.AdditiveBlending;
  white.transparent=true;for(const layers of variant){add(layers[0],ink);add(layers[1],blue).renderOrder=19;add(layers[2],white).renderOrder=21;}const ground=add(discGeo,blue);ground.rotation.x=-PI/2;ground.name='lightning-ground-impact';ground.position.y=.08;e.ground=ground;}
 else if(kind==='beam'){const glow=material(beamMaterial(options.color||'#75dbff',0)),rim=material(beamMaterial(options.color||'#75dbff',1)),core=material(beamMaterial('#fffef2',2));for(const [m,r]of [[glow,1],[rim,.66],[core,.30]]){const beam=add(rayGeo,m);beam.scale.set(1,r,r);}root.scale.set(options.length||8,options.radius||.32,options.radius||.32);root.rotation.y=options.dir<0?PI:0;}
 G.bus.emit('elementStart',{effect:e});return e;
}
function dispose(e){if(!e||e.disposed)return;e.disposed=true;G.bus.emit('elementStop',{effect:e});e.root.removeFromParent();for(const m of e.materials)m.dispose();}
function emit(kind,x,y,z,options={}){const cell=kind+':'+Math.round(x*4)+':'+Math.round(z*4),tick=G.time.tick;if((recent.get(cell)??-100)+4>tick)return null;recent.set(cell,tick);if(recent.size>128)for(const [k,v]of recent)if(v<tick-8)recent.delete(k);
 const e=create(kind,x,y,z,options);while(timed.length>=24)dispose(timed.shift());timed.push(e);return e;}
function firePillar(x,y,z,o){return emit('fire',x,y+(y<.1?(G.terrain?.heightAt(x,z)||0):0),z,{height:4.2,radius:1.15,life:34,...o});}
function lightning(x,y,z,o){const base=y+(G.terrain?.heightAt(x,z)||0);return emit('lightning',x,base,z,{life:19,y:base,...o});}
function animate(e,ticks){e.age+=ticks;if(e.age<e.life)G.bus.emit('elementPulse',{effect:e});const k=e.age/e.life,fade=G.U.clamp((1-k)*4,0,1),rise=G.U.clamp(e.age/4,0,1);
 if(e.kind==='fire'){for(const [i,m]of e.materials.entries()){if(m.uniforms?.time){m.uniforms.time.value=e.age/60;m.uniforms.alpha.value=(i?.96:.68)*fade;}else m.opacity=.8*fade;}e.embers.position.y=(e.age*.008)% .23;e.embers.rotation.y=e.age*.025;e.root.scale.y=(e.options.height||4.2)*(.65+.35*rise)*(1-(1-fade)*.3);}
 else if(e.kind==='tornado'){e.root.rotation.y=e.age*.16;for(const m of e.materials)if(m.color)m.opacity=(m.color.getHex()===0x399b9c?.12:.86)*fade;for(const [j,mesh]of e.meshes.entries()){if(j>=1&&j<=3){mesh.rotation.y=e.age*(j%2?.15:-.13)+j*2.1;mesh.rotation.z=Math.sin(e.age*.10+j)*.045;}
   const i=mesh.userData.debris;if(i!=null){const a=e.age*.23+i*2.3,y=((i*.13+e.age*.013)%1),r=.22+y*.75;mesh.position.set(Math.cos(a)*r,y,Math.sin(a)*r);mesh.rotation.set(a,i,a*.5);mesh.scale.setScalar(.35);}}
  const beat=Math.floor(e.age/6);if(e.windBeat!==beat){e.windBeat=beat;for(let i=0;i<3;i++)burst.call(G.fx,'windRibbon',e.root.position.x,.45+i*.9,e.root.position.z,{color:'#d7fff0',scale:.8+i*.15,count:2});}}
 else if(e.kind==='lightning'){const down=G.U.clamp(e.age/3,.03,1);e.root.scale.y=down;e.root.position.y=(e.options.y||0)+7*(1-down);for(const m of e.materials)m.opacity=fade*(e.age%7<5?1:.35)*(m===e.materials[0]?.38:1);if(e.ground)e.ground.visible=e.age>=3;}
 else if(e.kind==='beam')for(const m of e.materials){m.uniforms.time.value=e.age/60;m.uniforms.alpha.value=fade;}
 return k<1;
}
function native(p,list,raw,lane,S){const active=new Set();
 for(const h of list){if(h.kind!=='ptwister'&&h.kind!=='pbeam'||h.dead||h.t>=h.life)continue;active.add(h);let e=hazards.get(h);const x=h.x/S,z=p.z+((h.y??lane)-lane)/S;
  const base=h.kind==='pbeam'?(p._publishedCtx?.floor||0):(G.terrain?.heightAt(x,z)||0);
  if(!e){e=create(h.kind==='ptwister'?'tornado':'beam',x,(h.kind==='pbeam'?(h.hy||45)/S:.05)+base,z,{dir:h.dir,life:360,length:10,radius:h.kind==='ptwister'?1.15:.32,color:h.col||'#b8f9ff'});e.owner=p;hazards.set(h,e);}e.root.position.set(x,(h.kind==='pbeam'?(h.hy||45)/S:.05)+base,z);e.lease=6;
 }
 const rising=raw?.state==='attack'&&raw?.atk?.def.ntor&&raw.atk.t>=raw.atk.def.act[0]&&raw.atk.t<=raw.atk.def.act[1]+6;
 const breath=raw?.state==='mkflame'||raw?.flOut>0,beam=raw?.state==='nrailfire';
 if(beam||rising||breath){active.add(p);const kind=beam?'beam':rising?'tornado':'fire';let e=hazards.get(p);if(e&&e.kind!==kind){dispose(e);hazards.delete(p);e=null;}
  if(!e){e=create(kind,p.x,.88+p.y,p.z,{dir:p.face,length:11,radius:beam?.26+(raw.railC||0)*.40:rising?.85:.62,height:rising?3.4:3.0,color:breath?'#ff6b24':'#7ce7ff',life:360});e.owner=p;hazards.set(p,e);}
  e.lease=6;e.root.position.set(p.x+(rising?0:p.face*.60),p.y+(rising?.05:.88),p.z);if(beam)e.root.rotation.y=p.face<0?PI:0;else if(breath)e.root.rotation.z=-p.face*PI/2;
 }
 for(const [key,e]of hazards)if(e.owner===p&&!active.has(key)){dispose(e);hazards.delete(key);}
}
function zone(actor,ev,loc,color,signature){if(!loc)return false;const {x,z}=loc;
 if(ev.fx==='ice'||signature==='ice'||signature==='frost'){emit('ice',x,G.terrain?.heightAt(x,z)||0,z,{life:32,radius:ev.r||1});return true;}
 if(ev.fx==='thunder'||signature==='lightning'){lightning(x,0,z,{color});return true;}
 if(ev.box){const across=ev.zr>ev.r,height=ev.y1||1.2,e=emit('beam',across?x:x-ev.r,height*.5,across?z+ev.zr:z,{color,length:(across?ev.zr:ev.r)*2,radius:across?ev.r:ev.zr,life:ev.linger||13});if(e){e.root.scale.y=height*.5;if(across)e.root.rotation.y=PI/2;}return true;}
 if(ev.fx==='flame'||signature==='fire'){firePillar(x,.04,z,{height:Math.max(3,ev.y1||3),radius:Math.min(1.5,ev.r||1),color});return true;}
 if(ev.fx==='windRibbon'&&(ev.y1||0)>1.8){emit('tornado',x,.05,z,{radius:Math.min(1.6,ev.r||1),life:30});return true;}return false;
}
function projectile(){const e=create('beam',0,0,0,{length:1,radius:.25,color:'#ff6578',silent:true});e.root.removeFromParent();const ray=new T.Group();while(e.root.children.length)ray.add(e.root.children[0]);e.root.add(ray);const v=new T.Vector3(),axis=new T.Vector3(1,0,0);let dead=false;
 const handle={obj:e.root,update(p){if(dead)return;e.root.position.set(p.x||0,p.y||0,p.z||0);v.set(p.vx??.3,p.vy||0,p.vz||0);const speed=v.length(),length=Math.min(3.7,.2+(p.age||0)*speed);e.root.scale.setScalar(1);e.root.quaternion.setFromUnitVectors(axis,v.normalize());ray.position.x=-length;ray.scale.set(length,(p.r||.3)*1.4,(p.r||.3)*1.4);for(const m of e.materials)m.uniforms.time.value=(p.age||0)/60;},dispose(){if(dead)return;dead=true;dispose(e);rays.delete(handle);}};rays.add(handle);return handle;
}
const burst=G.fx.burst,makeProjectile=G.fx.makeProjectile,frame=G.fx.frame,clear=G.fx.clear;
G.fx.burst=function(kind,x,y,z,o={}){if(kind==='ice')emit('ice',x,Math.max(y-.45,0),z,{life:29,radius:Math.min(1.4,o.scale||1)});if(kind==='flame'&&y<.5&&(o.scale||1)>=1){firePillar(x,Math.max(.04,y),z,{height:2.8*(o.scale||1),radius:.6*(o.scale||1),color:o.color});return;}const out=burst.call(this,kind,x,y,z,o);if(kind==='thunder')lightning(x,0,z,{color:o.color});return out;};
G.fx.makeProjectile=kind=>kind==='beam'?projectile():makeProjectile?.(kind);
function cleanup(){for(const e of timed)dispose(e);timed.length=0;for(const e of hazards.values())dispose(e);hazards.clear();for(const ray of [...rays])ray.dispose();recent.clear();}
G.fx.frame=function(dt=1/60){frame?.(dt);if(G.fx.worldFrozen||G.paused||G.hitStop>0||G.game?.cutinT>0||G.story?.blocked)return;const ticks=dt*60*Math.max(.4,Math.min(1,G.timeScale||1));for(let i=timed.length-1;i>=0;i--)if(!animate(timed[i],ticks)){dispose(timed[i]);timed.splice(i,1);}for(const [key,e]of hazards){if(e.lease!=null)e.lease-=ticks;if(e.owner?.removed||e.owner?.dead||e.lease<=0||!animate(e,ticks)){dispose(e);hazards.delete(key);}}};
G.fx.clear=function(){clear?.();cleanup();};G.bus.on('scene',cleanup);
function release(owner){for(const [key,e]of hazards)if(e.owner===owner){dispose(e);hazards.delete(key);}}
G.bus.on('heroKO',d=>release(d.ent));
G.elementalFx={release,firePillar,lightning,native,zone,emit,cleanup,debug:()=>({timed:[...timed],hazards:[...hazards.values()],rays:[...rays]})};
})();

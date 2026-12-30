// Reversible, joint-based squash / stretch / follow-through for the whole cast.
// Entity positions, armour, hit boxes and native attack clocks remain untouched.
(function(){'use strict';const G=window.G,T=window.THREE,PI=Math.PI,hits=new WeakMap(),counts=new WeakMap();
const C=v=>G.U.clamp(v,0,1),symbolMat=new T.MeshBasicMaterial({vertexColors:true,toneMapped:false});
// Recoil is layered over the normal knockdown. On inclines the combined
// rotation can bury a dog's face uphill. Support the animated head ellipsoid
// against the floor, moving only the skeleton inside the saved pose.
const support=new T.Matrix4(),center=new T.Vector3();
function supportHead(rig,actor,B){
 const bp=rig._r?.bp;
 if(!bp?.headCenter||!B.head||!B.root)return;
 support.identity();
 for(let node=B.head;node&&node!==rig.root;node=node.parent){
  node.updateMatrix();support.premultiply(node.matrix);
 }
 center.fromArray(bp.headCenter).applyMatrix4(support);
 const m=support.elements,r=bp.headR,scale=rig.root.scale;
 const reach=Math.hypot(m[1]*r[0],m[5]*r[1],m[9]*r[2]);
 const x=actor.x+center.x*scale.x,z=actor.z+center.z*scale.z;
 const floor=G.platforms?.floorAt(x,z,actor.y+.05)??G.terrain?.heightAt(x,z)??0;
 const gap=(floor-actor.y)/Math.max(.01,scale.y)+reach-center.y;
 if(gap>0)B.root.position.y+=Math.min(gap,1.4);
}
function symbols(tears){const b=G.look.builder(),g=G.look.geo;
 if(tears){for(const s of [-1,1]){b.add(g.sphere(1,9,6),'#a9e4ed',[0,.04,s*.62],[s*.4,0,s*.2],[.085,.18,.085]);b.add(g.sphere(1,7,5),'#fff6e5',[.035,.09,s*.66],null,[.030,.065,.028]);}}
 else for(let i=0;i<3;i++){const a=i*PI*2/3;b.add(g.star(.15,.46,.045),'#ffe29a',[Math.cos(a)*.56,0,Math.sin(a)*.56],[.15,a,0]);}
 const geo=b.build();geo.userData.shared=true;return geo;
}
const stars=symbols(false),tears=symbols(true);let capArt=null;
function capFace(body){if(!capArt){const b=G.look.builder();b.add(G.look.geo.sphere(1,16,11),'#fff2dc',[.065,.88,0],null,[.45,.40,.46]);const mask=b.build();mask.userData.shared=true;const faces=G.foes.expressionMeshes('cartoon-mushroom',{c:[.065,.88,0],r:[.45,.40,.46],az:.62,el:.15,size:.085,style:'dot',mouth:'bow',mouthEl:-.32});capArt={mask,faces};}const root=new T.Group(),mask=new T.Mesh(capArt.mask,symbolMat),face=new T.Mesh(capArt.faces.squeeze,symbolMat);root.name='mushroom-comic-face';root.add(mask,face);body.add(root);root.visible=false;return {root,face};}
function impact(d){const e=d.target;if(!e||e.team!==1||d.blocked||d.prop||d.dmg<=0||e.rig?.rescued)return;
 const count=(counts.get(e)||0)+1;counts.set(e,count);const heavy=(d.power||1)>=2||d.dmg>=22||d.launch||d.knock;
 hits.set(e,{age:0,dir:d.dir||1,heavy,variant:count%3,air:e.y>(G.platforms?.floorAt(e.x,e.z,e.y+.05)??0)+.25,armored:!!d.armored||!!e.def?.boss&&!d.grab});
 e.hurtFaceUntil=Math.max(e.hurtFaceUntil||0,G.time.tick+(heavy?30:24));
 // A brief accent on strong close blows; bullets never freeze an armoured boss.
 if(e.def?.boss&&d.src?.team===0&&!d.src.companion&&!d.ranged&&!d.grab&&heavy&&G.time.tick-(e._cartoonStopAt??-999)>=24){e._cartoonStopAt=G.time.tick;G.hitStop=Math.max(G.hitStop,(d.power||1)>=3?3:2);}
 if(G.time.tick-(e._cartoonSparkAt??-999)>=8){e._cartoonSparkAt=G.time.tick;G.fx?.burst?.('stars',d.x??e.x,d.y??e.y+e.height*.55,d.z??e.z,{color:'#ffe5a2',count:heavy?6:3,scale:heavy?.65:.35});}
}
function install(rig,e){if(!rig?.root||rig.rescued||rig._cartoonReaction)return rig;rig._cartoonReaction=true;
 const kit=rig.kit||{},n=rig.n||rig.nodes||{},B=rig._r?.B||{},nodes=kit.nodes,body=B.root||n.act||n.body||kit.body||kit.hips||rig.root.children.find(o=>o.isGroup)||rig.root.children[0];
 if(!body)return rig;const arms=[],legs=[],heads=[],trailing=[];const add=(list,o)=>{if(o?.isObject3D&&o!==rig.root&&!list.includes(o))list.push(o);};
 add(heads,B.head||n.head||kit.head);for(const o of kit.heads||[])add(heads,o);
 for(const key of ['armF','armB','armL','armR'])add(arms,B[key]||n[key]||kit[key]);for(const key of ['legF','legB','legL','legR','q1','q2','q3','q4'])add(legs,B[key]||n[key]||kit[key]);
 for(const key of ['earF','earB','tail','cape','scarf'])add(trailing,B[key]||n[key]||kit[key]);
 if(nodes)for(const [key,o]of nodes){if(/^arm|^claw/.test(key))add(arms,o);else if(/^leg/.test(key))add(legs,o);else if(/^head|^face\d/.test(key))add(heads,o);else if(/ear|tail|cape|wing|fin/.test(key))add(trailing,o);}
 if(kit.rider){kit.rider._cartoonSuppressed=true;if(!heads.length)add(heads,kit.rider._r?.B?.head||kit.rider.n?.head||kit.rider.kit?.head);}
 const torso=nodes?.get('torso')||kit.hips||B.body;
 const unique=[...new Set([body,torso,...heads,...arms,...legs,...trailing].filter(o=>o&&o!==rig.root))],saved=unique.map(o=>({o,p:o.position.clone(),q:o.quaternion.clone(),s:o.scale.clone()}));let altered=false,disposed=false;
 const anchor=heads[0]||body,mark=new T.Mesh(stars,symbolMat);mark.name='cartoon-hit-symbols';mark.visible=false;mark.castShadow=false;
 let unit=.55,top=(rig.height||1.5)*.85;
 if(anchor.geometry){anchor.geometry.computeBoundingBox();const box=anchor.geometry.boundingBox;unit=G.U.clamp(Math.max(box.max.y-box.min.y,box.max.z-box.min.z)*.70,.30,1.2);top=box.max.y+.16;}
 else if(heads.length){unit=.55;top=.50;}else{anchor.updateWorldMatrix(true,true);const box=new T.Box3().setFromObject(anchor),peak=anchor.worldToLocal(box.max.clone());if(Number.isFinite(peak.y))top=peak.y+.12;}mark.position.set(0,top,0);mark.scale.setScalar(unit);anchor.add(mark);
 const cap=/^(poisonCap|sleepCap|slowCap)$/.test(e?.type)?capFace(body):null;if(cap)rig.cartoonFace=cap;
 const update=rig.update.bind(rig),dispose=rig.dispose?.bind(rig);
 rig.update=function(actor,dt=1/60){
  if(altered){for(const s of saved){s.o.position.copy(s.p);s.o.quaternion.copy(s.q);s.o.scale.copy(s.s);}altered=false;}
  mark.visible=false;if(cap)cap.root.visible=false;update(actor,dt);rig.cartoonReaction=null;const hit=hits.get(actor);
  if(rig._cartoonSuppressed||!hit||actor._frenzyShift||actor.transforming||actor.happy||rig.rescued||actor.rescuePose>.40){if(hit&&(actor.happy||rig.rescued||actor._frenzyShift))hits.delete(actor);return;}
  const tick=G.hitStop>0?0:Math.min(2,Math.max(0,dt*60)),t=hit.age;hit.age+=tick;if(t>38){hits.delete(actor);return;}
  for(const s of saved){s.p.copy(s.o.position);s.q.copy(s.o.quaternion);s.s.copy(s.o.scale);}altered=true;
  const sign=hit.dir*(actor.face||1),envelope=1-C((t-22)/16),weight=(hit.heavy?1:.76)*envelope,braced=hit.armored&&!actor.dead&&!actor.grabbedBy,firm=braced&&!!(actor.atk||actor.pending);
  // Fast compression, long recoil, a springy overshoot, then a clean return.
  const press=t<4?(1-t/4):0,stretch=t>=4&&t<15?Math.sin((t-4)/11*PI):0,wave=t<5?Math.sin((t+1)/6*PI)*.48:Math.sin((t-3)/7.5)*Math.exp(-(t-5)/18);
  const bend=wave*weight*(firm?.40:braced?.68:.95),squash=press*weight*(firm?.18:braced?.26:.32),elongate=stretch*weight*(firm?.10:braced?.18:.24);
  body.scale.x*=1+squash*.75-elongate*.35;body.scale.y*=1-squash+elongate;body.scale.z*=1+squash*.35-elongate*.20;
  body.rotation.z-=sign*bend;body.rotation.x+=bend*(hit.variant-1)*.20;body.position.x-=sign*Math.abs(bend)*(braced?.045:.18);
  if(torso&&torso!==body){torso.rotation.z-=sign*bend*.36;torso.scale.y*=1-press*weight*.10;torso.scale.x*=1+press*weight*.13;}
  for(const [i,head]of heads.entries()){head.rotation.z+=sign*bend*(braced?.95:.62);head.rotation.x+=Math.sin(t*.22+i)*weight*.09;head.scale.x*=1+press*.08;head.scale.y*=1-press*.12;}
  for(const [i,arm]of arms.entries()){const loose=braced?.18:1;arm.rotation.z+=(i%2?1:-1)*(.45+Math.abs(bend)*.5)*weight*loose;arm.rotation.x+=(i%2?1:-1)*bend*.65*loose;}
  for(const [i,leg]of legs.entries())leg.rotation.z+=(i%2?1:-1)*bend*(braced?.14:.55);
  for(const [i,o]of trailing.entries()){o.rotation.z+=Math.sin((t-3)*.22+i)*weight*(braced?.13:.35);o.rotation.x+=Math.sin((t-5)*.20+i)*weight*.17;}
  const airborne=hit.air||actor.y>(G.platforms?.floorAt(actor.x,actor.z,actor.y+.05)??0)+.30;if(airborne&&!braced)body.rotation.z+=sign*Math.sin(C(t/29)*PI)*.85*weight;
  if(rig.face&&rig.faceSets?.hurt)rig.face.geometry=rig.faceSets.hurt;if(kit.faceGroups){kit.faceGroups.normal.visible=false;kit.faceGroups.hurt.visible=true;}
  if(cap){cap.root.visible=true;cap.face.geometry=capArt.faces.squeeze;}
  const dizzy=hit.variant===0||actor.state==='down'||actor.dead;if(cap&&dizzy)cap.face.geometry=capArt.faces.dizzy;
  if(rig._r?.bp?.face){const r=rig._r,key=dizzy?(r.bp.face.dizzy?'dizzy':'x'):'squeeze';if(r.bp.face[key]){r.face.geometry=r.bp.face[key];r.expr=key;}}
  if(n.eyesX&&dizzy){if(n.eyes)n.eyes.visible=false;if(n.eyesSq)n.eyesSq.visible=false;n.eyesX.visible=true;}
  for(const set of kit.fsets||[]){const face=dizzy?(set.D||set.X||set.S):set.S;if(face){if(set.cur)set.cur.visible=false;face.visible=true;set.cur=face;}}
  if(t<26){mark.geometry=dizzy?stars:tears;mark.visible=true;mark.rotation.y=dizzy?t*.16:0;mark.position.y=top+(dizzy?.08:Math.sin(t*.23)*.04);}
  supportHead(rig,actor,B);
  rig.cartoonReaction={age:t,braced,bend,squash,stretch:elongate,expression:dizzy?'dizzy':'squeeze',body,heads,arms,legs,mark};
 };
 rig.dispose=function(){if(disposed)return;disposed=true;mark.removeFromParent();cap?.root.removeFromParent();dispose?.();};return rig;
}
G.bus.on('hit',impact);const build=G.foes.build,tick=G.foes.tick;G.foes.build=function(type,e){return install(build.call(this,type,e),e);};G.foes.tick=function(e){install(e.rig,e);return tick.call(this,e);};
G.cartoonReactions={install,impact};
})();

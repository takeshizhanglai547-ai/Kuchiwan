// Joint choreography follows authored contact/projectile times. It changes
// only display nodes: no hit volumes, AI decisions, roots or attack clocks.
(function(){'use strict';const G=window.G,T=window.THREE,PI=Math.PI,windups=new WeakMap();
const C=v=>G.U.clamp(v,0,1),ease=v=>{v=C(v);return v*v*(3-2*v);},mix=(a,b,t)=>a+(b-a)*t;
const mouthGeo=new T.SphereGeometry(1,12,8),mouthMat=new T.MeshBasicMaterial({color:'#503044'}),chargeGeo=new T.IcosahedronGeometry(1,1);
function sample(e){
 if(!e||e.dead||e.grabbedBy||e._frenzyShift)return null;const m=e.pending?.def||e.atk?.def;if(!m||m.antiAir)return null;
 const events=m.motion?.length?m.motion:[...(m.hits||[]).map(q=>({at:q.at,kind:'hit'})),...(m.proj||[]).map(q=>({at:q.at,kind:'shot'})),...(m.areas||[]).map(q=>({at:q.at,kind:'zone'}))];
 const t=e.atk?.t??0;let at=Math.round(m.len*.32)||8,event={kind:m.pose},best=Infinity,index=0;
 for(const [i,q]of events.entries()){const d=Math.abs(t-q.at)*(t<q.at?1.08:1);if(d<best){best=d;at=q.at;event=q;index=i;}}
 const id=(m.id||'')+' '+(m.name||''),pose=m.pose||'',kind=event.kind;
 const mode=/Cavalry$/.test(e.type)?'shoot':/beam|laser|breath|flame|光線|火炎|ビーム|コーラル/i.test(id)?'energy':kind==='shot'||/shoot|throw|cast/.test(pose)||m.proj?.length?'shoot':
  /slam|hammer|quake|pound|衝撃|ハンマー/.test(id+' '+pose)?'slam':pose==='spin'||/spin|旋|回転/.test(id)?'spin':
  pose==='thrust'||/spear|lance|槍/.test(id)?'thrust':kind==='dash'||pose==='rush'?'rush':kind==='call'?'summon':'slash';
 const times=[...new Set(events.map(q=>q.at))].sort((a,b)=>a-b),j=times.indexOf(at),left=j>0?(times[j-1]+at)/2:null,right=j>=0&&j<times.length-1?(at+times[j+1])/2:at+22;
 const lead=Math.min(5,left==null?5:Math.max(1,(at-left)*.45)),trail=Math.min(3,Math.max(1,(right-at)*.3));
 const delta=t-at,preparation=left==null?1:ease((t-left)/Math.max(1,at-lead-left)),stroke=ease((delta+lead)/(lead+trail));
 const wind=e.pending?ease(1-e.pending.t/(windups.get(e.pending)||m.windup||32)):preparation*(1-stroke);
 const release=e.atk?ease(delta/4):0,returning=e.atk?ease((delta-trail)/Math.max(1,right-at-trail)):0,hit=e.atk?Math.exp(-Math.abs(delta)*.29):0;
 const action=e.pending?0:delta<0?wind:1-returning;
 return {mode,pose,wind,preparation:e.pending?wind:preparation,release,returning,action,hit,delta,index,t,at,lead,trail,move:m,pending:!!e.pending};
}
function install(rig,e){
 if(!rig?.root||rig._enemyChoreography)return rig;rig._enemyChoreography=true;
 if(rig.kit?.rider){install(rig.kit.rider,e);const base=rig.update.bind(rig);rig.update=(actor,dt)=>{base(actor,dt);rig.attackPose=rig.kit.rider.attackPose;};return rig;}
 const kit=rig.kit||{},n=rig.n||{},map=kit.nodes,arms=[],legs=[],heads=[],weapons=[];
 const add=(list,x)=>{if(x&&!list.includes(x))list.push(x);};
 for(const k of ['armL','armR'])add(arms,n[k]||kit[k]);for(const k of ['legL','legR'])add(legs,n[k]||kit[k]);add(heads,n.head||kit.head);add(weapons,n.wpn||kit.sword||kit.staff);
 for(const [key,node]of Object.entries(kit))if(/sword|blade|staff|weapon|cannon/i.test(key)&&node?.isObject3D)add(weapons,node);
 if(map)for(const [key,node]of map){if(/^arm|^claw/.test(key))add(arms,node);else if(/^leg/.test(key))add(legs,node);else if(/^head|^face\d/.test(key))add(heads,node);else if(/weapon|blade|cannon|gun/.test(key))add(weapons,node);}
 const scan=kit.rider?.root||rig.root,useScannedArms=!arms.length,useScannedLegs=!legs.length;
 if(kit.rider){for(const k of ['armL','armR'])add(arms,kit.rider.n?.[k]||kit.rider.kit?.[k]);}
 scan.traverse(o=>{if(o.userData.isOutline)return;const name=o.name||'';
  if(!map&&useScannedArms&&/^arm(?:[FBLR]|-?1)$/.test(name))add(arms,o);
  if(!map&&useScannedLegs&&/^leg(?:[FBLR]|-?1)$/.test(name))add(legs,o);
  if(!heads.length&&/^head$/.test(name))add(heads,o);
  if(!map&&/^(weapon|wpn|blade|cannon)$/.test(name))add(weapons,o);
 });
 // Legacy common foes expose complete limb groups through their builder.
 for(const k of ['armF','armB'])add(arms,rig._r?.B?.[k]);for(const k of ['legF','legB'])add(legs,rig._r?.B?.[k]);
 arms.sort((a,b)=>b.position.z-a.position.z);legs.sort((a,b)=>b.position.z-a.position.z);
 if(map&&arms.length)for(const weapon of weapons)if(weapon.name==='blade'&&weapon.parent===kit.body){const hand=arms[0];weapon.position.sub(hand.position);hand.add(weapon);}
 const armedHands=new Set();for(const arm of arms)for(const weapon of weapons){let p=weapon.parent;while(p){if(p===arm){armedHands.add(arm);break;}p=p.parent;}}
 const body=n.act||kit.hips||kit.body||rig._r?.B?.body||null;
 const unique=[...new Set([body,...arms,...legs,...heads,...weapons].filter(Boolean))];
 const saved=unique.map(node=>({node,p:node.position.clone(),q:node.quaternion.clone(),s:node.scale.clone()}));let altered=false;
 // A true open mouth is separate from the static angry / hurt face sheets.
 const faceParts=[];if(map)rig.root.traverse(o=>{if(['idle','focus','hurt','ko'].includes(o.name))faceParts.push(o);});
 const head=heads[0];let mouth=null,charge=null,lastCharge=null;
 if(map&&head?.geometry){head.geometry.computeBoundingBox();const b=head.geometry.boundingBox,sz=new T.Vector3();b.getSize(sz);mouth=new T.Mesh(mouthGeo,mouthMat);mouth.name='attack-open-mouth';mouth.position.set(b.max.x+.010,(b.min.y+b.max.y)*.5-sz.y*.23,0);mouth.scale.set(.022,Math.max(.028,sz.y*.11),Math.max(.028,sz.z*.10));mouth.visible=false;head.add(mouth);}
 const emitter=weapons.find(w=>/cannon|gun/.test(w.name))||weapons[0]||head;
 if(emitter){charge=new T.Mesh(chargeGeo,new T.MeshBasicMaterial({color:'#ffd18a',transparent:true,opacity:.6,depthWrite:false,blending:T.AdditiveBlending}));charge.name='attack-charge-orb';charge.visible=false;
  if(emitter.geometry){emitter.geometry.computeBoundingBox();const b=emitter.geometry.boundingBox;charge.position.set(b.max.x+.04,(b.min.y+b.max.y)*.5,0);}else charge.position.set(.45,-.05,0);emitter.add(charge);
  const dispose=rig.dispose?.bind(rig);let disposed=false;rig.dispose=()=>{if(disposed)return;disposed=true;charge.material.dispose();dispose?.();};
 }
 const update=rig.update.bind(rig);rig.update=function(actor,dt){
  if(altered){for(const s of saved){s.node.position.copy(s.p);s.node.quaternion.copy(s.q);s.node.scale.copy(s.s);}altered=false;}
  if(mouth)mouth.visible=false;if(charge)charge.visible=false;update(actor,dt);const v=sample(actor);if(!v){rig.attackPose=null;return;}
  for(const s of saved){s.p.copy(s.node.position);s.q.copy(s.node.quaternion);s.s.copy(s.node.scale);}altered=true;
  const w=v.wind,a=v.action,r=v.returning,h=v.hit,cast=['energy','shoot','summon'].includes(v.mode),swing=v.mode==='slash'||v.mode==='thrust',slam=v.mode==='slam';
  const follow=v.pending?0:ease((v.delta+v.lead)/(v.lead+v.trail)),after=follow*(1-r);
  const swingCurve=(ready,finish)=>v.pending?ready*w:v.delta<-v.lead?ready*w:v.delta<v.trail?mix(ready,finish,follow):mix(finish,0,r);
  const stroke=cast?0:swingCurve(1.15,-1.50);
  if(body){
   if(map){const b=saved.find(s=>s.node===body);body.rotation.z=(actor.face||1)*(cast?-.12*w+.08*h:.13*w+.20*after);body.rotation.x=actor._mechaJet?.25*Math.sin(v.t*.08):0;body.rotation.y=(actor.face<0?PI+.42:-.42)+(actor._mechaJet?v.t*.22:0);
    const zSign=Math.sign(b.s.z)||1,s=(Math.abs(b.s.x)+Math.abs(b.s.y)+Math.abs(b.s.z))/3;body.scale.set(s,s,zSign*s);body.position.y=b.p.y*.2-(slam?.09:cast?.025:.045)*after;
   }else body.rotation.y+=(cast?-.10:.22)*w-(swing?.38:.12)*after;
   if(v.mode==='spin'&&!actor._mechaJet)body.rotation.y+=(actor.face||1)*ease(v.t/Math.max(1,v.move.len-1))*PI*2;
  }
  for(const [i,arm]of arms.entries()){
   const front=armedHands.size?armedHands.has(arm):i%2===v.index%2,ready=cast?(v.mode==='summon'?1.7:-1.05)*w:slam?swingCurve(2.35,-1.3):stroke;
   arm.rotation.z=cast?(v.pending?ready:(v.mode==='summon'?1.65:-1.05)*(v.delta<0?v.preparation:1-r)+.15*h):front||slam?ready:.20*w-.38*after;
   arm.rotation.x=(front?1:-1)*(.18*w+.35*after);arm.rotation.y=(front?-1:1)*((swing?.65:.18)*w-(swing?.9:.13)*after);
   if(cast)arm.position.x-=.065*h;
   if(v.mode==='thrust'&&front)arm.position.x+=.22*after;
  }
  for(const [i,leg]of legs.entries()){leg.rotation.z=(i%2?1:-1)*(.22*w-.32*after);leg.rotation.x+=(i%2?1:-1)*.10*after;}
  // Alternate the leading shoulder and plant the opposite foot on contact.
  const side=v.index%2?-1:1,turn=side*(after-w);
  if(body){
   if(v.mode==='rush'){body.rotation.z-=.32*after;body.rotation.x+=.18*w;}
   if(slam){body.rotation.z+=.29*w-.36*after;body.position.y-=.07*h;}
   if(swing||cast)body.rotation.y+=turn*(cast?.23:.41);
  }
  arms.forEach((arm,i)=>{
   const leading=(i+v.index)%2===0;
   if(v.mode==='rush')arm.rotation.z+=leading?1.35*after:-.82*after;
   if(v.mode==='spin')arm.rotation.x+=(i%2?1:-1)*1.16*a;
   if(cast){arm.rotation.z+=leading?.85*w+.42*h:-.5*after;arm.rotation.y+=turn*.30;}
   if(v.mode==='thrust')arm.rotation.z+=leading?.87*h:-.62*h;
  });
  legs.forEach((leg,i)=>{if(v.mode==='rush'||slam||swing)leg.rotation.z+=(i%2?1:-1)*turn*.35;});
  for(const weapon of weapons){
   const handHeld=arms.some(arm=>{let p=weapon.parent;while(p){if(p===arm)return true;p=p.parent;}return false;});
   weapon.rotation.z=handHeld?(cast?-.18*w+.09*h:.15*w-.18*after):cast?-.65*w+.12*h:slam?1.65*w-1.9*after:stroke;
   weapon.rotation.y+=(swing?.22:0)*(w-after);if(cast)weapon.position.x-=.05*h;
  }
  for(const head of heads)head.rotation.z+=(cast?.18*w-.12*h:.08*w-.09*after);
  for(const face of faceParts)face.visible=face.name===(actor.hurtFaceUntil>G.time.tick?'hurt':'focus');
  if(mouth)mouth.visible=!(actor.hurtFaceUntil>G.time.tick)&&cast&&(w>.65||v.delta>=0&&v.delta<16);
  if(charge&&cast){charge.visible=w>.16||v.delta>=0&&v.delta<5;charge.scale.setScalar(.035+.14*w+.10*h);charge.material.opacity=.25+.5*w;
   const fire=/fire|flame|breath|炎|火/.test((v.move.id||'')+' '+(v.move.name||''));charge.material.color.set(fire?'#ffb35b':v.mode==='energy'?'#84e9ff':'#ddb6ff');
   if(v.pending&&lastCharge!==actor.pending){lastCharge=actor.pending;if(v.mode==='energy')G.bus.emit('enemyCharge',{ent:actor,element:fire?'fire':'beam'});}
  }
  const signature=actor.signaturePose;if(signature&&body){
   if(signature.kind==='curl'){body.rotation.set(.12,actor.face<0?PI+.42:-.42,signature.angle);body.scale.multiplyScalar(.72);body.scale.y*=.8;body.scale.x*=.94;const center=new T.Vector3(0,(actor.height||2)*.28,0),rotated=center.clone().applyQuaternion(body.quaternion);body.position.add(center.sub(rotated));for(const arm of arms)arm.rotation.z=1.9;for(const leg of legs)leg.rotation.z=-1.8;}
   else if(signature.kind==='flip')body.rotation.z+=signature.angle;
   else if(signature.kind==='ram'){body.rotation.y=actor.face<0?PI+.42:-.42;body.rotation.z=-.2;}
   else if(signature.kind==='jet'){body.rotation.x=.3*Math.sin(signature.angle);body.rotation.y+=signature.angle;}
   else if(signature.kind==='burrow')body.position.y-=.34;
  }
  rig.attackPose={...v,body,arms,legs,heads,weapons,mouth,signature};
 };
 return rig;
}
G.bus.on('alert',({ent})=>{if(ent?.pending)windups.set(ent.pending,ent.pending.t);});
const build=G.foes.build,tick=G.foes.tick;G.foes.build=function(type,e){return install(build.call(this,type,e),e);};G.foes.tick=function(e){install(e.rig,e);const out=tick.call(this,e);install(e.rig,e);return out;};
G.enemyChoreography={install,sample};
})();

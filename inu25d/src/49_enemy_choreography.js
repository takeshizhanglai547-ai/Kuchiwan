// Joint choreography follows authored contact/projectile times. It changes
// only display nodes: no hit volumes, AI decisions, roots or attack clocks.
(function(){'use strict';const G=window.G,T=window.THREE,PI=Math.PI,windups=new WeakMap();
const C=v=>G.U.clamp(v,0,1),ease=v=>{v=C(v);return v*v*(3-2*v);},mix=(a,b,t)=>a+(b-a)*t;
const mouthGeo=new T.SphereGeometry(1,12,8),mouthMat=new T.MeshBasicMaterial({color:'#503044'}),chargeGeo=new T.IcosahedronGeometry(1,1);
function sample(e){
 if(!e||e.dead||e.grabbedBy||e._frenzyShift)return null;const m=e.pending?.def||e.atk?.def;if(!m||m.antiAir)return null;
 const events=m.motion?.length?m.motion:[...(m.hits||[]).map(q=>({at:q.at,kind:'hit'})),...(m.proj||[]).map(q=>({at:q.at,kind:'shot'})),...(m.areas||[]).map(q=>({at:q.at,kind:'zone'}))];
 const t=e.atk?.t??0;let at=Math.round(m.len*.32)||8,event={kind:m.pose},best=Infinity,index=0;
 for(const [i,q]of events.entries()){const d=Math.abs(t-q.at);if(d<best){best=d;at=q.at;event=q;index=i;}}
 const id=(m.id||'')+' '+(m.name||''),pose=m.pose||'',kind=event.kind;
 const mode=/Cavalry$/.test(e.type)?'shoot':/beam|laser|breath|flame|光線|火炎|ビーム|コーラル/i.test(id)?'energy':kind==='shot'||/shoot|throw|cast/.test(pose)||m.proj?.length?'shoot':
  /slam|hammer|quake|pound|衝撃|ハンマー/.test(id+' '+pose)?'slam':pose==='spin'||/spin|旋|回転/.test(id)?'spin':
  pose==='thrust'||/spear|lance|槍/.test(id)?'thrust':kind==='dash'||pose==='rush'?'rush':kind==='call'?'summon':'slash';
 const times=[...new Set(events.map(q=>q.at))].sort((a,b)=>a-b),j=times.indexOf(at),left=j>0?(times[j-1]+at)/2:null,right=j>=0&&j<times.length-1?(at+times[j+1])/2:Math.min(at+22,m.len||at+22);
 const lead=left==null?Math.min(8,Math.max(1,at)):Math.min(8,Math.max(1,(at-left)*.52)),trail=Math.min(5,Math.max(1,(right-at)*.32));
 const delta=t-at,preparation=left==null?1:ease((t-left)/Math.max(1,at-lead-left)),stroke=ease((delta+lead)/(lead+trail));
 const wind=e.pending?ease(1-e.pending.t/(windups.get(e.pending)||m.windup||32)):preparation*(1-stroke);
 const release=e.atk?ease(delta/4):0,returning=e.atk?ease((delta-trail)/Math.max(1,right-at-trail)):0,hit=e.atk?Math.exp(-Math.abs(delta)*.29):0;
 const action=e.pending?0:delta<0?wind:1-returning;
 // Load, snap, overshoot and settle. The exact authored impact has its own
 // pose. Each pulse resolves before the next windup, even in a fast volley.
 const snap=e.pending?0:ease((delta+lead)/lead);
 const sweep=e.pending?0:ease(delta/trail);
 const power=(e.pending?wind:preparation)*(1-returning);
 const brace=power*(1-snap),contact=power*snap*(1-sweep),follow=power*sweep;
 const stride=e.pending?0:ease((delta+lead+2)/(lead+1))*(1-returning)*preparation;
 const recoil=e.pending?0:Math.sin(PI*C((delta+.5)/(trail+3)))*power;

 return {mode,pose,brace,contact,follow,power,stride,recoil,wind,preparation:e.pending?wind:preparation,release,returning,action,hit,delta,index,t,at,lead,trail,move:m,pending:!!e.pending};
}
function install(rig,e){
 if(!rig?.root||rig._enemyChoreography)return rig;rig._enemyChoreography=true;
 if(rig.kit?.rider){install(rig.kit.rider,e);const base=rig.update.bind(rig);rig.update=(actor,dt)=>{base(actor,dt);rig.attackPose=rig.kit.rider.attackPose;};return rig;}
 const kit=rig.kit||{},n=rig.n||{},map=kit.nodes,arms=[],legs=[],heads=[],weapons=[];
 const add=(list,x)=>{if(x&&!list.includes(x))list.push(x);};
 for(const k of ['armL','armR'])add(arms,n[k]||kit[k]);for(const k of ['legL','legR'])add(legs,n[k]||kit[k]);add(heads,n.head||kit.head||kit.faceG);for(const node of kit.heads||[])add(heads,node);add(weapons,n.wpn||kit.sword||kit.staff);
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
 // A blade mesh inside a sword inherits the wrist. Rotating it separately
 // fractures the hilt on Kuroinu. Keep only the actual weapon pivots.
 for(let i=weapons.length-1;i>=0;i--){
  for(let parent=weapons[i].parent;parent;parent=parent.parent){
   if(weapons.includes(parent)){weapons.splice(i,1);break;}
  }
 }
 const bones=rig._r?.B||{},body=n.act||kit.hips||kit.body||bones.body||null;
 const ears=[],tails=[],wings=[],capes=[];
 for(const [key,node] of [...Object.entries(bones),...Object.entries(kit),...Object.entries(n),...(map||[])]){
  if(!node?.isObject3D||node===rig.root)continue;
  if(/^ear|^antenna/.test(key))add(ears,node);
  else if(/^tail|^fin|^feel/.test(key))add(tails,node);
  else if(/^wing/.test(key))add(wings,node);
  else if(/^cape|^scarf/.test(key))add(capes,node);
 }
 // Some later costumes bind the paws facing forward, whereas the old
 // biped hands hang straight down. Factor the bind angle out of the arc.
 const handOf=new Map(),bindPitch=new Map();
 if(map)for(const arm of arms)if(/^arm/.test(arm.name)&&arm.geometry){
  arm.geometry.computeBoundingBox();
  const mid=arm.geometry.boundingBox.getCenter(new T.Vector3());
  bindPitch.set(arm,Math.atan2(Math.max(0,mid.x),Math.max(.025,-mid.y)));
 }
 for(const weapon of weapons)for(let p=weapon.parent;p;p=p.parent)if(arms.includes(p)){handOf.set(weapon,p);break;}
 const loose=[...ears,...tails,...wings,...capes];
 const unique=[...new Set([body,...arms,...legs,...heads,...weapons,...loose,kit.jaw].filter(Boolean))];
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
 const update=rig.update.bind(rig);
 function savePose(){
  for(const s of saved){s.p.copy(s.node.position);s.q.copy(s.node.quaternion);s.s.copy(s.node.scale);}
  altered=true;
 }
 // Sync steps to travel, rather than to elapsed frames, so the shoulders,
 // ears and feet keep their rhythm when the AI changes its running speed.
 let distance=0,pace=0,px=e?.x,pz=e?.z;
 rig.update=function(actor,dt=1/60){
  if(altered){for(const s of saved){s.node.position.copy(s.p);s.node.quaternion.copy(s.q);s.node.scale.copy(s.s);}altered=false;}
  if(mouth)mouth.visible=false;if(charge)charge.visible=false;
  update(actor,dt);
  const v=sample(actor);
  rig.attackPose=null;
  const travel=Math.min(.32,Math.hypot((actor.x-px)||0,(actor.z-pz)||0));
  px=actor.x;pz=actor.z;
  const walk=travel>.004&&travel<.32;
  if(!G.hitStop){distance+=travel*6.2;pace=mix(pace,walk?1:0,Math.min(.35,dt*14));}
  if(!v){
   if(actor.def?.boss||actor.dead||actor.grabbedBy||actor.atk||actor.pending||actor.intangible||actor._mobArrival||actor.rescuePose||rig.rescued||!body||!['move','idle','walk','run'].includes(actor.state))return;
   savePose();
   const beat=Math.sin(distance),step=pace*Math.abs(beat),breath=Math.sin((actor.animT||0)*.079);
   body.rotation.y+=beat*.14*pace;
   body.rotation.z-=.07*pace;
   body.position.y+=.034*step+.012*breath;
   for(const head of heads){head.rotation.y-=beat*.085*pace;head.rotation.z+=.05*pace+.025*breath;}
   for(let i=0;i<legs.length;i++){
    const side=i%2?-1:1,leg=legs[i];
    leg.position.y+=Math.max(0,side*Math.cos(distance))*.05*pace;
    leg.position.x+=side*beat*.042*pace;
   }
   for(let i=0;i<ears.length;i++)ears[i].rotation.x+=(i%2?1:-1)*(.20*step+.065*breath);
   for(const tail of tails)tail.rotation.y+=.28*beat*pace+.12*breath;
   for(const cape of capes)cape.rotation.z-=.29*pace-.1*step;
   return;
  }
  savePose();
  const {wind:w,brace:B,contact:H,follow:F,power:P,stride:S,recoil:R}=v;
  const cast=['energy','shoot','summon'].includes(v.mode),slam=v.mode==='slam',thrust=v.mode==='thrust',rush=v.mode==='rush',spin=v.mode==='spin';
  const bow=cast&&/bow|arrow|弓|矢/i.test((v.move.name||'')+' '+v.move.id),summon=v.mode==='summon';
  const side=v.index%2?-1:1,dir=map?(actor.face||1):1;
  const weight=actor.def?.boss?1.13:1;
  // The planted foot and hips lead the blow. The shoulders uncoil just
  // before contact and the wrist and cloth continue after contact.
  if(body){
   if(map){
    body.rotation.y=(actor.face<0?PI+.42:-.42)+(actor._mechaJet?v.t*.22:0);
    body.rotation.z=0;body.rotation.x=actor._mechaJet?.25*Math.sin(v.t*.08):0;
   }
   body.position.x+=dir*weight*(-.095*B+(cast?.06:.145)*S-.07*R);
   body.position.y-=weight*((slam?.11:.047)*B+(slam?.094:.026)*R);
   body.rotation.z+=dir*((cast?.08:.13)*B-(rush?.34:slam?.29:cast?.1:.18)*S+.07*R);
   body.rotation.y+=side*(-(cast?.16:.24)*B+(cast?.17:.37)*S+.11*F);
   body.scale.y*=1-.055*B+.05*H-.034*R;
   body.scale.x*=1+.027*B-.023*H+.018*R;
   if(spin&&!actor._mechaJet)body.rotation.y+=(actor.face||1)*ease(v.t/Math.max(1,v.move.len-1))*PI*2;
  }
  for(const [i,arm]of arms.entries()){
   const leading=armedHands.size?armedHands.has(arm):i%2===v.index%2,sign=i%2?-1:1;
   const raised=armedHands.has(arm)||slam;
   let pitch;
   if(spin)pitch=.7*P;
   else if(summon)pitch=2.65*B+1.75*H+1.11*F;
   else if(bow)pitch=leading?1.48*P:1.85*B+.28*H-.47*F;
   else if(cast)pitch=(leading?2.15:1.12)*B+1.54*H+1.12*F;
   else if(rush)pitch=leading?-.98*B+1.61*H+1.34*F:1.12*B-.88*S;
   else if(thrust)pitch=leading?.37*B+1.64*H+1.41*F:1.31*B-.59*S;
   else if(raised)pitch=2.75*B+1.68*H+.68*F;
   else pitch=leading?-1.18*B+1.68*H+1.94*F:1.14*B-.7*H-.61*F;
   arm.rotation.z=arm.rotation.z*(1-P)+pitch-(bindPitch.get(arm)||0)*P;
   arm.rotation.x=arm.rotation.x*(1-P)+sign*(spin?1.35*P:.32*B+.11*H+.25*F);
   arm.rotation.y=arm.rotation.y*(1-P)+sign*(leading?.36*B-.25*F:-.22*B+.27*F);
   if(leading||slam||cast){
    arm.position.x+=(thrust?.23:bow&&!leading?-.19:.14)*H-.054*B-(cast?.09:.03)*R;
    arm.position.y+=.032*B+.025*H;
    if(!raised)arm.scale.y*=1+.15*H;
   }
  }
  for(let i=0;i<legs.length;i++){
   const leg=legs[i],lead=i%2===v.index%2,plant=lead?1:-1;
   leg.rotation.z=mix(leg.rotation.z,0,P)+plant*(.25*B+(thrust?.59:.36)*S);
   leg.position.x+=plant*(.045*B+.075*S);
   leg.position.y+=lead?.092*Math.sin(PI*S)*B:.026*R;
   leg.rotation.x+=plant*.115*P;
  }
  for(const weapon of weapons){
   const hand=handOf.get(weapon);
   // Swords and staves have local +Y tips. Offset the moving shoulder
   // so the leading edge points at the target on the authored hit frame.
   if(hand&&(weapon===kit.sword||weapon===kit.staff||weapon===n.wpn)){
    const world=.48*B-(cast?1.12:1.44)*H-(cast?.87:1.98)*F;
    weapon.rotation.z=weapon.rotation.z*(1-P)+world-hand.rotation.z*P;
    weapon.rotation.y+=.18*B-.18*F;
    }else if(hand&&map){
    const angle=cast?-.15*B+.08*R:.43*B-(slam||thrust?1.31:.95)*H-1.57*F;
    weapon.rotation.z=weapon.rotation.z*(1-P)+angle-hand.rotation.z*P;
    weapon.rotation.y+=.15*B-.18*F;
   }else{
    weapon.rotation.z=weapon.rotation.z*(1-P)+(cast?-.29*B-.04*H+.19*R:.67*B-1.09*H-1.67*F);
    weapon.rotation.y+=cast?.2*R:.34*B-.34*F;
   }
   if(cast)weapon.position.x-=.065*R;
  }
  const effort=!actor.flashT&&!(actor.hurtFaceUntil>G.time.tick);
  for(const [i,head]of heads.entries()){
   head.rotation.y+=side*(.15*B-.16*S);
   head.rotation.z+=cast?.21*B-.09*H+.11*R:-.055*B+.085*S;
   if(heads.length>1)head.position.x+=H*(i===v.index%heads.length?.22:.06);
  }
  if(kit.jaw)kit.jaw.rotation.z+=.18*B-.30*H;
  const drag=.21*B-.49*H+.27*R+.10*F;
  for(let i=0;i<ears.length;i++)ears[i].rotation.x+=(i%2?-1:1)*drag;
  for(const tail of tails){tail.rotation.z+=.47*B-.38*S;tail.rotation.y+=side*drag;}
  for(const cape of capes){cape.rotation.z+=.18*B-.63*S+.22*R;cape.rotation.y+=side*.38*F;}
  for(let i=0;i<wings.length;i++)wings[i].rotation.x+=(i%2?-1:1)*(.48*B-.69*H+.17*F);
  // Replace the facial expression only for the beat of effort. The owning
  // rig restores its regular face on the next tick (including pain / KO).
  const faceKey=!effort?'hurt':P>.16?'focus':'idle';
  for(const face of faceParts)face.visible=face.name===faceKey;
  if(effort&&rig._r?.bp?.face?.squeeze&&H>.7){
   rig._r.face.geometry=rig._r.bp.face.squeeze;rig._r.expr='squeeze';
  }
  if(effort&&(H>.55||B>.78))for(const set of kit.fsets||[]){
   const expr=H>.55?set.O:set.B;
   if(expr&&expr!==set.cur){if(set.cur)set.cur.visible=false;expr.visible=true;set.cur=expr;}
  }
  const h=v.hit;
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

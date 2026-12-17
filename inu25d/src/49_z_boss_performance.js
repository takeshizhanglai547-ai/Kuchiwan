// Extra boss acting is applied to joints after the contact-timed choreography.
// World position, attack timing, super armour and damage remain authoritative.
(function(){'use strict';const G=window.G,PI=Math.PI,reactions=new WeakMap(),serials=new WeakMap();
const clamp=v=>G.U.clamp(v,0,1),ease=v=>{v=clamp(v);return v*v*(3-2*v);};
function hash(s){let h=0;for(const c of s||'')h=(h*31+c.charCodeAt(0))>>>0;return h;}
function profile(e,rig){const s=(rig.shape||'')+' '+e.type;
 if(rig.kit?.sword)return 'duelist';
 if(/reefTurtle|shark/.test(s))return 'swimmer';if(/slime|bioCore|blob/.test(s))return 'elastic';
 if(/arachne|spider|caterpillar|pangolin|stag/.test(s))return 'crawler';
 if(/queenBee|moth|dragon|dogbird|interceptor/.test(s))return 'winged';
 if(/ghost|greyKing|mothership|saucer|hades|bandaged621/.test(s))return 'hover';
 if(/artillery|starEmperor|masamune|mack|lap7Boss7/.test(s))return 'gunner';
 if(/cedarBear|crusher|forgeWarden|mechaEmperor|ieyasu|ujiyasu|yoshihiro|guard8|army|lap7Boss4/.test(s))return 'heavy';
 if(/moonHare|blossomShiro|zeus|snail|watch|nuko|emperor|hideyoshi|shingen|lap7Boss[35]/.test(s))return 'caster';return 'duelist';
}
function install(rig,e){if(!rig?.root||!e?.def?.boss||rig._bossPerformance||rig.rescued)return rig;rig._bossPerformance=true;
 const kit=rig.kit||{},n=rig.n||{},body=n.act||kit.body||kit.hips,arms=[],legs=[],heads=[],wings=[],tails=[],capes=[],weapons=[];
 const add=(a,v)=>{if(v?.isObject3D&&v!==rig.root&&!a.includes(v))a.push(v);};
 for(const k of ['armL','armR'])add(arms,n[k]||kit[k]);for(const k of ['legL','legR'])add(legs,n[k]||kit[k]);
 for(const a of kit.arms||[])add(arms,a);
 add(heads,n.head||kit.head||kit.faceG);for(const k of ['tail','fin','scarf'])add(tails,n[k]||kit[k]);add(capes,n.cape||kit.cape);
 for(const k of ['wingL','wingR'])add(wings,kit[k]);for(const k of ['sword','staff','wpn'])add(weapons,n[k]||kit[k]);
 if(kit.nodes)for(const [key,node]of kit.nodes){if(/^arm|^claw/.test(key))add(arms,node);else if(/^leg/.test(key))add(legs,node);else if(/^head|^face\d/.test(key))add(heads,node);else if(/^wing/.test(key))add(wings,node);else if(/tail|antenna|fin/.test(key))add(tails,node);else if(/blade|cannon|weapon/.test(key))add(weapons,node);}
 if(!heads.length&&kit.yoke)for(const o of kit.yoke.children)if(!o.userData.isOutline)add(heads,o);
 const nodes=[...new Set([body,kit.jaw,...arms,...legs,...heads,...wings,...tails,...capes,...weapons].filter(o=>o&&o!==rig.root))],saved=nodes.map(o=>({o,p:o.position.clone(),q:o.quaternion.clone(),s:o.scale.clone()}));
 const kind=profile(e,rig),seed=hash(e.type),stride=4.9+(seed%7)*.13;let phase=seed*.013,blend=0,age=0,previous={x:e.x,y:e.y,z:e.z},land=0,wasAir=false,altered=false;
 const update=rig.update.bind(rig);rig.update=function(actor,dt=1/60){
  if(altered)for(const s of saved){s.o.position.copy(s.p);s.o.quaternion.copy(s.q);s.o.scale.copy(s.s);}altered=false;
  update(actor,dt);rig.bossPerformance=null;
  if(actor.dead||actor.grabbedBy||actor._frenzyShift||actor.rescuePose){previous={x:actor.x,y:actor.y,z:actor.z};return;}
  for(const s of saved){s.p.copy(s.o.position);s.q.copy(s.o.quaternion);s.s.copy(s.o.scale);}altered=true;
  const tick=Math.min(2,Math.max(0,dt*60));age+=tick;
  const dx=actor.x-previous.x,dz=actor.z-previous.z,travel=Math.min(.5,Math.hypot(dx,dz));previous={x:actor.x,y:actor.y,z:actor.z};
  const moving=actor.state==='move'||actor.state==='walk'||travel>.006;
  blend+=Math.max(-.16,Math.min(.16,(moving?1:0)-blend));
  const direction=Math.abs(dx)>.001?Math.sign(dx)*(actor.face||1):1;phase+=(travel>.001?travel:Math.hypot(actor.vx||0,actor.vz||0))*stride*direction;
  const beat=Math.sin(phase),breathe=Math.sin(age*.055+seed*.02),v=rig.attackPose,active=!!v||!!rig.antiPose;
  const airborne=actor.y>(G.platforms?.floorAt(actor.x,actor.z,actor.y+.05)??G.terrain?.heightAt(actor.x,actor.z)??0)+.15;
  if(wasAir&&!airborne)land=1;wasAir=airborne;land=Math.max(0,land-.10*tick);
  // Deliberate locomotion: planted stepping, heavy weight shifts, crawls and flight.
  if(!active&&!['hurt','down','getup','ko'].includes(actor.state)){
   const lift=kind==='heavy'?.045:kind==='crawler'?.035:.075,armAmp=kind==='heavy'?.23:.40;
   if(body){body.position.y+=Math.abs(beat)*lift*blend+breathe*.012-land*.11;body.rotation.z+=beat*(kind==='heavy'?.055:.028)*blend;
    body.rotation.y+=Math.sin(phase*.5)*.045*blend;
    if(kind==='elastic'){const q=beat*.085*blend+breathe*.025;body.scale.x*=1-q*.45;body.scale.y*=1+q;body.scale.z*=1-q*.45;}
    if(kind==='hover'||kind==='winged'){body.position.y+=Math.sin(age*.10+seed)*.09;body.rotation.x+=Math.sin(age*.075)*.045;}
    if(kind==='swimmer'){body.rotation.y+=Math.sin(phase)*.16*blend;body.rotation.z-=.07*blend;}
   }
   for(const [i,leg]of legs.entries()){const s=Math.sin(phase+(i%2)*PI),crawl=kind==='crawler';leg.rotation.z+=s*(crawl?.62:kind==='heavy'?.34:.54)*blend;leg.rotation.x+=(i%2?1:-1)*Math.abs(s)*.10*blend;leg.position.y+=Math.max(0,s)*(crawl?.075:.095)*blend;}
   for(const [i,arm]of arms.entries()){const s=Math.sin(phase+(i%2?0:PI));arm.rotation.z+=s*armAmp*blend+breathe*.025;
    if(kind==='gunner'){arm.rotation.z-=.30*blend;arm.rotation.y+=(i%2?1:-1)*.14*blend;}if(kind==='crawler')arm.rotation.x+=(i%2?1:-1)*s*.18*blend;
   }
   for(const head of heads){head.rotation.z-=beat*.025*blend;head.rotation.y+=Math.sin(age*.035+seed)*.075*(1-blend);}
  }
  for(const [i,wing]of wings.entries())wing.rotation.x+=(i%2?1:-1)*Math.sin(age*(moving?.25:.14)+i*PI)*.26;
  for(const [i,tail]of tails.entries()){tail.rotation.y+=Math.sin(phase*.85+age*.05+i)*(.10+.11*blend);tail.rotation.z+=breathe*.035;}
  for(const cape of capes)cape.rotation.z+=Math.sin(phase*.7+age*.08)*(.025+.075*blend);
  // Different strokes use the same authored contact/release times as their hit boxes.
  let variant=null;
  if(v&&!actor.signaturePose&&!actor._mechaJet){const w=v.wind,follow=v.pending?0:ease((v.delta+v.lead)/(v.lead+v.trail)),out=1-v.returning,kick=Math.exp(-Math.abs(v.delta)*.33),stroke=follow*out;
   const move=v.move,id=(move.id||'')+' '+(move.name||''),style=(hash(id)+v.index)%3;
   const shoot=v.mode==='shoot'||v.mode==='energy',summon=v.mode==='summon'||/summon|call|召喚/.test(id);
   variant=summon?'summon':shoot?(kind==='gunner'?'recoil':/bow|arrow|弓|矢/.test(id)?'bow':'cast'):v.mode==='slam'?'overhead':v.mode==='thrust'?'lunge':v.mode==='rush'?'charge':['diagonal','backhand','horizontal'][style];
   if(body){body.rotation.y+=(style===1?-.16:.16)*(w-stroke);body.rotation.z+=(actor.face||1)*(variant==='overhead'?.12*w-.20*stroke:shoot?-.045*kick:.035*w-.055*stroke);body.position.y-=variant==='overhead'?.10*w+.06*kick:.025*w;}
   for(const [i,arm]of arms.entries()){
    const front=i%2===v.index%2,sign=i%2?1:-1;
    if(summon){arm.rotation.z+=.38*w-.40*stroke;arm.rotation.y+=sign*(.40*w+.35*stroke);}
    else if(shoot){arm.position.x-=kick*(kind==='gunner'?.13:.07);arm.rotation.x+=sign*.14*kick;if(variant==='bow'&&!front)arm.position.x-=.18*w;}
    else if(variant==='overhead'){arm.rotation.z+=.35*w-.30*stroke;arm.rotation.x+=sign*.18*w;}
    else if(variant==='lunge'){if(front)arm.position.x+=.28*stroke;arm.rotation.y+=sign*.16*w;}
    else if(variant==='horizontal'){arm.rotation.y+=sign*(.40*w-.70*stroke);arm.rotation.x+=.22*stroke;}
    else if(variant==='backhand'){arm.rotation.x-=sign*.30*stroke;arm.rotation.y-=sign*.30*w;}
    else{arm.rotation.x+=sign*(.30*w-.32*stroke);arm.rotation.z+=front?.25*w-.25*stroke:0;}
   }
   for(const [i,leg]of legs.entries()){leg.rotation.z+=(i%2?1:-1)*(variant==='lunge'?.48*stroke:.16*w);leg.position.y+=Math.max(0,Math.sin(phase+i*PI))*.035*blend;}
   if(kind==='swimmer'&&kit.jaw)kit.jaw.rotation.z+=.16*w-.25*kick;
   for(const head of heads)head.rotation.z+=shoot?-.10*kick:.06*w;
  }
  const hit=reactions.get(actor);let reaction=null;
  if(hit){hit.age+=tick;const t=hit.age,env=Math.sin(clamp(t/24)*PI)*(1-ease((t-14)/12));if(t>=26)reactions.delete(actor);
   else{const guarded=active&&actor.def.boss,amount=(guarded?.18:.65)*env,sign=hit.dir*(actor.face||1);reaction=guarded?'grit':kind==='heavy'?'brace':hit.air?'air-stagger':hit.serial%2?'stumble':'reel';
    if(body){body.rotation.z-=sign*amount*.22;body.rotation.y+=sign*amount*.14;body.position.x-=sign*amount*.07;body.position.y-=amount*.035;}
    for(const [i,head]of heads.entries()){head.rotation.z-=sign*env*(guarded?.07:.18);head.rotation.x+=(i%2?1:-1)*amount*.08;}
    for(const [i,arm]of arms.entries())if(!guarded){arm.rotation.z+=amount*(i%2?.65:.35);arm.rotation.x+=(i%2?1:-1)*amount*.22;}
    for(const leg of legs)leg.rotation.z+=amount*.10;
    for(const set of kit.fsets||[]){const face=set.S||set.X;if(face){if(set.cur)set.cur.visible=false;face.visible=true;set.cur=face;}}
   }
  }
  rig.bossPerformance={profile:kind,locomotion:blend,phase,variant,reaction,body,arms,legs,heads,wings,tails};
 };return rig;
}
G.bus.on('hit',d=>{const e=d.target;if(e?.def?.boss&&!e.dead&&!d.blocked&&d.dmg>0){const serial=(serials.get(e)||0)+1;serials.set(e,serial);reactions.set(e,{age:0,dir:d.dir||1,air:e.y>.3,serial});}});
const build=G.foes.build,tick=G.foes.tick;G.foes.build=function(type,e){return install(build.call(this,type,e),e);};G.foes.tick=function(e){install(e.rig,e);return tick.call(this,e);};
G.bossPerformance={install,profile};
})();

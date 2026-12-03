// Display-only articulated counter poses. The enemy itself supplies the attack.
(function(){'use strict';const G=window.G,T=window.THREE,PI=Math.PI;
function sample(e){const move=e.pending?.def||e.atk?.def;if(!move?.antiAir||e.dead||e.grabbedBy)return null;
 const t=e.atk?.t??-1,wind=e.pending?G.U.clamp(1-e.pending.t/(move.windup||24),0,1):t<7?1:0;
 const rise=t>=7?Math.sin(PI*G.U.clamp((t-7)/38,0,1)):0,recoil=t>=0?Math.exp(-Math.abs(t-7)*.38)+Math.exp(-Math.abs(t-18)*.38):0;
 return {style:move.antiMotion||'uppercut',wind,rise,t,recoil,face:e.face||1};
}
function install(rig,e){if(!rig?.root||rig._antiPose)return rig;rig._antiPose=true;
 const rider=rig.kit?.rider,scan=rider?.root||rig.root,arms=[...(rig.kit?.arms||[])],legs=[],weapons=[],heads=[];
 for(const key of ['armL','armR'])if(rig.n?.[key])arms.push(rig.n[key]);for(const key of ['legL','legR'])if(rig.n?.[key])legs.push(rig.n[key]);if(rig.n?.wpn)weapons.push(rig.n.wpn);
 scan.traverse(o=>{if(o.userData.isOutline)return;const n=o.name||'';
  if(/^(arm(?:F|B|L|R|[-]?1)?|claw[-]?1|forearm.*)$/i.test(n))arms.push(o);
  else if(/^(leg(?:F|B|L|R|[-]?1)?|thigh.*)$/i.test(n))legs.push(o);
  else if(/^(weapon|wpn|blade|gun|cannon|hammer)$/i.test(n))weapons.push(o);
  else if(/^(head|face1)$/i.test(n))heads.push(o);
 });
 for(const list of [arms,legs,weapons,heads])list.splice(0,list.length,...new Set(list));
 arms.sort((a,b)=>b.position.z-a.position.z);legs.sort((a,b)=>b.position.z-a.position.z);
 const body=rider?(rider.kit?.body||rider.root.children[0]):rig.n?.hips||rig._r?.B?.body||rig.kit?.body||rig.root.children[0];
 const unique=[...new Set([body,...arms,...legs,...weapons,...heads].filter(Boolean))],saved=unique.map(node=>({node,p:new T.Vector3(),q:new T.Quaternion(),s:new T.Vector3()}));let altered=false;
 const update=rig.update.bind(rig);rig.update=(actor,dt)=>{
  if(altered){for(const {node,p,q,s}of saved){node.position.copy(p);node.quaternion.copy(q);node.scale.copy(s);}altered=false;}
  update(actor,dt);const v=sample(actor);if(!v)return;
  for(const s of saved){s.p.copy(s.node.position);s.q.copy(s.node.quaternion);s.s.copy(s.node.scale);}altered=true;
  const h=Math.min(2.8,rig.height||actor.height||1.5),shot=v.style==='aimUp',spin=v.style==='spellRise'||v.style==='jetRise',kick=v.style==='risingKick',claw=v.style==='clawLeap';
  if(body){body.position.y-=h*(shot?.035:.11)*v.wind;body.position.x-=v.face*(shot?.085*v.recoil:.025*v.wind);
   body.rotation.z+=v.face*(.24*v.wind-(claw?.48:.24)*v.rise);body.rotation.y+=spin?v.rise*1.7:v.face*(.28*v.rise-.18*v.wind);}
  for(const [i,arm]of arms.entries()){const front=i%2===0;
   arm.rotation.z=shot?-.96-.22*v.wind+.17*v.recoil:front?.78*v.wind-(claw?1.20:2.65)*v.rise:-.38*v.wind+.50*v.rise;
   arm.rotation.x+=(front?1:-1)*(.23*v.wind+.30*v.rise);if(front&&!shot)arm.position.y+=h*.22*v.rise;
  }
  for(const [i,leg]of legs.entries()){const front=i%2===0;leg.rotation.z=(front?-.65:.65)*v.wind+(front?(kick?-1.85:-.58):1.18)*v.rise;}
  for(const weapon of weapons){weapon.rotation.z=shot?-.78+.14*v.recoil:.55*v.wind-(v.style==='hammerRise'?2.25:1.75)*v.rise;weapon.position.y+=shot?.03:h*.11*v.rise;}
  for(const head of heads)head.rotation.z-=shot?.12:.14*v.rise;
  rig.antiPose={style:v.style,body,arms,legs,weapons,heads,phase:v.t<0?'crouch':v.t<7?'plant':v.t<30?'rise':'land'};
 };
 return rig;
}
const build=G.foes.build;G.foes.build=function(type,e){return install(build.call(this,type,e),e);};G.antiAirMotion={install,sample};
})();

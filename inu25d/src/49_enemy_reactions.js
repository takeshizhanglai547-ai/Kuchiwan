// Display-only wince survives super armour, without cancelling the attack.
(function(){'use strict';const G=window.G;
G.bus.on('hit',d=>{const e=d.target;if(e?.team===1&&!e.dead&&!d.blocked&&d.dmg>0)e.hurtFaceUntil=G.time.tick+18;});
function install(rig){if(!rig||rig.rescued||rig._hurtFaceInstalled)return;rig._hurtFaceInstalled=true;const update=rig.update.bind(rig),faces=[];rig.root.traverse(o=>{if(['idle','focus','hurt','ko'].includes(o.name))faces.push(o);});
 rig.update=function(e,dt){update(e,dt);const pain=!e.dead&&(e.hurtFaceUntil>G.time.tick||e.state==='hurt'||e.state==='down');rig.hurtFace=!!pain;
  if(pain){for(const o of faces)o.visible=o.name==='hurt';const r=rig._r;if(r?.bp?.face?.squeeze){r.face.geometry=r.bp.face.squeeze;r.expr='squeeze';}
   const n=rig.n;if(n){if(n.eyes)n.eyes.visible=false;if(n.eyesSq)n.eyesSq.visible=true;if(n.eyesX)n.eyesX.visible=false;if(n.eyesHappy)n.eyesHappy.visible=false;}
  }
  if(e.dead&&(e.deadT||0)>3)G.look.setFlash?.(rig.root,0);
 };
}
const build=G.foes.build,tick=G.foes.tick;G.foes.build=function(...a){const rig=build.apply(this,a);install(rig);return rig;};G.foes.tick=function(e){install(e.rig);return tick.call(this,e);};G.enemyReactions={install};
})();

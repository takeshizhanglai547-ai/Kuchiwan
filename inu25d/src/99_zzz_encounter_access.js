// Keep living opponents visible and reachable. Recovery preserves HP; a fight
// still requires defeating every real opponent and draining its spawn queue.
(function(){'use strict';const G=window.G,born=new WeakMap(),away=new WeakMap(),gravity=new WeakMap(),orphanHide=new WeakMap(),underground=new WeakMap();
function observe(rig){if(!rig||rig._accessObserved)return rig;rig._accessObserved=true;rig._accessAlpha=1;
 const materials=new Set();rig.root.traverse(o=>{if(o.isMesh&&!o.userData.isOutline&&o.geometry?.getAttribute('color'))for(const m of Array.isArray(o.material)?o.material:[o.material])if(m?.isMeshStandardMaterial)materials.add(m);});rig._accessMaterials=[...materials].map(m=>({m,opacity:m.opacity,transparent:m.transparent,shown:m.visible}));
 // Remember an initially visible body, not expression sheets or optional FX.
 // Restoring only root.visible misses a hidden mesh or its inner body group.
 let body=null;rig.root.traverseVisible(o=>{if(o.isMesh&&!o.userData.isOutline&&materials.has(o.material)&&(!body||o.geometry.getAttribute('position').count>body.geometry.getAttribute('position').count))body=o;});
 rig._accessBody=body;
 // Snapshot the structural chain before an entrance, hit or fade can hide it.
 // Expression sheets, particles and optional attachments remain animation-owned.
 rig._accessChain=[];
 for(let o=body;o;o=o.parent){
  rig._accessChain.push({o,scale:o.scale.clone()});
  if(o===rig.root)break;
 }
 const alpha=rig.setAlpha?.bind(rig);rig.setAlpha=function(a){rig._accessAlpha=a;return alpha?.(a);};
 const update=rig.update?.bind(rig);if(update)rig.update=function(e,...args){const out=update(e,...args);if(e.team===1&&!e.dead&&!e.removed&&!e.rig?.rescued)visible(e);return out;};return rig;}
const build=G.foes.build;G.foes.build=function(...args){return observe(build.apply(this,args));};
G.bus.on('foeSpawn',({ent})=>{born.set(ent,G.time.tick);gravity.set(ent,ent.gravScale);});
function hidden(e){return e.intangible||e.burrowed||e._mobArrival||e._frenzyShift||e.transforming||e._phaseEventHold;}
function solidFloor(e){const ground=G.terrain?.heightAt(e.x,e.z)??0;let y=G.crossings?.groundAt(e.x,e.z,ground)??ground;
 for(const p of G.platforms?.current?.platforms||[])if(p.solid&&!p.off&&Math.abs(e.x-p.x)<p.w/2&&Math.abs(e.z-p.z)<p.d/2)y=Math.max(y,p.y);return y;
}
function visible(e){const r=observe(e.rig);if(!r||hidden(e))return;const lostMaterial=r._accessMaterials.some(s=>s.opacity>=.95&&(!(s.m.opacity>=.95)||s.shown&&s.m.visible===false));
 if(r._accessAlpha!==1||r.root.visible===false||lostMaterial){r.setAlpha?.(1);r.root.visible=true;for(const s of r._accessMaterials){s.m.opacity=s.opacity;if(s.shown&&s.opacity>=.95)s.m.visible=true;if(s.m.transparent!==s.transparent){s.m.transparent=s.transparent;s.m.needsUpdate=true;}}}
 for(const {o,scale} of r._accessChain){
  o.visible=true;
  for(const axis of ['x','y','z'])if(!Number.isFinite(o.scale[axis])||Math.abs(o.scale[axis])<.001)o.scale[axis]=scale[axis]||1;
 }
 if(!r.root.parent&&G.scene&&G.world.ents.includes(e))G.scene.add(r.root);
 if(r._arrivalPivot){
  r._arrivalPivot.visible=true;r._arrivalPivot.position.y=0;
  r._arrivalPivot.scale.setScalar(1);
 }
}
function restore(e,bounds,reason){const hp=e.hp;G.enemyArrivals?.end(e);G.published?.releaseFoe?.(e);
 if(e.ignoreForClear)bounds={...bounds,xmin:0,xmax:G.stage.info?.length??Math.max(bounds.xmax,e.x+e.radius+1)};
 e.intangible=e.burrowed=false;e.shadowAlpha=null;e.noClamp=false;e.entered=true;e.entrance='ready';e.gravScale=gravity.get(e)??1;e.vx=e.vy=e.vz=0;e.inv=18;e.cool=Math.max(24,e.cool||0);
 e.x=G.U.clamp(e.x,bounds.xmin+e.radius+.12,bounds.xmax-e.radius-.12);e.z=G.U.clamp(e.z,G.cfg.ZMIN+.15,G.cfg.ZMAX-.15);
 let floor=G.platforms?.floorAt(e.x,e.z,Infinity)??0;
 if(floor<0&&G.crossings?.pitAt(e.x,e.z)){const ps=(G.platforms?.current?.platforms||[]).filter(p=>!p.off&&p.x>=bounds.xmin&&p.x<=bounds.xmax).sort((a,b)=>Math.hypot(a.x-e.x,a.z-e.z)-Math.hypot(b.x-e.x,b.z-e.z));if(ps[0]){e.x=ps[0].x;e.z=ps[0].z;floor=ps[0].y;}else{e.x=G.player.x;e.z=G.player.z;floor=G.platforms?.floorAt(e.x,e.z,Infinity)??0;}}
 e.y=floor;e.px=e.x;e.py=e.y;e.pz=e.z;e.onGround=true;e.hp=hp;visible(e);away.delete(e);underground.delete(e);orphanHide.delete(e);born.set(e,G.time.tick);
 G.fx?.burst?.('poof',e.x,e.y+.5,e.z,{count:5,scale:.65});G.bus.emit('foeAccessRecovered',{ent:e,reason});
}
function tick(ents,bounds){if(!bounds||G._arena||G.paused||G.story?.blocked)return;
 for(const e of ents){if(e.team!==1||e.dead||e.removed||e.removeMe||e.hp<=0||!e.rig)continue;
  const birth=born.get(e)??G.time.tick;if(!born.has(e))born.set(e,birth);
  // Do not expose legitimate burrowing, delivery or boss transformations.
  if(e._mobArrival){if(G.time.tick-birth>180)restore(e,bounds,'unfinished-arrival');continue;}
  // A cancelled burrow can stop its own underT counter permanently.
  if(e.burrowed&&!e._frenzyShift&&!e.transforming){
   const ticks=(underground.get(e)||0)+1;underground.set(e,ticks);
   if(ticks>300||(e.underT||0)>300)restore(e,bounds,'unfinished-burrow');
   continue;
  }else underground.delete(e);
  if(e.intangible&&!e._arrival&&!e._frenzyShift&&!e.transforming&&!e._phaseEventHold&&!e.waitForPair&&!e._airDelivery&&e._carrierExit==null){const n=(orphanHide.get(e)||0)+1;orphanHide.set(e,n);if(n>((e.atk||e.pending||e.state==='spawn')?300:120))restore(e,bounds,'unowned-hidden-state');continue;}else orphanHide.delete(e);
  if(hidden(e)||e.grabbedBy||e._airDelivery||e._carrierExit!=null)continue;
  visible(e);
  const solid=solidFloor(e);if(solid<0&&e.y<-.8&&G.crossings?.pitAt(e.x,e.z)){restore(e,bounds,'fallen-off-route');continue;}if(e.y<solid-.08){restore(e,bounds,'inside-solid-ground');continue;}
  // Helpers beyond the camera (e.g. the next hill's sentry) are intentional;
  // repair their bodies/support without bringing them into another arena.
  if(e.ignoreForClear)continue;
  const outside=e.x<bounds.xmin-e.radius||e.x>bounds.xmax+e.radius;
  const inaccessible=outside&&!e.pending&&!e.atk&&!e.signaturePose&&!e._mechaJet;
  if(inaccessible){const n=(away.get(e)||0)+1;away.set(e,n);if(n>180)restore(e,bounds,'unreachable-entry');}else away.delete(e);
 }
}
G.encounterAccess={tick,visible,restore,solidFloor};
})();

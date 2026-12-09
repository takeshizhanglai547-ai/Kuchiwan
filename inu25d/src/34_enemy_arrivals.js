// Visible ground emergence, air delivery and front/back entries. Ordinary
// wave accounting still owns each passenger; carriers leave without blocking.
(function(){'use strict';const G=window.G,T=window.THREE,F=G.foes,live=new Set(),moundGeo=new T.SphereGeometry(.62,12,8),crackGeo=new T.TorusGeometry(.46,.035,5,16);let serial=0;
function choose(type){const def=F.types[type];if(def?.boss||def?.cavalry)return 'walk';if(/ari|ant|beetle|caterpillar|spore|Spore/.test(type))return 'burrow';if(def?.flightAI||/flyer|bee|moth|saucer|Wing|balloon|vampire/i.test(type))return serial++%2?'back':'drop';return ['carry','front','back','walk'][serial++%4];}
function pivot(rig){if(rig._arrivalPivot)return rig._arrivalPivot;const p=new T.Group();p.name='arrival-body-offset';for(const child of [...rig.root.children])p.add(child);rig.root.add(p);rig._arrivalPivot=p;return p;}
function mound(e){const root=new T.Group(),material=new T.MeshStandardMaterial({color:'#9e896f',roughness:1,transparent:true}),dirt=new T.Mesh(moundGeo,material),crack=new T.Mesh(crackGeo,material);dirt.scale.set(1.1,.23,1);crack.rotation.x=Math.PI/2;crack.position.y=.045;root.add(dirt,crack);root.position.set(e.x,e.y+.02,e.z);root.name='burrow-warning';G.scene.add(root);return {root,material};}
function end(e){const s=e._mobArrival;if(!s)return;if(s.mound){s.mound.root.removeFromParent();s.mound.material.dispose();}s.pivot.position.y=0;e.gravScale=s.grav;e.noClamp=s.noClamp;e.intangible=false;e.rig.setAlpha?.(1);e.entered=true;e.inv=Math.max(e.inv||0,8);e.cool=Math.max(e.cool||0,22);e.state=e.dead?'ko':'idle';G.setAnim(e,e.dead?'ko':'idle');delete e._mobArrival;live.delete(e);}
function release(e){const s=e._mobArrival;if(!s)return;const carrier=s.carrier;end(e);e.entrance='drop';e.state='spawn';e.onGround=false;e.hittableSpawn=true;e.vy=-.03;if(carrier&&!carrier.dead&&!carrier.removed){carrier._airDelivery=null;carrier._carrierExit=0;}}
function start(e,kind){const s=e._mobArrival={kind,age:0,grav:e.gravScale,noClamp:e.noClamp,home:{x:e.x,z:e.z,y:e.y},pivot:pivot(e.rig)};e.intangible=true;e.inv=0;e.vx=e.vy=e.vz=0;e.gravScale=0;e.noClamp=true;e.entered=false;e.rig.setAlpha?.(1);live.add(e);
 if(kind==='burrow'){s.mound=mound(e);s.pivot.position.y=-e.height;}
 else if(kind==='front'||kind==='back'){s.fromZ=kind==='front'?G.cfg.ZMAX+2.4:G.cfg.ZMIN-2.4;e.z=s.fromZ;G.setAnim(e,'run');}
 else if(kind==='carry'){const carrier=F.spawn('flyer',e.x-e.face*3,e.z,{entrance:'ready',airCarrier:true});s.carrier=carrier;if(carrier){carrier._airDelivery=e;carrier.ignoreForClear=true;carrier.gravScale=0;carrier.noClamp=true;carrier.y=Math.max(4.6,s.home.y+e.height+2.2);s.flightY=carrier.y;carrier.onGround=false;carrier.state='airDelivery';carrier.entered=true;carrier.inv=0;carrier.intangible=false;e.y=carrier.y-e.height-.08;G.setAnim(carrier,'run');}else release(e);}
}
const spawn=F.spawn,tick=F.tick;F.spawn=function(type,x,z,opts){const e=spawn.call(this,type,x,z,opts);if(e&&!e.def.boss&&!opts?.airCarrier&&['carry','front','back','burrow'].includes(opts?.entrance))start(e,opts.entrance);return e;};
F.tick=function(e){if(e._airDelivery){const passenger=e._airDelivery;if(passenger.dead||passenger.removed||!passenger._mobArrival){e._airDelivery=null;e._carrierExit=0;}else{e.vx=e.vy=e.vz=0;return;}}
 if(e._carrierExit!=null&&!e.dead){e._carrierExit++;e.x+=e.face*.045;e.y+=.045;e.vx=e.vy=e.vz=0;if(e._carrierExit>65)G.world.remove(e);return;}
 const s=e._mobArrival;if(!s)return tick.call(this,e);if(e.dead){end(e);return tick.call(this,e);}s.age++;e.stateT++;e.vx=e.vy=e.vz=0;
 if(s.kind==='burrow'){const u=G.U.clamp((s.age-16)/34,0,1);s.pivot.position.y=-e.height*(1-u);s.mound.material.opacity=1-u*.85;s.mound.root.scale.setScalar(1+Math.sin(s.age*.36)*.04);if(s.age%10===0)G.fx?.burst?.('dust',e.x,.06,e.z,{count:3,scale:.5});if(s.age>=50)end(e);}
 else if(s.kind==='front'||s.kind==='back'){const u=G.U.clamp(s.age/48,0,1);e.z=G.U.lerp(s.fromZ,s.home.z,u);if(s.age>=48)end(e);}
 else if(s.kind==='carry'){const c=s.carrier;if(!c||c.dead||c.removed){release(e);return;}const u=G.U.clamp(s.age/52,0,1);c.x=G.U.lerp(s.home.x-e.face*3,s.home.x,u);c.z=s.home.z;c.y=G.U.lerp(s.flightY,s.home.y+e.height+.50,u);e.x=c.x;e.z=c.z;e.y=c.y-e.height-.08;e.onGround=false;if(s.age>=52)release(e);}
};
G.bus.on('scene',()=>{for(const e of [...live]){const c=e._mobArrival?.carrier;end(e);if(c&&!c.dead&&!c.removed)G.world.remove(c);}});
G.enemyArrivals={choose,start,end,live};
})();

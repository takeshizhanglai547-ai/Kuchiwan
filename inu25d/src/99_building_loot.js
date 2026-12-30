// Structure rewards use the normal pickup gate, magnet, co-op ownership and
// clear-time wallet credit. Combat never switches weapons during a throw.
(function(){
'use strict';
const G=window.G,T=window.THREE,opened=new Set();
const WEAPON='hiddenWeapon';
const stageIndex=()=>G.game.stageIndex??G.stage.index??0;
function reset(){opened.clear();}
G.bus.on('stageStart',reset);
G.bus.on('scene',reset);

function relicRig(){
 const b=G.look.builder(),g=G.look.geo,root=new T.Group();
 // Sun disc, sapphire blade, polished gold quillons and a ruby in the hilt.
 b.add(g.cylinder(.35,.35,.044,20),'#815030',[0,0,-.08],[Math.PI/2,0,0]);
 b.add(g.cylinder(.315,.315,.044,20),'#3b477f',[0,0,-.06],[Math.PI/2,0,0]);
 b.add(g.torus(.326,.036,6,24),'#ffc457',[0,0,-.035]);
 b.add(g.torus(.265,.009,5,22),'#ffef99',[0,0,-.029]);
 b.add(g.cone(.119,.57,4),'#91e5ff',[0,.169,.047]);
 b.add(g.cone(.045,.54,4),'#f7ffff',[0,.16,.121]);
 b.add(g.cylinder(.046,.046,.22,8),'#ad3a42',[0,-.22,.06]);
 b.add(g.rbox(.39,.059,.11,.026,2),'#faae42',[0,-.12,.09]);
 for(const i of [-1,1]){
  b.add(g.sphere(.049,8,6),'#ffe68f',[i*.173,-.095,.09]);
  b.add(g.star(.062,.32,.013,4),'#fff1a0',[i*.21,.12,.023]);
 }
 b.add(g.sphere(.083,10,7),'#ffed92',[0,-.12,.115]);
 b.add(g.sphere(.055,8,6),'#ff5066',[0,-.12,.163]);
 b.add(g.sphere(.068,9,6),'#ffd96a',[0,-.34,.059]);
 const badge=b.mesh({rough:.37,metal:.15,outline:.011,castShadow:false});
 badge.rotation.z=-.59;root.add(badge);root.name='building-weapon';
 return {root,height:.88,radius:.32,update(){
  const t=G.time.tick;
  badge.position.y=.47+.07*Math.sin(.1*t);
  badge.rotation.y=.38*Math.sin(.067*t);badge.rotation.z=-.59+.07*Math.cos(.087*t);
 },dispose(){badge.geometry.dispose();}};
}

// Aim at a landing point inside the current fight. A ledge or gorge immediately
// beside the wall cannot swallow the drop. Keep the requested floor layer.
function landing(x,y,z,dir,reach,lane){
 const a=G.stage.bounds?.()||{xmin:0,xmax:Infinity},clamp=G.U.clamp;
 for(const f of [1,.55,0]){
  const u=clamp(x-dir*reach*f,a.xmin+.34,a.xmax-.34);
  const v=clamp(z+lane*f,G.cfg.ZMIN+.14,G.cfg.ZMAX-.14);
  const h=G.platforms?.floorAt(u,v,y+.24)??G.terrain?.heightAt(u,v)??y;
  if(G.crossings?.pitAt(u,v)||Math.abs(h-y)>1.0)continue;
  if(G.platforms?.current?.platforms?.some(p=>p.solid&&!p.off&&p.y>h+.1&&Math.abs(u-p.x)<p.w*.5+.26&&Math.abs(v-p.z)<p.d*.5+.26))continue;
  return {x:u,y:h,z:v};
 }
 return {x,y,z};
}
function launch(site,kind,reach,lane,delay){
 const {x,y,z,dir,originX=x,originY=y+.76,originZ=z}=site;
 const dest=landing(x,y,z,dir,reach,lane),life=kind===WEAPON?3600:1200;
 const e=kind===WEAPON?G.world.add(G.makeEnt({kind:'pickup',type:kind,team:3,...dest,
  radius:.25,height:.8,rig:relicRig(),shadowAlpha:.32,life,delay})):
  G.pickups.spawn(kind,dest.x,dest.z,{y:dest.y,burst:false,life,delay});
 // Render the arc relative to its safe destination. Physics controls the
 // landing point even if a second strike reshapes the ground mid-flight.
 e.y=e.py=dest.y;
 const rig=e.rig,update=rig.update,arc=new T.Group();
 arc.add(...rig.root.children.slice());rig.root.add(arc);
 if(e.shadow)e.shadow.visible=false;
 rig.update=function(ent,dt){
  update.call(rig,ent,dt);
  const u=1-ent.delay/delay,v=1-u;
  arc.position.set((originX-ent.x)*v,(originY-ent.y)*v+4*u*v*(kind===WEAPON?1.41:.75+reach*.18),(originZ-ent.z)*v);
  if(!ent.delay){
   if(e.shadow)e.shadow.visible=true;
   rig.update=update;
   if(kind===WEAPON)G.fx?.burst?.('sparkle',ent.x,ent.y+.46,ent.z,{count:9,color:'#ffd962'});
  }
 };
 rig.update(e,0);
 return e;
}
function drop(site){
 const {id,x,y,z,dir,stage}=site;
 if(id==null||opened.has(id)||G._arena||G.sceneName!=='play'||stage!==stageIndex()||
    !Number.isFinite(x+y+z)||Math.abs(dir)!==1)return [];
 const n=opened.size;
 opened.add(id);
 const rewards=[
  launch(site,'coin',.43,-.24,22),
  launch(site,'coin',1.03,.30,26)
 ];
 if(n%2===0)rewards.push(launch(site,'bone',1.61,-.18,28));
 if(n===0){
  const fresh=G.camp?.players().some(p=>G.camp.ruinAvailable(p,stage));
  rewards.push(launch(site,fresh?WEAPON:'gem',2.22,.12,33));
 }
 return rewards;
}
G.bus.on('pickup',({kind,ent})=>{
 if(kind!==WEAPON)return;
 const stage=stageIndex();
 const p=G.camp.ruinAvailable(ent,stage)?ent:G.camp.players().find(h=>!h.dead&&G.camp.ruinAvailable(h,stage));
 const msg=p&&G.camp.cache(p,stage,'building');
 if(msg)G.audio?.sfx?.('levelup',{vol:.65});
 const seat=G.coop?.enabled&&p?'P'+((p.coopSlot||0)+1)+'　':'';
 G.bus.emit('controlHint',{text:msg?seat+'隠し武器　'+msg:'宝箱を保存できなかったよ。次の挑戦でまた探してね'});
});
G.buildingLoot={drop};
})();

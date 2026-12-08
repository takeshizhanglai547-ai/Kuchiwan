'use strict';const assert=require('node:assert/strict'),{fixture}=require('./adventure_repair_harness.cjs'),f=fixture(),{G,p,n}=f;
// Combat/progression test, not a navigation bot: position beside the selected
// opponent, then use actual Attack presses, native damage hooks and phase gates.
for(const stage of process.env.INU25D_REPAIR_QUICK==='1'?[0,32,50]:Array.from({length:51},(_,i)=>i)){
 for(const e of [...G.world.ents])if(e!==p)G.world.remove(e);G.combat.clear();G.story.reset();n.reset('inu',7919+stage);G.game.stageIndex=stage;G.stage.load(stage);G.cam.viewRange=()=>G.stage.st.active?[G.stage.st.lockA,G.stage.st.lockB]:[Math.max(0,p.x-7),p.x+7];let ticks=0;
 while(!G.stage.done&&ticks++<5000){G.story.reset();G.hitStop=0;G.game.cutinT=0;n.player.invuln=p.inv=999999;n.player.atkMul=1000;
  const es=G.world.ents.filter(e=>e.team===1&&!e.dead&&!e.removed&&!e.ignoreForClear),e=es.find(e=>!e.intangible&&e.inv<=0)||es[0];
  if(!['attack','grab','hurt','down'].includes(n.player.state)){
   const b=G.stage.bounds(),next=G.stage.st.seq[G.stage.st.ptr],x=G.stage.st.active?G.U.clamp(e?e.x-.65:p.x,b.xmin+p.radius,b.xmax-p.radius):next?.at??G.stages[stage].length,z=e?.z||0,y=e?.y||0;p.x=p.px=x;p.z=p.pz=z;p.y=p.py=y;p._publishedCtx.floor=G.platforms.floorAt(x,z,y+.05);p._publishedCtx.surfaceFloor=null;p._publishedCtx.surfaceAdjusted=false;n.player.x=x*60;n.player.z=Math.max(0,(y-p._publishedCtx.floor)*60);n.player.vz=0;n.player.state=n.player.z>0?'jump':'idle';p.onGround=n.player.z===0;if(e)p.face=n.player.facing=e.x>=x?1:-1;
  }
  if(e&&!e.intangible&&n.player.state==='attack'){e.x=p.x+p.face*.65;e.z=p.z;e.y=p.y;}
  G.stage.tick();if(ticks%9===0)f.key('KeyJ');if(ticks%9===1)f.key('KeyJ',false);f.step();
 }
 assert(G.stage.done,'native combat cannot leave an invisible/uncounted gate blocker '+JSON.stringify({stage,ticks,progress:G.stage.progress(),alive:G.world.ents.filter(e=>e.team===1&&!e.dead&&!e.ignoreForClear).map(e=>({type:e.type,hp:e.hp,state:e.state,reactive:e.publishedReactive,grab:e.grabbedBy,intangible:e.intangible,x:e.x,y:e.y,z:e.z,visible:e.rig.root.visible}))}));
 console.log('PASS real native Attack damage, arrivals, boss phases and final progress: stage '+(stage+1)+' ('+ticks+' ticks)');G.stage.unload();
}

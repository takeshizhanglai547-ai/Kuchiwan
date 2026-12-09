'use strict';const assert=require('node:assert/strict'),{fixture,place,step}=require('./encounter_access_harness.cjs'),quick=process.env.INU25D_ACCESS_QUICK==='1';
// Test the real scene and queues without moving ANY enemy or striking a hidden
// opponent. Only the hero is placed at each event; this is not a navigation bot.
for(const width of quick?[7.2]:[7.2,15]){const f=fixture('inu',0,width),{G}=f;let recoveries=0;G.bus.on('foeAccessRecovered',()=>recoveries++);
 for(const stage of quick?[0,3,7,9,14,32,46,50]:Array.from({length:51},(_,i)=>i)){
  G.debug.play('inu',stage,'hard');f.p=G.player;f.n=G.published.native(G.player);G.story.reset();let elapsed=0,events=0;
  while(!G.stage.done&&events++<12){const ev=G.stage.st.seq[G.stage.st.ptr];assert(ev,'remaining event exists');place(f,ev.at);let began=false,ticks=0;
   while(ticks++<1600){step(f);elapsed++;began||=!!G.stage.st.active;
    const b=G.stage.bounds();for(const e of [...G.world.ents]){if(e.team!==1||e.dead||e.ignoreForClear||e.intangible||e.inv>0||e.entered===false||!e.rig?.root.visible||e.rig._accessAlpha<.9||e.x<b.xmin||e.x>b.xmax||e.y<G.encounterAccess.solidFloor(e)-.05)continue;G.combat.damage(e,999999,{src:f.p,power:3});}
    if(began&&!G.stage.st.active)break;
   }
   assert(ticks<1600,'visible-opponent-only completion '+JSON.stringify({stage,width,event:ev.kind,progress:G.stage.progress(),alive:G.world.ents.filter(e=>e.team===1&&!e.dead&&!e.ignoreForClear).map(e=>({type:e.type,x:e.x,y:e.y,z:e.z,hp:e.hp,state:e.state,entered:e.entered,intangible:e.intangible,alpha:e.rig?._accessAlpha,arrival:e._mobArrival?.kind,reactive:e.publishedReactive}))}));
  }
  assert(G.stage.done);assert.equal(G.foesAlive(),0,'all real opponents were defeated, not bypassed');console.log('PASS real scene, '+width+'u view, stage '+(stage+1)+': queued entry, visible/support-safe foes, actual damage, phases and clear ('+elapsed+' ticks)');
 }
 console.log('Observed recoveries at '+width+'u: '+recoveries);
}

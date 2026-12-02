'use strict';const {setup}=require('./snail_campaign_harness.cjs'),{readModule}=require('./input_cpu.cjs'),vm=require('node:vm'),assert=require('node:assert/strict');
const f=setup(),{G,p,n,step}=f;vm.runInContext(readModule('47_cavalry.js'),f.env.c);const spawn=G.foes.spawn;let vehicles=[];
G.foes.spawn=function(...args){const e=spawn.apply(this,args);if(e?.def.cavalry)vehicles.push(e.type);return e;};
for(const index of G.cavalry.stages){G.world.clear();G.world.add(p);G.combat.clear();G.story.reset();G.game.stageIndex=index;G.stage.load(index);vehicles=[];let ticks=0;
 while(!G.stage.done&&ticks++<2600){p.x=G.stages[index].length;n.player.x=p.x*60;p.inv=n.player.invuln=999999;G.stage.tick();for(const e of [...G.world.ents])if(e.team===1){if(e.dead)G.world.remove(e);else if(!e.intangible&&e.inv<=0)G.combat.damage(e,999999,{src:p,projectile:{}});}step();}
 assert(G.stage.done,'stage '+index+' finishes');assert.deepEqual(vehicles,[G.stages[index].lap===6?'mechaCavalry':'warCavalry'],'one real cavalry spawn');assert.equal(G.cavalry.warnings.size,0);G.stage.unload();
}
assert.equal(G.cavalry.stages.length,16);assert.deepEqual(Array.from(G.errors),[]);console.log('PASS sixteen actual war/mecha stage wave sequences spawn the matching cavalry and finish their bosses without stale warnings');

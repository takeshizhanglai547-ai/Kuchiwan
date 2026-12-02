'use strict';const {setup,readModule}=require('./story_harness.cjs'),vm=require('node:vm'),assert=require('node:assert/strict');
for(const id of ['mechaCavalry','warCavalry']){
 const g=setup('inu',true),{G}=g,c=g.env.c,create=c.document.createElement;c.document.createElement=tag=>{const e=create(tag);e.dataset={};e.getBoundingClientRect=()=>({left:0,top:0,width:100,height:100});return e;};
 for(const file of ['44_boss_defense.js','47_cavalry.js','91_same_screen_coop.js','92_encounter_balance.js'])vm.runInContext(readModule(file),c,{filename:file});
 G.coop.enable('inu','shima');G.debug.play('inu',0,'normal');let guard=0;while(G.story.blocked||G.story.pending){assert(++guard<20);if(!G.story.blocked)G.story.flush();else{g.step(31);G.story.skip();}}
 const [one,two]=G.coop.players;for(const [p,x,z]of [[one,3,-1.8],[two,7,0]]){const n=G.published.native(p).player;p.x=x;p.z=z;n.x=x*60;n.state='idle';n.invuln=p.inv=0;n.hp=p.hp=p.maxHp;}
 const b=G.foes.spawn(id,10,0,{entrance:'ready',face:-1});b.entered=true;b.state='idle';b.cool=9999;const hp1=one.hp,hp2=two.hp,n1=G.published.native(one),n2=G.published.native(two),clock1=n1.clock,clock2=n2.clock;assert.equal(G.foes.h.target(b),two);
 G.combat.start(b,G.cavalry.moves[id]);g.step(34);assert(two.hp<hp2,'mounted shot reaches P2 native HP');assert.equal(one.hp,hp1,'P1 outside the lane is unharmed');assert(n1.clock>clock1&&n2.clock>clock2);assert(!one.dead&&!two.dead);assert.deepEqual(Array.from(G.errors),[]);
 console.log('PASS '+id+' targets/damages real P2; P1 lane escape and both native fighter clocks remain independent');
}

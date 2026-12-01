'use strict';
const {setup,readModule}=require('./story_harness.cjs'),vm=require('node:vm'),assert=require('node:assert/strict');
const g=setup('inu',true),{G}=g,c=g.env.c,create=c.document.createElement;
c.document.createElement=tag=>{const e=create(tag);e.dataset={};e.getBoundingClientRect=()=>({left:0,top:0,width:100,height:100});return e;};
for(const file of ['45_boss_grapples.js','91_same_screen_coop.js','92_encounter_balance.js'])vm.runInContext(readModule(file),c);
G.coop.enable('inu','shima');G.debug.play('inu',0,'hard');
let guard=0;while(G.story.blocked||G.story.pending){assert(++guard<20);if(!G.story.blocked)G.story.flush();else{g.step(31);G.story.skip();}}
const [one,two]=G.coop.players;
function position(p,x){p.x=x;p.z=0;const r=G.published.native(p).player;r.x=x*60;r.hp=r.maxHp;r.invuln=p.inv=0;r.state='idle';G.published.resetInput(p);}
position(one,3);position(two,10);
const b=G.foes.spawn('garm',10.6,0,{entrance:'ready'});b.entered=true;b.state='idle';b.cool=999;
let escaped=0;G.bus.on('bossGripBreak',d=>{assert.equal(d.player,two);escaped++;});
G.coop.press(1,'grab',200);g.step();G.coop.release(200);
assert.equal(G.published.native(two).player.state,'grab');g.step(86);assert.equal(escaped,1);assert(!b.publishedReactive);assert.equal(b.grabbedBy,0);
position(one,3);position(two,10);b.x=11;b.z=0;b.cool=0;b._bossGrabNext=0;b.atk=b.pending=null;b.state='idle';
assert(G.bossGrapples.respond(b));g.step(45);
assert.equal(b._bossVictim,two);assert.equal(G.published.native(two).player.state,'egrab');assert.notEqual(G.published.native(one).player.state,'egrab');
const hp=two.hp;for(let i=0;i<5;i++){G.coop.press(1,'attack',300+i);g.step();G.coop.release(300+i);g.step();}g.step(55);
assert(!G.published.native(two).player.grabbedByEnemy);assert.equal(two.hp,hp);assert(!b._bossVictim);
console.log('PASS real P2 input: boss breaks P2 hold, catches only P2, P2 button-mash escapes without hurting P1');

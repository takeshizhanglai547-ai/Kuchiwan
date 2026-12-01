'use strict';
const {setup,readModule}=require('./story_harness.cjs'),vm=require('node:vm'),assert=require('node:assert/strict');
const g=setup('inu',true),{G}=g,c=g.env.c,create=c.document.createElement;
c.document.createElement=tag=>{const e=create(tag);e.dataset={};e.getBoundingClientRect=()=>({left:0,top:0,width:100,height:100});return e;};
for(const name of ['44_boss_defense.js','46_ranged_balance.js','91_same_screen_coop.js'])vm.runInContext(readModule(name),c);
G.coop.enable('inu','mack');G.debug.play('inu',0,'hard');
let guard=0;while(G.story.blocked||G.story.pending){assert(++guard<20);if(!G.story.blocked)G.story.flush();else{g.step(31);G.story.skip();}}
const [one,two]=G.coop.players;
for(const [p,x]of [[one,3],[two,10]]){const r=G.published.native(p).player;p.x=x;p.z=0;r.x=x*60;r.invuln=p.inv=0;r.state='idle';}
const n=G.published.native(two);n.player.z=180;n.player.state='jump';n.player.vz=0;two.y=3;two.onGround=false;
const boss=G.foes.spawn('garm',14,0,{entrance:'ready'});boss.state='idle';boss.entered=true;boss.cool=0;
let target=null,started=0;G.bus.on('antiAir',d=>{target=d.target;started++;});
G.coop.stick(1,500,0,40);G.coop.press(1,'attack',600);g.step();G.coop.release(600);
for(let i=0;i<28&&!started;i++){if(n.player.state==='jump'){n.player.z=180;n.player.vz=0;two.y=3;two.onGround=false;}g.step();}
assert.equal(target,two,'boss selects P2 aerial shooter instead of grounded P1');assert.equal(started,1);
for(let i=0;i<10;i++){if(n.player.state==='jump'){n.player.z=180;n.player.vz=0;two.y=3;two.onGround=false;}g.step();}
assert(two._airDownUntil>G.time.tick);assert(!one._airDownUntil);
assert(boss.pending?.def.antiAir);assert(boss.pending.t>=1);G.coop.release(500);
console.log('PASS real cooperative P2 downward fire provokes one counter; grounded P1 input/pressure remains isolated');

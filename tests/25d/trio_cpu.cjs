'use strict';
const assert=require('node:assert/strict');
const {game}=require('./published_harness.cjs');
const {fire}=require('./steppe_commands_cpu.cjs');
function start(slot,opts={}){
 const f=game('trio',{actualRig:true,...opts});
 assert.equal(f.p.rig.brothers.length,2);
 if(['spin','ult','paw'].includes(slot))tap(f,slot==='spin'?'KeyH':slot==='ult'?'KeyO':'KeyJ');
 else fire(f,slot);
 return f;
}
function tap(f,k){f.key(k);f.step();f.key(k,false);f.step();}
function until(f,t){for(let i=0;i<350&&f.n.player.atk&&f.n.player.atk.t<t;i++)f.step();}
function finish(f){
 f.step(320);assert(!f.n.player.atk);assert.equal(f.n.player.z,0);
 for(const e of f.foes)assert(!e.publishedReactive&&!e.grabbedBy);
 return f.trace().hits.length;
}
{
 const f=start('paw');assert.equal(finish(f),3);
 assert.equal(new Set(f.trace().hits.map(h=>h.tick)).size,1);
 assert(f.trace().hits.every(h=>h.damage<=7));
}
for(const [slot,air,id] of [['down',false,'Slide'],['dash',false,'Rush'],['dp',false,'Rise'],['hadou',false,'Cloud'],['hadou',true,'Wheel'],['dp',true,'Dive']]){
 const f=start(slot,{air});assert.equal(f.n.player.atk.type,'trio'+id);
 const hits=finish(f);assert(hits>0);if(id==='Dive')assert.equal(hits,3);
 console.log(id,hits);
}
{
 const f=start('fwd');until(f,10);assert(f.foes[0].publishedReactive);
 tap(f,'KeyJ');assert.equal(finish(f),2);
 const single=start('fwd',{face:-1,foes:[-60]});assert.equal(finish(single),1);
}
{
 const base=start('spin'),fast=start('spin');
 for(let i=0;i<7;i++){until(fast,5+i*8);tap(fast,i%2?'KeyJ':'KeyH');}
 assert(fast.n.player.atk.boost>0);assert(finish(fast)>finish(base));
}
{
 const f=start('ult',{face:-1,foes:[-150,55,800],dim:1});
 f.foes[2].z=1.9;assert.equal(f.n.player.dim,0);
 assert.equal(finish(f),18);assert(f.foes.every(e=>e.hp<100000));
 assert.equal(f.p.rig.pack.visible,false);f.p.rig.dispose();
}
console.log('PASS trio');

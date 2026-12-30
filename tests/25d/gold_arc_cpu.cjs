'use strict';
const {game}=require('./published_harness.cjs'),{readModule}=require('./input_cpu.cjs');
const vm=require('node:vm'),assert=require('node:assert/strict');
const f=game('inu',{actualRig:true}),{G,p}=f;
for(const file of ['60_fx','94_hero_combat_fx','94_impact_ink'])vm.runInContext(readModule(file+'.js'),f.env.c);
let ink=G.impactInk;
function sample(){
 G.fx.frame(1/60);const g=ink.mesh.geometry;
 assert(ink.mesh.visible&&g.drawRange.count>0&&g.drawRange.count<=g.attributes.position.count);
 for(const a of [g.attributes.position,g.attributes.color])
  assert(a.array.subarray(0,g.drawRange.count*a.itemSize).every(Number.isFinite));
}
f.key('KeyJ');f.step();f.key('KeyJ',false);
for(let i=0;i<40&&!ink.live.length;i++)f.step();
assert(ink.live.some(e=>e.mode==='cut'));
for(let i=0;i<6;i++)sample();
const arc=G.fx._debug.commandCues()[0].arc,pos=arc.geometry.attributes.position;
const width=i=>Math.hypot(pos.getX(i)-pos.getX(i+1),pos.getY(i)-pos.getY(i+1));
assert(width(0)<1e-4&&width(40)>.08&&width(pos.count-2)<1e-4);
G.fx.clear();
const foe={type:'wanhei',team:1,x:8,y:.4,z:.5,face:-1};
const swing={ent:foe,def:{id:'claw',hits:[{x1:1.1,y0:0,y1:1.2}]},kind:'slash'};
G.bus.emit('swing',swing);sample();
assert(ink.live.some(q=>q.who==='foe'&&q.mode==='claw'&&q.dir===-1));
for(let k=0;k<8;k++)G.bus.emit('shoot',{ent:foe});
assert.equal(ink.live.filter(q=>q.type==='shot').length,1);
sample();G.fx.worldFrozen=true;
const age=ink.live[0].t;sample();assert.equal(ink.live[0].t,age);
G.fx.worldFrozen=false;
for(let i=0;i<40;i++)G.fx.frame(1/60);
assert.equal(ink.live.length,0);assert.equal(ink.mesh.visible,false);
G.fx.clear();assert(!ink.mesh);
console.log('PASS gold sweep, tapered edge, mirrored claw stroke, volley budget, freeze and cleanup');

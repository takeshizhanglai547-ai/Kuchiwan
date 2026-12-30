'use strict';
const assert=require('node:assert/strict'),vm=require('node:vm');
const {fixture,place,step}=require('./encounter_access_harness.cjs');
const {ready}=require('./adventure_repair_harness.cjs');
const {readModule}=require('./input_cpu.cjs');

function arena(hero,face=1,width=7.2,offset=null,hp=1000){
 const f=fixture(hero,0,width),{G,p,n}=f;
 vm.runInContext(readModule('99_wall_impacts.js'),f.env.c);
 const hits=[];
 G.structures={tick(){},impact(d){hits.push({...d,victimX:d.enemy.x,age:G.time.tick});}};
 const at=G.stages[0].waves[0].at;
 place(f,at);step(f);
 const a=G.stage.st.active;
 assert(a&&G.stage.st.locked);
 // Use real refitting, bounds and collisions, replacing the arrival queue
 // with one live, ready dog soldier to isolate each command.
 a.q=[];a.then=null;
 for(const e of [...G.world.ents])if(e.team===1)G.world.remove(e);
 const x=offset?(face>0?a.lockB-offset:a.lockA+offset):at;
 place(f,x);p.face=n.player.facing=face;
 const target=ready(f,'wanhei',x+face*.53);
 target.hp=target.maxHp=hp;target.cool=9999;
 return Object.assign(f,{hits,target,a});
}
function attack(f,slot){
 if(slot==='grab'||slot==='back'){
  f.key('KeyL');step(f);f.key('KeyL',false);step(f,3);
  assert.equal(f.n.player.state,'grab');
  if(slot==='back')f.key('ArrowLeft');
 }else if(slot!=='normal')f.motion(slot);
 f.key('KeyJ');step(f);f.key('KeyJ',false);
 f.key('ArrowLeft',false);f.key('ArrowRight',false);
}
function check(f,dir,power){
 const {hits,a,target}=f;
 assert.equal(hits.length,1,'only the first wall contact counts, not ricochets');
 const hit=hits[0];
 assert.equal(hit.enemy,target);
 assert.equal(hit.x,dir>0?a.lockB:a.lockA);
 assert.equal(hit.power,power);
 assert.equal(hit.dir,dir);
 assert(Number.isFinite(hit.y+hit.z)&&hit.y>0);
 assert(Math.abs(hit.victimX-hit.x)<=Math.max(target.radius,.5)+.015,'actual body met the wall');
}
for(const width of [7.2,14])for(const dir of [-1,1]){
 const f=arena('shima',dir,width);
 attack(f,'grab');
 assert.equal(f.hits.length,0,'no damage to wall on release');
 step(f,120);
 check(f,dir,2);
 assert(f.hits[0].y>f.target.height*.52,'airborne contact');
}
for(const hp of [50,1000]){
 const f=arena('kuro',1,14,null,hp);
 attack(f,'hadou');step(f,100);
 check(f,1,2);
 assert.equal(f.target.dead,hp===50,'carry release may be lethal');
}
{
 const f=arena('inu');
 attack(f,'back');step(f,105);
 check(f,1,2);
}
{
 const f=arena('kuro',-1,7.2,1.7);
 attack(f,'fwd');step(f,60);
 check(f,-1,1);
}
console.log('PASS both arena edges, two widths, airborne throws, ordinary blowback, lethal and nonlethal wall carries');
{
 const f=arena('inu');
 attack(f,'grab');step(f,55);
 assert(f.target.hp<1000);
 assert.equal(f.hits.length,0,'a vertical chop never reached a wall');
}
{
 const f=arena('shima');
 attack(f,'grab');f.G.bus.emit('scene',{name:'title'});step(f,65);
 assert.equal(f.hits.length,0,'cancel stale throws');
}
{
 const f=arena('inu'),{G,p,a,target:e,hits}=f;
 const ev={src:p,target:e,power:3,launch:true,dir:1,dmg:10};
 e.x=a.lockB-e.radius;e.vx=.18;
 const tick=()=>G.wallImpacts.tick(G.world.ents,G.stage.bounds());
 tick();
 for(const blocked of [{armored:true},{blocked:true},{dmg:0},{power:1,launch:false}]){
  G.bus.emit('hit',{...ev,...blocked});tick();
 }
 e.entered=false;G.bus.emit('hit',ev);e.entered=true;tick();
 G.bus.emit('hit',ev);a.lockA+=.45;tick();
 G.stage.st.locked=false;G.bus.emit('hit',ev);G.stage.st.locked=true;tick();
 assert.equal(hits.length,0,'no impacts from walking, blocks, armour, taps, spawn, resize or unlocked parts');
}
console.log('PASS actual contact required, stage reset and exclusion of non-combat clamps');

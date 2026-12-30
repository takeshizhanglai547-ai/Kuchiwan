'use strict';
const assert=require('node:assert/strict');
const {game}=require('./published_harness.cjs');
const vm=require('node:vm'),{readModule}=require('./input_cpu.cjs');
function fixture(hero,options={}){
 const f=game(hero,{actualRig:true,...options}),{G,env}=f;
 G.game.stageTime=1;
 vm.runInContext(readModule('99_impact_events.js'),env.c);
 const impacts=f.impacts=[];
 G.craters={offset:()=>0,strike(x,z,strength,y){impacts.push({x,z,strength,y,t:G.time.tick});}};
 const step=G.scenes.play.tick;
 G.scenes.play.tick=()=>{const frozen=G.hitStop>0;step();if(!frozen){G.game.stageTime++;G.impactEvents.tick();}};
 return f;
}
function attack(f,slot){
 if(slot?.startsWith('throw')){
  f.key('KeyL');f.step(1);f.key('KeyL',false);f.step(3);f.motion(slot.slice(5));
 }else if(slot&&slot!=='ult')f.motion(slot);
 const key=slot==='ult'?'KeyO':'KeyJ';
 f.key(key);f.step();f.key(key,false);
}
for(const [hero,slot,air] of [
 ['inu','throwup'],['inu','throwdown'],['kuro','throwdown'],['kuro','du'],
 ['guard8','ult'],['guard8','dp'],['mack','fwd'],['guard8','ult',true],
 ['inu','dp',true],['inu','down',true],['shima','down',true]
]){
 const f=fixture(hero,{air,foes:hero==='inu'&&slot==='down'?[]:[34,70]}),name=hero+' '+slot+(air?' in air':'');
 attack(f,slot);
 let yAtContact=null;
 for(let i=0;i<150;i++){
  f.step();
  if(f.impacts.length&&yAtContact===null)yAtContact=f.p.y;
 }
 assert.equal(f.impacts.length,1,name+' once, no AoE duplicates');
 const hit=f.impacts[0];
 assert(hit.strength>=1&&hit.strength<=2&&hit.y===0&&Number.isFinite(hit.x+hit.z));
 assert(Math.abs(yAtContact)<.06,name+' at touchdown');
 if(hero==='inu'&&slot==='dp')assert(hit.x>6,'dive strikes at the destination');
}
{
 const f=fixture('guard8',{foes:[34,70]});
 attack(f,'throwdown');f.step(105);
 assert.deepEqual(f.impacts.map(d=>Math.sign(d.x-4)),[-1,1,-1,1,1],'each hammer pound follows the held body');
 assert(f.impacts[4].strength>f.impacts[0].strength);
}
{
 const f=fixture('shima',{foes:[34]});
 attack(f,'throwdown');f.step(160);
 assert.equal(f.impacts.length,1,'spinning throw lands once');
 assert(f.impacts[0].x>7,'damage on landing, not at release');
}
console.log('PASS native slams, grapples, hammer, bazooka and aerial drops at actual ground contact');
for(const [hero,slot,air] of [
 ['inu',''],['inu','',true],['inu','down',true], // down-stab bounces off the body before reaching earth
 ['genghis','down',true],['mack','down',true],['trio','fwd']
]){
 const f=fixture(hero,{air,foes:[34]});
 attack(f,slot);f.step(130);
 assert.equal(f.impacts.length,0,hero+' '+slot+' ordinary attacks and shooting');
}
{
 const f=fixture('inu'),{G,p,foes:[boss],impacts}=f;
 const blow={src:boss,target:p,power:3,dmg:24};
 boss.def.boss=true;boss.atk={def:{id:'big',len:90}};
 for(const avoid of [{blocked:true},{ranged:true},{prop:true},{power:1},{dmg:0}])G.bus.emit('hit',{...blow,...avoid});
 G.bus.emit('weaponExplosion',{ent:p,radius:4,x:3,y:3,z:0});
 G.impactEvents.tick();assert.equal(impacts.length,0);
 for(let i=0;i<6;i++){G.bus.emit('hit',blow);G.impactEvents.tick();}
 assert.equal(impacts.length,1,'a boss heavy with six damage ticks');
 boss.atk={def:{id:'slime_slam'}};
 boss.slamLand=true;G.impactEvents.tick();G.impactEvents.tick();
 assert.equal(impacts.length,2,'ground slam even without a hero hit');
 boss.atk=null;
 G.bus.emit('weaponExplosion',{ent:p,radius:3,x:3,y:.6,z:0});
 G.bus.emit('hit',{...blow,grab:true,launch:true});
 G.bus.emit('scene',{name:'map'});
 G.impactEvents.tick();assert.equal(impacts.length,2,'stage reset discards queued and in-flight impacts');
}
console.log('PASS boss attacks, suppression of ordinary swings and airborne volleys, scene reset');

{
 // Play the real inputs through stage physics, including the first landing
 // before the slam, and inspect the actual floor rather than the FX queue.
 const {fixture,step}=require('./encounter_access_harness.cjs');
 for(const hero of ['inu','kuro']){
  const f=fixture(hero),{G,p}=f;
  for(const file of ['99_impact_events.js','99_z_impact_ground.js'])vm.runInContext(readModule(file),f.env.c);
  G.stage.st.ptr=G.stage.st.seq.length;
  step(f,5);
  const y=p.y;
  if(hero==='inu'){f.key('Space');step(f,11);f.key('Space',false);}
  f.motion(hero==='inu'?'down':'du');f.key('KeyJ');step(f);
  for(const key of ['KeyJ','ArrowUp','ArrowDown'])f.key(key,false);
  assert.equal(G.craters.offset(p.x,p.z),0,'no crater before impact');
  step(f,133);
  assert(G.craters.offset(p.x,p.z)<-.28&&p.y<y-.28,hero+' physically descends');
  assert(Math.abs(p.y-G.terrain.heightAt(p.x,p.z))<.001);
 }
}
console.log('PASS Innu and dark knight stage combat creates lasting depressions under their feet');

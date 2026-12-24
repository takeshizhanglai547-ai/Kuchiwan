'use strict';
const assert=require('node:assert/strict'),vm=require('node:vm');
const {game:baseGame}=require('./published_harness.cjs'),{fixture}=require('./champion_combat_cpu.cjs'),{readModule}=require('./input_cpu.cjs');
const game=(hero,opts={})=>baseGame(hero,{actualRig:true,...opts});
function fire(f,slot){f.motion(slot);f.key('KeyJ');f.step();f.key('KeyJ',false);for(const k of ['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'])f.key(k,false);}
function fx(){const f=fixture('genghis',[]);vm.runInContext(readModule('64_steppe_fx.js'),f.env.c);return f;}
function run(f,n,cb=()=>{}){for(let i=0;i<n;i++){f.step();f.G.fx.frame?.(1/60);cb(i);}}
if(require.main===module){
 for(const key of ['ArrowRight','ArrowUp']){
  const f=game('genghis',{foes:[180,240,500]});
  f.key(key);f.key('KeyJ');f.step();f.key('KeyJ',false);f.key(key,false);
  const speeds=[];
  run(f,90,()=>{for(const q of f.n.projectiles)if(q.gwKind==='arc')speeds.push(q.vzz);});
  const hits=f.trace().hits;
  if(key==='ArrowRight'){
   assert.equal(new Set(hits.map(h=>h.target)).size,2);
   assert.equal(hits[0].tick,hits[1].tick);
  }else{
   assert(speeds[0]>0&&speeds.at(-1)<0);
   assert.equal(hits.length,1);
  }
 }
 for(const air of [false,true]){
  const f=game('genghis',{air,foes:[180,240,500]});fire(f,'du');f.step(190);
  const hits=f.trace().hits;
  assert.equal(hits.length,9);
  for(const id of new Set(hits.map(h=>h.target)))assert.equal(hits.filter(h=>h.target===id).length,3);
 }
 {
  const f=game('genghis',{foes:[170]});f.n.player.mountT=25;f.step();
  const arrows=f.n.projectiles.filter(q=>q.gwKind==='auto');
  assert.equal(arrows.length,12);
  for(const axis of ['vx','vy'])for(const sign of [-1,1])assert(arrows.some(q=>q[axis]*sign>15));
  f.step(75);assert(f.trace().hits.length);assert.equal(f.n.projectiles.length,0);
 }
 console.log('PASS explosive splash, parabolic descent, repeated rain hits and stationary mounted volley');
 for(const face of [-1,1])for(const air of [false,true])for(const [slot,id]of Object.entries(air?{du:'gwAirRain',hadou:'gwFire',dp:'gwAirSpiral',down:'gwAirDown'}:{du:'gwRain',hadou:'gwThunder',dp:'gwSpiral',dash:'gwRush',down:'gwSlide'})){
  const f=game('genghis',{actualRig:true,face,air,foes:[]});fire(f,slot);assert.equal(f.n.player.atk?.type,id,slot+' air='+air+' face='+face);f.step(430);assert(!f.n.player.atk);assert.equal(f.n.projectiles.length,0);assert.equal(f.G.horseArcher.debug(f.p).jobs.length,0);assert.equal(f.G.horseArcher.debug(f.p).zones.length,0);
 }
 console.log('PASS 18 ground/air/facing command routes, finite projectiles and delayed jobs');
 {const f=game('genghis',{actualRig:true,foes:[100,210,400]});fire(f,'hadou');f.step(20);assert.equal(f.trace().hits.length,0,'charged arrow must not hit during windup');f.step(90);assert.equal(f.trace().hits.length,3,'one lightning arrow pierces three real targets');assert(f.foes.every(e=>e.hp<100000-40));console.log('PASS thunder windup, strong real damage and three-target piercing');}
 {const f=game('genghis',{actualRig:true,foes:[]});fire(f,'du');const seen=new Set(),fall=[],up=[];for(let i=0;i<210;i++){f.step();for(const q of f.n.projectiles){if(seen.has(q))continue;seen.add(q);if(q.gwKind==='signal')up.push({tick:i,v:q.vzz});if(q.gwKind==='rain')fall.push({tick:i,x:q.x,y:q.y});}}
  assert.equal(up.length,9);assert(up.every(q=>q.v>0));assert.equal(fall.length,81);assert(fall[0].tick-up[0].tick>=30);assert(Math.max(...fall.map(q=>q.x))-Math.min(...fall.map(q=>q.x))>900,'rain spans almost the whole visible 1280px viewport');assert(new Set(fall.map(q=>Math.round(q.y))).size===3);assert.equal(f.n.projectiles.length,0);console.log('PASS nine upward arrows followed by three waves of 27 delayed falling arrows across screen and three depth lanes');}
 {const f=game('genghis',{foes:[210,400]});const start=f.p.x;fire(f,'dash');f.step(85);assert(f.p.x-start>4.5);assert(f.trace().hits.length>0);const s=game('genghis',{foes:[]}),startS=s.p.x;fire(s,'down');s.step(14);s.key('KeyJ');s.step();s.key('KeyJ',false);let shots=new Set();for(let i=0;i<90;i++){s.step();for(const q of s.n.projectiles)shots.add(q);}assert(s.p.x-startS>4&&s.p.x-startS<5);assert([...shots].every(q=>q.vx>15));assert(shots.size>=4,'fresh additional press produces several forward arrows');const idle=game('genghis',{foes:[]});fire(idle,'down');let no=0;for(let i=0;i<90;i++){idle.step();no+=idle.n.projectiles.length;}assert.equal(no,0,'slide does not auto-fire without an extra press');console.log('PASS forward bow rush, slower slide and explicit sliding-volley follow-up');}
 for(const air of [false,true]){const f=game('genghis',{actualRig:true,air,foes:[70]});fire(f,'dp');const x=f.p.x;let high=f.p.y;run(f,120,()=>high=Math.max(high,f.p.y));assert(high>(air?4:2.8));assert(f.p.x>x+1.5);assert(f.trace().hits.length>0);assert.equal(f.p.y,0);console.log('PASS '+(air?'air':'ground')+' diagonal anti-air launch and real rotating-arrow damage');}
 {const f=game('genghis',{air:true,foes:[0]});fire(f,'down');f.step(65);assert.equal(f.trace().hits.length,5,'downward shot hits a real target directly below');const a=game('genghis',{air:true,foes:[]});fire(a,'du');a.step(28);assert(a.p.y>=1.99,'air rain holds height during casting');a.step(240);assert.equal(a.p.y,0);console.log('PASS actual downward arrow hit and finite airborne rain hover');}
 {const f=game('genghis',{air:true,foes:[]});fire(f,'hadou');let max=0,first=null;for(let i=0;i<100;i++){f.step();const z=f.G.horseArcher.debug(f.p).zones;max=Math.max(max,z.length);if(!first&&z.length)first={...z[0]};}assert(max>=3&&max<=8,'multiple fire arrows ignite bounded real damage zones');const zones=f.G.horseArcher.debug(f.p).zones;assert(zones.some(z=>z.r>first.r+.3),'fire spreads over time');const z=zones[0],e=f.G.makeEnt({kind:'foe',type:'wolf',publishedType:'wolf',team:1,x:z.x,z:z.z,y:z.y,hp:200,maxHp:200,height:1,radius:.3,face:-1,def:{}});f.G.world.add(e);const hp=e.hp;f.step(30);assert(e.hp<hp,'lingering ground fire damages a real late-arriving enemy');f.step(160);assert(f.G.horseArcher.debug(f.p).zones.length>0);f.step(130);assert.equal(f.G.horseArcher.debug(f.p).zones.length,0);console.log('PASS fire-arrow landing, spreading burn damage against a late target and 360-tick expiry');}
 for(const mounted of [false,true]){const f=game('genghis',{actualRig:true,foes:[]});if(mounted)f.n.player.mountT=35;const stock=f.n.player.dim;fire(f,'ult');assert.equal(f.n.player.atk?.type,mounted?'gwMountedUlt':'gwUlt');assert.equal(f.n.player.dim,stock-1);const seen=new Set(),xs=[];let peak=0;for(let i=0;i<330;i++){f.step();xs.push(f.p.x);peak=Math.max(peak,f.n.projectiles.length);for(const q of f.n.projectiles)if(q.gwKind===(mounted?'strafe':'bomb'))seen.add(q);}assert.equal(seen.size,mounted?84:32);assert(peak<=64);if(mounted){assert(Math.max(...xs)-Math.min(...xs)>15,'mounted ultimate runs across the screen');assert(xs.some((x,i)=>i&&x<xs[i-1]),'horse reverses at the visible boundary');assert(!f.p.rig.horse.root.visible,'finishing after mount time expires still dismounts');}assert.equal(f.n.projectiles.length,0);assert(!f.n.player.atk);console.log('PASS '+(mounted?'high-speed mounted strafe':'bomb-arrow rain')+' ultimate, stock cost, bounded volley and complete recovery');}
 {const f=game('genghis',{foes:[100,210,400]});fire(f,'ult');f.step(35);assert(f.n.projectiles.some(q=>q.gwKind==='signal'&&q.gwBombSignal),'bombs are attached on the upward volley too');f.step(280);assert(f.foes.every(e=>e.hp<99950),'bombs and their real area explosions reach targets in multiple columns');const arrow=fx().G.fx.makeProjectile('rainArrow');arrow.update({x:0,y:3,z:0,vx:0,vy:-1,vz:0});const dir=new (require('./published_harness.cjs').game('genghis',{actualRig:true,foes:[]}).env.c.THREE.Vector3)(1,0,0).applyQuaternion(arrow.obj.quaternion);assert(Math.abs(dir.x)<1e-6&&dir.y<-.999,'falling arrows point straight down');arrow.dispose();console.log('PASS bomb launch artwork, real area damage and vertical falling-arrow orientation');}
 {const f=game('genghis',{dim:0,foes:[]});fire(f,'ult');f.step(150);assert.equal(f.n.player.dim,0);assert.equal(f.n.projectiles.length,0);assert(!f.n.player.atk);console.log('PASS no stock cannot start a free ultimate or alternate attack');}
 {const f=fx(),{G,p}=f;fire(f,'dp');run(f,18);assert.equal(G.steppeFx.debug().orbits.length,1);const a=G.steppeFx.debug().orbits[0].arrows[0].obj.position.clone();run(f,4);const b=G.steppeFx.debug().orbits[0].arrows[0].obj.position;assert(a.distanceTo(b)>.3,'arrow visibly revolves, not a static label');run(f,150);assert.equal(G.steppeFx.debug().orbits.length,0);fire(f,'hadou');run(f,8);assert.equal(G.steppeFx.debug().charges.length,1);run(f,30);assert.equal(G.steppeFx.debug().charges.length,0);const m=G.fx.makeProjectile('thunderArrow');m.update({x:1,y:1,z:1,vx:1,vy:.3,vz:.4});m.obj.updateMatrixWorld(true);m.obj.traverse(o=>assert(o.matrixWorld.elements.every(Number.isFinite)));m.dispose();m.dispose();p.rig.n.head.geometry.computeBoundingBox();assert(p.rig.n.head.geometry.boundingBox.min.y<-.25,'braids extend down beside and behind the head');G.bus.emit('scene',{name:'title'});assert(!G.horseArcher.debug(p));assert(Object.values(G.steppeFx.debug()).every(a=>a.length===0));console.log('PASS revolving arrow travel, charge cue, finite arrow transforms, braid geometry and scene cleanup');}
}
module.exports={fire,run,fx};

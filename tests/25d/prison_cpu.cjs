'use strict';
const assert=require('node:assert/strict'),vm=require('node:vm'),{readModule}=require('./input_cpu.cjs');
const {setup}=require('./snail_campaign_harness.cjs'),f=setup('inu',true,true),{G,p,n}=f;
f.env.c.localStorage={getItem:()=>null,setItem(){}};
for(const file of ['85_camp_state','88_wardrobe_visuals','99_terrain_routes','99_world_steps','99_z_crossings','99_zy_encounter_arts','99_zz_adventure_paths','99_zz_landmarks','99_zzz_encounter_access','99_zzzz_skyway','99_zzzzz_security'])vm.runInContext(readModule(file+'.js'),f.env.c,{filename:file});
G.cam.viewRange=()=>[p.x-6,p.x+6];
G.stage.bounds=()=>({xmin:0,xmax:300,zmin:-2.4,zmax:2});
const stages=G.stages.filter(s=>s.lap===10);assert.equal(stages.length,4);
for(const s of stages){
 const i=G.stages.indexOf(s);G.game.stageIndex=i;G.stage.load(i);
 assert.equal(G.security.devices.length,3);
 if(i===56){
  const x=G.skyway.current.ramps[0].x;
  function walk(at){p.x=at;p.y=0;p.z=0;p.onGround=true;n.player.x=at*60;n.player.z=0;f.step();return p.x-at;}
  f.key('ArrowRight');const normal=walk(x+2),fast=walk(x),coast=walk(x+2);
  for(let j=0;j<48;j++)walk(x+2);
  const final=walk(x+2);f.key('ArrowRight',false);
  console.log('speeds',normal,fast,coast,final);
  assert(Math.abs(fast/normal-2)<.01&&normal<coast&&coast<fast&&Math.abs(final-normal)<.001);
 }
 assert(G.storyComic.environment(i,null,false).includes('prison-'));
 for(const type of ['jailGuard','jailWatch',s.boss.type]){
  const e=G.foes.spawn(type,8,0);assert(e.rig.root.name.includes(type));
  for(let t=0;t<60;t++){G.foes.tick(e);e.rig.update(e,1/60);}
  if(e.def.boss)assert(e.def.roundMoves.length>=5);
  G.world.remove(e);
 }
 const d=G.security.devices[0];p.x=d.x;p.y=d.base;
 const before=G.foesAlive();
 for(let j=0;j<60;j++){p.z=d.pool.position.z;G.security.step();}
 assert(d.alarm);assert.equal(G.foesAlive(),before+2);
 p.x=d.laser;p.z=0;p.inv=0;n.player.invuln=0;
 const hp=p.hp;G.security.step();assert(p.hp<hp);
 G.stage.unload();assert.equal(G.security.devices.length,0);
}
for(const row of G.wardrobe.catalog(p).filter(r=>r.slot==='costume')){
 G.wardrobeVisual.sync(p,{costume:row});assert.equal(p.rig.outfit.key,row.id);
}
assert.deepEqual(Array.from(G.errors),[]);
console.log('PASS four chapters, models, cameras, laser damage and costumes');
{
 const a=require('./story_harness.cjs').setup('inu',true),g=a.G;
 g.stages.push(...stages);const idx=g.stages.length-4;
 g.debug.play('inu',idx,'hard');const play=g.scenes.play,seen=new Set();
 for(let j=0;j<g.heroes.ids.length;j++){
  const h=g.player;assert(h.prisoner);assert(!seen.has(h.type));seen.add(h.type);
  h.dead=true;play.relay(h);
  assert.equal(play.over,j===g.heroes.ids.length-1);
  if(j===2)g.go('play',{stage:idx+1});
 }
 g._shown.over.onRetry();assert.equal(g.game.stageIndex,idx);assert.equal(g.game.escape.caught.size,0);
 assert.deepEqual(Array.from(g.errors),[]);
 console.log('PASS forced relay across rooms, roster exhaustion and fresh retry');
}
'use strict';
const assert=require('node:assert/strict'),vm=require('node:vm'),{readModule}=require('./input_cpu.cjs');
const {fixture}=require('./camp_state_cpu.cjs');
{
 const g=fixture('inu',{coins:25000}),{camp,p,io}=g;
 assert(!camp.temper(p,'katana',0).ok);
 assert(camp.purchase(p,'katana').ok);
 io.fail=true;assert(!camp.temper(p,'katana',0).ok);io.fail=false;
 assert.equal(camp.wallet(),24777);
 for(let i=0;i<5;i++){
  assert(camp.temper(p,'katana',i).ok);
  assert(!camp.temper(p,'katana',i).ok);
 }
 assert.equal(camp.wallet(),8677);
 const saved=fixture('inu',{},g.storage);
 assert.equal(saved.camp.rank(saved.p,'katana'),5);
 assert.equal(saved.camp.rank(saved.p,'dagger'),0);
 function damage(level){
  const t=fixture('inu',{coins:25000});
  for(let j=0;j<level;j++)assert(t.camp.temper(t.p,'dagger',j).ok);
  t.G.scenes.play.cleared=false;t.key('KeyJ');t.step(1);t.key('KeyJ',false);t.step(25);
  return t.trace().hits.reduce((s,h)=>s+h.damage,0);
 }
 assert(damage(5)>damage(0));
}
// Damage captured from the pre-balance first hit of the neutral jump string.
for(const [hero,old] of Object.entries({inu:12,shima:11,nuko:11,guard8:30,watch:11,wanden:30,mack:6,kuro:12,genghis:11})){
 const game=require('./published_harness.cjs').game(hero,{actualRig:true,air:true,foes:[36,116]});
 game.key('KeyJ');game.step(1);game.key('KeyJ',false);game.step(25);
 assert(Math.abs(game.trace().hits[0].damage-old/4)<=.5,hero);
}
const {setup}=require('./snail_campaign_harness.cjs'),f=setup('inu',true),{G,p,n}=f;
let save=null;
f.env.c.localStorage={getItem:()=>save,setItem:(_,s)=>save=s};
for(const file of ['85_camp_state','99_terrain_routes','99_world_steps','99_z_crossings','99_zz_adventure_paths','99_zz_landmarks','99_zzz_encounter_access','99_zzzz_skyway'])vm.runInContext(readModule(file+'.js'),f.env.c);
G.cam.viewRange=()=>[p.x-6,p.x+6];
G.stage.bounds=()=>({xmin:0,xmax:300,zmin:-2.4,zmax:2});
for(const profile of G.platforms.profiles){
 const i=profile.index;
 G.stage.load(i);G.game.stageIndex=i;
 assert(profile.hills.length);
 const a=G.skyway.current,r=n.player;
 assert(a&&G.skyway.root.children.length===2);
 function at(x,z){p.x=x;r.x=x*60;p.z=z;}
 if(i===0){
  at(a.ramps[0].x,0);const start=p.x;
  f.key('ArrowRight');f.step();f.key('ArrowRight',false);
  assert(p.x-start>p.spd*1.3,'accelerator');
 }
 at(a.x,a.z);
 const before=G.camp.catalog(p).filter(w=>w.owned).length;
 f.key('ArrowUp');for(let t=0;t<56;t++)f.step();f.key('ArrowUp',false);
 assert.equal(p.supportSurface,a.decks[0].id,'ascent '+i);
 f.key('ArrowRight');let max=0;
 for(let t=0;t<245&&p.x<a.end-.16;t++){f.step();max=Math.max(max,p.y);}
 f.key('ArrowRight',false);
 assert(max>a.pads[3].y+1.9,'spring height '+i);
 assert.equal(p.supportSurface,a.decks[3].id,'landing '+i);
 if(i===0)assert.equal(G.camp.catalog(p).filter(w=>w.owned).length,before+1);
 f.key('ArrowDown');for(let t=0;t<80;t++)f.step();f.key('ArrowDown',false);
 assert(p.y<.01&&p.onGround,'return '+i);
 G.stage.unload();
}
assert.deepEqual(Array.from(G.errors),[]);
console.log('PASS forge damage, persistence, rollback, 56 sky routes, climb, jumps, loot, descent');

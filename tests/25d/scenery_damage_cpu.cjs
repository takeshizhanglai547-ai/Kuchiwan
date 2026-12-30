'use strict';
const vm=require('node:vm'),assert=require('node:assert/strict');
const {readModule}=require('./input_cpu.cjs');
const {fixture,place,step}=require('./encounter_access_harness.cjs');
const {ready}=require('./adventure_repair_harness.cjs');
function load(f,names){
 for(const n of names)vm.runInContext(readModule(n+'.js'),f.env.c,{filename:n});
}
function setup(id){
 const f=fixture(id,0,12),{G,p,n}=f;
 load(f,['39_scenery_craft','99_rubble','99_scenery_damage','99_hero_crash','99_z_impact_ground']);
 G.stage.unload();G.stage.load(0);G.game.stageTime=1;
 const sites=G.sceneryDamage.sites,shots=[],hits=[],crash=[];
 G.bus.on('wreck',d=>shots.push(d));G.bus.on('heroCrash',d=>crash.push(d.kind));
 G.bus.on('hit',d=>{if(d.src?.kind==='rubble')hits.push(d.target);});
 return Object.assign(f,{shots,sites,hits,crash});
}
{
 const f=setup('inu'),{G,sites,p,n,shots,hits}=f;
 const s=sites.find(s=>s.kind==='house'&&s.x>1);assert(s);
 place(f,s.x-1.01,-.6);n.player.facing=p.face=1;
 step(f,2);assert(!s.broken);
 const e=ready(f,'wanhei',s.x-1.3);e.z=-1.48;e.cool=900;e.hp=e.maxHp=401;
 f.key('ArrowRight');f.key('KeyJ');step(f);f.key('KeyJ',false);f.key('ArrowRight',false);
 step(f,64);
 assert.equal(s.broken,true,'actual Innu forward iai should collapse a house');
 assert.equal(shots.filter(d=>d.kind==='house').length,1);
 assert(hits.includes(e),'falling masonry should injure another soldier');
 assert.equal(hits.filter(t=>t===e).length,1);
 assert.equal(s.group.children.length,1,'only the foundation stays');
 assert(!G.errors.length);
 console.log('PASS Innu attack on the facade and masonry hits');
}
{
 const f=setup('inu'),{G,p,n,crash,sites}=f;
 const s=sites.find(s=>s.kind==='house'&&s.x>1);
 place(f,s.x-2.34);p.inv=n.player.invuln=0;
 G.combat.damage(p,10,{dir:1,power:2});const hp=p.hp;
 step(f,62);assert(s.broken);assert(crash.includes('scenery'));assert(crash.includes('ground'));assert.equal(p.hp,hp);
 assert(!G.errors.length);
 console.log('PASS launched hero demolishes ordinary house, no extra HP loss');
}
{
 const f=setup('shima'),{G,p,n,sites}=f;
 const s=sites.find(s=>s.kind==='pillar'&&s.x>1);
 place(f,s.x-2.61);n.player.facing=p.face=1;
 const e=ready(f,'wanhei',p.x+.53);e.cool=900;e.hp=e.maxHp=500;
 f.key('KeyL');step(f);f.key('KeyL',false);step(f,3);
 f.key('KeyJ');step(f);f.key('KeyJ',false);step(f,45);
 assert(s.broken,'thrown enemy should pass through column');assert(!G.errors.length);
 console.log('PASS a real Shima throw through a roadside pillar');
}
{
 const f=require('./snail_campaign_harness.cjs').setup('inu',true,true),{G}=f;
 load(f,['99_scenery_damage']);
 G.sceneName='play';let count=0;
 for(let i=0;i<G.stages.length;i++){
  G.stage.load(i);
  const sites=G.sceneryDamage.sites,seen=new Set();
  for(const s of sites){
   assert(s.ranges.length>0,'unbound '+i+' '+s.kind);
   for(const r of s.ranges)assert(r.start+r.count<=r.index.count);
   seen.add(s.kind);
  }
  assert.equal(seen.size,3,'missing category '+i);count+=sites.length;
  for(const k of seen){
   const s=sites.find(x=>x.kind===k&&!x.broken);
   assert(!G.sceneryDamage.sweep({fromX:s.x,toX:s.x,y:.6,z:0,dir:1,power:1}));
   assert(G.sceneryDamage.sweep({fromX:s.x,toX:s.x,y:.6,z:0,dir:1,power:2}));
   assert(s.ranges.every(r=>r.index.array.subarray(r.start,r.start+r.count).every(i=>!i)));
  }
  for(let j=0;j<50;j++)G.sceneryDamage.tick();
  G.stage.env.root.updateMatrixWorld(true);
  G.stage.env.root.traverse(o=>assert(o.matrixWorld.elements.every(Number.isFinite)));
  const saved=sites.filter(s=>s.broken).flatMap(s=>s.ranges.map(r=>[r,r.saved]));
  G.stage.load(i);
  for(const [r,data]of saved)assert.deepEqual(r.index.array.subarray(r.start,r.start+r.count),data);
  G.stage.unload();assert(!sites.length);
 }
 assert(!G.errors.length);
 console.log('PASS all '+G.stages.length+' levels: '+count+' bound scenery objects, restore on replay and unload');
}

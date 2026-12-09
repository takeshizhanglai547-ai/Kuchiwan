'use strict';
const vm=require('node:vm'),{game}=require('./published_harness.cjs'),{readModule}=require('./input_cpu.cjs');
function fixture(hero='inu'){
 const f=game(hero,{foes:[],actualRig:true}),{G,env,p}=f;
 // Test-only regressions prove the suite rejects each original failure.
 if(process.env.BOSS_COMBAT_MUTATION==='melee-centre'){
  const factory=G.publishedFactory;G.publishedFactory=hooks=>{delete hooks.meleeOverlap;return factory(hooks);};G.published.attach(p);f.n=G.published.native(p);
 }
 if(process.env.BOSS_COMBAT_MUTATION==='projectile-height'){
  const source=readModule('52_published_fighter.js').replace('if(!worldHit&&(!near||overIt)) return null;','if(!near||overIt) return null;');
  vm.runInContext(source,env.c);G.published.attach(p);f.n=G.published.native(p);
 }
 G.camera=new env.c.THREE.PerspectiveCamera(40,16/9,.1,200);
 Object.assign(G.game.diff,{foeHp:1,foeSpeed:1,think:1,attackers:3});
 for(const name of ['30_foes','31_zako','32_expansion_foes','33_regional_critters','35_bosses_a','36_bosses_b','40_stage',
  '41_round_animation','41_round_forms','41_round_models','41_round_moves','41_round_scenery','41_rounds','42_mecha_campaign','43_bitter_campaign',
  '44_boss_defense','44_coral621','45_boss_grapples','46_ranged_balance','92_encounter_balance','93_frenzy','95_ailments'])vm.runInContext(readModule(name+'.js'),env.c,{filename:name});
 if(process.env.BOSS_COMBAT_MUTATION==='no-breakout')G.bossGrapples.afterPlayer=()=>{};
 if(process.env.RANGED_MUTATION==='damage')G.rangedBalance.scale=()=>1;
 if(process.env.RANGED_MUTATION==='mixed-freeze'){
  const source=readModule('52_published_fighter.js').replace('if(before>e.hp&&(!context.ranged&&!context.noStop||e.target?.def?.boss&&e.hp<=0))','if(before>e.hp&&!context.noStop)');
  vm.runInContext(source,env.c);G.published.attach(p);f.n=G.published.native(p);
 }
 if(process.env.RANGED_MUTATION==='counter-armour'){const steady=G.bossDefense.steady;G.bossDefense.steady=(e,info)=>e.def?.boss&&steady(e,info);}
 G.foes.init();G.fx.burst=()=>{};G.fx.text=()=>{};f.stageBounds=G.stage.bounds.bind(G.stage);G.stage.bounds=()=>({xmin:0,xmax:200,zmin:-2.4,zmax:2});
 G.scenes.play.tick=()=>{
  if(G.hitStop>0){G.playerCtl.queue(p);G.hitStop--;return;}
  G.playerCtl.tick(p);
  for(const e of G.world.ents)if(e.team===1&&!e.publishedReactive)G.foes.tick(e);
  G.frenzy.tick();G.combat.tick();
  for(const e of G.world.ents)if(e.team===1&&!e.publishedReactive)G.phys(e,G.stage.bounds());
 };
 function spawn(type='garm',dx=.65,z=0){const b=G.foes.spawn(type,p.x+dx,z,{entrance:'ready'});b.state='idle';b.entered=true;b.cool=9999;b.intangible=false;b.inv=0;return b;}
 return {...f,spawn};
}
module.exports={fixture};

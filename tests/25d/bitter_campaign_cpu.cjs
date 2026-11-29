'use strict';
const assert=require('node:assert/strict'),vm=require('node:vm');
const {game}=require('./published_harness.cjs'),{readModule}=require('./input_cpu.cjs');
function fixture(){
 const f=game('kuro',{actualRig:true,foes:[]}),{G,env}=f;
 G.camera=new env.c.THREE.PerspectiveCamera(40,16/9,.1,200);
 Object.assign(G.game.diff,{foeHp:1,foeSpeed:1,think:1,attackers:3});
 for(const name of ['30_foes','31_zako','32_expansion_foes','33_regional_critters','35_bosses_a','36_bosses_b','40_stage',
  '41_round_animation','41_round_forms','41_round_models','41_round_moves','41_round_scenery','41_rounds','42_mecha_campaign','43_bitter_campaign','93_frenzy','95_ailments'])
  vm.runInContext(readModule(name+'.js'),env.c,{filename:name});
 G.foes.init();return f;
}
{
 const {G}=fixture();assert.equal(G.stages.length,46);
 const stages=G.stages.filter(s=>s.lap===7);assert.equal(stages.length,9);
 assert.equal(new Set(stages.map(s=>s.theme.journey)).size,9);
 assert.equal(G.foes.types.lap7Boss9.name,'６２１');
 assert.equal(new Set(G.bitterCampaign.ids).size,9);
 for(const [index,stage]of stages.entries()){
  assert.equal(stage.chapter,index+1);assert(stage.intro.length>35&&stage.epilogue.length>35);
  assert.equal(stage.bgm,'stage'+(38+index));
  for(const wave of stage.waves)for(const [id]of wave.foes)assert(G.foes.types[id],id);
  G.stage.load(G.stages.indexOf(stage));assert(G.stage.stats().sceneryMeshes>0);G.stage.unload();
 }
 assert.deepEqual(Array.from(G.errors),[]);
}
{
 const {G,p}=fixture();
 for(let index=37;index<46;index++){
  G.stage.load(index);let ticks=0,boss;
  while(!G.stage.done&&ticks++<2600){
   const s=G.stage.st;if(!s.active&&s.seq[s.ptr])p.x=s.seq[s.ptr].at;
   G.stage.tick();for(const e of [...G.world.ents])if(e.team===1){if(e.def.boss){boss=e;G.bus.emit('bossDown',{boss:e});}e.dead=true;G.world.remove(e);}
  }
  assert(boss&&G.stage.done,'island waves and boss advance to the result');G.stage.unload();
 }
 assert.deepEqual(Array.from(G.errors),[]);
}
{
 const {G,p}=fixture(),names=new Set(),signatures=new Set();
 const original=G.heroes.build('inu');const before=Array.from(original.n.head.geometry.getAttribute('color').array);
 for(const id of G.bitterCampaign.bosses){
  const boss=G.foes.spawn(id,8,0,{entrance:'ready'});boss.state='idle';assert(boss.rig.root.name.includes(id==='lap7Boss9'?'621':'bitter'));
  assert.equal(boss.rig.heroId,boss.def.bitterHero==='621'?'kuro':boss.def.bitterHero);
  for(const move of boss.def.roundMoves){
   names.add(move.name);signatures.add(JSON.stringify(move.motion));p.inv=9999;boss.x=8;boss.y=boss.z=0;boss.face=-1;
   G.combat.start(boss,move);
   for(let t=0;t<move.len;t++){
    G.combat.tick();boss.rig.update(boss);boss.rig.root.updateMatrixWorld(true);
    boss.rig.root.traverse(o=>assert(o.matrixWorld.elements.every(Number.isFinite),move.name));
   }
   assert.equal(boss.atk,null);assert.equal(boss.roundMarks?.length||0,0);G.combat.clear();
  }
  boss.hp=Math.floor(boss.maxHp*.49);assert(G.frenzy.observe(boss));
  assert(boss._frenzyShift);assert(boss.inv>0||boss.intangible,'the transformation protects the boss');
  for(let t=0;t<G.frenzy.duration;t++)G.frenzy.tick();
  boss.cool=0;boss.x=p.x+1.8;boss.z=p.z;boss.def.ai(boss);
  assert.equal(boss.pending.def,boss.def.roundMoves[3]);G.world.remove(boss);
 }
 assert.equal(names.size,45);assert(signatures.size>35,'techniques have different event arrangements');
 const after=G.heroes.build('inu');assert.deepEqual(Array.from(after.n.head.geometry.getAttribute('color').array),before,'bitter colors never modify the hero model cache');
 original.dispose();after.dispose();assert.deepEqual(Array.from(G.errors),[]);
}
{
 const {G,p}=fixture();
 for(const type of ['islandShell','islandCoco','islandCoral',...G.bitterCampaign.bosses]){
  const e=G.foes.spawn(type,p.x+2,0,{entrance:'ready'});e._frenzyForm=1;e.state='idle';e.onGround=true;
  G.combat.damage(e,e.maxHp*3,{src:p,power:3,dir:1});assert(e.dead);
  for(let t=0;t<230&&!e.removeMe;t++){G.foes.tick(e);G.phys(e,null);e.rig.update(e);}
  assert(e.happy&&e.rescueAt>0&&e.removeMe,type+' becomes a thankful puppy and leaves');G.world.remove(e);
 }
 assert.deepEqual(Array.from(G.errors),[]);
}
{
 const {G,p}=fixture(),boss=G.foes.spawn('lap7Boss7',p.x+3,0,{entrance:'ready'});
 G.combat.start(boss,boss.def.roundMoves[0]);for(let t=0;t<13;t++)G.combat.tick();
 assert(G.combat.projectiles.some(p=>p.kind==='mechaGrenade'&&p.boom?.dmg>0));G.combat.clear();
 const coral=G.foes.spawn('lap7Boss9',p.x+3,0,{entrance:'ready'});G.combat.start(coral,coral.def.roundMoves[1]);
 for(let t=0;t<15;t++)G.combat.tick();assert(G.combat.projectiles.some(p=>p.kind==='coral'&&p.homing>0));G.combat.clear();
}
console.log('PASS seventh journey, nine island stages, eight bitter heroes and 621, 45 techniques, transformation, shared color isolation, explosions, coral guidance and all twelve puppy rescues');

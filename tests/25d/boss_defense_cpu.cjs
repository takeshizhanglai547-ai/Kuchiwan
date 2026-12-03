'use strict';
const assert=require('node:assert/strict'),vm=require('node:vm');
const {game}=require('./published_harness.cjs'),{readModule}=require('./input_cpu.cjs');
function fixture(hero='nuko',air=false){
 const f=game(hero,{actualRig:true,foes:[],air}),{G,env,p}=f;
 G.camera=new env.c.THREE.PerspectiveCamera(40,16/9,.1,200);
 Object.assign(G.game.diff,{foeHp:1,foeSpeed:1,think:1,attackers:3});
 for(const name of ['30_foes','31_zako','32_expansion_foes','33_regional_critters','35_bosses_a','36_bosses_b','40_stage',
  '41_round_animation','41_round_forms','41_round_models','41_round_moves','41_round_scenery','41_rounds','42_mecha_campaign','43_bitter_campaign','44_boss_defense','44_coral621','93_frenzy','95_ailments'])
  vm.runInContext(readModule(name+'.js'),env.c,{filename:name});
 G.foes.init();G.stage.bounds=()=>({xmin:0,xmax:200,zmin:-2.4,zmax:2});
 G.scenes.play.tick=()=>{
  if(G.hitStop>0){G.playerCtl.queue(p);G.hitStop--;return;}
  G.playerCtl.tick(p);
  for(const e of G.world.ents)if(e.team===1&&!e.publishedReactive)G.foes.tick(e);
  G.frenzy.tick();G.combat.tick();
  for(const e of G.world.ents)if(e.team===1&&!e.publishedReactive){G.phys(e,G.stage.bounds());e.rig.update(e);}
 };
 return f;
}
{
 const {G,p}=fixture(),bosses=Object.keys(G.foes.types).filter(id=>G.foes.types[id].boss);let checked=0;
 for(const type of bosses){
  const b=G.foes.spawn(type,p.x+2,0,{entrance:'ready'});b.state='idle';b.entered=true;b.hp=b.maxHp=10000;b._frenzyForm=1;
  const move={id:'commit',len:100,anim:'swipe'},pending={def:move,t:20};b.pending=pending;G.hitStop=0;
  for(let i=0;i<8;i++)assert(G.combat.damage(b,4,{src:p,projectile:{},power:3,up:.3}));
  assert.equal(b.hp,9968,type+' still takes full damage');assert.equal(b.pending,pending,type+' keeps telegraph');assert.equal(G.hitStop,0,type+' ignores ranged hitstop');
  assert(!b.publishedReactive);assert.equal(b.poiseDmg||0,0);assert(b.superArmor>=3);
  G.foes.tick(b);assert.equal(pending.t,19,type+' continues acting');G.world.remove(b);checked++;
 }
 assert(checked>=45);assert.deepEqual(Array.from(G.errors),[]);console.log('PASS all '+checked+' bosses take projectile damage without hitstop or interruption');
}
for(const [hero,down,lane]of [['mack',false,0],['nuko',true,1],['mack',true,0]]){
 const f=fixture(hero,true),{G,p,n,key,step}=f;
 const b=G.foes.spawn('lap7Boss9',p.x+(down?.4:3.4),lane,{entrance:'ready'});b.hp=b.maxHp=10000;b._frenzyForm=1;b.state='idle';b.entered=true;
 b.pending={def:{id:'sentinel',len:160,anim:'throw'},t:95};
 if(down)key('ArrowDown');key('KeyJ');step();key('KeyJ',false);if(down)key('ArrowDown',false);
 let stopped=G.hitStop,reactive=false;
 for(let i=0;i<68;i++){step();stopped=Math.max(stopped,G.hitStop);reactive||=!!b.publishedReactive;}
 assert(b.hp<10000,hero+' actual aerial shot/explosion hits');
 assert(n.combo.count>0,'armored hits still count toward the player combo');
 assert.equal(stopped,0,hero+' native projectile path has no global freeze');assert(!reactive,hero+' cannot take over boss reactions');
 assert(b.pending?.t<30||b.atk,'the boss telegraph advances under fire');assert.equal(n.freeze,0);
 console.log('PASS native '+hero+(down?' downward':' aerial')+' projectile, explosion and post-hit launch path');
}
{
 const {G,p,n}=fixture(),kinds=new Set();p.y=3.5;p.onGround=false;p.refAttack={air:true};n.player.z=210;n.player.state='jump';p.inv=n.player.invuln=99999;
 for(const [type,def]of Object.entries(G.foes.types).filter(([,d])=>d.boss)){
  const b=G.foes.spawn(type,p.x+1.8,0,{entrance:'ready'});b.state='idle';b.entered=true;b.cool=0;b.intangible=false;
  for(let i=0;i<15;i++)G.bossDefense.tick(b);assert(G.bossDefense.respond(b),type+' has an anti-air response');
  kinds.add(G.bossDefense.profile(b).kind);let frames=0;
  while((b.pending||b.atk)&&frames++<160){G.foes.tick(b);G.combat.tick();G.phys(b,G.stage.bounds());b.rig.update(b);}
  assert(frames<160);assert(!b._antiMark);G.combat.clear();G.world.remove(b);
 }
 assert(kinds.size>=5);assert.deepEqual(Array.from(G.errors),[]);console.log('PASS all 45 bosses finish their distinct anti-air families and release telegraphs');
}
{
 const {G,p}=fixture(),b=G.foes.spawn('lap7Boss3',p.x+3,0,{entrance:'ready'});b.state='idle';b.entered=true;b.cool=0;
 p.y=3;p.onGround=false;p.refAttack={air:true};for(let i=0;i<15;i++)G.bossDefense.tick(b);
 assert(G.bossDefense.respond(b));const aim={...b._antiAim},mark=b._antiMark;
 assert(b.pending.t>=18);assert(b.pending.def.antiAir);assert(mark&&G.scene.children.includes(mark.root));
 const hp=p.hp;G.foes.tick(b);assert.equal(p.hp,hp,'no damage during telegraph');
 p.z=1.9;G.combat.start(b,b.pending.def);b.pending=null;
 for(let t=0;t<80;t++){G.combat.tick();G.phys(b,G.stage.bounds());}assert.equal(p.hp,hp,'moving out of the locked jump lane avoids the uppercut');
 assert(!b._antiMark);assert(!G.scene.children.includes(mark.root));assert(!G.bossDefense.respond(b),'response has a cooldown');
 assert.equal(aim.z,0,'the aim stays fixed after warning');
}
for(const grounded of [false,true]){
 const {G,p,n}=fixture(),b=G.foes.spawn('lap7Boss3',p.x+3,0,{entrance:'ready'});b.state='idle';b.entered=true;b.cool=0;
 p.y=3;p.onGround=false;p.refAttack={air:true};n.player.z=180;n.player.state='jump';
 for(let i=0;i<15;i++)G.bossDefense.tick(b);assert(G.bossDefense.respond(b));
 const hp=p.hp;if(grounded){p.y=0;p.onGround=true;n.player.z=0;n.player.state='idle';}
 G.combat.start(b,b.pending.def);b.pending=null;for(let t=0;t<32;t++){G.combat.tick();G.phys(b,G.stage.bounds());}
 if(grounded)assert.equal(p.hp,hp,'landing escapes the air-only seal');else assert(p.hp<hp,'staying aloft is punished');
 G.world.remove(b);assert(!b._antiMark,'removal releases markers and aim');
}
{
 const {G,p}=fixture(),b=G.foes.spawn('garm',p.x+1.8,0,{entrance:'ready'});b.state='idle';b.entered=true;b.cool=0;
 p.y=0;p.onGround=true;for(let i=0;i<80;i++)G.bossDefense.tick(b);assert(!G.bossDefense.respond(b),'ground play does not provoke anti-air');
 p.y=4;p.onGround=false;p.refAttack={air:true};for(let i=0;i<15;i++)G.bossDefense.tick(b);assert(G.bossDefense.respond(b));
 const pending=b.pending;for(let i=0;i<20;i++)G.combat.damage(b,1,{src:p,projectile:{}});assert.equal(b.pending,pending,'repeated shots cannot cancel the anti-air warning');
}
{
 const {G,p}=fixture(),b=G.foes.spawn('lap7Boss9',p.x+2,0,{entrance:'ready'});
 assert.equal(b.rig.heroId,'621');assert.equal(b.rig.shape,'bandaged621');assert.equal(b.rig.referenceFeatures.length,5);
 for(const state of ['idle','hurt','ko']){b.state=state;b.dead=state==='ko';b.flashT=state==='hurt'?6:0;b.rig.update(b);b.rig.root.updateMatrixWorld(true);b.rig.root.traverse(o=>assert(o.matrixWorld.elements.every(Number.isFinite)));}
 assert(b.rig.root.getObjectByName('antenna-tip').scale.x<.08,'the antenna light stays tiny after animation');
 G.world.remove(b);
}
console.log('PASS locked telegraphs, aerial damage, ground/lane escape, cooldown, cleanup and reference-guided 621 poses');

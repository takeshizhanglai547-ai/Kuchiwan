'use strict';const assert=require('node:assert/strict'),{setup}=require('./snail_campaign_harness.cjs');
{
 const {G,p,n,step}=setup();let count=0;
 for(const [index,s]of G.stages.entries()){
  G.story.reset();G.game.stageIndex=index;const b=G.foes.spawn(s.boss.type,p.x+3,0,{entrance:'ready'});b.state='idle';b.entered=true;
  const clock=n.clock,oldIntangible=b.intangible;G.bus.emit('bossIntro',{boss:b,type:b.type,name:b.def.name});
  assert(b._arrival&&b.intangible);assert.equal(G.story.blocked,false);assert.equal(G.story.pending,0);const sceneClock=G.time.tick;
  step(90);assert(n.clock>clock,'hero combat clock continues through boss arrival');assert(G.time.tick>=sceneClock+90);assert(!b._arrival);assert.equal(b.intangible,oldIntangible);assert.equal(b.state,'idle');
  assert.equal(G.story.blocked,false);assert.equal(G.story.pending,0);G.world.remove(b);count++;
 }
 assert.equal(count,51);assert.deepEqual(Array.from(G.errors),[]);console.log('PASS every stage boss arrival: own script, protected entrance, live hero clock and no dialogue pause');
}
{
 const {G,p}=setup();let count=0;
 for(const [type,def]of Object.entries(G.foes.types).filter(([,d])=>d.boss)){
  const b=G.foes.spawn(type,p.x+2,0,{entrance:'ready'});b.state='idle';b.entered=true;b.hp=b.maxHp*.49;
  assert(G.frenzy.observe(b),type+' transforms even on normal difficulty');assert(b.intangible);assert(!b.rig.formSculpt);
  for(let i=0;i<80;i++)G.frenzy.tick();assert(!b.intangible);const d=b.rig.formSculpt;assert(d&&d.root.children.filter(o=>o.isMesh&&o.geometry.getAttribute('position')?.count>0).length>=6,type+' changes actual rendered geometry');
  if(type!=='lap7Boss9')assert(d.root.userData.browRoots.length>0,type+' visibly sharper eyes');
  for(const state of ['idle','move','hurt','ko']){b.state=state;b.dead=state==='ko';b.flashT=state==='hurt'?5:0;b.rig.update(b,1/60);b.rig.root.updateMatrixWorld(true);b.rig.root.traverse(o=>assert(o.matrixWorld.elements.every(Number.isFinite)));}
  G.world.remove(b);assert.equal(b.rig.formSculpt,null);count++;
 }
 assert.equal(count,50);assert.deepEqual(Array.from(G.errors),[]);console.log('PASS all 50 boss designs: normal-mode transformation, new geometry, sharper expression, finite poses and private resource disposal');
}
{
 const {G}=setup();const h=G.story.heroes;
 for(let stage=0;stage<51;stage++)for(const hero of Object.keys(h)){
  G.game.heroId=hero;G.game.stageIndex=stage;G.story.beginStage(hero,stage,false);G.story.flush();assert.equal(G.story.active.lines[1],h[hero].start[stage]);G.story.reset();
  G.story.beginStage(hero,stage,true);G.story.clearStage();G.story.flush();assert.equal(G.story.active.lines[1],h[hero].clear[stage]);G.story.reset();
 }
 console.log('PASS actual story coordinator uses all 408 stage/hero opening and closing quote pairs');
}

'use strict';const {setup}=require('./snail_campaign_harness.cjs'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
{
 const {G}=setup(),stages=G.stages.filter(s=>s.lap===8);assert.equal(G.stages.length,51);assert.equal(stages.length,5);assert.equal(new Set(stages.map(s=>s.theme.journey)).size,5);
 const ids=Array.from(G.snailCampaign.bosses);assert.equal(ids.length,5);const moves=new Set();
 for(const [i,s]of stages.entries()){
  assert.equal(s.chapter,i+1);assert(s.intro.length>40);assert(s.epilogue.length>40);
  for(const wave of s.waves)for(const [id]of wave.foes)assert(G.foes.types[id]);
  const def=G.foes.types[s.boss.type];assert(def.boss&&def.roundMoves.length===7);for(const m of def.roundMoves){assert(!moves.has(m.name));moves.add(m.name);}
  G.stage.load(G.stages.indexOf(s));assert(G.stage.stats().sceneryMeshes>0);G.stage.unload();
 }
 assert.equal(moves.size,35);assert(G.foes.types.lap8Boss5.thirdPhase);assert.equal(G.foes.types.lap8Boss5.snailShape,'shinru');
 assert.equal(G.mapPins[8].length,5);console.log('PASS eighth journey: five distinct stages, five bosses, 35 original techniques, scenery, map pins and six minion types');
}
{
 const {G,p,step}=setup();let checked=0;
 for(const type of [...G.snailCampaign.bosses,'snailThornPup','snailWingPup','snailSporePup','snailSleepPup','snailImp','snailBeast']){
  const b=G.foes.spawn(type,p.x+2,0,{entrance:'ready'});b.state='idle';b.entered=true;
  for(const state of ['idle','move','hurt','ko']){b.dead=state==='ko';b.state=state;b.flashT=state==='hurt'?5:0;b.rig.update(b,1/60);b.rig.root.updateMatrixWorld(true);b.rig.root.traverse(o=>assert(o.matrixWorld.elements.every(Number.isFinite),type+' finite '+state));}
  b.dead=false;G.world.remove(b);checked++;
 }
 assert.equal(checked,11);assert.deepEqual(Array.from(G.errors),[]);console.log('PASS all 11 new character rigs, attack-ready faces, damage and release poses have finite transforms');
}
{
 const {G,p}=setup();let tested=0;
 for(const type of G.snailCampaign.bosses){
  const b=G.foes.spawn(type,p.x+2,0,{entrance:'ready'});b.state='idle';b.entered=true;p.inv=99999;G.published.native().player.invuln=99999;
  for(const move of b.def.roundMoves){G.combat.clear();G.combat.start(b,move);let count=0;
   while(b.atk&&count++<240){G.combat.tick();G.phys(b,G.stage.bounds());b.rig.update(b,1/60);}assert(count<240,move.name+' finishes');tested++;
   assert(!b.roundMarks?.length,move.name+' releases warnings');
  }
  assert(G.world.ents.filter(e=>e.roundSummoner===b&&!e.dead).length<=(type==='lap8Boss3'?6:type==='lap8Boss4'?5:3),'summons bounded');G.world.clear();G.world.add(p);
 }
 assert.equal(tested,35);assert.deepEqual(Array.from(G.errors),[]);console.log('PASS every new boss move executes; summons, mushroom shots, spells and warning resources finish safely');
}
{
 const {G,p}=setup(),reachable=new Set();
 for(const type of G.snailCampaign.bosses){const b=G.foes.spawn(type,p.x+1.3,0,{entrance:'ready'});b.state='idle';b.entered=true;
  for(const level of b.def.thirdPhase?[1,2,3]:[1,2]){b.phaseLevel=level;b._snailMove=0;for(let i=0;i<8;i++){G.combat.cancel(b);b.pending=null;b.state='idle';b.cool=0;b.def.ai(b);assert(b.pending);reachable.add(b.pending.def.id);}}
  G.world.remove(b);
 }
 assert.equal(reachable.size,35);console.log('PASS all 35 techniques are reachable through actual boss AI in available forms');
}
{
 const {G,p,n,step}=setup();let cleared=0;
 for(let index=46;index<=50;index++){
  G.world.clear();G.world.add(p);G.story.reset();G.game.stageIndex=index;G.stage.load(index);let waves=0,arrivals=0,forms=0;
  const stopWave=G.bus.on('waveClear',()=>waves++),stopArrival=G.bus.on('bossEntranceReady',()=>arrivals++),stopForm=G.bus.on('bossFrenzyReady',()=>forms++);
  let ticks=0;while(!G.stage.done&&ticks++<2500){p.x=G.stages[index].length;n.player.x=p.x*60;p.inv=999999;n.player.invuln=999999;G.stage.tick();
   for(const e of [...G.world.ents])if(e.team===1){if(e.dead)G.world.remove(e);else if(!e.intangible&&e.inv<=0)G.combat.damage(e,999999,{src:p,projectile:{}});}step(1);
  }
  assert(G.stage.done,'stage '+index+' completes its real wave/boss sequence');assert.equal(waves,3);assert.equal(arrivals,1);assert.equal(forms,index>=49?2:1);cleared++;
  G.bus.off('waveClear',stopWave);G.bus.off('bossEntranceReady',stopArrival);G.bus.off('bossFrenzyReady',stopForm);G.stage.unload();
 }
 assert.equal(cleared,5);assert.deepEqual(Array.from(G.errors),[]);console.log('PASS all five real stage sequences: three waves, live boss entry, every required form and boss clear');
}
for(const type of ['lap8Boss4','lap8Boss5']){
 const {G,p,step}=setup(),b=G.foes.spawn(type,p.x+2,0,{entrance:'ready'});b.state='idle';b.entered=true;
 const first=G.frenzy.limit(b,999999);assert(first<b.hp);G.combat.damage(b,first,{src:p,projectile:{}});assert(b._frenzyShift&&b.intangible);const hp=b.hp;
 assert(!G.combat.damage(b,99999,{src:p,projectile:{}}));assert.equal(b.hp,hp);
 for(let i=0;i<80;i++)G.frenzy.tick();assert.equal(G.campaignPresentation.levelOf(b),2);assert(b.rig.formSculpt?.parts.length>=10);
 const second=G.frenzy.limit(b,999999);assert(second<b.hp);G.combat.damage(b,second,{src:p,projectile:{}});assert.equal(b.phaseLevel,3);assert(b._frenzyShift&&b.intangible);
 for(let i=0;i<80;i++)G.frenzy.tick();assert.equal(b.rig.formSculpt.level,3);assert(b.rig.formSculpt.parts.length>10);assert(b.spdMul>=1.28);assert.equal(b.form,2);
 G.world.remove(b);assert.equal(b.rig.formSculpt,null);console.log('PASS '+type+' second/third form: lethal-hit gates, 80-tick invulnerability, larger design and resource cleanup');
}
{
 const {G}=setup();for(const i of [46,47,48,49,50]){const stage=G.audio.debug.score('stage'+(i+1)),boss=G.audio.debug.score('boss'+(i+1)),rage=G.audio.debug.score('boss'+(i+1)+'_phase2');assert(stage&&boss&&rage);assert(boss.bpm>stage.bpm&&rage.bpm>boss.bpm);}
 assert(G.audio.debug.score('boss51_phase3').bpm>G.audio.debug.score('boss51_phase2').bpm);
 assert.equal(G.audio.bossTrack(50,'lap8Boss5',2,true),'boss51_phase3');console.log('PASS five stage scores, boss scores, faster awakenings and the Shinru third-form score');
}
{
 const root=path.resolve(__dirname,'../../inu25d/assets/story');for(const name of ['snail-island-map-v1.png','snail-island-story-v1.png']){const data=fs.readFileSync(path.join(root,name));assert.equal(data.readUInt32BE(16),1536);assert.equal(data.readUInt32BE(20),1024);}
 const {G}=setup();for(const [hero,h]of Object.entries(G.story.heroes)){assert.equal(new Set(h.start.slice(0,51)).size,51,hero+' unique opening quotes');assert.equal(new Set(h.clear.slice(0,51)).size,51,hero+' unique ending quotes');}
 assert.equal(new Set(G.chapterDialogues.rows.map(r=>r.boss)).size,51);console.log('PASS two hand-painted assets and 51 distinct opening/ending/arrival scripts per hero');
}

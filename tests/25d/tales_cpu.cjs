'use strict';
const {setup}=require('./snail_campaign_harness.cjs'),{readModule}=require('./input_cpu.cjs');
const vm=require('node:vm'),assert=require('node:assert/strict');
const f=setup('inu',true),{G,p}=f;
for(const file of ['99_defeat_dialogue','99_terrain_routes','99_world_steps','99_z_crossings','99_zz_adventure_paths','99_zzz_encounter_access'])
 vm.runInContext(readModule(file+'.js'),f.env.c,{filename:file});
const modes=new Set(),actions=new Set(),scenes=new Set(),bubbles=[],sculpts=new Set();
assert.equal(G.stages.length,56,'complete journey');
assert.equal(G.mapPins[9].length,5);
assert.equal(G.mapArt[9],'@@STORY_ASSET:tales-map.webp@@');
const names=['桃太郎','金太郎','浦島太郎','かぐや姫','花咲'];
const hit=G.combat.area,fire=G.combat.shoot;
let effects=0;
G.combat.area=function(q){if(q.owner?.def?.boss&&q.dmg>0)effects++;return hit.apply(this,arguments);};
G.combat.shoot=function(q){if(q.owner?.def?.boss&&q.dmg>0)effects++;return fire.apply(this,arguments);};
G.fx.text=(word,x,y,z,style,o)=>{if(style==='say'&&o?.ent?.dead&&o.ent.rig?.rescued)bubbles.push(word);};
for(let i=0;i<5;i++){
 const idx=51+i,s=G.stages[idx];
 assert.equal(s.lap,9);assert(s.name.includes(names[i]));assert.equal(s.chapter,i+1);
 G.story.reset();G.game.stageIndex=idx;G.stage.load(idx);
 assert.equal(s.sceneryEdition,'storybook-craft-1','crafted scenery loaded');
 const stats=G.stage.stats();assert(stats.sceneryTris>24000&&stats.sceneryMeshes<155,'real scenery batches '+JSON.stringify(stats).slice(0,150));
 scenes.add(s.theme.journey);assert(s.waves.some(w=>w.foes.some(([k])=>k==='madPup')),'anger enemy deployed');
 assert(G.platforms.current.platforms.length&&G.crossings.current.crossings.length,'raised route and bridge');
 const types=new Set();
 for(const wave of s.waves)for(const [type]of wave.foes)types.add(type);
 for(const type of types){
  assert(G.foes.types[type],type);
  const a=f.spawn(type);
  assert(a.rig._accessBody?.visible,'visible body '+type);a.rig.update(a,1/60);G.world.remove(a);
 }
 p.x=8;p.y=p.z=0;p.hp=9999;p.inv=99999;
 const b=f.spawn(s.boss.type,1.3),def=b.def;
 assert(def.boss&&def.roundMoves.length===6,'six techniques');
 assert.equal(!!def.thirdPhase,i===4);
 assert(b.rig.kit.nodes.get('head').visible);assert(b.rig.kit.nodes.get('arm1').visible);
 for(const level of i===4?[1,2,3]:[1,2]){
  b.phaseLevel=level;
  for(let j=0;j<7;j++){
   G.combat.cancel(b);b.pending=null;b.state='idle';b.cool=0;def.ai(b);
   assert(b.pending,'AI committed to a move');actions.add(b.pending.def.name);
  }
  if(level>1){
   const form=G.bossPhaseVisual(b);assert(form?.parts.length>=2,'visible phase parts');
   sculpts.add(form.parts.map(p=>p.name).join('/'));
  }
 }
 const signature=def.signatureMove;assert(signature?.signature,'signature move registered');modes.add(signature.name);
 for(const m of [...def.roundMoves,signature]){
  b.x=9.35;b.z=b.y=0;b.face=-1;b.state='idle';b.pending=null;G.combat.clear();effects=0;
  G.combat.start(b,m);let count=0;
  while(b.atk&&count++<245){
   G.combat.tick();G.phys(b,G.stage.bounds());b.rig.update(b,1/60);b.rig.root.updateMatrixWorld(true);
   if(count%8===1)b.rig.root.traverse(node=>assert(node.matrixWorld.elements.every(Number.isFinite),node.name+' finite motion'));
  }
  assert(count<245&&effects>0,m.name+' must finish and create damage');assert(!b.roundMarks?.length&&!b._signatureState,m.name+' finish removes telegraphs '+b.roundMarks?.length+'/'+!!b._signatureState);
 }
 G.combat.clear();G.combat.publishedDefeat(b,{src:p,dir:-1});
 for(let t=0;t<145&&bubbles.length===i;t++){G.foes.tick(b);b.rig.update(b,1/60);G.time.tick++;}
 assert.equal(bubbles.length,i+1,'one rescued puppy speech');assert.equal(bubbles[i],G.chapterDialogues.at(idx).defeat);
 G.world.remove(b);G.stage.unload();assert(!G.terrain.active);
}
assert.equal(new Set(bubbles).size,5);assert.equal(scenes.size,5);assert.equal(modes.size,5);assert.equal(actions.size,30,'AI uses every technique');assert.equal(sculpts.size,6,'distinct phase visuals');assert.deepEqual(Array.from(G.errors),[]);
console.log('PASS five playable folktales, 30 AI attacks, five signatures, six evolved forms and five rescued puppy farewells');

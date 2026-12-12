'use strict';const assert=require('node:assert/strict'),vm=require('node:vm'),{fixture}=require('./adventure_repair_harness.cjs'),{readModule}=require('./input_cpu.cjs');
const f=fixture(),{G,p}=f;vm.runInContext(readModule('99_defeat_dialogue.js'),f.env.c);
const spoken=[];G.fx.text=(word,x,y,z,style,o)=>{if(style==='say'&&o?.ent?.dead&&o.ent.rig?.rescued)spoken.push({word,e:o.ent});};
function rescue(e){if(e.type==='emperor')e.form=3;G.combat.publishedDefeat(e,{src:p,dir:1});assert(e.dead,'final body defeated');
 for(let t=0;t<130&&!spoken.some(s=>s.e===e);t++){G.foes.tick(e);G.phys(e,{xmin:0,xmax:300,zmin:-2.4,zmax:2.4});e.animT++;e.rig.update(e,1/60);G.time.tick++;}
 const lines=spoken.filter(s=>s.e===e);assert.equal(lines.length,1,'one actual puppy farewell');assert(e.rig.rescued);return lines[0].word;
}
const bossLines=[];
for(let stage=0;stage<51;stage++){
 for(const e of [...G.world.ents])if(e.team===1)G.world.remove(e);G.stage.load(stage);G.game.stageIndex=stage;
 const type=G.stages[stage].boss.type,e=G.foes.spawn(type,8,0,{entrance:'ready'});e.entered=e.introDone=true;e.state='idle';
 const word=rescue(e);assert(word.length>18&&word.length<75,'readable, character-specific farewell');bossLines.push(word);
}
assert.equal(new Set(bossLines).size,51,'all 51 destinations must SAY different farewells, including reused boss types');
assert(bossLines[10].includes('蜜')&&bossLines[10].includes('ですわ'));
assert(bossLines[36].includes('ジェット')&&bossLines[45].includes('６２１'));
assert(bossLines[50].includes('シッヌ')&&bossLines[50].includes('兄さん'));
assert.notEqual(bossLines[3],bossLines[8],'crystal and fiery gate Cerberus speak differently');
console.log('PASS 51 actual boss KO -> puppy -> spoken-bubble sequences have unique destination-specific lines');
{G.stage.load(3);G.game.stageIndex=3;const e=G.foes.spawn('cerbe',8,0,{entrance:'ready'});G.game.stageIndex=8;const word=rescue(e);assert.equal(word,bossLines[3],'late puppy keeps the destination captured at spawn');}
const ordinary=[];for(let i=0;i<25;i++){const e=G.foes.spawn('wanhei',8,0,{entrance:'ready'});ordinary.push(rescue(e));G.world.remove(e);}
assert.equal(new Set(ordinary.slice(0,24)).size,24,'four existing lines plus 20 additions are all actually spoken before repeats');
assert.equal(ordinary[24],ordinary[0],'repeat only after the complete rotation');
assert(ordinary.some(w=>w.includes('肉球'))&&ordinary.some(w=>w.includes('半分こ')));
console.log('PASS 24 distinct actual ordinary-puppy bubbles, no repeat before all 20 new lines are spoken');
assert.deepEqual(Array.from(G.errors),[]);

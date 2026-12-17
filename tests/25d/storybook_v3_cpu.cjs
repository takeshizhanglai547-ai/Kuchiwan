'use strict';const {setup}=require('./snail_campaign_harness.cjs'),{readModule}=require('./input_cpu.cjs'),vm=require('node:vm'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
function fixture(){const f=setup('inu',true);for(const file of ['99_proverbs.js','99_storybook_revision.js']){let code=readModule(file);if(process.env.STORYBOOK_MUTATION==='same-frame'&&file==='99_storybook_revision.js')code=code.replace('f.stage===stage&&f.clear===!!clear','f.stage===0&&f.clear===false');if(process.env.STORYBOOK_MUTATION==='wrong-meaning'&&file==='99_proverbs.js')code=code.replace(/親切[^']*自分[^']*/,'人に親切にすると、その人のためにならない。');vm.runInContext(code,f.env.c,{filename:file});}return f;}
const walk=e=>[e,...(e.children||[]).flatMap(walk)];
if(require.main===module){
 const f=fixture(),{G,env}=f,frames=[],terms=new Set(),manifest=JSON.parse(fs.readFileSync(path.join(__dirname,'../../inu25d/assets/story/storybook-v3-manifest.json')));
 assert.equal(G.stages.length,56);assert.equal(manifest.frames.length,112);assert.equal(new Set(manifest.frames.map(f=>f.sha256)).size,112,'112 physically distinct original pixel crops');
 for(let i=0;i<56;i++)for(const clear of [false,true]){
  const frame=G.storyComic.frame(i,clear),expected=manifest.frames.find(f=>f.stage===i&&f.clear===clear);frames.push(frame.id);assert.deepEqual(Array.from(frame.rect),expected.rect);assert.equal('events-'+frame.chapter+'-v3.webp',expected.file);assert.match(G.storyComic.environment(i,'test',clear),new RegExp(frame.id));
  G.story.beginStage('inu',i);G.story.flush();for(let t=0;t<31;t++)G.story.tick();if(clear){G.story.skip();G.story.clearStage();G.story.flush();}
  assert.equal(G.story.active.lines[0],G.chapterDialogues.at(i)[clear?'clear':'start']);const nodes=walk(env.c.document.body);assert(nodes.some(n=>n.className==='event-art'&&n.innerHTML.includes(frame.id)));assert.equal(nodes.filter(n=>n.className==='word-keepsake').length,clear?1:0);
  if(clear){assert(nodes.some(n=>n.tagName==='RT'&&n.textContent===G.proverbs.at(i).reading));assert(nodes.some(n=>n.className==='word-meaning'&&n.textContent===G.proverbs.at(i).meaning));}
  G.story.reset();
 }
 assert.equal(new Set(frames).size,112);for(const [id,h]of Object.entries(G.story.heroes)){assert.equal(new Set(Array.from(h.start)).size,56,id+' individual opening lines');assert.equal(new Set(Array.from(h.clear)).size,56,id+' individual clear lines');assert.notEqual(G.storyComic.portrait(id,false),G.storyComic.portrait(id,true),'readiness and celebration use separate painted portraits');}
 for(let i=0;i<56;i++){const p=G.proverbs.at(i);assert(p.term&&p.reading&&p.meaning&&p.quote);assert.equal(G.chapterDialogues.at(i).boss,p.quote);assert(p.quote.includes(p.term));terms.add(p.term);}
 assert.equal(terms.size,56);assert.match(G.proverbs.at(20).meaning,/自分/);assert(!/ためにならない/.test(G.proverbs.at(20).meaning));assert.match(G.proverbs.at(37).meaning,/幸運|よい|良い/);assert.match(G.proverbs.at(37).meaning,/災|困|悪い/);
 // Real arrival controller, attached speech and no story pause during battle.
 let said=[];G.fx.text=(text,x,y,z,style)=>{if(style==='say')said.push(text);};for(const i of [0,9,14,18,21,32,37,45,46,49,50,51,52,53,54,55]){G.game.stageIndex=i;const b=G.foes.spawn(G.stages[i].boss.type,8,0,{entrance:'ready'});b.state='idle';b.entered=true;G.bus.emit('bossIntro',{boss:b});for(let t=0;t<(i>=51?90:16);t++)G.foes.tick(b);assert(said.includes(G.proverbs.at(i).quote));assert(!G.story.blocked);G.bus.emit('scene',{});G.world.remove(b);}
 console.log('PASS 112 unique crops and actual opening/clear DOM scenes; 504 hero lines per phase; 56 dog-voice proverbs/readings/meanings; live arrivals');
}
module.exports={fixture};

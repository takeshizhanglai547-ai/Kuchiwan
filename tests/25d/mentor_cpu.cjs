'use strict';
const assert=require('node:assert/strict'),{readModule}=require('./input_cpu.cjs'),vm=require('node:vm');
const sounds=[],events={},G={audio:{sfx(name){sounds.push(name);}},player:{},stages:[{name:'王都郊外'}],bus:{on(name,cb){events[name]=cb;}}};
class Node {
 constructor(){this.children=[];this.style={};this.classList={add(){}};}
 focus(){ctx.document.activeElement=this;}
 appendChild(el){this.children.push(el);}
 replaceChildren(){this.children=[];}
 setAttribute(k,v){this[k]=v;}
 querySelector(){return this;}
 click(){this.onclick();}
}
const ctx=vm.createContext({window:{G},document:{createElement:()=>new Node()}});
for(const name of ['school_japanese','school_math','school_society','school_science','school_visuals','travel_book'])vm.runInContext(readModule('83_'+name+'.js'),ctx);
const seen=new Set(),faces=new Set(),book=G.travelBook;
const lookup=new Map(book.bank.map(q=>[q.question,q]));
function play(kind,score){
 let closed=false;
 const panel=new Node(),journal=book.show(panel,{kind},0),box=panel.children[0];
 G.story={skip(){closed=journal.advance();}};
 for(let i=0;i<3;i++){
  const [header,place,progress,teacher,prompt,guide]=box.children;
  const q=lookup.get(prompt.textContent);
  if(seen.size<800)assert(!seen.has(q.question),'repeat');seen.add(q.question);
  const options=box.children.filter(b=>b.className==='choice');
  assert(guide.innerHTML.includes('lesson-flow'));assert.equal(options.length,3);
  assert.equal(progress.children.length,3);faces.add(teacher.children[0].style.backgroundPosition);
  sounds.length=0;
  if(i<score)options.find(b=>b.textContent===''+b.textContent[0]+'　'+q.answer).click();
  else if(i===2)G.story.skip();
  else options.find(b=>b.textContent.slice(2)!==q.answer).click();
  assert.equal(box['data-mark'],i<score?'win':i===2?'':'retry');
  assert.deepEqual(sounds,i<score?['ok','ok']:i===2?[]:['cancel']);
  assert(journal.done);assert(box.children.some(b=>b.className==='explain'&&b.children.slice(1).filter(c=>c.className!=='source').map(c=>c.textContent).join('')===q.note));
  faces.add(box.children[3].children[0].style.backgroundPosition);
  box.children.at(-1).click();assert.equal(closed,i===2,'three per event');
 }
}
const {fixture}=require('./camp_state_cpu.cjs');
const g=fixture('inu',{coins:0});G.camp=g.camp;
g.G.game.coins=67;
let carry=0;
for(let i=0;i<134;i++){
 events.stageStart();assert.equal(book.percent(G.player),carry);
 play('intro',i%4);assert.equal(book.percent(G.player),carry+4*(i%4),'partial boost');
 if(!i){g.camp.beginRun();g.camp.creditAtClear();}
 const total=(3-i%4);play('clear',total);carry=total*2;
 g.camp.creditAtClear();assert.equal(g.camp.wallet(),67+90*(i+1));
 events.stageClear();assert.equal(book.percent(G.player),0);
}
assert.equal(book.bank.filter(q=>q.kind==='reading').length,0);
for(const q of book.bank){assert.equal(new Set([q.answer,q.b,q.c]).size,3,q.question);assert(!JSON.stringify(q).includes('undefined'),q.question);}
assert.equal(seen.size,800);assert.equal(faces.size,6);
console.log('PASS all 800 prompts and explanations, 268 three-question events, six expressions and partial buffs');

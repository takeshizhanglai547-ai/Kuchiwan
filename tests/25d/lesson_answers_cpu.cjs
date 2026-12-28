'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const G={bus:{on(){}}},env={window:{G}};
for(const k of ['school_japanese','school_math','school_science','school_society','school_visuals','travel_book']){
 const file='83_'+k+'.js';
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../../inu25d/src',file),'utf8'),env,{filename:file});
}
const {bank,draw}=G.travelBook;
const by=name=>bank.filter(q=>q.topic===name);
assert.equal(bank.length,800);
for(const topic of ['国語','算数','理科','社会'])assert.equal(by(topic).length,200);
const kinds=new Set(['idiom','proverb','kanji','writing','readingKanji','writingKanji']);
for(const q of by('国語'))assert(kinds.has(q.kind)&&!q.question.includes('\n'),q.question);
assert.equal(by('国語').filter(q=>q.kind==='proverb').length,44);
const seen=new Set();
for(let i=0;i<800;i++){
 const q=draw();
 assert(!seen.has(q.question),q.question);seen.add(q.question);
 assert.equal(new Set(q.choices).size,3,q.question);
 assert.equal(q.choices.filter(x=>x===q.answer).length,1);
 for(const s of [q.question,...q.choices,q.note,...q.fig,...q.solve,G.lessonDrawing(q,true),G.lessonDrawing(q,false)]){
  assert(String(s).trim()&&!/undefined|NaN|Infinity|根を上げる/.test(s),q.question);
 }
}
const idioms='顔が広い 頭が下がる 口が堅い 耳が痛い 肩を落とす 首をかしげる 目を丸くする 鼻が高い 足を引っ張る 腕を磨く 胸を張る 気が置けない 手に余る 骨身にしみる 水に流す 油を売る 道草を食う 羽を伸ばす 音を上げる 歯が立たない 腹を割る 息をのむ 腰が重い 舌を出す 歯に衣着せぬ 目からうろこが落ちる 耳を疑う 手を焼く 口火を切る 背に腹はかえられぬ 金を惜しまない 心を鬼にする 足を洗う 気が引ける 胸に刻む 顔から火が出る 頭を抱える 口をそろえる 腕を組む 首を突っ込む 肩を並べる 鼻で笑う 息が合う 心に留める 力を貸す 身を粉にする'.split(' ');
const blanks=by('国語').filter(q=>q.question.includes('□に入る漢字'));
assert.equal(blanks.length,idioms.length);
for(const [i,q]of blanks.entries()){
 const word=q.question.match(/「(□[^」]+)」/)[1].replace('□',q.answer);
 assert.equal(word,idioms[i]);assert(q.note.includes(word)&&q.solve.includes(word));
}
for(const q of by('国語').filter(q=>q.kind==='writing')){
 const reading=by('国語').find(r=>r.kind==='kanji'&&r.question.includes('「'+q.answer+'」'));
 assert(q.question.includes('「'+reading.answer+'」'));
}
const expectedMath=[1200,1200,90,8,4.8,12,20,7,24.56,600,32,5,4,12,27,20];
const expectedScience=[];
for(let n=3;n<=10;n++){
 const m=n*10,front=40+n*5,nums=Array.from({length:6*n},(_,j)=>j+1);
 let cards=0,teams=0,paint=0;
 for(let a=0;a<n;a++)for(let b=0;b<n;b++)for(let c=0;c<n;c++){
  if(a&&new Set([a,b,c]).size===3&&c%5===0)cards++;
  if([a,b,c].filter(k=>k===0||k===n-1).length===2)paint++;
 }
 for(let a=0;a<n;a++)for(let b=a+1;b<n+3;b++)for(let c=b+1;c<n+3;c++)if(c>=n)teams++;
 const list=nums.map(k=>n+4*(k-1));
 expectedMath.push(100*n*(1.3*.9-1),(5*m+m)/.6,5*m-5*m*.12/.15,
  2*m/(5/8-3/8),nums.find(b=>4*(4*n-b+2)+2*(b-2)===10*n+4),4*n*3-4*n,
  front*n/25,(100*n-60*n)/(6*n-4*n)*4*n-60*n,(120*n-(70*2*n)%(120*n))/2,
  (1-n/(3*n)-n/(6*n))/(1/(3*n)+1/(6*n)),(2*n+6)/(2*n+12),
  (2*n)*(2*n+6)/4,2*(3.14*n+4*n),n*(3*n+9)/3,(3*n*m-n*m)/(2*m),paint,
  nums.filter(x=>(x%2===0)!==(x%3===0)).length,6*4*3*n-2*15*n,cards,teams,
  ((71+n)*6-(68+n)*4-6)/2,nums.find(j=>n+30+j===3*(n+j)),list.slice(n,n+5).reduce((a,b)=>a+b));
 expectedScience.push(m*1.5,10+m*.2,340*n/2,180-10*n,m*.6-m*.2,15*n/1.5,2*n/2,5*n*60/15,
  24-(500*(n-2)/100)*.6,m+5-8*m/(40/5),n+n,200+m-5*(n-2));
}
function check(q,expected){
 const num=s=>s.startsWith('時速')?parseFloat(s.slice(2)):s.includes('/')?parseFloat(s)/parseFloat(s.split('/')[1]):parseFloat(s);
 assert(Math.abs(num(q.answer)-expected)<1e-7,q.question+' '+q.answer+' vs '+expected);
 for(const v of [q.b,q.c])assert(Math.abs(num(v)-expected)>1e-7,q.question);
}
assert.equal(expectedMath.length,200);
by('算数').forEach((q,i)=>check(q,expectedMath[i]));
const sci=by('理科');
assert.equal(expectedScience.length,96);
sci.slice(-96).forEach((q,i)=>check(q,expectedScience[i]));
for(const [i,v]of [[0,60],[1,60],[4,25],[8,7]])check(sci[i],v);
for(const q of by('社会').filter(q=>q.kind==='history')){
 const years=q.values.map(Number);
 assert(years[0]<years[1]&&years[1]<years[2]);
}
console.log('PASS 800 unique questions, rendered clues and shuffled keys, 46 idioms, paired readings, 200 math and 100 science calculations');
// Run the actual three-question renderer and grading callbacks with a small DOM stub.
class Element{
 constructor(tag){this.tag=tag;this.style={};this.children=[];this.classList={add(){}};}
 appendChild(e){this.children.push(e);}
 replaceChildren(){this.children=[];}
 setAttribute(k,v){this[k]=v;}
 querySelector(){return this;}
 focus(){}
}
env.document={createElement:tag=>new Element(tag)};
G.stages=[{name:'テスト'}];G.story={};
const keys=new Map(bank.map(q=>[q.question,q]));
for(const kind of ['intro','clear'])for(const correct of [true,false]){
 // Start each independent pass at the beginning of a deck (800 is not divisible by 3).
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../../inu25d/src/83_travel_book.js'),'utf8'),env);
 const asked=new Set();
 for(let batch=0;batch<267;batch++){
  const panel=new Element('div'),ui=G.travelBook.show(panel,{kind},0),box=panel.children[0];
  for(let i=0;i<3;i++){
   const key=keys.get(box.children.find(e=>e.tag==='h3').textContent);
   asked.add(key.question);
   const pick=correct?key.answer:key.answer==='音'?'根':key.b;
   const button=box.children.find(e=>e.className==='choice'&&e.textContent.slice(2)===pick);
   assert(button,key.question);button.onclick();
   assert.equal(box['data-mark'],correct?'win':'retry');
   assert.equal(box.children.find(e=>e.className==='answer-key').textContent,'✓ 正解　'+key.answer);
   assert.equal(ui.advance(),i===2);
  }
 }
 assert.equal(asked.size,800);
}
console.log('PASS 3204 grading interactions, both correct and incorrect answers at intro and clear');
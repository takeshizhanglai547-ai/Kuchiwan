'use strict';
const {game}=require('./published_harness.cjs');
const {productionCamera}=require('./motion_projection_cpu.cjs');
const {readModule}=require('./input_cpu.cjs');
const assert=require('node:assert/strict'),vm=require('node:vm');
function fixture(hero='inu',w=390,h=844,enabled=true){
 const f=game(hero,{actualRig:true,foes:[34]});
 productionCamera(f,w,h);
 if(enabled)vm.runInContext(readModule('95_action_camera.js'),f.env.c);
 return f;
}
function use(f,input){
 let key=input;
 if(input==='throw'){
  f.key('KeyL');f.step();f.key('KeyL',false);f.step(3);
  f.motion('down');key='KeyJ';
 }
 if(input==='hadou'){f.motion('hadou');key='KeyJ';}
 f.key(key);f.step();f.key(key,false);
}
function project(f,p,dy=0){
 return new f.env.c.THREE.Vector3(p.x,p.y+dy,p.z).project(f.G.camera);
}
function log(f,n,check){
 const {G,p}=f,out=[];
 for(let i=0;i<n;i++){
  f.step();
  out.push([G.actionCamera?.kind||null,G.actionCamera?.scale||1,G.cam.x,G.cam.halfW]);
  assert(G.camera.matrixWorldInverse.elements.every(Number.isFinite));
  check?.(f,i);
 }
 return out;
}
for(const hero of ['inu','nuko','guard8','watch','mack','wanden','shima','kuro','genghis','trio']){
 for(const [key,type] of [['KeyH','special'],['KeyO','ultimate'],['throw','throw']]){
  const f=fixture(hero);use(f,key);
  const track=log(f,18);
  assert(track.some(([id,scale])=>id===type&&scale>1.16),hero+' '+key+' '+JSON.stringify(track.map(t=>t.slice(0,2))));
 }
}
console.log('PASS 10 heroes and 30 accepted combat actions');
for(const [key,kind]of [['KeyJ',null],['hadou','command'],['KeyH','special'],['KeyO','ultimate'],['throw','throw']]){
 const f=fixture(),g=fixture('inu',390,844,false);
 use(f,key);use(g,key);
 const on=log(f,165),off=log(g,165);
 assert.deepEqual(on.map(a=>a.slice(2)),off.map(a=>a.slice(2)),'unchanged spawn and stage bounds');
 assert.equal(JSON.stringify(f.trace().hits),JSON.stringify(g.trace().hits),'combat trace');
 assert.equal(on.at(-1)[0],null,'released view');
 const peak=Math.max(...on.map(v=>v[1]));
 if(!kind)assert.equal(peak,1);else assert(peak>1.14&&peak<1.91);
}
console.log('PASS close-up recovery, unchanged gameplay width, hit timing and damage');
for(const [w,h]of [[390,844],[1180,820],[844,390]]){
 const f=fixture('inu',w,h);
 use(f,'throw');
 let high=0;
 log(f,44,({G,p,foes},i)=>{
  if(G.actionCamera.kind!=='throw'||i<6)return;
  high=Math.max(high,p.y);
  for(const a of [p,foes[0]])for(const y of [0,a.height]){
   const q=project(f,a,y);assert(Math.abs(q.x)<1&&Math.abs(q.y)<1,w+' throw '+i+' '+q.toArray());
  }
 });
 assert(high>4);
}
console.log('PASS phone and tablet framing on ascent and impact');
{
 const f=fixture(),{G,p}=f;
 G.feedback={reduced:true,squash(){},pulse(){}};use(f,'KeyO');
 assert(log(f,15).every(a=>a[1]===1));
 G.feedback.reduced=false;
 const key=G.actionCamera;
 const other={team:0,x:p.x+3.1,y:0,z:0,height:1.4};
 G.coop={enabled:true,players:[p,other]};
 const wall={x:p.x+3.6,y:.8,z:0,dir:1,collapse:true,enemy:f.foes[0]};
 G.bus.emit('wallSlam',wall);
 for(let i=0;i<11;i++){G.cam.frame(1/60);G.bus.emit('wallSlam',wall);}
 assert.equal(key.kind,'wall');
 for(const a of [p,other,{x:wall.x,y:0,z:-2.8,height:3.5}])for(const y of [0,a.height]){
  const q=project(f,a,y);assert(Math.abs(q.x)<1&&Math.abs(q.y)<1,'co-op and wall '+q.toArray());
 }
 G.bus.emit('scene',{name:'map'});assert.equal(key.kind,null);assert.equal(key.scale,1);
}
console.log('PASS reduced motion, wall framing with two players and scene reset');
{
 const f=fixture('shima'),{G,p}=f;
 G.fx.cutinActive=true;use(f,'KeyO');
 const track=log(f,135,(_,i)=>{
  if(i===52)G.bus.emit('wallSlam',{x:p.x+3,y:1,z:0,dir:1});
  if(i===68)G.fx.cutinActive=false;
  if(i<90)assert(Math.abs(project(f,p,p.height).x)<1,'portrait camera follows rush');
 });
 assert(track.slice(69,83).some(a=>a[1]>1.54),'zoom visible after the portrait exits');
 assert.equal(G.actionCamera.kind,null);
}
console.log('PASS rapid dashes in portrait and reveal through the ultimate cut-in');

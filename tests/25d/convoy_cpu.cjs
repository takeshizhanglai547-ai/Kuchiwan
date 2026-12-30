'use strict';
const assert=require('node:assert/strict'),vm=require('node:vm');
const {readModule}=require('./input_cpu.cjs');
const {fixture,place,step}=require('./encounter_access_harness.cjs');
function install(f){
 for(const n of ['99_convoy','99_zy_encounter_arts'])
  vm.runInContext(readModule(n+'.js'),f.env.c,{filename:n});
}
function pose(e){
 e.rig.update(e,1/60);
 const root=e.rig.root;
 root.updateMatrixWorld(true);
 root.traverse(n=>assert(n.matrixWorld.elements.every(Number.isFinite)));
 assert(root.visible&&root.parent);
}
function fight(index,hero='inu'){
 const f=fixture(hero),{G}=f;
 install(f);
 G.stage.st.ptr=index;
 place(f,G.stages[0].waves[index].at);step(f);
 const a=G.stage.st.active;
 assert.equal(a.q[0].type,G.convoy.types[index-1]);
 a.q.length=1;a.then=null;
 step(f,18);
 const e=G.world.ents.find(v=>v.def?.convoy);
 assert(e&&e.entered&&!e.intangible&&!e.dead);
 assert.equal(e.manifest,'wanhei');
 return {...f,e};
}
for(const i of [1,2]){
 const f=fight(i,i===1?'inu':'mack'),{G,p,e}=f;
 assert.equal(e.rig.kit.crew.length,5);
 assert.equal(e.rig.kit.rotors.length,i===2?2:0);
 assert.equal(e.rig.kit.wheels.length,i===1?6:0);
 step(f,24);pose(e);
 if(i===2)assert(e.y<1.1,'low pass is reachable');
 const wrecks=[];
 G.bus.on('wreck',d=>wrecks.push(d));
 for(let k=0;k<35&&!e.dead;k++){
  place(f,e.x+(e.x>p.x?-1.16:1.16),e.z);
  p.face=f.n.player.facing=Math.sign(e.x-p.x);
  f.key('KeyJ');step(f);f.key('KeyJ',false);step(f,31);
 }
 assert(e.dead,'ordinary attacks destroy '+e.type);
 assert.equal(wrecks.length,1);
 assert.equal(wrecks[0].ent,e);
 step(f,35);
 assert(e.happy&&e.rig.rescued);
 assert.equal(G.foesAlive(),0);
 assert(!G.stage.st.locked);
 assert(!G.errors.length);
 console.log('PASS '+e.type+' normal attacks, wreck, puppy rescue, arena unlock');
}
for(const i of [1,2]){
 const f=fight(i),{G,e}=f;
 const rounds=[];
 G.bus.on('shoot',d=>{if(d.ent===e)rounds.push(d.kind);});
 step(f,350);
 assert(rounds.includes(i===1?'ball':'grenade'),e.type+' firing');
 assert.equal(G.world.ents.filter(v=>v.team===1&&v.type==='wanhei').length,1);
 assert(!e.rig.kit.crew[3].visible);
 step(f,90);
 assert.equal(G.world.ents.filter(v=>v.team===1&&v.type==='wanhei').length,1);
 assert(!G.errors.length);
 console.log('PASS '+e.type+' volley and one-time disembarkation');
}
{
 const f=require('./snail_campaign_harness.cjs').setup('inu',true,true),{G,p}=f;
 install(f);
 const models=new Set();
 for(let i=0;i<G.stages.length;i++){
  G.game.stageIndex=i;G.stage.load(i);
  for(let q=0;q<3;q++){
   const st=G.stage.st;st.ptr=st.seq.findIndex(ev=>ev.kind==='wave'&&ev.idx===q);st.active=null;st.locked=false;
   p.x=st.seq[st.ptr].at;G.stage.tick();
   const a=st.active;
   if(q===0){assert(!a.transport);continue;}
   assert.equal(a.q[0].type,G.convoy.types[q-1]);
   assert(G.foes.types[a.passenger]);
   for(let t=0;t<16;t++)G.stage.tick();
   const e=G.world.ents.find(v=>v.def?.convoy);
   assert(e);pose(e);
   const kit=e.rig.kit;
   assert(kit.crew.every(m=>m.visible));
   assert(!e.localMove);
   models.add(JSON.stringify([e.type,e.rig.style]));
   G.combat.publishedDefeat(e,{src:p,dir:1});
   for(let k=0;k<15;k++){G.foes.tick(e);G.convoy.tick();pose(e);
    for(const m of e.rig.kit.body.children)assert(m.scale.x>=0&&m.scale.x<=1,'wreck must not grow or invert');
   }
   assert(e.wrecked);
   assert(kit.crew[0].position.y>1.5);
   assert.equal(G.foesAlive(),0);
   G.world.remove(e);
  }
  G.stage.unload();
 }
 assert.equal(models.size,120);
 assert(!G.errors.length);
 console.log('PASS 120 vehicle designs, all stages, intact first wave, finite transforms');
}

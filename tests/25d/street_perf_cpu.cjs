'use strict';
const assert=require('node:assert/strict'),vm=require('node:vm');
const {readModule}=require('./input_cpu.cjs');
const {G,p,env}=require('./snail_campaign_harness.cjs').setup('inu',true,true);
for(const n of ['99_breakable_outposts','99_convoy','99_scenery_damage','99_rubble'])
 vm.runInContext(readModule(n+'.js'),env.c,{filename:n});
G.sceneName='play';
const T=env.c.THREE,cam=new T.PerspectiveCamera(30,390/844,.1,128),pitch=17*Math.PI/180;
function cost(root,filter){
 let draws=0,count=0;
 root.traverseVisible(m=>{
  if(!m.isMesh||filter&&!filter(m))return;
  if(m.isInstancedMesh&&!m.count)return;
  count+=(m.geometry.index||m.geometry.attributes.position).count/3*(m.isInstancedMesh?m.count:1);
  draws++;
 });
 return [count,draws];
}
const full={};
function checkPiece(piece,bin,s){
 const g=piece.m.geometry;
 let io=0,vo=0;
 for(const row of bin){
  const source=row.geo.attributes.position, baked=g.attributes.position;
  for(let i=0;i<row.nv;i+=17){
   for(const [axis,read] of [['x','getX'],['y','getY'],['z','getZ']]){
    const from=source[read](i+row.vo);
    assert(Math.abs((baked[read](i+vo)+s[axis]+piece.m.position[axis])-from)<.0001);
   }
  }
  for(let i=0;i<row.count;i++){
   const expected=row.saved[i]-row.vo+vo;
   assert.equal(g.index.array[io++],expected);
   assert(expected>=vo&&expected<vo+row.nv,'no triangle crosses section boundaries');
  }
  vo+=row.nv;
 }
 assert.equal(io,g.index.count);assert.equal(vo,g.attributes.position.count);
}
for(const tier of [0,1,2]){
 G.quality.tier=tier;
 let worst=0,truck=0,plane=0,geometry=0,calls=0,facade=0,setup=0,hits=0,collapse=0;
 const levels=[0,9,16,21,32,51];
 for(const i of levels){
  G.game.stageIndex=i;G.stage.load(i);
  const st=G.stage.st;
  p.x=st.seq[0].at;G.stage.tick();G.cam.x=p.x;
  let t=performance.now();G.structures.tick();setup+=performance.now()-t;
  const pair=G.structures.pair;
  assert.equal(pair.length,2);
  assert.equal(pair[0].exterior.o.geometry,pair[1].exterior.o.geometry);
  let disposals=0;
  pair[0].exterior.o.geometry.addEventListener('dispose',()=>disposals++);
  const [tris,draws]=cost(pair[0].root);facade+=tris;calls+=draws;
  const group=G.stage.env.root;
  group.updateMatrixWorld(true);
  cam.position.set(p.x,1.1+Math.sin(pitch)*27,Math.cos(pitch)*27);cam.lookAt(p.x,1.1,0);cam.updateMatrixWorld(true);
  const frustum=new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse));
  geometry+=cost(group,m=>/^(solid|hull|deco|glow|far)/.test(m.name)&&(!m.frustumCulled||frustum.intersectsObject(m)))[0];
  for(const air of [0,1]){
   const v=G.convoy.build(!!air,G.stages[i]);const tri=cost(v.root)[0];
   if(air)plane+=tri;else truck+=tri;
   worst=Math.max(worst,tri);
   v.dispose();
  }
  for(const s of G.sceneryDamage.sites)if(!s.broken&&s.kind==='house'){
   t=performance.now();G.sceneryDamage.sweep({fromX:s.x,toX:s.x,y:.64,z:0,dir:1,power:2});collapse+=performance.now()-t;
   assert(s.broken);hits++;
   assert(s.pieces.length>0);
   for(const piece of s.pieces)checkPiece(piece,s.bins[piece.j],s);
  }
  G.stage.unload();
  assert.equal(disposals,1,'one cleanup per shared vault shell');
 }
 const avg=k=>Math.round(k/levels.length);
 assert(calls<=2*levels.length,'at most two visible draws per intact vault');
 if(!tier)Object.assign(full,{truck,plane,facade,geometry});
 else{
  assert(truck<full.truck*.4&&plane<full.plane*.4);
  assert(geometry<full.geometry*.55&&facade<full.facade*.65);
 }
 // Timings are informational only; stable GPU budget checks are above.
 console.log(JSON.stringify({tier,vault:avg(facade),vaultDraws:avg(calls),truck:avg(truck),plane:avg(plane),worstVehicle:worst,portraitScenery:avg(geometry),msPerPair:avg(setup),msPerBreak:+(collapse/hits).toFixed(2)}));
}
assert.deepEqual(Array.from(G.errors),[]);

'use strict';
const assert=require('node:assert/strict');
const {setup}=require('./snail_campaign_harness.cjs'),{readModule}=require('./input_cpu.cjs'),vm=require('node:vm'),f=setup('inu',true),{G,p}=f;for(const file of ['99_terrain_routes','99_world_steps','99_z_crossings','99_zz_adventure_paths','99_zz_landmarks','99_zzz_encounter_access'])vm.runInContext(readModule(file+'.js'),f.env.c);
for(const file of ['school_japanese','school_math','school_science','school_society','school_visuals','travel_book'])vm.runInContext(readModule('83_'+file+'.js'),f.env.c);
const deck=Array.from({length:800},()=>G.travelBook.draw());
assert.equal(new Set(deck.map(q=>q.question)).size,800,'repeat');
for(let i=0;i<800;i+=5)assert.equal(new Set(deck.slice(i,i+5).map(q=>q.topic)).size,4,'five questions');
for(const q of deck)for(const done of [true,false]){
 const html=G.lessonDrawing(q,done);
 assert(html.includes('lesson-flow')&&!/undefined|NaN|Infinity/.test(html),q.question);
}
for(let i=0;i<deck.length;i+=4)assert.deepEqual(deck.slice(i,i+4).map(q=>q.topic).sort(),['国語','算数','理科','社会'].sort(),'balance');
for(let i=1;i<deck.length;i++)assert.notEqual(deck[i].topic,deck[i-1].topic);
for(const file of ['86_market_style','86_treasure','88_weapon_handles'])vm.runInContext(readModule(file+'.js'),f.env.c);
const icons=new Set(Array.from(G.handles.book.values(),w=>G.treasures.icon(w)));
assert(!icons.has('')&&icons.size===118,'unique weapons');
assert.equal(G.treasures.slots.size,158,'wardrobe');
for(const [id] of G.treasures.slots)assert(G.treasures.icon({id}).includes('cham-jewel'));
for(const q of deck){assert(q.note&&q.choices.includes(q.answer));assert.equal(new Set(q.choices).size,3);}
const sig=new Set();
for(const r of G.platforms.profiles){
 G.stage.load(r.index);G.story.reset();
 assert(r.platforms.some(p=>p.role==='refuge'),'missing ledge '+r.index);
 const t=G.landmarks.live[0];assert(t,'missing trap '+r.index);
 sig.add(t.k+'-'+t.v);
 for(const trap of r.landmarks)assert(!r.platforms.some(q=>['gate','rock','loft'].includes(q.role)&&Math.abs(trap.x-q.x)<q.w/2+.12&&Math.abs(trap.z-q.z)<q.d/2),'blocked warning');
 const dmg=G.combat.damage;let hits=0;
 G.combat.damage=()=>{hits++;return true;};
 G.paused=false;G.hitStop=0;G.game.cutinT=0;
 for(let i=1;i<=98;i++){
  p.x=t.x+(t.k===0?1.2*Math.cos(i*2*Math.PI/t.period):0);p.z=t.k===0||t.k===6?-.2+1.54*Math.sin(i*2*Math.PI/t.period):t.z;p.y=t.y;
  G.landmarks.step();if(i<72)assert.equal(t.hits.size,0,'warning');
 }
 assert(hits>=1&&t.hits.has(p),'contact '+r.index);G.combat.damage=dmg;
 G.stage.unload();assert.equal(G.landmarks.live.length,0);
}
assert.equal(sig.size,56,'unique stage pattern');
const env=require('./motion_visual_cpu.cjs').scene('nuko',false,[]);
for(const file of ['62_elemental_fx','62_magic_layers'])vm.runInContext(readModule(file+'.js'),env.env.c);
const game=env.G;
for(const kind of ['fire','lightning','ice','tornado']){
 const e=game.elementalFx.emit(kind,5,.1,0);game.fx.frame(.15);
 assert(e.aura?.material.uniforms.fade.value>0,'lit '+kind);
 if(kind==='ice')assert.equal(e.shards.count,13);
 game.fx.frame(2);assert(e.disposed&&!e.root.parent,'cleanup');
}
console.log('PASS 800 questions, 158 illustrations, 56 traversals with warnings, contact, refuges and disposal, four magic layers');

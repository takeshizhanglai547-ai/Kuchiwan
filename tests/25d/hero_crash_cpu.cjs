'use strict';
const vm=require('node:vm'),assert=require('node:assert/strict');
const {fixture,place,step}=require('./encounter_access_harness.cjs');
const {ready}=require('./adventure_repair_harness.cjs');
const {readModule}=require('./input_cpu.cjs');
function fight(hero,dir,offset=3.2){
 const f=fixture(hero,0,12),{G,p,n}=f,events=[];
 for(const mod of ['99_breakable_outposts','99_hero_crash','99_z_impact_ground','99_impact_events'])
  vm.runInContext(readModule(mod+'.js'),f.env.c,{filename:mod});
 place(f,G.stages[0].waves[0].at);step(f);
 const a=G.stage.st.active;a.q=[];a.then=null;
 const wall=dir>0?a.lockB:a.lockA;
 place(f,wall-dir*offset);
 const e=ready(f,'wanhei',p.x-dir*1.5);
 e.hp=e.maxHp=600;e.cool=1000;
 G.bus.on('heroCrash',ev=>events.push({...ev,t:n.clock}));
 p.inv=n.player.invuln=0;
 return Object.assign(f,{a,e,wall,events,house:G.structures.pair[dir>0?1:0]});
}
function launch(f,dir,options={}){
 const {G,p,n}=f;
 assert(G.combat.damage(p,10,{dir,power:2,...options}));
 assert.equal(n.player.state,'down');
 assert(p.hurtPresentation.crash);
 G.heroCrash.tick();
 assert.equal(f.events.length,0,'the damage tick is not a collision');
 return p.hp;
}
for(const dir of [1,-1]){
 const f=fight(dir===1?'inu':'mack',dir),{p,n,G,house,events,wall}=f;
 const hp=launch(f,dir),points=[];
 if(dir===1){
  G.bus.emit('bossGrabThrow',{boss:f.e,player:p});G.impactEvents.tick();
  assert.equal(G.craters.offset(p.x,p.z),0,'no premature crater at release');
 }
 for(let t=0;t<86;t++){
  step(f);assert(p.hp>=hp,'no second HP loss on impact');points.push([p.x,p.y,n.player.state,p.rig.st.P.roll]);
 }
 assert.deepEqual(events.map(e=>e.kind),['wall','ground']);
 const [hit,ground]=events;
 assert.equal(hit.x,wall);
 assert((ground.x-hit.x)*dir<-.58,'rebound');
 assert(G.craters.offset(ground.x,ground.z)<-.25);
 assert.equal(house.damage,2);assert(house.chest.o.visible);
 assert.equal(n.player.state,'idle');assert(p.hp>=hp);
 assert(points.every(a=>Number.isFinite(a[0]+a[1]+a[3])));
 assert(!G.errors.length);
 console.log('PASS '+p.type+' wall smash, rebound, one crater and normal recovery');
}
{
 const f=fight('kuro',1,7.2),{p,G,n,events}=f;
 const x=p.x+1.45;
 G.sceneryDamage={tick(){},attack(){},depth(){return 0;},sweep(d){
  assert(d.hero&&d.actor===p&&d.dir===1&&d.power===2);
  return d.fromX<x&&d.toX>=x;
 }};
 const before=launch(f,1);
 const rolls=[];
 for(let i=0;i<100;i++){step(f);rolls.push(Math.abs(p.rig.st.P.roll));}
 assert.deepEqual(events.map(e=>e.kind),['scenery','ground']);
 assert(Math.max(...rolls)>6,'airborne somersault');
 assert(p.hp>=before);assert.equal(n.player.state,'idle');
 console.log('PASS real launch sweeps scenery and tumbles to ground');
}
{
 const f=fight('inu',1,7.2),{p,G,n,events}=f;
 launch(f,1);step(f,12);
 f.key('Space');step(f);f.key('Space',false);
 assert(n.player.recovUsed||n.player.state!=='down');
 step(f,70);assert.equal(events.length,0,'air recovery prevents impact');
 assert.equal(G.craters.offset(p.x,p.z),0);
 console.log('PASS recovery avoids the crash');
}
{
 const f=fight('shima',1),{G,n,p,events}=f;
 G.combat.damage(p,4,{power:1,dir:1});step(f,70);
 assert.equal(events.length,0,'light recoil');
 p.inv=n.player.invuln=0;launch(f,1);
 G.bus.emit('revive',{ent:p});step(f,80);
 assert.equal(events.length,0,'revive clears stale launch');
 console.log('PASS minor impacts and revive suppressed');
}
{
 const f=fixture('inu'),{G,env}=f,c=env.c;
 const create=c.document.createElement;c.document.createElement=tag=>{const e=create(tag);e.dataset={};return e;};
 for(const file of ['91_same_screen_coop','99_hero_crash'])vm.runInContext(readModule(file+'.js'),c);
 G.coop.enable('inu','mack');G.debug.play('inu',0,'hard');G.story.reset();
 const [a,b]=G.coop.players,na=G.published.native(a),nb=G.published.native(b);
 Object.assign(f,{p:a,n:na});
 const impacts=[];
 G.bus.on('heroCrash',({ent,kind})=>impacts.push([ent,kind]));
 b.inv=nb.player.invuln=0;
 assert(G.combat.damage(b,10,{dir:1,power:2}));const hp=a.hp;
 step(f,63);
 assert.equal(impacts.length,1);assert(impacts[0][0]===b&&impacts[0][1]==='ground');
 assert.equal(a.hp,hp);assert.equal(na.player.state,'idle');assert(!a.hurtPresentation);
 assert.equal(nb.player.state,'idle');assert(!G.errors.length);
 console.log('PASS P2 landing and P1 ownership');
}

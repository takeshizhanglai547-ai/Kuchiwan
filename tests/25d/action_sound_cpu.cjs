'use strict';
const {scene}=require('./motion_visual_cpu.cjs'),{readModule}=require('./input_cpu.cjs'),{environment}=require('./audio_expansion_cpu.cjs');
const vm=require('node:vm'),assert=require('node:assert/strict'),crypto=require('node:crypto');
function fixture(hero='mack',sound=true,foes=[180]){const f=scene(hero,false,foes),heard=[];f.env.c.document.hidden=false;f.G.audio={sfx:(name,opts)=>heard.push({name,opts,tick:f.G.time.tick})};
 vm.runInContext(readModule('62_elemental_fx.js'),f.env.c);
 if(sound){vm.runInContext(readModule('71_action_sound.js'),f.env.c);f.G.bus.on('shoot',d=>f.G.actionSound.shot(d));}
 return {...f,heard};
}
for(const [slot,launch,blast]of [['fwd','bazookaLaunch','bazookaBlast'],['hadou','grenadeLaunch','grenadeBlast'],['up','grenadeLaunch','grenadeBlast'],['du','shotgun',null],['dp','gunshot',null]]){
 const f=fixture(),b=fixture('mack',false);for(const x of [f,b]){x.motion(slot);x.key('KeyJ');x.step();x.key('KeyJ',false);for(let i=0;i<220;i++){x.step();x.G.fx.frame(1/60);}}
 const shot=f.heard.find(x=>x.name===launch);assert(shot,slot+' real native launch sound');
 if(blast){const impact=f.heard.find(x=>x.name===blast);assert(impact,slot+' impact sound');assert(impact.tick>shot.tick+2,'explosion belongs to real impact, not launch');}
 assert.deepEqual(JSON.parse(JSON.stringify(f.trace())),JSON.parse(JSON.stringify(b.trace())),'sound must not alter combat timing/damage');
 console.log('PASS native Mack '+slot+' '+launch+(blast?' then '+blast:''));
}
{
 const f=fixture('mack',true,[]);f.motion('hadou');f.key('KeyJ');f.step();f.key('KeyJ',false);for(let i=0;i<160;i++){f.step();f.G.fx.frame(1/60);}
 const launch=f.heard.find(x=>x.name==='grenadeLaunch'),ground=f.heard.filter(x=>x.name==='grenadeBlast');assert(launch);assert(ground.length>=1,'split grenades must sound on empty ground without a target');assert(ground.every(x=>x.tick>launch.tick+10));assert(ground.length<=2,'near-simultaneous cluster blasts share an envelope');console.log('PASS actual split grenade ground detonations without any enemy collision');
}
for(const [slot,name]of [['down','fireIgnite'],['up','windVortex'],['du','lightningStrike'],['dash','beamFire']]){
 const f=fixture('nuko');f.motion(slot);f.key('KeyJ');f.step();f.key('KeyJ',false);for(let i=0;i<230;i++){f.step();f.G.fx.frame(1/60);}
 assert(f.heard.some(x=>x.name===name),'actual Nuko '+slot+' sound '+name);console.log('PASS native Nuko '+slot+' '+name);
}
{
 const f=fixture(),{G}=f;const wind=G.elementalFx.emit('tornado',4,0,0,{life:160});
 for(let i=0;i<60;i++){G.time.tick++;G.fx.frame(1/60);}assert(f.heard.filter(x=>x.name==='windVortex').length>=3,'wind sustains while alive');
 G.paused=true;const n=f.heard.length;for(let i=0;i<60;i++){G.time.tick++;G.fx.frame(1/60);}assert.equal(f.heard.length,n);G.paused=false;
 G.bus.emit('scene',{});assert(wind.disposed);for(let i=0;i<60;i++){G.time.tick++;G.fx.frame(1/60);}assert.equal(f.heard.length,n,'no sustain after scene disposal');
 G.time.tick+=10;G.elementalFx.emit('fire',6,0,0,{life:30});for(let i=0;i<80;i++){G.time.tick++;G.fx.frame(1/60);}const end=f.heard.length;G.fx.frame(1);assert.equal(f.heard.length,end,'expired fire stops renewing');
 G.time.tick+=10;const charge=()=>G.actionSound.native(f.p,{state:'nrailchg'});charge();assert(f.heard.some(x=>x.name==='beamCharge'));for(let i=0;i<120;i++)charge();assert.equal(f.heard.filter(x=>x.name==='beamCharge').length,1,'one envelope per charge interval');
 f.env.c.document.hidden=true;G.time.tick+=100;charge();assert.equal(f.heard.filter(x=>x.name==='beamCharge').length,1,'hidden game cannot renew sound');
 console.log('PASS tick-driven sustain, charge throttle, pause, hidden, expiry and scene cleanup');
}
{
 const f=fixture(),{G}=f;const enemy=G.makeEnt({team:1,x:4,z:0,hp:20});G.world.add(enemy);
 G.combat.shoot({owner:enemy,x:4,y:.1,z:0,vy:-.1,vx:0,life:50,boom:{r:1,dmg:1},kind:'grenade'});assert(!f.heard.some(x=>x.name==='grenadeBlast'));
 for(let i=0;i<10;i++)f.step();assert(f.heard.some(x=>x.name==='grenadeBlast'),'real enemy projectile ground impact');
 const n=f.heard.length;G.combat.shoot({owner:enemy,x:4,y:3,z:0,life:50,boom:{r:1,dmg:1}});G.combat.clear();assert.equal(f.heard.length,n,'scene clearing projectiles never explodes');
 console.log('PASS enemy grenade explodes on impact and silent cleanup stays silent');
 for(const [element,name]of [['fire','fireIgnite'],['slash','slash'],['pop','pop']]){G.time.tick+=10;G.bus.emit('weaponExplosion',{ent:enemy,x:4,element});assert.equal(f.heard.at(-1).name,name,'elemental/magic impacts retain their own material');}
}
(async()=>{
 const e=environment(),a=e.G.audio;Object.assign(e.G,{time:{tick:0},U:{clamp:(x,a,b)=>Math.max(a,Math.min(b,x))},fx:{}});vm.runInContext(readModule('71_action_sound.js'),e.c);a.init();
 e.G.bus.emit('shoot',{ent:{type:'mack',team:0},origin:{hero:'mack',move:'mkBazooka'},x:3});assert.equal(e.constructed,0,'new actions still require trusted audio unlock');a.unlock();await Promise.resolve();a.bgm(null);e.advance(2);
 for(const name of ['fireIgnite','fireRoar','windVortex','lightningStrike','beamCharge','beamFire','beamHum','beamShot','gunshot','machinegun','shotgun','bazookaLaunch','bazookaBlast','grenadeLaunch','grenadeBlast']){assert(a.sfxNames.includes(name));a.sfx(name);e.advance(1.6);assert.equal(a.stats().liveSfx,0,name+' nodes release');assert.equal(a.stats().nDup,0);}
 const heard=[];e.G.actionSound.shot=d=>{heard.push(d);return true;};const before=a.stats().made;e.G.bus.emit('shoot',{kind:'beam'});assert.equal(heard.length,1);assert.equal(a.stats().made,before,'dedicated routing suppresses the generic shoot layer');
 const signatures=new Set(),ensembles=new Set();for(let i=1;i<=51;i++){
  const s=a.debug.score('stage'+i),b=a.debug.score('boss'+i),r=a.debug.score('boss'+i+'_phase2');for(const q of [s,b,r])assert.equal(q.warn.length,0);
  assert(r.bpm>=b.bpm+20,'phase two tempo rises substantially');assert(b.bpm>s.bpm);
  const lead=s.steps.flatMap((ev,step)=>(ev||[]).filter(x=>x.c==='lead').map(x=>[step,x.m,x.d]));const sig=crypto.createHash('sha256').update(JSON.stringify(lead)).digest('hex');assert(!signatures.has(sig),'51 stages have distinct actual melodies');signatures.add(sig);
  const parts={};for(const ev of s.steps.slice(0,128))for(const x of ev||[]){(parts[x.c]??=new Set()).add(x.i);}
  const voices=Object.entries(parts).map(([c,v])=>[c,[...v].sort()]);
  const rhythm=s.steps.slice(0,16).map(ev=>ev?.filter(x=>['drum','chord','bass'].includes(x.c)).map(x=>[x.c,x.i,x.c==='drum'?x.m:x.d]));
  ensembles.add(JSON.stringify({voices,rhythm}));
 }assert(ensembles.size>=40,'stages must also differ in emitted instruments and rhythm');
 for(const n of [50,51])assert(a.debug.score('boss'+n+'_phase3').bpm>a.debug.score('boss'+n+'_phase2').bpm);
 for(const n of ['final','final2','final3'])assert(a.debug.score(n+'_phase2').bpm>=a.debug.score(n).bpm+20);
 assert.equal(e.errors.length,0);console.log('PASS 15 finite SFX voice lifecycles, gesture gate, no duplicate generic shot; 51 distinct stage scores/ensembles, phase-two acceleration and phase-three escalation');
})().catch(e=>{console.error(e);process.exitCode=1;});

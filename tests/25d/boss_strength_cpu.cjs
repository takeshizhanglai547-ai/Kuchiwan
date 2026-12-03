'use strict';
const {fixture}=require('./boss_combat_harness.cjs'),{readModule}=require('./input_cpu.cjs'),vm=require('node:vm'),assert=require('node:assert/strict');
function arena(hero='inu'){const f=fixture(hero);for(const file of ['43_snail_campaign.js','43_snail_models.js'])vm.runInContext(readModule(file),f.env.c);f.G.cam.x=10;f.G.cam.halfW=10;return f;}
const types=Object.entries(arena().G.foes.types).filter(([,d])=>d.boss).map(([id])=>id);assert.equal(types.length,50);
if(require.main===module){
for(const coop of [false,true])for(const frenzy of [false,true]){
 const f=arena(),{G}=f;G.coop={enabled:coop,players:[f.p]};G.game.diff.frenzy=frenzy;G.game.diff.foeHp=frenzy?1.78:1;
 for(const type of types){const b=f.spawn(type),base=Math.round(b.def.hp*G.game.diff.foeHp*2.02*(coop?1.4:1));
  assert(b.maxHp>=base*(coop?1.9:frenzy?1.8:1.65)-1,type+' substantial increase from previous release');const hp=b.hp,mul=b.hpMul;G.encounterBalance.apply(b);assert.equal(b.hp,hp);assert.equal(b.hpMul,mul);G.world.remove(b);
 }
}console.log('PASS 200 real boss spawns: all 50 types, normal/frenzy and solo/co-op; durability rises once');
{
 const f=arena(),{G,p}=f;
 for(const type of types){const b=f.spawn(type);b.hp=b.maxHp=100000;b._frenzyForm=1;b.introDone=true;
  for(const stage of ['idle','pending','active']){
   b.state=stage==='idle'?'idle':'act';b.atk=b.pending=null;const move={id:'commit-probe',len:300,anim:'swipe'};if(stage==='pending')b.pending={def:move,t:90};if(stage==='active')G.combat.start(b,move);const pending=b.pending,atk=b.atk;
   G.hitStop=0;const hp=b.hp;for(let i=0;i<8;i++){G.time.tick++;assert(G.combat.damage(b,4,{src:p,power:3,crit:true,up:.6}));}
   assert(b.hp<hp,type+' armour is not invulnerability');assert.equal(b.pending,pending,type+' warning survives finisher/crit');assert.equal(b.atk,atk,type+' active attack survives finisher/crit');assert.equal(b.state,stage==='idle'?'idle':'act');assert.equal(G.hitStop,0,'armour cannot globally freeze a living boss');assert(!b.publishedReactive);
   if(pending){G.foes.tick(b);assert.equal(pending.t,89);}if(atk){G.combat.tick();assert.equal(atk.t,1);}
  }G.world.remove(b);
 }
}console.log('PASS all 50 bosses take damage while idle, telegraphing and attacking, including critical/heavy melee, without stagger or global hitstop');
for(const [hero,finish]of [['inu','c4'],['shima','sc5'],['nuko','mgshot'],['guard8','gh3'],['watch','wc4'],['wanden','wd4'],['mack','mk6'],['kuro','kuro3']]){
 const f=arena(hero),{G,p,n}=f,b=f.spawn('garm',1);b.hp=b.maxHp=100000;b._frenzyForm=1;b.introDone=true;n.player.level=12;
 let frozen=0,reactive=0;for(let i=0;i<180;i++){
  // Controlled contact fixture keeps every hit of the actual normal chain in
  // range; it makes no claims about human combat survival or approach AI.
  b.x=p.x+1;b.z=p.z;b.y=0;b.vx=b.vz=0;if(i%8===0)f.key('KeyJ');if(i%8===1)f.key('KeyJ',false);f.step();frozen+=G.hitStop;reactive+=!!b.publishedReactive;
 }
 assert(f.trace().actions.some(a=>a.id===finish),hero+' actual complete normal chain');assert(f.trace().hits.length>=4);assert(b.hp<100000);assert.equal(frozen,0,hero+' normal chain does not stop boss time');assert.equal(reactive,0,hero+' finisher cannot take over boss reactions');assert.equal(n.clock,180);
 console.log('PASS '+hero+' Lv12 actual normal chain through '+finish+': full damage, no boss stagger/time freeze');
}
{
 const f=arena(),{G,p}=f,b=f.spawn('lap2Boss1',1);b.cool=150;b.hp=b.maxHp=100000;b._frenzyForm=1;let retaliation=null;
 G.bus.on('bossRetaliation',d=>{if(d.boss===b)retaliation={move:d.move,tick:G.time.tick};});
 for(let i=0;i<40&&!b.pending;i++){G.combat.damage(b,1,{src:p,power:1});f.step();}
 assert(retaliation,'four repeated melee hits advance an actual authored boss attack');assert(b.pending);assert(b.def.roundMoves.includes(b.pending.def),'retain individual boss move');assert(b.pending.t>=18,'counter remains telegraphed');const pending=b.pending;
 for(let i=0;i<10;i++)G.combat.damage(b,1,{src:p,power:3});assert.equal(b.pending,pending,'further mashing cannot cancel counter warning');
 // A new hit cannot shorten the explicitly reserved post-attack interval.
 b.pending=null;b.atk=null;b.state='idle';b.cool=100;b._meleePressure=8;b._meleeLast=G.time.tick;b._meleeNext=0;b._bossRecoveryUntil=G.time.tick+28;G.bossDefense.tick(b);assert.equal(b.cool,100);
 b._bossRecoveryUntil=G.time.tick;G.bossDefense.tick(b);assert(b.cool<=6);
 const pressure=b._meleePressure;G.bus.emit('bossFrenzyStart',{boss:b});assert.equal(b._meleePressure,0);assert(pressure>0);console.log('PASS real authored retaliation, minimum warning, preserved recovery and phase reset');
}
{
 const f=arena(),{G,p}=f,b=f.spawn('garm',1);b.hp=b.maxHp=100000;b._frenzyForm=1;b.introDone=true;
 assert(!G.bossDefense.steady(b,{grab:true,power:3}),'grabs remain a tactical opening');assert(!G.bossDefense.steady(b,{armorBreak:true,power:3}),'deliberate idle melee ultimate can break stance');
 assert(G.bossDefense.steady(b,{projectile:true,power:3}),'projectile ultimate never stunlocks');G.combat.damage(b,100001,{src:p,power:3});assert(b.dead);assert(G.hitStop>0,'true defeat retains impact');
 const minor=f.spawn('wanhei',1);minor.armorHitsLeft=0;G.hitStop=0;G.combat.damage(minor,1,{src:p,power:1});assert(G.hitStop>0,'regular foe feedback unchanged');console.log('PASS grab/ultimate opening, real lethal defeat and ordinary foe feedback');
}
const rows=[];for(const type of ['garm','lap2Boss1','lap3Boss1','lap4Boss1','lap5Boss1','lap6Boss5','lap7Boss1','lap8Boss5']){
 const f=arena(),{G,p,n}=f;G.seed(1337);const b=f.spawn(type,1.1);b.cool=0;b.hp=b.maxHp=100000;b._frenzyForm=1;n.player.hp=n.player.maxHp=p.hp=p.maxHp=100000;n.player.invuln=p.inv=0;
 let hits=0,retaliations=0,attackTicks=0,reactive=0;const moves=new Set();G.bus.on('hit',d=>{if(d.target===b&&d.dmg>0)hits++;});G.bus.on('bossRetaliation',d=>{if(d.boss===b)retaliations++;});
 for(let i=0;i<1200;i++){if(i%8===0)f.key('KeyJ');if(i%8===1)f.key('KeyJ',false);f.step();reactive+=!!b.publishedReactive;if(b.atk){attackTicks++;moves.add(b.atk.def.id);}}
 assert(hits>=5);assert(retaliations>=1,type+' retaliates during actual attack-button mashing');assert(100000-p.hp>=20,type+' retaliation actually damages attacker');assert(attackTicks>200);assert.equal(reactive,0);
 rows.push({type,hits,retaliations,attackTicks,damageReceived:100000-p.hp,moves:[...moves]});console.log('PASS '+type+': '+retaliations+' retaliation commits; '+(100000-p.hp)+' real incoming damage under J-only pressure');
}console.log('PASS 8 journey representatives / 1200 ticks each, fixed seed, real native attack inputs and boss AI; high observation HP only keeps both combatants alive for measurement');
}
module.exports={arena};

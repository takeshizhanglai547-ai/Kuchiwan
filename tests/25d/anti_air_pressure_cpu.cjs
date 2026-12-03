'use strict';
const assert=require('node:assert/strict'),{fixture}=require('./boss_combat_harness.cjs');
for(const type of ['wanhei','thrower','sniper','mecha','lap2Boss1','garm','lap7Boss9']){
 const {G,p,n,spawn,key,step}=fixture('mack');assert(G.foes.types[type]);
 const b=spawn(type,type==='garm'?7:1.4);b.hp=b.maxHp=100000;b._frenzyForm=1;b.cool=0;
 n.player.z=180;n.player.state='jump';n.player.vz=0;p.y=3;p.onGround=false;p.inv=n.player.invuln=0;
 let warnings=0,first=0,kind;G.bus.on('antiAir',d=>{if(d.boss===b){warnings++;first||=G.time.tick;kind=d.kind;}});
 const hp=p.hp;key('ArrowDown');
 for(let i=0;i<160&&!p.dead;i++){
  if(n.player.state==='jump'){n.player.z=180;n.player.vz=0;p.y=3;p.onGround=false;}
  if(i%8===0)key('KeyJ');if(i%8===1)key('KeyJ',false);step();
 }
 assert(warnings>0,type+' counters continuous actual Mack downward shots');assert(first<70,type+' reacts before the long aerial volley ends');
 assert(p.hp<hp,type+' anti-air actually damages the hovering shooter');
 if(type==='garm')assert.equal(kind,'flak','distant melee boss counters without walking under the shooter');
 console.log('PASS '+type+': anti-air warning at '+first+', damage '+(hp-p.hp));
}
for(const type of ['wanhei','lap7Boss3']){
 const {G,p,n,spawn,step}=fixture(),b=spawn(type,1.5);b.cool=0;p.y=3;p.onGround=false;p.refAttack={air:true};
 n.player.z=180;n.player.state='jump';p._airDownUntil=1000;
 let started=false;for(let i=0;i<20&&!started;i++){G.bossDefense.tick(b);started=G.bossDefense.respond(b);}
 assert(started);assert(b.pending.t>=18);const pending=b.pending,hp=b.hp;
 for(let i=0;i<10;i++)G.combat.damage(b,1,{src:p,projectile:{},power:3});
 assert.equal(b.pending,pending,'projectiles cannot cancel a committed anti-air warning');assert.equal(b.hp,hp-10,'armour still takes damage');
 if(type==='wanhei'){G.combat.damage(b,5,{src:p,power:3});assert(!b.pending,'heavy close-range melee can interrupt a minor foe');}
 G.world.remove(b);assert(!b._antiMark);
}
for(const grounded of [false,true]){
 const {G,p,n,spawn}=fixture(),b=spawn('wanhei',1.5);b.cool=0;p.y=3;p.onGround=false;p.refAttack={air:true};n.player.z=180;n.player.state='jump';p._airDownUntil=1000;
 for(let i=0;i<18;i++)G.bossDefense.tick(b);assert(G.bossDefense.respond(b));const hp=p.hp,move=b.pending.def;
 if(grounded){p.y=n.player.z=0;p.onGround=true;n.player.state='idle';}
 G.combat.start(b,move);b.pending=null;for(let i=0;i<32;i++){G.combat.tick();G.phys(b,G.stage.bounds());}
 assert.equal(p.hp<hp,!grounded,'landing escapes a minor foe anti-air');
}
{
 const {G,p,n,spawn}=fixture(),b=spawn('lap7Boss9',3);b.cool=0;p.y=3;p.onGround=false;p.refAttack={air:true};p._airDownUntil=1000;
 G.time.tick=5;G.bossDefense.prepare(b);const pressure=b._antiPressure;G.bossDefense.prepare(b);G.bossDefense.tick(b);assert.equal(b._antiPressure,pressure,'player and foe passes never count the same tick twice');
 p.y=0;p.onGround=true;p.refAttack=null;n.player.jAtk=0;for(let i=0;i<80;i++)G.bossDefense.tick(b);assert(!G.bossDefense.respond(b));
}
console.log('PASS shorter warnings, minor counter armour, full damage, melee interruption, landing escape and one observation per tick');
{
 const {G,p,n,spawn}=fixture('mack'),e=spawn('skyarmor',2);e.skyPhase='recover';e.skyT=0;e.cool=0;e.y=0;
 p.y=3;p.onGround=false;n.player.state='jump';n.player.z=180;p._airDownUntil=1000;
 for(let i=0;i<100;i++){G.time.tick++;G.bossDefense.prepare(e);G.foes.tick(e);assert(!e.pending&&!e.atk);}
 assert.equal(e.skyPhase,'recover');for(let i=0;i<8;i++)G.foes.tick(e);assert.equal(e.skyPhase,'climb');
 console.log('PASS Sky Armour retains its full 108-tick landing/grab opportunity');
}

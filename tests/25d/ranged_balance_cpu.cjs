'use strict';
const assert=require('node:assert/strict'),{fixture}=require('./boss_combat_harness.cjs');
// Actual damage measured on commit 5a01c04: same fixed seed, level, targets,
// input and 181 combat ticks. These values do not come from the balance table.
const cases=[['mack','milk',1,false,156],['mack','milk',12,false,361],['mack','du',1,false,156],['mack','du',12,false,347],
 ['mack','fwd',1,false,91],['mack','hadou',1,false,232],['mack','hadou',12,false,194],['mack','down',1,true,84],['nuko','down',1,true,16]];
for(const [hero,slot,level,air,previous]of cases)for(const mixed of [false,true]){
 const {G,p,n,spawn,key,step,motion}=fixture(hero),b=spawn('lap7Boss9',slot==='du'?1:3);
 b.hp=b.maxHp=100000;b._frenzyForm=1;b.pending={def:{id:'commitment-probe',len:400},t:9999};n.player.level=p.level=level;
 if(air){n.player.z=180;n.player.state='jump';n.player.vz=0;p.y=3;p.onGround=false;b.x=p.x+.4;}
 if(mixed){const m=spawn('wanhei',b.x-p.x);m.hp=m.maxHp=100000;m.pending={def:{id:'minor-probe',len:400},t:9999};}
 if(slot==='milk')key('KeyL');else motion(slot);key('KeyJ');step();key('KeyJ',false);key('KeyL',false);
 for(const k of ['ArrowDown','ArrowUp','ArrowLeft','ArrowRight'])key(k,false);
 let stop=G.hitStop,reactive=false,slows=0,maxCombo=0;const slow=G.slowmo;G.slowmo=(frames,scale)=>{if(G.published.trace().hits.length)slows++;return slow(frames,scale);};
 for(let i=0;i<180;i++){step();stop=Math.max(stop,G.hitStop);maxCombo=Math.max(maxCombo,n.combo.count);reactive||=!!b.publishedReactive;}
 const damage=100000-b.hp;
 assert(damage>previous*.35&&damage<previous*.81,hero+' '+slot+' reduced but meaningful damage');
 assert.equal(stop,0,slot+' never freezes a surviving boss, including mixed hits');assert(!reactive);assert.equal(slows,0,slot+' impacts never slow boss time');
 assert.equal(n.clock,181);assert.equal(b.pending.t,9999-181,'boss warning progresses every tick');assert(maxCombo>0);
 console.log('PASS '+hero+' '+slot+' Lv'+level+(mixed?' mixed':' solo')+': '+previous+' -> '+damage+', no boss freeze');
}
{
 const {G,p,n,spawn,key,step,motion}=fixture('mack'),b=spawn('lap7Boss9',1);b.hp=b.maxHp=10000;b.def={...b.def,block:()=>true};
 motion('du');key('KeyJ');step();key('KeyJ',false);let stop=0;for(let i=0;i<90;i++){step();stop=Math.max(stop,G.hitStop);}
 assert.equal(b.hp,10000);assert.equal(stop,0);assert(!b.publishedReactive);console.log('PASS a blocked shotgun burst cannot launch or freeze a boss');
}
// A shell that divides after its shooter returns to idle retains its origin.
{
 const {G,p,n,spawn,key,step,motion}=fixture('mack'),b=spawn('lap7Boss9',6);b.hp=b.maxHp=10000;
 motion('hadou');key('KeyJ');step();key('KeyJ',false);step(16);
 const shots=n.projectiles.filter(q=>q._pubOrigin?.move==='mkGL');assert(shots.length>0);
 n.player.state='idle';n.player.atk=null;step(9);
 assert(n.projectiles.some(q=>q.glKind&&q._pubOrigin?.move==='mkGL'),'split children preserve the launch move');
}
console.log('PASS stable projectile origin tags across split and idle transitions');
{
 const {G,p,n,spawn,key,step,motion}=fixture('mack'),b=spawn('lap7Boss9',10),m=spawn('wanhei',1.5);
 b.hp=b.maxHp=10000;b.pending={def:{id:'distant-boss',len:400},t:9999};
 motion('fwd');key('KeyJ');step();key('KeyJ',false);let stop=0;
 for(let i=0;i<180;i++){step();stop=Math.max(stop,G.hitStop);}
 assert(m.dead,'the projectile kills a minor foe');assert.equal(b.hp,10000,'the boss was outside the blast');
 assert.equal(stop,0,'even a shot that hits only a helper cannot freeze the living boss');assert.equal(b.pending.t,9999-181);
 console.log('PASS projectile-only helper KO leaves a distant boss acting at full speed');
}

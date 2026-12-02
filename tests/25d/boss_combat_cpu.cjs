'use strict';
const assert=require('node:assert/strict'),{fixture}=require('./boss_combat_harness.cjs');
let bosses=0;
{
 const {G}=fixture();
 for(const [type,def]of Object.entries(G.foes.types).filter(([,d])=>d.boss)){
  const b=G.foes.spawn(type,8,0,{entrance:'ready'});
  assert.equal(b.maxHp,Math.round(def.hp*2.02),type+' new boss durability');const hp=b.hp;
  G.encounterBalance.apply(b);assert.equal(b.hp,hp,'HP boost applied exactly once');G.world.remove(b);bosses++;
 }
 assert(bosses>=45);console.log('PASS '+bosses+' boss HP increases, single application and retained hpMul');
}
for(const [dx,z,hit]of [[.05,0,true],[.65,0,true],[1.0,0,true],[8,0,false],[-2,0,false],[.65,1.9,false]]){
 const {p,spawn,key,step}=fixture(),b=spawn('wanhei',dx,z),hp=b.hp;
 key('KeyJ');step();key('KeyJ',false);step(24);assert.equal(b.hp<hp,hit,'Inu body overlap '+dx+','+z);
}
{
 const types=Object.entries(fixture().G.foes.types).filter(([,d])=>d.boss).map(([id])=>id);let count=0;
 for(const type of types){const {G,p,spawn,key,step,n}=fixture();
  const b=spawn(type,1),hp=b.hp;b._frenzyForm=1;b.pending={def:{id:'damage-probe',len:10},t:9999};b.y=0;b.vy=0;b.gravScale=0;b.onGround=true;
  n.player.state='idle';n.player.atkHeld=false;n.player.charge=0;n.player.x=p.x*60;n.player.z=0;p.y=0;
  G.input.clear();key('KeyJ');step();key('KeyJ',false);step(48);
  assert(b.hp<hp,type+' receives actual Inu input damage');G.world.remove(b);count++;
 }
 console.log('PASS Inu actual attacks damage all '+count+' bosses; close body contact hits, distant/rear/other lanes miss');
}
for(const [height,air,hit]of [[.7,0,true],[1.3,0,true],[3.8,3,true],[3.8,0,false],[.3,3,false]]){
 const {G,p,n,spawn}=fixture(),b=spawn(),hp=p.hp;
 p.y=air;p.onGround=!air;n.player.z=air*60;n.player.state=air?'jump':'idle';
 G.combat.shoot({owner:b,x:p.x,y:height,z:p.z,dmg:20,vx:0});G.combat.tick();
 assert.equal(p.hp<hp,hit,'3D projectile height '+height+' / player '+air);
 if(hit)assert.equal(hp-p.hp,20,'damage scales once');
}
for(const lane of [0,1.5]){
 const {G,p,spawn}=fixture(),b=spawn(),hp=p.hp;
 G.combat.shoot({owner:b,x:p.x-2,y:.8,z:lane,vx:4,dmg:20,r:.15});G.combat.tick();
 assert.equal(p.hp<hp,lane===0,'fast projectiles sweep through bodies but not other lanes');
}
for(const invincible of [true,false]){
 const {G,p,n,spawn}=fixture(),b=spawn(),hp=p.hp;
 if(invincible){p.inv=n.player.invuln=20;}else{n.player.state='guard';n.player.guardStart=n.clock-20;n.player.facing=1;}
 G.combat.shoot({owner:b,x:p.x-.1,y:1.3,z:p.z,vx:.01,dmg:20});G.combat.tick();assert.equal(p.hp,hp,'invulnerability / native guard still works');
}
console.log('PASS chest-height / airborne projectile hits, swept beams, lane evasion, invulnerability and guard');
for(const type of Object.entries(fixture().G.foes.types).filter(([,d])=>d.boss).map(([id])=>id)){
 const {G,p,n,spawn,key,step}=fixture(),b=spawn(type,.6);b.y=0;b.vy=0;b.onGround=true;let broken=0;G.bus.on('bossGripBreak',()=>broken++);
 key('KeyL');step();key('KeyL',false);assert.equal(n.player.state,'grab',type+' is initially grabbable');
 step(82);assert.equal(broken,1);assert.notEqual(n.player.state,'grab');assert.equal(b.grabbedBy,0);assert(!b.publishedReactive);assert(G.bossGrapples.resists(b));
 n.player.state='idle';n.player.x=b.x*60-30;p.x=n.player.x/60;G.input.clear();key('KeyL');step();key('KeyL',false);assert.notEqual(n.player.state,'grab','immediate re-grab is resisted');
 const hp=b.hp;G.combat.damage(b,3,{src:p,projectile:{}});assert.equal(b.hp,hp-3,'regrab resistance never prevents damage');
}
console.log('PASS all 45 bosses break prolonged native grabs, resist immediate re-grabs and remain damageable');
for(const mode of ['throw','escape','dodge','jump','remove','phase','rescue']){
 const {G,p,n,spawn,key,step}=fixture(),b=spawn('lap7Boss9',1),hp=p.hp;
 b.cool=0;b._bossGrabNext=0;assert(G.bossGrapples.respond(b));assert(b.pending.t>=18);const before=p.hp;
 if(mode==='dodge'){n.player.x-=180;p.x-=3;}
 if(mode==='jump'){step(30);key('Space');step();key('Space',false);step(14);}else step(45);
 if(mode==='dodge'||mode==='jump'){assert(!b._bossVictim);assert.equal(p.hp,before);continue;}
 assert.equal(n.player.state,'egrab','boss actually catches the native hero');assert.equal(b._bossVictim,p);
 if(mode==='escape')for(let i=0;i<5;i++){key('KeyJ');step();key('KeyJ',false);step();}
 if(mode==='remove')G.world.remove(b);
 if(mode==='phase'){b.hp=b.maxHp*.49;G.frenzy.observe(b);}
 if(mode==='rescue')G.bus.emit('hit',{src:{team:0},target:b,dmg:36});
 step(65);
 assert(!n.player.grabbedByEnemy);assert(!b._bossVictim);
 if(mode==='throw')assert.equal(hp-p.hp,26,'failed escape receives the authored throw damage');
 else assert.equal(p.hp,hp,mode+' frees the hero without delayed throw damage');
}
console.log('PASS boss telegraph/catch/throw, button-mash escape, lane/jump avoidance, removal, transformation and ally rescue');
{
 const {G,p,n,spawn,key,step}=fixture(),b=spawn('garm',.5);
 key('KeyL');step();key('KeyL',false);step(10);key('ArrowUp');key('KeyJ');step();key('KeyJ',false);key('ArrowUp',false);step(65);
 assert.notEqual(n.player.state,'grab');assert(b.hp<b.maxHp,'a timely directional throw still damages a boss');
 assert.equal(b._gripHold||0,0);console.log('PASS timely hero throws still work');
}

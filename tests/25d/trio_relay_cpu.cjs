'use strict';
const assert=require('node:assert/strict'),vm=require('node:vm');
const {fixture,place}=require('./encounter_access_harness.cjs');
const {run}=require('./adventure_repair_harness.cjs');
const {readModule}=require('./input_cpu.cjs');
function hit(G,p){
  return G.combat.damage(p,4*p.maxHp,{power:2,dir:1,unblockable:true});
}
function fatal(G,p){
  p.inv=G.published.native(p).player.invuln=0;
  assert(hit(G,p));
}
function relay(f,p){
  const {G}=f,n=G.published.native(p),lives=G.game.lives,changes=[];
  let ko=0;
  G.bus.on('heroKO',e=>{if(e.ent===p)ko++;});
  G.bus.on('trioSwitch',e=>{if(e.ent===p)changes.push(e.remaining);});
  assert.equal(p.trioCount,3);
  for(const count of [2,1]){
    const x=p.x,z=p.z,level=p.level;
    fatal(G,p);
    assert.equal(p.trioCount,count);
    assert.equal(p.x,x);assert.equal(p.z,z);
    assert.equal(p.level,level);
    assert.equal(p.hp,p.maxHp);assert.equal(n.player.hp,p.hp);
    assert(p.inv>0&&!p.dead);
    assert(!hit(G,p),'invulnerability on switching');
    run(f,7);
    assert.equal(p.trioCount,count);
    assert.equal(ko,0);assert.equal(G.game.revives,0);
    assert.equal(G.game.lives,lives);
    assert(!G.game.escape?.caught.has('trio'));
  }
  assert.deepEqual(changes,[2,1]);
  fatal(G,p);assert(p.dead);assert.equal(p.trioCount,0);assert.equal(ko,1);
  run(f,112);
  assert.equal(G.game.revives,1);
  assert.equal(G.game.lives,lives-1);
  assert.equal(G.errors.length,0);
  if(G.game.escape){
    assert(G.game.escape.caught.has('trio'));assert.notEqual(G.player.type,'trio');
  }else{
    assert.equal(p.trioCount,3);assert.equal(p.hp,p.maxHp);assert(!p.dead);
  }
}
{
 const f=fixture('trio',0,12);
 place(f,3.25,-.5);
 relay(f,f.p);
 console.log('PASS trio switch, protection, life and respawn');
}
{
 const f=fixture('trio'),{G}=f;
 G.game.escape={caught:new Set(),first:'trio'};G.game.lives=G.heroes.list.length;
 relay(f,f.p);
 console.log('PASS trio prison handoff');
}
{
 const f=fixture('inu'),{G,env}=f,c=env.c;
 const create=c.document.createElement;
 c.document.createElement=tag=>{const e=create(tag);e.dataset={};return e;};
 vm.runInContext(readModule('91_same_screen_coop.js'),c);
 G.coop.enable('inu','trio');G.debug.play('inu',0,'hard');G.story.reset();
 const [a,b]=G.coop.players,initial=a.hp;
 Object.assign(f,{p:a,n:G.published.native(a)});
 relay(f,b);assert.equal(a.hp,initial);assert.equal(a.trioCount,undefined);
 assert.equal(G.player,a);
 fatal(G,a);assert(a.dead);
 console.log('PASS independent P2 trio and shared lives');
}

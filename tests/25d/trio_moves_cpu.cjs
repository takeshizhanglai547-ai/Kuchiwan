'use strict';
const assert=require('node:assert/strict');
const {game}=require('./published_harness.cjs');
const {fire}=require('./steppe_commands_cpu.cjs');
const warm=[0xfb5958,0x39abed,0xffbd21];
function checkTeam(r,n){
 assert.equal(r.members.filter(m=>m===r||m.root.visible).length,n);
 for(let i=0;i<3;i++){
  const b=r.members[i];
  if(i)assert.equal(b.root.parent===r.root,i<n,'inactive pup disconnected');
  if(i<n)assert.equal(b.band.material.color.getHex(),warm[3-n+i]);
 }
}
function start(count,slot,air=false,dx=60){
 const f=game('trio',{actualRig:true,air,foes:[dx]});
 const {p,n}=f;p.trioCount=count;
 if(air&&slot==='paw')f.foes[0].y=2;
 const key={paw:'KeyJ',spin:'KeyH',ult:'KeyO'}[slot];
 if(key){f.key(key);f.step();f.key(key,false);}else fire(f,slot);
 assert(n.player.atk,'expected accepted '+slot);
 checkTeam(p.rig,count);
 return f;
}
function trial(count,slot,air){
 const f=start(count,slot,air),{p,n,G}=f,id=n.player.atk.type;
 const command=slot!=='paw',guard=command&&count===3;
 let probe=-1,elapsed=0,pressed=false,pack=0;
 while(n.player.state==='attack'&&elapsed++<430){
  const t=n.player.atk.t;
  assert.equal(G.trio.protected(p),guard,id+' guard at '+t);
  if(guard){
   assert(p.inv>0&&n.player.invuln>0,id+' world and native invincibility');
   if(t%12===0&&probe!==t){probe=t;
    const hp=p.hp;
    assert(!G.published.holdByEnemy(p,{}));
    G.combat.damage(p,8,{dir:1,power:2});
    G.combat.damage(p,8,{projectile:{x:p.x,y:p.y+.65,z:p.z,r:.2,vx:-.14,vy:0,vz:0}});
    assert.equal(p.hp,hp,id+' must reject attacks');
   }
  }else if(slot!=='ult'||t>=24)assert.equal(p.inv,0,'reduced formation should be vulnerable');
  if(slot==='fwd'&&t>=10&&!pressed){f.key('KeyJ');pressed=true;}
  if(slot==='ult'&&p.rig.pack?.visible){
   const ms=p.rig.pack.children;
   assert.equal(ms.length,2);
   pack=Math.max(pack,ms[0].count);
   assert.equal(ms[0].count*4,ms[1].count);
   assert(ms.every(m=>m.instanceMatrix.array.every(Number.isFinite)));
   assert(ms.reduce((total,m)=>total+m.geometry.index.count*m.count/3,0)<27000);
  }
  f.step();
  if(pressed)f.key('KeyJ',false);
 }
 assert(elapsed<430);
 assert.equal(G.trio.protected(p),false);
 assert.equal(p.inv,0,'no leaked invincibility');
 assert.equal(n.player.invuln,0);
 if(slot==='ult'){assert(!p.rig.pack.visible);assert(pack>0);}
 const hits=f.trace().hits,damage=hits.reduce((v,h)=>v+h.damage,0);
 if(slot==='paw'||id==='trioDive')assert.equal(hits.length,count,id);
 if(slot==='ult')assert.equal(hits.length,2*count,id);
 if(slot==='fwd')assert.equal(hits.length,count===3?2:1,id);
 assert(damage>0,id+' still usable with '+count);
 p.rig.dispose();
 return {id,damage};
}
for(const [slot,air] of [['paw'],['paw',true],['spin'],['fwd'],['down'],['dash'],['dp'],['hadou'],['hadou',true],['dp',true],['ult']]){
 const rows=[3,2,1].map(n=>trial(n,slot,air)),dmg=rows.map(r=>r.damage);
 console.log(rows[0].id,dmg.join(' / '));
 assert(dmg[0]>dmg[1]&&dmg[1]>dmg[2],rows[0].id+' must weaken each time');
}
{
 const f=start(3,'spin'),{p,G}=f;
 f.step(6);
 assert(G.trio.protected(p));
 p.trioCount=2;
 f.step();assert(!G.trio.protected(p));assert.equal(p.inv,0);
 checkTeam(p.rig,2);
 const hp=p.hp;G.combat.damage(p,8,{dir:1,power:2});assert(p.hp<hp);
 for(const n of [1,3]){p.trioCount=n;f.step();checkTeam(p.rig,n);}
 p.rig.dispose();
}
console.log('PASS formation, strength, active guard, loss of protection, rejoin, light parade');

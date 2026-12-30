'use strict';
const assert=require('node:assert/strict');
const {fixture,place,step}=require('./encounter_access_harness.cjs');
const {ready}=require('./adventure_repair_harness.cjs');
// A steep deterministic bowl isolates the collision contract from FX and mesh detail.
function field(){
 const f=fixture(),{G}=f;
 G.stage.st.ptr=G.stage.st.seq.length;
 G.craters={tick(){},x:14,z:0,depth:1,offset(x,z){return -this.depth*Math.max(0,1-((x-this.x)**2+(z-this.z)**2)/1.44);}};
 return f;
}
function near(y,actual,msg){assert(Math.abs(y-actual)<1e-5,msg+': '+y+' vs '+actual);}
{
 const f=field(),{G,p,n}=f;
 place(f,12,0,0);
 const x=G.craters.x;
 G.input.touch.x=1;
 let low=0;
 for(let i=0;i<80&&p.x<x+1.45;i++){
  step(f);low=Math.min(low,p.y);
  assert(p.onGround,'walking down a crater rim cannot start a jump');
  near(p.y,G.terrain.heightAt(p.x,p.z),'published hero tracks ground');
  near(p.shadow.position.y,p.y+.015,'contact shadow');
  assert.equal(n.player.z,0);
 }
 assert(low<-.95&&p.x>x+1.25,'cross the entire depression');
 assert(!p._fallRecovery);
 G.input.touch.x=0;
 place(f,x,0,-1);
 G.input.touch.jump=true;step(f);G.input.touch.jump=false;
 let peak=p.y;
 for(let i=0;i<80;i++){step(f);peak=Math.max(peak,p.y);}
 assert(peak>.2&&p.onGround);
 near(p.y,-1,'landing in the same crater');
 console.log('PASS hero walks into and out of a deep crater with shadows, jumps and lands below zero');
}
{
 const f=field(),{G,p,n}=f;
 G.craters.depth=0;place(f,14);
 f.key('KeyJ');step(f);f.key('KeyJ',false);
 const attack=n.player.atk;assert(attack);
 G.craters.depth=.74;step(f);
 assert.equal(n.player.atk,attack,'a collapse never cancels a move');
 assert(p.y<-.73);near(p.y,G.terrain.heightAt(p.x,p.z),'collapse carries hero');
 const foe=ready(f,'wanhei',14.5),hp=foe.hp;
 foe.cool=9999;
 for(let i=0;i<45;i++)step(f);
 assert(foe.hp<hp);
 console.log('PASS mid-attack collapse preserves strike and damage');
}
{
 const f=field(),{G}=f;
 place(f,11);
 const dog=ready(f,'wanhei',14),hp=dog.hp;
 const coin=G.pickups.spawn('coin',14,0,{burst:false});
 dog.cool=9999;
 let recovered=0;
 G.bus.on('foeAccessRecovered',()=>recovered++);
 step(f,45);
 near(coin.y,-1,'a coin settles on the new floor');
 assert(dog.y<-.1);near(dog.y,G.terrain.heightAt(dog.x,dog.z),'negative floor is still solid');
 assert.equal(recovered,0,'crater is not a pit');
 dog.x=14;dog.z=0;
 G.encounterAccess.restore(dog,G.stage.bounds(),'test');
 near(dog.x,14,'recovery stays in crater');
 near(dog.y,-1,'recovery cannot float above crater');
 assert.equal(dog.hp,hp);
 const before=G.game.coins;
 place(f,13.6,0,G.terrain.heightAt(13.6));
 step(f,6);
 assert(G.game.coins>before,'coin collectible below zero');
 console.log('PASS foes and coin pickups can rest and recover without being moved to a bridge');
}
{
 const f=field(),{G,p}=f;
 const platform=G.platforms.current.platforms.find(q=>q.solid&&!q.off);
 const {x,z,y}=platform;
 Object.assign(G.craters,{x,z});
 place(f,x,z,y);step(f,5);
 near(p.y,y,'elevated step');
 assert.equal(p.supportSurface,platform.id);
 near(p.shadow.position.y,y+.015,'shadow stays on deck');
 const crossing=G.crossings.current.crossings[0],mid=(crossing.a+crossing.b)*.5;
 Object.assign(G.craters,{x:mid,z:crossing.z});
 assert.equal(G.platforms.floorAt(mid,crossing.z,0),crossing.bottom);
 place(f,mid,crossing.z,0);
 step(f,70);
 assert(p._fallRecovery||p.supportSurface?.startsWith(crossing.id),'pit still causes recovery');
 console.log('PASS decks retain their heights and genuine gorges still recover a falling hero');
}
{
 const f=field(),{G}=f;
 place(f,12);
 G.camp={...G.camp,profile:()=>({companions:{owned:['shima'],party:['shima']}})};
 const ally=G.companions.enter()[0];assert(ally);
 G.input.touch.x=1;
 let low=0;
 for(let i=0;i<64;i++){
  step(f);
  low=Math.min(low,ally.y);
  if(ally.onGround)near(ally.y,G.terrain.heightAt(ally.x,ally.z),'companion floor');
 }
 assert(low<-.5,'the companion follows through the crater');
 console.log('PASS companion traverses the same depression');
}
{
 const vm=require('node:vm'),{readModule}=require('./input_cpu.cjs');
 const f=fixture(),{G,p}=f;
 G.stage.st.ptr=G.stage.st.seq.length;
 vm.runInContext(readModule('99_z_impact_ground.js'),f.env.c);
 place(f,14);
 assert(G.craters.strike(14,0,2,0));
 step(f,12);
 const depth=p.y;assert(depth<-.3);
 near(depth,G.platforms.floorAt(14,0),'actual road collision');
 assert(G.craters.strike(14,0,2,depth));
 step(f,12);
 const deep=p.y;assert(deep<depth);
 G.input.touch.z=-1;step(f,20);G.input.touch.z=0;
 assert(p.y>deep+.3);
 G.input.touch.z=1;step(f,20);G.input.touch.z=0;step(f,10);
 near(G.terrain.heightAt(14,0),deep,'road stays depressed after leaving');
 near(p.y,G.platforms.floorAt(p.x,p.z),'returns to the same crater');
 assert(p.y<depth&&p.onGround);
 console.log('PASS production mesh and player share accumulating depth after walking out and back across the belt');
}

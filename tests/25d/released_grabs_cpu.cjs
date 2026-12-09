'use strict';
const assert=require('node:assert/strict'),{fixture,place}=require('./encounter_access_harness.cjs');
const heroes=['inu','shima','nuko','guard8','watch','wanden','mack','kuro','genghis'];
function field(f,hero,type='garm'){
 const {G}=f;G.debug.play(hero,0,'hard');G.story.reset();f.p=G.player;f.n=G.published.native(f.p);
 G.stage.st.ptr=G.stage.st.seq.length;G.stage.st.active=null;G.stage.st.locked=false;
 for(const e of [...G.world.ents])if(e.team===1)G.world.remove(e);
 place(f,12);const b=G.foes.spawn(type,12.6,0,{entrance:'ready'});
 Object.assign(b,{state:'idle',entered:true,cool:10,intangible:false,inv:0,y:0,vy:0,onGround:true});
 f.p.hp=f.p.maxHp=f.n.player.hp=f.n.player.maxHp=100000;return b;
}
function run(f,n){for(let i=0;i<n;i++){f.G.story.reset();f.G.game.cutinT=0;f.G.hitStop=0;f.step();}}
function throwAt(f,b,dir){
 f.p.inv=f.n.player.invuln=99999;f.key('KeyL');run(f,1);f.key('KeyL',false);
 assert.equal(f.n.player.state,'grab',b.type+' initial grab');assert.equal(b.grabbedBy,1);
 if(dir)f.key(dir);f.key('KeyJ');run(f,1);f.key('KeyJ',false);if(dir)f.key(dir,false);
 const hp=b.hp;let actions=0,previous=null;
 for(let t=0;t<650;t++){run(f,1);if(t>280&&(b.atk||b.pending)){const action=b.atk||b.pending;if(action!==previous){previous=action;actions++;}}}
 assert(b.hp<=hp&&b.hp>0);assert(!f.n.player.grabEnemy);assert.equal(b.grabbedBy,0);
 assert(!b.publishedReactive,b.type+' native reactions finish');
 assert(actions>0,b.type+' resumes actual attacks after '+f.p.type+' '+dir);
}
for(const hero of process.env.INU25D_RELEASE_QUICK==='1'?['inu']:heroes){const f=fixture(hero);
 for(const dir of [null,'ArrowUp','ArrowDown','ArrowLeft','ArrowRight'])throwAt(f,field(f,hero),dir);
 console.log('PASS '+hero+': five real grab inputs release the boss and its AI attacks again');
}
if(process.env.INU25D_RELEASE_QUICK!=='1'){
 const f=fixture(),types=Object.keys(f.G.foes.types).filter(k=>f.G.foes.types[k].boss);
 for(const type of types)throwAt(f,field(f,'inu',type),'ArrowUp');
 console.log('PASS all '+types.length+' bosses: actual Inu upper grab cannot strand a released native victim');
}
// Also test the opposite direction without the old fixture's permanent hero
// invulnerability, and verify attacks AFTER release rather than only the hold.
for(const mode of ['throw','escape','rescue']){const f=fixture(),b=field(f,'inu'),{G}=f;
 f.p.inv=f.n.player.invuln=0;b.cool=0;b._bossGrabNext=0;assert(G.bossGrapples.respond(b));run(f,45);
 assert.equal(b._bossVictim,f.p);assert.equal(f.n.player.state,'egrab');const hp=f.p.hp;
 if(mode==='escape')for(let i=0;i<5;i++){f.key('KeyJ');run(f,1);f.key('KeyJ',false);run(f,1);}
 if(mode==='rescue')G.bus.emit('hit',{src:{team:0},target:b,dmg:36});
 run(f,90);assert(!b._bossVictim&&!f.n.player.grabbedByEnemy);
 if(mode==='throw')assert(f.p.hp<hp);else assert.equal(f.p.hp,hp);
 let actions=0;for(let i=0;i<350;i++){run(f,1);if(b.pending||b.atk)actions++;}
 assert(actions>0,'boss resumes after its own '+mode);console.log('PASS boss catches hero: '+mode+', releases and attacks again');
}

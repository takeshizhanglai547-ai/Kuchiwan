'use strict';
const vm=require('node:vm'),assert=require('node:assert/strict');
const {game}=require('./published_harness.cjs'),{readModule}=require('./input_cpu.cjs');
const stage=3,site={id:'3:0:R',stage,x:8,y:0,z:0,dir:1,originX:8.4,originY:1.43,originZ:-1};
function setup(hero='inu',saved=new Map()){
 const f=game(hero,{actualRig:true,foes:[]}),{G,p,n,env}=f;
 G.game.stageIndex=stage;G.game.coins=0;G.stage.bounds=()=>({xmin:0,xmax:8.4});
 env.c.localStorage={getItem:k=>saved.get(k)||null,setItem:(k,v)=>saved.set(k,v)};
 for(const file of ['85_camp_state','99_building_loot'])vm.runInContext(readModule(file+'.js'),env.c);
 const hints=[],got=[];
 G.bus.on('controlHint',e=>hints.push(e.text));
 G.bus.on('pickup',e=>got.push(e));
 p.hp=n.player.hp=10;
 function step(n=1){
  for(let frame=0;frame<n;frame++){
   G.time.tick++;
   for(const e of G.world.ents)if(e.kind==='pickup'){
    G.pickups.tick(e);G.phys(e,G.stage.bounds());e.rig.update(e,1/60);
   }
   G.world.sweep();
  }
 }
 function collect(items){
  for(const e of items){
   p.x=e.x;p.z=e.z;p.y=e.y;
   step(70);
  }
  assert.equal(G.errors.length,0);
 }
 return {...f,step,collect,hints,got,saved};
}
{
 const f=setup(),{G,p,n,step,got,collect,saved}=f;
 const items=G.buildingLoot.drop(site),weapon=items.at(-1),before=n.player.weapon;
 assert.deepEqual(Array.from(items,x=>x.type),['coin','coin','bone','hiddenWeapon']);
 assert.equal(G.buildingLoot.drop(site).length,0);
 assert(items.every(e=>e.x<site.x&&e.z>=G.cfg.ZMIN&&e.z<=G.cfg.ZMAX));
 const arc=weapon.rig.root.children[0];
 assert(Math.abs(weapon.x+arc.position.x-site.originX)<.01);
 assert(Math.abs(weapon.z+arc.position.z-site.originZ)<.01);
 const start=arc.position.y;
 step(16);
 assert(arc.position.y>start&&arc.position.x>0);
 assert(!weapon.shadow.visible);
 assert.equal(got.length,0);
 assert.equal(saved.size,0);
 step(17);
 assert(weapon.shadow.visible&&arc.position.length()<.001);
 const remaining=G.camp.catalog(p).filter(r=>!r.owned).length;
 collect(items);
 assert.equal(got.length,4);assert.equal(G.game.coins,4);
 assert.equal(p.hp,10+Math.ceil(p.maxHp*.25));assert.equal(n.player.hp,p.hp);
 assert.equal(n.player.weapon,before,'does not replace the attack in progress');
 assert.equal(G.camp.catalog(p).filter(r=>!r.owned).length,remaining-1);
 const id=G.camp.profile().weapons.inu[0];
 assert(f.hints[0].includes(G.camp.catalog(p).find(r=>r.id===id).name));
 G.scenes.play.cleared=true;
 assert(G.camp.creditAtClear()&&G.camp.creditAtClear());
 assert.equal(G.camp.wallet(),4,'no duplicate stage credit');
 assert(G.camp.equip(p,id).ok&&n.player.weapon===id);
 const next=setup('inu',saved);
 assert(next.G.camp.catalog(next.p).some(r=>r.id===id&&r.owned));
 assert.equal(next.G.buildingLoot.drop(site).at(-1).type,'gem','no restart farming');
 assert.equal(setup('shima',saved).G.buildingLoot.drop(site).at(-1).type,'hiddenWeapon','independent hero claims');
 G.bus.emit('stageStart',{index:stage});
 assert(G.buildingLoot.drop(site).length>0);
 console.log('PASS arc, stage lifetime, magnet, real healing + coins, persisted weapon, free equip and retry');
}
for(const hero of ['inu','shima','nuko','guard8','watch','wanden','mack','kuro','genghis','trio']){
 const {G,p,n,collect}=setup(hero);
 const loot=G.buildingLoot.drop(site);
 G.scenes.play.cleared=true;
 collect(loot);
 assert(!G.camp.ruinAvailable(p,stage));
 if(hero!=='trio'){
  const id=G.camp.profile().weapons[hero][0];
  assert(G.camp.equip(p,id).ok&&n.player.weapon===id,hero+' compatible weapon');
 }else assert.equal(G.camp.wallet(),400);
}
console.log('PASS all heroes, including pickups pulled in during stage clear');
{
 const {G,p,collect,hints}=setup('trio');
 const q=G.playerCtl.create('inu',3,0);
 G.companions={ents:[q]};
 collect(G.buildingLoot.drop(site));
 assert(!G.camp.ruinAvailable(p,stage));
 assert.equal(G.camp.profile().weapons.inu.length,1);
 assert(hints[0].includes(q.meta.name));
 console.log('PASS unarmed trio finds Otomo equipment');
}
{
 const f=setup(),{G,step,p}=f;
 const items=G.buildingLoot.drop({...site,x:.42,dir:-1,originX:0});
 assert(items.every(e=>e.x>.42));
 assert.equal(G.buildingLoot.drop({...site,id:'3:0:L'}).length,2);
 G.world.clear();G.bus.emit('stageStart',{index:stage});
 assert.equal(G.buildingLoot.drop(site).at(-1).type,'hiddenWeapon','uncollected item can respawn');
 assert.equal(G.camp.ruinAvailable(p,stage),true);
 step(16);
 console.log('PASS left/right drops, ordinary second reward and uncollected replay');
}
{
 const f=setup(),{G,collect,env,saved,p}=f;
 env.c.localStorage.setItem=()=>{throw Error('save disabled');};
 collect(G.buildingLoot.drop(site));
 assert.equal(saved.size,0);
 assert(G.camp.ruinAvailable(p,stage)&&!G.camp.profile().weapons.inu.length);
 assert(f.hints[0].includes('保存'));
 console.log('PASS failed persistence does not consume a discovery');
}
{
 const {fixture,place,step}=require('./encounter_access_harness.cjs');
 const f=fixture('inu',0),{G,p,n,env}=f;
 for(const file of ['85_camp_state','99_building_loot','99_z_impact_ground'])vm.runInContext(readModule(file+'.js'),env.c);
 const x=G.terrain.current.events[0].at;
 place(f,x);step(f,10);
 assert(G.stage.st.locked);
 const wall=G.stage.bounds().xmax-.4;
 G.craters.strike(wall-2.2,.12,2,0);
 const rewards=G.buildingLoot.drop({...site,stage:0,x:wall,originX:wall+.5});
 const rare=rewards.at(-1);
 step(f,45);
 assert(rare.y<-.4,'weapon settles in a real depression');
 place(f,rare.x,rare.z,rare.y);step(f,4);
 assert(rare.removed&&G.camp.profile().weapons.inu.length===1);
 assert.equal(n.player.weapon,'dagger');
 assert.equal(G.errors.length,0);
 console.log('PASS genuine arena, collapsing floor, game loop, native pickup with no forced swap');
}

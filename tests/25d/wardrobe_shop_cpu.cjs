'use strict';
const assert=require('node:assert/strict'),vm=require('node:vm');
const {fixture}=require('./camp_state_cpu.cjs'),{fixture:modal,all}=require('./cham_shop_ui_cpu.cjs');
const {readModule}=require('./input_cpu.cjs');
const load=(g,file)=>vm.runInContext(readModule(file),g.env.c,{filename:file});
const copy=value=>JSON.parse(JSON.stringify(value));
const success=label=>console.log('PASS '+label);
const slots=['head','chest','legs','cape'];
const paid=(g,id,p=g.p)=>{const result=g.G.wardrobe.purchase(p,id);assert(result.ok,id+' '+result.reason);return result;};

function hit(g,kind='melee',p=g.p){
 const {G}=g,r=G.published.native(p).player,base=r.defMul,before=r.hp;
 const q={x:p.x-.08,y:0,z:p.z,r:.5,vx:.02,vy:0,vz:0,dmg:100,owner:g.foes[0],team:1};
 r.invuln=0;r.state=kind==='reflect'?'guard':'idle';r.guardStart=g.n.clock;
 G.scenes.play.cleared=false;
 const result=G.combat.damage(p,100,kind==='direct'?{}:{src:g.foes[0],projectile:kind==='melee'?null:q});
 assert.equal(result,kind!=='reflect');
 assert.equal(r.hp,p.hp,'native and field HP stay synchronized');
 assert.equal(r.defMul,base,'equipment must not overwrite native bonuses');
 assert.equal(G.game.publishedCarry.defMul,base,'the next stage may not inherit the temporary factor');
 if(kind==='reflect'){assert.equal(q.team,0);assert.equal(q.owner,p);assert.equal(q.dmg,50,'armor cannot weaken reflected shots');}
 return before-r.hp;
}
function runStock(){
 const g=fixture('inu',{coins:5000}),{G,p}=g,w=G.wardrobe;
 assert.equal(w.defense(p),0);
 assert.equal(w.catalog(p).length,40);
 const snapshot=g.storage.get('inu25d_save');
 assert(!w.equip(p,'sun_head').ok);
 assert(!w.purchase({...p},'sun_head').ok);
 for(const id of [null,{},'__proto__','constructor','sun','item_1','toString'])assert(!w.purchase(p,id).ok);
 assert(!w.unequip(p,'head').ok);assert.equal(g.io.writes.length,0);
 assert.equal(paid(g,'sun_head').cost,360);
 assert.equal(paid(g,'sun_head').cost,0);
 assert.equal(g.camp.wallet(),4640);
 paid(g,'sakura_chest');paid(g,'sprout_legs');paid(g,'moon_cape');
 assert.equal(w.defense(p),16);
 assert.equal(paid(g,'fox_costume').cost,210);
 assert.equal(w.defense(p),16);
 assert(w.unequip(p,'legs').ok);assert.equal(w.defense(p),14);
 const balance=g.camp.wallet();assert(w.equip(p,'sprout_legs').ok);assert.equal(g.camp.wallet(),balance);
 assert.equal(w.equipped(p).chest.id,'sakura_chest');
 const saved=g.camp.profile();saved.wardrobe.owned.length=0;saved.wardrobe.worn['0:inu'].chest='sun_chest';
 assert.equal(w.equipped(p).chest.id,'sakura_chest','profile copies are isolated');
 assert.equal(g.storage.get('inu25d_save'),snapshot);
 assert.equal(hit(g),84);
 assert(!w.purchase(p,'sun_chest').ok);assert(!w.unequip(p,'head').ok);
 const again=fixture('inu',null,g.storage);again.camp.apply(again.p);
 assert.equal(again.G.wardrobe.equipped(again.p).costume.id,'fox_costume');
 assert.equal(hit(again,'projectile'),84,'saved equipment protects a fresh player');
 const other=fixture('watch',null,g.storage);
 assert.equal(other.G.wardrobe.defense(other.p),0);
 assert.equal(paid(other,'sun_head').cost,0,'purchases are shared across heroes');
 assert.equal(hit(other),94);
 success('shared unlocks, independent pieces, hero-specific outfit, reload, live melee and projectile defense');
}
function runCombat(){
 for(const kind of ['melee','projectile','direct','reflect']){
  const g=fixture('inu',{coins:3000}),baseline=fixture('inu');
  for(const slot of slots)paid(g,'sun_'+slot);
  assert.equal(hit(baseline,kind),kind==='reflect'?0:100);
  assert.equal(hit(g,kind),kind==='reflect'?0:72);
 }
 const bonus=fixture();bonus.n.player.defMul=.8;paid(bonus,'sun_chest');
 assert.equal(hit(bonus),72,'stack multiplicatively with pre-existing bonuses');
 const solo=fixture();paid(solo,'bear_costume');assert.equal(hit(solo,'projectile'),100);
 const g=fixture('inu',{coins:10000}),w=g.G.wardrobe;
 const hero=g.p,stats=()=>copy([g.n.carry(),g.n.player.costume,hero.spd,hero.radius,hero.height,hero.maxHp,hero.atkMul,hero.sp,hero.inv]);
 paid(g,'moon_head');paid(g,'sakura_chest');paid(g,'moon_legs');paid(g,'sun_cape');
 const before=stats();
 for(const id of ['rabbit_costume','bear_costume','frog_costume','fox_costume']){
  paid(g,id);assert.deepEqual(stats(),before);
  assert.equal(w.equipped(hero).costume.id,id);assert.equal(w.defense(hero),19);
  assert(w.unequip(hero,'costume').ok);assert.deepEqual(stats(),before);
  assert.deepEqual(slots.map(k=>w.equipped(hero)[k].id),['moon_head','sakura_chest','moon_legs','sun_cape']);
 }
 paid(g,'rabbit_costume');paid(g,'sun_chest');
 assert.equal(w.equipped(hero).costume.id,'rabbit_costume');
 assert.equal(hit(g,'projectile'),76);
 const attack=costume=>{
  const g=fixture();
  if(costume)paid(g,costume);
  g.G.scenes.play.cleared=false;g.key('KeyJ');g.step();g.key('KeyJ',false);const move=g.n.player.atk.type;
  g.step(100);const damage=g.trace().hits.reduce((n,h)=>n+h.damage,0);assert(damage>0);
  return [move,damage];
 };
 assert.deepEqual(attack('frog_costume'),attack(null));
 success('armor protects accepted damage only; no double-counting in carries, no cosmetic stat/attack changes, reflection intact');
}
function runFailurePaths(){
 const g=fixture('inu',{coins:350}),{p,G}=g,w=G.wardrobe,key=g.camp.key;
 assert(!w.purchase(p,'sun_head').ok);assert.equal(g.camp.wallet(),350);assert.equal(g.io.writes.length,0);
 paid(g,'sprout_head');const saved=g.storage.get(key);g.io.fail=true;
 assert(!w.purchase(p,'sakura_head').ok);assert.equal(w.equipped(p).head.id,'sprout_head');assert.equal(g.camp.wallet(),295);
 assert(!w.unequip(p,'head').ok);assert.equal(w.defense(p),2);
 assert.equal(g.storage.get(key),saved);
 const future=fixture('inu',{v:100,coins:999});assert(!future.G.wardrobe.purchase(future.p,'moon_head').ok);
 assert.equal(future.io.writes.length,0);
 const bad=fixture('inu',{coins:20,wardrobe:{owned:['sun_head','sun_head','__proto__','bogus','bear_costume'],worn:{'0:inu':{head:'sun_head',chest:'sun_chest',legs:'sun_head',cape:'bear_costume',costume:'__proto__'}}}});
 assert.equal(bad.G.wardrobe.defense(bad.p),6);assert.equal(bad.camp.profile().wardrobe.owned.length,2);
 assert.equal(bad.G.wardrobe.equipped(bad.p).costume,null);assert.equal(bad.G.wardrobe.equipped(bad.p).chest,null);
 success('insufficient funds, storage rollback, corrupt and future profiles cannot grant, charge or discard gear');
}
async function runShop(){
 const g=modal('inu','inu',3000),{G,players:[p,q]}=g,w=G.wardrobe;
 for(const file of ['85_wardrobe_art.js','85_wardrobe_shop.js'])load(g,file);
 const every=()=>all(g.env.c.document.body);
 const action=(key,id)=>every().find(e=>e.dataset.chamAction===key&&(!id||e.dataset.wardrobeId===id));
 const click=(key,id)=>{const button=action(key,id);assert(button,'missing '+key+' '+id);return button.onclick();};
 const text=()=>every().map(e=>e.textContent).join(' ');
 let model,sync=0;
 G.wardrobeVisual={portrait:(actor,outfit)=>{model={actor,outfit};return 'data:image/png;base64,';},sync(){sync++;}};
 assert(G.cham.open());click('tab-armor');
 const art=new Set();
 function sample(count=9){
  const shown=every().filter(e=>e.className==='cham-garment-image');assert.equal(shown.length,count);
  for(const image of shown){assert(image.innerHTML.startsWith('<svg'));art.add(image.innerHTML);}
 }
 for(const slot of slots){click('slot-'+slot);sample();click('try-on','sun_'+slot);assert.equal(model.outfit[slot].id,'sun_'+slot);}
 assert.equal(g.writes.length,1);assert.equal(G.camp.wallet(),3000);assert.equal(sync,0);
 click('slot-head');click('try-on','sun_head');assert(text().includes('0% → 6%'));
 const order=action('wardrobe-buy','sun_head'),pending=order.onclick();order.onclick();await pending;
 assert.equal(G.camp.wallet(),2640);assert.equal(sync,1);assert.equal(w.defense(p),6);assert.equal(w.defense(q),0);
 click('tab-costume');sample(4);assert.equal(art.size,40);
 click('try-on','rabbit_costume');assert.equal(model.outfit.head.id,'sun_head');assert.equal(model.outfit.costume.id,'rabbit_costume');
 await click('wardrobe-buy','rabbit_costume');assert.equal(w.defense(p),6);
 assert.equal(w.equipped(p).costume.id,'rabbit_costume');
 click('tab-armor');assert.equal(model.outfit.costume,null,'show the armor under the suit without actually removing it');
 assert.equal(w.equipped(p).costume.id,'rabbit_costume');
 const money=G.camp.wallet();g.pick().value='1';g.pick().onchange();
 click('try-on','sun_head');assert.equal(model.actor,q);await click('wardrobe-equip','sun_head');
 assert.equal(G.camp.wallet(),money);assert.equal(w.defense(q),6);assert.equal(w.equipped(q).costume,null);
 await click('wardrobe-remove','sun_head');assert.equal(w.defense(q),0);assert.equal(w.defense(p),6);
 const stale=action('wardrobe-equip','sun_head');G.cham.close();G.scenes.play.cleared=false;G.paused=true;
 assert(G.cham.openTools());assert(!action('tab-armor'));assert(!action('tab-costume'));await stale.onclick();
 assert.equal(w.defense(q),0);assert.equal(G.camp.wallet(),money);G.cham.close();
 const fresh=fixture('inu',null,g.storage);fresh.p.coopSlot=1;fresh.camp.apply(fresh.p);
 assert.equal(hit(fresh),100);
 const leader=fixture('inu',null,g.storage);leader.camp.apply(leader.p);assert.equal(hit(leader),94);
 success('real shop handlers, 40 illustrations, fitting before purchase, shared same-hero co-op unlocks, per-seat damage after reload');
}
(async()=>{runStock();runCombat();runFailurePaths();await runShop();})().catch(e=>{console.error(e);process.exitCode=1;});

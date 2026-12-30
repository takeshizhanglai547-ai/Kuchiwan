'use strict';const assert=require('node:assert/strict'),vm=require('node:vm'),{setup}=require('./snail_campaign_harness.cjs'),{readModule}=require('./input_cpu.cjs');
function fixture(hero='inu'){const f=setup(hero);vm.runInContext(readModule('47_cavalry.js'),f.env.c,{filename:'47_cavalry.js'});const tick=f.G.scenes.play.tick;f.G.scenes.play.tick=()=>{tick();for(const e of f.G.world.ents)if(e.def?.cavalry)e.rig.update(e,1/60);};return f;}
const ids=['mechaCavalry','warCavalry'];
function ready(f,id,dx=4,lane=0){const e=f.G.foes.spawn(id,f.p.x+dx,lane,{entrance:'ready',face:dx<0?1:-1});e.state='idle';e.entered=true;e.inv=0;e.cool=0;return e;}
{
 const {G}=fixture();assert.equal(G.stages.length,51);assert.equal(G.cavalry.stages.length,16,'sixteen historical/mechanical stage placements');
 for(const s of G.stages){const all=s.waves.flatMap(w=>[...w.foes,...(w.then||[])]).filter(([id])=>ids.includes(id));assert.equal(all.length,s.lap===5||s.lap===6?1:0);if(all.length)assert.equal(all[0][0],s.lap===5?'warCavalry':'mechaCavalry');}
 for(const id of ids){assert.equal(G.foes.types[id].category,'cavalry');assert(!G.foes.types[id].boss);}
 assert.equal(G.foes.types.lap8Boss5.name,'双子の弟 シッヌ');console.log('PASS two cavalry types join all sixteen war/mecha stages, retain51stages and corrected Shinnu name');
}
for(const id of ids)for(const face of [-1,1]){
 const f=fixture(),{G,p,step,n}=f,b=ready(f,id,-face*4),shots=[];p.inv=n.player.invuln=99999;
 G.bus.on('shoot',d=>{if(d.ent===b)shots.push({x:b.x,kind:d.kind,charging:b._cavalryCharging});});step();
 assert(b.pending?.def.cavalryRush);assert(b.pending.t>=30);assert(b._cavalryWarning,'visible lane warning');const start=b.x,warn=b._cavalryWarning;
 for(let i=0;i<20;i++)step();assert(Math.abs(b.x-start)<.01,'no movement during warning');assert.equal(shots.length,0,'no warning damage/shots');assert(G.scene.children.includes(warn.root));
 let maxDistance=0,maxShotDistance=0;for(let i=0;i<110;i++){step();maxDistance=Math.max(maxDistance,Math.abs(b.x-start));if(shots.length)maxShotDistance=Math.max(maxShotDistance,Math.abs(shots.at(-1).x-start));}
 step();assert(maxDistance>6,'vehicle actually charges across the battlefield');assert(maxShotDistance>4,'gunner fires while chassis moves');assert.equal(shots.length,id==='mechaCavalry'?24:10,'full mounted barrage');assert(shots.every(s=>s.charging));assert(!b.atk&&!b.pending);assert(!b._cavalryWarning);assert(!G.scene.children.includes(warn.root));assert.equal(G.cavalry.warnings.size,0);assert(b.cool>0,'stationary punish window');
 const kit=b.rig.kit;assert.equal(kit.wheels.length,id==='mechaCavalry'?6:2);assert(kit.wheels.some(w=>Math.abs(w.wheel.rotation.z)>.5));assert.equal(kit.legs.length,id==='warCavalry'?8:0);
 console.log('PASS '+id+' face '+face+': readable fixed lane, moving charge/barrage, animated wheels and cleanup');
}
for(const id of ids){
 const f=fixture(),{G,p,n,step}=f,b=ready(f,id,6),received=[],receive=G.published.receiveDamage;
 G.published.receiveDamage=(target,amount,info)=>{if(target===p&&info.src===b)received.push(info.projectile?.kind||'ram');return receive(target,amount,info);};
 const hp=p.hp;G.combat.start(b,G.cavalry.moves[id]);b.cool=9999;step(31);assert(p.hp<hp,'mounted projectile has a real native damage hit');assert(received.includes(id==='mechaCavalry'?'bolt':'arrow'),'projectiles themselves hit, not just collision');
 G.world.remove(b);assert.equal(G.cavalry.warnings.size,0);console.log('PASS '+id+' mounted projectiles damage the actual native hero');
}
for(const id of ids)for(const lane of [0,1.85]){
 const f=fixture(),{G,p,n,step}=f,b=ready(f,id,4),shoot=G.combat.shoot;
 // Isolate collision from the independently tested gunner, and keep the hero
 // still so a lane escape cannot be accidentally granted by bullet knockback.
 G.combat.shoot=()=>({});p.z=lane;p.inv=n.player.invuln=0;const hp=p.hp;G.combat.start(b,G.cavalry.moves[id]);b.cool=9999;step(65);
 assert.equal(p.hp<hp,lane===0,'ram damages its lane; moving sideways escapes');G.combat.shoot=shoot;
 console.log('PASS '+id+' real ram '+(lane?'lane escape':'damage'));
}
for(const id of ids){
 const f=fixture('mack'),{G,p,n,step}=f,b=ready(f,id,3);b.hp=b.maxHp=10000;
 const pending=b.pending={def:G.cavalry.moves[id],t:9999};b.state='act';G.input.clear();f.motion('fwd');f.key('KeyJ');step();f.key('KeyJ',false);for(const k of ['ArrowDown','ArrowUp','ArrowLeft','ArrowRight'])f.key(k,false);
 let frozen=G.hitStop;for(let i=0;i<90;i++){step();frozen=Math.max(frozen,G.hitStop);}assert(b.hp<10000,'actual Mack projectile damage');assert.equal(frozen,0,'mounted ranged armour does not freeze the game');assert(!b.publishedReactive);assert.equal(b.pending,pending);assert.equal(pending.t,9908);
 G.combat.cancel(b);b.pending=null;G.cavalry.release(b);b._cavalryCharging=true;G.combat.start(b,G.cavalry.moves[id]);b._cavalryAim={face:-1,z:0};G.combat.damage(b,15,{src:p,power:3,up:.2});assert(!b.atk,'heavy melee breaks cavalry armour');assert(!b._cavalryCharging);assert.equal(G.cavalry.warnings.size,0);
 console.log('PASS '+id+' native ranged damage without hitstop; strong melee breaks the commitment');
}
for(const id of ids){const f=fixture(),{G,p,n,step}=f,b=ready(f,id,3);p.inv=n.player.invuln=99999;
 p.y=2;p.onGround=false;p.refAttack={air:true};n.player.z=120;n.player.state='jump';for(let i=0;i<40;i++){G.time.tick++;G.bossDefense.prepare(b);}assert(G.bossDefense.respond(b),'mounted anti-air response');assert(b.pending.def.antiAir);G.world.remove(b);assert(!b._antiMark);
 const c=ready(f,id,3),rig=c.rig;let disposed=0;rig.kit.body.children.find(o=>o.isMesh).material.addEventListener('dispose',()=>disposed++);G.combat.damage(c,99999,{src:p,power:3});const words=[];G.fx.text=t=>words.push(t);let rescued=false;G.bus.on('poof',d=>{if(d.ent===c)rescued=!!d.rescued;});
 // As in 30_foes.tickKO: landing, puppy swap, thank-you, offscreen run.
 step((G.hitStop||0)+12+10+84+135+1);assert(rescued,'vehicle releases rescued puppy');assert(words.includes('乗り物の中から、助かったワン！'));assert.equal(disposed,1);assert(!G.world.ents.includes(c));assert.equal(G.cavalry.warnings.size,0);
 assert.deepEqual(Array.from(G.errors),[]);console.log('PASS '+id+' anti-air, puppy thanks/exit and one-time owned material disposal');
}
module.exports={fixture};

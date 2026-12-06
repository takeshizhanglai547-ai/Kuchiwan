// Sound follows actual native actions / visible hazards, never input guesses.
// Sustains are short, expiring envelopes driven by game ticks, not new timers.
(function(){'use strict';const G=window.G;let pulses=new WeakMap(),states=new WeakMap();const gates=new Map();
function active(){return G.sceneName==='play'&&!G.paused&&!G.fx?.worldFrozen&&!document.hidden&&!G.audio?.paused;}
function play(name,x,vol=1,gap=0){
 if(!active())return;const now=G.time.tick,previous=gates.get(name)??-1e9;
 if(now-previous<gap)return;gates.set(name,now);
 const cam=G.cam,pan=cam?.halfW?G.U.clamp(((x??cam.x)-cam.x)/(cam.halfW*1.2),-1,1):0;
 G.audio?.sfx(name,{vol,pan});
}
const start={fire:'fireIgnite',tornado:'windVortex',lightning:'lightningStrike',beam:'beamFire'};
const sustain={fire:['fireRoar',16,.67],tornado:['windVortex',24,.62],beam:['beamHum',18,.60]};
G.bus.on('elementStart',({effect:e})=>{if(!e||e.options.silent)return;pulses.set(e,0);play(start[e.kind],e.root.position.x,e.kind==='lightning'?.78:.7,3);});
G.bus.on('elementPulse',({effect:e})=>{const s=sustain[e.kind];if(!s||e.disposed||!pulses.has(e))return;const last=pulses.get(e);if(e.age-last>=s[1]){pulses.set(e,e.age);play(s[0],e.root.position.x,s[2],s[1]-2);}});
G.bus.on('elementStop',({effect:e})=>pulses.delete(e));
G.bus.on('enemyCharge',d=>play(d.element==='fire'?'fireRoar':'beamCharge',d.ent?.x,.6,6));
G.bus.on('terrainLog',d=>play('woodTumble',d.x,.75,15));
G.bus.on('bossSignatureStart',d=>play(d.boss?.type==='lap8Boss1'?'windVortex':'beamCharge',d.boss?.x,.6,18));
G.bus.on('weaponExplosion',d=>{const mack=d.origin?.hero==='mack'||d.ent?.type==='mack';
 const name=d.grenade?'grenadeBlast':mack?'bazookaBlast':d.element==='fire'||d.origin?.hero==='nuko'?'fireIgnite':d.element==='slash'?'slash':d.element==='star'||d.element==='pop'?'pop':'hitBig';
 play(name,d.x,d.ent?.companion?.20:d.ent?.team===0?.85:.65,3);});
G.bus.on('scene',()=>{pulses=new WeakMap();states=new WeakMap();gates.clear();});
function shot(d){
 const o=d.origin||{},hero=o.hero||d.ent?.type,move=o.move||'',kind=d.kind;
 if(hero==='genghis')return true; // bowRelease owns the actual string release
 let sound=null;
 if(hero==='mack')sound=d.grenade||/^mkG(?:L|renade)/.test(move)?'grenadeLaunch':/^mkBazooka/.test(move)?'bazookaLaunch':o.state==='fworks'?'beamShot':/^mkShotgun/.test(move)?'shotgun':'gunshot';
 else if(kind==='beam'||kind==='laser')sound='beamShot';
 else if(/grenade/i.test(kind||''))sound='grenadeLaunch';
 else if(hero==='nuko'&&o.air&&o.down)sound='fireIgnite';
 else if(kind==='bolt'&&(/mecha|mech|machine/i.test(d.ent?.type||'')))sound='machinegun';
 else if(kind==='flame'||kind==='fire')sound='fireIgnite';
 else if(kind==='thunder'||kind==='lightning')sound='lightningStrike';
 if(!sound)return false;
 play(sound,d.x??d.ent?.x,d.ent?.companion?.18:d.ent?.team===0?.8:.55,sound==='shotgun'?3:1);return true;
}
function sword(p,def={}){const weapon=p.publishedMotion?.armory,family=weapon?G.equipmentVisual?.family?.(weapon):null;return p.team===0&&['inu','wanden','kuro'].includes(p.type)&&!def.fist&&!['gun','magic','fist','gadget'].includes(family);}
function swing(d){const p=d.ent;if(!p||d.kind!=='slash'||!sword(p,d.def))return false;const draw=p.type==='wanden'||d.def?.iai,name=draw?'bladeDraw':p.type==='kuro'||d.def?.finisher?'bladeHeavy':'bladeCut';play(name,p.x,p.companion?.16:.82,0);return true;}
function native(p,r){
 let prev=states.get(p);const charge=r.state==='nrailchg';
 const m=p.publishedMotion;
 // Draw/dash cuts and several signature actions are native states rather than
 // r.atk objects. Give their visible release the same blade sound as combos.
 if(r.state!=='attack'&&m&&sword(p,m.def)&&m.act&&m.time>=m.act[0]&&m.time<=m.act[1]){
  const key=m.id+':'+r.state;
  if(!prev||prev.cut!==key||m.time<prev.cutTime){swing({ent:p,def:m.def,kind:'slash'});states.set(p,{...prev,state:r.state,tick:G.time.tick,cut:key,cutTime:m.time});prev=states.get(p);}
 }
 if(charge&&(!prev||prev.state!==r.state||G.time.tick-prev.tick>=28)){
  play('beamCharge',p.x,.38,12);states.set(p,{state:r.state,tick:G.time.tick});
 }else if(!charge&&prev?.state!==r.state)states.set(p,{state:r.state,tick:G.time.tick});
}
G.actionSound={shot,native,swing};
})();

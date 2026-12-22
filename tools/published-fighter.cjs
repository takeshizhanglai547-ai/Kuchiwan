'use strict';
// Bundle the pinned reference simulation in a private scope. It never owns DOM, audio,
// a canvas, a renderer, event listeners, storage, timers, or the animation loop.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'..');
const raw=Buffer.from(fs.readFileSync(path.join(root,'beltaction.html'),'utf8').replace(/\r\n/g,'\n'));
const hash=crypto.createHash('sha1').update(Buffer.from(`blob ${raw.length}\0`)).update(raw).digest('hex');
if(hash!=='f8de624f45b07f9a4961a365f0274066f92b20ff')throw Error('published reference changed');
let body=raw.toString('utf8').match(/<script>([\s\S]*)<\/script>/)[1];
// Adapt only ordinary input locomotion. Attack lunges, recoil, throws and dive
// trajectories retain the pinned reference's distances and timing.
for(const [from,to] of [
 ["if(k==='mack' && !air) return (ULT_COST.mack||1) + evoTier(p);\n  return Math.min(2, 1 + evoTier(p));", "return 1; /* All 2.5D finishers cost one stock. */"],
 // Only the repeatable, neutral air string. Directional attacks keep their power.
 ['D(R.dmg)', 'Math.max(1,Math.round(D(R.dmg)/4))'],
 ['D(Math.round(R.dmg*0.55))','Math.max(1,Math.round(D(Math.round(R.dmg*0.55))/4))'],
 ['Math.round(R.shot.dmg*(p.atkMul||1))','Math.max(1,Math.round(R.shot.dmg*(p.atkMul||1)/4))'],
 ['p.x+=mx*SPEED*slow*gmul*(p.spdMul||1);', 'p.x+=_pubHooks.walkX?_pubHooks.walkX(p,mx,slow,gmul):mx*SPEED*slow*gmul*(p.spdMul||1); _pubHooks.laneMove?.(p,false);'],
 ['p.x+=mx*SPEED*(p.jDown?0.3:1.0);', 'p.x+=_pubHooks.airX?_pubHooks.airX(p,mx):mx*SPEED*(p.jDown?0.3:1.0); _pubHooks.laneMove?.(p,true);'],
 ['pr.y=clamp(pr.y+pr.vy,GROUND_TOP-4,GROUND_BOT+4);', 'pr.y=_pubHooks.laneClamp?.(pr.y+pr.vy)??clamp(pr.y+pr.vy,GROUND_TOP-4,GROUND_BOT+4);'],
 ['for(let i=projectiles.length-1;i>=0;i--){ const pr=projectiles[i];', 'for(let i=projectiles.length-1;i>=0;i--){ const pr=projectiles[i]; _pubActiveProjectile=pr; const custom=_pubCustomProjectile(pr);if(custom==="remove"){projectiles.splice(i,1);continue;}if(custom==="skip")continue;'],
 ['function projVsPlayer(pr,p){', 'function projVsPlayer(pr,p,worldHit=false){'],
 ['if(pr.explode && pr.zz<=2){ ring(pr.x,LANE,pr.color);', 'if(pr.explode && pr.zz<=2){ _pubHooks.explosion?.(pr.x,pr.glKind?LANE:pr.y,pr.blastR||90,pr.color,pr); ring(pr.x,LANE,pr.color);'],
 ['if(!near||overIt) return null;', 'if(!worldHit&&(!near||overIt)) return null;'],
 ['if(Math.abs(e.y-p.y)>hh) return;', 'if(_pubHooks.meleeOverlap?.(e,p,reach,hh,def)===false) return;\n    if(!_pubHooks.meleeOverlap&&Math.abs(e.y-p.y)>hh) return;'],
 ['if(def.omni){ if(Math.abs(e.x-p.x)>reach) return; dir=e.x<p.x?-1:1; }', 'if(_pubHooks.meleeOverlap){if(def.omni)dir=e.x<p.x?-1:1;}\n    else if(def.omni){ if(Math.abs(e.x-p.x)>reach) return; dir=e.x<p.x?-1:1; }'],
 ['for(const e of enemies){ if(e.dead||e.grabbedBy) continue; const t=ETYPE[e.type];', 'for(const e of enemies){ if(e.dead||e.grabbedBy||_pubHooks.canGrab?.(e)===false) continue; const t=ETYPE[e.type];'],
 ['function updateHazards(){ for(let i=hazards.length-1;i>=0;i--){ const h=hazards[i]; h.t++;', 'function updateHazards(){ for(let i=hazards.length-1;i>=0;i--){ const h=hazards[i]; _pubActiveHazard=h; h.t++;'],
 ['noHitStopOnce=true; damageEnemy(e, e.burnDmg||2, 0, false);', 'noHitStopOnce=true; _pubBurnDamage(e);'],
 ['e.burnDmg=Math.max(e.burnDmg||0, Math.round(pr.blastDmg*0.10));', 'e.burnDmg=Math.max(e.burnDmg||0, Math.round(pr.blastDmg*0.10)); e._pubBurnOrigin=pr._pubOrigin;'],
 ['e.burnDmg=Math.round(2*mul);', 'e.burnDmg=Math.round(2*mul); e._pubBurnOrigin=_pubOrigin();']
]){if(body.split(from).length!==2)throw Error('native adapter boundary changed: '+from);body=body.replace(from,to);}
// Preserve the authored black-swordsman, equipment and visual hooks when regenerating.
for(const patch of JSON.parse(fs.readFileSync(path.join(root,'tools/published-fighter-patches.json'),'utf8'))){
 if(body.split(patch.from).length!==2)throw Error('gameplay patch boundary changed: '+patch.from.slice(0,90));
 body=body.replace(patch.from,()=>patch.to);
}
for(const [from,to]of [
 ['if(pr.explode && pr.zz<=2)','if(pr.explode && pr.zz<=(_pubHooks.projectileFloor?.(pr)??0)+2)'],
 ['|| pr.zz<-30)','|| pr.zz<(_pubHooks.projectileFloor?.(pr)??0)-30)'],
 ['if(Math.abs(e.x-pr.x)<e.w*0.5+pr.r && Math.abs(e.y-pr.y)<(pr.wave?44+pr.r*0.3:(pr.blast?62:30)) && (pr.blast?pr.zz<e.h+50:pr.zz<e.h))','if(_pubHooks.projectileOverlap?_pubHooks.projectileOverlap(pr,e):(Math.abs(e.x-pr.x)<e.w*0.5+pr.r && Math.abs(e.y-pr.y)<(pr.wave?44+pr.r*0.3:(pr.blast?62:30)) && (pr.blast?pr.zz<e.h+50:pr.zz<e.h)))']
]){if(body.split(from).length!==2)throw Error('terrain adapter boundary changed: '+from);body=body.replace(from,to);}
const at=body.indexOf('function updateEnemies(){'),end=body.indexOf('    if(t.boss){ bossTick',at);
if(at<0||end<0)throw Error('reaction boundary not found');
const separationStart=body.indexOf('  // separation',end),separationEnd=body.indexOf('  updateGait();',separationStart);
if(separationStart<0||separationEnd<0)throw Error('reaction separation boundary not found');
const reactions=(body.slice(at,end).replace('function updateEnemies(){','function _pubReactions(){')+'    continue;\n  }\n'+body.slice(separationStart,separationEnd)+'}\n').replace('e.y=clamp(e.y,GROUND_TOP,GROUND_BOT);','e.y=_pubHooks.laneClamp?.(e.y)??clamp(e.y,GROUND_TOP,GROUND_BOT);');
const pre=`// Published fighter: generated from main b5c01428, blob ${hash}.
// Regenerate with node tools/published-fighter.cjs. Never edit this generated module.
(function(){'use strict'; const G=window.G;
G.publishedFactory=function(_pubHooks={}){
  let _pubActiveProjectile=null,_pubActiveHazard=null,_pubActiveBurn=null;
  let _pubSeed=1; const Math=Object.create(globalThis.Math);
  const _pubSeedTo=n=>{_pubSeed=(n>>>0)||1;};
  Math.random=()=>{_pubSeed=(_pubSeed+0x6D2B79F5)|0;let t=Math.imul(_pubSeed^(_pubSeed>>>15),1|_pubSeed);t=(t+Math.imul(t^(t>>>7),61|t))^t;return ((t^(t>>>14))>>>0)/4294967296;};
  const _pubAbsorb=()=>{let p;const f=function(){return p;};p=new Proxy(f,{get(t,k){if(k===Symbol.toPrimitive)return ()=>0;if(k==='width')return 10;return p;},set(){return true;},apply(){return p;},construct(){return p;}});return p;};
  const _pubNull=_pubAbsorb();
  const document={getElementById:()=>_pubNull,createElement:()=>_pubNull,addEventListener(){}};
  const navigator={maxTouchPoints:0};
  const localStorage={getItem:()=>null,setItem(){},removeItem(){}};
  const addEventListener=()=>{},requestAnimationFrame=()=>{},setTimeout=()=>{},setInterval=()=>{},clearInterval=()=>{};
  const performance={now:()=>0}; const location={hash:''};
  const window=new Proxy({innerWidth:1280,innerHeight:720,devicePixelRatio:1,addEventListener,Math},{has(){return false;}});
`;
const observed=['grabGanzan','beginDunk','beginScrew','beginWheel','grabStraight','grabZankai','beginGiantSwing','beginTriangle',
 'grabZapBlast','grabPsy','grabFreeze','grabGale','grabGuardSlam','grabGuardUpper','grabGuardHammer','grabGuardToss','grabSteal',
 'grabSayaKudaki','grabTenNagashi','grabSuemono','grabHaisha','grabMackGun','grabMackRocket','grabMackDrill','grabMackBuson'];
for(const name of observed)if(!body.includes('function '+name+'('))throw Error('display observer target missing: '+name);
const api=fs.readFileSync(path.join(root,'tools/published-fighter-api.inc.js'),'utf8').replace('/*@@DISPLAY_WRAPPERS@@*/',observed.map(n=>`${n}=_pubObserve('${n}',${n});`).join('\n'));
fs.writeFileSync(path.join(root,'inu25d/src/52_published_fighter.js'),(pre+body+'\n'+reactions+'\n'+api+'\n};})();\n').replace(/[ \t]+$/gm,''));
console.log('wrote isolated published fighter, reference '+hash);

// Private-scope adapter API. Every named combat action uses the original implementation above.
sndOn=false;gimOn=false;attractOn=false;state='play';hardMode=false;lap=1;
const _pubDamage=damageEnemy, _pubUlt=beginUlt, _pubSteal=bossSteal, _pubSourceTypes=new Map();
let _pubGrabDepth=0;
let _pubBossRangedHit=false,_pubAnyRangedHit=false,_pubOtherDamage=false;
function _pubOrigin(){return {hero:player.kind,state:player.state,move:player.atk?.type,air:player.z>30,
 down:!!player.atk?.def.gwDownward||!!(player.jMkDown||player.jFire||player.jDown||player.atk?.air&&K.down)};}
const _pubSpawn=spawnProj;
spawnProj=function(...args){const result=_pubSpawn(...args),q=projectiles[projectiles.length-1];
 if(q?.owner==='player')q._pubOrigin=_pubActiveProjectile?._pubOrigin||_pubActiveHazard?._pubOrigin||_pubOrigin();return result;};
function _pubBurnDamage(e){_pubActiveBurn=e._pubBurnOrigin||{hero:player.kind,state:'burn'};
 try{return damageEnemy(e,e.burnDmg||2,0,false);}finally{_pubActiveBurn=null;}}
const _pubLaunch=launchEnemy;
launchEnemy=function(e,...args){
  if(e.target&&(e.protected||e.target._frenzyShift||e._pubArmoredFrame===gf))return;
  return _pubLaunch(e,...args);
};
// Shima's grab rune detonates long after release; retain its grab provenance
// without changing the reference detonation, splash damage or visual clock.
const _pubZankai=zankaiBoom;
zankaiBoom=function(...args){_pubGrabDepth++;try{return _pubZankai.apply(this,args);}finally{_pubGrabDepth--;}};
bossSteal=function(type){return _pubSteal(_pubSourceTypes.get(type)||type);};
damageEnemy=function(e,...args){const scale=_pubHooks.damageScale?.()??1;if(scale!==1)args[0]=Math.round(args[0]*scale);
  const before=e.hp,context={grab:_pubGrabDepth>0||!!_pubActiveProjectile?._pubGrab,projectile:!!_pubActiveProjectile||!!_pubActiveBurn,
    shot:_pubActiveProjectile,hazard:_pubActiveHazard,origin:_pubActiveProjectile?._pubOrigin||_pubActiveHazard?._pubOrigin||_pubActiveBurn||_pubOrigin()};
  const accepted=_pubHooks.beforeHit?.(e,args,context);
  if(context.ranged)_pubAnyRangedHit=true;
  if(context.noStop&&e.hp>0)_pubBossRangedHit=true;
  if(accepted===false){if(context.noStop)e._pubArmoredFrame=gf;return;}
  if(context.armor&&Math.round(args[0])<e.hp){
    e.hp-=Math.max(1,Math.round(args[0]));
    e.hitFace=10;hitFx(e.x,e.y-e.h*.5,args[0],false,'#ffe09b');
    addCombo(Math.max(1,Math.round(args[0])));
    e._pubArmoredFrame=gf;noHitStopOnce=false;
    if(context.bossArmor&&!context.noStop)freeze(2);
  }else{context.armor=false;e._pubArmoredFrame=-1;_pubDamage(e,...args);}
  if(before>e.hp&&(!context.ranged&&!context.noStop||e.target?.def?.boss&&e.hp<=0))_pubOtherDamage=true;
  if(_pubHooks.hit)_pubHooks.hit(e,before-e.hp,args,context);};
beginUlt=function(p,name){_pubUlt(p,name);if(_pubHooks.ult)_pubHooks.ult(p,name||ULT_NAME[p.kind]);};
const _pubCarryKeys=['level','xp','xpNext','maxHp','atkMul','defMul','spdMul','dim','dimMax','weapon','heldWeapon','stolen','ammo','armory','permWeapon','coinMul'];
// Display events observe real throw entry functions, including instantaneous throws.
// The wrapper calls the unchanged function with the same this/arguments and return value.
let _pubDisplay=null,_pubDisplaySerial=0;
const _pubPunch=punchImpact;
punchImpact=function(e){const before=e.hp;_pubPunch(e);_pubHooks.hit?.(e,before-e.hp,[6,0,false],{grab:true,projectile:false});};
function _pubObserve(id,fn){return function(...args){const prior=new Set(projectiles);_pubGrabDepth++;_pubHooks.grabStart?.(id);
  try{const result=fn.apply(this,args);_pubDisplay={id,at:gf,serial:++_pubDisplaySerial,target:args[0]||null};return result;}
  finally{for(const pr of projectiles)if(!prior.has(pr))pr._pubGrab=true;_pubGrabDepth--;_pubHooks.grabEnd?.(id);}};}
/*@@DISPLAY_WRAPPERS@@*/
function _pubRangedDamage(e,dmg,kb,knock,origin){const old=_pubActiveProjectile;_pubActiveProjectile={_pubOrigin:origin,owner:'player'};try{return damageEnemy(e,dmg,kb,knock);}finally{_pubActiveProjectile=old;}}
function _pubCommandBounds(){return player.kind==='genghis'&&_pubHooks.commandBounds?.()||[camX+30,Math.min(WORLD_END-30,camX+W-30)];}
function _pubCustomProjectile(pr){if(!pr.gwKind)return null;const [left,right]=_pubCommandBounds();return G.horseArcher?.projectile(pr,{p:player,actor:_pubHooks.actor?.(),enemies,damage:damageEnemy,left,right,floor:q=>_pubHooks.projectileFloor?.(q)??0,laneClamp:y=>_pubHooks.laneClamp?.(y)??y,clock:gf});}
G.kuroCombat?.install({ATK,WEAPONS,WEAPON_COMBO,SPECIAL_BASE,SPECIAL_UP,AIR_SPECIAL,WEAPON_SPECIAL,AIR_ULT});
G.horseArcher?.install({ATK,WEAPONS,WEAPON_COMBO,SPECIAL_BASE,SPECIAL_UP,AIR_SPECIAL,WEAPON_SPECIAL,AIR_ULT});
return {
  reset(kind,seed,carry){
    _pubSeedTo(seed||1);gf=0;setupRoster(kind);player=players[0];resetPlayer(player,true);player.invuln=0;
    if(kind==='kuro'&&!carry){player.maxHp=Math.round(player.maxHp*1.18);player.hp=player.maxHp;}
    player.x=240;player.y=LANE;player.z=0;player.vz=0;players[1].active=false;state='play';
    enemies=[];projectiles=[];particles=[];hazards=[];items=[];vehicles=[];npcs=[];hitStop=0;slowmo=0;resetCombo();_pubDisplay=null;
    if(carry)for(const k of _pubCarryKeys)if(carry[k]!=null)player[k]=Array.isArray(carry[k])?carry[k].slice():carry[k];player.hp=player.maxHp;
    useInput(player.in);this.clearInput();return player;
  },
  clearInput(){const i=player.in;for(const k in i.keys)i.keys[k]=false;
    for(const k in i.K)i.K[k]=false;for(const k in i.pressed)i.pressed[k]=false;
    i.cardSeq.length=i.dirTaps.length=i.downTaps.length=0;i.stickRot=-999;
    player.charge=0;player.atkHeld=false;player.atkHoldF=0;useInput(i);},
  clearEdges(){const i=player.in;for(const k in i.pressed)i.pressed[k]=false;
    i.cardSeq.length=i.dirTaps.length=i.downTaps.length=0;i.stickRot=-999;player.charge=0;player.atkHeld=false;useInput(i);},
  input(s){const i=player.in;
    i.K.left=s.left;i.K.right=s.right;i.K.up=s.up;i.K.down=s.down;i.K.atk=s.attack;i.K.grab=s.grab;i.K.grd=s.dodge;
    for(const [key,src]of [['atk','attack'],['grab','grab'],['jump','jump'],['grd','dodge']])if(s.pressed[src])i.pressed[key]=true;
    i.cardSeq=s.cards;i.dirTaps=s.taps;i.downTaps=s.downs;i.stickRot=s.rotation;useInput(i);
  },
  enemy(type,x,y,opts){
    const src=ETYPE[type]?type:'wolf';spawnEnemy(src,x,y);const e=enemies[enemies.length-1];
    if(opts){const alias='_pub_'+(opts.key||e.id);_pubSourceTypes.set(alias,src);ETYPE[alias]=Object.assign({},ETYPE[src],opts.def||{});e.type=alias;Object.assign(e,opts.values||{});}
    return e;
  },
  forget(e){if(player.grabEnemy===e){e.dead=true;e.grabbedBy=0;releaseGrab();_pubDisplay=null;}const i=enemies.indexOf(e);if(i>=0)enemies.splice(i,1);},
  gripControl(action){if(player.state!=='grab')return false;
    if(action==='release'){releaseGrab();_pubDisplay=null;return true;}
    if(action==='strike'&&player.grabEnemy&&!player.grabEnemy.dead&&player.grabSub!=='punch'){
      player.grabSub='punch';player.grabAnim=0;_pubDisplay={id:'grabStrike',at:gf,serial:++_pubDisplaySerial,target:player.grabEnemy};return true;}
    return false;
  },
  step(){gf++;const before={state:player.state,id:player.atk?.type,dim:player.dim},previousProjectiles=new Set(projectiles),previousHazards=new Set(hazards),grabbing=player.state==='grab'||!!player.grabEnemy;
    const stopBefore=hitStop,slowBefore=slowmo,strBefore=slowStr,maxBefore=slowMax,hpBefore=player.hp;
    _pubBossRangedHit=_pubAnyRangedHit=_pubOtherDamage=false;
    const [commandLeft,commandRight]=_pubCommandBounds();
    const custom={p:player,actor:_pubHooks.actor?.(),enemies,damage:damageEnemy,launch:launchEnemy,left:commandLeft,right:commandRight,keys:K,pressed,clock:gf,weapon:WEAPONS[player.weapon],attack:beginAttack,shoot:(...args)=>{spawnProj(...args);return projectiles[projectiles.length-1];},projectiles,hooks:_pubHooks,rotation:rotationReady,consume:consumeCmd,cost:air=>ultCost(player,air),command:()=>dpReady(player.facing)?'dp':hadokenReady(player.facing)?'hadou':downUpReady()?'du':stingerReady(player.facing)?'dash':null,ult:(id,cost)=>{beginUlt(player,ATK[id].name);beginAttack(id);player.dim-=cost;player.invuln=Math.max(player.invuln,24);},ranged:_pubRangedDamage,walk:mx=>_pubHooks.walkX?.(player,mx,1,1)??mx*7.4,lane:air=>_pubHooks.laneMove?.(player,air)};
    const handled=G.kuroCombat?.step(custom)||G.horseArcher?.step(custom);
    if(!handled)updatePlayer();G.horseArcher?.after(custom);saveInput(player.in);const restoreReactions=_pubHooks.reactionFrame?.();try{_pubReactions();}finally{restoreReactions?.();}
    for(const pr of projectiles)if(!previousProjectiles.has(pr)){if(grabbing&&!pr.gwScheduled)pr._pubGrab=true;_pubHooks.projectile?.(pr);}
    try{updateProjectiles();}finally{_pubActiveProjectile=null;}
    for(const h of hazards)if(!previousHazards.has(h)&&!h._pubOrigin)h._pubOrigin=_pubOrigin();
    try{updateHazards();}finally{_pubActiveHazard=null;}updateCombo();
    if((_pubBossRangedHit||_pubAnyRangedHit&&_pubHooks.keepBossMoving?.())&&!_pubOtherDamage&&player.hp===hpBefore){hitStop=stopBefore;slowmo=slowBefore;slowStr=strBefore;slowMax=maxBefore;}
    const after={state:player.state,id:player.atk?.type,dim:player.dim};
    if((before.state!==after.state||before.id!==after.id)&&_pubHooks.action)_pubHooks.action(after,before);
    return after;
  },
  revive(){resetPlayer(player,false);player.active=true;state='play';},
  gainXp(amount){gainXp(amount*10);},
  // The caller already resolved the 3D projectile/body overlap. Keep native
  // dodge/parry/guard/damage, without reapplying the old flat 64px height gate.
  incomingProjectile(pr){return projVsPlayer(pr,player,true);},
  holdByEnemy(owner){
    if(!canGrabPlayer(player))return false;
    startEnemyGrab({owner},player);
    return true;
  },
  releaseEnemyHold(owner){
    const grip=player.grabbedByEnemy;
    if(grip?.owner!==owner)return false;
    const held=grip.escapeMash<5;
    releaseEnemyGrab(grip);
    return held;
  },
  receive(e,dmg,info){
    if(info?.direct){hurtPlayer(player,dmg,info.dir||1,!!info.knock, null,info.inv,info.launch);}
    else {const mult=foeAtkMul(e)*(ETYPE[e.type].boss?2:1);hitOnePlayer(player,e,dmg/mult,!!info?.knock,-100000,100000,!!info?.unblock,info?.zmax??100000,info?.inv,info?.launch);}
  },
  get player(){return player;},get enemies(){return enemies;},get projectiles(){return projectiles;},get hazards(){return hazards;},get particles(){return particles;},
  get clock(){return gf;},get freeze(){return hitStop;},set freeze(n){hitStop=n;},
  get combo(){return combo;},get seed(){return _pubSeed;},seedTo:_pubSeedTo,
  get display(){return _pubDisplay;},
  randomTo(fn){Math.random=fn;},
  takeSlow(){const r={frames:slowmo,scale:slowStr};slowmo=0;slowMax=0;return r;},
  drainParticles(){const from=Math.max(0,particles.length-48),r=particles.filter((p,i)=>i>=from||p.k==='fsword'||p.k==='hsword'||p.k==='vbolt');particles.length=0;return r;},
  groundHeight(x){return groundLift(x);},
  carry(){return Object.fromEntries(_pubCarryKeys.map(k=>[k,Array.isArray(player[k])?player[k].slice():player[k]]));},
  equipmentCatalog(){const d=defaultWeaponFor(player.kind);return Object.entries(WEAPONS).filter(([id,w])=>w.who||id===d).map(([id,w])=>({id,name:w.name,cost:id===d?0:weaponPrice(id),owner:w.who||player.kind,eligible:id===d||canPick(player,id),default:id===d,col:w.col,dmg:w.dmg||1,reach:w.reach||1,kb:w.kb||1,combo:(WEAPON_COMBO[id]||[]).slice(),ultName:ATK[WEAPON_SPECIAL[id]?.ult]?.name||'',airName:ATK[WEAPON_SPECIAL[id]?.air]?.name||''}));},
  equipmentSnapshot(){return {weapon:player.weapon,weaponT:player.weaponT,heldWeapon:player.heldWeapon,armory:(player.armory||[]).slice(),permWeapon:player.permWeapon};},
  restoreEquipment(s){for(const k of ['weapon','weaponT','heldWeapon','permWeapon'])player[k]=s[k];player.armory=s.armory.slice();},
  equipStock(id,grant=false){const d=defaultWeaponFor(player.kind);if(typeof id!=='string'||!Object.prototype.hasOwnProperty.call(WEAPONS,id)||!(id===d||canPick(player,id))||!(grant||id===d||(player.armory||[]).includes(id)))return false;if(grant)gainWeaponStock(player,id);else giveWeapon(player,id);return true;},
  toolCatalog(){return ['potion','fullPotion','energy','manju'].map((id,i)=>({id,name:SHOP_ITEMS[i].name,cost:SHOP_ITEMS[i].cost,description:i===3?'HPと奥義ストックを全回復':SHOP_ITEMS[i].desc}));},
  toolSnapshot(){return {hp:player.hp,dim:player.dim};},
  restoreTool(s){player.hp=s.hp;player.dim=s.dim;},
  applyTool(id){const i=['potion','fullPotion','energy','manju'].indexOf(id);if(i<0||player.hp<=0||player.state==='dead')return false;const before={hp:player.hp,dim:player.dim},flags=players.map(p=>p.active);try{players.forEach(p=>p.active=p===player);SHOP_ITEMS[i].buy();}finally{players.forEach((p,j)=>p.active=flags[j]);}return before.hp!==player.hp||before.dim!==player.dim;},
  cost(air){return ultCost(player,air);},
  setBounds(left,end){camX=Math.max(0,left);if(Number.isFinite(end))WORLD_END=end;},
  catalog(hero,slot,air,level){const p={kind:hero,level:level||1};
    const id=air?airSpecialFor(p,slot):specialFor(p,slot);
    return {id:id||(hero==='nuko'?'nrailchg':slot==='down'?'slide':'iaidash'),def:id?ATK[id]:null};},
  metadata:{base:SPECIAL_BASE,air:AIR_SPECIAL,slots:SPECIAL_SLOTS,upgrades:SPECIAL_UP},
  stats(type){return ETYPE[type]||ETYPE.wolf;},
};

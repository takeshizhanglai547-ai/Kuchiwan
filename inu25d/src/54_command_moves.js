// Published fighter bridge; retain the existing 3D scene, foes, props and effects.
// Legacy converter below remains available to historic stage-one tests only.
(function(){'use strict';
const G=window.G;
if(G.publishedFactory){
  const S=60, engines=new WeakMap(), visuals=new Map();
  // Preserve reference pixels across world-unit round trips. A 400px boundary
  // becoming 399.99999999999994 changes strict projectile hit tests by one tick.
  const pixel=(v,previous)=>Number.isFinite(previous)&&Math.abs(v-previous)<1e-8?previous:Math.abs(v-Math.round(v))<1e-9?Math.round(v):v;
  let current=null;
  const ground=(x,z)=>G.terrain?.heightAt(x,z)||0;
  function rebaseFloor(ctx,floor){const delta=(floor-(ctx.floor||0))*S;if(delta){const r=ctx.ref.player;if(r.z>0||r.state==='jump'||ctx.surfaceAdjusted){r.z=Math.max(0,r.z-delta);if(r.z===0&&r.vz<0)r.vz=0;}for(const e of ctx.foes.values())e.z-=delta;for(const q of ctx.ref.projectiles){q.zz=(q.zz||0)-delta;if(Number.isFinite(q.zFloor))q.zFloor-=delta;}for(const h of ctx.ref.hazards)if(Number.isFinite(h.hy))h.hy-=delta;}ctx.floor=floor;}
  // The 3D roster already applies innate speed traits through p.spd. Preserve
  // earned native upgrades as a ratio, without applying the innate trait twice.
  const walkBuff=r=>(r.spdMul||1)/({watch:1.18,wanden:.94,mack:1.12}[r.kind]||1);
  const animation=(r)=>r.state==='attack'?(r.atk?.def.rise?'specialUp':r.atk?.def.combo?'atk'+Math.min(4,r.atk.def.combo):r.atk?.air?'airAtk':'special'):
    r.state==='jump'?(r.vz>0?'jump':'fall'):r.state==='roll'||r.state==='jdodge'?'dodge':
    r.state==='hurt'?'hurt':r.state==='down'?'down':r.state==='dead'?'ko':r.state==='guard'||r.state==='charge'?'charge':
    r.state==='idle'?(Math.abs(r.vx)>0.1?'run':'idle'):'special';
  const grabHit=(ctx,e)=>!!ctx.grabAction||e.grabbedBy>0||ctx.ref.player.grabEnemy===e||/^(grab|dunk|wheel|screw|gswing|tkick|gupper|gpound|wthrow|mthrow)$/.test(ctx.ref.player.state);
  // Projectile provenance is authoritative: a normal shot fired before a grab
  // never becomes a grab attack just because its owner is holding somebody now.
  const damageIsGrab=(ctx,e,source)=>source?.projectile?!!source.grab:!!source?.grab||grabHit(ctx,e);
  // One player and one combat context. A brother taking over does not
  // trigger KO, consume a shared life, or advance the prison relay.
  function passBaton(p,ctx){
    const n=ctx.ref,r=n.player;
    if(p.dead||r.hp>0||p.companion||p.type!=='trio')return false;
    if(p.trioCount<=1){p.trioCount=0;return false;}
    const {x,y,z,facing}=r,owner=r.grabbedByEnemy?.owner;
    if(owner?._bossVictim===p)G.bossGrapples?.release(owner,true);
    p.trioCount--;
    n.revive();
    // Restore the actual belt position, including height on a platform.
    Object.assign(r,{x,y,z,facing,state:z>0?'jump':'idle',spinTap:false,invuln:80,lives:ctx.trioLives});
    p.hurtPresentation=null;p.publishedVictim=null;
    G.ailments?.clear(p);
    n.clearInput();G.commandInputs?.reset(ctx);
    return true;
  }
  G.bus.on('revive',({ent:p})=>{if(p?.type==='trio'&&!p.companion)p.trioCount=3;});
  function syncHero(p,ctx){const r=ctx.ref.player, oldLevel=p.level||1;
    const switched=p.type==='trio'&&passBaton(p,ctx);
    const bounds=G.stage?.bounds?.()||{xmin:0,xmax:1000,zmin:G.cfg.ZMIN,zmax:G.cfg.ZMAX};
    const originalX=r.x/S;p.x=G.U.clamp(originalX,bounds.xmin+p.radius,bounds.xmax-p.radius);if(p.x!==originalX)r.x=p.x*S;
    rebaseFloor(ctx,ctx.surfaceFloor??ground(p.x,p.z));p.y=ctx.floor+Math.max(0,r.z/S);p.vy=r.vz/S;p.vx=r.vx/S;p.face=r.facing;p.onGround=r.z<=0;
    p.hp=r.hp;p.maxHp=r.maxHp;p.level=r.level;p.xp=r.xp;p.xpNext=r.xpNext;
    p.dim=r.dim;p.dimMax=r.dimMax;p.ult=Math.min(100,100*r.dim/ctx.ref.cost(!p.onGround));p.sp=r.dim;
    p.inv=r.invuln;p.charge=r.charge;p.atkMul=r.atkMul;p.publishedState=r.state;p.refAttack=r.state==='attack'?r.atk:null;
    p.state=r.state==='dead'?'ko':r.state==='jump'?'air':r.state==='roll'||r.state==='jdodge'?'dodge':r.state==='attack'?'atk':r.state;
    p.dead=r.hp<=0;p.atk=null;
    G.equipmentVisual?.sync(p);if(!p.companion)G.horseArcher?.hud(p);
    // Read-only display clock. It never selects a move or advances the simulation.
    const pa=r.state==='attack'?r.atk:null;
    p.publishedMotion=pa?{id:pa.type,t:pa.t,hold:pa.hold,holdMax:pa.def.hold||0,air:!!pa.air,def:pa.def,tier:pa.tier||0,
      armory:pa.armory,chargeTicks:pa.chg,time:pa.t+Math.min(pa.chg,pa.def.hold||0),duration:pa.def.dur,act:pa.def.act}:
      r.state==='slide'?{id:'slide',t:r.slideT,time:r.slideT,duration:22,act:[1,15]}:
      r.state==='iaidash'?{id:'iaidash',t:r.iaiT,time:r.iaiT,duration:r.iaiMax,act:[1,r.iaiMax-3]}:
      G.publishedMotion?.describe(r,ctx.ref)||null;
    p.publishedVictim=(r.grabEnemy||ctx.ref.display?.target)?.target||null;
    const anim=r.state==='walk'||r.state==='idle'&&Math.abs(p.vz)>.001?'run':animation(r),len=r.atk?.def.dur||28;
    if(p.anim!==anim)G.setAnim(p,anim,len);
    p.animT=r.state==='attack'?r.atk.t+r.atk.chg:p.animT+1;
    if(G.game){G.game.level=r.level;G.game.xp=r.xp;G.game.xpNext=r.xpNext;G.game.combo=ctx.ref.combo.count;
      G.game.publishedCarry=G.kosodoro?.cleanCarry(p,ctx.ref.carry())||ctx.ref.carry();}
    if(r.level>oldLevel)G.bus.emit('levelUp',{ent:p,level:r.level,hpUp:p.maxHp-(p._lastMaxHp||p.maxHp)});
    p._lastMaxHp=p.maxHp;
    if(switched){
      const remaining=p.trioCount;
      G.bus.emit('trioSwitch',{ent:p,remaining});
      G.fx?.burst?.('paws',p.x,p.y+.64,p.z,{count:4,scale:.85,color:remaining===2?'#63c3ff':'#ffd54e'});
      G.fx?.burst?.('dust',p.x,p.y+.08,p.z,{count:4,scale:.8});
      G.fx?.text?.(remaining===2?'次はぼく！　あと２匹':'末っ子にまかせて！',0,p.height+.32,0,'say',{ent:p,life:66});
      G.audio?.sfx?.('poof',{pitch:remaining===2?1.14:1.29,vol:.52});
    }
    return switched;
  }
  // The native fighter reads defMul only on accepted damage, after guard and
  // reflection. Restore it before syncHero snapshots the next stage's stats.
  function withArmor(p,r,resolveHit){
    const percent=G.wardrobe?.defense(p)||0;
    if(!percent)return resolveHit();
    const base=r.defMul;
    r.defMul=(base||1)*(100-percent)/100;
    try{return resolveHit();}finally{r.defMul=base;}
  }
  function sourceEnemy(p,ctx,t){let e=ctx.foes.get(t);if(G.coop?.enabled&&e&&t._publishedOwner!==p)e.controlled=false;
    if(!e){const proto=t.publishedType||({cerbe:'cerberus',slime:'slimeboss',emperor:'boss'}[t.type]||t.type);
      e=ctx.ref.enemy(proto,pixel(t.x*S),0,{key:t.id,def:{boss:!!t.def?.boss,w:t.radius*2*S,h:t.height*S,score:p.companion?0:(t.def?.xp||0)*10,
        evolveTo:null,slimey:false,bomber:false,zombie:false,t1000:false},values:{hp:t.hp,maxHp:t.maxHp}});
      e.target=t;ctx.foes.set(t,e);}
    // Reaction ownership only covers motion. Companions, other players and
    // ongoing world effects can deal damage while this copy is in hitstun.
    if(e.controlled){
      e.hp=t.hp;e.maxHp=t.maxHp;
      if(e.hp>0)e.dead=false;
    }
    if(!e.controlled){e.x=pixel(t.x*S,e.x);e.y=pixel(ctx.lane+(t.z-p.z)*S,e.y);e.z=pixel((t.y-(ctx.floor||0))*S,e.z);e.vz=pixel(-t.vy*S,e.vz);e.vx=pixel(t.vx*S,e.vx);e.facing=t.face;e.hp=t.hp;e.maxHp=t.maxHp;
      e.dead=!!t.dead;e.state='walk';
      e.protected=t.intangible||t.inv>0||(t.state==='spawn'&&!t.hittableSpawn)||(G.coop?.enabled&&t._publishedOwner&&t._publishedOwner!==p&&t.grabbedBy>0);e.transform=e.protected?2:0;e.grabbedBy=e.protected?-1:0;}
    return e;
  }
  function syncFoe(p,e){const t=e.target;if(!t||t.removed)return;if(t.dead){e.hp=0;e.dead=true;e.controlled=false;t.publishedReactive=false;return;}if(G.coop?.enabled){if(e.controlled)t._publishedOwner=p;else if(t._publishedOwner&&t._publishedOwner!==p)return;}
    if(t._frenzyShift){
      if(p._publishedCtx.ref.player.grabEnemy===e)p._publishedCtx.ref.gripControl('release');
      e.controlled=false;e.protected=true;e.grabbedBy=-1;e.hp=t.hp;e.state='walk';
      return;
    }
    // Existing 3D bosses may replace their phase from onKO; preserve the new living phase.
    if(e.dead&&!t.dead&&t.hp>0){e.hp=t.hp;e.maxHp=t.maxHp;e.dead=false;e.state='walk';e.controlled=false;t.publishedReactive=false;return;}
    // Heavy native bosses can absorb a throw's stagger while still labelled
    // "grabbed". Once the holder has finished, that label has no clock and
    // would keep the 3D AI suspended forever. Preserve real carries and timed
    // freeze/down reactions; retire only the released, ownerless grab state.
    const r=p._publishedCtx.ref.player;
    if(!p._publishedCtx.referenceMovement&&e.grabbedBy===0&&r.grabEnemy===e&&['idle','walk','land','jump','hurt','down','dead'].includes(r.state)&&r._kuroCarry?.enemy!==e&&r._kuroThrow?.enemy!==e)r.grabEnemy=null;
    if(!p._publishedCtx.referenceMovement&&e.controlled&&e.state==='grabbed'&&e.grabbedBy===0&&r.grabEnemy!==e&&r._kuroCarry?.enemy!==e&&r._kuroThrow?.enemy!==e){
      e.state=e.z>1?'air':'hurt';e.hurtTimer=14;e.stun=Math.min(e.stun||0,14);
    }
    // A hit callback may already have applied extra damage in the world.
    if(!Number.isFinite(e.hp))e.hp=t.hp;
    t.hp=Math.max(0,Math.min(t.hp,e.hp));if(!e.controlled){if(!e.protected)t.x=e.x/S;return;}
    t._publishedController=p;
    t.x=e.x/S;t.z=p.z+(e.y-p._publishedCtx.lane)/S;t.y=Math.max(G.platforms?.floorAt(t.x,t.z,Math.max(t.y,(p._publishedCtx.floor||0)+e.z/S)+.05)??ground(t.x,t.z),(p._publishedCtx.floor||0)+e.z/S);t.vx=e.vx/S;t.vy=-e.vz/S;
    t.face=e.facing;t.grabbedBy=e.grabbedBy;t.frozen=e.frozen||0;t.publishedReactive=!e.dead&&(e.state!=='walk'||e.frozen>0||e.stun>0);
    t.onGround=t.y<=(G.platforms?.floorAt(t.x,t.z,t.y+.05)??ground(t.x,t.z))+1e-6;if(t.flashT>0)t.flashT--;if(t.hpShowT>0)t.hpShowT--;
    if(['grabbed','hurt','down','air','blastoff'].includes(e.state)){G.combat.cancel(t);t.pending=null;t.atkArmor=false;}
    if(!t.dead){const st=e.grabbedBy?'grabbed':e.state==='air'?'down':e.state==='walk'?'idle':e.state;
      if(t.state!==st)G.setState(t,st);const anim=e.grabbedBy?'hurt':e.state==='air'||e.state==='down'?'down':e.state==='hurt'?'hurt':'idle';if(t.anim!==anim)G.setAnim(t,anim);}
    if(!t.publishedReactive){e.controlled=false;if(t._publishedController===p)delete t._publishedController;if(t._publishedOwner===p)delete t._publishedOwner;}
  }
  function input(p,ctx){const I=G.input,C=G.commands;
    if(G.ailments?.asleep(p)){ctx.ref.clearInput();G.commandInputs?.reset(ctx);return;}
    if(G.commandInputs){ctx.ref.input(G.commandInputs.read(p,ctx));return;}
    ctx.ref.input({left:C.forward(-1),right:C.forward(1),up:C.up(),down:C.down(),attack:I.btn.attack.down,grab:I.btn.grab.down,dodge:I.btn.dodge.down,
      pressed:{attack:I.btn.attack.pressed,grab:I.btn.grab.pressed,jump:I.btn.jump.pressed,dodge:I.btn.dodge.pressed},
      cards:C.cardSeq,taps:C.dirTaps,downs:C.downTaps,rotation:C.stickRot});
  }
  function effects(p,ctx){const active=new Set(ctx.ref.projectiles);
    G.actionSound?.native(p,ctx.ref.player);
    G.publishedSwords?.tick(ctx.ref.clock);
    for(const [pr,v]of visuals)if(v._owner===ctx&&!active.has(pr)){v.obj.parent?.remove(v.obj);v.dispose?.();visuals.delete(pr);}
    for(const pr of active){let v=visuals.get(pr);if(!v){v=G.fx?.makeProjectile?.(pr._pubOrigin?.hero==='genghis'?(pr.gwKind==='thunder'?'thunderArrow':pr.gwKind==='fire'?'fireArrow':pr.gwKind==='bomb'||pr.gwBombSignal?'bombArrow':pr.gwKind==='rain'||pr.gwKind==='signal'?'rainArrow':'arrow'):pr.glKind?'grenade':pr.wave?'wave':pr.spike?'star':pr.blast?'firework':'ball');
      if(!v)continue;v._owner=ctx;visuals.set(pr,v);G.scene.add(v.obj);}
      const x=pr.x/S,y=pr.zz/S+(ctx.floor||0),z=p.z+(pr.y-ctx.lane)/S;
      v.obj.position.set(x,y,z);v.update?.({...pr,x,y,z,r:pr.r/S,age:pr.age||0,vx:pr.vx/S,vy:pr.vzz/S,vz:pr.vy/S,spin:pr.spin});}
    G.elementalFx?.native(p,ctx.ref.hazards,ctx.ref.player,ctx.lane,S);
    G.heroCombatFx?.hazards(p,ctx.ref.hazards,ctx.lane,S);
    const particles=ctx.ref.drainParticles();let n=0;
    for(const f of particles){if(f.k==='vbolt'&&G.elementalFx){G.elementalFx.lightning(f.x/S,0,p.z,{color:'#9ddaff'});continue;}if(G.publishedSwords?.particle(f,p,ctx.lane,ctx.ref.clock,ctx.ref.groundHeight?.(f.x)||0))continue;if(n++>=6)continue;const kind=/holy|slash|cres|blade/.test(f.k)?'slash':/ring|shock/.test(f.k)?'ring':/dust/.test(f.k)?'dust':'sparkle';
      G.fx?.burst?.(kind,(f.x||ctx.ref.player.x)/S,Math.max(0,(ctx.lane-(f.y||ctx.lane))/S),p.z,{count:3,color:f.color||f.col});}
  }
  function props(p,ctx,a){const r=ctx.ref.player;
    G.sceneryDamage?.attack(p,ctx,a);
    if(a&&a.t>=a.def.act[0]&&a.t<=a.def.act[1]&&a.def.dmg>0){
      a.propHits||=new Map();const d=a.def,reach=d.castChain?G.weaponArts.range(p,a):(d.contactRange??d.reach)/S;
      for(const t of G.world.ents){if(t.team!==2||t.dead||t.removed)continue;
        const last=a.propHits.get(t.id);if(last!=null&&(!d.multi||ctx.ref.clock-last<(d.multiGap||8)))continue;
        const dx=(t.x-p.x)*p.face;if((d.omni?Math.abs(dx)>reach+t.radius:dx<-Math.max(16/S,reach*.32)-t.radius||dx>reach+t.radius)||Math.abs(t.z-p.z)>(d.hh||48)/S||t.y+t.height<p.y||t.y>p.y+(d.hh||80)/S)continue;
        a.propHits.set(t.id,ctx.ref.clock);G.combat.damage(t,1,{src:p,dir:p.face,kind:'slash',power:2});}
    }
    for(const pr of ctx.ref.projectiles){if(pr.owner!=='player')continue;pr.propHits||=new Set();
      for(const t of G.world.ents){if(t.team!==2||t.dead||t.removed||pr.propHits.has(t.id))continue;
        if(Math.abs(t.x-pr.x/S)>t.radius+pr.r/S||Math.abs(t.z-p.z-(pr.y-ctx.lane)/S)>.6||t.y>pr.zz/S+pr.r/S||t.y+t.height<pr.zz/S-pr.r/S)continue;
        pr.propHits.add(t.id);G.combat.damage(t,1,{src:p,dir:Math.sign(pr.vx)||p.face,kind:'magic',power:2});}
    }
  }
  const P=G.published={
    attach(p){const ctx={ref:null,foes:new Map(),lane:0,lastId:null,lastState:'idle',p,floor:ground(p.x,p.z)};
      ctx.ref=G.publishedFactory({
        actor:()=>p,
        // Native 2D pixels are not 3D walking units. Keep each original 2.5D
        // character's speed, without scaling command lunges or charging costs.
        walkX(r,mx,slow,gmul){return ctx.referenceMovement?mx*7.4*slow*gmul*(r.spdMul||1):p.dead||r.hp<=0||G.ailments?.asleep(p)?0:G.input.x*p.spd*S*slow*walkBuff(r)*(G.horseArcher?.speed(r)||1)*(G.ailments?.speed(p)??1);},
        airX(r,mx){return ctx.referenceMovement?mx*7.4*(r.jDown?.3:1):mx===0||p.dead||r.hp<=0||G.ailments?.asleep(p)?0:G.input.x*p.spd*S*(r.jDown?.3:1)*walkBuff(r)*(G.horseArcher?.speed(r)||1)*(G.ailments?.speed(p)??1);},
        laneClamp(y){if(ctx.referenceMovement)return undefined;const b=G.stage?.bounds?.()||{};return ctx.lane+(G.U.clamp(p.z+(y-ctx.lane)/S,b.zmin??G.cfg.ZMIN,b.zmax??G.cfg.ZMAX)-p.z)*S;},
        reactionFrame(){return !ctx.referenceMovement?G.platforms?.reactionFrame?.(p,ctx):null;},
        projectileFloor(pr){const x=pr.x/S,z=p.z+(pr.y-ctx.lane)/S,y=pr.zz/S+(ctx.floor||0);return ctx.referenceMovement?0:((G.platforms?.floorAt(x,z,Math.max(y,y-(pr.vzz||0)/S))??ground(x,z))-(ctx.floor||0))*S;},
        commandBounds(){const v=G.cam?.viewRange?.(),b=G.stage?.bounds?.();return v&&b?[Math.max(b.xmin*S+30,v[0]*S+30),Math.min(b.xmax*S-30,v[1]*S-30)]:null;},
        projectileOverlap(pr,e){if(ctx.referenceMovement||!G.terrain?.active)return Math.abs(e.x-pr.x)<e.w*.5+pr.r&&Math.abs(e.y-pr.y)<(pr.wave?44+pr.r*.3:pr.blast?62:30)&&(pr.blast?pr.zz<e.h+50:pr.zz<e.h);const t=e.target,y=pr.zz/S+(ctx.floor||0),z=p.z+(pr.y-ctx.lane)/S,r=pr.r/S;return !!t&&Math.abs(t.x-pr.x/S)<t.radius+r&&Math.abs(t.z-z)<(pr.wave?44+pr.r*.3:pr.blast?62:30)/S&&y+r>=t.y&&y-r<=t.y+t.height;},
        laneMove(r,air){
          if(ctx.referenceMovement||p.dead||r.hp<=0||G.ailments?.asleep(p)||r.in.pressed.atk||r.in.pressed.grab||air&&r.jAtk>0)return;
          // This hook runs only where the native simulation accepts ordinary
          // movement, never in a grab/throw, attack, hurt, cinematic or hitstop.
          // Committed aerial dives keep their authored path.
          const dz=air&&(r.jMkUp||r.jKabuto||r.jDown||r.jDrop||r.jBolt)?0:G.input.z*p.spd*(air?.7:.72)*walkBuff(r)*(G.horseArcher?.speed(r)||1)*(r.charge>.1?.4:1)*(G.ailments?.speed(p)??1);
          const b=G.stage?.bounds?.()||{},old=p.z;
          p.z=G.U.clamp(old+dz,b.zmin??G.cfg.ZMIN,b.zmax??G.cfg.ZMAX);p.vz=p.z-old;
          const delta=p.vz*S;
          // Native lane coordinates are relative to this player. Rebase existing
          // victims/projectiles so walking cannot drag a shot or a downed foe.
          if(delta){for(const e of ctx.foes.values())e.y-=delta;for(const q of ctx.ref.projectiles)q.y-=delta;for(const h of ctx.ref.hazards)if(Number.isFinite(h.y))h.y-=delta;}
        },
        damageScale(){return G.game?.diff?.heroDmg||1;},
        keepBossMoving(){return !ctx.referenceMovement&&G.world.ents.some(e=>e.team===1&&e.def?.boss&&!e.dead&&!e.removed&&!e._frenzyShift&&!e.transforming);},
        meleeOverlap(e,r,reach,hh,d){
          if(ctx.referenceMovement)return Math.abs(e.y-r.y)<=hh&&(d.omni?Math.abs(e.x-r.x)<=reach:
            (e.x-r.x)*r.facing>=reach*.45-Math.max(16,reach*(d.shoulder?.95:.32))&&(e.x-r.x)*r.facing<=reach*1.45);
          // The original test used the enemy centre only. In 3D a sword can
          // visibly cross the near side of a large body without reaching it.
          const radius=(e.target?.radius||0)*S,dx=(e.x-r.x)*r.facing;
          if(d.castChain)return dx>=-radius&&dx<=G.weaponArts.range(p,r.atk)*S+radius&&Math.abs(e.y-r.y)<=hh+radius*.5;
          if(d.contactRange!=null)return Math.abs(e.y-r.y)<=hh+radius*.5&&dx>=(d.omni?-d.contactRange-radius:-p.radius*S)&&dx<=d.contactRange+radius;
          return Math.abs(e.y-r.y)<=hh+radius*.5&&(d.omni?Math.abs(dx)<=reach+radius:
            dx>=Math.min(-p.radius*S,reach*.45-Math.max(16,reach*(d.shoulder?.95:.32))-radius)&&dx<=reach*1.45+radius);
        },
        canGrab(e){return !G.bossGrapples?.resists(e.target);},
        grabStart(id){ctx.grabAction=id;},grabEnd(){ctx.grabAction=null;},
        armoryFinish(weapon,x,y,span,color){
          const family=G.equipmentVisual?.family?.(weapon);
          const effect={gun:'smoke',magic:'magic',fist:'shock',heavy:'shock',chain:'ring',fan:'windRibbon'}[family]||'slash';
          G.fx?.burst?.(effect,x/S,.55,p.z+(y-ctx.lane)/S,{scale:Math.max(.8,span/S),angle:0,color,dir:p.face,count:7});
          G.fx?.burst?.('ring',x/S,.3,p.z+(y-ctx.lane)/S,{scale:1.25,color});
        },
        bomb(x,y){G.heroCombatFx?.firePillar(x/S,p.z+(y-ctx.lane)/S);},
        explosion(x,y,r,color,pr){const z=p.z+(y-ctx.lane)/S;G.bus.emit('weaponExplosion',{ent:p,x:x/S,y:(ctx.floor||0)+Math.max(.56,(pr?.zz||0)/S),radius:r/S,z,grenade:!!pr?.glKind||/^mkGrenade/.test(pr?._pubOrigin?.move||''),origin:pr?._pubOrigin});G.heroCombatFx?.explosion(x/S,z,r/S,color,pr?.glKind);},
        projectile(pr){const r=ctx.ref.player,d=r.atk?.def,h=d?.handling;
          if(h?.speed&&(d.cast||d.revolver)&&pr._pubOrigin?.move===r.atk.type){
            pr.vx=r.facing*h.speed;pr.life=Math.ceil((h.reach-Math.abs(pr.x-r.x))/h.speed);
          }
          G.bus.emit('shoot',{ent:p,kind:pr.wave?'wave':pr.spike?'star':pr.blast?'firework':'ball',x:pr.x/S,y:pr.zz/S,z:p.z+(pr.y-ctx.lane)/S,
          origin:pr._pubOrigin,grenade:pr.glKind,airborne:r.z>S*.45,downward:r.z>S*.45&&(pr.vzz<-.5||pr._pubOrigin?.down)});},
        beforeHit(e,args,source){if(!e.target)return true;const d=ctx.ref.player.atk?.def;
          source.ranged=!!source.projectile||!!source.hazard?._pubOrigin||!damageIsGrab(ctx,e,source)&&!!(d?.cast||d?.pshot||d?.nbeam||d?.flame||d?.mkBazooka||d?.mkGL||d?.mkSnipe||d?.mkShot||d?.mkGrenade||['fworks','nrailfire','mkflame','mkraid'].includes(ctx.ref.player.state));
          source.noStop=G.bossDefense?.ranged(e.target,{projectile:source.ranged,grab:damageIsGrab(ctx,e,source)});
          if(G.coop?.enabled&&e.target._publishedOwner&&e.target._publishedOwner!==p&&e.target.grabbedBy>0)return false;
          if(G.combat.publishedBlock(e.target,{src:p,dir:Math.sign(args[1]||p.face),power:args[2]||d?.special||d?.finisher||d?.knock?2:1,projectile:source.ranged,grab:damageIsGrab(ctx,e,source)}))return false;
          const scale=G.combat.publishedDamageScale?.(e.target,p,{native:e,attack:ctx.ref.player,grab:damageIsGrab(ctx,e,source)})??1;if(scale!==1)args[0]*=scale;
          if(!ctx.referenceMovement&&!p.companion&&G.camp?.rank)args[0]*=1+.08*G.camp.rank(p,ctx.ref.player.weapon);
          if(!ctx.referenceMovement)args[0]*=G.rangedBalance?.scale(source,ctx.ref.player)??1;
          args[0]=G.frenzy?.limit(e.target,args[0])??args[0];
          const power=d?.ultMove||d?.finisher||args[3]?3:args[2]||d?.special?2:1;
          source.armor=!!p.companion||G.combat.absorbStagger(e.target,power,damageIsGrab(ctx,e,source),{projectile:source.ranged,armorBreak:!source.ranged&&!!(d?.ultMove||ctx.ref.player.state==='ult')});
          source.impactPower=power;source.bossArmor=source.armor&&!!e.target.def?.boss;
          source.noStop=!!p.companion||source.bossArmor||G.bossDefense?.ranged(e.target,{projectile:source.ranged,grab:damageIsGrab(ctx,e,source)});
          return true;},
        hit(e,dmg,args,source){ctx.trace.hits.push({tick:ctx.ref.clock,target:e.target?.id,damage:dmg,requested:args[0]});
          if(e.target&&!e.protected){if(!source.armor){if(G.coop?.enabled)e.target._publishedOwner=p;e.controlled=true;}if(dmg>0)G.combat.publishedHit(e.target,dmg,{src:p,dir:Math.sign(args[1]||p.face),knock:!!args[2],native:e,grab:damageIsGrab(ctx,e,source),stop:ctx.ref.freeze,ranged:!!source.ranged,armored:!!source.armor,power:source.impactPower});}},
        ult(r,name){G.bus.emit('ult',{ent:p,id:r.kind+'_ult',name,heroId:r.kind});G.fx?.cutin?.(r.kind,name,()=>{});},
        action(a){ctx.trace.actions.push({tick:ctx.ref.clock,...a});}
      });
      ctx.trace={hits:[],actions:[],hurt:[]};ctx.swung=new WeakSet();
      const carry=G.game?.publishedCarry;ctx.ref.reset(p.type,(G.rng()*4294967296)>>>0,carry);ctx.lane=ctx.ref.player.y;
      if(!carry){const r=ctx.ref.player;r.maxHp=Math.round(r.maxHp*(G.game?.diff?.heroHp||1));r.hp=r.maxHp;}
      if(p.type==='trio'){p.trioCount=3;ctx.trioLives=ctx.ref.player.lives;}
      ctx.ref.player.x=p.x*S;ctx.ref.player.z=Math.max(0,p.y-ctx.floor)*S;ctx.ref.player.facing=p.face;
      ctx.ref.player.level=G.game?.level||1;p._publishedCtx=ctx;p.published=true;engines.set(p,ctx);current=ctx;
      for(const hero in ctx.ref.metadata.base){G.commandMoves.ground[hero]=Object.fromEntries(ctx.ref.metadata.slots.map(slot=>[slot,ctx.ref.catalog(hero,slot,false,1)]));
        G.commandMoves.air[hero]=Object.fromEntries(['dp','hadou','du'].map(slot=>[slot,ctx.ref.catalog(hero,slot,true,1)]));}
      syncHero(p,ctx);return p;
    },
    tick(p){const ctx=engines.get(p);if(!ctx)return;
      p.vz=0;
      const r=ctx.ref.player;if(p.dead){G.input.clearEdges(true);ctx.ref.clearInput();G.commandInputs?.reset(ctx);}
      if(!p.dead&&r.hp<=0){ctx.ref.revive();r.invuln=p.inv||80;G.input.clear();}
      G.ailments?.tick(p,r);
      r.invuln=Math.max(r.invuln,p.inv||0);ctx.ref.freeze=0;
      const bounds=G.stage?.bounds?.();ctx.ref.setBounds(Math.max(0,(G.cam?.viewRange?.()[0]||0)*S),bounds?(bounds.xmax-p.radius)*S:undefined);input(p,ctx);
      const living=new Set(G.world.ents.filter(t=>t.team===1&&!t.removed&&!t.dead));
      for(const t of living){G.bossDefense?.prepare?.(t);sourceEnemy(p,ctx,t);}for(const [t,e]of ctx.foes)if(!living.has(t)){ctx.ref.forget(e);ctx.foes.delete(t);}
      if(!G.ailments?.asleep(p))G.commandInputs?.before(p,ctx);const surfacePrev={x:p.x,z:p.z,y:p.y,onGround:p.onGround};ctx.ref.step();if(!ctx.referenceMovement&&r.state==='attack')G.weaponArts?.tune(r.atk,r);G.platforms?.native(p,ctx,surfacePrev);G.commands.stickRot=ctx.ref.player.in.stickRot;
      const grip=r.grabbedByEnemy;
      if(grip?.owner&&grip.escapeMash>=5)ctx.ref.releaseEnemyHold(grip.owner);
      const a=r.state==='attack'?r.atk:null;
      if(a&&a.t>=a.def.act[0]&&!ctx.swung.has(a)){ctx.swung.add(a);if(!a.def.genghis){G.heroCombatFx?.swing(p,a);G.bus.emit('swing',{ent:p,def:a.def,kind:a.def.fist?'blunt':'slash',power:a.def.finisher?3:2});G.fx?.trail?.(p);}}
      if(!a)G.fx?.trailStop?.(p);
      // Up/down also move the belt lane while ordinary locomotion is allowed.
      syncHero(p,ctx);
      if(!surfacePrev.onGround&&p.onGround&&!p.dead&&!p.companion&&p._landingTick!==G.game?.stageTime&&!ctx.referenceMovement)
        G.bus.emit('land',{ent:p,hard:surfacePrev.y-p.y>.22});
      G.fx?.commandCue?.(p,p.type==='genghis'||p.type==='trio'||p.publishedMotion?.def?.kuroVault?null:p.publishedMotion);props(p,ctx,a);for(const [t,e]of ctx.foes){
        if(!e.protected&&e.grabbedBy>0)e.controlled=true;
        if(!ctx.ref.enemies.includes(e)){if(!t.dead)G.combat.publishedDefeat(t,{src:p,dir:Math.sign(e.vx)||p.face});ctx.foes.delete(t);continue;}
        syncFoe(p,e);}
      G.bossGrapples?.afterPlayer(p,ctx);
      G.hitStop=Math.max(G.hitStop,ctx.ref.freeze);const slow=ctx.ref.takeSlow();if(slow.frames>0&&!p.companion)G.slowmo(slow.frames,slow.scale);effects(p,ctx);G.commandInputs?.after(p,ctx);
    },
    queue(p){const ctx=engines.get(p);if(ctx)input(p,ctx);},
    resetInput(p=G.player){const ctx=engines.get(p);ctx?.ref.clearInput();if(ctx)G.commandInputs?.reset(ctx);},
    clock(){return G.player?._publishedCtx?.ref.clock??current?.ref.clock??G.time.tick;},
    trace(p=G.player){return engines.get(p)?.trace;},
    native(p=G.player){return engines.get(p)?.ref;},
    holdByEnemy(p,owner){const ctx=engines.get(p);if(G.trio?.protected?.(p)||!ctx?.ref.holdByEnemy(owner))return false;syncHero(p,ctx);return true;},
    releaseEnemyHold(p,owner){return engines.get(p)?.ref.releaseEnemyHold(owner)||false;},
    receiveDamage(p,amount,info){const ctx=engines.get(p);if(!ctx)return false;const r=ctx.ref.player,before=r.hp;
      if(G.story?.blocked||G.trio?.protected?.(p))return false;
      const e=info.src?sourceEnemy(p,ctx,info.src):null;
      if(info.projectile){const q=info.projectile;const pr={x:q.x*S,y:ctx.lane+(q.z-p.z)*S,zz:(q.y-(ctx.floor||0))*S,r:q.r*S,vx:q.vx*S,vy:q.vz*S,vzz:q.vy*S,dmg:amount*(G.game?.diff?.foeDmg||1)/2,color:'#bfe9ff',owner:'enemy'};
        const res=withArmor(p,r,()=>ctx.ref.incomingProjectile(pr));if(res==='reflect'){q.owner=p;q.team=0;q.vx=pr.vx/S;q.vz=pr.vy/S;q.vy=pr.vzz/S;q.dmg=pr.dmg;syncHero(p,ctx);return false;}}
      else withArmor(p,r,()=>ctx.ref.receive(e,amount*(G.game?.diff?.foeDmg||1),{direct:!e,knock:info.power>=3,dir:info.dir,unblock:info.unblockable,zmax:100000}));
      const dmg=before-r.hp;if(dmg>0)G.kosodoro?.acceptedHit(p,dmg,{...info,src:info.src||info.projectile?.owner});
      const switched=syncHero(p,ctx);ctx.trace.hurt.push({tick:ctx.ref.clock,damage:dmg});G.hitStop=Math.max(G.hitStop,ctx.ref.freeze);
      if(r.state==='jdodge')G.bus.emit('dodge',{ent:p,just:true});
      if(dmg>0){if(!switched)G.ailments?.hit(p,info.status,info.src);G.input.clearEdges(true);ctx.ref.clearEdges();G.commandInputs?.reset(ctx);G.bus.emit('hurt',{ent:p,dmg,switched});if(p.dead)G.bus.emit('heroKO',{ent:p});}
      return dmg>0||r.state==='jdodge'||r.state==='guard'||r.state==='iparry';
    },
    clearVisuals(){for(const v of visuals.values()){v.obj.parent?.remove(v.obj);v.dispose?.();}visuals.clear();},
    reconcileFoe(t){
      if(!t.dead&&t.hp<=0&&!t._frenzyShift&&!t.transforming)G.combat.publishedDefeat(t,{src:t.lastHitBy||G.player,dir:t.hurtDir||1});
      if(t.dead||!t.publishedReactive)return;
      // Normal foe ticking is skipped while the native reaction owns motion.
      if(t.inv>0)t.inv--;
      const owner=t._publishedController||t._publishedOwner||G.world.ents.find(p=>p.published&&engines.get(p)?.foes.get(t)?.controlled);
      if(owner&&!owner.dead&&!owner.removed&&engines.get(owner)?.foes.get(t)?.controlled){
        const ctx=engines.get(owner),e=ctx.foes.get(t),r=ctx.ref.player;
        // A live engine is insufficient ownership: landing/hurt can interrupt a
        // grab. An idle holder must not keep an enemy grabbed indefinitely.
        if(e.grabbedBy>0&&(r.grabEnemy!==e||['idle','walk','land','jump','hurt','down','dead','guard','charge','roll','jdodge'].includes(r.state))&&r._kuroCarry?.enemy!==e&&r._kuroThrow?.enemy!==e){P.releaseFoe(t);}
        else return;
      }
      t.publishedReactive=false;t.grabbedBy=0;delete t._publishedController;delete t._publishedOwner;
      if(t.state==='grabbed'||t.state==='hurt'||t.state==='down'){t.stun=0;G.setState(t,'idle');G.setAnim(t,'idle');}
      if(!t.intangible&&!t.burrowed&&!t._mobArrival&&!t._frenzyShift&&!t.transforming)t.rig?.setAlpha?.(1);
    },
    releaseFoe(t){
      for(const p of new Set([t._publishedController,t._publishedOwner,...G.world.ents.filter(a=>a.published)])){
        const ctx=engines.get(p),e=ctx?.foes.get(t);if(!e)continue;const r=ctx.ref.player;
        if(r.grabEnemy===e){const state=r.state;r.state='grab';ctx.ref.gripControl('release');r.state=state;}
        if(r._kuroCarry?.enemy===e)r._kuroCarry=null;if(r._kuroThrow?.enemy===e)r._kuroThrow=null;
        e.controlled=false;e.grabbedBy=0;e.state='walk';e.frozen=e.stun=0;
      }
      t.grabbedBy=0;t.publishedReactive=false;delete t._publishedController;delete t._publishedOwner;
      if(!t.dead){G.combat.cancel(t);t.pending=null;t.stun=0;G.setState(t,'idle');G.setAnim(t,'idle');}
    },
    releaseActor(p){G.elementalFx?.release(p);G.horseArcher?.release(p);const ctx=engines.get(p);if(!ctx)return;
      for(const [t,e]of ctx.foes)if(t._publishedController===p||t._publishedOwner===p||!t._publishedController&&!t._publishedOwner&&e.controlled){
        const holder=G.world.ents.find(q=>q!==p&&q.published&&!q.dead&&!q.removed&&engines.get(q)?.ref.player.grabEnemy?.target===t);
        if(holder){t._publishedController=t._publishedOwner=holder;continue;}
        e.controlled=false;e.grabbedBy=0;t.publishedReactive=false;t.grabbedBy=0;delete t._publishedController;delete t._publishedOwner;
        if(!t.dead&&!t.removed){if(t.hp<=0)G.combat.publishedDefeat(t,{src:p,dir:p.face});else{G.combat.cancel(t);t.pending=null;t.stun=0;t.vx=t.vz=0;G.setState(t,'idle');G.setAnim(t,'idle');if(!t.intangible&&!t.burrowed&&!t._mobArrival&&!t._frenzyShift&&!t.transforming)t.rig?.setAlpha?.(1);}}
      }
      ctx.ref.player.grabEnemy=null;ctx.ref.player._kuroCarry=ctx.ref.player._kuroThrow=null;
      for(const [pr,v]of visuals)if(v._owner===ctx){v.obj.removeFromParent();v.dispose?.();visuals.delete(pr);}ctx.ref.projectiles.length=0;ctx.ref.hazards.length=0;ctx.foes.clear();engines.delete(p);},
  };
  G.bus.on('inputReset',d=>P.resetInput(d.input?.player||G.player));G.bus.on('hidden',()=>{G.input.clear();P.resetInput();G.commands.reset();});
  G.bus.on('scene',d=>{P.clearVisuals();if(d.name!=='play')P.resetInput();});
  G.commandMoves={ground:{},air:{},missing:[],get(hero,slot,air,level){const n=current?.ref;if(!n)return null;return n.catalog(hero,slot,air,level);}};
  for(const hero of ['inu','shima','nuko','guard8','watch','wanden','mack']){
    G.commandMoves.ground[hero]=Object.fromEntries(['up','fwd','down','dash','hadou','dp','du'].map(slot=>[slot,{id:slot,published:true}]));
    G.commandMoves.air[hero]=Object.fromEntries(['dp','hadou','du'].map(slot=>[slot,{id:slot,published:true}]));}
  return;
}
const R=G.commandReference, U=G.U;
const ground={}, air={}, missing=[];
function hit(d,o){return Object.assign({at:d.act[0],dur:d.act[1]-d.act[0]+1,x0:0,x1:d.reach/60,
  zr:0.7,y0:0,y1:Math.max(1.3,d.hh/60),dmg:d.dmg,kb:(d.kb||4)/60,up:d.launch?d.launch/60:0,
  power:d.finisher?3:2,kind:d.fist?'blunt':'slash',rehit:d.multi?(d.multiGap||5):0},o);}
function convert(id,slot,isAir){
  const d=R.attacks[id]; if(!d) return null;
  // These require a distinct mechanic, not a generic melee substitute.
  if(d.stolenCast||d.cast||d.zanjin||d.yaegasumi||d.shadowPin||d.flame||d.mkGrenade||d.mkBazooka||d.mkGL||d.mkSnipe||d.mkShotgun||d.stormCall) return null;
  if(isAir && !['aiDp','aiHa','aiDu'].includes(id)) return null;
  const def={id,referenceId:id,name:d.name,len:d.dur,hold:d.hold||0,activeStart:d.act[0],commandSlot:slot,
    airCommand:isAir,rise:!!d.rise,anim:isAir?'airAtk':d.rise?'specialUp':slot==='dash'||slot==='fwd'?'specialDash':'special',
    hits:[],proj:[],areas:[],move:[]};
  if(d.dmg>0&&!d.noMelee){def.hits.push(hit(d,d.omni?{x0:-d.reach/60}:{}));}
  if(d.move)def.move.push({at:0,vx:d.move/60,until:d.act[1]});
  if(d.rise)def.move.push({at:0,vy:(d.riseV||24)/120});
  if(d.shoryu)def.inv=[0,12];
  if(d.pshot){const p=d.pshot;def.proj.push({at:d.act[0],kind:p.style==='spike'?'star':'wave',dmg:p.dmg,
    vx:p.speed/60,r:p.r/60,life:p.life,count:p.count||1,spread:(p.spread||0)/60,oy:0.7,
    pierce:p.pierce||p.multihit?100:0,rehit:p.multihit?(p.hitGap||7):0,homing:p.homing?0.035:0,power:2});}
  if(d.swordFall){const s=d.swordFall;
    for(let i=0;i<s.n;i++){const ox=((i/(s.n-1))-0.5)*s.spread/60;
      def.proj.push({at:d.act[0]+i*2,kind:'wave',ox,oy:5,vx:0.001,vy:-s.fall/60,grav:-0.012,dmg:s.dmg,r:0.25,life:65,power:2,
        boom:{r:0.8,dmg:s.burst,power:2,kind:'slash',up:0.2,fx:'ring'}});}
  }
  if(d.smokeBomb)def.areas.push({at:d.act[0],r:d.reach/60,dmg:3,dizzy:110,kind:'pop',power:1,fx:'poof'});
  if(d.smokeBomb)def.inv=[0,12];
  if(d.wireHook)for(const h of def.hits){h.pull=true;h.noDown=true;}
  if(d.hammerImpact)for(let i=0;i<3;i++)def.areas.push({at:d.act[0]+i*4,r:1.2+i*0.6,dmg:12,power:2,kind:'blunt',up:0.25,fx:'ring'});
  if(d.starRain)for(let i=0;i<6;i++)def.proj.push({at:6+i*4,kind:'star',ox:i*0.3-0.8,oy:4,vx:0.04,vy:-0.18,grav:-0.012,dmg:6,r:0.2,life:45,power:1});
  if(id==='aiDp'){def.move.push({at:0,vy:0.16},{at:14,vy:-0.35,vx:0.2});def.onLand=(p)=>{
    G.combat.area({owner:p,x:p.x,y:0,z:p.z,r:2,dmg:20*(p.atkMul||1),power:3,kind:'slash',up:0.2,fx:'ring'});};}
  if(id==='aiHa')def.proj.push({at:12,kind:'wave',oy:0.6,vx:0.2,vy:-0.10,grav:-0.012,dmg:14,r:0.5,life:60,pierce:100,power:2});
  if(d.airHover)def.fn=(p,t)=>{if(t<d.airHover)p.vy=Math.max(p.vy,0.012);};
  if(!def.hits.length&&!def.proj.length&&!def.areas.length)return null;
  return def;
}
for(const hero in R.ground){ground[hero]={};air[hero]={};
  for(const slot in R.ground[hero]){const id=R.ground[hero][slot],def=convert(id,slot,false);
    if(def)ground[hero][slot]=def;else missing.push({hero,slot,id,air:false});}
  for(const slot in R.air[hero]){const id=R.air[hero][slot],def=convert(id,slot,true);
    if(def)air[hero][slot]=def;else missing.push({hero,slot,id,air:true});}
}
// Dedicated-state Inu moves: retain their own timing/motion rather than aliasing a normal attack.
ground.inu.down={id:'slide',referenceId:null,name:'スライディング',len:23,activeStart:1,commandSlot:'down',anim:'specialDash',
  inv:[0,24],move:[{at:1,vx:10.5/60}],hits:[{at:1,dur:21,x0:0,x1:1.1,zr:0.7,y0:0,y1:0.9,dmg:12,kb:0.15,up:0.15,kind:'blunt',power:2}],
  fn(p){p.vx*=0.9;}};
ground.inu.dash={id:'iaidash',referenceId:null,name:'疾走居合斬り',len:21,activeStart:1,commandSlot:'dash',anim:'specialDash',inv:[0,18],
  move:[{at:1,vx:18/60,until:20}],hits:[{at:1,dur:20,rehit:5,x0:-1.2,x1:1.2,zr:0.8,y0:0,y1:1.5,dmg:11,kb:8/60,up:0.15,power:2,kind:'slash'}]};
G.commandMoves={ground,air,missing:missing.filter(m=>!(m.hero==='inu'&&!m.air&&(m.slot==='down'||m.slot==='dash'))),
  get(hero,slot,inAir){return (inAir?air:ground)[hero]?.[slot]||null;}};
})();

// 30_foes.js — 敵の枠組み（リード担当）。種類の登録・出現・共通の反応（のけぞり/ダウン/起き上がり/
// ピヨり/やっつけ→ぽんっ→子犬になって走り去る）・AI用の小道具 h.*。敵の中身は 31/35/36 が define する。
(function(){ 'use strict';
const G = window.G; const THREE = window.THREE; const U = G.U;

const types = {};
const tokens = new Set();
let nextSquadAttack = -1;
let lastSquadAttacker = null;

function diff(){ return (G.game && G.game.diff) || { foeHp:1, attackers:2, foeSpeed:1, think:1 }; }

// placeholder rig (used when a type has no build or the build throws)
function fallbackRig(def){
  const b = G.look.builder();
  const s = def && def.boss ? 1.8 : 1;
  b.add(G.look.geo.sphere(0.42*s, 16, 12), '#8f8fa0', [0, 0.95*s, 0]);
  b.add(G.look.geo.sphere(0.34*s, 16, 12), '#7a7a8a', [0, 0.4*s, 0]);
  const mat = G.look.vmat({ instance:true });
  const mesh = b.mesh({ material:mat });
  const root = new THREE.Group(); root.add(mesh);
  return { root, height:1.35*s, radius:0.4*s, tip:null, base:null,
    update(e){ mat.userData.uFlash.value = e.flashT>0 ? 0.7 : 0; root.rotation.z = e.state==='down' ? -1.2*e.face : 0; },
    setAlpha(a){ const tr = a<1; if(mat.transparent!==tr){ mat.transparent = tr; mat.needsUpdate = true; } mat.opacity = a; },
    dispose(){ mesh.geometry.dispose(); mat.dispose(); } };
}

const h = {
  target(e){
    if(G.coop?.enabled){let best=null,dist=Infinity;for(const p of G.coop.players){if(p.dead||p.removed)continue;const d=Math.hypot(p.x-e.x,(p.z-e.z)*1.4);if(d<dist){best=p;dist=d;}}return best;}
    const p = G.player;
    if(p && !p.dead && !p.removed) return p;
    return null;
  },
  dx:(e,t)=> t.x - e.x,
  dz:(e,t)=> t.z - e.z,
  dist:(e,t)=> Math.hypot(t.x - e.x, (t.z - e.z)*1.4),
  face(e, t){ if(t && Math.abs(t.x - e.x) > 0.05) e.face = t.x > e.x ? 1 : -1; },
  walkTo(e, x, z, spd){
    const dx = x - e.x, dz = z - e.z, d = Math.hypot(dx, dz);
    spd = (spd==null ? e.def.spd||0.04 : spd) * diff().foeSpeed * (e.spdMul||1);
    if(d < Math.max(0.12, spd*1.5)){ h.stop(e); return true; }
    e.vx = dx/d*spd; e.vz = dz/d*spd*0.8;
    if(Math.abs(dx) > 0.08) e.face = dx > 0 ? 1 : -1;
    if(e.state!=='move') G.setState(e, 'move');
    if(e.anim!=='walk') G.setAnim(e, 'walk');
    return false;
  },
  stop(e){ e.vx = 0; e.vz = 0; if(e.state==='move') G.setState(e, 'idle'); if(e.anim==='walk' || e.anim==='run') G.setAnim(e, 'idle'); },
  // telegraphed attack: windup frames of 'windup' + alert, then G.combat.start
  attack(e, def, windup){
    if(e.state==='act' || e.atk || e.pending) return false;
    const d=diff(), tactical=d.tactics&&!e.def.boss;
    // Stagger commitments instead of hiding several simultaneous strikes under
    // one warning. A rejected slot releases its token, so ranged units cannot
    // starve the rest of the squad while waiting.
    if(tactical&&G.time.tick<nextSquadAttack){h.release(e);h.wait(e,6);return false;}
    G.setState(e, 'act');
    e.vx = 0; e.vz = 0;
    const bossFloor=e.def.boss&&(windup==null||windup>0)?18:0;
    const w = Math.max(tactical?d.minWindup:bossFloor, Math.round((windup==null ? 20 : windup) * (d.think||1)));
    if(tactical){
      nextSquadAttack=G.time.tick+d.attackSpacing;
      lastSquadAttacker=e;
    }
    e.committedFace=e.face;
    e.punishUntil=0;
    e.pending = { def, t:w };
    G.bossDefense?.commit?.(e,def);
    e.armorHitsLeft=e.superArmor||0;
    if(e.armorHitsLeft)G.fx?.burst?.('ring',e.x,e.y+.12,e.z,{color:'#ffe09b',scale:.75});
    if(w>0){
      G.setAnim(e, def.windupAnim || 'windup', w);
      if(G.fx && G.fx.alert && !def.noAlert) G.fx.alert(e);
      if(G.audio && G.audio.sfx && !def.noAlert) G.audio.sfx('alert', { vol:0.6 });
      G.bus.emit('alert', { ent:e });
    }
    return true;
  },
  shoot(e, o){ return G.combat.shoot(Object.assign({ owner:e, team:e.team }, o)); },
  token(e){
    if(e.hasToken) return true;
    const max = diff().attackers || 2;
    // drop stale holders
    for(const id of tokens){ let f = null; const ents = G.world.ents; for(let i=0;i<ents.length;i++){ if(ents[i].id===id){ f = ents[i]; break; } } if(!f || f.dead || f.removed) tokens.delete(id); }
    if(tokens.size >= max) return false;
    if(diff().frenzy&&!e.def.boss&&e===lastSquadAttacker){
      const target=h.target(e);
      if(target&&G.world.ents.some(a=>a!==e&&a.team===1&&!a.def?.boss&&!a.dead&&!a.scared&&a.entered&&a.cool<=0&&
        (a.state==='idle'||a.state==='move')&&h.dist(a,target)<2.4&&(a.x-target.x)*(e.x-target.x)<0)){
        h.wait(e,8);
        return false;
      }
    }
    tokens.add(e.id); e.hasToken = true; return true;
  },
  release(e){ if(e.hasToken){ tokens.delete(e.id); e.hasToken = false; } },
  wait(e, frames){ e.cool = Math.max(e.cool||0, frames|0); },
  spawnMinion(type, x, z, opts){ return G.foes.spawn(type, x, z, Object.assign({ entrance:'drop', minion:true }, opts||{})); },
  // Idle ranged foes steer toward the player's current belt lane at their
  // existing walking speed; depth movement still permits tactical evasion.
  alignPublishedLane(e){const p=G.player;if(!p?.published||e.def?.flightAI||e.dead||e.intangible||e.scared||e.pending||e.atk||e.state!=='idle'||Math.abs(e.z-p.z)<=.3)return;
    h.walkTo(e,e.x,p.z);
  },
  // a short shout (ガオーッ！) is a big comic word; a sentence is a speech bubble, small enough for a phone and up long
  // enough for a child to read (a 20-letter line as a comic word was 500 px wide and pushed under the touch buttons)
  say(e, text){
    if(!(G.fx && G.fx.text)) return;
    const s = String(text), y = e.y + (e.rig && e.rig.height || 1.3);
    if(e.def?.boss)G.fx.text(s,0,(e.rig?.height||e.height||1.3)+.32,0,'say',{ent:e,life:Math.min(160,78+s.length*3)});
    else if(s.length > 7) G.fx.text(s, e.x, y + 0.2, e.z, 'say', { life: Math.min(210, 70 + s.length*6) });
    else G.fx.text(s, e.x, y + 0.35, e.z, 'onoma');
  },
  rand(){ return G.rng(); },
  // pick a spot beside the target on its belt line (for surrounding)
  flank(e, t, dist){ const side = e.x < t.x ? -1 : 1; return { x: t.x + side*(dist||1.1), z: U.clamp(t.z + (e.id%3-1)*0.35, G.cfg.ZMIN, G.cfg.ZMAX) }; },
};

G.foes = {
  types, h, tokens,
  init(){
    G.bus.on('scene', ()=> {tokens.clear();nextSquadAttack=-1;lastSquadAttacker=null;});
    // when a boss is purified every helper still standing gives up (safety net for types that ignore e.scared)
    G.bus.on('bossDown', (d)=>{
      const b = d && d.boss; if(G.encounterArts?.partner(b))return; let k = 0;
      for(const e of G.world.ents){ if(e.team===1 && !e.dead && e!==b && !(e.def && e.def.boss)){ e.scared = true; e.ignoreForClear = true; e.giveUpT = 30 + (k++)*10; e.pending = null; e.atk = null; h.release(e); } }
    });
  },
  define(type, def){
    def.type = type;
    def.name = def.name || type;
    def.hp = def.hp || 30; def.spd = def.spd || 0.04;
    def.radius = def.radius || 0.42; def.height = def.height || 1.25; def.weight = def.weight || 1;
    def.score = def.score || 100; def.xp = def.xp || 10;
    types[type] = def;
    return def;
  },
  build(type, ent){
    const def = types[type];
    let rig = null;
    try { rig = def && def.build ? def.build(ent||null) : null; } catch(err){ G.logError('foe build '+type, err); }
    return rig || fallbackRig(def);
  },
  spawn(type, x, z, opts){
    opts = opts || {};
    const def = types[type];
    if(!def){ G.logError('spawn', 'unknown foe type '+type); return null; }
    const D = diff();
    const stageMul = 1 + Math.min(1.25,Math.max(0,G.stage?.index||0)*0.07);
    const hpMul = (opts.hpMul || 1) * D.foeHp * (def.boss ? 1 : stageMul);
    const p = G.player;
    const e = G.makeEnt({
      kind: def.boss ? 'boss' : 'foe', type, team:1, def, x, z: U.clamp(z, G.cfg.ZMIN, G.cfg.ZMAX), y: opts.y || 0,
      face: opts.face || (p ? (x > p.x ? -1 : 1) : -1),
      hp: Math.round(def.hp*hpMul), maxHp: Math.round(def.hp*hpMul), hpMul,
      radius:def.radius, height:def.height, weight:def.weight, armor:def.armor||0,
      state:'spawn', cool: 20 + Math.floor(G.rng()*30), phase:0, minion:!!opts.minion,
      entrance: opts.entrance || def.entrance || 'walk', boss: !!(def.boss || opts.boss),
    });
    e.superArmor=def.boss?3:def.elite?2:D.frenzy&&(def.armor||e.id%3===0)?2:0;
    e.rig = G.foes.build(type, e);
    if(e.rig){ if(e.rig.height) e.height = def.height || e.rig.height; }
    // entrance setup
    if(e.entrance==='drop'){ e.y = opts.y || 7; e.vy = 0; e.onGround = false; }
    else if(e.entrance==='burrow'){ e.intangible = true; e.burrowT = 40; if(e.rig && e.rig.setAlpha) e.rig.setAlpha(0.0); }
    else if(e.entrance==='walk'){ e.entered = false; }
    if(def.init){ try { def.init(e, opts); } catch(err){ G.logError('foe init '+type, err); } }
    const support=G.platforms?.floorAt(e.x,e.z,Infinity)??G.terrain?.heightAt(e.x,e.z)??0;
    if(Number.isFinite(support)&&e.y<support){e.y=e.py=support;e.vy=0;e.onGround=true;}
    G.world.add(e);
    G.bus.emit('foeSpawn', { ent:e });
    return e;
  },
  // framework per tick: reactions + AI
  tick(e){
    if(!e.dead&&e.hp<=0&&!e._frenzyShift&&!e.transforming)G.combat.publishedDefeat(e,{src:e.lastHitBy||G.player,dir:e.hurtDir||1});
    if(e.dead){e.publishedReactive=false;if(e.state!=='ko')G.setState(e,'ko');if((e.deadT||0)>3){e.flashT=0;G.look.setFlash?.(e.rig.root,0);}}
    G.bossGrapples?.tick(e);
    if(e._frenzyShift)return;
    G.bossDefense?.tick(e);
    if(e.giveUpT>0 && !e.dead && --e.giveUpT===0){ e.dead = true; e.deadT = 0; e.gaveUp = true; e.atk = null; e.pending = null; G.setState(e, 'ko'); e.vy = 0.12; e.onGround = false; h.release(e); }
    if(e.flashT>0) e.flashT--;
    if(e.inv>0) e.inv--;
    if(e.hpShowT>0) e.hpShowT--;
    if(e.cool>0) e.cool--;
    e.stateT++;
    // leaving the attack state frees the token
    if(e.hasToken && e.state!=='act' && !e.atk && !e.pending) h.release(e);
    // entered the arena?
    if(!e.entered){
      const vr = G.cam.viewRange();
      if(e.x > vr[0] + e.radius && e.x < vr[1] - e.radius) e.entered = true;
    }
    switch(e.state){
      case 'spawn': return tickSpawn(e);
      case 'hurt':
        if(e.anim!=='hurt') G.setAnim(e, 'hurt');
        if(--e.stun <= 0){ G.setState(e, 'idle'); G.setAnim(e, 'idle'); e.cool = Math.max(e.cool, 10); }
        return;
      case 'down':
        if(e.anim!=='down') G.setAnim(e, 'down');
        if(e.onGround){ e.downT = (e.downT||0) + 1; if(e.downT > (e.def.boss ? 70 : 42)){ G.setState(e, 'getup'); G.setAnim(e, 'getup', 24); } }
        return;
      case 'getup':
        if(e.stateT >= 24){ G.setState(e, 'idle'); G.setAnim(e, 'idle'); e.inv = 16; e.cool = Math.max(e.cool, 12); e.poiseDmg = 0; }
        return;
      case 'dizzy':
        if(e.anim!=='dizzy') G.setAnim(e, 'dizzy');
        if(--e.stun <= 0){ G.setState(e, 'idle'); G.setAnim(e, 'idle'); }
        return;
      case 'ko': return tickKO(e);
    }
    // a scared helper drops whatever it was winding up
    if(e.scared && (e.pending || e.atk)){ e.pending = null; e.atk = null; }
    // FREE: running a pending telegraph?
    if(e.pending){
      if(--e.pending.t <= 0){ const d = e.pending.def; e.pending = null; G.combat.start(e, d); }
      return;
    }
    if(e.atk){ return; }
    if(e.state==='act'){ G.setState(e, 'idle'); G.setAnim(e, 'idle');
      const recovery=e.lastAtk?.recover||e.def.recover||16;
      if(e.def.boss)e._bossRecoveryUntil=G.time.tick+Math.min(28,recovery);
      e.cool=Math.max(e.cool,G.encounterBalance?.recovery?.(e,recovery)??recovery);
      if(diff().tactics&&!e.def.boss){e.punishUntil=G.time.tick+diff().punishWindow;e.cool=Math.max(e.cool,diff().punishWindow);}}
    // A committed attack leaves a guaranteed stationary punish opportunity.
    // The native player moves/cancels/resources remain identical to the 2D game.
    if(e.punishUntil>G.time.tick){h.stop(e);return;}
    if(!e.entered && e.entrance==='walk'){
      // walk into view first
      const p = G.player; const tx = p ? p.x : e.x;
      e.vx = U.sign(tx - e.x) * (e.def.spd||0.04) * 1.2; e.face = U.sign(e.vx); if(e.anim!=='walk') G.setAnim(e, 'walk');
      return;
    }
    const def = e.def;
    if(G.bossDefense?.respond(e))return;
    if(G.bossDefense?.anticipate?.(e))return;
    if(G.bossGrapples?.respond(e))return;
    if(G.frenzy?.attack(e))return;
    if(e.scared){ e.vx *= 0.8; e.vz *= 0.8; const t = h.target(e); if(t) h.face(e, t); if(e.anim!=='hurt') G.setAnim(e, 'hurt'); if(e.state==='move') G.setState(e, 'idle'); return; }
    if(diff().frenzy&&!def.boss&&!def.flightAI&&def.squad!=='ranged'&&!e.crew&&!['mikoshiCrew','horseCrew','vampire'].includes(e.type)){
      const p=h.target(e), lead=lastSquadAttacker;
      if(p&&lead&&lead!==e&&!lead.dead&&(lead.atk||lead.pending)&&h.dist(e,p)<5&&h.dist(lead,p)<5){
        const side=lead.x>=p.x?-1:1;
        const bounds=G.stage?.bounds?.();
        const goalX=U.clamp(p.x+side*1.75,bounds?.xmin??-Infinity,bounds?.xmax??Infinity);
        if((e.x-p.x)*side<.8&&Math.abs(goalX-p.x)>.8){
          const lane=U.clamp(p.z+(e.id%2?1:-1)*.93,G.cfg.ZMIN,G.cfg.ZMAX);
          h.walkTo(e,goalX,lane);return;
        }
      }
    }
    if(G.encounterArts?.act(e))return;
    if(def.ai){ try { def.ai(e); } catch(err){ G.logError('ai '+e.type, err); e.cool = 30; } }
    else defaultAI(e);
  },
};

function tickSpawn(e){
  if(e.entrance==='drop'){
    if(e.anim!=='fall') G.setAnim(e, 'fall');
    if(e.onGround){ G.setState(e, 'idle'); G.setAnim(e, 'idle'); e.entered = true; if(G.fx && G.fx.burst) G.fx.burst('dust', e.x, 0.05, e.z, { scale:0.8 }); }
    return;
  }
  if(e.entrance==='burrow'){
    e.burrowT--;
    if(e.burrowT===20 && G.fx && G.fx.burst) G.fx.burst('dust', e.x, 0.05, e.z, { scale:1 });
    if(e.burrowT<=0){ e.intangible = false; if(e.rig && e.rig.setAlpha) e.rig.setAlpha(1); e.vy = 0.16; e.onGround=false; G.setState(e, 'idle'); G.setAnim(e, 'jump'); e.entered = true; }
    return;
  }
  G.setState(e, 'idle'); G.setAnim(e, 'idle');
}

const PUP_THANKS=[
 'ありがとう！','助かったワン！','元気になったよ、ありがとう！','たすけてくれて ありがとう！',
 'わあ、しっぽが また動くワン！','こわい夢が さめたよ。ありがとう！',
 'ただいま、いつものぼく！ ありがとうワン！','肉球まで ぽかぽかだワン！',
 'おうちで ぎゅっとしてもらうワン！','きみの勇気、忘れないワン！',
 'ぴょんぴょん！ もう元気だワン！','お耳も しっぽも 元どおり！ ありがとう！',
 'こんどは ぼくが誰かを助けるワン！','帰ったら おやつを半分こするワン！',
 'あれれ、おなかが ぐう。助かったワン！','もう悪いことしないよ。約束だワン！',
 '笑顔のままで 帰れるワン！','みんなに きみのこと話すワン！',
 '涙をふいたら 出発だワン！','ありがとう！ きみに幸せがありますように！',
 '前足も 後ろ足も かるいワン！','やさしい声、ちゃんと届いたワン！',
 'また会えたら 一緒に遊ぼうワン！','きみの帰り道も 晴れますようにワン！'
];
let rescueSerial=0;
function tickKO(e){
  e.deadT = (e.deadT||0) + 1;
  if(e.def.onKOTick){ try { if(e.def.onKOTick(e)===true) return; } catch(err){ G.logError('onKOTick', err); } }
  const boss = e.def.boss;
  const lie = boss ? 22 : (e.gaveUp ? 5 : 10);
  if(e.koLand==null){
    if(!e.onGround&&e.deadT<(boss?18:12)){if(e.anim!=='ko')G.setAnim(e,'ko');return;}
    e.koLand=e.deadT;G.setAnim(e,'ko');e.vx=0;
  }
  const t = e.deadT - e.koLand;
  if(t<=lie)e.rescuePose=U.clamp(t/lie,0,1);
  if(t>=lie&&!e.happy){
    const originalHeight = e.height;
    const rescued = G.foes.rescueRig?.(e);
    if(rescued){
      e.rescueAt = e.deadT;
      e.rescueAway = G.player ? U.sign(e.x-G.player.x) : e.face;
      const view=G.cam.viewRange(),margin=Math.min(1.0,(view[1]-view[0])*.18);e.x=U.clamp(e.x,view[0]+margin,view[1]-margin);
      const limit=Math.max(e.y,G.player?.y||0)+.15;let floor=G.platforms?.floorAt(e.x,e.z,limit)??G.terrain?.heightAt(e.x,e.z)??0;
      if(floor<0&&G.crossings?.pitAt(e.x,e.z)){let best=null,distance=Infinity;for(const q of G.platforms?.current?.platforms||[]){if(q.off||q.x<view[0]+margin||q.x>view[1]-margin)continue;const d=Math.hypot(q.x-e.x,q.z-e.z);if(d<distance){best=q;distance=d;}}if(best){e.x=best.x;e.z=best.z;floor=best.y;}else{e.x=U.clamp(G.player?.x||e.x,view[0]+margin,view[1]-margin);e.z=G.player?.z||0;floor=G.platforms?.floorAt(e.x,e.z,limit)??0;}}
      e.y=e.py=floor;e.vx=e.vz=0;e.onGround=false;e.gravScale=1;e.bounce=0;e.publishedReactive=false;
      e.rig.setAlpha?.(1);e.vy=.12;G.bus.emit('puppyRescued',{ent:e});
    }
    e.happy = true;
    if(G.audio && G.audio.sfx) G.audio.sfx('poof');
    G.bus.emit('poof', { ent:e, height:originalHeight, rescued:!!rescued });
    G.setAnim(e, 'cheer');
    // drops
    if(!e.gaveUp && (!e.minion || G.rng()<0.3)){
      const n = boss ? 12 : 2 + Math.floor(G.rng()*2);
      for(let i=0;i<n;i++) G.pickups.spawn('coin', e.x, e.z);
      const r = G.rng();
      if(boss) G.pickups.spawn('cake', e.x, e.z);
      else if(r < 0.14) G.pickups.spawn('bone', e.x, e.z);
      else if(r < 0.22) G.pickups.spawn('star', e.x, e.z);
    }
  }
  const age=e.rescueAt!=null?e.deadT-e.rescueAt:t-lie;
  // Give the boss's longer farewell time to be read without pausing combat.
  const wait=boss?180:84;
  if(age===9&&e.rescueAt!=null){
    G.fx?.text?.(G.defeatDialogue?.line(e)||e.def.rescueLine||PUP_THANKS[rescueSerial++%PUP_THANKS.length],0,e.rig.height+.24,0,'say',{ent:e,life:wait+5});
  }
  if(age===wait&&e.rescueAt!=null)G.setAnim(e,'run');
  if(age>=wait){
    const away=e.rescueAway||(G.player?U.sign(e.x-G.player.x):1);
    e.face=away;e.vx=away*.13;e.noClamp=true;
    if((age-wait)%19===0&&e.onGround)e.vy=.075;
    const nextFloor=G.platforms?.floorAt(e.x+e.vx*4,e.z,e.y+.1)??G.terrain?.heightAt(e.x+e.vx*4,e.z)??0,nextTop=G.platforms?.floorAt(e.x+e.vx*4,e.z,Infinity)??nextFloor;
    if(e.onGround&&(nextFloor<e.y-.6||nextTop>e.y+.20)){e.vy=.22;e.onGround=false;}
    // Stay opaque throughout the thank-you and visible run. Disappear only once
    // the puppy has left the view, not by fading the defeated enemy in place.
    if(e.rig && e.rig.setAlpha)e.rig.setAlpha(1);
    e.shadowAlpha=.42;
    const vr=G.cam.viewRange(),outside=e.x<vr[0]-.9||e.x>vr[1]+.9;
    if(age>wait+8&&outside||age>wait+135)e.removeMe=true;
  }
}

// simple default AI (used if a type has no ai): approach, then swipe
function defaultAI(e){
  const t = h.target(e); if(!t){ h.stop(e); return; }
  h.face(e, t);
  if(e.cool>0){ h.stop(e); return; }
  const dx = Math.abs(t.x - e.x), dz = Math.abs(t.z - e.z);
  if(dx < 1.2 && dz < 0.45){
    if(h.token(e)) h.attack(e, SWIPE, 22); else { h.wait(e, 20); }
  } else {
    const f = h.flank(e, t, 1.0); h.walkTo(e, f.x, f.z);
  }
}
const SWIPE = { id:'foe_swipe', anim:'attack', len:26,
  hits:[{ at:8, dur:4, x0:0, x1:1.1, zr:0.5, y0:0, y1:1.3, dmg:8, kb:0.08, stun:18, kind:'blunt', power:1 }],
  move:[{ at:6, vx:0.08 }] };
G.foes.SWIPE = SWIPE;
})();

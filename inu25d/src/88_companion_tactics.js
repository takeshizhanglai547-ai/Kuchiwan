// Allies use the same native fighters, combos and command branches as humans.
// Their independent bot channels never read/write a human's held buttons.
(function(){'use strict';const G=window.G,A=G.companions;if(!A?.installDriver||!G.published||!G.createInputChannel)return;
const brains=new WeakMap(),channels=new Map(),DAMAGE=.075,ASSIST_GAP=240,BURST=48,COMMAND_GAP=600;
const skills={inu:['up','fwd','hadou','du'],shima:['dp','hadou','fwd','dash'],nuko:['down','hadou','du','dash'],guard8:['up','fwd','hadou','down'],watch:['hadou','fwd','du','dash'],wanden:['fwd','dash','up','hadou'],mack:['hadou','fwd','dp','du'],kuro:['fwd','dp','hadou','du']};
const stats=['level','xp','xpNext','publishedCarry','combo','comboT','comboRank','bestCombo','ultCarry'];
function scoped(c,fn){const ch=channels.get(c.type),old={input:G.input,commands:G.commands},saved={};for(const k of stats)saved[k]=G.game?.[k];G.input=ch.input;G.commands=ch.commands;try{return fn(ch);}finally{Object.assign(G,old);if(G.game)Object.assign(G.game,saved);}}
function humans(){return G.coop?.enabled?G.coop.players:[G.player];}
function mirror(target){for(const p of [...humans(),...A.ents]){const e=p?._publishedCtx?.foes.get(target);if(e){e.hp=target.hp;e.maxHp=target.maxHp;e.dead=target.dead;if(target._frenzyShift||target.form!==e._allyForm){e._allyForm=target.form;if(target._frenzyShift)e.controlled=false;}}}}
function spawn(c,p,index){if(!p)return;if(!channels.has(c.type)){const ch=G.createInputChannel({keys:{},padIndex:-1,active:()=>false});G.extendMotionCommands?.(ch.commands);channels.set(c.type,ch);}const ch=channels.get(c.type);ch.input.player=c;
 const mv=G.playerCtl.MOVES[c.type]||G.playerCtl.MOVES.inu;Object.assign(c,{meta:G.heroes.get(c.type),moves:mv,spd:.105*mv.stats.spd,jumpV:.24,trailColor:mv.trail,comboStep:0,comboT:0,buffer:0,airCount:0,djump:false,charge:0,chargeT:0});
 scoped(c,()=>{if(G.game){G.game.publishedCarry=null;G.game.level=p.level||1;}G.published.attach(c);});
 const r=G.published.native(c).player;c.maxHp=r.maxHp=Math.max(1,p.maxHp);c.hp=r.hp=c.maxHp;c.atkMul=r.atkMul=DAMAGE*(p.atkMul||1);r.level=c.level=p.level||1;r.dim=0;c.inv=r.invuln=45;
 brains.set(c,{t:0,skill:index%4,nextSkill:90+index*60,nextAssist:90+index*60,burstUntil:0,presses:0,nextPress:0,commands:[],combos:0});
}
function neutral(ch){const I=ch.input;I.x=I.z=0;I.touch.x=I.touch.z=0;for(const s of Object.values(I.btn)){s.down=s.pressed=s.released=false;s.held=0;}}
function press(ch,key){ch.input.btn[key].down=ch.input.btn[key].pressed=true;}
function motion(ch,slot,face){const C=ch.commands,f=face>0?1:3,b=face>0?3:1,seq={up:[0],fwd:[f],down:[2],dash:[b,f],hadou:[2,f],dp:[f,2,f],du:[2,0]}[slot];C.consume();for(const x of seq)C.key(['ArrowUp','ArrowRight','ArrowDown','ArrowLeft'][x]);if(['up','down','du'].includes(slot))ch.input.z=slot==='down'?1:-1;if(slot==='fwd')ch.input.x=face;press(ch,'attack');}
function nearest(c,p){let best=null,d=Infinity;for(const e of G.world.ents){if(e.team!==1||e.dead||e.removed||e.intangible||e.inv>0||e.state==='spawn'||Math.hypot(e.x-p.x,e.z-p.z)>8)continue;const n=Math.hypot(e.x-c.x,(e.z-c.z)*1.4);if(n<d){best=e;d=n;}}return best;}
function tick({ents,all,leader,remove,dismissed,bounds,stop}){
 for(const [index,c]of ents.slice().entries()){
  if(c.dead||c.hp<=0){dismissed.add(c.type);stop(c);c.deadT=(c.deadT||0)+1;G.setAnim(c,'ko');if(c.deadT>=45)remove(c);continue;}
  const p=leader(c);if(!p||!all.length||G.scenes.play?.cleared){stop(c);continue;}const brain=brains.get(c);if(!brain){spawn(c,p,index);continue;}
  brain.t++;scoped(c,ch=>{neutral(ch);const ref=G.published.native(c),r=ref.player;const damage=DAMAGE*(p.atkMul||1);r.atkMul=c.atkMul=damage;
   if(r.maxHp!==p.maxHp){const gain=p.maxHp-r.maxHp;r.maxHp=c.maxHp=p.maxHp;r.hp=Math.min(r.maxHp,r.hp+Math.max(0,gain));}r.level=p.level||1;
   const t=nearest(c,p),ranged=['nuko','watch','mack'].includes(c.type),range=ranged?3.2:.88+(t?.radius||.4),tx=t?t.x-Math.sign(t.x-c.x||1)*range*.65:p.x-p.face*(.8+index*.38),tz=t?G.U.clamp(t.z+(index-(ents.length-1)/2)*.48,G.cfg.ZMIN,G.cfg.ZMAX):p.z+(index%2?.5:-.5),dx=tx-c.x,dz=tz-c.z;
   if(Math.hypot(c.x-p.x,c.z-p.z)>13&&!t){const b=bounds();c.x=G.U.clamp(tx,b.xmin+c.radius,b.xmax-c.radius);c.z=G.U.clamp(tz,b.zmin,b.zmax);r.x=c.x*60;}
   if(!['hurt','down','dead','grab','grabbed'].includes(r.state)){
    if(Math.abs(dx)>.22)ch.input.x=G.U.clamp(dx,-1,1);if(Math.abs(dz)>.15)ch.input.z=G.U.clamp(dz*2,-1,1);
    if(t){c.face=r.facing=t.x>=c.x?1:-1;const close=Math.abs(t.x-c.x)<range+.4&&Math.abs(t.z-c.z)<.65;
     if(close&&brain.t>=brain.nextAssist&&['idle','walk'].includes(r.state)&&r.z===0){
      brain.burstUntil=brain.t+BURST;brain.nextAssist=brain.burstUntil+ASSIST_GAP+index*24;brain.presses=0;brain.nextPress=brain.t;
      if(brain.t>=brain.nextSkill){const list=skills[c.type],slot=list[brain.skill++%list.length];ch.input.x=ch.input.z=0;motion(ch,slot,c.face);brain.commands.push(slot);if(brain.commands.length>24)brain.commands.shift();brain.nextSkill=brain.t+COMMAND_GAP;brain.burstUntil=brain.t;G.bus.emit('companionCommand',{ent:c,slot});}
     }
     if(close&&brain.t<brain.burstUntil&&brain.t>=brain.nextPress&&brain.presses<3){ch.input.x=ch.input.z=0;ch.commands.consume();press(ch,'attack');brain.combos++;brain.presses++;brain.nextPress=brain.t+16;}

    }
    if(G.terrain?.shouldJump(c)&&r.z===0&&['idle','walk'].includes(r.state))press(ch,'jump');
   }
   ch.input.touch.x=ch.input.x;ch.input.touch.z=ch.input.z;
   const oldStop=G.hitStop;G.published.tick(c);G.hitStop=oldStop; // gentle ally hits never freeze human controls
   c.assistAttack=c.publishedMotion;c.assistCd=Math.max(0,brain.nextSkill-brain.t);
  });
 }
 return true;
}
A.installDriver({spawn,tick,remove(c){G.published.releaseActor(c);const ch=channels.get(c.type);if(ch?.input.player===c){neutral(ch);ch.input.player=null;ch.commands.reset();}}});
const receive=G.published.receiveDamage;G.published.receiveDamage=(p,...args)=>p?.companion&&channels.has(p.type)?scoped(p,()=>receive(p,...args)):receive(p,...args);
G.bus.on('hit',d=>{if(d.target?.team===1&&d.dmg>0)d.target._allyLastDamager=d.src?.companion?d.src:null;if(d.src?.companion&&d.target?.team===1){mirror(d.target);G.bus.emit('companionHit',{ent:d.src,target:d.target,damage:d.dmg});}});
G.bus.on('ko',({ent})=>{const c=ent?._allyLastDamager;if(!c||ent._allyXpPaid)return;ent._allyXpPaid=true;const p=(G.coop?.enabled?G.coop.players[c.leaderSlot]:G.player)||G.player;G.published.native(p)?.gainXp(ent.def?.xp||10);});
G.bus.on('pickup',d=>{if(d.ent?.team!==0)return;const ratio=G.pickups.healingRatio(d.kind);if(!ratio)return;for(const c of A.ents){if(c.dead||c.hp<=0)continue;const before=c.hp;c.hp=Math.min(c.maxHp,c.hp+Math.ceil(c.maxHp*ratio));const r=G.published.native(c)?.player;if(r)r.hp=c.hp;if(c.hp>before){G.fx?.heal?.(c.x,c.y,c.z,{});G.bus.emit('companionHeal',{ent:c,value:c.hp-before,kind:d.kind});}}});
G.bus.on('scene',d=>{if(d.name==='play')return;for(const ch of channels.values()){neutral(ch);ch.input.player=null;ch.commands.reset();}});
G.companionTactics={damageMultiplier:DAMAGE,assistGap:ASSIST_GAP,burstTicks:BURST,commandGap:COMMAND_GAP,skills,brain:c=>brains.get(c),scoped,channels};
})();

// Black swordsman actions run through the same native fighter as the seven heroes.
(function(){'use strict';
const G=window.G,C='#d9b6dd',clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const ease=v=>{v=clamp(v);return v*v*(3-2*v);};
const definitions={
 kuro1:{name:'鉄塊・横薙ぎ',dur:42,act:[19,25],dmg:29,combo:1,from:-2.3,to:1.25,lunge:.9},
 kuro2:{name:'黒牙・返し斬り',dur:48,act:[23,30],dmg:35,combo:2,from:1.7,to:-2.0,lunge:1.3},
 kuro3:{name:'鉄塊・断ち落とし',dur:66,act:[33,41],dmg:56,combo:3,from:-2.4,to:1.45,finisher:true,knock:true,kb:15},
 kuroRush:{name:'黒牙・突進斬り',dur:53,act:[18,34],dmg:35,move:11,stinger:true,special:true,multi:true,multiGap:10,from:-.4,to:.4},
 kuroVault:{name:'大剣軸・跳躍地裂斬',dur:112,act:[78,82],dmg:0,special:true,kuroVault:true,finisher:true,knock:true,omni:true,from:-2.5,to:2.7},
 kuroImpale:{name:'牙突・壁砕き',dur:112,act:[15,87],dmg:0,special:true,kuroImpale:true,from:-.1,to:.1},
 kuroLow:{name:'地摺り・大剣払い',dur:49,act:[23,31],dmg:40,special:true,from:-2.7,to:1.1,knock:true},
 kuroBreaker:{name:'鉄塊・地裂断',dur:68,act:[35,44],dmg:65,special:true,charged:true,knock:true,finisher:true,from:-2.6,to:1.5,kb:18},
 kuroCharge:{name:'黒天・溜め断ち',dur:73,act:[39,48],dmg:74,charged:true,knock:true,finisher:true,from:-2.8,to:1.7,kb:20},
 kuroRise:{name:'逆牙・斬り上げ',dur:54,act:[19,32],dmg:40,special:true,rise:true,riseV:10,from:1.3,to:-2.1},
 kuroUlt:{name:'黒天・大剣乱舞',dur:88,act:[17,72],dmg:17,ultMove:true,special:true,multi:true,multiGap:10,omni:true,knock:true,from:-3,to:3,reach:160,hh:155,kb:10},
 kuroAir:{name:'黒翼・空中断ち',dur:41,act:[12,27],dmg:27,special:true,from:-2.5,to:1.5,airRise:8,airLand:15},
 kuroFlare:{name:'炉心剣・紅蓮断',dur:54,act:[23,41],dmg:34,ultMove:true,special:true,knock:true,multi:true,multiGap:12,from:-2.3,to:1.7,trail:'#ffb08e'},
 kuroAurora:{name:'暁の剣・天蓋斬',dur:61,act:[19,45],dmg:24,ultMove:true,special:true,multi:true,multiGap:10,omni:true,from:-2.6,to:2.7,trail:'#b9f1e4'}
};
Object.assign(definitions,{
 kuroThrow:{name:'大剣投げ・鉄塊の放物線',dur:83,act:[47,50],dmg:0,kuroThrow:'hurl',finisher:true},
 kuroToss:{name:'大剣投げ・天裂き落とし',dur:102,act:[69,74],dmg:0,kuroThrow:'sky',finisher:true},
 kuroPiledrive:{name:'大剣投げ・地砕き',dur:92,act:[55,59],dmg:0,kuroThrow:'crush',finisher:true},
 kuroWheel:{name:'大剣投げ・背面大車輪',dur:93,act:[58,62],dmg:0,kuroThrow:'wheel',finisher:true}
});
const slots={up:'kuroRise',fwd:'kuroRush',down:'kuroLow',dash:'kuroRush',hadou:'kuroImpale',dp:'kuroRise',du:'kuroVault'};
function install(api){
 for(const [id,def]of Object.entries(definitions))api.ATK[id]={
  reach:162,hh:108,kb:11,len:142,trail:C,pivotY:-57,...def,kuro:true};
 const weapons=[
  ['kuroSlayer','鉄塊の大剣','#9f96ad',1,1],
  ['kuroFurnace','炉心の大剣','#d98a7e',1.15,1.08],
  ['kuroDawn','暁の大剣','#a8d2cb',1.25,1.15]];
 for(const [id,name,col,dmg,reach]of weapons){
  api.WEAPONS[id]={name,col,who:'kuro',snd:'longblade',dmg,reach,kb:1.2,ext:1.5,trail:col,launch:1.2};
  api.WEAPON_COMBO[id]=['kuro1','kuro2','kuro3'];
  api.WEAPON_SPECIAL[id]={fwd:'kuroRush',ult:id==='kuroFurnace'?'kuroFlare':id==='kuroDawn'?'kuroAurora':'kuroUlt',air:'kuroAir'};
 }
 api.SPECIAL_BASE.kuro={...slots};api.SPECIAL_UP.kuro={};
 api.AIR_SPECIAL.kuro={dp:'kuroAir',hadou:'kuroRush',du:'kuroVault'};
 api.AIR_ULT.kuro='kuroUlt';
}
function release(p,ctx,slam=false){
 const grip=p._kuroCarry;if(!grip)return;
 const e=grip.enemy;p._kuroCarry=null;p.grabEnemy=null;
 e.grabbedBy=0;e.controlled=true;e.z=Math.max(0,e.z);
 if(e.dead||!ctx.enemies.includes(e))return;
 ctx.damage(e,Math.round((slam?70:8)*(p.atkMul||1)),p.facing*(slam?12:2),true);
 if(!e.dead)ctx.launch(e,p.facing*(slam?11:2),slam?-14:-5,slam?2:0);
 if(slam){
  G.bus.emit('kuroWallSlam',{player:p,enemy:e.target,x:p.x/60,face:p.facing});
  G.cam?.shake?.(7,22);
  const target=e.target;
  if(target)G.fx?.burst?.('shock',target.x,.65,target.z,{scale:2.2,color:C});
 }
}
function step(ctx){
 const {p,enemies}=ctx;
 if(p.kind!=='kuro')return false;
 if(p._kuroThrow&&(!p.grabEnemy||p.state!=='attack'||p.hp<=0||p._kuroThrow.enemy.protected)){finishThrow(ctx,false);}
 if(p.state==='grab'&&p.grabEnemy&&ctx.pressed?.atk&&p.grabSub!=='punch'){
  const back=p.facing>0?ctx.keys.left:ctx.keys.right,id=ctx.keys.up?'kuroToss':ctx.keys.down?'kuroPiledrive':back?'kuroWheel':'kuroThrow',enemy=p.grabEnemy;
  ctx.pressed.atk=false;ctx.attack(id);p._kuroThrow={enemy,id,release:false};enemy.grabbedBy=p.pid+1;enemy.controlled=true;ctx.hooks.grabStart?.(id);return true;
 }
 if(p.state==='attack'&&p.atk?.def.kuroThrow)return throwStep(ctx);
 if(p.state==='attack'&&p.atk?.def.kuroVault)return vaultStep(ctx);
 const a=p.state==='attack'?p.atk:null;
 if(p._kuroCarry&&(!a?.def.kuroImpale||p.hp<=0||p._kuroCarry.enemy.protected)){
  release(p,ctx);return false;
 }
 if(!a?.def.kuroImpale)return false;
 // The native hitstop owns the clock. Holding and release cannot advance in pause.
 if(a.hold>0)return false;
 a.t++;p.vx=0;p.z=0;p.vz=0;
 if(p.invuln>0)p.invuln--;if(p.sgCd>0)p.sgCd--;
 if(a.t===15){
  const target=enemies.filter(e=>!e.dead&&!e.protected&&!e.grabbedBy&&!e.target?._frenzyShift&&
   (e.x-p.x)*p.facing>0&&(e.x-p.x)*p.facing<145&&Math.abs(e.y-p.y)<38&&e.z<50)
   .sort((a,b)=>Math.abs(a.x-p.x)-Math.abs(b.x-p.x))[0];
  if(target){
   // Use native damage hooks for immunity, shared ownership and the half-HP threshold.
   ctx.damage(target,Math.round(24*(p.atkMul||1)),0,false);
   if(!target.dead&&!target.protected&&!target.target?._frenzyShift){
    target.grabbedBy=p.pid+1;target.controlled=true;p.grabEnemy=target;
    const bounds=G.stage?.bounds?.(),lo=(bounds?.xmin??ctx.left/60)*60+88,hi=(bounds?.xmax??ctx.right/60)*60-88;
    p._kuroCarry={enemy:target,attack:a,travel:0,wall:clamp(p.facing>0?ctx.right:ctx.left,lo,hi)};
    G.bus.emit('kuroWallTarget',{player:G.player,x:p._kuroCarry.wall/60+p.facing*1.25,z:G.player.z,face:p.facing});
   }
  }
 }
 const grip=p._kuroCarry;
 if(grip&&a.t>=20){
  const wall=grip.wall,speed=Math.max(12.5,Math.abs(wall-p.x)/Math.max(1,86-a.t));
  const next=p.facing>0?Math.min(wall,p.x+speed):Math.max(wall,p.x-speed),delta=Math.abs(next-p.x);
  p.x=next;grip.travel+=delta;
  const e=grip.enemy;e.x=p.x+p.facing*76;e.y=p.y;e.z=45;e.vx=e.vz=0;e.state='grabbed';
  if(delta<.1||a.t>=87){release(p,ctx,true);a.t=88;}
 }else if(!grip&&a.t>=16&&a.t<25)p.x=clamp(p.x+p.facing*5,ctx.left,ctx.right);
 if(!grip&&a.t>29&&a.t<88)a.t=88;
 if(a.t>=a.def.dur){release(p,ctx);p.atk=null;p.state='idle';p.atkHeld=true;}
 return true;
}
function pose(rig,e,Q){
 if(rig.heroId!=='kuro')return null;
 const m=e.publishedMotion;
 if(!m){
  if(e.state==='idle'||e.state==='move'){
   Q.aRz=1.55;Q.aRy=.32;Q.wz=1.15;Q.aLz=1.15;Q.aLy=-.2;Q.lean=.045;
  }
  return null;
 }
 const d=definitions[m.id]||m.def;if(!d?.kuro&&!definitions[m.id])return null;
 const t=m.t||0,start=d.act?.[0]||12,end=d.act?.[1]||25;
 const load=ease(t/start),cut=ease((t-start)/Math.max(5,end-start)),settle=ease((t-end)/Math.max(1,d.dur-end));
 Object.assign(Q,{aRx:.40,aRy:.15,aRz:.3+load*1.85-cut*1.7,aLx:.55,aLy:-.3,aLz:1.8-load*.25+cut*.65,
  wz:2.0-load*2.6+cut*3.1,lean:-.17*load+.37*cut*(1-settle),twist:-.45*load+.94*cut*(1-settle),sq:-.12*load+.08*cut,
  lLz:.35*load-.42*cut,lRz:-.32*load+.58*cut});
 if(m.id==='kuro2') {Q.twist*=-1;Q.wz=1.2+load*1.9-cut*3.0;}
 if(m.id==='kuroRush'){Q.lean=.40;Q.aRz=.89;Q.aLz=1.22;Q.wz=.65+Math.sin(t*.32)*.12;Q.lLz=Math.sin(t*.48)*.55;Q.lRz=-Q.lLz;}
 if(m.id==='kuroVault'){
  const plant=ease(t/20),air=t>=24&&t<78,drop=ease((t-54)/21),recover=ease((t-84)/28);
  Q.roll=0;Q.y=0;Q.twist=air?-.25+.65*drop:.12;
  Q.aRz=t<24?1.6+.75*plant:air?2.7-2.15*drop:.5+.9*recover;
  Q.aRy=.1;Q.aRx=.2;Q.aLz=Q.aRz;Q.aLy=.25;Q.aLx=.2;
  Q.wz=t<24?-2.7:air?.15+2.2*drop:2.35-.9*recover;
  Q.lean=t<24?.25*plant:air?-.2+.65*drop:.48*(1-recover);
  Q.lLz=air?-.8+.55*drop:.6*(1-recover);Q.lRz=air?.75-.35*drop:-.5*(1-recover);
 }
 if(d.kuroThrow){const kind=d.kuroThrow,u=ease(t/(kind==='sky'?45:40)),release=ease((t-(kind==='sky'?60:kind==='wheel'?48:42))/16);
  Q.aRz=1.0+1.9*u-2.5*release;Q.aLz=Q.aRz;Q.aRy=.10;Q.aLx=.12;Q.aLy=.2;
  Q.wz=-.6+1.0*u+2.1*release;Q.twist=kind==='wheel'?Math.PI*2*ease(t/61):-.65*u+1.3*release;
  Q.lean=-.22*u+.5*release*(1-settle);Q.lLz=.5*u-.8*release;Q.lRz=-.45*u+.8*release;
 }
 if(m.id==='kuroImpale'){
  Q.lean=t<20?.15:.45;Q.aRz=1.13;Q.aLz=1.6;Q.wz=t<20?.2:t<88?-.07:1.85;
  Q.aRy=-.14;Q.wx=.1;Q.y=t>=20&&t<88?.04*Math.sin(t*.9):0;
  Q.lLz=t<88?Math.sin(t*.63)*.8:.5;Q.lRz=-Q.lLz;
 }
 if(m.id==='kuroUlt'||m.id==='kuroAurora'){
  Q.spin=t>=start&&t<=end?Math.sin(t*.15)*.23:0;Q.twist=Math.sin(t*.30)*.85;
  Q.aRz=1.65+Math.sin(t*.3);Q.wz=t*.29;Q.aLz=2.1;Q.y=.12*Math.abs(Math.sin(t*.15));
 }
 return {id:m.id,aim:1,eyes:'open',glow:m.id==='kuroUlt'?.4:.06};
}
const plantTip=new window.THREE.Vector3(),plantGoal=new window.THREE.Vector3();
function postPose(rig,e){
 const m=e.publishedMotion;
 if(m?.id!=='kuroVault'||m.t<10||m.t>23){rig.st.kuroPlant=null;return;}
 rig.root.updateMatrixWorld(true);rig.tip.getWorldPosition(plantTip);
 if(!rig.st.kuroPlant)rig.st.kuroPlant={x:plantTip.x,z:plantTip.z,t:m.t};
 const anchor=rig.st.kuroPlant;
 if(m.t<anchor.t){rig.st.kuroPlant=null;return;}
 anchor.t=m.t;
 plantGoal.set(anchor.x,rig.root.position.y+.045,anchor.z);
 const parent=rig.n.act.parent;parent.worldToLocal(plantTip);parent.worldToLocal(plantGoal);
 rig.n.act.position.add(plantGoal.sub(plantTip));rig.root.updateMatrixWorld(true);
}
function shock(ctx,damage,radius=214,skip){const p=ctx.p;for(const e of ctx.enemies){if(e===skip||e.dead||e.protected||e.grabbedBy)continue;const dx=e.x-p.x,dz=e.y-p.y;if(dx*dx/(radius*radius)+dz*dz/(96*96)>1||Math.abs(e.z-p.z)>125)continue;ctx.damage(e,Math.round(damage*(p.atkMul||1)*(ctx.weapon?.dmg||1)*(p.atk?.evo||1)),(e.x<p.x?-1:1)*14,true);ctx.launch(e,(e.x<p.x?-1:1)*10,-12,2);}}
function impact(ctx,damage=88){const p=ctx.p;if(p.atk?.impactDone)return;if(p.atk)p.atk.impactDone=true;shock(ctx,damage);G.bus.emit('kuroGroundSlam',{ent:ctx.actor,x:p.x/60,z:ctx.actor?.z||0,y:ctx.actor?._publishedCtx?.floor||0});G.cam?.shake?.(8,22);}
function vaultStep(ctx){const p=ctx.p,a=p.atk;if(a.hold>0){a.hold--;return true;}a.t++;if(a.t===1)p._kuroVaultLanded=false;p.vx=0;if(p.invuln>0)p.invuln--;if(p.sgCd>0)p.sgCd--;
 if(a.t<24){p.z=0;p.vz=0;}
 if(a.t===24){p.vz=17.8;G.bus.emit('kuroVaultLaunch',{ent:ctx.actor});}
 if(a.t>=24&&!a.impactDone){p.z+=p.vz;p.vz-=a.t<55?.62:1.10;if(p._kuroVaultLanded||a.t>35&&p.z<=0){p._kuroVaultLanded=false;p.z=p.vz=0;impact(ctx);a.t=82;}}
 if(a.impactDone){p.z=p.vz=0;}if(a.t>=112){p.atk=null;p.state='idle';p.atkHeld=true;}return true;
}
function finishThrow(ctx,slam=true){const p=ctx.p,grip=p._kuroThrow;if(!grip)return;const e=grip.enemy;p._kuroThrow=null;p.grabEnemy=null;e.grabbedBy=0;e.controlled=true;ctx.hooks.grabEnd?.();if(e.dead||e.protected)return;
 const kind=definitions[grip.id].kuroThrow,dir=kind==='wheel'?-p.facing:p.facing;e.z=Math.max(0,e.z);
 ctx.damage(e,Math.round((slam?(kind==='crush'?86:kind==='sky'?82:74):5)*(p.atkMul||1)*(ctx.weapon?.dmg||1)*(p.atk?.evo||1)),dir*18,true);if(!e.dead)ctx.launch(e,dir*14,kind==='sky'?-18:-12,2);
 if(slam){shock(ctx,kind==='crush'?42:28,kind==='crush'?180:145,e);G.bus.emit('kuroGroundSlam',{ent:ctx.actor,x:e.x/60,z:ctx.actor?.z||0,y:ctx.actor?._publishedCtx?.floor||0,throw:true});G.cam?.shake?.(6,18);}
}
function throwStep(ctx){const p=ctx.p,a=p.atk,grip=p._kuroThrow;if(!grip){if(++a.t>=a.def.dur){p.atk=null;p.state='idle';}return true;}if(a.hold>0){a.hold--;return true;}a.t++;p.vx=0;if(p.sgCd>0)p.sgCd--;const e=grip.enemy,k=a.def.kuroThrow,u=ease(a.t/42),spin=k==='wheel'?Math.PI*2*ease(a.t/57):-.35+u*1.75;
 e.x=p.x+p.facing*(k==='wheel'?Math.cos(spin)*102:45+30*u);e.y=p.y;e.z=k==='sky'?u*155:55+Math.max(0,Math.sin(spin))*85;e.vx=e.vz=0;e.grabbedBy=p.pid+1;e.state='grabbed';e.controlled=true;
 if(a.t>=(k==='sky'?70:k==='crush'?56:k==='wheel'?59:48)){finishThrow(ctx,true);}return true;
}
G.kuroCombat={install,step,pose,postPose,definitions,slots,impact};
G.playerCtl.MOVES.kuro={...G.playerCtl.MOVES.inu,stats:{hp:1.18,atk:1.2,spd:.91,jump:.96},trail:C};
// Guide rows describe the actual definitions installed in the fighter.
const rows=G.publishedCatalog.rows;
for(const [slot,id]of Object.entries(slots))rows.push({hero:'kuro',group:'ground',slot,id,level:1,name:definitions[id].name,
 command:({up:'↑＋攻撃',fwd:'前＋攻撃',down:'↓＋攻撃',dash:'後ろ→前＋攻撃',hadou:'↓↘→＋攻撃',dp:'→↓↘＋攻撃',du:'↓↑＋攻撃'})[slot],
 duration:definitions[id].dur,active:definitions[id].act,note:id==='kuroImpale'?'前方の敵を大剣で持ち上げ、画面端まで走って叩きつける。途中で被弾すると解放。':''});
for(const [i,id]of ['kuro1','kuro2','kuro3'].entries())rows.push({hero:'kuro',group:'combo',slot:String(i+1),id,level:1,name:definitions[id].name,command:'攻撃を押し直す '+(i+1)+'段目',duration:definitions[id].dur,active:definitions[id].act});
for(const [group,id,command]of [['charge','kuroCharge','攻撃を長押しして離す'],['chord','kuroBreaker','必殺ボタン'],['ground-ultimate','kuroUlt','奥義ボタン／レバー1回転＋攻撃'],['air-command','kuroAir','空中 →↓↘＋攻撃']])
 rows.push({hero:'kuro',group,slot:id,id,level:1,name:definitions[id].name,command,duration:definitions[id].dur,active:definitions[id].act});
for(const [slot,id,command]of [['none','kuroThrow','つかみ中 無方向＋攻撃'],['up','kuroToss','つかみ中 ↑＋攻撃'],['down','kuroPiledrive','つかみ中 ↓＋攻撃'],['back','kuroWheel','つかみ中 後ろ＋攻撃']])rows.push({hero:'kuro',group:'throw',slot,id,level:1,name:definitions[id].name,command,duration:definitions[id].dur,active:definitions[id].act});
G.publishedCatalog.costs.kuro=[{level:1,ground:1,air:1},{level:6,ground:2,air:2}];
})();

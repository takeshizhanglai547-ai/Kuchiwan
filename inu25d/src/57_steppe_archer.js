// Chingiswaan: original steppe puppy archer. Native damage/projectiles and
// isolated inputs remain authoritative for both human players.
(function(){'use strict';const G=window.G,T=window.THREE,C='#e5c574',PI=Math.PI,clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v)),ease=v=>{v=clamp(v);return v*v*(3-2*v);};
const defs={
 gwShot1:{name:'草原の一矢',dur:32,act:[13,15],shots:[13],damage:14,combo:1},
 gwShot2:{name:'つがえ返し',dur:35,act:[12,20],shots:[12,20],damage:10,combo:2},
 gwShot3:{name:'金鷹・貫き矢',dur:48,act:[23,25],shots:[23],damage:26,pierce:true,combo:3,finisher:true},
 gwFan:{name:'青空・三連射',dur:46,act:[17,23],shots:[17],damage:9,fan:3,special:true},
 gwPierce:{name:'疾風・遠矢',dur:43,act:[19,22],shots:[19],damage:29,pierce:true,special:true},
 gwLow:{name:'足止め・低い矢',dur:39,act:[16,19],shots:[16],damage:18,low:true,special:true},
 gwRetreat:{name:'飛燕・退き射ち',dur:45,act:[15,22],shots:[15,22],damage:12,retreat:true,special:true},
 gwHigh:{name:'天弓・対空射',dur:48,act:[18,24],shots:[18],damage:16,high:true,fan:3,special:true},
 gwCharged:{name:'満月弓・大鷹',dur:62,act:[31,34],shots:[31],damage:46,pierce:true,charged:true,finisher:true},
 gwUlt:{name:'蒼天・十矢の星雨',dur:104,act:[23,77],shots:[23,29,35,41,47,53,59,65,71,77],damage:13,ultMove:true,special:true,pierce:true},
 gwAir:{name:'空翔・斜め射ち',dur:37,act:[11,19],shots:[11,19],damage:11,air:true,special:true},
 gwMounted:{name:'騎射・走り矢',dur:29,act:[10,12],shots:[10],damage:16,mounted:true},
 gwMountedFan:{name:'騎射・飛鷹三連',dur:40,act:[13,25],shots:[13,19,25],damage:11,mounted:true,special:true},
 gwLance:{name:'馬上槍・大薙ぎ',dur:46,act:[16,27],damage:25,lance:true,mounted:true,special:true},
 gwLanceRush:{name:'馬上槍・穿ち駆け',dur:40,act:[13,22],damage:30,lance:true,mounted:true,special:true,finisher:true}
};
const slots={up:'gwHigh',fwd:'gwPierce',down:'gwLow',dash:'gwRetreat',hadou:'gwFan',dp:'gwHigh',du:'gwFan'};
function install(api){for(const [id,d]of Object.entries(defs))api.ATK[id]={reach:154,hh:90,kb:5,len:75,dmg:0,trail:C,from:-.6,to:.6,...d,genghis:true};
 for(const [id,name,col,dmg]of [['genghisBow','草原の角弓','#c39765',1],['genghisEagle','金鷹の複合弓','#e1bd72',1.17],['genghisSky','蒼天の角弓','#81c9c6',1.30]]){api.WEAPONS[id]={name,col,who:'genghis',snd:'bow',dmg,reach:1,kb:1,trail:col};api.WEAPON_COMBO[id]=['gwShot1','gwShot2','gwShot3'];api.WEAPON_SPECIAL[id]={fwd:'gwPierce',ult:'gwUlt',air:'gwAir'};}
 api.SPECIAL_BASE.genghis={...slots};api.SPECIAL_UP.genghis={};api.AIR_SPECIAL.genghis={dp:'gwAir',hadou:'gwAir',du:'gwAir'};api.AIR_ULT.genghis='gwUlt';
}
function request(actor,ctx){if(actor.type!=='genghis')return false;const p=ctx.ref.player;
 if(p.mountT>0)hint('騎乗はあと '+Math.ceil(p.mountT/60)+'秒');else if(p.mountCd>0)hint('再騎乗まで '+Math.ceil(p.mountCd/60)+'秒');else if(!['idle','walk'].includes(p.state)||p.z>0||p.hp<=0)hint('地上で構えてから、騎乗しよう');else p.mountRequested=true;
 return true;
}
function hint(text){G.bus.emit('controlHint',{text});}
function speed(p){return p.kind==='genghis'&&p.mountT>0?2.55:1;}
function step(ctx){const p=ctx.p;if(p.kind!=='genghis')return false;
 if(p.mountCd>0)p.mountCd--;if(p.mountT>0){p.mountT--;if(!p.mountT){p.mountCd=720;G.bus.emit('horseDismount',{ent:ctx.actor});}}
 if(p.hp<=0){p.mountT=0;p.mountRequested=false;return false;}
 if(p.mountRequested){p.mountRequested=false;if(['idle','walk'].includes(p.state)&&p.z<=0&&!(p.mountCd>0)){p.mountT=600;p._horseX=p.x;p._ramAt=new Map();G.bus.emit('horseMount',{ent:ctx.actor});}}
 if(p.mountT>0&&['idle','walk'].includes(p.state)&&ctx.pressed.atk&&!ctx.rotation()&&!ctx.pressed.grab&&!ctx.keys.grab){
  const forward=p.facing>0?ctx.keys.right:ctx.keys.left,id=ctx.keys.down?'gwLance':forward?'gwLanceRush':ctx.keys.up?'gwMountedFan':'gwMounted';ctx.pressed.atk=false;ctx.attack(id);p.atkHeld=true;return true;
 }
 if(p.state==='jump'&&ctx.pressed.atk&&!ctx.rotation()){ctx.pressed.atk=false;ctx.attack('gwAir');p.atk.air=true;p.atkHeld=true;return true;}
 const a=p.state==='attack'?p.atk:null;if(!a?.def.genghis)return false;if(a.hold>0){a.hold--;return true;}a.t++;if(p.invuln>0)p.invuln--;if(p.sgCd>0)p.sgCd--;
 if(p.mountT>0){const mx=ctx.keys.right?1:ctx.keys.left?-1:0;if(mx){p.facing=mx;p.x=clamp(p.x+ctx.walk(mx),ctx.left,ctx.right);}ctx.lane(false);}else if(a.def.retreat&&a.t<20)p.x=clamp(p.x-p.facing*3.8,ctx.left,ctx.right);
 if(a.def.air||p.z>0){p.z+=p.vz;p.vz-=.62;if(p.z<0)p.z=p.vz=0;}
 if(a.def.shots?.includes(a.t))shoot(ctx,a);
 if(a.def.lance&&a.t>=a.def.act[0]&&a.t<=a.def.act[1]){for(const e of ctx.enemies){if(e.dead||e.protected||e.grabbedBy||a.hitSet.has(e)||Math.abs(e.y-p.y)>84||Math.abs(e.z-p.z)>120)continue;const dx=(e.x-p.x)*p.facing;if(a.type==='gwLance'?Math.abs(dx)>170:dx<0||dx>188)continue;a.hitSet.add(e);ctx.damage(e,Math.round(a.def.damage*(p.atkMul||1)*(ctx.weapon?.dmg||1)*(a.evo||1)),p.facing*8,!!a.def.finisher);}if(a.t===a.def.act[0])G.bus.emit('horseLance',{ent:ctx.actor});}
 if(a.t>=a.def.dur){p.comboTimer=34;p.comboStep=a.def.combo||0;p.atk=null;p.state=p.z>0?'jump':'idle';p.atkHeld=true;}return true;
}
function shoot(ctx,a){const p=ctx.p,d=a.def,mounted=p.mountT>0,originZ=p.z+(mounted?88:d.low?21:55),target=ctx.enemies.filter(e=>!e.dead&&!e.protected&&(e.x-p.x)*p.facing>20&&Math.abs(e.y-p.y)<90).sort((a,b)=>Math.abs(a.x-p.x)-Math.abs(b.x-p.x))[0];
 const velocity=12.2,frames=target?Math.max(6,Math.abs(target.x-p.x)/velocity):20,vy=target?clamp((target.y-p.y)/frames,-2.6,2.6):0,vertical=d.high?5.2:d.air?-4.5:target?clamp((target.z+target.h*.48-originZ)/frames,-3.4,3.4):0,fan=d.fan||1;
 for(let i=0;i<fan;i++){ctx.shoot(p.x+p.facing*34,p.y,p.facing*velocity,vy+(i-(fan-1)/2)*1.7,{owner:'player',zz:originZ,vzz:vertical+(d.high?(i-(fan-1)/2)*1.1:0),dmg:Math.round(d.damage*(p.atkMul||1)*(ctx.weapon?.dmg||1)*(a.evo||1)),color:C,r:7,life:92,pierce:d.pierce,noLaunch:true,nostop:true});}
 G.bus.emit('bowRelease',{ent:ctx.actor,mounted,ultimate:!!d.ultMove});
}
function after(ctx){const p=ctx.p;if(p.kind!=='genghis')return;const old=p._horseX??p.x;p._horseX=p.x;if(!(p.mountT>0)||p.hp<=0||p.z>24||!['walk','idle','attack'].includes(p.state))return;if(Math.abs(p.x-old)<1.4)return;p._ramAt||=new Map();
 for(const e of ctx.enemies){if(e.dead||e.protected||e.grabbedBy||Math.abs(e.x-p.x)>66||Math.abs(e.y-p.y)>49||Math.abs(e.z-p.z)>75||ctx.clock-(p._ramAt.get(e)||-999)<50)continue;p._ramAt.set(e,ctx.clock);ctx.damage(e,Math.round(16*(p.atkMul||1)),p.facing*6,false);G.bus.emit('horseRam',{ent:ctx.actor});}
}
function pose(rig,e,Q){if(rig.heroId!=='genghis')return null;const r=G.published?.native(e)?.player,m=e.publishedMotion,mounted=r?.mountT>0;if(!m&&!mounted){if(['idle','move','walk'].includes(e.state)){Q.aRz=.8;Q.wz=-.3;Q.aLz=.7;}return null;}
 if(m?.def?.genghis){const d=m.def,t=m.t,start=d.act[0],load=ease(t/start),release=ease((t-start)/7),out=ease((t-d.act[1])/Math.max(1,d.dur-d.act[1]));Q.twist=-.32*load+.24*release*(1-out);Q.aRz=1.30;Q.aRy=-.4;Q.aRx=.12;Q.aLz=1.5;Q.aLy=.2+.9*load-.85*release;Q.aLx=-.25;Q.wz=-1.15;Q.lean=-.09*load+.07*release;
  if(d.lance){Q.aRz=.9+.7*load-.3*release;Q.aLz=1.25;Q.wz=.1+1.45*load-2.5*release;Q.twist=-.6*load+1.3*release;if(m.id==='gwLanceRush'){Q.aRz=1.3;Q.wz=-1.15;Q.twist=.08;Q.lean=.22+.15*release;Q.fx=.12*release;}}
 }
 if(mounted){Q.lLz=-.98;Q.lRz=-.98;Q.lLx=-.45;Q.lRx=.45;Q.lean=(Q.lean||0)+.10;Q.y=0;}
 return {id:m?.id||'horseRide',aim:.6,eyes:'open',glow:m?.def?.ultMove?.25:0};
}
let horseGeo=null;function horseParts(){if(horseGeo)return horseGeo;const g=G.look.geo,parts=[];function part(name,p,fn){const b=G.look.builder(),orb=(c,x,y,z,s)=>b.add(g.sphere(1,14,10),c,[x,y,z],null,s);fn(b,orb);const geo=b.build();geo.userData.shared=true;parts.push({name,p,geo});}
 part('body',[0,.56,0],(b,o)=>{o('#c7a17d',-.10,0,0,[.66,.35,.29]);o('#edceaa',.42,.10,0,[.26,.39,.25]);o('#8d6857',-.04,.30,0,[.34,.08,.33]);o('#6a9d9e',-.08,.25,0,[.30,.20,.35]);for(const s of [-1,1])b.add(g.rbox(.32,.31,.035,.035,2),'#b2d0c0',[-.06,.14,s*.33]);});
 part('head',[.56,.96,0],(b,o)=>{o('#c7a17d',0,.02,0,[.27,.32,.23]);o('#f4d9b2',.20,-.12,0,[.28,.18,.21]);for(const s of [-1,1]){o('#c7a17d',-.04,.32,s*.16,[.07,.17,.055]);o('#edb5ae',-.01,.34,s*.18,[.033,.10,.022]);o('#3f3540',.15,.10,s*.20,[.038,.055,.020]);o('#fff6e4',.164,.12,s*.213,[.014,.019,.009]);o('#966f60',.40,-.10,s*.10,[.024,.025,.016]);o('#edb5ae',.22,-.02,s*.21,[.06,.033,.015]);}for(let i=0;i<5;i++)o('#74584f',-.20,.22-i*.11,0,[.14,.095,.24]);b.add(g.torus(.22,.018,7,20),'#7d5d51',[.10,-.14,0],[0,0,.5],[1,.65,1]);});
 for(const s of [-1,1])for(const x of [-.48,.36])part('leg'+s+x,[x,.48,s*.21],(b,o)=>{b.add(g.capsule(.065,.24,3,9),'#bc9474',[0,-.15,0]);o('#5b4b49',.03,-.38,0,[.12,.075,.09]);});
 part('tail',[-.73,.65,0],(b,o)=>{for(let i=0;i<4;i++)o('#806150',-.05-i*.045,-i*.09,0,[.09,.13,.07]);});return horseGeo=parts;}
function attach(rig){if(rig.horse)return rig.horse;const root=new T.Group(),mat=G.look.vmat({instance:true,rough:.8}),nodes=new Map();root.name='steppe-pony';rig.n.mir.add(root);for(const p of horseParts()){const o=new T.Mesh(p.geo,mat);o.name=p.name;o.position.fromArray(p.p);root.add(o);o.castShadow=true;G.look.outline(o,.015,'#594b4c');nodes.set(p.name,o);}root.rotation.y=-.32;root.visible=false;
 const spearB=G.look.builder(),g=G.look.geo;spearB.add(g.cylinder(.023,.023,1.65,10),'#936849',[0,.55,0]);spearB.add(g.cone(.08,.30,6),'#e7dfc7',[0,1.50,0],null,[1,1,.35]);spearB.add(g.rbox(.03,.26,.15,.012,2),'#a75b69',[0,1.20,.08]);const spear=new T.Mesh(spearB.build(),mat);spear.name='horse-lance';rig.n.wpn.add(spear);G.look.outline(spear,.012);spear.visible=false;
 const original=rig.dispose.bind(rig);rig.dispose=()=>{if(rig.disposed)return;root.removeFromParent();spear.geometry.dispose();mat.dispose();original();};return rig.horse={root,nodes,spear,mat,baseHeight:rig.height};}
function postPose(rig,e){if(rig.heroId!=='genghis')return;const h=attach(rig),r=G.published?.native(e)?.player,mounted=e.published&&!e.dead&&r?.mountT>0;if(!h.wasMounted&&rig.height>h.baseHeight)h.baseHeight=rig.height;h.wasMounted=mounted;h.root.visible=!!mounted;rig.height=h.baseHeight+(mounted?.55:0);e.height=rig.height;h.spear.visible=!!mounted&&!!e.publishedMotion?.def?.lance;
 for(const o of rig.n.wpn.children)if((o.isMesh&&o!==h.spear&&!o.userData.isOutline)||o.userData.equipmentId)o.visible=!h.spear.visible;for(const o of rig.n.wpn.children)if(o.userData.isOutline)o.visible=!h.spear.visible;
 if(!mounted)return;rig.n.act.position.y+=.55;const running=e.anim==='run'||Math.abs(e.x-(h.x??e.x))>.012;h.x=e.x;const gait=running?G.time.tick*.42:0;h.root.position.y=running?Math.abs(Math.sin(gait))*.045:0;let i=0;for(const [key,o]of h.nodes)if(key.startsWith('leg'))o.rotation.z=running?Math.sin(gait+(i++%2)*PI)*.65:0;
 h.nodes.get('head').rotation.z=running?Math.sin(gait)*.05:0;h.nodes.get('tail').rotation.z=running?.2+Math.sin(gait)*.18:0;
}
const badges=new Map();function hud(p){if(!G.ui||typeof document.body?.append!=='function')return;const r=G.published.native(p)?.player,slot=p.coopSlot||0;let badge=badges.get(slot);if(!badge&&p.type!=='genghis')return;if(!badge){badge=document.createElement('div');badge.className='steppe-ride-status';badge.style.cssText='position:fixed;left:12px;top:184px;z-index:35;border:2px solid #e9d3a4;border-radius:12px;background:#fdf2dce8;color:#62504b;padding:5px 9px;font:700 12px system-ui;pointer-events:none';badge.style.top=(184+slot*30)+'px';document.body.append(badge);badges.set(slot,badge);}badge.hidden=G.sceneName!=='play'||p.type!=='genghis'||!(r?.mountT>0||r?.mountCd>0);badge.textContent=r?.mountT>0?'騎乗 '+Math.ceil(r.mountT/60)+'秒　↓攻撃：槍':'再騎乗まで '+Math.ceil((r?.mountCd||0)/60)+'秒';}
G.bus.on('scene',()=>{for(const badge of badges.values())badge.hidden=true;});G.horseArcher={install,request,speed,step,after,pose,postPose,hud,defs,slots};
G.playerCtl.MOVES.genghis={...G.playerCtl.MOVES.inu,stats:{hp:1.0,atk:1.0,spd:1.03,jump:1.0},trail:C};
for(const [slot,id]of Object.entries(slots))G.publishedCatalog.rows.push({hero:'genghis',group:'ground',slot,id,level:1,name:defs[id].name,duration:defs[id].dur,active:defs[id].act,command:({up:'↑＋攻撃',fwd:'前＋攻撃',down:'↓＋攻撃',dash:'後ろ→前＋攻撃',hadou:'↓↘→＋攻撃',dp:'→↓↘＋攻撃',du:'↓↑＋攻撃'})[slot]});
for(const [slot,id,command]of [['mount','gwMounted','必殺：10秒騎乗（終了後12秒で再使用）'],['lance','gwLance','騎乗中 ↓＋攻撃'],['rider','gwMountedFan','騎乗中 ↑＋攻撃'],['ult','gwUlt','奥義ボタン'],['charge','gwCharged','攻撃を長押しして離す']])G.publishedCatalog.rows.push({hero:'genghis',group:slot==='ult'?'ground-ultimate':slot==='charge'?'charge':'chord',slot,id,level:1,name:slot==='mount'?'草原の相棒・10秒騎乗':defs[id].name,duration:defs[id].dur,active:defs[id].act,command});
for(const [i,id]of ['gwShot1','gwShot2','gwShot3'].entries())G.publishedCatalog.rows.push({hero:'genghis',group:'combo',slot:String(i+1),id,level:1,name:defs[id].name,command:'攻撃を押し直す '+(i+1)+'段目',duration:defs[id].dur,active:defs[id].act});
G.publishedCatalog.costs.genghis=[{level:1,ground:1,air:1},{level:6,ground:2,air:2}];
})();

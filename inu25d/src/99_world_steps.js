// Two/three-tier routes: solid ledges, one-way canopy decks, bridges and lifts.
// Crossings can replace a ground section with a nonfatal gorge and upper bridge.
(function(){'use strict';const G=window.G,T=window.THREE,PI=Math.PI,base=G.terrain,profiles=base.profiles,owned=[],traps=[];let current=null,root=null,age=0,meshMat=null;const hurts=new WeakMap();
const colors={10:['#8297ab','#404865','#ffb64d'],1:['#b6ca8d','#d8c7a7','#a98b70'],2:['#91ba99','#edb9ce','#8f9a6e'],3:['#a9bed4','#7485ad','#d6e5df'],4:['#9bc8bd','#dfd8c0','#7eabae'],5:['#c7c99e','#9a7c73','#e1cda9'],6:['#8cabb1','#647585','#d9b48e'],7:['#dfccaa','#a3c4af','#ab927d'],8:['#b5c29d','#c4a4be','#dcd3b6'],9:['#d9bb86','#b6544b','#f6d591']};
const types=['terraces','canopy','bridges','ruins','lift','garden'];
for(const r of profiles){const gaps=[...r.hills],platforms=[],features=[];r.legacyHills=[...r.hills];r.hills=r.hills.filter((h,i)=>i===0&&r.index%3===0);r.hazards=r.hazards.filter((h,i)=>(r.lap===5||r.lap===6)&&r.index%4===3&&i===0);
 for(const [j,h]of gaps.entries()){
  const span=h.b-h.a;if(span<4.8)continue;const kind=types[(r.index*5+j+Math.floor(r.index/7))%types.length],levels=span>7?3:2,step=Math.min(2.35,(span-1.4)/levels),lane=(j+r.index)%2?-.72:.32;
  for(let k=0;k<levels;k++){const x=h.a+.9+k*step,p={id:'tier-'+r.index+'-'+j+'-'+k,x,z:lane+(kind==='canopy'&&k%2?.6:0),w:Math.min(2.0,step+.15),d:2.35,baseY:.82*((kind==='bridges'||kind==='garden')&&k===2?1:k+1),y:.82*((kind==='bridges'||kind==='garden')&&k===2?1:k+1),tier:k+1,kind,solid:kind==='terraces'||kind==='ruins'||kind==='garden',lift:kind==='lift'&&k===1};platforms.push(p);}
  if(span>11)platforms.push({id:'return-'+r.index+'-'+j,x:h.b-1.3,z:lane,w:2.4,d:2.35,baseY:.82,y:.82,tier:1,kind,solid:false});
  const trapKinds=r.lap===2?['spores','pendulum','pebbles','spring']:r.lap===3||r.lap===6?['steam','piston','gust','spring']:r.lap===4||r.lap===7?['gust','pebbles','spring','pendulum']:['pebbles','spring','pendulum','spores'];
  features.push({id:'route-trap-'+r.index+'-'+j,kind:trapKinds[(r.index+j)%trapKinds.length],x:h.a+span*.70,z:lane,width:.85,phase:j*53+r.index*17});
 }
 r.platforms=platforms;r.features=features;r.layout=types[r.index%types.length];
 const d=G.stages[r.index];d.hints=d.hints.filter(h=>h.name!=='チャム'||!/(坂の上から丸太|あつあつの地面|トゲの手前)/.test(h.text));if(platforms.length)d.hints.push({at:Math.max(1,platforms[0].x-3),name:'チャム',text:'二段、三段へジャンプにゃ！ 低い道も安全に通れるよ。'});
 const lap=r.lap,mage=G.mysticFoes?.forLap?.(lap);if(mage&&d.waves.length>1){d.waves[1].foes.push([mage.mage,1]);if(d.waves[2])d.waves[2].foes.push([mage.summoner,1]);}
}
function inside(p,x,z,pad=0){return !p.off&&Math.abs(x-p.x)<p.w/2+pad&&Math.abs(z-p.z)<p.d/2+pad;}
function groundAt(x,z){return G.crossings?.groundAt(x,z,base.heightAt(x,z))??base.heightAt(x,z);}
function floorAt(x,z,y=Infinity){let floor=groundAt(x,z);if(current)for(const p of current.platforms)if((!p.sky||Number.isFinite(y))&&inside(p,x,z)&&p.y<=y+.035)floor=Math.max(floor,p.y);return floor;}
// Following a crater wall or a fresh collapse is not walking off a ledge.
// Preserve the native move and held victim while feet follow the belt.
function craterSlope(old,x,z,floor){
 if(!G.craters||(G.craters.offset(x,z)>=0&&G.craters.offset(old.x,old.z)>=0))return false;
 if(G.crossings?.pitAt(x,z)||G.crossings?.pitAt(old.x,old.z))return false;
 return old.y<=base.baseAt(old.x,old.z)+.04&&Math.abs(floor-base.heightAt(x,z))<.001;
}
function block(e,old){if(!current||e.dead&&!e.rig?.rescued)return;const radius=Math.min(.28,e.radius||.28);for(const p of current.platforms){if(!p.solid||p.off||inside(p,old.x,old.z,radius))continue;
 const dx=e.x-old.x,dz=e.z-old.z;let enter=0,exit=1,axis=null;
 for(const k of ['x','z']){const delta=k==='x'?dx:dz,half=(k==='x'?p.w:p.d)/2+radius,lo=p[k]-half,hi=p[k]+half;
  if(Math.abs(delta)<1e-9){if(old[k]<=lo||old[k]>=hi){exit=-1;break;}continue;}
  const a=(lo-old[k])/delta,b=(hi-old[k])/delta,near=Math.min(a,b),far=Math.max(a,b);if(near>=enter){enter=near;axis=k;}exit=Math.min(exit,far);
 }
 if(enter>exit||exit<0||enter>1||!axis||old.y+(e.y-old.y)*Math.max(0,enter)>=p.y-.10)continue;
 if(axis==='x'){e.x=old.x+dx*Math.max(0,enter)-Math.sign(dx)*.002;e.vx=0;}else{e.z=old.z+dz*Math.max(0,enter)-Math.sign(dz)*.002;e.vz=0;}}
}
function native(p,ctx,old){if(!current||ctx.referenceMovement)return;const r=ctx.ref.player,was=old.onGround&&Math.abs(r.z)<.2,e={x:r.x/60,z:p.z,y:ctx.floor+r.z/60,radius:p.radius,dead:p.dead};block(e,old);r.x=e.x*60;
 const refund=(e.z-p.z)*60;if(refund){for(const q of ctx.foes.values())q.y-=refund;for(const q of ctx.ref.projectiles)q.y-=refund;for(const h of ctx.ref.hazards)if(Number.isFinite(h.y))h.y-=refund;}p.z=e.z;
 const supporting=current.platforms.find(q=>q.id===p.supportSurface&&inside(q,e.x,e.z));let floor=groundAt(e.x,e.z),landing=null,worldY=ctx.floor+r.z/60;
 const descending=r.vz<=0&&worldY<=old.y+.1;
 for(const q of current.platforms)if(inside(q,e.x,e.z)&&q.y>=floor){if(was&&supporting===q){floor=q.y;landing=q;}else if(descending&&old.y>=q.y-.035&&worldY<=q.y+.045){floor=q.y;landing=q;}}
 const carry=was&&supporting&&landing===supporting;
 if(carry)r.z=(floor-ctx.floor)*60;
 else if(landing&&descending){r.z=(floor-ctx.floor)*60;r.vz=0;
  // Acquiring a support while already grounded is not a new landing. In
  // particular, never replace a live grab/throw with land and strand its victim.
  const touchdown=!old.onGround||old.y-floor>.08;
  if(r.atk?.def.kuroVault){r._kuroVaultLanded=true;}
  else if(touchdown&&['jump','idle','walk','land'].includes(r.state)&&!r.grabEnemy&&!r._kuroCarry&&!r._kuroThrow){r.state='land';r.landT=r.landMax=9;r.atk=null;r.djUsed=false;r.jAtk=0;r.jDown=false;r.jDrop=false;r.jHammer=false;r.tumble=false;}
  if(touchdown)G.bus.emit('land',{ent:p,floor,hard:old.y-floor>.22});}
 else if(was&&(Math.abs(ctx.floor-floor)<=.12||(!p.supportSurface&&craterSlope(old,e.x,e.z,floor))))r.z=(floor-ctx.floor)*60;
 else if(was&&ctx.floor>floor+.12){r.state='jump';r.atk=null;r.vz=0;r.djUsed=false;}
 ctx.surfaceFloor=floor;ctx.surfaceAdjusted=true;p.supportSurface=landing?.id||null;
}
// The native reaction integrator uses zero as the floor. Rebase each controlled
// foe around its OWN support just for that integrator, then restore world height
// before projectile/attack collision. A hero changing height cannot sink victims.
function reactionFrame(p,ctx){if(!current)return null;const saved=[];
 for(const [t,e]of ctx.foes){if(!e.controlled||e.grabbedBy||t.dead||t.removed||e.protected)continue;
  const old={x:t.x,y:t.y,z:t.z},floor=floorAt(t.x,t.z,Math.max(t.y,ctx.floor+e.z/60)+.06),offset=(floor-ctx.floor)*60;
  e.z-=offset;saved.push({t,e,old,offset});
 }
 if(!saved.length)return null;return()=>{const bounds=G.stage.bounds();for(const {t,e,old,offset}of saved){e.z+=offset;if(t.dead||t.removed||e.dead)continue;
   const v={x:e.x/60,y:ctx.floor+e.z/60,z:p.z+(e.y-ctx.lane)/60,radius:t.radius,dead:false};block(v,old);
   if(t.entered&&!t.noClamp){const x=G.U.clamp(v.x,bounds.xmin+t.radius,bounds.xmax-t.radius);if(x!==v.x&&Math.sign(e.vx)===Math.sign(v.x-x))e.vx=-e.vx*.65;v.x=x;v.z=G.U.clamp(v.z,G.cfg.ZMIN,G.cfg.ZMAX);}
   const floor=floorAt(v.x,v.z,Math.max(old.y,v.y)+.06);
   if(t.onGround&&e.vz===0&&v.y>floor&&craterSlope(old,v.x,v.z,floor))v.y=floor;
   if(v.y<floor+.005&&e.vz>=0){v.y=floor;e.vz=0;if(e.state==='air'||e.state==='pounce'){e.state='down';e.downTimer=t.def?.boss?18:46;}}
   e.x=v.x*60;e.y=ctx.lane+(v.z-p.z)*60;e.z=(v.y-ctx.floor)*60;
  }};
}
function addMesh(geo,material=meshMat,parent=root){const o=new T.Mesh(geo,material);owned.push(geo);o.castShadow=o.receiveShadow=true;parent.add(o);return o;}
function platformArt(p){const c=colors[current.lap],b=G.look.builder(),g=G.look.geo,metal=current.lap===3||current.lap===6,flora=current.lap===2||current.lap===8,top=c[0];
 const box=(col,x,y,z,w,h,d,rot)=>b.add(g.rbox(w,h,d,.07,2),col,[x,y,z],rot);
 if(p.solid){box(c[1],0,p.y*.5,0,p.w,p.y,p.d);for(let j=0;j<Math.floor(p.y/.3);j++)for(let i=0;i<3;i++)box(j%2?c[1]:c[2],(i-1)*p.w*.32+(j%2?.10:0),.15+j*.30,p.d*.50+.015,p.w*.30,.24,.065);}
 else{for(const side of [-1,1])box(c[2],side*p.w*.34,p.y*.5,0,.13,p.y,.16);box(c[1],0,p.y-.17,0,p.w,.23,p.d);}
 box(top,0,p.y-.075,0,p.w+.12,.15,p.d+.12);
 if(metal){for(const side of [-1,1])for(let i=0;i<4;i++)box(c[2],(i-1.5)*p.w*.20,p.y+.012,side*p.d*.47,p.w*.12,.025,.06);box('#b2e4dd',0,p.y-.02,p.d*.51,p.w*.66,.045,.025);}
 else if(flora){for(let j=0;j<4;j++){const a=j*PI/2;b.add(g.sphere(.14,10,6),j%2?'#f2dfc7':c[1],[Math.cos(a)*p.w*.35,p.y+.14,Math.sin(a)*p.d*.35],null,[1,.25,1]);}if(p.kind==='canopy'){for(const side of [-1,1])b.add(g.sphere(1,12,6),c[0],[side*p.w*.22,p.y+.04,0],[0,0,side*.1],[p.w*.57,.16,p.d*.52]);}}
 else{for(let i=0;i<5;i++)box(i%2?c[0]:'#d6dcba',(i-2)*p.w*.18,p.y+.012,0,p.w*.15,.02,p.d*.86);}
 if(p.kind==='bridges')for(const side of [-1,1]){box(c[2],0,p.y+.46,side*p.d*.47,p.w,.055,.045);for(const x of [-p.w*.44,p.w*.44])box(c[2],x,p.y+.26,side*p.d*.47,.065,.64,.065);}
 const group=new T.Group();group.name=p.id;root.add(group);group.position.set(p.x,0,p.z);const mesh=addMesh(b.build(),meshMat,group);G.look.outline(mesh,.012,'#777b78');p.visual=group;p.artY=p.y;
}
function trapArt(h){const b=G.look.builder(),g=G.look.geo,c=colors[current.lap],group=new T.Group();group.name=h.id;root.add(group);h.floorY=floorAt(h.x,h.z,Infinity);group.position.set(h.x,h.floorY,h.z);h.root=group;
 const box=(col,x,y,z,w,hh,d)=>b.add(g.rbox(w,hh,d,.06,2),col,[x,y,z]);
 if(h.kind==='spring'){box(c[2],0,.15,0,1.3,.30,1.3);b.add(g.torus(.38,.070,7,24),'#d5c3a8',[0,.46,0],[PI/2,0,0]);b.add(g.sphere(.72,16,10),'#b7d79d',[0,.65,0],null,[1,.28,1]);}
 else if(h.kind==='spores'){b.add(g.cylinder(.18,.24,.7,12),'#e9dcc9',[0,.35,0]);b.add(g.sphere(.73,18,10),'#ccadca',[0,.77,0],null,[1,.48,1]);for(let i=0;i<6;i++){const a=i*PI/3;b.add(g.sphere(.10,9,6),'#fff0d2',[Math.cos(a)*.48,.90,Math.sin(a)*.48],null,[1,.35,1]);}}
 else if(h.kind==='steam'||h.kind==='piston'){box('#86969c',0,.12,0,1.5,.24,1.65);for(let i=0;i<5;i++)box('#4e6d7b',(i-2)*.23,.25,0,.10,.035,1.15);}
 else if(h.kind==='pendulum'){for(const side of [-1,1]){box(c[2],0,2.1,side*1.5,.22,4.2,.22);box(c[1],0,.25,side*1.5,.55,.50,.55);}box(c[1],0,4.13,0,.26,.22,3.25);for(let i=0;i<5;i++)box('#edc88c',0,4.12,(i-2)*.50,.28,.08,.16);}
 else{for(const side of [-1,1])box(c[2],side*.38,.30,0,.08,.60,.08);box(c[1],0,.48,0,.82,.35,.10);}
 const o=addMesh(b.build(),meshMat,group);G.look.outline(o,.012,'#777b78');const warningMat=new T.MeshBasicMaterial({color:'#f4d88c',transparent:true,opacity:0,depthWrite:false,side:T.DoubleSide}),warning=new T.Mesh(new T.RingGeometry(.36,.49,28),warningMat);owned.push(warning.geometry,warningMat);warning.rotation.x=-PI/2;warning.position.y=.20;group.add(warning);h.warning=warning;
 const movingMat=new T.MeshStandardMaterial({color:h.kind==='spores'?'#d9b5d9':h.kind==='pendulum'?'#d8a88c':'#bad7d6',roughness:.72,transparent:true,opacity:0});owned.push(movingMat);
 let movingGeo;if(h.kind==='pendulum'){const b=G.look.builder();b.add(g.sphere(.74,22,16),'#dab99a');for(let i=0;i<10;i++){const a=i*PI/5;b.add(g.sphere(.13,10,7),'#a4b9b9',[Math.cos(a)*.68,Math.sin(a)*.68,0],null,[.8,.8,1.4]);}for(const s of [-1,1])b.add(g.torus(.52,.045,8,28),'#edcf9e',[0,0,s*.50]);movingGeo=b.build();movingMat.vertexColors=true;}
 const moving=addMesh(movingGeo||(h.kind==='piston'?new T.CylinderGeometry(.60,.65,.55,20):h.kind==='pebbles'?new T.IcosahedronGeometry(.62,1):new T.SphereGeometry(.68,18,12)),movingMat,group);h.moving=moving;
 if(h.kind==='pendulum'){const ropeMat=new T.MeshStandardMaterial({color:'#a99583',roughness:.9});owned.push(ropeMat);h.rope=addMesh(new T.CylinderGeometry(.045,.045,1,9),ropeMat,group);}
 if(h.kind==='steam'||h.kind==='spores'||h.kind==='gust'){h.puffs=[];for(let i=0;i<3;i++){const puff=addMesh(new T.TorusGeometry(.22,.045,6,18),movingMat,group);puff.rotation.x=PI/2;h.puffs.push(puff);}}
}
function clear(){root?.removeFromParent();for(const o of new Set(owned))o.dispose?.();owned.length=0;traps.length=0;root=current=null;meshMat=null;for(const e of G.world.ents){e.supportSurface=null;if(e._publishedCtx){e._publishedCtx.surfaceFloor=null;e._publishedCtx.surfaceAdjusted=false;}}}
function load(){clear();if(!base.active)return;current=base.current;root=new T.Group();root.name='multi-tier-adventure';G.scene.add(root);meshMat=new T.MeshStandardMaterial({vertexColors:true,roughness:.86});owned.push(meshMat);for(const p of current.platforms){p.y=p.baseY;p.off=false;if(!p.crossing&&!p.landform&&!p.sky)platformArt(p);}for(const h of current.features){trapArt(h);traps.push(h);}}
function actors(){return [...(G.coop?.enabled?G.coop.players:[G.player]),...(G.companions?.ents||[])].filter(p=>p&&!p.dead&&!p.removed);}
function touch(h,p,damage){let table=hurts.get(p);if(!table){table=new Map();hurts.set(p,table);}if((table.get(h.id)||0)>age||p.inv>0)return;const hard=['pendulum','piston','pebbles'].includes(h.kind),before=p.hp,dir=h.kind==='pendulum'?Math.sign(Math.cos(age*.035+h.phase))||1:p.x>=h.x?1:-1;
 const accepted=G.combat.damage(p,damage,{terrain:true,trapImpact:hard,unblockable:true,power:hard?3:1,kind:h.kind==='steam'?'fire':'blunt',dir});if(accepted){table.set(h.id,age+110);p.inv=Math.max(p.inv,hard?90:65);const r=G.published.native(p)?.player;if(r)r.invuln=Math.max(r.invuln,hard?90:65);if(p.hp<before&&hard){G.fx?.burst?.('shock',p.x,p.y+.6,p.z,{count:8,scale:1.3,color:'#ffe5af'});G.cam?.shake?.(4,18);G.audio?.sfx?.('earthSlam',{vol:.50});G.bus.emit('trapImpact',{ent:p,trap:h.kind,dir});}}}
function tick(){if(!current||G.paused||G.hitStop>0||G.story?.blocked||G.game.cutinT>0||G.scenes.play?.cleared)return;age++;
 for(const p of current.platforms)if(p.lift){p.y=p.baseY+Math.sin(age*PI/150)*.40;p.visual.position.y=p.y-p.artY;}
 for(const h of traps){
  if(G.craters?.offset(h.x,h.z)<0)h.root.position.y=h.floorY=floorAt(h.x,h.z,Infinity);
  const t=(age+h.phase)%210,warning=t>=104&&t<146,active=t>=146&&t<172;h.warning.material.opacity=warning?.28+.22*Math.sin(t*.5):active?.15:0;h.warning.scale.setScalar(1+(warning?(t-104)/84:0));h.moving.material.opacity=0;for(const puff of h.puffs||[])puff.visible=false;
  if(h.kind==='pendulum'){const angle=Math.sin(age*.035+h.phase)*.70;h.moving.material.opacity=1;h.moving.position.set(Math.sin(angle)*3.25,4.08-Math.cos(angle)*3.25,0);const a=new T.Vector3(0,4.08,0),d=h.moving.position.clone().sub(a);h.rope.position.copy(a.addScaledVector(d,.5));h.rope.scale.y=d.length();h.rope.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),d.normalize());h.warning.position.x=h.moving.position.x;h.warning.scale.setScalar(1.7);h.warning.material.opacity=.20+.22*Math.abs(Math.cos(age*.035+h.phase));}
  else if(active&&h.kind!=='spring'){h.moving.material.opacity=h.kind==='gust'?.40:.92;h.moving.position.set(0,h.kind==='pebbles'?5.2-(t-146)*.20:h.kind==='piston'?.38+Math.sin((t-146)/26*PI)*1.40:.90,0);h.moving.scale.set(h.kind==='gust'?2.3:1,h.kind==='steam'?2.8:1,h.kind==='spores'?1.8:1);for(const [i,puff]of (h.puffs||[]).entries()){const k=((t-146)/26+i/3)%1;puff.visible=true;puff.position.set(Math.sin(t*.10+i)*.15,.35+k*2.3,0);puff.scale.setScalar(.70+k*2.3);}}
  for(const p of actors()){const near=Math.abs(p.x-h.x)<(h.kind==='pendulum'?3.0:.85)+p.radius*.3&&Math.abs(p.z-h.z)<.9,feet=p.y-h.floorY;if(!near)continue;
   if(h.kind==='spring'&&feet<.25&&(h.nextSpring||0)<=age){const r=G.published.native(p)?.player;if(r){r.state='jump';r.atk=null;r.z=Math.max(4,r.z);r.vz=18;r.djUsed=false;p.onGround=false;h.nextSpring=age+40;G.bus.emit('jump',{ent:p,double:false});}}
   else if(h.kind==='gust'&&active&&feet<1.1){const r=G.published.native(p)?.player;if(r)r.x+=Math.sin(h.phase)*1.3;}
   else if(h.kind==='pendulum'&&Math.abs(p.x-h.x-h.moving.position.x)<.74+p.radius*.6&&feet<h.moving.position.y+.70&&feet+p.height>h.moving.position.y-.70)touch(h,p,8);
   else if(active&&h.kind!=='spring'&&feet<(h.kind==='pebbles'?h.moving.position.y+.62:h.kind==='piston'?h.moving.position.y+.30:1.8)&& (h.kind!=='pebbles'&&h.kind!=='piston'||feet+p.height>h.moving.position.y-(h.kind==='pebbles'?.62:.30)))touch(h,p,h.kind==='spores'?4:8);
  }
 }
}
const oldLoad=G.stage.load,oldUnload=G.stage.unload,oldTick=G.stage.tick;G.stage.load=function(...a){const out=oldLoad.apply(this,a);load();return out;};G.stage.unload=function(){clear();return oldUnload.call(this);};G.stage.tick=function(){oldTick.call(this);tick();};
const shouldJump=base.shouldJump;base.shouldJump=function(p){return shouldJump(p)||!!current&&current.platforms.some(q=>q.solid&&q.y>p.y+.18&&(q.x-p.x)*p.face>0&&(q.x-p.x)*p.face<q.w/2+1.35&&Math.abs(q.z-p.z)<q.d/2+.2);};
const foeTick=G.foes.tick;G.foes.tick=function(e){const out=foeTick.call(this,e);if(current&&!e.dead&&e.onGround&&!e.atk&&!e.pending&&base.shouldJump(e)){e.vy=.19;e.onGround=false;}return out;};
G.bus.on('scene',d=>{if(d.name!=='play')clear();});G.platforms={floorAt,craterSlope,block,native,reactionFrame,load,clear,tick,get current(){return current;},profiles};
})();

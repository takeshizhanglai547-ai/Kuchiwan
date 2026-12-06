// Two/three-tier routes: solid ledges, one-way canopy decks, bridges and lifts.
// Crossings can replace a ground section with a nonfatal gorge and upper bridge.
(function(){'use strict';const G=window.G,T=window.THREE,PI=Math.PI,base=G.terrain,profiles=base.profiles,owned=[],traps=[];let current=null,root=null,age=0,meshMat=null;const hurts=new WeakMap();
const colors={1:['#b6ca8d','#d8c7a7','#a98b70'],2:['#91ba99','#edb9ce','#8f9a6e'],3:['#a9bed4','#7485ad','#d6e5df'],4:['#9bc8bd','#dfd8c0','#7eabae'],5:['#c7c99e','#9a7c73','#e1cda9'],6:['#8cabb1','#647585','#d9b48e'],7:['#dfccaa','#a3c4af','#ab927d'],8:['#b5c29d','#c4a4be','#dcd3b6']};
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
function floorAt(x,z,y=Infinity){let floor=groundAt(x,z);if(current)for(const p of current.platforms)if(inside(p,x,z)&&p.y<=y+.035)floor=Math.max(floor,p.y);return floor;}
function block(e,old){if(!current||e.dead)return;const radius=Math.min(.28,e.radius||.28);for(const p of current.platforms){if(!p.solid||p.off||old.y>=p.y-.10||!inside(p,e.x,e.z,radius)||inside(p,old.x,old.z,radius))continue;
 if(Math.abs(old.x-p.x)>=p.w/2+radius){e.x=old.x;e.vx=0;}else{e.z=old.z;e.vz=0;}}
}
function native(p,ctx,old){if(!current||ctx.referenceMovement)return;const r=ctx.ref.player,was=old.onGround&&Math.abs(r.z)<.2,e={x:r.x/60,z:p.z,y:ctx.floor+r.z/60,radius:p.radius,dead:p.dead};block(e,old);r.x=e.x*60;p.z=e.z;
 const supporting=current.platforms.find(q=>q.id===p.supportSurface&&inside(q,e.x,e.z));let floor=groundAt(e.x,e.z),landing=null,worldY=ctx.floor+r.z/60;
 const descending=r.vz<=0&&worldY<=old.y+.1;
 for(const q of current.platforms)if(inside(q,e.x,e.z)&&q.y>=floor){if(was&&supporting===q){floor=q.y;landing=q;}else if(descending&&old.y>=q.y-.035&&worldY<=q.y+.045){floor=q.y;landing=q;}}
 const carry=was&&supporting&&landing===supporting;
 if(carry)r.z=(floor-ctx.floor)*60;
 else if(landing&&descending){r.z=(floor-ctx.floor)*60;r.vz=0;if(r.atk?.def.kuroVault){r._kuroVaultLanded=true;}else{r.state='land';r.landT=r.landMax=9;r.atk=null;}r.djUsed=false;r.jAtk=0;r.jDown=false;r.jDrop=false;r.jHammer=false;r.tumble=false;G.bus.emit('land',{ent:p,hard:old.y-floor>.8});}
 else if(was&&ctx.floor>floor+.12){r.state='jump';r.atk=null;r.vz=0;r.djUsed=false;}
 ctx.surfaceFloor=floor;ctx.surfaceAdjusted=true;p.supportSurface=landing?.id||null;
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
function trapArt(h){const b=G.look.builder(),g=G.look.geo,c=colors[current.lap],group=new T.Group();group.name=h.id;root.add(group);group.position.set(h.x,base.heightAt(h.x,h.z),h.z);h.root=group;
 const box=(col,x,y,z,w,hh,d)=>b.add(g.rbox(w,hh,d,.06,2),col,[x,y,z]);
 if(h.kind==='spring'){box(c[2],0,.12,0,1.0,.24,1);b.add(g.torus(.26,.055,6,20),'#d5c3a8',[0,.40,0],[PI/2,0,0]);b.add(g.sphere(.55,14,8),'#b7d79d',[0,.58,0],null,[1,.28,1]);}
 else if(h.kind==='spores'){b.add(g.cylinder(.12,.18,.5,10),'#e9dcc9',[0,.25,0]);b.add(g.sphere(.43,14,8),'#ccadca',[0,.53,0],null,[1,.45,1]);}
 else if(h.kind==='steam'||h.kind==='piston'){box('#86969c',0,.08,0,.95,.16,1.05);for(let i=0;i<4;i++)box('#4e6d7b',(i-1.5)*.17,.18,0,.06,.025,.72);}
 else if(h.kind==='pendulum'){for(const side of [-1,1])box(c[2],0,1.65,side*.8,.10,3.3,.10);box(c[1],0,3.27,0,.12,.12,1.8);}
 else{for(const side of [-1,1])box(c[2],side*.38,.30,0,.08,.60,.08);box(c[1],0,.48,0,.82,.35,.10);}
 const o=addMesh(b.build(),meshMat,group);G.look.outline(o,.012,'#777b78');const warningMat=new T.MeshBasicMaterial({color:'#f4d88c',transparent:true,opacity:0,depthWrite:false,side:T.DoubleSide}),warning=new T.Mesh(new T.RingGeometry(.36,.49,28),warningMat);owned.push(warning.geometry,warningMat);warning.rotation.x=-PI/2;warning.position.y=.20;group.add(warning);h.warning=warning;
 const movingMat=new T.MeshStandardMaterial({color:h.kind==='spores'?'#d9b5d9':h.kind==='pendulum'?'#dcb3a0':'#bad7d6',roughness:.85,transparent:true,opacity:0});owned.push(movingMat);const moving=addMesh(h.kind==='piston'?new T.CylinderGeometry(.37,.42,.30,16):h.kind==='pebbles'?new T.IcosahedronGeometry(.24,0):new T.SphereGeometry(.35,14,9),movingMat,group);h.moving=moving;
 if(h.kind==='pendulum'){const ropeMat=new T.MeshStandardMaterial({color:'#a99583',roughness:.9});owned.push(ropeMat);h.rope=addMesh(new T.CylinderGeometry(.023,.023,1,6),ropeMat,group);}
 if(h.kind==='steam'||h.kind==='spores'||h.kind==='gust'){h.puffs=[];for(let i=0;i<3;i++){const puff=addMesh(new T.TorusGeometry(.22,.045,6,18),movingMat,group);puff.rotation.x=PI/2;h.puffs.push(puff);}}
}
function clear(){root?.removeFromParent();for(const o of new Set(owned))o.dispose?.();owned.length=0;traps.length=0;root=current=null;meshMat=null;for(const e of G.world.ents){e.supportSurface=null;if(e._publishedCtx){e._publishedCtx.surfaceFloor=null;e._publishedCtx.surfaceAdjusted=false;}}}
function load(){clear();if(!base.active)return;current=base.current;root=new T.Group();root.name='multi-tier-adventure';G.scene.add(root);meshMat=new T.MeshStandardMaterial({vertexColors:true,roughness:.86});owned.push(meshMat);for(const p of current.platforms){p.y=p.baseY;p.off=false;if(!p.crossing)platformArt(p);}for(const h of current.features){trapArt(h);traps.push(h);}}
function actors(){return [...(G.coop?.enabled?G.coop.players:[G.player]),...(G.companions?.ents||[])].filter(p=>p&&!p.dead&&!p.removed);}
function touch(h,p,damage){let table=hurts.get(p);if(!table){table=new Map();hurts.set(p,table);}if((table.get(h.id)||0)>age||p.inv>0)return;const accepted=G.combat.damage(p,damage,{terrain:true,unblockable:true,power:1,kind:h.kind==='steam'?'fire':'blunt',dir:p.x>=h.x?1:-1});if(accepted){table.set(h.id,age+100);p.inv=Math.max(p.inv,65);const r=G.published.native(p)?.player;if(r)r.invuln=Math.max(r.invuln,65);}}
function tick(){if(!current||G.paused||G.hitStop>0||G.story?.blocked||G.game.cutinT>0||G.scenes.play?.cleared)return;age++;
 for(const p of current.platforms)if(p.lift){p.y=p.baseY+Math.sin(age*PI/150)*.40;p.visual.position.y=p.y-p.artY;}
 for(const h of traps){const t=(age+h.phase)%210,warning=t>=104&&t<146,active=t>=146&&t<172;h.warning.material.opacity=warning?.28+.22*Math.sin(t*.5):active?.15:0;h.warning.scale.setScalar(1+(warning?(t-104)/84:0));h.moving.material.opacity=0;for(const puff of h.puffs||[])puff.visible=false;
  if(h.kind==='pendulum'){h.moving.material.opacity=1;h.moving.position.set(Math.sin(age*.035+h.phase)*1.05,2.0-Math.abs(Math.sin(age*.035+h.phase))*1.25,0);const a=new T.Vector3(0,3.22,0),d=h.moving.position.clone().sub(a);h.rope.position.copy(a.addScaledVector(d,.5));h.rope.scale.y=d.length();h.rope.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),d.normalize());}
  else if(active&&h.kind!=='spring'){h.moving.material.opacity=h.kind==='gust'?.28:.62;h.moving.position.set(0,h.kind==='pebbles'?3.8-(t-146)*.16:h.kind==='piston'?.22+Math.sin((t-146)/26*PI)*.90:.55,0);h.moving.scale.set(h.kind==='gust'?2.0:1,h.kind==='steam'?2.2:1,h.kind==='spores'?1.7:1);for(const [i,puff]of (h.puffs||[]).entries()){const k=((t-146)/26+i/3)%1;puff.visible=true;puff.position.set(Math.sin(t*.10+i)*.10,.25+k*1.5,0);puff.scale.setScalar(.45+k*1.7);}}
  for(const p of actors()){const near=Math.abs(p.x-h.x)<(h.kind==='pendulum'?1.60:.52)+p.radius*.3&&Math.abs(p.z-h.z)<.63,feet=p.y-base.heightAt(p.x,p.z);if(!near)continue;
   if(h.kind==='spring'&&feet<.25&&(h.nextSpring||0)<=age){const r=G.published.native(p)?.player;if(r){r.state='jump';r.atk=null;r.z=Math.max(4,r.z);r.vz=18;r.djUsed=false;p.onGround=false;h.nextSpring=age+40;G.bus.emit('jump',{ent:p,double:false});}}
   else if(h.kind==='gust'&&active&&feet<1.1){const r=G.published.native(p)?.player;if(r)r.x+=Math.sin(h.phase)*1.3;}
   else if(h.kind==='pendulum'&&h.moving.position.y<1.25&&Math.abs(p.x-h.x-h.moving.position.x)<.52&&feet<.85)touch(h,p,5);
   else if(active&&h.kind!=='spring'&&feet<(h.kind==='pebbles'?.7:1.0)&& (h.kind!=='pebbles'||t>=165))touch(h,p,h.kind==='spores'?4:6);
  }
 }
}
const oldLoad=G.stage.load,oldUnload=G.stage.unload,oldTick=G.stage.tick;G.stage.load=function(...a){const out=oldLoad.apply(this,a);load();return out;};G.stage.unload=function(){clear();return oldUnload.call(this);};G.stage.tick=function(){oldTick.call(this);tick();};
const shouldJump=base.shouldJump;base.shouldJump=function(p){return shouldJump(p)||!!current&&current.platforms.some(q=>q.solid&&q.y>p.y+.18&&(q.x-p.x)*p.face>0&&(q.x-p.x)*p.face<q.w/2+1.35&&Math.abs(q.z-p.z)<q.d/2+.2);};
const foeTick=G.foes.tick;G.foes.tick=function(e){const out=foeTick.call(this,e);if(current&&!e.dead&&e.onGround&&!e.atk&&!e.pending&&base.shouldJump(e)){e.vy=.19;e.onGround=false;}return out;};
G.bus.on('scene',d=>{if(d.name!=='play')clear();});G.platforms={floorAt,block,native,load,clear,tick,get current(){return current;},profiles};
})();

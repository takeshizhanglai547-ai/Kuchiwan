// Hand-painted eighth journey, live boss arrivals, and silhouette-changing forms.
(function(){'use strict';const G=window.G,T=window.THREE,PI=Math.PI;
const map='@@STORY_ASSET:snail-island-map-v1.png@@',story='@@STORY_ASSET:snail-island-story-v1.png@@';
const crop=(n,label)=>'<svg xmlns="http://www.w3.org/2000/svg" viewBox="'+[(n%3)*512+4,Math.floor(n/3)*512+4,504,504].join(' ')+'" role="img" aria-label="'+label+'"><image href="'+story+'" width="1536" height="1024"/></svg>';
G.mapArt[8]=map;G.mapPins||={};G.mapPins[8]=[[14,74],[30,33],[48,65],[69,28],[86,58]];
const comic=G.storyComic,passage=G.storybook.passage;
G.storyComic={...comic,environment(index,id,clear){const s=G.stages[index];return s?.lap===8?crop(clear?Math.min(5,s.chapter):s.chapter-1,s.name):comic.environment(index,id,clear);},
 vignette(hero,clear,index){const s=G.stages[index];return s?.lap===8?crop(clear?Math.min(5,s.chapter):s.chapter-1,s.name):comic.vignette(hero,clear,index);}};
G.storybook.passage=(index,clear)=>{const s=G.stages[index];return s?.lap===8?{svg:G.storyComic.environment(index,'route',clear),caption:clear?s.name+' → '+(G.stages[index+1]?.name||'兄弟とみんなの帰る浜辺'):s.name+'へ、紫の糸を追って'}:passage(index,clear);};
const arrivals=new Set();let card=null;
function removeCard(){card?.remove();card=null;}
function entrance(b){
 if(!b?.rig?.root||b._arrival)return;
 const index=G.game?.stageIndex,row=G.chapterDialogues?.at(index),script=row?{...row,reply:G.story?.heroes[G.game?.heroId]?.start[index]||row.reply}:row;
 b._arrival={age:0,scale:b.rig.root.scale.clone(),y:b.y,gravity:b.gravScale,intangible:b.intangible,inv:b.inv,script};
 b.intangible=true;b.inv=180;b.gravScale=0;b.vx=b.vz=b.vy=0;b.entered=true;G.setState(b,'bossArrival');G.setAnim(b,'roar',90);arrivals.add(b);
 // The illustrated arrival card already names the storyteller. Give the proverb its own turn.
 if(!b.def.taleShape&&G.ui?.banner)G.ui.banner(b.def.entranceTitle||b.def.name,b.def.title||'運命の強敵、登場！',110);
 if(document.body){removeCard();card=document.createElement('aside');card.className='inu-boss-arrival';card.setAttribute('aria-label',b.def.name+'の登場');
  const name=document.createElement('strong');name.textContent=b.def.name;card.append(name);
  const text=document.createElement('p');text.textContent=script?.boss||b.def.introLine||'ここから先は、通さないワン！';card.append(text);
  try{const portrait=G.bossPortrait?.(b,{size:160});if(portrait){const img=document.createElement('img');img.src=portrait;img.alt=b.def.name;card.prepend(img);}}catch(err){G.logError('arrival.portrait',err);}
  document.body.append(card);
 }
 G.fx?.burst?.('windRibbon',b.x,b.y+.8,b.z,{color:b.def.frenzyColor||'#dbb0e9',scale:2.1});
 G.bus.emit('bossEntranceStart',{boss:b,stage:G.game?.stageIndex});
}
const foeTick=G.foes.tick;G.foes.tick=function(b){const a=b._arrival;
 if(a&&!b.dead){a.age++;b.vx=b.vz=b.vy=0;b.inv=180;b.intangible=true;
  b.rig.root.scale.copy(a.scale).multiplyScalar(.70+.30*Math.min(1,a.age/30));
  b.y=Math.max(0,a.y)+Math.max(0,1-a.age/32)*(b.def.snailShape==='dogbird'?2.2:.45);
  if(a.age===(b.def.taleShape?90:16))G.foes.h.say(b,a.script?.boss||b.def.introLine||'この場所を、渡しはしない！');
  if(a.age===48&&!b.def.taleShape&&G.player)G.fx?.text?.(a.script?.reply||b.def.heroEntranceReply||'その先で待つ仲間を、必ず助ける！',G.player.x,G.player.y+1.6,G.player.z,'say',{life:125});
  if(a.age===65)G.fx?.burst?.('shock',b.x,.12,b.z,{color:b.def.frenzyColor||'#d5b6e4',scale:2});
  if(a.age>=90){b.rig.root.scale.copy(a.scale);b.y=a.y;b.gravScale=a.gravity;b.intangible=a.intangible;b.inv=a.inv;b.cool=22;G.setState(b,'idle');G.setAnim(b,'idle');delete b._arrival;arrivals.delete(b);removeCard();G.bus.emit('bossEntranceReady',{boss:b});}
  return;
 }return foeTick.call(this,b);};
G.bus.on('bossIntro',({boss})=>entrance(boss));G.bus.on('scene',()=>{removeCard();arrivals.clear();});
const css=document.createElement('style');css.textContent='.inu-boss-arrival{position:fixed;z-index:48;top:22%;right:4%;width:min(72vw,420px);box-sizing:border-box;min-height:105px;padding:16px 18px;border:3px solid #b087ab;border-radius:22px 5px 22px 5px;background:#fff8ecef;box-shadow:5px 6px 0 #70557488;color:#543c58;pointer-events:none;font:700 15px/1.6 system-ui;animation:boss-arrive .4s ease-out}.inu-boss-arrival img{width:92px;height:92px;object-fit:contain;float:left;margin-right:10px}.inu-boss-arrival strong{font-size:20px;display:block}.inu-boss-arrival p{margin:6px 0 0}@keyframes boss-arrive{from{opacity:0;transform:translateX(35px) rotate(4deg)}to{opacity:1;transform:none}}@media(max-height:480px){.inu-boss-arrival{top:24%;width:340px;min-height:76px;padding:10px;font-size:13px}.inu-boss-arrival img{width:68px;height:68px}.inu-boss-arrival strong{font-size:17px}}';document.head.append(css);
function styleOf(e){return e.def.taleShape||e.def.snailShape||e.def.frenzyStyle||({garm:'beast',shark:'sea',ghost:'ghost',cerbe:'beast',slime:'slime',dragon:'dragon',kuroinu:'war',emperor:'emperor'})[e.type]||'beast';}
function levelOf(e){return e.phaseLevel||((e.form||1)>=3?3:e.phase||e._frenzyForm||(e.form||1)>1?2:1);}
function sculpt(e,rig){
 const level=levelOf(e);if(level<2||!rig?.root||e._frenzyShift)return null;
 if(rig.formSculpt?.level===level)return rig.formSculpt;
 const previous=rig.formSculpt;if(previous){for(const b of previous.root.userData.browRoots||[])b.removeFromParent();previous.root.removeFromParent();for(const g of previous.geometries)g.dispose();for(const m of previous.materials)m.dispose();}
 const style=styleOf(e),h=(style==='shinru'?rig.height:e.height||2.6)/(rig.root.scale.y||1),root=new T.Group(),geometries=[],materials=[],parts=[];root.name='evolved-form-'+style+'-'+level;rig.root.add(root);
 const color=e.def.frenzyColor||'#d9acd6',skin=new T.MeshStandardMaterial({color:style==='shinru'?'#fffaff':color,roughness:.53,metalness:.12}),ink=new T.MeshStandardMaterial({color:'#5b406d',roughness:.64});materials.push(skin,ink);
 const sphere=new T.SphereGeometry(1,14,10),cone=new T.ConeGeometry(1,1,7),box=new T.BoxGeometry(1,1,1);geometries.push(sphere,cone,box);
 const add=(name,geo,mat,x,y,z,s,rot)=>{const m=new T.Mesh(geo,mat);m.name=name;m.position.set(x,y,z);m.scale.set(...s);if(rot)m.rotation.set(...rot);root.add(m);parts.push(m);return m;};
 if(e.def.taleShape){
  const gold=new T.MeshStandardMaterial({color:'#ffce6e',roughness:.55,metalness:.15});materials.push(gold);
  function halo(name,r,t,mat,y=.68,arc=PI*2){
   const g=new T.TorusGeometry(r*h,t*h,6,36,arc);geometries.push(g);
   return add(name,g,mat,-h*.30,y*h,0,[1,1,1],[0,PI/2,0]);
  }
  if(style==='peachOni'){
   for(const d of [-1,1]){
    add('peach-banner',sphere,skin,-h*.23,.70*h,d*.245*h,[.09*h,.33*h,.20*h],[d*.51,0,.28]);
    add('peach-leaf',sphere,gold,-h*.23,.97*h,d*.24*h,[.04*h,.15*h,.075*h],[d*.79,0,.3]);
   }
  }else if(style==='cedarBear'){
   for(const d of [-1,1]){
    add('sumo-shoulder',sphere,gold,.01*h,.405*h,.26*h*d,[.135*h,.096*h,.116*h]);
    for(let j=0;j<3;j++)add('ceremonial-tassel',box,j===1?skin:gold,-.195*h,(.29+j*.065)*h,d*h*(.34+j*.059),[.13*h,.045*h,.22*h],[d*.42,0,0]);
   }
  }else if(style==='reefTurtle'){
   halo('pearl-arch',.43,.02,gold,.56);
   for(let j=0;j<13;j++){
    const a=(j/12-.5)*PI*1.26;add('pearl',sphere,skin,-h*.29,h*(.56+.43*Math.cos(a)),h*.43*Math.sin(a),[.044*h,.044*h,.044*h]);
   }
  }else if(style==='moonHare'){
   halo('waxing-moon',.458,.044,gold,.61,PI*1.25).rotation.x=-PI*.63;
   for(const d of [-1,1])add('moon-sash',sphere,skin,-.28*h,.41*h,.33*h*d,[.31*h,.04*h,.095*h],[.1,d*.58,-.31]);
  }else{
   const n=level===3?10:5;
   for(let j=0;j<n;j++){
    const a=2*PI*j/n,r=level===3&&j%2?.455:.355;
    add('bloom',sphere,level===3&&j%2?gold:skin,-h*.29,h*(.62+Math.cos(a)*r),h*Math.sin(a)*r,[h*.052,h*.224,h*.108],[a,0,0]);
   }
  }
 }
 const mane=['beast','dragon','pangolin','shinru','emperor'].includes(style);
 if(mane){const twin=style==='shinru',count=twin?13:11;for(let i=0;i<count;i++){const a=(i/(count-1)-.5)*PI*(twin?.70:1.1);add('awakened-mane-'+i,cone,skin,h*(twin?-.08+(i%2)*.04:-.05),h*(twin?.88+Math.cos(a)*.10:.72+Math.cos(a)*.20),Math.sin(a)*h*(twin?.23:.28),[h*.058,h*(level===3?.40:.25)*(twin?.65+Math.cos(a)*.35:1),h*.066],[twin?-a*.5:-a,0,twin?-.22+(i%3)*.11:-.35]);}}
 if(['bug','dogbird','dragon','ghost','bitter','island'].includes(style))for(const s of [-1,1])for(let j=0;j<3;j++)add('expanded-wing-'+s+'-'+j,sphere,skin,-h*.14,h*(.46+j*.10),s*h*(.35+j*.13),[h*.25,h*.052,h*(.34+level*.05)],[s*.35,0,-.28]);
 if(['sea','slime'].includes(style))for(let i=0;i<7;i++)add('coral-fin-'+i,cone,skin,-h*.10,h*(.77+i%2*.1),(i-3)*h*.10,[h*.074,h*.36,h*.10],[0,0,-.2]);
 if(style==='space'||style==='mecha')for(const s of [-1,1]){add('orbit-cannon-'+s,box,skin,-h*.12,h*.57,s*h*.46,[h*.39,h*.18,h*.20]);add('cannon-bore-'+s,cone,ink,h*.13,h*.57,s*h*.46,[h*.08,h*.26,h*.08],[0,0,-PI/2]);add('flight-panel-'+s,box,skin,-h*.33,h*.64,s*h*.34,[h*.12,h*.43,h*.36],[s*.4,0,.25]);}
 if(style==='war'||style==='emperor')for(const s of [-1,1]){add('war-banner-'+s,box,skin,-h*.25,h*.82,s*h*.35,[h*.04,h*.52,h*.25],[0,0,-.12]);add('new-shoulder-'+s,sphere,ink,0,h*.54,s*h*.36,[h*.20,h*.14,h*.24]);add('war-gauntlet-'+s,sphere,skin,h*.18,h*.39,s*h*.32,[h*.15,h*.20,h*.16]);}
 if(style==='snail'||style==='army'||style==='pangolin')for(let i=0;i<10;i++){const a=i*PI/5;add('shell-crown-'+i,cone,skin,-h*.18+Math.cos(a)*h*.26,h*.55+Math.sin(a)*h*.29,h*.32,[h*.075,h*(level===3?.35:.22),h*.09],[0,0,a-PI/2]);}
 if(style==='shinru'||level===3&&!e.def.taleShape)for(const s of [-1,1]){add('force-armour-'+s,sphere,ink,h*.04,h*(style==='shinru'?.30:.46),s*h*.28,[h*.10,h*.12,h*.14]);add('white-force-blade-'+s,cone,skin,h*.20,h*.33,s*h*.36,[h*.065,h*.38,h*.075],[0,0,-.8]);}
 if(parts.length===0)for(const s of [-1,1])add('royal-crest-'+s,cone,skin,0,h*.88,s*h*.20,[h*.09,h*.38,h*.09],[s*.35,0,0]);
 const browRoots=root.userData.browRoots=[];
 function brows(parent,x,y,z,width){const group=new T.Group();group.name='sharp-form-eyes';parent.add(group);for(const s of [-1,1]){const b=new T.Mesh(box,ink);b.position.set(x,y,s*z);b.scale.set(.045,.04,width);b.rotation.x=s*.43;group.add(b);}browRoots.push(group);}
 if(rig.kit?.fsets?.length){for(const set of rig.kit.fsets){const m=set.N;if(!m)continue;m.geometry.computeBoundingBox();const b=m.geometry.boundingBox,size=b.getSize(new T.Vector3());brows(m.parent,b.max.x+.012,b.max.y-size.y*.12,size.z*.29,size.z*.28);}}
 else if(!e.def.taleShape){const head=rig.n?.head||rig.root.getObjectByName('head')||rig.root.getObjectByName('face1');if(head)brows(head,.37,.105,.145,.16);}
 if(e.def.bitterHero==='621'){const seen=new Set();rig.root.traverse(o=>{const m=o.material;if(m?.color&&!seen.has(m)&&m.color.r>m.color.g*1.4&&m.color.r>.35){seen.add(m);m.color.lerp(new T.Color('#7c397f'),.35);}});}
 const data=rig.formSculpt={root,level,style,geometries,materials,parts,distinctParts:parts.length};
 if(!rig._formWrapped){rig._formWrapped=true;const update=rig.update.bind(rig),dispose=rig.dispose?.bind(rig);rig.update=(actor,dt)=>{update(actor,dt);const d=rig.formSculpt;if(d){d.root.rotation.y=rig.n?.yaw?.rotation.y??rig.kit?.body?.rotation.y??(actor.face<0?PI:0);if(d.style==='shinru')d.root.scale.x=rig.n.mir.scale.x<0?-1:1;const calm=actor.dead||actor.flashT>0;d.root.visible=!actor.dead;for(const brows of d.root.userData.browRoots||[])brows.visible=!calm;
   if(!calm)rig.root.traverse(o=>{if(o.name==='idle')o.visible=false;if(o.name==='focus')o.visible=true;});}};
  rig.dispose=()=>{const d=rig.formSculpt;if(d){for(const b of d.root.userData.browRoots||[])b.removeFromParent();d.root.removeFromParent();for(const g of d.geometries)g.dispose();for(const m of d.materials)m.dispose();rig.formSculpt=null;}dispose?.();};}
 return data;
}
G.bossPhaseVisual=(e,rig=e?.rig)=>sculpt(e,rig);
G.bus.on('bossFrenzyReady',({boss})=>sculpt(boss,boss.rig));G.bus.on('bossForm',({boss})=>sculpt(boss,boss.rig));
G.campaignPresentation={entrance,sculpt,levelOf,styleOf,arrivals};
})();

// Browser-side input player and read-only encounter audit. This deliberately
// never edits actor positions, HP, damage, invulnerability, queues or phase flags.
(function(){'use strict';
const G=window.G,opts=window.__playOptions||{},records=[],actors=new Map(),rigs=new WeakSet(),gates=[],grips=[],speeches=[];
let row=null,steps=0,nextAction=0,nextJump=0,nextGrab=0,nextSpecial=0,held=null,lastX=0,still=0,menuTicks=0,finished=false,cue=null,faulted=false;
const fail=(kind,data)=>{throw Error(kind+' '+JSON.stringify(data));};
function neutral(){const t=G.input.touch;t.x=t.z=0;for(const k of ['attack','jump','dodge','grab','special','ult'])t[k]=false;}
function press(k){G.input.touch[k]=true;G.input.latch(k);}
function visibleElement(e){return e&&!e.disabled&&e.getBoundingClientRect().width>0&&getComputedStyle(e).visibility!=='hidden'&&getComputedStyle(e).display!=='none';}
function click(selector,word){const e=[...document.querySelectorAll(selector)].find(e=>visibleElement(e)&&(!word||e.textContent.includes(word)));if(e){e.click();return true;}return false;}
function bodyShown(e){const rig=e.rig,body=rig?._accessBody;if(!rig?.root.visible)return false;for(let o=body;o&&o!==rig.root;o=o.parent)if(!o.visible)return false;return !body||body.material.visible!==false&&body.material.opacity>.10;}
function begin(){row={stage:G.game.stageIndex,name:G.stage.info.name,bossType:G.stage.info.boss.type,start:steps,ticks:0,revives:0,waves:[],crossed:[],grabs:[],grabAttempts:0,bossSpeech:[],puppies:0,renderedSamples:0,foeTypes:[],purchases:[],falls:0};records.push(row);lastX=G.player.x;still=0;menuTicks=0;}
G.bus.on('wave',d=>{if(row)row.waves.push({index:d.index,start:steps,end:null,lockB:d.lockB});});
G.bus.on('waveClear',d=>{if(opts.fault==='locked-gate')G.stage.st.locked=true;if(G.stage.st.locked||G.foesAlive()!==0)fail('gate-clear-with-living-enemies',{stage:G.game.stageIndex,index:d.index});const w=row?.waves.findLast(w=>w.index===d.index&&w.end==null);if(w){w.end=steps;gates.push({...w,stage:G.game.stageIndex,crossed:false});}});
G.bus.on('midClear',()=>{gates.push({stage:G.game.stageIndex,index:'mid',lockB:G.stage.st.lockB,end:steps,crossed:false});});
G.bus.on('revive',()=>{if(row)row.revives++;});G.bus.on('terrainFall',()=>{if(row)row.falls++;});
G.bus.on('puppyRescued',()=>{if(row)row.puppies++;});
G.bus.on('foeSpawn',({ent})=>{actors.set(ent,{stage:G.game.stageIndex,type:ent.type,lastDraw:-1,hiddenTicks:0,undrawnTicks:0,draws:0});if(row?.stage===G.game.stageIndex&&!row.foeTypes.includes(ent.type))row.foeTypes.push(ent.type);});
G.bus.on('bossGrabStart',({boss,player})=>{const r={boss,player,direction:'boss-to-hero',start:steps,released:null,resumed:false};grips.push(r);row?.grabs.push(r);});
const text=G.fx.text;G.fx.text=function(word,x,y,z,style,o){if(style==='say'&&o?.ent?.dead&&o.ent.rig?.rescued){const e=o.ent,s={stage:G.game.stageIndex,type:e.type,boss:!!e.def.boss,text:word,tick:steps};speeches.push(s);if(e.def.boss){row?.bossSpeech.push(s);cue={stage:G.game.stageIndex,type:e.type,kind:'boss-farewell',text:word,tick:steps};}}return text.apply(this,arguments);};
function status(){const p=G.player,r=G.published.native(p)?.player,a=G.stage.st.active;return {stage:G.game.stageIndex,ticks:steps-row.start,x:+p.x.toFixed(3),y:+p.y.toFixed(3),z:+p.z.toFixed(3),hp:p.hp,state:r?.state,event:a?.kind,ptr:G.stage.st.ptr,foes:G.foesAlive(),revives:row.revives,done:G.stage.done,finished};}
function audit(){
 const p=G.player,r=G.published.native(p)?.player;
 for(const [e,s]of actors){if(e.removed){actors.delete(e);continue;}if(e.dead)continue;
  if(!e.rig?.root)fail('missing-living-model',{stage:s.stage,type:e.type});
  if(![e.x,e.y,e.z].every(Number.isFinite))fail('nonfinite-foe-position',{stage:s.stage,type:e.type});
  const rig=e.rig,body=rig._accessBody;
  if(body&&!rigs.has(rig)){rigs.add(rig);const cb=body.onBeforeRender;body.onBeforeRender=function(renderer,scene,camera){if(camera===G.camera){s.lastDraw=steps;s.draws++;row.renderedSamples++;}return cb?.apply(this,arguments);};}
  const hidden=e.intangible||e.burrowed||e._mobArrival||e._arrival||e._frenzyShift||e.transforming||e._phaseEventHold||e._airDelivery||e._carrierExit!=null||!e.entered;
  if(hidden){s.hiddenTicks=s.undrawnTicks=0;continue;}
  if(opts.fault==='hidden-body'&&!faulted&&body&&!e.ignoreForClear){faulted=true;const update=rig.update;rig.update=function(...a){const out=update.apply(this,a);body.visible=false;return out;};}
  const center=new THREE.Vector3(e.x,e.y+e.height*.55,e.z).project(G.camera),onScreen=Math.abs(center.x)<.92&&Math.abs(center.y)<.92&&center.z>-1&&center.z<1;
  if(!onScreen)continue;
  if(steps-(s.lastPoseCheck||-99)>=32){s.lastPoseCheck=steps;rig.root.traverse(o=>{if(!o.matrixWorld.elements.every(Number.isFinite))fail('nonfinite-body-transform',{stage:s.stage,type:e.type,node:o.name});});if(body?.isSkinnedMesh&&!body.skeleton.boneMatrices.every(Number.isFinite))fail('nonfinite-skinning',{stage:s.stage,type:e.type});}
  const shown=bodyShown(e);
  s.hiddenTicks=shown?0:s.hiddenTicks+4;
  if(s.hiddenTicks>=16)fail('invisible-living-foe',{stage:s.stage,type:e.type,hp:e.hp,state:e.state,alpha:rig._accessAlpha});
  s.undrawnTicks=body&&steps-s.lastDraw>12?s.undrawnTicks+4:0;
  if(s.undrawnTicks>240)fail('body-not-submitted-to-renderer',{stage:s.stage,type:e.type,hp:e.hp,state:e.state,lastDraw:s.lastDraw,position:[e.x,e.y,e.z]});
 }
 for(const g of gates){if(g.stage!==G.game.stageIndex||g.crossed)continue;if(p.x>g.lockB+.15){g.crossed=true;g.crossTick=steps;row.crossed.push({index:g.index,x:p.x,boundary:g.lockB,tick:steps});}else if(steps-g.end>3000&&!G.stage.done)fail('cannot-cross-cleared-gate',{...g,x:p.x});}
 if(r?.state==='grab'&&r.grabEnemy?.target?.def?.boss&&!held){const e=r.grabEnemy.target;held={boss:e,player:p,direction:'hero-to-boss',start:steps,released:null,resumed:false};grips.push(held);row.grabs.push(held);}
 for(const g of grips){if(g.boss.removed||g.boss.dead){if(!g.resumed)g.endedByDefeat=!!g.boss.dead;if(held===g)held=null;continue;}
  const n=G.published.native(g.player)?.player,inHold=g.direction==='hero-to-boss'?g.boss.grabbedBy>0||n?.grabEnemy?.target===g.boss:g.boss._bossVictim===g.player;
  if(!inHold&&g.released==null){g.released=steps;g.lastAtk=g.boss.atk;g.lastPending=g.boss.pending;if(held===g)held=null;if(opts.fault==='frozen-boss'&&!faulted){faulted=true;const tick=G.foes.tick;G.foes.tick=function(e){if(e===g.boss&&!e.dead)return;return tick.call(this,e);};}}
  if(g.released!=null&&!g.resumed){const a=g.boss.atk;if(a&&a!==g.lastAtk){if(g.resumeCandidate?.a===a&&a.t-g.resumeCandidate.t>=4){g.resumed=true;g.resumeTick=steps;g.resumedAttack=a.def.id||a.def.name;}else if(g.resumeCandidate?.a!==a)g.resumeCandidate={a,t:a.t};}
   if(steps-g.released>1000&&!g.boss._frenzyShift&&!g.boss.transforming)fail('boss-stopped-after-grab',{stage:G.game.stageIndex,type:g.boss.type,direction:g.direction,state:g.boss.state,reactive:g.boss.publishedReactive,grab:g.boss.grabbedBy});}
 }
 if(G.errors.length)fail('game-runtime-error',G.errors);
}
function steer(goalX,goalZ){const p=G.player,r=G.published.native(p).player,t=G.input.touch,dx=goalX-p.x,dz=goalZ-p.z;
 t.x=Math.abs(dx)>.12?Math.sign(dx):0;t.z=Math.abs(dz)>.12?Math.sign(dz)*Math.min(1,Math.abs(dz)*2):0;
 if(Math.abs(dx)>.4&&steps>=nextJump){const ahead=p.x+Math.sign(dx)*.9,top=G.platforms.floorAt(ahead,p.z,Infinity),pit=G.crossings?.pitAt(ahead,p.z),barrier=top>p.y+.16;
  if((p.onGround||still>32)&&(barrier||pit||still>32)){press('jump');nextJump=steps+(p.onGround?38:55);}}
}
function drive(){neutral();const p=G.player,r=G.published.native(p).player,t=G.input.touch;
 if(G.story.blocked){if(G.story.active.age>=30)click('.inu-story .continue');return;}
 if(G.scenes.play.over)return;
 if(G.scenes.play.resultShown){menuTicks+=4;if(menuTicks<16)return;
  if(!row.end){row.end=steps;row.ticks=steps-row.start;row.grabs=row.grabs.map(g=>({type:g.boss.type,direction:g.direction,start:g.start,released:g.released,resumed:g.resumed,resumeTick:g.resumeTick,resumedAttack:g.resumedAttack,endedByDefeat:g.endedByDefeat}));
   const missing=row.waves.filter(w=>w.end==null);if(missing.length)fail('missing-wave-clear',missing);const uncrossed=gates.filter(g=>g.stage===row.stage&&!g.crossed);if(uncrossed.length)fail('cleared-gate-not-walked-through',uncrossed);const bossType=G.stage.info.boss.type;if(!row.bossSpeech.some(s=>s.type===bossType))fail('missing-boss-farewell',{stage:row.stage,type:bossType});
   if(row.stage>=(opts.lastStage??G.stages.length-1)){finished=true;return;}}
  if(G.cham.isOpen){if(!row.shopped){row.shopped=true;const own=G.camp.catalog(p).filter(w=>w.owner===p.type&&!w.owned).sort((a,b)=>(b.dmg||1)-(a.dmg||1));for(const w of own){const result=G.camp.purchase(p,w.id);if(result.ok){row.purchases.push(w.id);break;}}G.cham.refresh();}click('.cham-finish');}
  else if(!click('#iu .stages button','へ出発'))click('#iu .result button','チャム');return;
 }
 if(G.paused)return;
 if(p.dead||G.scenes.play.cleared||p._fallRecovery)return;
 still=Math.abs(p.x-lastX)<.012?still+4:0;lastX=p.x;
 if(r.grabbedByEnemy){if(steps>=nextAction){press('attack');nextAction=steps+8;}return;}
 if(r.state==='grab'){if(steps>=nextAction){t.z=-1;G.commands.pushCard(0);press('attack');nextAction=steps+16;}return;}
 const witness=grips.find(g=>g.released!=null&&!g.resumed&&!g.boss.dead&&!g.boss.removed);
 if(witness){const b=witness.boss;steer(b.x+(p.x<b.x?-1:1)*2.2,b.z);return;}
 // Do not clear a gate by aiming at an invisible object's world coordinates.
 // A target needs an opaque body and a recent actual renderer submission.
 const alive=G.world.ents.filter(e=>e.team===1&&!e.dead&&!e.removed&&!e.ignoreForClear&&!e.intangible&&e.entered&&bodyShown(e)&&(!e.rig._accessBody||steps-(actors.get(e)?.lastDraw??-999)<20)),best=alive.sort((a,b)=>Math.abs(a.x-p.x)+Math.abs(a.z-p.z)*2-Math.abs(b.x-p.x)-Math.abs(b.z-p.z)*2)[0];
 if(best){const dx=best.x-p.x,dz=best.z-p.z;
  steer(best.x-(dx>=0?1:-1)*.65,best.z);
  if(Math.abs(dx)<1.7&&Math.abs(dz)<.42){if(Math.sign(dx||p.face)!==p.face){t.x=Math.sign(dx);return;}t.x=Math.abs(dx)>1.25?Math.sign(dx):0;
   if(best.def.boss&&!grips.some(g=>g.boss===best&&g.direction==='hero-to-boss')&&Math.abs(dx)<.88+best.radius*.5&&p.onGround&&best.y-p.y<.12&&steps>=nextGrab){press('grab');row.grabAttempts++;nextGrab=steps+90;nextAction=steps+8;return;}
   if(steps>=nextAction){if(steps>=nextSpecial){G.commands.pushCard(2);G.commands.pushCard(0);nextSpecial=steps+160;}
    press('attack');nextAction=steps+12;}
  }return;
 }
 const next=G.stage.st.seq[G.stage.st.ptr];let z=0;
 const route=G.adventurePaths.current?.landforms.find(r=>p.x>r.a-2&&p.x<r.b+1),gate=route?.gates.find(g=>g.x>p.x-.45);if(gate)z=gate.z;
 const c=G.crossings.current?.crossings.find(c=>p.x>c.a-7&&p.x<c.b+7);if(c)z=c.z;
 steer(next?.at+1||G.stage.info.length,z);
}
G.stop();G.audio.setMuted(true);G.debug.play(opts.hero||'inu',opts.firstStage||0,opts.diff||'normal');begin();
if(opts.fault==='tiny-speech'){const css=document.createElement('style');css.textContent='.fxp.say{white-space:nowrap!important;max-width:none!important}';document.head.append(css);}
window.__playAudit={records,speeches,grips,gates,status,ackCue(){if(cue?.readability)(row.speechReadability||=[]).push({type:cue.type,text:cue.text,...cue.readability});cue=null;},pump(n=480){for(let i=0;i<n&&!finished;i+=4){if(G.game.stageIndex!==row.stage){if(G.game.stageIndex!==row.stage+1)fail('unexpected-stage-selection',status());begin();}drive();if(finished)break;G.step(4);steps+=4;audit();if(steps-row.start>(opts.maxStageTicks||65000))fail('playbot-stage-timeout',status());if(cue&&steps-cue.tick>=16)break;}if(cue&&steps-cue.tick>=16&&opts.checkSpeech){const el=[...document.querySelectorAll('.fxp.say')].find(e=>e.textContent===cue.text&&getComputedStyle(e).visibility==='visible');if(!el)fail('missing-visible-boss-farewell',cue);const css=getComputedStyle(el),matrix=new DOMMatrix(css.transform),font=parseFloat(css.fontSize)*Math.hypot(matrix.a,matrix.b),rect=el.getBoundingClientRect();cue.readability={fontPx:font,width:rect.width,height:rect.height,lines:Math.round((el.clientHeight-parseFloat(css.paddingTop)-parseFloat(css.paddingBottom))/parseFloat(css.lineHeight))};if(font<14||rect.left<-.5||rect.right>innerWidth+.5||cue.text.length>30&&cue.readability.lines<2)fail('unreadable-boss-farewell',cue);}return {...status(),cue:cue&&steps-cue.tick>=16?cue:null};},report(){return {status:finished?'PASS':'RUNNING',options:opts,records:records.map(r=>({...r,grabs:r.grabs.map(g=>g.boss?{type:g.boss.type,direction:g.direction,start:g.start,released:g.released,resumed:g.resumed,resumeTick:g.resumeTick,resumedAttack:g.resumedAttack,endedByDefeat:g.endedByDefeat}:g)})),speeches,steps,limitations:['Automated browser inputs and accelerated simulation; rendering every four simulation ticks','No actor position, HP, damage, invulnerability, phase or spawn-queue edits','Normal difficulty; built-in revivals and legal earned shop purchases remain active']};}};
})();

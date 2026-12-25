// Optional skyway above the longest encounter-free terrace in each chapter.
(function(){
'use strict';
const G=window.G,T=window.THREE;
let route,root,treasure,claimed,states=new WeakMap();
const springColors=['#47c99b','#ffb43d','#ec5471'];
for(const profile of G.platforms.profiles){
 const first=profile.landforms[0];
 if(first&&first.a<10){
  profile.platforms=profile.platforms.filter(p=>p.landform!==first.id);
  profile.landforms.shift();
  const h=profile.legacyHills.find(h=>h.a===first.a);
  profile.hills.push({...h,height:.72+.13*(profile.index%4),logger:false});
 }
 if(!profile.hills.length)profile.hills.push({a:3.2,b:7.4,topA:4.95,topB:5.65,height:.76,logger:false});
 const bank=profile.landforms.reduce((a,b)=>a.b-a.a>b.b-b.a?a:b);
 const z=profile.index%2?.98:-1.1,x=bank.a-1.45,end=bank.b+1.35,y=3.66+.16*(profile.index%3);
 const pads=Array.from({length:4},(_,i)=>({x:x+2.15+(end-x-4.3)*i/3,y:y+[0,.36,.98,1.95][i],z}));
 const decks=pads.map((p,i)=>{
  const q={...p,id:'sky-'+profile.index+'-'+i,baseY:p.y,w:i===0||i===3?3.9:1.96,d:1.74,solid:false,sky:true};
  if(i===0)q.x-=1.04;if(i===3)q.x+=1.04;
  profile.platforms.push(q);return q;
 });
 const ramps=[{x:profile.hills[0].b+1.75,y:0,z:0}];
 profile.skyway={x,end,z,y,pads,decks,ramps,index:profile.index};
 const hints=G.stages[profile.index].hints;
 hints.push({at:x-3.2,name:'チャム',text:(z<0?'奥':'手前')+'のはしごで↑を長押し！ 上で右へ進むと３連ジャンプ。宝箱の先は↓で降りられるニャ。'});
 hints.sort((a,b)=>a.at-b.at);
}
function clear(){
 if(root){root.removeFromParent();root.traverse(o=>{if(o.isMesh){o.geometry.dispose();o.material.dispose();}});}
 route=root=treasure=null;states=new WeakMap();
}
function load(){
 clear();route=G.platforms.current?.skyway;if(!route||G._arena)return;
 claimed=new Set();
 root=new T.Group();root.name='skyway';G.scene.add(root);
 const {x,end,z,y,pads,decks}=route;
 const gold='#ffce68',wood='#754039',ivory='#fffae0',deep='#264963',g=G.look.geo;
 const add=(b,c,x,y,z,w,h,d,angle=0)=>b.add(g.rbox(w,h,d,Math.min(w,h,d)*.22,2),c,[x,y,z],[0,0,angle]);
 const build=(b,parent)=>{const obj=new T.Mesh(b.build(),new T.MeshStandardMaterial({vertexColors:true,roughness:.58}));parent.add(obj);return obj;};
 const b=G.look.builder();
 for(const [cx,top]of [[x,y],[end,pads[3].y]]){
  for(let j=0;j<top;j+=1.24)for(const side of [-1,1])
   add(b,gold,cx+side*.38,j+.17,z-.24,.134,.105,.155);
  for(const side of [-1,1]){
   add(b,wood,cx+side*.38,top/2,z-.24,.11,top+.24,.13);
   add(b,gold,cx+side*.38,top+.12,z-.24,.14,.21,.16);
  }
  for(let h=.16;h<top;h+=.31)add(b,ivory,cx,h,z-.24,.8,.078,.11);
  for(const side of [-1,1])add(b,gold,cx+.12*side,cx===x?.97:top+.5,z-.1,.355,.102,.09,(cx===x?-1:1)*side*.65);
 }
 for(const [i,q]of decks.entries()){
  add(b,deep,q.x,q.y-.21,z,q.w,.28,q.d);
  add(b,gold,q.x,q.y-.1,z,q.w+.04,.065,q.d+.08);
  for(let j=0;j<q.w/.5-.1;j++)add(b,'#cc8053',q.x-q.w/2+.24+j*.49,q.y-.032,z,.465,.075,q.d);
  for(let j=-1;j<=1;j++)add(b,ivory,q.x+j*.43,q.y-.25,z+.89,.11,.11,.05,.78);
  if(i===3)continue;
  // Trace the rising arcs above the spring pads with little gold stars.
  const next=pads[i+1],start=pads[i];
  for(let k=1;k<6;k++){
   const u=k/6;
   b.add(g.star(k===3?.13:.084,.46,.025),gold,
    [start.x+(next.x-start.x)*u,start.y+(next.y-start.y)*u+4*u*(1-u)*(1.15+i*.77)+.45,z-.3]);
  }
  const pad=pads[i];
  for(let j=0;j<3;j++)add(b,j===2?springColors[i]:gold,pad.x,pad.y+.05+j*.075,z,1.25-j*.08,.065,1.2);
  for(let j=0;j<=i;j++)for(const sign of [-1,1])add(b,ivory,pad.x+sign*.14,pad.y+.42+j*.21,z,.38,.09,.09,-sign*.53);
 }
 for(const a of route.ramps){
  add(b,deep,a.x,.026,a.z,3.3,.055,2.25);
  for(let j=-2;j<=2;j++)for(const sign of [-1,1])
   b.add(g.rbox(.18,.06,1,.023,2),j%2?'#19dbdf':ivory,[a.x+j*.59,.076,a.z+sign*.415],[0,-sign*.55,0]);
 }
 build(b,root);
 const chest=G.look.builder();
 add(chest,'#b43738',0,.31,0,.97,.59,.65);
 for(const j of [-1,1])add(chest,gold,j*.35,.33,0,.085,.65,.71);
 add(chest,gold,0,.39,0,1,.072,.73);
 add(chest,deep,0,.35,.397,.16,.19,.085);
 chest.add(g.star(.23,.49,.045),gold,[0,.95,0]);
 treasure=build(chest,root);treasure.position.set(end-.93,pads[3].y,z);
}
const notify=text=>G.bus.emit('controlHint',{text});
function place(p,ctx,x,z,y,floor){
 const r=ctx.ref.player,delta=(z-p.z)*60;
 for(const e of ctx.foes.values())e.y-=delta;
 for(const q of ctx.ref.projectiles)q.y-=delta;
 for(const h of ctx.ref.hazards)if(Number.isFinite(h.y))h.y-=delta;
 p.z=z;r.x=x*60;r.z=(y-ctx.floor)*60;ctx.surfaceAdjusted=true;ctx.surfaceFloor=floor;
}
function ride(p,ctx,old,base){
 if(!route||p.companion||ctx.referenceMovement||!root)return base(p,ctx,old);
 const r=ctx.ref.player,{x,end,y,z,pads,decks}=route;
 let s=states.get(p);if(!s){s={};states.set(p,s);}
 const vertical=G.input.z||0,moving=G.input.x||0;
 const free=['idle','walk','jump','land'].includes(r.state)&&!r.grabEnemy&&!r.tumble&&!p.dead&&r.hp>0&&!r.jAtk;
 if(s.boost>0)s.boost--;
 if(!free){s.stop=0;s.ladder=s.hop=null;p.skyClimb=false;return base(p,ctx,old);}
 if(s.stop){
  if(Math.sign(vertical)===s.stop&&Math.abs(moving)<.4&&r.state!=='jump'){
   place(p,ctx,old.x,old.z,old.y,old.y);r.state='idle';return;
  }
  s.stop=0;
 }
 if(!s.ladder&&!s.hop&&old.onGround&&Math.abs(p.z-z)<.87&&Math.abs(vertical)>.52&&Math.abs(moving)<.55){
  for(const [cx,top,i]of [[x,y,0],[end,pads[3].y,3]]){
   if(Math.abs(old.x-cx)<.69&&(vertical<0&&old.y<.16||vertical>0&&Math.abs(old.y-top)<.1))
    s.ladder={cx,top,i,h:old.y};
  }
 }
 if(s.ladder&&r.state==='jump'){s.ladder=null;p.skyClimb=false;return base(p,ctx,old);}
 if(s.ladder){
  const l=s.ladder;l.h=G.U.clamp(l.h-vertical*.084,0,l.top);
  p.skyClimb=true;
  r.state='walk';r.vz=0;
  place(p,ctx,l.cx,z,l.h,l.h);
  if(l.h===0||l.h===l.top){
   s.stop=Math.sign(vertical);p.supportSurface=l.h?decks[l.i].id:null;p.skyClimb=false;s.ladder=null;r.state='idle';
  }
  return;
 }
 if(s.hop&&moving<-.55){s.hop=null;r.djUsed=false;}
 if(s.hop){
  const h=s.hop,i=h.i,a=pads[i],b=pads[i+1],u=++h.t/h.frames;
  const height=a.y+(b.y-a.y)*u+4*u*(1-u)*h.lift;
  r.state='jump';r.vz=60*(height-old.y);
  place(p,ctx,a.x+(b.x-a.x)*u,z,height,0);
  if(h.t===h.frames){
   if(i<2)launch(i+1);
   else{
    s.hop=null;p.supportSurface=decks[3].id;
    ctx.surfaceFloor=b.y;r.djUsed=false;r.vz=0;r.state='idle';
   }
  }
  return;
 }
 function launch(i){
  s.hop={i,t:0,frames:30+i*7,lift:1.15+i*.77};p.supportSurface=null;
  r.state='jump';r.vz=9;r.jAtk=0;r.avx=0;r.djUsed=true;
  G.audio?.sfx('ok',{pitch:1+i*.28,vol:.68});
  notify(['ホップ！','ステップ！','ジャンプ！'][i]);
 }
 if(old.onGround&&Math.abs(old.x-pads[0].x)<.6&&Math.abs(old.y-y)<.08&&Math.abs(old.z-z)<.86&&moving>.25){
  place(p,ctx,pads[0].x,z,y,0);launch(0);return;
 }
 if(old.onGround&&Math.abs(old.x-(end-.93))<.76&&Math.abs(old.y-pads[3].y)<.12&&!claimed.has(p)){
  const msg=G.camp?.cache?.(p,route.index);
  if(msg){claimed.add(p);treasure.visible=!!G.coop?.enabled&&!G.coop.players.every(e=>claimed.has(e));G.audio?.sfx('levelup');notify(msg);}
 }
 if(old.onGround&&route.ramps.some(a=>Math.abs(old.y-a.y)<.18&&Math.abs(old.x-a.x)<1.65&&Math.abs(old.z-a.z)<1.125)){
  if(!s.boost)G.audio?.sfx('ok',{vol:.45});
  s.boost=48;
 }
 if(s.boost>0&&Math.abs(moving)>.1)r.x+=(r.x-old.x*60)*(s.boost/48);
 base(p,ctx,old);
}
const loadStage=G.stage.load,unload=G.stage.unload,native=G.platforms.native;
G.stage.load=function(...args){const result=loadStage.apply(this,args);load();return result;};
G.stage.unload=function(){clear();return unload.call(this);};
G.platforms.native=(p,ctx,old)=>ride(p,ctx,old,native);
G.bus.on('scene',d=>{if(d.name!=='play')clear();});
G.skyway={get current(){return route;},get root(){return root;}};
})();

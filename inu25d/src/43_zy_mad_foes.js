// マッドワンコ grows angrier on each actual, non-lethal hit. Face sheets,
// ear poses and the move pool all follow the individual pup, never its type.
(function(){
'use strict';
const G=window.G, F=G.foes, H=F.h, T=window.THREE, PI=Math.PI;
const pink='#f99098', fur='#ffd9a3', cream='#fff6dc', paw='#b66044', ink='#482736';
let art;
function sculpt(){
 const g=G.look.geo, parts=[];
 function part(name,pivot,draw,parent){
  const b=G.look.builder();
  const oval=(color,p,s,r)=>b.add(g.sphere(1,12,9),color,p,r,s);
  draw(oval,b);
  const geo=b.build();geo.userData.shared=true;
  parts.push({name,pivot,geo,parent});
 }
 part('torso',[0,.53,0],(oval,b)=>{
  oval(fur,[0,0,0],[.36,.36,.35]);oval(cream,[.19,-.035,0],[.20,.275,.27]);
  oval('#299d9c',[0,.192,0],[.395,.11,.39]);
  b.add(g.torus(.34,.026,6,18),'#bff9d1',[0,.145,0],[PI/2,0,0]);
  oval('#ffb525',[.37,.135,0],[.084,.09,.09]);oval(ink,[.445,.119,0],[.017,.016,.038]);
  for(const s of [-1,1])oval('#49c4b8',[-.325,.17,s*.10],[.16,.085,.10],[s*.21,0,-.25]);
 });
 part('tail',[-.235,.42,0],(oval,b)=>{
  b.add(g.torus(.138,.092,8,17,PI*1.55),fur,[-.265,.085,0],[0,0,-.95]);
  oval(cream,[-.36,-.01,0],[.10,.11,.1]);oval(fur,[-.093,-.05,0],[.15,.115,.10]);
 });
 for(const s of [-1,1]){
  part('leg'+s,[0,.26,s*.19],oval=>{
   oval(paw,[0,-.072,0],[.12,.14,.13]);oval(cream,[.062,-.16,0],[.167,.10,.145]);
  });
  part('arm'+s,[.035,.643,s*.312],oval=>{
   oval(fur,[.05,-.066,0],[.104,.162,.103],[0,0,.45]);
   oval(cream,[.12,-.187,0],[.152,.156,.134]);
   oval(pink,[.255,-.185,0],[.025,.058,.066]);
   for(let i=-1;i<=1;i++)oval(pink,[.234,-.096,i*.05],[.022,.025,.019]);
  });
 }
 part('head',[.038,1.068,0],oval=>{
  oval(fur,[0,0,0],[.491,.434,.496]);
  for(const s of [-1,1]){
   oval(cream,[.369,-.108,s*.086],[.171,.115,.137]);
   oval('#fdf0c4',[.298,.225,s*.217],[.071,.047,.075],[0,s*.30,.23]);
  }
  oval(ink,[.523,-.059,0],[.049,.039,.056]);oval('#fff8ec',[.554,-.045,.012],[.013,.01,.016]);
  oval(fur,[-.045,.40,0],[.097,.118,.114],[0,0,.5]);
 });
 for(const s of [-1,1])part('ear'+s,[-.155,.198,s*.321],oval=>{
  oval(paw,[-.045,.139,s*.051],[.158,.23,.151],[s*.26,0,.225]);
  oval('#ffae9a',[.066,.156,s*.085],[.060,.156,.094],[s*.26,0,.225]);
 },'head');
 part('tongue',[.499,-.154,0],oval=>oval('#f57680',[0,0,0],[.035,.081,.069]),'head');
 part('cheeks',[0,0,0],oval=>{
  for(const s of [-1,1])oval('#fd807c',[.302,-.10,s*.366],[.042,.063,.087],[0,-s*.68,0]);
 },'head');
 // A scarlet four-prong comic mark gains a second pair of steam puffs.
 part('fume',[.165,.405,.334],(oval,b)=>{
  for(let i=0;i<4;i++){
   const a=i*PI/2;
   b.add(g.torus(.089,.024,6,9,PI*.37),'#c53147',[.081*Math.cos(a+PI*.25),.081*Math.sin(a+PI*.25),0],[0,0,a+PI*1.07]);
  }
 },'head');
 for(const s of [-1,1])part('steam'+s,[-.30,.44,s*.33],oval=>{
  oval(cream,[0,0,0],[.052,.052,.05]);oval(cream,[-.060,.089,0],[.084,.074,.072]);oval(cream,[-.122,.096,.018],[.055,.06,.054]);
 },'head');
 const sheets=[0,1,2,3].map(i=>F.expressionMeshes('mad-pup-'+i,{
  c:[0,0,0],r:[.50,.44,.505],az:.62,el:.126,size:[.096,.092,.101,.108][i],
  regional:true,tilt:[.12,.24,.48,.76][i],style:i<2?'dot':'yellow',eyeColor:i===2?'#ffae42':'#ff5a3a'
 }));
 const faces=[sheets[0].neutral,...sheets.slice(1).map(s=>s.angry)];
 for(const [name,geo]of [['idle',faces[0]],['focus',faces[0]],['hurt',sheets[0].squeeze],['ko',sheets[0].x]])
  parts.push({name,pivot:[0,0,0],geo,parent:'head',face:true});
 return {parts,faces};
}
function build(){
 const {parts,faces}=art||(art=sculpt()),root=new T.Group(),body=new T.Group(),nodes=new Map();
 const mat=G.look.vmat({instance:true,rough:.78});
 root.name='mad-pup';root.add(body);
 for(const p of parts){
  const node=new T.Mesh(p.geo,mat);
  node.name=p.name;node.position.fromArray(p.pivot);
  (p.parent?nodes.get(p.parent):body).add(node);nodes.set(p.name,node);
  if(!p.face){node.castShadow=true;G.look.outline(node,.013,'#663844');}
  node.visible=['head','tail','torso','cheeks','tongue','idle'].includes(p.name)||/^(arm|leg|ear)/.test(p.name);
 }
 return {root,kit:{nodes,body},height:1.66,radius:.43,modelVersion:3,
  update(e){
   const k=e.anger||0,t=G.time.tick,walking=e.state==='move',stride=walking?Math.sin(t*(.23+k*.026))*.51:0;
   const head=nodes.get('head'),hurt=e.hurtFaceUntil>t||e.flashT>0||e.state==='hurt'||e.state==='down';
   body.rotation.set(0,e.face<0?PI+.66:-.66,e.dead?-1.16:-.03*k);
   body.scale.set(1,1,e.face<0?-1:1);body.position.y=Math.abs(stride)*.083;
   head.rotation.set(0,-.16,.04-.053*k);head.position.y=1.068+Math.sin(t*(.074+k*.042))*.014;
   nodes.get('tail').rotation.y=Math.sin(t*(.17+k*.08))*.55;
   const face=e.dead?'ko':hurt?'hurt':e.atk||e.pending?'focus':'idle';
   nodes.get('idle').geometry=nodes.get('focus').geometry=faces[k];
   for(const key of ['idle','focus','hurt','ko'])nodes.get(key).visible=face===key;
   nodes.get('tongue').visible=k===0&&face==='idle';
   nodes.get('cheeks').scale.setScalar(1+k*.026);
   const fume=nodes.get('fume');fume.visible=k>0&&!e.dead;
   fume.scale.setScalar(.46+.31*k+Math.sin(t*.24)*.062);
   for(const s of [-1,1]){
    nodes.get('ear'+s).rotation.x=s*(1.98-k*.58+Math.sin(t*.15)*.07);
    nodes.get('leg'+s).rotation.z=s*stride;
    nodes.get('arm'+s).rotation.z=-s*stride*.59+.215*k;
    const steam=nodes.get('steam'+s),phase=((t+(s===1?0:14))%28)/28;
    steam.visible=k===3&&!e.dead;steam.position.y=.36+phase*.32;steam.scale.setScalar(Math.sin(phase*PI));
   }
   mat.userData.uFlash.value=e.flashT>0?.43:0;
  },
  setAlpha(a){if(mat.transparent!==(a<1)){mat.transparent=a<1;mat.needsUpdate=true;}mat.opacity=a;},
  dispose(){mat.dispose();}
 };
}
const slap=(at,dmg,x1,zr=.56)=>({at,dur:4,x0:-.06,x1,zr,y0:.02,y1:1.31,kind:'blunt',dmg,power:1,kb:.055,stun:12});
const moves=[
 {id:'mad_paw',name:'おて！',anim:'swipe',len:24,recover:57,hits:[slap(8,7,1.06)]},
 {id:'mad_spin',name:'ぷくっと回転',pose:'spin',anim:'swipe',len:32,recover:48,
  hits:[{...slap(7,5,1.20,.84),x0:-1.11},{...slap(20,6,1.20,.84),x0:-1.11}]},
 {id:'mad_rush',name:'ぷんぷん突進',pose:'rush',anim:'charge',len:33,recover:47,
  move:[{at:5,until:15,vx:.139},{at:16,vx:0}],hits:[{...slap(6,10,1.05),dur:11,power:2,kb:.157}]},
 {id:'mad_slam',name:'かんしゃく大地震',pose:'slam',anim:'slam',len:42,recover:68,
  areas:[{at:14,r:1.68,zr:1.20,y0:0,y1:.72,dur:6,kind:'blunt',dmg:11,power:2,up:.13,kb:.145,fx:'ring',color:'#ff8f61'}],
  fn(e,t){if(t===14){G.fx?.burst?.('dust',e.x,e.y+.07,e.z,{scale:1.2});G.cam?.shake?.(2.4,8);}}}
];
function anger(e,hit){
 if(e.anger>=3||e.dead||e.hp<=0||hit.blocked)return;
 const before=e.anger++;
 e.atkMul=(e.atkMul||1)*(1+.22*e.anger)/(1+.22*before);
 e.madNext=e.anger;
 if(e.anger===3)e.superArmor=Math.max(e.superArmor,1);
 G.fx?.burst?.('stars',e.x,e.y+1.53,e.z,{count:2+e.anger,scale:.33,color:['','#ffcc67','#ff904a','#f64757'][e.anger]});
}
function ai(e){
 const p=H.target(e);if(!p)return H.stop(e);
 H.face(e,p);
 const d=H.dist(e,p),k=e.anger,n=e.madNext;
 // The dash can close a gap. Up close the newest move has priority once,
 // then all unlocked moves cycle without starving the starter paw strike.
 const index=k>=2&&d>1.58?2:n;
 if(Math.abs(p.z-e.z)>.47||d>[1.23,1.38,2.52,1.58][index])
  return H.walkTo(e,p.x-e.face*.77,p.z,.038+.007*k);
 H.stop(e);
 if(e.cool>0||!H.token(e))return;
 if(H.attack(e,moves[index],[24,23,22,29][index]))e.madNext=(index+1)%(k+1);
}
F.define('madPup',{name:'マッドワンコ',hp:73,spd:.038,height:1.66,radius:.43,weight:1.17,score:240,xp:19,
 build,init(e){e.anger=0;e.madNext=0;},onHurt:anger,ai});
for(const d of G.stages){
 const lap=d.lap||1,chapter=d.chapter||d.no;
 if(lap>=9||chapter%2!==0)continue;
 const wave=d.waves[0];
 wave.foes.push(['madPup',1]);
 if(lap===1&&chapter===2)d.hints.push({at:3,name:'チャム',text:'マッドワンコは たたくたびに強くなるにゃ。湯気が出たら ジャンプで地震をよけて！'});
}
})();

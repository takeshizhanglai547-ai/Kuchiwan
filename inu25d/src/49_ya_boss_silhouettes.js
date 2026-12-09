// A varied cast: narrow waists, long boots, expressive dog heads and authored
// costume/weapon silhouettes. Combat definitions and rescue puppies stay shared.
(function(){'use strict';const G=window.G,T=window.THREE,PI=Math.PI,cache=new Map();
const designs={
 lap2Boss1:{shape:'scytheKnight',style:'mantis',fur:'#e2efbe',coat:'#548575',trim:'#e3c78c',accent:'#c5e69d'},
 lap3Boss4:{shape:'starEmperor',style:'stellar',fur:'#dddafa',coat:'#53627c',trim:'#dbbf80',accent:'#aeeaf4'},
 lap4Boss2:{shape:'poseidon',style:'tide',fur:'#e0f1e8',coat:'#529b9c',trim:'#e7cb8c',accent:'#b8e9e0'},
 lap5Boss5:{shape:'kenshin',style:'sabre',fur:'#f7eee2',coat:'#648499',trim:'#e4d1b2',accent:'#dce7ed'},
 lap5Boss7:{shape:'masamune',style:'crescent',fur:'#c3cedd',coat:'#425a79',trim:'#c9ac75',accent:'#b3d5ed'},
 lap6Boss3:{shape:'interceptor',style:'jet',fur:'#dedddd',coat:'#626f80',trim:'#e1b98b',accent:'#a5ece7'}
};
function sculpt(c){const g=G.look.geo,parts=[];let b;
 const egg=(color,x,y,z,s)=>b.add(g.sphere(1,16,11),color,[x,y,z],null,s);
 const box=(color,x,y,z,w,h,d,rot)=>b.add(g.rbox(w,h,d,.045,2),color,[x,y,z],rot);
 const cone=(color,x,y,z,r,h,rot)=>b.add(g.cone(r,h,12),color,[x,y,z],rot);
 const rod=(color,x,y,z,r,h,rot)=>b.add(g.cylinder(r,r,h,12),color,[x,y,z],rot);
 function part(id,pivot,draw,parent){b=G.look.builder();draw();const geo=b.build();geo.translate(-pivot[0],-pivot[1],-pivot[2]);geo.userData.shared=true;parts.push({id,pivot,geo,parent});}
 part('torso',[0,1.12,0],()=>{
  egg(c.coat,-.045,1.32,0,[.25,.43,.28]);
  b.add(g.cylinder(.35,.22,.37,18),c.coat,[-.04,1.59,0]);
  egg(c.fur,.01,1.84,0,[.17,.23,.20]);box(c.trim,.04,1.14,0,.45,.10,.55);
  for(let i=0;i<3;i++){egg(c.trim,.23,1.56-i*.14,.015,[.033,.033,.032]);box(c.accent,.234,1.56-i*.14,.11,.025,.025,.14);}
  for(const side of [-1,1]){cone(c.coat,-.05,.94,side*.19,.28,.52);box(c.trim,.16,1.03,side*.32,.035,.40,.035,[side*.07,0,-.08]);}
  for(const s of [-1,1])box(c.accent,.15,1.67,s*.20,.12,.36,.08,[s*.12,0,-.28]);
 });
 if(c.style==='jet')part('jetpack',[-.36,1.49,0],()=>{for(const s of [-1,1]){rod(c.coat,-.36,1.49,s*.25,.14,.49);egg(c.accent,-.36,1.23,s*.25,[.11,.08,.11]);}});
 part('head',[.025,2.12,0],()=>{
  egg(c.fur,.025,2.12,0,[.40,.38,.35]);
  for(const s of [-1,1]){cone(c.coat,-.10,2.55,s*.25,.16,.47,[s*.16,0,-.20]);cone(c.fur,-.058,2.53,s*.25,.095,.30,[s*.16,0,-.20]);egg('#f0b9ba',.29,2.00,s*.25,[.085,.052,.055]);}
  egg('#fff6e5',.355,2.025,0,[.18,.13,.22]);egg('#4b3c50',.495,2.10,0,[.045,.042,.075]);
  if(c.style==='crescent'){box('#344156',.315,2.23,.24,.13,.16,.10,[.12,0,-.22]);b.add(g.torus(.32,.052,8,28,PI*1.15),c.trim,[-.025,2.52,0],[0,PI/2,-.1]);}
  else if(c.style==='stellar'){for(let i=0;i<3;i++)cone(c.trim,-.04,2.58,(i-1)*.18,.065,.22+(i===1?.12:0));egg(c.accent,.22,2.40,0,[.07,.09,.13]);}
  else if(c.style==='tide'){for(const s of [-1,1])cone(c.trim,.02,2.52,s*.16,.055,.23);egg(c.accent,.23,2.39,0,[.08,.055,.09]);}
  else if(c.style==='jet'){box(c.coat,-.04,2.35,0,.48,.12,.62,[0,0,-.20]);for(const s of [-1,1])egg(c.accent,-.03,2.15,s*.35,[.12,.15,.04]);}
  else if(c.style==='mantis'){for(const s of [-1,1])rod(c.coat,-.10,2.58,s*.23,.025,.39,[s*.28,0,-.42]);}
  else{for(let i=0;i<4;i++)box('#f9f2e3',-.19,2.31,(i-1.5)*.14,.22,.27,.16,[0,0,.28]);}
 });
 for(const s of [-1,1]){
  part('leg'+s,[0,1.03,s*.19],()=>{rod(c.coat,-.03,.70,s*.19,.12,.66);rod(c.trim,.01,.36,s*.19,.14,.09);egg(c.trim,.05,.62,s*.20,[.12,.15,.12]);egg(c.coat,.10,.14,s*.19,[.25,.14,.17]);});
  part('arm'+s,[.02,1.74,s*.36],()=>{egg(c.trim,.015,1.72,s*.36,[.19,.17,.20]);rod(c.coat,.04,1.43,s*.36,.11,.48,[0,0,.05]);egg(c.fur,.08,1.12,s*.36,[.13,.14,.13]);rod(c.trim,.055,1.25,s*.36,.125,.08);egg(c.accent,.12,1.71,s*.37,[.10,.10,.13]);});
  part('cape'+s,[-.20,1.69,s*.16],()=>{
   const jet=c.style==='jet',mantis=c.style==='mantis';
   box(c.coat,-.30,1.16,s*(jet?.64:mantis?.48:.27),.12,jet?.72:.97,jet?.81:mantis?.40:.32,[s*(jet?.55:.17),0,.19]);
   box(c.accent,-.365,.95,s*(jet?.64:mantis?.48:.27),.035,.43,jet?.58:.17,[s*(jet?.55:.17),0,.19]);
  });
 }
 part('weapon',[.08,1.12,.36],()=>{
  const spear=['tide','stellar'].includes(c.style),gun=c.style==='jet';
  if(spear){rod(c.trim,.23,1.63,.39,.035,2.05,[0,0,-.1]);for(const s of c.style==='tide'?[-1,0,1]:[0]){rod(c.trim,.34,2.43,.39+s*.18,.025,.45);cone(c.accent,.34,2.73,.39+s*.18,.075,.30);}egg(c.accent,.30,2.25,.39,[.11,.15,.10]);}
  else if(gun){box(c.coat,.38,1.18,.39,.70,.18,.20);rod(c.accent,.70,1.18,.39,.06,.10,[0,0,PI/2]);}
  else{box(c.trim,.16,1.17,.39,.13,.18,.32);box('#e6eff1',.42,1.65,.39,.14,1.20,.055,[0,0,-.39]);cone(c.accent,.66,2.24,.39,.08,.21,[0,0,-.39]);if(c.style==='mantis')box(c.accent,.56,2.02,.39,.73,.13,.065,[0,0,.35]);}
 },'arm1');
 return parts;
}
function build(c,e){let parts=cache.get(c.style);if(!parts){parts=sculpt(c);cache.set(c.style,parts);}const root=new T.Group(),body=new T.Group(),nodes=new Map(),materials=[G.look.vmat({instance:true,rough:.66,metal:c.style==='jet'?.20:.05}),G.look.vmat({instance:true,rough:.85})],scale=(e?.def?.height||2.8)/2.75;
 root.name='tailored-'+c.style+'-boss';root.add(body);body.scale.setScalar(scale);
 for(const p of parts){const mesh=new T.Mesh(p.geo,materials[0]),par=nodes.get(p.parent)||body;mesh.name=p.id;mesh.position.fromArray(p.parent?p.pivot.map((v,i)=>v-parts.find(q=>q.id===p.parent).pivot[i]):p.pivot);par.add(mesh);mesh.castShadow=true;nodes.set(p.id,mesh);G.look.outline(mesh,.012,'#4c4857');}
 const head=nodes.get('head'),set=G.foes.expressionMeshes('tailored-'+c.style,{c:[0,0,0],r:[.40,.38,.35],az:.76,el:.15,size:.083,style:'dot',regional:true,mouth:'bow',mouthEl:-.33}),faces={};
 for(const [name,geo]of [['idle',set.neutral],['focus',set.angry],['hurt',set.squeeze],['ko',set.x]]){const f=new T.Mesh(geo,materials[1]);f.name=name;head.add(f);faces[name]=f;f.visible=name==='idle';}
 const kit={body,head,armL:nodes.get('arm-1'),armR:nodes.get('arm1'),legL:nodes.get('leg-1'),legR:nodes.get('leg1'),nodes,cape:nodes.get('cape1')},weapon=nodes.get('weapon');kit[c.style==='jet'?'cannon':['stellar','tide'].includes(c.style)?'staff':'sword']=weapon;
 const tip=new T.Object3D(),base=new T.Object3D();weapon.add(tip,base);tip.position.set(.55,1.0,0);let done=false;
 return {root,shape:c.shape,designVariant:c.style,height:e?.def?.height||2.8,radius:e?.radius||.72,kit,tip,base,
  update(a){const t=a.animT||0,walk=a.state==='move'||a.state==='walk',beat=Math.sin(t*.18);body.rotation.set(0,a.face<0?PI+.42:-.42,a.dead?Math.min(1.3,(a.deadT||0)*.075):0);body.position.set(0,walk?Math.abs(beat)*.045:Math.sin(t*.06)*.014,0);body.scale.setScalar(scale);
   for(const [id,node]of nodes){if(id.startsWith('arm'))node.rotation.set(0,0,walk?beat*(id==='arm1'?.32:-.32):.10);else if(id.startsWith('leg'))node.rotation.set(0,0,walk?beat*(id==='leg1'?-.43:.43):0);else if(id.startsWith('cape'))node.rotation.x=Math.sin(t*.09)*.07;}
   head.rotation.set(0,-.10,Math.sin(t*.045)*.025);for(const [name,mesh]of Object.entries(faces))mesh.visible=name===(a.dead?'ko':a.flashT>0?'hurt':a.pending||a.atk?'focus':'idle');materials[0].userData.uFlash.value=a.flashT>0?.36:0;G.roundMoves?.marks(a);
  },setAlpha(a){for(const m of materials){m.transparent=a<1;m.opacity=a;}},dispose(){if(done)return;done=true;for(const m of materials)m.dispose();if(e)G.roundMoves?.marks(e,true);}};
}
for(const [id,c]of Object.entries(designs)){const d=G.foes.types[id];if(d){d.build=e=>build(c,e);d.designVariant=c.style;}}
G.stylishBosses={designs,build};
})();

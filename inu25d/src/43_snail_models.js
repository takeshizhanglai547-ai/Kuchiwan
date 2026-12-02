// Original shell-island creatures. Shared sculpt geometry, private materials,
// independent limbs, expressive faces, and a genuine Inu-twin silhouette.
(function(){'use strict';const G=window.G,T=window.THREE,PI=Math.PI,cache=new Map();
function sculpt(shape){
 const geo=G.look.geo,parts=[],bird=shape==='dogbird',shell=shape==='snail',army=shape==='army',thorn=shape==='pangolin',imp=shape==='imp',beast=shape==='beast';
 const fur=shell?'#bacb93':bird?'#9cc7d8':army?'#d0ac88':imp?'#ac9fc6':beast?'#8d83a7':thorn?'#b79b78':'#ddd1b2';
 const hy=thorn||beast?.79:shell?1.02:1.14,w=thorn?.40:bird?.37:.35;
 function part(name,pivot,draw,parent){const b=G.look.builder();
  const orb=(c,x,y,z,s)=>b.add(geo.sphere(1,16,11),c,[x,y,z],null,s);
  const plate=(c,x,y,z,s,rot)=>b.add(G.roundForms.plate('shell'),c,[x,y,z],rot,s);
  const cone=(c,x,y,z,r,h,rot)=>b.add(geo.cone(r,h,9),c,[x,y,z],rot);
  const rod=(c,x,y,z,r,h,rot)=>b.add(geo.cylinder(r,r,h,9),c,[x,y,z],rot);
  draw({b,orb,plate,cone,rod});const geometry=b.build();geometry.translate(-pivot[0],-pivot[1],-pivot[2]);geometry.userData.shared=true;parts.push({name,pivot,geometry,parent});
 }
 part('torso',[0,0,0],({orb,plate,cone,rod,b})=>{
  orb(fur,-.10,.49,0,[thorn||beast?.64:.37,.40,thorn?.44:.36]);
  orb('#f9ecd7',.18,.54,0,[.22,.29,.28]);
  if(thorn){for(let row=0;row<5;row++)for(let j=0;j<7;j++){const a=(j/6-.5)*PI*.94;plate(row%2?'#c1a274':'#d2ba8d',-.56+row*.22,.59+Math.cos(a)*.30,Math.sin(a)*.40,[.22,.23,1.1],[a,0,-.32]);}
   for(let j=0;j<11;j++)cone('#e3d2b2',-.65+j*.10,.97+Math.sin(j*.4)*.13,0,.075,.30,[0,0,.55]);}
  if(shell){orb('#a595bb',-.40,.95,0,[.63,.68,.52]);orb('#c5b6d3',-.42,1.02,.40,[.54,.59,.17]);
   for(const side of [-1,1]){const pts=[];for(let i=0;i<=90;i++){const u=i/90,a=u*PI*4.7,r=.03+u*.47;pts.push(new T.Vector3(-.42+Math.cos(a)*r,1.01+Math.sin(a)*r,side*.53));}
    const curve=new T.TubeGeometry(new T.CatmullRomCurve3(pts),90,.045,7,false);b.add(curve,'#e5c58c');curve.dispose();}
   plate('#66587e',.02,.59,-.24,[.43,.55,1.25],[0,0,-.24]);}
  if(army){orb('#7f9275',-.24,.62,0,[.35,.48,.45]);for(const side of [-1,1])rod('#e3c27e',.08,.73,side*.40,.045,.30,[0,0,.8]);
   for(let i=0;i<6;i++){const a=i*PI/3;orb('#ecbf9f',-.26+Math.cos(a)*.22,1.02+(i%2)*.10,Math.sin(a)*.36,[.12,.16,.12]);orb(i%2?'#b895c0':'#d78f91',-.26+Math.cos(a)*.22,1.16+(i%2)*.10,Math.sin(a)*.36,[.18,.08,.18]);}}
  if(beast){for(let i=0;i<5;i++)orb('#a896be',-.50+i*.20,.84,0,[.15,.15,.28]);}
 });
 part('head',[.17,hy,0],({orb,cone,rod,plate})=>{
  orb(fur,.17,hy,0,[w,w*.94,w]);orb('#fff0db',.44,hy-.12,0,[.16,.13,.21]);
  for(const s of [-1,1]){orb(fur,.02,hy+.23,s*.27,[.11,.21,.10]);orb('#edb7af',.055,hy+.22,s*.31,[.06,.13,.036]);orb('#e5aab3',.38,hy-.065,s*.23,[.06,.036,.024]);}
  orb('#514454',.60,hy-.082,0,[.041,.040,.057]);orb('#fff6e8',.623,hy-.064,.018,[.014,.012,.018]);
  if(shell)for(const s of [-1,1]){rod('#8a9b70',.14,hy+.40,s*.21,.026,.34,[s*.32,0,0]);orb('#edcf8f',.14,hy+.57,s*.26,[.057,.062,.055]);}
  if(army||shape==='spore'||shape==='sleep'){orb('#f3e2c3',.10,hy+.31,0,[army?.59:.46,.13,army?.57:.44]);orb(shape==='sleep'?'#a594c4':shape==='spore'?'#acb97e':'#d28a8d',.09,hy+.43,0,[army?.65:.49,.27,army?.63:.48]);
   for(let i=0;i<8;i++){const a=i*PI/4;orb('#fff1d7',.09+Math.cos(a)*.38,hy+.60-(i%2)*.055,Math.sin(a)*.39,[.078,.029,.062]);}}
  if(imp||beast)for(const s of [-1,1])cone('#d6c3db',.03,hy+.36,s*.21,.075,.26,[s*.2,0,-.2]);
 });
 const faces=G.foes.expressionMeshes('snail-'+shape,{c:[0,0,0],r:[w*1.05,w*.94,w*1.06],az:.68,el:.12,size:w*.27,style:'yellow',regional:true,mouth:'bow',mouthEl:-.32});
 for(const [name,geometry]of [['idle',faces.neutral],['focus',faces.angry],['hurt',faces.squeeze],['ko',faces.x]])parts.push({name,geometry,pivot:[0,0,0],parent:'head'});
 for(const s of [-1,1]){
  part('leg'+s,[0,.24,s*.24],({orb,rod})=>{for(const x of thorn||beast?[-.39,.26]:[0]){rod(fur,x,.22,s*.26,.08,.29);orb('#f5e6cd',x+.08,.08,s*.26,[.18,.083,.13]);}});
  part('arm'+s,[.08,.71,s*.37],({orb,rod,plate})=>{rod(fur,.13,.62,s*.39,.10,.31,[0,0,-.35]);orb('#f5e6cd',.23,.50,s*.42,[.13,.13,.12]);
   if(shell&&s>0){rod('#d6ba8a',.29,.72,s*.43,.045,.46,[0,0,-.2]);orb('#d4a6dc',.34,.97,s*.43,[.11,.13,.10]);}
  });
  if(bird||imp)part('wing'+s,[-.12,.98,s*.28],({orb,plate})=>{for(let i=0;i<8;i++){const col=i%2?'#b8aad5':'#9bbcd4';orb(col,-.18-i*.055,1.05+i*.015,s*(.38+i*.14),[.28,.09,.19]);plate('#eee2ed',-.18-i*.05,1.07,s*(.36+i*.14),[.26,.15,.74],[s*.3,0,0]);}});
 }
 return {parts,bird,shape};
}
function build(shape,scale=1){
 if(shape==='shinru')return twin(scale);
 if(!cache.has(shape))cache.set(shape,sculpt(shape));const spec=cache.get(shape),root=new T.Group(),body=new T.Group(),nodes=new Map(),faces=[];root.add(body);body.scale.setScalar(scale);
 const mat=G.look.vmat({instance:true,rough:.78,rim:.6}),faceMat=G.look.vmat({instance:true});
 for(const p of spec.parts){const mesh=new T.Mesh(p.geometry,p.parent?faceMat:mat);mesh.name=p.name;(p.parent?nodes.get(p.parent):body).add(mesh);
  if(p.parent){faces.push(mesh);mesh.visible=p.name==='idle';}else{mesh.position.fromArray(p.pivot);nodes.set(p.name,mesh);mesh.castShadow=true;G.look.outline(mesh,.014,'#554957');}}
 let pain=0,flash=0;const update=e=>{
  if(e.flashT>flash)pain=18;flash=e.flashT;if(pain>0)pain--;
  const t=e.animT||0,a=e.atk,load=!!e.pending,ko=e.dead,move=e.state==='move';
  body.rotation.set(0,e.face<0?PI+.38:-.38,ko?(e.deadT||0)*.012:load?.08:Math.sin(t*.09)*.018);
  body.position.y=spec.bird?.12+Math.sin(t*.10)*.06:move?Math.abs(Math.sin(t*.23))*.04:0;
  const squeeze=1-(e.rescuePose||0)*.38;body.scale.set(scale*(1+pain*.004),scale*squeeze*(1-pain*.003),scale);
  for(const f of faces)f.visible=f.name===(ko?'ko':pain?'hurt':a||load?'focus':'idle');
  for(const s of [-1,1]){nodes.get('leg'+s).rotation.z=move?Math.sin(t*.24+s)*.34:0;nodes.get('arm'+s).rotation.z=load?-.55:a?Math.sin((a.t||0)*.18)*.85:.08*Math.sin(t*.1+s);
   const wing=nodes.get('wing'+s);if(wing){wing.rotation.x=s*(.22+Math.sin(t*(a?.22:.10))*(a?.65:.22));wing.rotation.z=a?-.25:.06;}}
  mat.userData.uFlash.value=pain*.035;G.roundMoves?.marks(e);
 };
 return {root,shape,kit:{body,nodes},height:scale*(shape==='snail'?1.9:shape==='army'?1.9:1.7),radius:scale*.43,update,setAlpha(a){for(const m of [mat,faceMat]){m.transparent=a<1;m.opacity=a;}},dispose(){mat.dispose();faceMat.dispose();}};
}
function twin(scale){
 const rig=G.heroes.build('inu'),original=rig.update.bind(rig),dispose=rig.dispose.bind(rig),owned=[],oldRoot=rig.root,root=new T.Group();root.add(oldRoot);oldRoot.scale.setScalar(scale);rig.root=root;rig.shape='shinru';rig.heroId='shinru';rig.height*=scale;rig.radius*=scale;
 oldRoot.traverse(o=>{if(!o.isMesh||o.userData.isOutline||!o.geometry?.getAttribute('color'))return;const geo=o.geometry.clone();owned.push(geo);o.geometry=geo;const c=geo.getAttribute('color');for(let i=0;i<c.count;i++){const r=c.getX(i),g=c.getY(i),b=c.getZ(i);if(r>.55&&g>.42&&b>.25)c.setXYZ(i,.97,.97,1);}});
 const spikes=new T.Group();spikes.name='shinru-white-mane';rig.n.head.add(spikes);const fur=new T.MeshStandardMaterial({color:'#f7f6ff',roughness:.72}),hair=new T.ConeGeometry(.070,.30,7);owned.push(hair);
 for(let i=0;i<15;i++){const a=(i/14-.5)*PI*1.35,m=new T.Mesh(hair,fur);m.position.set(-.12,Math.cos(a)*.37+.10,Math.sin(a)*.32);m.rotation.x=-a;m.rotation.z=-.48;spikes.add(m);}
 const eyes=G.foes.expressionMeshes('shinru-eyes',{c:[0,0,0],r:[.34,.31,.35],az:.69,el:.12,size:.080,style:'yellow',eyeColor:'#a33b65',regional:true,mouth:'bow',mouthEl:-.32});
 const face=new T.Mesh(eyes.angry,G.look.vmat({instance:true}));face.name='shinru-sharp-eyes';rig.n.eyeP.add(face);
 rig.update=(e,dt)=>{const a=e.atk?.def||e.pending?.def,anim=e.dead?'ko':e.flashT>0?'hurt':e.pending?'charge':a?(a.heroAnim||'atk1'):e.state==='move'?'run':'idle';original({...e,anim,animLen:e.atk?a.len:30,animT:e.atk?.t??e.animT},dt);
  for(const k of ['eyes','eyesSq','eyesX','eyesHappy'])rig.n[k].visible=false;if(rig.n.halo)rig.n.halo.visible=false;face.visible=!e.dead&&e.flashT<=0;spikes.rotation.z=Math.sin((e.animT||0)*.11)*.025;
  G.roundMoves?.marks(e);
 };
 rig.dispose=()=>{for(const g of owned)g.dispose();fur.dispose();face.material.dispose();dispose();};return rig;
}
G.snailModels={build,shapes:['pangolin','dogbird','army','snail','shinru','thorn','spore','sleep','imp','beast']};
})();

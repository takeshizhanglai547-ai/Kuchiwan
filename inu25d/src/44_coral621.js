// Reference-guided 621: a soft bandaged puppy, red spiral eyes and a tiny antenna.
(function(){'use strict';
const G=window.G,T=window.THREE,PI=Math.PI;
let shared;
function forms(){
 if(shared)return shared;
 const sphere=new T.SphereGeometry(1,22,15),ring=new T.TorusGeometry(1,.012,5,40);
 const spiralPoints=[];
 for(let i=0;i<=100;i++){const u=i/100,a=u*PI*4.8,r=.012+.144*u;spiralPoints.push(new T.Vector3(.004,Math.sin(a)*r,Math.cos(a)*r));}
 const spiral=new T.TubeGeometry(new T.CatmullRomCurve3(spiralPoints),100,.009,5,false);
 const brow=new T.TubeGeometry(new T.CatmullRomCurve3([new T.Vector3(0,0,-.16),new T.Vector3(.025,.07,0),new T.Vector3(0,.02,.16)]),18,.026,7,false);
 const antenna=new T.TubeGeometry(new T.CatmullRomCurve3([new T.Vector3(-.02,2.07,0),new T.Vector3(-.09,2.27,0),new T.Vector3(-.03,2.47,0)]),16,.013,6,false);
 const crystal=new T.OctahedronGeometry(.11),blade=new T.OctahedronGeometry(1),tag=new T.PlaneGeometry(.34,.22);
 const canvas=document.createElement('canvas');canvas.width=128;canvas.height=80;
 const ctx=canvas.getContext('2d');ctx.fillStyle='#d9b48d';ctx.fillRect(0,0,128,80);ctx.fillStyle='#654b43';ctx.font='bold 46px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('621',64,43);
 const label=new T.CanvasTexture(canvas);label.colorSpace=T.SRGBColorSpace;
 shared={sphere,ring,spiral,brow,antenna,crystal,blade,tag,label};return shared;
}
function build(scale=1.85){
 const g=forms(),root=new T.Group(),body=new T.Group();root.name='coral-hound-621';root.add(body);
 // The outer root stays unscaled so phase dressing uses world-space dimensions.
 const size=scale/1.85;body.scale.setScalar(size);
 const owned=[];
 const material=(color,extra={})=>{const m=new T.MeshStandardMaterial({color,roughness:.78,...extra});owned.push(m);return m;};
 const white=material('#fff7ec'),seam=material('#d7ceca'),tan=material('#d8b28a'),ink=material('#44363e'),blush=material('#edb5b9');
 const red=material('#ff7e83',{emissive:'#c83042',emissiveIntensity:.35}),spiralMat=material('#a83948'),tongue=material('#e797a8');
 const tagMat=material('#ffffff',{map:g.label,side:T.DoubleSide});
 function mesh(geo,mat,parent,x,y,z,s,rot){const m=new T.Mesh(geo,mat);m.position.set(x,y,z);if(s)m.scale.set(...s);if(rot)m.rotation.set(...rot);parent.add(m);return m;}
 const plush=mesh(g.sphere,white,body,0,1.11,0,[.91,.98,.88]);plush.name='bandaged-body';G.look.outline(plush,.016,'#766470');
 const wraps=new T.Group();body.add(wraps);
 for(const dy of [-.65,-.35,-.04,.28,.56,.80]){
  const radius=Math.sqrt(1-(dy/.99)**2);
  mesh(g.ring,seam,wraps,0,1.11+dy,0,[radius*.925,radius*.895,1],[PI/2+.025,0,.025]);
 }
 const ears=[];
 for(const side of [-1,1]){
  const ear=mesh(g.sphere,tan,body,.04,1.62,side*.84,[.40,.49,.22],[side*.18,0,side*.07]);G.look.outline(ear,.012,'#896e66');ears.push(ear);
  mesh(g.sphere,white,body,.17,.19,side*.34,[.27,.20,.26]);
  mesh(g.sphere,blush,body,.785,1.14,side*.50,[.031,.067,.105]);
 }
 const earTag=mesh(g.tag,tagMat,body,.34,1.85,.94,[1,1,1],[0,PI/2-.3,-.15]);
 const eyes=new T.Group(),hurtEyes=new T.Group();body.add(eyes,hurtEyes);hurtEyes.visible=false;
 for(const side of [-1,1]){
  mesh(g.sphere,red,eyes,.824,1.48,side*.33,[.039,.185,.178]);
  mesh(g.spiral,spiralMat,eyes,.868,1.48,side*.33);
  mesh(g.brow,ink,body,.83,1.73,side*.33,[1,1,1],[side*.15,0,0]);
  const squeeze=mesh(g.brow,ink,hurtEyes,.865,1.48,side*.33,[.8,.70,.72],[PI,0,0]);squeeze.rotation.x+=side*.2;
 }
 for(const side of [-1,1])mesh(g.sphere,white,body,.873,1.19,side*.11,[.11,.105,.13]);
 mesh(g.sphere,ink,body,.98,1.28,0,[.045,.043,.058]);
 mesh(g.sphere,tongue,body,.905,1.05,0,[.03,.075,.062]);
 const paws=[];
 for(const side of [-1,1]){
  const paw=new T.Group();paw.position.set(.63,.82,side*.45);body.add(paw);
  mesh(g.sphere,white,paw,0,0,0,[.19,.19,.18]);mesh(g.ring,seam,paw,.035,0,0,[.17,.17,1],[0,PI/2,.3]);paws.push(paw);
 }
 mesh(g.sphere,tan,body,-.83,.61,.16,[.29,.14,.12],[0,0,.57]);
 mesh(g.antenna,ink,body,0,0,0);const tip=mesh(g.sphere,red,body,-.03,2.48,0,[.06,.06,.06]);tip.name='antenna-tip';
 const orbit=new T.Group();body.add(orbit);
 for(let i=0;i<6;i++){
  const a=i*PI/3;mesh(g.crystal,red,orbit,Math.cos(a)*1.12,1.1+Math.sin(a)*.53,Math.sin(a)*1.0,[.6,1.7,.7],[0,0,a*.5]);
 }
 const force=mesh(g.sphere,red,body,1.0,.87,0,[.18,.18,.18]);force.visible=false;
 const slash=mesh(g.blade,red,body,1.15,1.0,.55,[.09,.83,.13],[0,0,-.7]);slash.visible=false;
 let clock=0,pain=0,flash=0;
 const update=(e,dt=1/60)=>{
  clock+=dt*60;if(e.flashT>flash)pain=14;flash=e.flashT||0;pain=Math.max(0,pain-1);
  const t=e.atk?.t||0,pose=e.atk?.def.pose,charging=!!e.pending,ko=!!e.dead,k=ko?Math.min(1,(e.deadT||0)/35):0;
  const moving=Math.hypot(e.vx||0,e.vz||0)>.01,squish=pain/14*.09+(charging?.035:0);
  body.rotation.set(0,e.face<0?PI+.76:-.76,(ko?.9*k:pain/14*.09)*(e.face||1));
  earTag.position.z=e.face<0?-.94:.94;earTag.rotation.y=PI/2+(e.face<0?.3:-.3);
  body.position.y=(moving?Math.abs(Math.sin(clock*.24))*.075:Math.sin(clock*.06)*.018)+k*.06;
  body.scale.set(size*(1+squish+k*.09),size*(1-squish-k*.29),size*(1+squish));
  for(let i=0;i<2;i++){
   const paw=paws[i];paw.rotation.z=charging?-.35:pose==='cast'?-.55+Math.sin(t*.35)*.1:Math.sin(clock*.11+i)*.07;
   paw.position.x=.63+(e.atk?Math.sin(Math.min(1,t/Math.max(1,e.atk.def.len))*PI)*.18:0);
   ears[i].rotation.x=(i?1:-1)*(.18+Math.sin(clock*.10)*.045+k*.3);
  }
  eyes.visible=!ko&&pain<5;hurtEyes.visible=!eyes.visible;
  force.visible=!ko&&(charging||pose==='cast');slash.visible=!ko&&!!e.atk&&pose!=='cast';
  slash.rotation.z=-.7+(pose==='spin'?t*.30:Math.sin(t*.09)*.75);
  orbit.rotation.y=clock*(e._frenzyForm?.035:.017);orbit.visible=!ko;
  wraps.rotation.z=ko?k*.11:0;wraps.scale.setScalar(1+(e.rescuePose||0)*.12);
  tip.scale.setScalar(.06*(charging?1.0+Math.sin(clock*.25)*.2:1));
  white.emissive.set(pain?'#bda5ae':'#000000');white.emissiveIntensity=pain/14*.2;
  G.roundMoves.marks(e);
 };
 return {root,heroId:'621',st:{},shape:'bandaged621',kit:{body,arms:paws,faceGroups:{normal:eyes,hurt:hurtEyes}},height:2.58*size,radius:.85*size,update,
  referenceFeatures:['round-white-bandages','tan-floppy-ears','red-spirals','621-ear','antenna'],
  setAlpha(a){for(const m of owned){m.transparent=a<1;m.opacity=a;}},
  dispose(){root.removeFromParent();for(const m of owned)m.dispose();}};
}
G.coral621={build};
})();

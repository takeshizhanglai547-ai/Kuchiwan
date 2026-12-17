// Articulated figures from the scroll. Geometry belongs to the shared pattern,
// while face, cloth, weapon and phase animation belong to each actor.
(function(){'use strict';
const G=window.G,T=window.THREE,PI=Math.PI,store=new Map();
const fur=['#ec7660','#b58153','#c2d69f','#fff5e8','#fff3de'],cream='#fff1d2',ink='#4d3441',gold='#ffbf4f',rose='#ed918e';
function sew(i,boss){
 const geo=G.look.geo,parts=[],bear=i===1,dragon=i===2,hare=i===3,shiro=i===4,coat=fur[i],w=bear?.479:dragon?.44:.421,hy=dragon?.95:hare?1.17:1.06;
 let b;
 const add=(g,c,x,y,z,s,r)=>b.add(g,c,[x,y,z],r,s);
 const egg=(c,x,y,z,s,r)=>add(geo.sphere(1,14,9),c,x,y,z,s,r);
 const rod=(c,x,y,z,r,h,a)=>add(geo.cylinder(r,r,h,10),c,x,y,z,null,a);
 const point=(c,x,y,z,r,h,a)=>add(geo.cone(r,h,10),c,x,y,z,null,a);
 const ring=(c,x,y,z,r,t,a)=>add(geo.torus(r,t,6,22),c,x,y,z,null,a);
 function part(id,pivot,draw,parent){
  b=G.look.builder();draw();const geom=b.build();geom.translate(...pivot.map(k=>-k));geom.userData.shared=true;
  parts.push({id,pivot,geom,parent});
 }
 function flower(x,y,z,r,sign,c='#ffabc1'){
  for(let j=0;j<5;j++){const a=j*PI*.4;egg(c,x+Math.sin(a)*r*.52,y+Math.cos(a)*r*.52,z,[r*.34,r*.56,r*.18],[0,0,-a]);}
  egg(gold,x,y,z+sign*r*.17,[r*.27,r*.27,r*.18]);
 }
 part('torso',[0,0,0],()=>{
  const width=bear?.425:hare?.29:.35;
  egg(hare?'#b093d6':coat,-.04,.54,0,[dragon?.51:width,.393,width]);egg(cream,.135,.52,0,[.21,.3,.265]);
  if(!i){
   egg('#ffcf57',-.045,.424,0,[.37,.19,.375]);
   for(let k=0;k<10;k++){const a=k*PI/5;point('#694342',-.045+.356*Math.cos(a),.435,.36*Math.sin(a),.05,.167,[PI,0,.26]);}
   rod('#793e42',-.04,.565,0,.376,.08);egg(gold,.34,.56,0,[.036,.058,.071]);
  }else if(bear){
   egg('#d74839',.19,.641,0,[.239,.259,.365]);ring('#fa6855',0,.786,0,.38,.044,[PI/2,0,0]);
   for(const s of [-1,1])flower(.333,.63,s*.245,.088,s,cream);
  }else if(dragon){
   egg('#ebc475',-.29,.68,0,[.52,.47,.48]);egg('#39897e',-.32,.709,0,[.495,.475,.46]);
   for(const s of [-1,1])for(let k=0;k<3;k++)ring('#f3cd79',-.45+.215*k,.71+.135*(k%2),s*(.426-.05*(k===2)),.115,.018,[0,.22*(k-1),0]);
   for(let k=-4;k<=4;k++)egg('#fff9ec',.32-.02*k*k,.683+.007*k*k,k*.081,[.047,.048,.048]);
  }else if(hare){
   add(geo.cylinder(.24,.437,.51,18),'#9e84c0',-.01,.555,0);
   for(const s of [-1,1]){
    egg('#f4d5eb',.18,.712,s*.119,[.105,.27,.073],[s*-.42,0,-.29]);
    egg('#fcacaf',-.36,.52,s*.18,[.16,.15,.18],[s*.4,0,.6]);
    flower(.055,.393,s*.403,.079,s,cream);
   }
   rod('#f6b550',-.01,.501,0,.367,.105);
  }else{
   ring('#cf493e',0,.755,0,.305,.061,[PI/2,0,0]);egg(gold,.33,.673,0,[.11,.116,.122]);
   ring('#de8e39',.335,.675,0,.113,.014,[PI/2,0,0]);egg(ink,.435,.64,.024,[.013,.02,.017]);
  }
 });
 part('tail',[-.28,.43,0],()=>{
  egg(hare?cream:coat,-.448,.515,0,[.20,.123,.13],[0,0,-.5]);
  if(!hare){egg(cream,-.59,.638,0,[.134,.12,.127]);if(shiro)for(const s of [-1,1])flower(-.61,.675,s*.109,.079,s);}
 });
 part('head',[.091,hy,0],()=>{
  egg(coat,.091,hy,0,[w,w*.93,w]);egg(cream,.091+w*.72,hy-.117,0,[.173,.14,.246]);
  egg(ink,.091+w*.72+.148,hy-.062,0,[.054,.047,.069]);egg('#fff8e8',.091+w*.72+.19,hy-.045,.015,[.011,.012,.016]);
  for(const s of [-1,1]){
   egg(rose,.091+w*.56,hy-.074,s*w*.811,[.071,.035,.032],[0,s*-.49,.1]);
   if(bear){
    egg('#945639',-.076,hy+.295,s*.359,[.126,.148,.137]);
    egg('#efbb83',-.005,hy+.312,s*.406,[.079,.099,.085]);
   }else if(hare){
    egg(cream,-.014,hy+.486,s*.197,[.109,.393,.127],[s*.31,0,.47]);
    egg('#f2b6c3',.044,hy+.492,s*.231,[.062,.323,.074],[s*.31,0,.47]);
    flower(.062,hy+.286,s*.304,.117,s);
   }else{
    egg(!i?'#723f3a':dragon?'#91b69a':'#f0d4ad',-.06,hy+.055,s*.369,[.135,.243,.123],[s*.22,0,-.44]);
    if(!i){
     point(gold,.139,hy+.408,s*.207,.099,.264,[s*.23,0,.18]);
     rod('#c48348',.15,hy+.37,s*.197,.072,.022,[s*.23,0,.18]);
     point(cream,.48,hy-.183,s*.119,.032,.087,[PI,0,0]);
    }
    if(shiro&&boss)flower(.005,hy+.25,s*.339,.114,s);
   }
  }
  if(dragon){
   for(let j=-3;j<=3;j++){const h=j%2?.175:.111;
    rod('#ee806e',.072,hy+.38+h*.34,j*.081,.029,h,[j*.115,0,.1]);
    egg(j%2?'#fff1cf':'#ffb091',.06,hy+.4+h*.8,j*.092,[.047,.046,.049]);}
   egg(cream,.148,hy+.423,0,[.069,.106,.10]);
  }
  if(!boss){rod('#92ac73',.032,hy+.342,0,.283,.056);egg('#7b9961',.01,hy+.396,0,[.214,.033,.067],[0,.25,-.21]);}
 });
 for(const s of [-1,1]){
  part('leg'+s,[0,.32,s*.186],()=>{
   rod(coat,0,.232,s*.186,.098,.259);egg(cream,.054,.094,s*.186,[.169,.098,.123]);
   for(const k of [-1,0,1])egg('#e9c9ab',.19,.093,s*.186+k*.056,[.029,.033,.026]);
  });
  part('arm'+s,[.054,.693,s*.322],()=>{
   egg(hare?'#ccace2':coat,.116,.576,s*.364,[.125,bear?.244:.187,hare?.164:.119],[0,0,.40]);
   egg(bear?'#8c523e':cream,.197,.436,s*.392,[bear?.157:.125,.126,.127]);
   if(hare)flower(.114,.58,s*.512,.081,s);
   if(bear)for(const k of [-1,0,1])egg(cream,.316,.424,s*.393+k*.071,[.042,.037,.023]);
  });
 }
 if(boss&&i!==1)part('weapon',[.216,.448,.413],()=>{
  if(i===0){
   rod('#915445',.216,.593,.434,.047,.74);egg('#623f48',.218,1.056,.434,[.139,.352,.129]);
   for(const v of [.83,1.005,1.178])for(let k=0;k<5;k++){const a=k*PI*.4;egg(gold,.219+.118*Math.cos(a),v,.434+.121*Math.sin(a),[.036,.037,.036]);}
   rod(gold,.215,.743,.434,.095,.046);
  }else if(dragon){
   add(geo.rbox(.38,.245,.287,.034,2),'#b03a45',.28,.546,.446);
   add(geo.rbox(.407,.052,.306,.013,2),gold,.28,.588,.446);ring(gold,.28,.521,.597,.039,.011);
  }else if(hare){
   rod(gold,.248,.713,.432,.028,.81);
   add(geo.torus(.159,.037,7,24,PI*1.49),gold,.248,1.162,.432,null,[0,0,.78]);
   add(geo.star(.094,.5,.032),cream,.25,1.175,.431);
  }else{
   add(geo.cylinder(.176,.141,.194,14),'#bb8254',.249,.477,.452);
   for(const h of [.398,.464,.552])ring('#f0c989',.249,h,.452,.15+(h-.4)*.16,.014,[PI/2,0,0]);
   egg('#82797b',.249,.572,.452,[.157,.058,.155]);ring('#d19b6e',.249,.565,.452,.161,.016);
  }
 },'arm1');
 return {parts,w};
}
function build(i,boss){
 const key='tale-'+i+'-'+boss;if(!store.has(key))store.set(key,sew(i,boss));
 const {parts,w}=store.get(key),root=new T.Group(),body=new T.Group(),nodes=new Map(),coat=G.look.vmat({instance:true,rough:.78}),eyes=G.look.vmat({instance:true}),faces={};
 const ht=boss?[2.72,2.94,2.62,3.02,2.72][i]:1.50,k=ht/[1.62,1.55,1.55,1.99,1.485][i];root.add(body);body.scale.setScalar(k);
 for(const p of parts){
  const node=new T.Mesh(p.geom,coat),parent=nodes.get(p.parent)||body;
  node.position.fromArray(p.pivot);if(p.parent)node.position.sub(parent.position);
  node.name=p.id;node.castShadow=true;parent.add(node);nodes.set(p.id,node);G.look.outline(node,.011,'#58404b');
 }
 const head=nodes.get('head'),skin=G.foes.expressionMeshes(key,{c:[0,0,0],r:[w*1.05,w*.964,w*1.05],az:.682,el:.128,size:w*.267,style:'dot',regional:true,mouth:'bow',mouthEl:-.32});
 for(const [name,g]of [['idle',skin.neutral],['focus',skin.angry],['hurt',skin.squeeze],['ko',skin.x]]){
  const m=faces[name]=new T.Mesh(g,eyes);m.name=name;m.visible=name==='idle';head.add(m);
 }
 const kit={body,head,nodes,armL:nodes.get('arm-1'),armR:nodes.get('arm1'),legL:nodes.get('leg-1'),legR:nodes.get('leg1'),tail:nodes.get('tail'),weapon:nodes.get('weapon')};
 const shape=G.tales.chapters[i].shape;
 return {root,shape,kit,height:ht,radius:boss?.72:.41,
  update(e){
   const t=e.animT||0,moving=e.state==='walk'||e.state==='move',run=moving?Math.sin(t*.23):0,attack=!!e.atk||!!e.pending;
   body.position.y=(i===2?.087+.065*Math.sin(t*.10):.045*Math.abs(run));
   body.rotation.set(0,e.face<0?PI+.52:-.52,e.dead?Math.min(1.26,e.deadT*.051):Math.sin(t*.08)*.018);
   const press=e.rescuePose||0;body.scale.set(k*(1+.15*press),k*(1-.38*press),k);
   head.rotation.set(.027*Math.sin(t*.06),0,e.pending?.14:.04*Math.sin(t*.09));kit.tail.rotation.y=.41*Math.sin(t*.19);
   for(const s of [-1,1]){nodes.get('leg'+s).rotation.z=s*.40*run;nodes.get('arm'+s).rotation.z=-s*.34*run+.08;}
   if(kit.weapon)kit.weapon.rotation.z=i===0?.29:0;
   for(const [name,f]of Object.entries(faces))f.visible=name===(e.dead?'ko':e.flashT>0?'hurt':attack||e.phase?'focus':'idle');
   coat.userData.uFlash.value=e.flashT>0?.34:0;G.roundMoves.marks(e);
  },
  setAlpha(a){for(const m of [coat,eyes]){m.transparent=a<1;m.opacity=a;}},
  dispose(){coat.dispose();eyes.dispose();}
 };
}
G.taleModels={build};
})();

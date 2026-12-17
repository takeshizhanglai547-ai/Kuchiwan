// The same caster role takes on a local costume. Shape and colour are selected
// when spawned, so a stage transition can't change an existing actor's outfit.
(function(){
'use strict';
const G=window.G,T=window.THREE,F=G.foes,H=F.h,PI=Math.PI,cache=new Map();
const themes=[
 // name, fur, robe colour, crest and silk per destination
 ['こもれび','#e9bc87','#427f77',[
  ['sprout','#84c44b'],['lantern','#ff8859'],['moon','#ffe580'],
  ['crystal','#97d7ff'],['wings','#eff6f8'],['snow','#b8e7fa'],
  ['crown','#ffc23b'],['fan','#e97f86'],['fire','#fa5746']]],
 ['はなむし','#fff1a8','#8661a7',[
  ['bloom','#ff91c1'],['honey','#ffa529'],['web','#c9d1ff'],['horn','#abd683'],['wings','#efa4d8']]],
 ['ほしよみ','#b7f1e0','#5355ac',[
  ['planet','#5de3dc'],['star','#fada62'],['crystal','#fa81b9'],['crown','#96c7ff']]],
 ['しおかぜ','#f3d7b5','#288d9e',[
  ['bolt','#fff472'],['shell','#ffaeac'],['fire','#ae87eb']]],
 ['ふだよみ','#f2d4ae','#713857',[
  ['fire','#fc7048'],['fan','#f8aa59'],['sprout','#72d9ad'],['lotus','#a7b2ff'],
  ['snow','#c1faff'],['horn','#deb067'],['moon','#f9da5b'],['coins','#d94a51'],
  ['wings','#86dbec'],['lantern','#9fca99'],['bolt','#ff8661']]],
 ['ギア','#d2ddd9','#456581',[
  ['gear','#e18b4d'],['bolt','#e9d554'],['wings','#50e8e4'],['fire','#ff6848'],['crystal','#ff78a2']]],
 ['さんご','#f4c28f','#b55075',[
  ['shell','#ffd0b0'],['sprout','#9cda64'],['star','#b4abff'],['coral','#ff755c'],
  ['moon','#ffeaa8'],['bloom','#ffb1d3'],['lantern','#71e1da'],['fire','#ff9b3e'],['planet','#fa707d']]],
 ['こけもも','#edccec','#557c54',[
  ['horn','#a7d863'],['wings','#fff1d1'],['cap','#ef5a5a'],['spiral','#d695e6'],['moon','#d4f4ff']]],
 ['えまき','#ffe5b2','#396a78',[
  ['peach','#ff8da2'],['bear','#e99546'],['shell','#fa7265'],['bamboo','#87c551'],['bloom','#ffb1ce']]]
];
const gold='#ffe18c',ivory='#fff6d8',dark='#613d4c';
const faces=['idle','focus','hurt','ko'];
function geometry(key,draw){
 let geo=cache.get(key);
 if(geo)return geo;
 const g=G.look.geo,b=G.look.builder();
 const oval=(c,p,s,r)=>b.add(g.sphere(1,10,8),c,p,r,s),
       box=(c,p,s,r)=>b.add(g.rbox(1,1,1,.10,2),c,p,r,s),
       rod=(c,p,r,h,rot)=>b.add(g.cylinder(1,1,1,10),c,p,rot,[r,h,r]),
       torus=(c,p,r,t,rot,arc)=>b.add(g.torus(r,t,6,18,arc),c,p,rot);
 draw({g,b,oval,box,rod,torus});geo=b.build();geo.userData.shared=true;cache.set(key,geo);return geo;
}
// Local coordinates put the crest in the camera-facing xy plane. One drawing
// becomes the headdress ornament, staff finial or illuminated book cover.
function emblem(symbol,c){
 return geometry('crest-'+symbol+c,({g,b,oval,rod,box,torus})=>{
  const pair=[-1,1];
  function fan(n,width,height){
   for(let i=0;i<n;i++){
    const a=(i/(n-1)-.5)*width;
    oval(i%2?ivory:c,[Math.sin(a)*height*.42,Math.cos(a)*height*.42-.045,0],[.052,height*.6,.046],[0,0,-a]);
   }
   oval(gold,[0,-.05,.043],[.056,.055,.035]);
  }
  switch(symbol){
   case 'sprout': case 'wings':
    for(const s of pair)for(let i=0;i<(symbol==='wings'?3:1);i++)
     oval(i===1?ivory:c,[s*(.11-i*.01),.04-i*.065,0],[.079-i*.009,.172-i*.023,.051],[0,0,-s*(.85+i*.27)]);
    oval(gold,[0,-.018,.026],[.055,.076,.063]);break;
   case 'moon':
    torus(c,[0,.065,0],.154,.054,[0,0,PI*.94],PI*1.12);
    b.add(g.star(.068,.48,.027,4),ivory,[0,.079,.02]);break;
   case 'crystal':
    for(let i=-1;i<=1;i++)for(const s of pair)b.add(g.cone(.085,.172,5),i===0?c:ivory,[i*.109,.088*s-(i?.06:0),0],[s<0?PI:0,0,-.33*i],i?.71:1);break;
   case 'snow': case 'star':
    b.add(g.star(.19,.46,.05,symbol==='star'?5:6),c);
    if(symbol==='snow')for(let i=0;i<3;i++)box(ivory,[0,0,.035],[.026,.38,.026],[0,0,i*PI/3]);
    oval(gold,[0,0,.044],[.05,.05,.041]);break;
   case 'crown':
    for(let i=-1;i<=1;i++){
     b.add(g.cone(.094,.23,6),c,[i*.115,.017,0],[0,0,-i*.31]);
     oval(ivory,[i*.157,.146,0],[.038,.038,.04]);
    }
    box(gold,[0,-.09,.008],[.365,.062,.14]);break;
   case 'fan':fan(9,2.55,.225);break;
   case 'shell':fan(7,1.99,.215);break;
   case 'lotus':
    for(let i=-2;i<=2;i++)oval(Math.abs(i)===1?ivory:c,[i*.072,.065-Math.abs(i)*.04,0],[.073,.139,.039],[0,0,-i*.62]);break;
   case 'fire':
    for(let i=-1;i<=1;i++){
     oval(c,[i*.078,0,0],[.082,i?.11:.168,.073],[0,0,-i*.42]);
     b.add(g.cone(.074,.147,8),c,[i*.11,i?.09:.176,0],[0,0,-i*.29]);
    }
    oval(gold,[0,-.027,.068],[.074,.095,.034]);break;
   case 'bloom':
    for(let i=0;i<5;i++){
     const a=i*PI*.4;oval(c,[.119*Math.sin(a),.119*Math.cos(a),0],[.082,.112,.056],[0,0,-a]);
    }
    oval(gold,[0,0,.045],[.084,.084,.055]);break;
   case 'honey':
    for(let i=0;i<3;i++){const a=i*PI*2/3;rod(i?c:gold,[Math.sin(a)*.11,Math.cos(a)*.11,0],.105,.097,[PI/2,0,0]);}break;
   case 'web':
    for(let i=0;i<4;i++)box(ivory,[0,0,0],[.022,.385,.022],[0,0,i*PI/4]);
    for(const r of [.09,.169])torus(c,[0,0,.014],r,.018);
    oval(dark,[0,0,.034],[.047,.059,.048]);break;
   case 'horn':
    for(const s of pair){
     oval(c,[.108*s,.012,0],[.055,.174,.065],[0,0,-s*.29]);
     b.add(g.cone(.062,.148,7),gold,[s*.115,.186,0],[0,0,s*.45]);
    }
    oval(ivory,[0,-.062,.025],[.094,.086,.045]);break;
   case 'planet':
    oval(c,[0,0,0],[.145,.145,.145]);torus(gold,[0,0,0],.225,.024,[1.15,.35,0]);
    oval(ivory,[-.053,.064,.123],[.026,.026,.026]);break;
   case 'bolt':
    for(const s of pair)box(c,[.031*s,.079*s,0],[.082,.213,.067],[0,0,-.58]);
    box(ivory,[0,0,.002],[.19,.066,.066]);break;
   case 'coins':
    for(const i of [-1,0,1])for(const s of pair)torus(gold,[i*.125,s*.064,0],.048,.021);
    box(c,[0,0,-.03],[.414,.277,.025]);break;
   case 'lantern':
    oval(c,[0,0,0],[.133,.166,.125]);
    for(const s of pair)rod(dark,[0,s*.15,0],.098,.042);
    box(gold,[0,0,.12],[.055,.145,.024]);break;
   case 'gear':
    torus(c,[0,0,0],.124,.044);
    for(let i=0;i<8;i++){
     const a=i*PI/4;box(c,[.16*Math.sin(a),.16*Math.cos(a),0],[.06,.086,.071],[0,0,-a]);
    }
    oval(gold,[0,0,0],[.066,.066,.076]);break;
   case 'coral':
    for(let i=-1;i<=1;i++){
     rod(c,[i*.107,.025,0],.041,i?.24:.36,[0,0,-i*.42]);
     oval(ivory,[i*.158,i?.15:.214,0],[.05,.05,.05]);
    }
    oval(c,[0,-.08,0],[.136,.065,.058]);break;
   case 'cap':
    oval(ivory,[0,-.049,0],[.082,.127,.083]);oval(c,[0,.079,0],[.202,.119,.178]);
    for(let i=-1;i<=1;i++)oval(ivory,[i*.103,.115,.156-Math.abs(i)*.029],[.039,.042,.027]);break;
   case 'spiral':
    oval(c,[0,0,0],[.187,.178,.103]);torus(ivory,[0,0,.09],.124,.025,[0,0,-1],PI*1.72);
    torus(ivory,[.027,0,.106],.061,.019,[0,0,.68],PI*1.46);break;
   case 'peach':
    for(const s of pair){
     oval(c,[s*.071,.013,0],[.128,.153,.114],[0,0,-s*.41]);
     oval('#6cab67',[s*.113,-.118,.027],[.116,.05,.075],[0,0,.32*s]);
    }
    b.add(g.cone(.116,.137,9),c,[0,.126,0]);break;
   case 'bear':
    for(const s of pair)oval(c,[s*.131,.10,0],[.083,.083,.05]);
    oval(c,[0,0,0],[.17,.155,.11]);oval(ivory,[0,-.045,.082],[.094,.065,.053]);
    for(const s of pair)oval(dark,[s*.071,.03,.10],[.018,.022,.013]);
    oval(dark,[0,-.021,.14],[.028,.021,.015]);break;
   case 'bamboo':
    for(let i=-1;i<=1;i++){const y=i?0:.044;rod(c,[i*.093,y,0],.048,i?.282:.37);
     for(const s of pair)rod(gold,[i*.093,y+.086*s,0],.052,.021);}
    for(const s of pair)oval('#6faf68',[s*.15,.101,0],[.048,.13,.033],[0,0,-s*.81]);break;
   default:throw Error('Unknown caster crest '+symbol);
  }
 });
}
// Regional silhouettes stay recognizable even at the scale of a phone.
function hat(lap,chapter,role,cloth,c){
 const mage=role==='mage',v=(chapter-1)%3,lo=mage?cloth:c,hi=mage?c:cloth;
 return geometry('hat-'+lap+'-'+chapter+'-'+role,({g,b,oval,box,rod,torus})=>{
  const pair=[-1,1];
  const ring=(y,r,color)=>torus(color,[0,y,0],r,.026,[PI/2,0,0]);
  switch(lap){
   case 1: // Crooked velvet hats, with the summoner in a bell-shaped bonnet.
    oval(lo,[-.028,.256,0],[.458+.047*v,.064,.491+.021*v]);
    if(mage)b.add(g.cone(.31,.50+.061*v,14),lo,[-.104,.49,0],[0,0,.34]);
    else oval(lo,[-.047,.347,0],[.344,.198+.028*v,.346]);
    rod(hi,[0,.329,0],.318,.083);ring(.294,.328,gold);break;
   case 2: // A flower cup, proboscis-like antennae and pairs of wings.
    for(let i=0;i<7;i++){const a=2*PI*i/7;
     oval(i%2?ivory:lo,[.24*Math.cos(a),.298,.24*Math.sin(a)],[.175,.106,.151]);}
    for(const s of pair){
     rod(dark,[-.12,.478,s*.318],.021,.462,[s*.63,0,.14]);
     oval(hi,[-.149,.661,s*.454],[.076,.072,.076]);}
    break;
   case 3: // A low flying saucer or tall, orbiting glass beacon.
    oval(lo,[0,.309,0],[.51,.096,.523]);oval(hi,[0,.38,0],[.324,.141,.343]);
    ring(.299,.50,ivory);ring(.39,.32,gold);
    for(let i=0;i<9;i++){const a=i*2*PI/9;oval(i%2?gold:hi,[.465*Math.sin(a),.32,.468*Math.cos(a)],[.046,.038,.048]);}
    if(!mage)torus(ivory,[-.056,.515,0],.494,.024,[1.36,.38,0]);
    break;
   case 4: // A sea-foam diadem with scalloped pearl fins.
    for(let i=-3;i<=3;i++)
     oval(i%2?lo:hi,[-.095,.398,i*.112],[.155,.257-.03*Math.abs(i),.118],[i*.285,0,.32]);
    for(const s of pair)for(let j=0;j<3;j++)
     oval(ivory,[.194-j*.131,.285,s*(.262+.06*j)],[.071,.073,.072]);break;
   case 5: // Onmyoji court cap, folded tails and red-stamped ofuda.
    rod(lo,[0,.315,0],.35,.121);ring(.273,.35,gold);
    b.add(g.cylinder(.112,.256,mage?.437:.275,10),lo,[-.069,mage?.553:.437,0],[0,0,.31]);
    for(const s of pair){
     box(hi,[-.273,.289,s*.319],[.217,.101,.38],[s*.24,s*.385,0]);
     box(ivory,[-.018,.192,s*.435],[.134,.336,.033],[s*.116,0,-.23]);
     for(let j=0;j<3;j++)box('#c74c51',[-.029+.013*j,.125+j*.052,s*.461],[.073,.022,.02],[0,0,-.23]);}
    break;
   case 6: // Riveted engineer's helmet, earpieces and antenna.
    oval(lo,[-.043,.243,0],[.416,.218,.436]);
    box(hi,[.25,.281,0],[.352,.078,.526],[0,0,.064]);
    rod(dark,[-.304,.49,-.05],.023,.412,[0,0,.17]);
    oval(hi,[-.342,.713,-.05],[.075,.074,.075]);
    for(const s of pair){
     rod(lo,[-.176,.06,s*.355],.184,.184,[PI/2,0,0]);
     rod(hi,[-.176,.06,s*.445],.121,.103,[PI/2,0,0]);
     rod(ivory,[-.176,.06,s*.498],.062,.038,[PI/2,0,0]);}
    break;
   case 7: // Tropical palm leaves and a plaited headband.
    for(let i=-2;i<=2;i++)
     oval(i%2?'#4fa48a':'#8dbf6c',[-.195,.373,i*.136],[.116,.30-.038*Math.abs(i),.116],[i*.376,0,.57]);
    rod(lo,[0,.259,0],.375,.108);ring(.217,.368,gold);
    for(const s of pair)oval(hi,[-.113,.263,s*.378],[.098,.114,.090]);break;
   case 8: // Toadstool parasol dotted with star-white spots.
    oval(ivory,[-.058,.277,0],[.487,.091,.494]);
    oval(lo,[-.07,.34,0],[.508,.226+.03*v,.514]);
    for(let i=0;i<6;i++){const a=i*PI/3;oval(i%2?ivory:hi,[-.081+.33*Math.sin(a),.492,.33*Math.cos(a)],[.092,.048,.092]);}
    break;
   case 9: // Woven travelling hats, folded paper tassels and a braided rim.
    b.add(g.cone(mage?.57:.51,mage?.336:.205,16),'#e7b767',[0,mage?.433:.365,0]);
    ring(.27,mage?.542:.497,lo);ring(.33,mage?.461:.337,'#ffdf92');
    for(const s of pair){
     rod(hi,[-.117,.089,s*.449],.019,.349);
     oval(gold,[-.117,-.08,s*.449],[.054,.052,.053]);
     b.add(g.cone(.071,.159,9),hi,[-.117,-.17,s*.449]);}
  }
 });
}
function blueprint(lap,role,chapter){
 const [_,fur,cloth,looks]=themes[lap-1],familiar=role==='familiar',mage=role==='mage';
 const [symbol,c]=looks[chapter-1]||looks[0],parts=[];
 const part=(name,pivot,geo,parent,scale=1,tilt=0)=>parts.push({name,pivot,geo,parent,scale,tilt});
 part('torso',[0,.49,0],geometry('robe-'+lap+role,({g,b,oval,box,torus})=>{
  oval(cloth,[0,0,0],[.34,.39,.33]);oval(ivory,[.21,.03,0],[.14,.225,.215]);
  b.add(g.cylinder(.213,.381,.255,12),cloth,[0,-.102,0]);
  torus(gold,[0,-.224,0],.364,.026,[PI/2,0,0]);
  for(const s of [-1,1]){
   if(lap===2||lap===7||familiar)oval(lap===2?'#ffe4ec':'#a9e2cd',[-.242,.104,s*.33],[.106,.256,.207],[s*.64,0,.314]);
   if(lap===5||lap===9)box('#e5d1bb',[-.177,.127,s*.254],[.257,.345,.211],[s*.21,0,.425]);
  }
  if(!mage&&!familiar)oval('#7e4c69',[-.197,.033,0],[.212,.303,.374],[0,0,-.24]);
 }));
 if(!familiar)part('collar',[0,.196,0],geometry('collar-'+c+'-'+chapter,({g,b,oval,box})=>{
  oval(c,[0,0,0],[.355,.079,.37]);oval(gold,[.347,-.061,0],[.055,.079,.066]);
  const cut=(chapter-1)%4;
  if(cut===0){ // ribbon cape
   for(const s of [-1,1])oval(c,[-.316,-.188,s*.147],[.09,.308,.199],[s*.15,0,-.40]);
  }else if(cut===1){ // striped travelling apron
   b.add(g.cylinder(.31,.392,.267,12),c,[0,-.267,0]);
   b.add(g.cylinder(.347,.367,.044,12),ivory,[0,-.286,0]);
   for(const s of [-1,1])box(gold,[.298,-.258,s*.192],[.036,.273,.052],[0,0,.23]);
  }else if(cut===2){ // pleated shoulder cape
   for(let i=0;i<8;i++){const a=i*PI/4;
    oval(i%2?c:ivory,[.288*Math.cos(a),-.082,.288*Math.sin(a)],[.117,.156,.117]);}
  }else{ // cloud-white ruff, long sash and tails
   for(let i=0;i<9;i++){const a=i*2*PI/9;
    oval(ivory,[.309*Math.cos(a),-.024,.309*Math.sin(a)],[.084,.078,.084]);}
   for(const s of [-1,1])box(c,[-.323,-.132,s*.123],[.452,.094,.118],[0,s*.51,.416]);
  }
 }),'torso');
 part('head',[.03,1.07,0],geometry('fur-'+lap,({oval})=>{
  oval(fur,[0,0,0],[.40,.37,.39]);oval(ivory,[.29,-.12,0],[.16,.11,.22]);
  oval('#4e3a4a',[.435,-.075,0],[.035,.032,.047]);
  for(const s of [-1,1]){
   oval(fur,[-.169,.107,s*.295],[.12,.204,.112],[s*.31,0,.25]);
   oval('#efa5ba',[.28,-.075,s*.25],[.053,.032,.027]);
  }
 }));
 if(!familiar){
  part('hat',[0,0,0],hat(lap,chapter,role,cloth,c),'head');
  const top=[0,mage?.808:.587,.538,.643,.513,.52,.593,.522,.623,mage?.64:.532][lap];
  part('diadem',[lap===1&&mage?-.175:.136,top,.192],emblem(symbol,c),'head',mage?1.10:.88,.42);
 }
 for(const side of [-1,1]){
  part('leg'+side,[0,.26,side*.22],geometry('boots-'+lap,({oval,rod})=>{
   rod(fur,[0,-.07,0],.075,.17);oval(ivory,[.06,-.18,0],[.16,.08,.13]);
  }));
  part('arm'+side,[.02,.78,side*.34],geometry('sleeve-'+lap,({oval,rod})=>{
   rod(cloth,[.04,-.08,0],.097,.23,[0,0,.28]);oval(ivory,[.08,-.22,0],[.11,.12,.105]);
  }));
 }
 if(!familiar){
  if(mage){
   part('staff',[.10,-.20,.03],geometry('staff-'+lap,({oval,rod,torus})=>{
    const stem=lap===6?'#64738a':lap===9?'#659156':'#875438';
    rod(stem,[.20,.149,0],.035,1.10,[0,0,-.931]);
    for(const side of [-1,1])oval(gold,[.20+.441*side,.149+.328*side,0],[.064,.074,.058]);
    torus(gold,[.827,.615,0],.19,.021,[0,.11,0]);
   }),'arm1');
   part('finial',[.827,.615,0],emblem(symbol,c),'staff',.719,.11);
  }else{
   part('book',[.10,-.20,.03],geometry('book-'+lap,({box})=>{
    box(cloth,[.12,.02,0],[.451,.094,.439],[0,0,-.24]);
    box(ivory,[.13,.077,0],[.41,.067,.402],[0,0,-.24]);
    for(const z of [-.12,.12])box('#b99c9d',[.16,.118,z],[.16,.015,.02],[0,0,-.24]);
    box(gold,[.13,.022,.223],[.347,.023,.011],[0,0,-.24]);
   }),'arm1');
   part('rune',[.174,.308,.118],emblem(symbol,c),'book',.743,.26);
  }
 }else for(const s of [-1,1])part('wing'+s,[-.19,.78,s*.24],geometry('wing-'+s,({oval})=>{
  for(let j=0;j<3;j++)oval('#eee0ea',[-.06-j*.05,.05+j*.035,s*(.10+j*.08)],[.18,.06,.14]);
 }));
 const set=F.expressionMeshes('mystic',{c:[0,0,0],r:[.405,.375,.395],az:.67,el:.12,size:.085,style:'dot',regional:true,mouth:'bow',mouthEl:-.34});
 for(const [name,geo]of [['idle',set.neutral],['focus',set.angry],['hurt',set.squeeze],['ko',set.x]])part(name,[0,0,0],geo,'head');
 return parts;
}
function build(lap,role,chapter){
 const stage=G.stage?.info;
 chapter=chapter||((stage?.lap||1)===lap&&(stage?.chapter||stage?.no))||1;
 const root=new T.Group(),body=new T.Group(),nodes=new Map(),mat=G.look.vmat({instance:true,rough:.75}),faceMat=G.look.vmat({instance:true});
 root.add(body);root.name='mystic-'+lap+'-'+role+'-'+chapter;
 for(const p of blueprint(lap,role,chapter)){
  const face=faces.includes(p.name),o=new T.Mesh(p.geo,face?faceMat:mat);
  o.name=p.name;o.position.fromArray(p.pivot);o.scale.setScalar(p.scale);o.rotation.y=p.tilt;
  (p.parent?nodes.get(p.parent):body).add(o);nodes.set(p.name,o);
  if(face)o.visible=p.name==='idle';else{o.castShadow=true;G.look.outline(o,.014,'#554957');}
 }
 const kit={body,nodes};
 return {root,kit,height:1.92,radius:.40,modelVersion:3,update(e){
  nodes.get('head').rotation.y=-.27;
  body.rotation.set(0,e.face<0?PI+.65:-.65,0);body.scale.set(1,1,e.face<0?-1:1);
  body.position.y=Math.sin(G.time.tick*.07)*.015;
  const walking=e.state==='move',swing=walking?Math.sin(G.time.tick*.23)*.48:0;
  for(const s of [-1,1]){
   nodes.get('leg'+s).rotation.z=s*swing;nodes.get('arm'+s).rotation.z=-s*swing*.45;
   const wing=nodes.get('wing'+s);if(wing)wing.rotation.x=Math.sin(G.time.tick*.17)*.25;
  }
  const rune=nodes.get('rune');if(rune)rune.position.y=.308+Math.sin(G.time.tick*.096)*.045;
  const face=e.dead?'ko':e.hurtFaceUntil>G.time.tick||e.flashT>0?'hurt':e.pending||e.atk?'focus':'idle';
  for(const k of faces)nodes.get(k).visible=k===face;
  if(e.dead)body.rotation.z=-1.15;mat.userData.uFlash.value=faceMat.userData.uFlash.value=e.flashT>0?.45:0;
 },setAlpha(a){for(const m of [mat,faceMat]){if(m.transparent!==(a<1)){m.transparent=a<1;m.needsUpdate=true;}m.opacity=a;}},dispose(){mat.dispose();faceMat.dispose();}};
}
function aimShot(e,angle=0){const t=H.target(e);if(!t)return;const dx=t.x-e.x,dz=t.z-e.z,dist=Math.max(.1,Math.hypot(dx,dz)),speed=.14,a=Math.atan2(dz,dx)+angle;H.shoot(e,{kind:'ball',x:e.x+e.face*.40,y:e.y+1.0,z:e.z,vx:Math.cos(a)*speed,vz:Math.sin(a)*speed,vy:(t.y+.6-e.y-1)/Math.max(12,dist/speed),r:.18,dmg:7,life:75,power:1,stun:14,kb:.055,hitKind:'magic'});}
const bolt={id:'mystic_staff_pair',pose:'cast',anim:'shoot',len:44,recover:92,motion:[{at:9,kind:'shot'},{at:21,kind:'shot'}],fn(e,t){if(t===9||t===21)aimShot(e,t===9?-.025:.025);}};
const sigil={id:'mystic_sigil',pose:'cast',anim:'cast',len:55,recover:110,motion:[{at:8,kind:'call'},{at:36,kind:'zone'}],fn(e,t){if(t===8){const p=H.target(e);if(p)e.sigilPoint={x:p.x,z:p.z,y:G.platforms?.floorAt(p.x,p.z,p.y+.05)??0};if(e.sigilPoint){const q=e.sigilPoint;G.fx?.burst?.('ring',q.x,q.y+.05,q.z,{color:'#e5b3db',scale:.8,life:28,flat:true});}}if(t===36&&e.sigilPoint){const q=e.sigilPoint;G.combat.area({owner:e,team:1,...q,r:.72,zr:.65,y0:0,y1:1.1,dmg:8,dur:5,power:1,kind:'magic',fx:'sparkle',color:'#e5c7ed'});}}};
function summon(e){const live=G.world.ents.filter(a=>a.summonedBy===e&&!a.dead&&!a.removed);const total=G.world.ents.filter(a=>a.summonedBy&&!a.dead&&!a.removed);if(live.length>=2||total.length>=4||(e.summonCount||0)>=3)return;const pet=H.spawnMinion('mysticFamiliar',e.x+e.face*.85,e.z,{entrance:'burrow'});if(pet){pet.summonedBy=e;pet.ignoreForClear=true;pet.familiarAge=0;e.summonCount=(e.summonCount||0)+1;G.bus.emit('mysticSummon',{ent:e,pet});}}
const ritual={id:'mystic_book_ritual',pose:'cast',anim:'cast',len:62,recover:138,motion:[{at:18,kind:'call'},{at:32,kind:'call'}],fn(e,t){if(t===18||t===32)summon(e);}};
const nip={id:'familiar_paw_swat',anim:'swipe',len:26,recover:74,hits:[{at:11,dur:3,x0:0,x1:.95,zr:.5,y0:0,y1:1.2,dmg:4,kind:'blunt',power:1}]};
const roster=[];for(let lap=1;lap<=themes.length;lap++){const mage='mysticMage'+lap,summoner='mysticSummoner'+lap;roster.push({mage,summoner});for(const role of ['mage','summoner'])F.define(role==='mage'?mage:summoner,{name:themes[lap-1][0]+(role==='mage'?'の魔法わんこ':'の召喚わんこ'),hp:role==='mage'?48:62,spd:.034,height:1.85,radius:.40,squad:'ranged',score:190,xp:15,build:()=>build(lap,role),ai(e){const p=H.target(e);if(!p)return H.stop(e);H.face(e,p);if(H.dist(e,p)>5.2)return H.walkTo(e,p.x-e.face*3.6,p.z);H.stop(e);if(e.cool>0||!H.token(e))return;const i=e.spellIndex||0;const canCall=role==='summoner'&&(e.summonCount||0)<3&&G.world.ents.filter(a=>a.summonedBy===e&&!a.dead&&!a.removed).length<2;const move=canCall?ritual:i%2?sigil:bolt;if(H.attack(e,move,role==='summoner'?42:34))e.spellIndex=i+1;}});}
F.define('mysticFamiliar',{name:'ふわふわ使い魔わんこ',hp:18,spd:.047,height:1.40,radius:.32,score:30,xp:2,build:()=>build(G.stage?.info?.lap||1,'familiar'),ai(e){if((e.familiarAge=(e.familiarAge||0)+1)>420||!e.summonedBy||e.summonedBy.dead){e.scared=true;e.giveUpT=1;return;}const p=H.target(e);if(!p)return H.stop(e);H.face(e,p);if(H.dist(e,p)>1.2)return H.walkTo(e,p.x-e.face*.8,p.z);H.stop(e);if(!e.cool&&H.token(e))H.attack(e,nip,28);}});
G.mysticFoes={forLap:lap=>roster[Math.max(0,Math.min(roster.length-1,lap-1))],build,moves:{bolt,sigil,ritual,nip},summon};
})();

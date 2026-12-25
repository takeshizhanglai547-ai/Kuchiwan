// Wardrobe meshes share the hero's flash/fade material. Only decorative geometry
// changes: the original face animation, joints, trail anchors and bounds survive.
(function(){
'use strict';
const G=window.G, T=window.THREE, PI=Math.PI, HP=PI/2, TAU=2*PI;
const meshes=new Map(), previews=new Map(), both=[-1,1], slots=['head','chest','legs','cape'];
const gold='#ffcf63', cream='#fff5de', pink='#ff939f', ink='#4b2d38';
const signature=o=>o.costume?o.costume.id:slots.map(k=>o[k]?.id||'').join('|');

// Build one vertex-coloured mesh per moving piece. No geometry is constructed
// during combat. Left/right limbs use the same geometry in joint-local space.
function artwork(item, part){
  const key=item.id+'/'+part;
  if(meshes.has(key))return meshes.get(key);
  const {series:s,color:c,trim:e}=item;
  const green=s==='sprout', sakura=s==='sakura', moon=s==='moon', sun=s==='sun';
  const crest=['pearl','bat','ice','tiger','jade'].indexOf(s);
  const rabbit=s==='rabbit', frog=s==='frog', bear=s==='bear', fox=s==='fox';
  const b=G.look.builder(), g=G.look.geo;
  const add=(geo,col,pos,rot,scale)=>b.add(geo,col,pos,rot,scale);
  const puff=(col,x,y,z,a,h=a,w=a,rot)=>add(g.sphere(1,14,9),col,[x,y,z],rot,[a,h,w]);
  const dot=(col,x,y,z,r)=>add(g.sphere(r,9,6),col,[x,y,z]);
  const band=(col,r,y,t=.014,x=0,wide=1)=>add(g.torus(r,t,6,24),col,[x,y,0],[HP,0,0],[1,wide,1]);
  const cone=(col,top,base,height,x,y,z,rot,scale)=>add(g.cylinder(top,base,height,20),col,[x,y,z],rot,scale);
  // A piping seam with a constant width along a curve.
  function seam(col,r,points){
    const line=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));
    const geo=new T.TubeGeometry(line,Math.max(6,points.length*2),r,6,false);
    add(geo,col);geo.dispose();
  }
  function flower(x,y,z,r,col=cream){
    for(let k=0;k<5;k++){
      const a=k*TAU/5;
      puff(col,x,y+r*.6*Math.cos(a),z+r*.6*Math.sin(a),.28*r,.6*r,.4*r,[a,0,0]);
    }
    dot(gold,x+r*.25,y,z,.37*r);
  }
  function jewel(x,y,z,r,col){
    add(g.sphere(r,8,6),gold,[x,y,z],null,[.55,1.20,1]);
    add(g.sphere(.84*r,6,5),col,[x+.35*r,y,z],null,[.5,1.17,1]);
    dot('#ffffff',x+.71*r,y+.33*r,z+.12*r,.18*r);
  }
  function crescent(x,y,z,r){
    const shape=new T.Shape().moveTo(.56*r,.90*r);
    shape.bezierCurveTo(-1.42*r,1.36*r,-1.42*r,-1.36*r,.56*r,-.9*r);
    shape.bezierCurveTo(-.68*r,-.45*r,-.68*r,.45*r,.56*r,.9*r);
    const geo=new T.ExtrudeGeometry(shape,{depth:.017,bevelEnabled:false,curveSegments:8});
    add(geo,gold,[x,y,z],[0,HP,0]);geo.dispose();
    add(g.star(r*.40,.45,.009),cream,[x+.01,y,z-r*.42],[0,HP,0]);
  }
  function bow(x,y,z,col,r){
    for(const i of both)puff(col,x,y,z+i*r*.69,r*.56,r*.77,r*.95,[i*.26,0,0]);
    dot(cream,x+.33*r,y,z,r*.55);
  }
  if(part==='head'){
    if(green){
      // A soft, tilted travelling cap with a two-tone swept quill.
      puff(c,-.057,.54,0,.39,.205,.40,[0,0,-.13]);
      puff('#4c9265',.155,.476,0,.281,.037,.348,[0,0,-.10]);
      band(e,.335,.521,.037,-.017,1.045);
      for(let k=0;k<5;k++){
        const u=k*.075;
        puff(k%2?'#cce881':'#9bce65',.065-u,.578+u*.74,.325-u*.15,.098,.044,.024,[0,0,-.75]);
      }
      seam(cream,.009,[[.114,.52,.35],[-.045,.653,.344],[-.295,.855,.298]]);
      jewel(.21,.546,.279,.057,'#82e8c2');
    }else if(sakura){
      puff(e,-.018,.465,0,.374,.228,.405);
      puff(c,-.018,.49,0,.373,.233,.398);
      for(let k=0;k<3;k++)cone(k===1?e:c,.312+k*.018,.367+k*.018,.074,-.122,.496-k*.071,0);
      puff(e,.204,.478,0,.238,.038,.32);
      band(gold,.339,.492,.015,0,1.085);
      for(const i of both){
        seam(gold,.032,[[.371,.55,0],[.367,.601,.134*i],[.297,.722,.24*i],[.247,.79,.271*i]]);
        dot(cream,.247,.79,.271*i,.031);
        puff(c,-.003,.437,i*.39,.124,.12,.041,[0,0,-.49]);
        dot(gold,.058,.427,.425*i,.026);
      }
      flower(.405,.571,0,.102,'#ffdeeb');
    }else if(moon){
      puff(c,-.035,.454,0,.391,.268,.414);
      band(e,.365,.456,.029,-.008,1.06);
      for(const i of both){
        puff('#647bbb',-.11,.343,.366*i,.17,.191,.059,[0,0,-.15]);
        for(let k=0;k<3;k++)puff(k===1?'#9fc9ed':e,-.104-k*.029,.46+k*.084,.383*i,.219,.053,.039,[0,0,-.29-k*.13]);
        dot(gold,.04,.43,.413*i,.038);
      }
      puff('#31457e',.327,.569,0,.05,.125,.128);
      crescent(.376,.569,0,.101);
    }else if(crest>=0){
      puff(c,-.03,.46,0,.402,.26,.414);
      band(gold,.386,.47,.019,0,1.04);
      for(const i of both){
        puff(c,-.09,.38,i*.39,.16,.15,.052);
        if(crest===4||crest===3){
          cone(gold,.009,.108,crest===4?.36:.22,0,.73,i*.29,[i*.49,0,0]);
          if(crest===4)dot('#f03733',.06,.34,i*.45,.055);
        }else for(let k=0;k<3;k++){
          const a=.35+k*.36;
          cone(k===1?c:e,.008,.081,.34,-.03,.49+.16*Math.cos(a),i*(.35+.16*Math.sin(a)),[i*a,0,0]);
        }
      }
      if(!crest)for(let j=-2;j<=2;j++)puff(e,.265,.67,.083*j,.069,.195,.061,[j*.31,0,0]);
      if(crest===1)for(const i of both)seam(e,.025,[[0,.5,i*.29],[0,.74,i*.48],[0,.66,i*.59]]);
      if(crest===2)add(g.star(.152,.37,.025),cream,[.329,.67,0],[0,HP,0]);
      jewel(.383,.556,0,.09,e);
    }else if(sun){
      puff(c,-.028,.58,0,.281,.211,.293);
      cone(e,.297,.275,.117,-.013,.606,0);
      band('#ffedaa',.28,.559,.019,-.013);
      for(let k=0;k<8;k++){
        const a=k*TAU/8, x=Math.cos(a), z=Math.sin(a), h=k%2?.142:.195;
        add(g.cone(.109,h,4),e,[-.013+x*.295,.647+h/2,z*.295],[.15*z,0,-.15*x]);
        dot('#fff0a5',-.013+x*.307,.647+h,z*.307,.03);
        dot(k%2?'#88dbdb':'#b92b4f',-.013+x*.293,.612,z*.293,.032);
      }
      for(let k=0;k<24;k++)dot(cream,Math.cos(k*TAU/24)*.308,.522,Math.sin(k*TAU/24)*.323,.055);
      jewel(.313,.627,0,.06,'#e33155');
    }
  }else if(part==='chest'){
    const cloth=crest>=0?c:green?'#835136':moon?'#314273':sakura?'#9f456d':'#992f3f';
    puff(cloth,0,.15,0,.193,.224,.193);
    cone(c,.19,.232,.169,0,.197,0);
    if(sakura){
      for(let k=0;k<3;k++){
        cone(k===1?'#ffb5bf':c,.197+k*.011,.217+k*.011,.07,0,.27-.061*k,0);
        band(e,.216+k*.011,.239-.061*k,.009);
      }
      for(const i of both)for(let k=0;k<3;k++)dot(gold,.181+k*.012,.27-.061*k,i*.104,.018);
      flower(.235,.213,0,.063);
    }else if(moon){
      for(const i of both){
        puff(e,.155,.262,i*.095,.068,.103,.122,[.29*i,0,0]);
        puff('#778ec9',.148,.184,i*.124,.066,.069,.107);
      }
      jewel(.227,.21,0,.053,'#469af5');
    }else if(crest>=0){
      for(const i of both)seam(gold,.014,[[.11,.31,.16*i],[.224,.22,.068*i],[.18,.09,.13*i]]);
      for(const i of both)for(let k=0;k<=crest;k++)puff(k%2?e:gold,.193,.15+k*.03,i*.131,.032,.022,.043,[.45*i,0,0]);
      jewel(.25,.21,0,.061,e);
    }else if(green){
      for(const i of both)puff('#b2de7a',.168,.283,i*.079,.066,.109,.056,[i*.72,0,0]);
      seam(e,.028,[[.09,.318,.175],[.223,.226,.039],[.222,.154,-.091],[.15,.093,-.164]]);
      dot(gold,.247,.192,0,.033);
    }else{
      for(const i of both){
        seam(e,.012,[[.17,.299,i*.099],[.208,.223,i*.062],[.237,.133,i*.053]]);
        for(let j=0;j<3;j++)dot(gold,.207+j*.015,.245-j*.05,.095*i,.018);
      }
      add(g.heart(.072,.023),gold,[.24,.206,0],[0,HP,0]);
    }
    band(sun?cream:e,.178,.311,sun?.055:.029);
    cone(e,.231,.243,.065,0,.077,0);
    band(gold,.234,.055,.008);
    add(g.rbox(.053,.076,.094,.012,3),gold,[.237,.082,0]);
    puff(cloth,.261,.082,0,.012,.023,.031);
  }else if(part==='shoulder'){
    if(sakura){
      for(let k=0;k<3;k++)cone(k===1?e:c,.086+k*.013,.109+k*.013,.06,0,.033-.054*k,0);
      band(gold,.134,-.101,.011);
    }else{
      puff(sun?cream:moon?e:c,0,0,0,.117,.103,.111);
      band(green?e:gold,.105,-.04,.014);
      if(green)puff('#b2dc73',0,.057,0,.064,.061,.12);
      if(crest>=0)cone(e,.01,.075,.16,0,.103,0);
      if(moon)dot(c,0,.087,0,.042);
      if(sun)for(let k=0;k<5;k++)dot(cream,0,.021,(k-2)*.053,.054);
    }
  }else if(part==='legs'){
    const boot=crest>=0?c:green?'#854a36':sakura?'#74385a':moon?'#304573':'#a52e41';
    cone(boot,.078,.092,.137,0,-.072,0);
    puff(moon?e:boot,.034,-.162,0,.122,.067,.094);
    puff(ink,.037,-.197,0,.113,.025,.092);
    cone(moon?c:green?e:c,.096,.107,.088,0,-.066,0);
    band(sun?cream:green?c:e,.102,-.035,sun?.023:.016);
    band(gold,.103,-.112,.011);
    if(sakura)flower(.103,-.066,0,.029);
    else if(moon)add(g.star(.039,.55,.013),gold,[.105,-.063,0],[0,HP,0]);
    else if(crest>=0){
      jewel(.113,-.064,0,.036,e);
      for(const i of both)for(let j=0;j<=crest;j++)puff(j%2?e:gold,.02-.027*j,-.089+.015*j,.094*i,.025,.049,.021,[0,0,.55]);
    }
    else if(sun)jewel(.111,-.066,0,.03,c);
    else seam('#e8c187',.009,[[.10,-.045,-.042],[.11,-.076,.042],[.10,-.10,-.042]]);
  }else if(part==='waist'||part==='robe'){
    // The mage's native dress reaches the ankles. Fit an outer armoured hem
    // instead of hiding the leg item under that skirt when no tunic is worn.
    const dress=part==='robe', r=dress?.348:.255, y=dress?-.151:-.071;
    cone(c,dress?.256:.218,r,.078-y,0,(.078+y)/2,0);
    band(e,r,y,.019);band(gold,r-.011,y+.033,.008);
    for(let j=0;j<10;j++){
      const a=j*TAU/10;
      if(sakura||moon)add(g.rbox(.039,.101,.123,.014,3),j%2?e:c,[Math.cos(a)*r,y+.043,Math.sin(a)*r],[0,-a,-.08]);
      dot(sun?cream:gold,Math.cos(a)*(r+.016),y+.013,Math.sin(a)*(r+.016),sun?.026:.015);
    }
  }else if(part==='cape'){
    // Two-sided scalloped cloth with a piped edge, hanging from the collar.
    const len=crest>=0?.39+.029*crest:green?.361:sakura?.412:moon?.456:.476;
    function edge(u,t){
      const ripple=Math.cos(PI*3*u);
      return [-.041-.246*t+.078*u*u+.023*ripple*t,-len*t+t*(.064*u*u-.021*ripple),u*(.131+.205*t)];
    }
    const points=[], idx=[];
    for(let j=0;j<5;j++)for(let i=0;i<=24;i++){
      points.push(...edge(i/12-1,j/4));
      if(i&&j){const a=j*25+i;idx.push(a-26,a-1,a,a-26,a,a-25);}
    }
    const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(points,3));geo.setIndex(idx);
    geo.computeVertexNormals();add(geo,c);const back=geo.clone();back.setIndex(idx.reverse());back.computeVertexNormals();add(back,c,[.007,0,0]);geo.dispose();back.dispose();
    for(const u of both)seam(sun?cream:e,sun?.031:.018,[0,.3,.7,1].map(t=>edge(u,t)));
    for(const t of [.84,1])seam(t===1?e:gold,t===1?.017:.008,Array.from({length:25},(_,i)=>edge(i/12-1,t)));
    for(const u of [-.67,0,.67]){const [x,y,z]=edge(u,1);dot(sun?cream:gold,x,y-.016,z,sun?.049:.026);}
    if(crest>=0)add(g.star(.093,.48,.026),e,[-.191,-.26,0],[0,HP,0]);
    if(sakura)flower(-.18,-.224,0,.088);
    if(moon)add(g.star(.078,.48,.026),cream,[-.191,-.26,0],[0,HP,0]);
  }else if(part==='hood'){
    // Open face, fitted over the head ellipsoid. The rim stays outside the
    // cheeks, letting the original mouth, blinking eyes and glasses show.
    const dome=new T.SphereGeometry(1,28,17,0,TAU,1.118,PI-1.118);
    add(dome,c,[-.011,.303,0],[0,0,-HP],[.425,.418,.458]);dome.dispose();
    puff(e,.047,.303,0,.094,.39,.421);
    add(g.torus(.386,.035,8,32),fox?cream:e,[.173,.303,0],[0,HP,0],[1.066,.988,1]);
    if(s==='prison'){
      for(let i=0;i<4;i++)puff(i%2?c:e,-.02,.665+i*.04,0,.29-i*.019,.048,.33-i*.018);
    }else if(s==='dragon'){
      for(const i of both){puff(e,-.04,.691,i*.218,.074,.163,.08);puff(cream,.21,.597,i*.13,.065,.084,.064);}
    }else if(s==='panda'){
      for(const i of both){puff(e,-.02,.64,i*.312,.129,.132,.127);puff('#f7adb4',.079,.65,i*.312,.046,.077,.072);}
    }else if(s==='penguin'){
      for(const i of both){puff(cream,.095,.621,i*.128,.126,.117,.125);puff(ink,.20,.636,i*.12,.045,.053,.048);}
      puff(e,.212,.594,0,.102,.044,.089);
    }else if(frog){
      for(const i of both){
        puff(c,.084,.625,i*.251,.157,.163,.156);
        puff(cream,.185,.663,i*.257,.083,.105,.107);
        dot(ink,.239,.676,i*.278,.059);dot('white',.282,.706,i*.28,.018);
      }
      seam(ink,.011,[[.255,.616,-.073],[.27,.597,0],[.255,.616,.073]]);
      flower(.113,.469,.404,.077,'#fff4f7');
    }else{
      for(const i of both){
        if(bear){
          puff(c,-.046,.60,i*.305,.129,.145,.135);
          puff(e,.034,.622,i*.315,.061,.108,.096);
        }
        if(fox){
          cone('#753833',.008,.157,.331,-.023,.697,i*.28,[i*.31,0,.15],[.761,1,1]);
          cone(c,.042,.159,.267,.002,.679,i*.278,[i*.31,0,.15],[.753,1,1]);
          cone('#ffbea0',.003,.096,.187,.068,.697,i*.279,[i*.31,0,.15],[.636,1,1]);
          puff(cream,.164,.539,.248*i,.061,.048,.104,[.34*i,0,0]);
        }
        puff(ink,.231,.626,.115*i,.028,.036,.027);
        dot('#ffffff',.251,.643,.113*i,.009);
        puff(pink,.23,.599,.18*i,.016,.014,.032);
      }
      puff(cream,.241,.604,0,.052,.051,.086);
      puff(rabbit?'#e75e8f':ink,.29,.624,0,.018,.018,.027);
      for(const i of both)seam(ink,.005,[[.293,.608,0],[.29,.591,i*.018],[.286,.6,i*.039]]);
      if(rabbit)bow(.103,.603,.272,'#e85078',.073);
    }
  }else if(part==='bunny'){
    puff(c,0,.147,0,.091,.229,.103);
    puff(e,.066,.161,0,.037,.172,.066);
  }else if(part==='suit'){
    puff(c,0,.14,0,.247,.247,.254);
    if(s==='prison'){
      for(const y of [.01,.135,.26])band(e,y===.135?.255:.223,y,.061);
      puff('#ffac46',.238,.18,0,.038,.064,.097);
    }else puff(frog?e:cream,.158,.127,0,.104,.184,.17);
    band(fox?'#bd3341':e,.19,.31,.041);
    if(fox)dot(gold,.222,.267,0,.048);
    if(bear)bow(.212,.262,0,'#64b7ab',.071);
    if(rabbit)add(g.heart(.059,.022),'#e7567c',[.266,.176,0],[0,HP,0]);
    if(frog)flower(.241,.218,0,.058,cream);
    for(const y of [.106,.041])dot(e,.255,y,0,.017);
  }else if(part==='sleeve'){
    puff(c,0,-.068,0,.082,.136,.082);
    band(e,.078,-.122,.013);
    puff(fox?'#713c38':c,.013,-.17,0,.084,.087,.085);
    puff(cream,.052,-.20,.023,.055,.047,.059);
  }else if(part==='paw'){
    puff(c,0,-.075,0,.095,.115,.085);
    puff(fox?'#713c38':c,.038,-.152,0,.122,.074,.101);
    for(const i of [-1,0,1])puff(cream,.135,-.161,i*.045,.034,.038,.026);
  }else if(part==='tail'){
    if(fox){
      puff(c,-.152,.125,0,.263,.133,.13,[0,0,-.646]);
      puff(cream,-.33,.247,0,.16,.096,.1,[0,0,-.71]);
    }else if(frog){
      for(const i of both)puff('#acd764',-.033,.055,i*.05,.045,.08,.072,[.55*i,0,0]);
    }else puff(rabbit?cream:e,-.054,.058,0,.122,.121,.125);
  }
  if(b.empty)throw Error('Missing wardrobe art '+key);
  const geo=b.build();geo.userData.shared=true;geo.userData.wardrobe=item.id;
  meshes.set(key,geo);
  return geo;
}

function dress(rig, outfit){
  if(!rig?.underHat||rig.disposed)return null;
  const key=signature(outfit), suit=outfit.costume;
  if(rig.outfit?.key===key)return rig.outfit;
  rig.outfit?.clear();
  if(!suit&&!slots.some(k=>outfit[k]))return null;
  const {n,st}=rig, additions=[], changed=[], hidden=[], ears=[];
  let cape,tail;
  function hide(node){
    if(!node)return;
    hidden.push([node,node.visible]);node.visible=false;
  }
  function swap(mesh,geo){
    for(const o of [mesh,...mesh.children.filter(child=>child.userData.isOutline)]){
      changed.push([o,o.geometry]);o.geometry=geo;
    }
  }
  function attach(anchor,item,part,pos){
    const node=new T.Mesh(artwork(item,part),rig.mat);
    node.name='wardrobe-'+item.id+'-'+part;
    if(pos)node.position.fromArray(pos);
    node.castShadow=true;
    const line=G.look.outline(node,part==='hood'?.014:.011);
    line.visible=rig.alpha>=.999&&G.quality.tier<2;
    rig.outlines.push(line);additions.push(node);anchor.add(node);
    return node;
  }
  rig.outfit={
    key,
    clear(){
      for(const [o,geo] of changed)o.geometry=geo;
      for(const [node,enabled]of hidden)node.visible=node===n.halo?!rig.hideShared:enabled;
      for(const node of additions){
        // Attack pose solvers may have captured this object in a contact list.
        // A detached hood or cape should not subsequently lift a fighter.
        node.visible=false;
        node.removeFromParent();
        const index=rig.outlines.indexOf(node.children[0]);
        if(index>=0)rig.outlines.splice(index,1);
      }
      delete rig.outfit;
    },
    pose(){
      if(n.halo&&(suit||outfit.head))n.halo.visible=false;
      if(cape)cape.rotation.set(st.cFlare.x*.35,0,st.cSwing.x*.85);
      if(tail)tail.rotation.set(0,st.tYaw.x,st.tLift.x);
      for(let i=0;i<ears.length;i++)
        ears[i].rotation.set(both[i]*(.315-st.eFlap.x*.33),0,.14+st.eBack.x*.47);
    }
  };
  if(suit||outfit.head){
    swap(n.head,suit?rig.underHood:rig.underHat);hide(n.halo);
    attach(n.neck,suit||outfit.head,suit?'hood':'head');
  }
  if(suit||outfit.cape)hide(n.cape);
  if(suit){
    hide(n.earL);hide(n.earR);hide(n.tail);
    if(suit.series==='rabbit')for(const i of both)
      ears.push(attach(n.neck,suit,'bunny',[-.024,.637,.186*i]));
    swap(n.body,artwork(suit,'suit'));
    for(const arm of [n.armL,n.armR])swap(arm.children[0],artwork(suit,'sleeve'));
    for(const leg of [n.legL,n.legR])swap(leg.children[0],artwork(suit,'paw'));
    tail=attach(n.hips,suit,'tail',[-.211,.021,0]);
  }else{
    if(outfit.chest){
      swap(n.body,artwork(outfit.chest,'chest'));
      for(const arm of [n.armL,n.armR])attach(arm,outfit.chest,'shoulder');
    }
    if(outfit.legs){
      for(const leg of [n.legL,n.legR])swap(leg.children[0],artwork(outfit.legs,'legs'));
      const longRobe=rig.heroId==='nuko'&&!outfit.chest;
      attach(n.hips,outfit.legs,longRobe?'robe':'waist');
    }
    if(outfit.cape)cape=attach(n.hips,outfit.cape,'cape',[-.127,.303,0]);
  }
  rig.outfit.pose();
  return rig.outfit;
}

// Shop previews use a disposable hero in the existing offscreen portrait
// renderer. Never change a live fighter just to try on an unpurchased piece.
G.wardrobeVisual={
  sync(p,outfit=G.wardrobe?.equipped(p)||{}){return dress(p?.rig,outfit);},
  clear(p){p?.rig?.outfit?.clear();},
  portrait(p,outfit=G.wardrobe?.equipped(p)||{}){
    if(!G.renderer||!p)return null;
    const key=p.type+':'+signature(outfit);
    if(previews.has(key))return previews.get(key);
    const url=G.heroes.portrait(p.type,{size:240,wardrobe:outfit});
    if(url){
      if(previews.size>=20)previews.delete(previews.keys().next().value);
      previews.set(key,url);
    }
    return url;
  },
  dressPreview(rig,outfit){
    dress(rig,outfit);
    const n=rig.n;
    if(n.wpn)n.wpn.visible=false;
    for(const i of both)(i<0?n.armL:n.armR).rotation.set(-i*.65,0,.12);
    n.hips.rotation.set(0,0,0);n.neck.rotation.set(0,-.16,.045);
    n.legR.rotation.z=.14;
  },
  framePreview(rig,camera){
    const bounds=new T.Box3(), box=new T.Box3();
    rig.root.traverseVisible(o=>{
      if(!o.isMesh)return;
      if(!o.geometry.boundingBox)o.geometry.computeBoundingBox();
      bounds.union(box.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld));
    });
    const target=bounds.getCenter(new T.Vector3());
    const height=bounds.max.y-bounds.min.y;
    const distance=(height*.566)/Math.tan(camera.fov*PI/360);
    camera.position.copy(target).addScaledVector(new T.Vector3(.34,.082,1).normalize(),distance);
    camera.lookAt(target);
  }
};
})();

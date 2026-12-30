// Miniature villages and landmarks are baked into the same chunk geometry
// as the route, so a forest of bamboo doesn't require a draw call per stalk.
(function(){'use strict';const G=window.G,PI=Math.PI;
G.talesScenery=function(c,p,kit,q){
 const ordinal=c.def.chapter-1,R=c.R,L=c.L,bx=c.def.boss.at;
 const ink='#513e41',bark='#956649',red='#c85549',gilt='#ffc668',ice='#f7eee0';
 function put(g,color,x,y,z,size,rot,layer='S'){c.at(x);c[layer](g,color,[x,y,z],rot||null,size);}
 const orb=(color,x,y,z,w,h=w,d=w,tilt=0,layer='S')=>put(w<.145?p.dot:w<.42||layer==='W'?p.lo:q.leaf,color,x,y,z,[w,h,d],[0,0,tilt],layer);
 const box=(color,x,y,z,w,h,d,tilt=0)=>put(p.box,color,x,y,z,[w,h,d],[0,0,tilt]);
 const post=(color,x,y,z,w,h,a=0)=>put(p.cyl6,color,x,y,z,[w,h,w],[0,0,a]);
 const flower=(x,y,z,r,petal)=>{for(let j=0;j<5;j++){const a=j*PI*.4;orb(petal,x+Math.cos(a)*r*.45,y+Math.sin(a)*r*.45,z,r*.53,r*.34,r*.13,a);}orb(gilt,x,y,z+.025,r*.24);};
 // The curved roof mesh is a thin surface. Give its open sides a gable,
 // connect the eaves to the walls and rest the ridge on its actual high point.
 function roof(x,y,z,w,h,d,tile,trim){
  put(q.roof,tile,x,y,z,[w,h,d]);
  for(const sign of [-1,1])box(trim,x,y+.154*h,z+sign*d,2.018*w,.095*h,.089*d);
  box(tile,x,y+.092*h,z,1.98*w,.167*h,1.91*d);
  box(tile,x,y+.307*h,z,1.90*w,.37*h,.83*d);
  box(tile,x,y+.55*h,z,1.90*w,.22*h,.367*d);
  box(tile,x,y+.711*h,z,1.90*w,.127*h,.136*d);
  box(trim,x,y+.813*h,z,2.052*w,.099*h,.129*d);
 }
 function lantern(x,z,y,k){
  post(bark,x,y+.88*k,z,.06*k,1.86*k);box(bark,x+.26*k,y+1.73*k,z,.76*k,.077*k,.078*k);
  post('#e6845c',x+.47*k,y+1.38*k,z,.156*k,.5*k);
  orb('#ffe4a1',x+.47*k,y+1.38*k,z,.20*k,.20*k,.20*k,0,'GL');
  post('#ffbd6d',x+.47*k,y+1.04*k,z,.034*k,.18*k);
 }
 function cottage(x,z,s,winter){
  c.beginSite?.('house',x,z,s);
  const y=c.h(x,z),wall=winter?'#ded0b2':'#ffe3b8';
  box(wall,x,y+.8*s,z,3*s,1.75*s,1.95*s);
  for(let j=-2;j<=2;j++)box(bark,x+j*.71*s,y+.82*s,z+1*s,.10*s,1.7*s,.12*s);
  box(bark,x,y+.1*s,z+s,3.28*s,.22*s,.30*s);
  for(const d of [-1,1]){
   box('#705355',x+d*.70*s,y+.71*s,z+1.08*s,.89*s,1.16*s,.056);
   for(let j=0;j<3;j++)for(let k=0;k<3;k++)box(j===0?'#ffd29d':'#ffe7b6',x+(d*.70+(k-1)*.238)*s,y+(.49+j*.27)*s,z+1.13*s,.197*s,.23*s,.03);
  }
  roof(x,y+1.29*s,z,1.94*s,1.68*s,1.4*s,winter?'#817589':'#9f704c',winter?'#9d94a2':'#d0a567');
  if(winter)put(q.roof,'#f4f5ff',x,y+1.41*s,z,[1.95*s,1.68*s,1.4*s]);
  post(winter?'#d8e5f5':'#d0a567',x,y+2.72*s,z,.14*s,4.09*s,PI/2);
  lantern(x+1.85*s,z+.55,y,.92*s);
  c.endSite?.();
 }
 function peach(x,z,s){
  const y=c.h(x,z);
  for(const d of [-1,1]){
   orb(d>0?'#ff9e8c':'#ffb098',x+d*.35*s,y+.94*s,z,.747*s,.88*s,.87*s,-d*.17);
   orb('#8aad58',x+d*.51*s,y+1.95*s,z,.62*s,.142*s,.25*s,d*.30);
   orb('#ffe4b2',x+d*.49*s,y+1.37*s,z+.711*s,.136*s,.057*s,.025*s,-d*.60);
  }
  post('#896458',x,y+1.86*s,z,.057*s,.55*s,-.21);
  for(let k=0;k<2;k++)put(q.ring,'#c6f7ec',x,y+.13+k*.075,z,[(1.28+k*.21)*s,(1.2+k*.21)*s,.33],[PI/2,0,0]);
 }
 function cedar(x,z,k){
  c.beginSite?.('tree',x,z,k);
  const y=c.h(x,z);post('#956c51',x,y+1.5*k,z,.257*k,3.25*k);
  for(let j=0;j<3;j++)put(p.cone,['#487865','#5a906f','#8ab379'][j],x,y+(2.18+j*.88)*k,z,[(1.37-j*.27)*k,2.4*k,(1.3-j*.26)*k]);
  if(k>1.24){put(q.ring,'#e4c186',x,y+.96*k,z,[.30*k,.30*k,.81],[PI/2,0,0]);for(const d of [-1,1])box(ice,x+d*.18*k,y+.85*k,z+.26*k,.088*k,.228*k,.03,-d*.32);}
  c.endSite?.();
 }
 function bridge(x,z,k){
  const y=c.h(x,z);
  for(let i=-7;i<=7;i++){
   const a=i/7,yt=y+(1-a*a)*.95*k;
   box('#b88159',x+.46*i*k,yt,z,.49*k,.23*k,1.5*k,-.51*a);
   for(const d of [-1,1]){
    if(i%2===0){post(red,x+.46*i*k,yt+.54*k,z+d*.66*k,.083*k,1.3*k);orb(gilt,x+.46*i*k,yt+1.2*k,z+d*.66*k,.104*k);}
    box(red,x+.46*i*k,yt+.95*k,z+d*.66*k,.52*k,.101*k,.13*k,-.51*a);
   }
  }
 }
 function palace(x,z,k){
  c.beginSite?.('house',x,z,k);
  let y=c.h(x,z);const cyan='#298086';
  for(let i=0;i<3;i++)box(i===2?'#c9e7de':'#87bbbf',x,y+(.06+.123*i)*k,z+.26*k,(4.87-.23*i)*k,.135*k,(2.49-.32*i)*k);
  y+=.36*k;
  for(let j=0;j<3;j++){
   const w=k*(2.05-.45*j);
   box('#fff2cc',x,y+.51*k,z,w*1.63,1.07*k,1.35*k);
   box('#184967',x,y+.447*k,z+.694*k,.708*w,.802*k,.083*k);
   for(const d of [-1,1]){
    for(const m of [.376,.813])post(red,x+d*w*m,y+.50*k,z+.77*k,.083*k,1.04*k);
    box('#fbc572',x+d*w*.603,y+.491*k,z+.686*k,.263*w,.47*k,.055*k);
    box(red,x+d*w*.603,y+.491*k,z+.721*k,.027*k,.47*k,.056*k);
    box(red,x+d*w*.603,y+.491*k,z+.727*k,.263*w,.029*k,.055*k);
    if(!j)lantern(x+d*w*1.22,z+1.21*k,y-.28*k,.74*k);
   }
   for(const v of [.042,.84,.96])box(v===.84?gilt:red,x,y+v*k,z+.77*k,1.85*w,.108*k,.221*k);
   roof(x,y+.965*k,z,1.158*w,.63*k,1.179*k,cyan,'#88d1bc');
   for(const d of [-1,1]){
    box(gilt,x+d*w*1.113,y+1.099*k,z+1.217*k,.391*k,.070*k,.099*k,d*.46);
    orb(gilt,x+d*(w*1.113+.155*k),y+1.204*k,z+1.217*k,.075*k);
   }
   y+=1.463*k;
  }
  post(gilt,x,y+.108*k,z,.092*k,.289*k);
  orb('#fff0c4',x,y+.34*k,z,.226*k);
  orb('#ffffff',x-.082*k,y+.436*k,z+.169*k,.057*k);
  c.endSite?.();
 }
 function coral(x,z,s){
  c.beginSite?.('tree',x,z,s);
  const y=c.h(x,z);
  for(let i=-2;i<=2;i++){
   const u=1-.22*Math.abs(i),v=i*.29;post('#e48486',x+v*s,y+u*s,z,.09*s,2*u*s,-v);
   orb('#ffbfab',x+v*s*(1+u),y+u*s*(1+Math.cos(v)),z,.12*s);
  }
  for(let i=0;i<4;i++){
   const xx=x+(.52+R())*s,yy=y+(.67+i*.62)*s,r=.07+R()*.10;
   put(p.ring,'#b4eafa',xx,yy,z+.3,r,null,'D');
   orb('#fff8e9',xx-r*.45,yy+r*.64,z+.32,r*.23,r*.16,r*.18,0,'D');
  }
  c.endSite?.();
 }
 function bamboo(x,z,k,lit){
  c.beginSite?.('tree',x,z,k);
  const y=c.h(x,z),h=k*.88,lean=lit?.028:.121*Math.sin(x*2.16),step=Math.tan(lean)*h;
  const stem=lit?'#edbc63':z<-9?'#52766e':'#6c9968';
  for(let j=0;j<(lit?2:6);j++){
   const xx=x+step*(j+.5);
   post(stem,xx,y+h*(j+.5),z,.14*k,h*1.05,-lean);
   post(lit?'#fff1a7':'#a9bb75',xx+step*.5,y+h*(j+.99),z,.162*k,.07,-lean);
   if(!lit&&(j===2||j===4)){
    const sign=Math.sin(x+j)>0?1:-1;
    for(const d of [-1,1]){
     const a=d===sign?.36:.64;
     orb('#8dbc77',xx+d*.442*k,y+h*(j+1.22),z,.53*k,.076*k,.135*k,d*a,'W');
     if(d===sign)orb('#a4ce89',xx+d*.605*k,y+h*(j+1.14),z+.062,.326*k,.057*k,.087*k,-d*.23,'W');
    }
   }
  }
  if(lit){
   orb('#ffefaa',x+2*step,y+2*h,z,.178*k,.065*k,.178*k,-.25,'GL');
   if(Math.abs(x-bx)<4)c.halo(x+2*step,y+2*h,z,'#ffde82',.88*k);
   for(let i=0;i<3;i++)orb('#fffade',x+k*.17*Math.sin(i+x),y+2*h+(.145+.16*i)*k,z,.028*k,.044*k,.026*k,0,'GL');
  }
  c.endSite?.();
 }
 function sakura(x,z,k,tint){
  c.beginSite?.('tree',x,z,k);
  const y=c.h(x,z);
  post('#875856',x,y+1.32*k,z,.28*k,2.85*k,-.12);
  for(let j=-2;j<=2;j++){
   const u=x+(.14+j*.83)*k,v=y+(3.6-.39*Math.abs(j)+.133*Math.sin(3*x+j*1.5))*k;
   post('#875856',(u+x)/2,y+2.26*k,z,.116*k,2.09*k,-j*.51);
   orb(tint,u,v,z,1.22*k,.77*k,.98*k);
   orb('#ffdae0',u+.34*k,v+.45*k,z+.16*k,.875*k,.48*k,.78*k);
   orb('#f37da0',u-.32*k,v-.208*k,z+.395*k,.72*k,.48*k,.657*k);
   flower(u-.19*k,v+.112*k,z+.966*k,.218*k,ice);
   if(j%2===0)flower(u+.36*k,v+.32*k,z+.946*k,.142*k,'#ffe1d8');
  }
  for(let i=0;i<7;i++)orb('#ffcad4',x+(i-3)*.513*k,y+(.78+1.337*Math.abs(Math.sin(i*2.75+x)))*k,z+.8,.091*k,.042*k,.059*k,i*1.63,'W');
  c.endSite?.();
 }
 const far=['#86b498','#709b89','#5196ae','#525780','#c1adc6'][ordinal];
 for(let x=-38;x<L*.45+52;x+=11)c.F(q.farHill,far,[x,-2-R()*4,-32-R()*13],null,[11,7+R()*7,10]);
 if(ordinal===3){for(let j=0;j<3;j++)c.FG(q.ball,'#ffedb9',[j*36,9,-42],null,3.3);}
 for(let i=0,x=2;x<L+5;x+=11+R()*3,i++){
  const z=-7.8-R()*2,s=.8+R()*.36;
  // Leave a single readable landmark at the boss, including the full span
  // of the offset bridge, village roofs, and the wide flowering tree.
  const away=(offset,r)=>Math.abs(x+offset-bx)>r;
  if(ordinal===0){if(away(0,6))cottage(x,z,s,false);if(away(4,5))peach(x+4,-6.5,.90);if(away(-3,4))kit.tree(c,x-3,z,1.3,'#efa9b6',bark);}
  if(ordinal===1){for(let j=0;j<4;j++)cedar(x+j*2.6,z-3+R()*2,.96+R()*.72);
   if(i%2===0){if(away(3,10))bridge(x+3,z+.75,1);}else if(away(1.2,7))for(let j=0;j<3;j++)post(bark,x+1.2,c.h(x,z)+.26+j*.44,-6.3,.25,3.7,PI/2);}
  if(ordinal===2){if(i%2===0&&away(0,9))palace(x,z-2,s);if(away(3,5.8))coral(x+3,-6,s);if(away(-2,5.8))coral(x-2,-7,s*.63);
   for(let j=0;j<3;j++){const xx=x+R()*5,y=1.8+2.3*R();if(Math.abs(xx-bx)<3.8)continue;orb('#ffad74',xx,y,z,.27,.135,.10);put(p.cone,'#f28078',xx-.27,y,z,[.146,.27,.087],[0,0,-PI/2]);orb(ink,xx+.15,y+.033,z+.08,.027);}}
  if(ordinal===3){for(let j=0;j<8;j++)if(away(j*1.6,1.46))bamboo(x+j*1.6,-7-R()*5,.83+R()*.53,j===3&&away(j*1.6,5));if(away(.9,4))lantern(x+.9,-6,c.h(x,-6),1.19);}
  if(ordinal===4){if(away(0,8))cottage(x,z,s,true);if(away(5.9,8.5))sakura(x+5.9,z+.4,.87,i%2?'#efa4c1':'#fab8bc');}
  kit.bush(c,x+1,-5.58,.53,ordinal===2?'#71bcaa':'#9bba80',c.th.journeyAccent);
  if(ordinal!==2)kit.flowers(c,x+3.4,-5.4,['#fff2d8',c.th.journeyAccent,'#fde0c3'],6);
 }
 if(ordinal===0)peach(bx,-6.2,1.82);
 if(ordinal===1)bridge(bx,-6.4,1.39);
 if(ordinal===2){
  palace(bx,-8.5,1.25);
  for(const d of [-1,1]){
   coral(bx+d*3.94,-6.03,.83);
   for(let j=0;j<3;j++){
    const x=bx+d*(1.72+.247*j),z=-5.89-.25*j;
    orb(j===1?'#77c5ae':'#49a39e',x,c.h(x,z)+.35,z,.12,.55-.06*j,.103,d*(j-1)*.48,'W');
   }
  }
 }
 if(ordinal===3)for(let j=-2;j<=2;j++)bamboo(bx+1.54*j,-6.3,1.57-.28*Math.abs(j),true);
 if(ordinal===4)sakura(bx,-7.1,1.57,'#ff96af');
 c.def.sceneryEdition='storybook-craft-1';return true;
};
})();

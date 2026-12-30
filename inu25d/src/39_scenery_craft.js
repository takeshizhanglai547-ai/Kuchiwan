// Hand-built architectural silhouettes, curved surfaces and small material details.
// All parts enter stage40's chunk batches; there are no per-building draw calls.
(function(){'use strict';const G=window.G,T=window.THREE,PI=Math.PI,TAU=PI*2,cache={};
function geometry(){if(cache.ready)return cache;cache.ready=true;
 const shape=new T.Shape();shape.moveTo(-1,0);shape.lineTo(-1,1.5);shape.absarc(0,1.5,1,PI,0,true);shape.lineTo(1,0);shape.lineTo(.67,0);shape.lineTo(.67,1.5);shape.absarc(0,1.5,.67,0,PI,false);shape.lineTo(-.67,0);shape.closePath();
 cache.arch=new T.ExtrudeGeometry(shape,{depth:.32,bevelEnabled:true,bevelSize:.035,bevelThickness:.035,bevelSegments:2,steps:1,curveSegments:14});
 const roof=[],indices=[];for(let j=0;j<=12;j++)for(let i=0;i<=12;i++){const x=i/6-1,z=j/6-1;roof.push(x,.8*(1-Math.abs(z))+.17*Math.pow(Math.abs(z),6)+.05*x*x,z);}for(let j=0;j<12;j++)for(let i=0;i<12;i++){const a=j*13+i;indices.push(a,a+13,a+1,a+1,a+13,a+14);}cache.roof=new T.BufferGeometry();cache.roof.setAttribute('position',new T.Float32BufferAttribute(roof,3));cache.roof.setIndex(indices);cache.roof.computeVertexNormals();
 const pts=[[0,0],[.95,0],[1,.09],[.98,.22],[.87,.39],[.65,.57],[.30,.71],[0,.75]].map(p=>new T.Vector2(...p));cache.cap=new T.LatheGeometry(pts,24);
 cache.farHill=new T.SphereGeometry(1,28,16);
 cache.dome=new T.SphereGeometry(1,24,12,0,TAU,0,PI/2);
 cache.leaf=new T.SphereGeometry(1,12,6);cache.ring=new T.TorusGeometry(1,.045,5,28);cache.ball=new T.SphereGeometry(1,14,10);
 const spiral=[];for(let i=0;i<=72;i++){const a=i/72*PI*4.5,r=.10+i/72*.98;spiral.push(new T.Vector3(Math.cos(a)*r,Math.sin(a)*r,.035*i/72));}cache.spiral=new T.TubeGeometry(new T.CatmullRomCurve3(spiral),80,.055,6,false);
 return cache;}
function family(d){return d.journeyStyle||({airship:'island',sengoku:'war',onibattle:'war',forest:'wood',cave:'crystal',snow:'snow',castle:'castle'}[d.theme.scenery]||'town');}
function build(c,p,kit){const q=geometry(),fam=family(c.def),id=c.th.journey||c.th.scenery,R=c.R,accent=c.th.journeyAccent||({town:'#cb8c9d',dusk:'#b98bba',castle:'#a78ac2'}[id]||'#a6c5b2');
 if(fam==='tales')return G.talesScenery(c,p,kit,q);
 const palettes={town:['#f1dfc4','#b97586','#88738a','#a0bd99'],wood:['#cabaa4','#667c86','#9ca2c1','#879c8f'],crystal:['#b1b3ce','#6a668b','#b1d5dc','#82849c'],snow:['#d6e1e9','#879bb0','#eaf3ee','#99b3cb'],castle:['#b9a6c5','#797099','#e4c799','#8f7b9a'],bug:['#d7c6a2','#a991a2','#f3d7bd','#93af85'],space:['#b5c6df','#596f93','#a1e2ec','#8a8ab8'],sea:['#d1e8e1','#75a8b2','#e5d5b3','#91c5b6'],war:['#e4d3b9','#687b8e','#b77a78','#b2b292'],mecha:['#8b9daa','#4b606e','#e7b47f','#7a879c'],island:['#f0ddc3','#7cabb1','#dba7a9','#8cbca4'],snail:['#d8c7d0','#9584a6','#f0d5b4','#a8bdac']};const pal=(palettes[fam]||palettes.town).map((v,i)=>'#'+new T.Color(v).lerp(new T.Color(i===2?accent:c.th.sky.mid),i===2?.18:.07).getHexString());
 function add(g,col,x,y,z,s,r,layer='S'){c.at(x);c[layer](g,col,[x,y,z],r||null,s);}
 function box(col,x,y,z,w,h,d,r){add(p.rbox2,col,x,y,z,[w,h,d],r);}
 function sphere(col,x,y,z,s){add(q.ball,col,x,y,z,s);}
 function rod(col,x,y,z,r,h,rot){add(p.cylHi,col,x,y,z,[r,h,r],rot);}
 function line(col,a,b,r=.035){const v=new T.Vector3(...b).sub(new T.Vector3(...a)),mid=new T.Vector3(...a).addScaledVector(v,.5),quat=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),v.clone().normalize()),rot=new T.Euler().setFromQuaternion(quat);add(p.cylHi,col,...mid,[r,v.length(),r],[rot.x,rot.y,rot.z],'D');}
 function paw(x,y,z,s,col){sphere(col,x,y,z,[.14*s,.115*s,.035*s]);for(let i=0;i<3;i++)sphere(col,x+(i-1)*.15*s,y+.18*s,z,[.065*s,.075*s,.025*s]);}
 function window(x,y,z,s,col=pal[2]){box(pal[1],x,y,z,.70*s,.93*s,.12*s);box(col,x,y,z+.075,.52*s,.75*s,.05*s);box('#f4e6c9',x,y,z+.12,.055*s,.75*s,.055*s);box('#f4e6c9',x,y-.04*s,z+.12,.52*s,.045*s,.055*s);box('#d8c8ad',x,y-.50*s,z+.10,.82*s,.10*s,.29*s);}
 function arch(x,y,z,s,col=pal[0]){add(q.arch,col,x,y,z,[s,s,s]);for(const d of [-1,1]){box(pal[2],x+d*.84*s,y+.12*s,z+.14*s,.53*s,.24*s,.57*s);box(pal[2],x+d*.84*s,y+1.45*s,z+.14*s,.45*s,.11*s,.48*s);}for(let i=0;i<=6;i++){const a=i*PI/6;add(p.rbox2,i%2?pal[0]:pal[2],x+Math.cos(a)*.84*s,y+1.5*s+Math.sin(a)*.85*s,z+.35*s,[.17*s,.32*s,.08*s],[0,0,a-PI/2]);}}
 function roof(x,y,z,s,col=pal[1]){add(q.roof,col,x,y,z,[1.78*s,1.02*s,1.17*s]);for(let i=-5;i<=5;i++){const xx=x+i*.32*s;for(const d of [-1,1])for(let j=0;j<4;j++){const a=j/4,b=(j+1)/4,yy=t=>y+( .8*(1-t)+.17*Math.pow(t,6))*1.02*s;line('#b4949f',[xx,yy(a)+.025*s,z+d*a*1.17*s],[xx,yy(b)+.025*s,z+d*b*1.17*s],.015*s);}}box(pal[2],x,y+.84*s,z,3.61*s,.085*s,.10*s);for(const d of [-1,1])box(pal[2],x,y+.17*s,z+d*1.19*s,3.67*s,.065*s,.09*s);}
 function house(x,z,s,t=0){const y=c.h(x,z),high=t%3===0?2.8:2.2;
  box('#b6a7a0',x,y+.20*s,z,3.3*s,.4*s,2.27*s);box(pal[0],x,y+(high/2+.34)*s,z,3.05*s,high*s,2.07*s);box(pal[2],x,y+.46*s,z+1.07*s,3.1*s,.13*s,.11*s);
  for(const d of [-1,1]){box(pal[1],x+d*1.43*s,y+(high/2+.4)*s,z+1.09*s,.12*s,high*s,.10*s);window(x+d*.91*s,y+1.64*s,z+1.10*s,s*.73);}
  box(pal[1],x,y+.91*s,z+1.11*s,.72*s,1.28*s,.13*s);box('#655b6b',x,y+.89*s,z+1.19*s,.51*s,1.06*s,.035*s);sphere('#e8ca8c',x+.17*s,y+.91*s,z+1.24*s,.045*s);
  if(high>2.5){box(pal[1],x,y+2.15*s,z+1.09*s,3.1*s,.10*s,.09*s);window(x,y+2.63*s,z+1.10*s,.52*s);}
  roof(x,y+(high+.39)*s,z,s);box(pal[0],x+1.05*s,y+(high+1.03)*s,z-.33*s,.40*s,1.05*s,.44*s);box(pal[1],x+1.05*s,y+(high+1.54)*s,z-.33*s,.54*s,.13*s,.56*s);
  for(const d of [-1,1]){box('#9c8c7b',x+d*.91*s,y+.96*s,z+1.30*s,.83*s,.17*s,.27*s);for(let i=0;i<3;i++){sphere(pal[3],x+(d*.91+(i-1)*.22)*s,y+1.10*s,z+1.31*s,[.19*s,.17*s,.16*s]);sphere(i%2?'#f4c7bc':'#f7e5bd',x+(d*.91+(i-1)*.22)*s,y+1.23*s,z+1.34*s,.085*s);}}
  paw(x,y+high*s,z+1.12*s,.8*s,pal[1]);
 }
 function tower(x,z,s){const y=c.h(x,z);rod(pal[0],x,y+1.7*s,z,.77*s,3.4*s);for(const yy of [.25,1.0,3.20])rod(pal[2],x,y+yy*s,z,.86*s,.13*s);add(p.cone,pal[1],x,y+4.08*s,z,[1.12*s,1.8*s,1.12*s]);rod(pal[2],x,y+4.95*s,z,.04*s,.6*s);paw(x,y+2.7*s,z+.78*s,.75*s,pal[1]);window(x,y+1.9*s,z+.73*s,.55*s);}
 function temple(x,z,s){const y=c.h(x,z);for(let j=0;j<3;j++)box(pal[0],x,y+(.11+j*.14)*s,z,(4.7-j*.25)*s,.16*s,(2.1-j*.12)*s);for(const d of [-1,1]){const xx=x+d*1.55*s;rod(pal[0],xx,y+1.65*s,z,.24*s,2.8*s);for(let i=0;i<8;i++){const a=i*TAU/8;rod('#eee3d1',xx+Math.cos(a)*.235*s,y+1.65*s,z+Math.sin(a)*.235*s,.025*s,2.52*s);}for(const yy of [.5,2.92])box(pal[2],xx,y+yy*s,z,.72*s,.20*s,.72*s);}arch(x,y+.48*s,z-.30*s,s*.98);box(pal[0],x,y+3.09*s,z,4.25*s,.28*s,1.30*s);roof(x,y+3.25*s,z,s*1.27);paw(x,y+3.48*s,z+1.13*s,.9*s,pal[2]);}
 function flora(x,z,s){const y=c.h(x,z);rod('#82987c',x,y+1.35*s,z,.16*s,2.7*s,[0,0,.13]);for(let i=0;i<5;i++){const a=i*TAU/5;add(q.leaf,i%2?pal[3]:'#b0c393',x+Math.cos(a)*.50*s,y+2.4*s+Math.sin(i)*.18*s,z+Math.sin(a)*.45*s,[1.07*s,.31*s,.71*s],[.1,a,.3]);}for(let i=0;i<4;i++)sphere('#ecd1c5',x+(i-1.5)*.32*s,y+2.67*s,z+.38*s,.13*s);}
 function mushroom(x,z,s){const y=c.h(x,z);rod('#e7d9bd',x,y+.85*s,z,.39*s,1.7*s);add(q.cap,id==='honey'?'#dba565':id==='web'?'#a395b4':pal[1],x,y+1.66*s,z,[1.65*s,1.6*s,1.65*s]);rod('#eedac0',x,y+1.67*s,z,1.53*s,.09*s);for(let i=0;i<6;i++){const a=i*TAU/6;sphere('#f5e7d0',x+Math.cos(a)*1.06*s,y+2.22*s,z+Math.sin(a)*1.06*s,[.19*s,.07*s,.19*s]);}window(x,y+.86*s,z+.36*s,s*.60);for(const d of [-1,1])add(q.leaf,pal[3],x+d*.65*s,y+.28*s,z+.17*s,[.64*s,.12*s,.28*s],[0,0,d*.3]);}
 function space(x,z,s){const y=c.h(x,z);box(pal[1],x,y+.21*s,z,4.3*s,.42*s,2.5*s);box(pal[0],x,y+.98*s,z,3.5*s,1.36*s,2.02*s);add(q.dome,pal[1],x,y+1.62*s,z,[1.85*s,1.63*s,1.14*s]);for(const d of [-1,1]){box('#5b718e',x+d*1.10*s,y+1.11*s,z+1.05*s,.65*s,.76*s,.1*s);box(pal[2],x+d*1.10*s,y+1.11*s,z+1.12*s,.45*s,.50*s,.035*s);rod(pal[2],x+d*1.78*s,y+1.36*s,z,.05*s,1.4*s);box(pal[1],x+d*2.1*s,y+2.0*s,z,1.0*s,.10*s,2.0*s,[0,0,d*.28]);for(let i=0;i<5;i++)box('#9bb9ce',x+d*2.1*s,y+(2.07+d*.10)*s,z+(i-2)*.34*s,.89*s,.025*s,.025*s);}add(q.ring,pal[2],x,y+2.86*s,z,[1.2*s,1.2*s,.7*s],[.25,.1,.3]);rod(pal[0],x,y+3.32*s,z,.045*s,1.22*s);sphere(pal[2],x,y+3.98*s,z,.13*s);paw(x,y+.98*s,z+1.04*s,.75*s,pal[1]);}
 function machine(x,z,s){const y=c.h(x,z);box(pal[1],x,y+.20*s,z,4.7*s,.4*s,2.4*s);box(pal[0],x,y+1.28*s,z,3.8*s,2.16*s,1.78*s);box(pal[1],x,y+2.44*s,z,4.14*s,.20*s,2.08*s);for(const d of [-1,1]){box(pal[1],x+d*1.6*s,y+1.3*s,z+.94*s,.25*s,2.1*s,.20*s);rod('#bac6ca',x+d*1.58*s,y+1.0*s,z+1.10*s,.075*s,1.4*s);for(const yy of [.55,1.45])sphere(pal[2],x+d*1.58*s,y+yy*s,z+1.19*s,.075*s);}box('#425464',x,y+1.35*s,z+.95*s,2.2*s,1.24*s,.10*s);for(let i=0;i<7;i++)box('#849ba4',x,y+(.85+i*.17)*s,z+1.03*s,1.94*s,.055*s,.06*s);for(const d of [-1,1]){box(pal[2],x+d*.95*s,y+.36*s,z+1.24*s,.45*s,.13*s,.08*s,[0,0,-.35]);rod(pal[1],x+d*.85*s,y+2.94*s,z-.2*s,.22*s,.9*s);rod(pal[0],x+d*.85*s,y+3.37*s,z-.2*s,.30*s,.14*s);}add(q.ring,pal[2],x,y+1.39*s,z+1.09*s,[.38*s,.38*s,.20*s]);paw(x,y+1.39*s,z+1.11*s,.75*s,pal[2]);}
 function shell(x,z,s){const y=c.h(x,z);sphere(pal[1],x,y+1.73*s,z,[1.8*s,1.78*s,1.1*s]);sphere(pal[0],x,y+1.73*s,z+.17*s,[1.66*s,1.64*s,1.05*s]);add(q.spiral,pal[2],x,y+1.73*s,z+1.22*s,[1.30*s,1.30*s,s]);for(const d of [-1,1]){rod(pal[0],x+d*1.98*s,y+1.17*s,z,.25*s,2.34*s);add(q.cap,pal[1],x+d*1.98*s,y+2.3*s,z,[.57*s,1.15*s,.57*s]);}arch(x,y,z+1.05*s,s*.61,pal[2]);}
 const yAt=(x,z)=>c.h(x,z);
 let i=0;for(let x=-5;x<c.L+8;x+=12.8+R()*3.2){const s=.67+R()*.20,z=-5.75-R()*1.55;
  const plant=['wood','snow','crystal'].includes(fam)&&i%3!==0;
  c.beginSite?.(plant?'tree':'house',x,z,s);
  if(fam==='town')house(x,z,s,i);
  else if(['wood','snow','crystal'].includes(fam)){if(i%3===0)house(x,z,s*.85,i);else flora(x,z,s*1.35);if(fam==='crystal')for(let j=0;j<3;j++)add(p.oct,j%2?pal[2]:pal[0],x+(j-1)*.62,1+j*.27,z+1,[.31,1.7+j*.4,.38],[.05,0,(j-1)*.18]);}
  else if(fam==='bug'){mushroom(x,z,s*1.25);if(id==='honey')for(let j=0;j<4;j++)add(p.cyl6,j%2?'#d8af74':'#c79562',x+(j%2)*1.2,2+Math.floor(j/2)*1.07,z+.7,[.65,.18,.65],[PI/2,0,PI/6]);}
  else if(fam==='space'){space(x,z,s);if(id==='reactor'){add(q.ring,pal[2],x,yAt(x,z)+2.6*s,z+.1,[1.9*s,1.9*s,.6*s],[0,.2,0]);}else if(id==='observatory'){rod(pal[1],x,yAt(x,z)+3.1*s,z,.35*s,2.7*s,[0,0,-.85]);rod(pal[2],x+.9*s,yAt(x,z)+4*s,z,.45*s,.15*s,[0,0,-.85]);}}
  else if(fam==='mecha')machine(x,z,s);
  else if(fam==='war'){temple(x,z,s*.85);}
  else if(fam==='sea'||fam==='castle'){temple(x,z,s);if(id==='reef'){for(const d of [-1,1])for(let j=0;j<3;j++){rod('#c6a4b0',x+d*(2+j*.16),.6+j*.26,z+1.1,.07,.9+j*.4,[0,0,d*(.3+j*.2)]);sphere('#edc8c4',x+d*(2.3+j*.3),1+j*.35,z+1.1,.12);}}}
  else if(fam==='snail'){shell(x,z,s);}
  else{house(x,z,s*.85,i);const px=x+3.6,py=c.h(px,z);c.endSite?.();c.beginSite?.('tree',px,z,s);rod('#b29b83',px,py+1.5*s,z,.16*s,3*s,[0,0,-.16]);for(let j=0;j<7;j++){const a=j*TAU/7;add(q.leaf,j%2?'#8ab69a':'#a9c6a0',px+.22*s+Math.cos(a)*.63*s,py+3*s,z+Math.sin(a)*.55*s,[1.13*s,.09*s,.30*s],[.24*Math.sin(a),a,.28*Math.cos(a)]);}for(const d of [-1,1])sphere('#a18b77',px+d*.14*s,py+2.75*s,z,.17*s);}
  c.endSite?.();
  if(fam==='bug'||(fam==='war'&&i%2===0)){
   c.beginSite?.('tree',x+3.8,z-1,s);flora(x+3.8,z-1,fam==='bug'?s*1.4:s);c.endSite?.();
  }
  if(fam==='snail'){c.beginSite?.('house',x+4,z+1,s*.55);mushroom(x+4,z+1,s*.55);c.endSite?.();}
  // Grounded clusters keep foundations connected to the landscape.
  if(!['space','mecha'].includes(fam)){kit.tree(c,x+5.7,z-1.5,1.15,pal[3],'#aa927e');if(i%2===0)kit.tree(c,x-4.3,z-6.0,1.45,'#9eb5a1','#a18f80');}
  kit.bush(c,x-2.1,z+1.5,.65,pal[3],pal[2]);kit.flowers(c,x+2,z+1.7,['#eddac0',accent,'#faf0dd'],5);i++;
 }
 const bx=c.def.boss.at+2;
 c.beginSite?.('house',bx,-10,1.5);
 if(fam==='town'||fam==='castle'){tower(bx-2,-10,1.15);tower(bx+3.5,-11,1.25);arch(bx+.7,0,-9,1.35);}else if(fam==='space')space(bx,-10,1.3);else if(fam==='mecha'){machine(bx,-10,1.3);arch(bx,0,-8,1.5,pal[1]);}else if(fam==='snail')shell(bx,-10,1.6);else if(fam==='bug'){mushroom(bx,-10,1.8);arch(bx,0,-8.2,1.15);}else temple(bx,-10,1.2);
 c.endSite?.();
 // Layered, low-contrast silhouettes leave the near silhouettes and fighters readable.
 for(let x=-40;x<c.L*.40+65;x+=13){const y=-4-R()*3,z=-37-R()*14; if(!['space','mecha'].includes(fam))c.F(q.farHill,pal[3],[x,y,z],null,[10+R()*6,8+R()*4,8]);if(fam==='space'){c.FG(q.ball,'#737baf',[x,9+R()*8,-65],null,3+R()*2);c.FG(q.ring,'#a1aac9',[x,9,-64],[.4,.2,.1],[5,1.6,2]);}else if(fam==='mecha')for(let j=0;j<3;j++){const xx=x+j*2;c.F(p.rbox2,'#536979',[xx,1+j,-34],null,[1.7,7+j,2]);c.F(p.cylHi,'#8b8f9e',[xx,5.4+j,-34],null,[.045,2.0,.045]);for(let k=0;k<4;k++)c.F(p.rbox2,k%2?'#918881':'#738992',[xx,1+k,-32.95],null,[.65,.18,.03]);}else if(fam==='war'||fam==='castle')c.F(q.roof,pal[1],[x,2,-32],null,[4,2,2.7]);}
 if(fam==='space')for(let j=0;j<94;j++){const xx=-45+R()*(c.L*.34+90);c.FG(p.dot,j%3?'#c3cde9':'#e6d7db',[xx,2+R()*28,-67-R()*20],null,.025+R()*.055);}
 if(['town','island','war','castle'].includes(fam))for(let j=0;j<12;j++){const xx=-25+j*10;c.F(p.rbox2,'#b8c3b7',[xx,1.4,-25],null,[2.8,2.8,2]);c.F(q.roof,'#ab9fae',[xx,2.8,-25],null,[1.7,1.0,1.3]);for(const side of [-1,1])c.F(p.rbox2,'#d6d3c0',[xx+side*.65,1.6,-23.95],null,[.30,.46,.03]);}
 c.def.sceneryEdition='storybook-craft-1';return true;
}
G.sceneryCraft={build,family,geometry};
})();

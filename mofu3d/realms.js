'use strict';
// Shared drawing routines: metres, +Y up. Local street façades look south.
const sundial={value:0}, faultLines=[],windSails=[], giantFriends=[];
function islandY(x,z){
 let d=-1;
 for(const q of camps)d=Math.max(d,1-hypot(x-q.x,z-q.z)/(q===startCamp?20:23));
 for(const [a,b,r] of [[30,-12,11],[-40,40,12],[4,1,9],[-61,15,14],[63,-50,15],[-95,-8,10],[94,51,12]])d=Math.max(d,1-hypot(x-a,z-b)/r);
 return -.75+2.02*clamp((d+.05)*4)+Math.max(0,d-.66)*.54
}
function paintRealm(){
 function path(points,width,c){
  ctx.lineWidth=width;ctx.strokeStyle=c;ctx.beginPath();for(const v of points)ctx.lineTo(...v);ctx.stroke()
 }
 function disc(x,z,r,c){
  ctx.strokeStyle=c;ctx.lineWidth=.24;ctx.beginPath();ctx.arc(x,z,r,0,TAU);ctx.stroke()
 }
 if(!stage){
  for(let i=-10;i<11;i++)for(let j=-108;j<40;j++){
   const x=i*.92+(j%2)*.46,z=j*.72;
   if(abs(x)>3.95+1.1*cos(z*.33))continue;
   ctx.fillStyle=choose(['#ffd495','#ffe1a8','#ffe8bc','#f7c98e']);ctx.fillRect(x,z,.89,.69)
  }
  for(let s of [-1,1])path([[s*3.39,28],[s*3.39,-94]],.12,'#fff8cc');
  for(const q of camps){disc(q.x,q.z,4.9,'#fffecc');disc(q.x,q.z,4.65,'#ffad49')}
 }
 if(stage===1||stage===6){
  const hall=stage===1;
  ctx.fillStyle=hall?'#8678ac':'#75462e';ctx.fillRect(-110,-110,220,220);
  const dx=hall?3:5,dz=hall?3:.74;
  for(let i=-24;i<=24;i++)for(let j=-Math.ceil(108/dz);j<108/dz;j++){
   ctx.fillStyle=hall?((i+j)%2?'#eae3fa':'#cfccf1'):choose(['#bc7353','#cc8554','#dda369']);
   ctx.fillRect(dx*i+(hall?0:j%2*2.5),dz*j,dx-.045,dz-.04)
  }
  for(const r of routes)for(const [w,c] of [[6.2,'#6f3e62'],[6,'#ffd676'],[5.6,hall?'#9d214f':'#006488'],[5,'#ffcb78'],[4.85,hall?'#ce365f':'#2388a9']])path(r,w,c);
  for(const {x,z} of camps){
   patch(x,z,6,6,hall?'#892664':'#235c87');
   for(const r of [5.94,5.6,3.3,3.1])disc(x,z,r,'#ffdf8e');
   for(let j=0;j<16;j++){const a=j*PI/8;ctx.save();ctx.translate(x+sin(a)*4.4,z+cos(a)*4.4);ctx.rotate(-a+.785);ctx.fillStyle=j%2?'#ffdf8e':'#fff3da';ctx.fillRect(-.32,-.32,.64,.64);ctx.restore()}
   patch(x,z+.55,1.35,1.04,'#ffd382');for(let j=-1.5;j<=1.5;j++)patch(x+j*.87,z-1+.34*abs(j),.35,.47,'#ffe68b')
  }
 }
 if(stage===2){
  ctx.fillStyle='#50c9ea';ctx.fillRect(-150,-150,300,300);
  for(let i=0;i<4;i++)for(const q of camps){let r=(q===startCamp?20:23)-i*1.5;patch(q.x,q.z,r,r,['#b2faff','#fff0bc','#ffe197','#83df78'][i])}
  for(const r of routes)path(r,3.7,'#ffe9a5')
 }
}
function buildRealm(){
 const ivory=0xfff5d6,trim=0x773e38,navy=0x274584,cyan=0x5ce7f7,copper=0xb6613d,amber=0xffbf45,scarlet=0xd93553;
 const roofs=[0xf15144,0x167ca5,0x2f87c8,0xef7854];
 function pawMark(x,y,z,r,c){
  add('s',c,x,y-r*.18,z,r*.56,r*.41,r*.085);
  for(let i=-1.5;i<=1.5;i++)add('s',c,x+i*r*.42,y+r*(.55-.156*abs(i)),z,r*.173,r*.223,r*.08,-i*.26)
 }
 function block(x,y,z,w,h,d,c,ry=0,rz=0,rx=0){add('box',c,x,y,z,w,h,d,rz,ry,rx)}
 function arc(x,y,z,r,w,d,c,ry=0){
  for(let i=-8;i<=8;i++){let a=i*PI/17;block(x+r*sin(a)*cos(ry),y+cos(a)*r,z-r*sin(a)*sin(ry),r*.206,w,d,c,ry,-a)}
 }
 function house(x,z,yaw,c,shop=false){
  const y=ground(x,z),h=shop?3.6:4.8;
  canopy=[x,z,y+h+3,4.52];solid(x,z,2.95,h+2);
  function part(a,b,k,w,v,d,color,angle=0){block(x+a*cos(yaw)+k*sin(yaw),y+b,z-a*sin(yaw)+k*cos(yaw),w,v,d,color,yaw,angle)}
  part(0,h/2-.6,0,5.4,h+1.2,4.3,ivory);
  for(const j of [-1,1]){
   part(j*1.48,h+.95,0,3.94,.27,5.34,c,-j*.62);
   for(let k=0;k<5;k++)part(j*(.29+.644*k),h+1.89-k*.46,0,.105,.133,5.46,k===4?trim:copper);
   part(j*2.58,h/2,2.15,.23,h+.3,.19,trim);
   part(j*1.68,1.77,2.19,1.16,1.42,.145,navy);part(j*1.68,1.77,2.27,.91,1.2,.07,cyan);
   part(j*1.68,1.77,2.35,.083,1.32,.052,ivory);part(j*1.68,1.74,2.35,1.02,.078,.052,ivory);
   part(j*1.68,.98,2.44,1.39,.26,.44,copper);
   for(let k=-2;k<=2;k++)part(j*1.68+k*.23,1.21,2.47,.2,.24,.24,k%2?rose:amber);
   part(j*1.12,h+.79,2.13,2.95,.142,.12,trim,-j*.63)
  }
  part(0,h+.65,0,3.61,1.45,4.21,ivory);part(0,h+1.3,0,1.7,1.2,4.24,ivory);
  for(let k of [.19,h-.06,2.74])part(0,k,2.18,5.45,.16,.15,trim);
  part(0,1.14,2.175,1.38,2.33,.212,trim);part(0,1.02,2.31,1.1,2.05,.13,0x9d552e);
  part(.37,1.15,2.43,.121,.13,.12,gold);
  if(shop)for(let j=-4;j<5;j++){
   let a=j*.57,k=2.94;
   block(x+a*cos(yaw)+k*sin(yaw),y+2.88,z-a*sin(yaw)+k*cos(yaw),.576,.097,1.81,j%2?ivory:c,yaw,0,.36);
   part(a,2.45,3.77,.57,.36,.122,j%2?ivory:c)
  }
  part(1.99,h+1.12,-.78,.61,2.6,.64,trim);part(1.99,h+2.45,-.78,.82,.32,.81,ivory);
  canopy=null
 }
 function bunting(ax,az,bx,bz,h){
  const n=Math.ceil(hypot(ax-bx,az-bz)/.8),a=atan2(az-bz,bx-ax);
  for(let j=0;j<n;j++){
   const u=(j+.5)/n,x=mix(ax,bx,u),z=mix(az,bz,u),y=h-sin(PI*u)*1.3;
   block(x,y,z,.89,.044,.045,trim,a,-.28*cos(PI*u));
   add('blade',[scarlet,amber,0x2cd4ce,ivory,0x57aaff][j%5],x,y-.33,z,.371,.68,.062,PI,a)
  }
 }
 function gate(x,z,r,c){
  const y=ground(x,z);
  for(let i of [-1,1]){
   const a=x+i*r;
   solid(a,z,r*.15,r*2.6);canopy=[a,z,y+2.7*r,r*.33];
   block(a,y+r*.58,z,r*.35,r*1.9,r*.42,ivory);
   for(let k of [0,1.3,1.53])block(a,y+k*r,z,r*.46,.13*r,r*.51,k===1.3?amber:c);
   add('cone',c,a,y+2.04*r,z,r*.36,r*.98,r*.36);
   add('s',amber,a,y+2.55*r,z,.074*r);canopy=null
  }
  arc(x,y+1.28*r,z,r,r*.32,r*.37,ivory);
  arc(x,y+1.28*r,z+.21*r,r,r*.108,.07*r,amber);
  add('s',c,x,y+r*2.29,z+.24*r,.39*r,.39*r,.12*r);
  pawMark(x,y+2.285*r,z+.37*r,r*.41,ivory)
 }
 function colonnade(x,z){
  canopy=[x,z,20,2.26];solid(x,z,1.12,20);
  add('pole',0xfff8ee,x,10,z,.87,19,.87);
  for(const [y,r,c] of [[1.3,1.52,navy],[1.68,1.4,amber],[2.3,1.18,0x8471ce],[2.89,1.1,amber],[12,1.07,amber],[15.8,1.42,navy],[16.4,1.6,gold]])
   add('pole',c,x,y,z,r,.48,r);
  for(const s of [-1,1])block(x+s*.48,8,z+.79,.092,10,.095,amber);
  block(x,9.8,z+1,1.51,4.53,.094,navy);pawMark(x,9.51,z+1.09,.82,amber);canopy=null
 }
 function windowGlass(x,z,a){
  function bit(u,y,w,h,c,r=0,b=.5){block(x+u*cos(a)+b*sin(a),y,z-u*sin(a)+b*cos(a),w,h,.29,c,a,r)}
  bit(0,9.4,8.5,14,navy);bit(0,9.5,7.7,13,0x68ceff,0,.68);
  for(const s of [-1,1]){
   bit(2.59*s,9.5,1.93,12.39,0xb688ff,0,.79);bit(s*1.59,9.49,.23,12.77,amber,0,.89);
   for(let j of [5.7,12.4])bit(s*1.82,j,4.94,.26,ivory,s*.74,.98)
  }
  bit(0,9.5,3.89,3.89,amber,.785,1.06);bit(0,9.5,3.36,3.36,0xf689b5,.785,1.19);
  bit(0,9.5,1.7,1.7,ivory,.785,1.34)
 }
 if(stage===1){
  for(const s of [-1,1]){
   for(const a of [0,PI/2]){
    block(60*s*sin(a),11,60*s*cos(a),122,23,2.9,0xaba4d9,a);
    for(let y of [1.6,3,17,20])block(58*s*sin(a),y,58*s*cos(a),120,.57,1.9,y===17?gold:navy,a);
    for(let j=-4;j<=4;j++)windowGlass(57*s*sin(a)+j*12*cos(a),57*s*cos(a)-j*12*sin(a),a+(s===1?PI:0))
   }
   for(let x of [8,25,48])for(let j=-4;j<=4;j++){
    colonnade(x*s,j*12);
    if(j<4)arc(x*s,12,j*12+6,6,.79,1.11,ivory,PI/2)
   }
  }
  block(0,23,0,122,2,122,0x53488d);
  for(let j=-5;j<=5;j++){
   block(j*10,21.94,0,.53,.38,118,gold);block(0,21.94,j*10,118,.38,.53,gold)
  }
  for(let j=-3;j<=3;j++){
   let z=j*14;
   add('pole',gold,0,17,z,.09,10,.09);
   add('ring',gold,0,12,z,2.31,2.31,1.27,0,0,PI/2);
   for(let i=0;i<12;i++){
    let a=i*PI/6;
    add('stone',i%2?0xffde6a:ivory,2.32*sin(a),12,z+2.32*cos(a),.224,.86,.224);
   }
   add('stone',cyan,0,11.26,z,.84,1.8,.84)
  }
  gate(0,-50,5,navy);
  for(const s of [-1,1])for(let j=-3;j<=3;j++)if(j){
   const z=j*11;
   block(s*14,2,z,1.4,2.1,8,0x95593e);block(s*14,3.07,z,1.69,.15,8.3,ivory);
   solid(s*14,z,1.2,2)
  }
  return
 }
 if(!stage){
  for(const s of [-1,1]){
   for(let i=0;i<10;i++){
    const z=11-8*i;
    if(i===0&&s<0)continue;
    house(s*(8.7+(i%3)*.89),z,-s*PI/2,roofs[(i+(s===1?1:0))%4],i%3!==2)
   }
   for(const q of [east,west])for(let i=0;i<4;i++)house(q.x+s*11,q.z+i*8-13,-s*PI/2,roofs[i],i%2===0);
   for(let j=0;j<4;j++){
    const x=s*(9+j*8.2),z=-96+j*1.3;
    tower(x,z,3.7-j*.47,j%2?scarlet:navy,true);
    block(x,6,z,9.1,14,2.4,ivory)
   }
   tower(s*12,-38,2.53,scarlet,true);
   tower(west.x+9*s,west.z-7,2.08,0xa02f44,false,true);
   tower(east.x+s*7,east.z-9,1.8,navy,true)
  }
  tower(0,-103,5.84,0x2364c8,true);gate(0,-93,5,navy);
  for(const z of [11,-7,-24,-51])bunting(-8,z,8,z,ground(0,z)+6);
  for(let i=-6;i<9;i++)for(const s of [-1,1]){
   const x=s*4.5,z=i*6+1,y=ground(x,z);
   if(i===0||i===3)continue;
   add('pole',navy,x,y+1.61,z,.082,3.3,.082);
   add('pole',gold,x,y+3,z,.36,.17,.36);add('stone',0xfff4a1,x,y+3.45,z,.33,.52,.33);
   add('cone',navy,x,y+4,z,.43,.47,.43);add('s',gold,x,y+4.31,z,.11);
  }
 }
 if(stage===2){
  for(const path of routes)for(let j=1;j<path.length;j++){
   const [x,z]=path[j-1],[a,b]=path[j],l=hypot(a-x,b-z),angle=atan2(z-b,a-x);
   for(let i=0;i<l;i+=1.02){
    const u=mix(x,a,i/l),v=mix(z,b,i/l);
    if(ground(u,v)>1.15)continue;
    block(u,1.13,v,1.06,.25,3.91,i%2<1?0xefad65:0xffc47a,angle);
    if(Math.round(i/1.02)%5===0)for(let s of [-1,1]){
     let A=u+s*sin(angle)*1.81,B=v+s*cos(angle)*1.81;
     add('pole',trim,A,.76,B,.13,2.31,.13);add('s',ivory,A,1.92,B,.16)
    }
   }
  }
  for(const q of camps){
   gate(q.x,q.z-10,3.48,0x219bce);
   tower(q.x+9,q.z-6,1.91,0xe45349,true)
  }
  for(const [x,z] of [[-11,43],[15,50],[26,12],[-26,3],[44,-41],[-42,76],[-32,-53],[57,60],[-19,-15],[20,-84]]){
   add('stone',trim,x,.47,z,4.37,.9,1.33);
   block(x,.91,z,6.17,.3,2,amber);add('pole',trim,x,4,z,.12,7.6,.12);
   for(let j=0;j<10;j++)block(x+.27+.138*j,7.24-.55*j,z+.63*sin(j*PI/10),.28*j+.17,.61,.143,j===7||j===3?scarlet:ivory);
   flag(x,7.49,z,scarlet);pawMark(x+1.14,4.53,z+.79,.7,navy)
  }
 }
 if(stage===3){
  gate(0,66,6,navy);
  for(const x of [-16,16])for(let i=0;i<5;i++)tower(x,62-i*16,2.75,navy,true);
  for(const q of [east,west,keep])gate(q.x,q.z-9,5.7,amber);
  for(let j=0;j<26;j++){
   const a=j*TAU/26,d=rand(126,176),x=d*cos(a),z=d*sin(a),h=rand(30,86);
   if(z>62&&abs(x)<40)continue;
   add('stone',0x6b8eb7,x,-38,z,rand(15,34),h+38,rand(18,31));
   add('cone',0xeaffff,x,h-11,z,18,25,18)
  }
 }
 if(stage===4||stage===5)for(let j=0;j<25;j++){
  const a=j*2.4,x=sin(a)*rand(82,129),z=cos(a)*rand(80,136),h=rand(23,52);
  const tint=stage===4?0xa85049:0x69bfe4;
  add('roof',tint,x,-2,z,12,h*1.78,12);
  add('roof',stage===4?0xff9447:0xf5fbff,x,h*.83-2,z,5,h*.29,5)
 }
 if(stage===6){
  for(let s of [-1,1])for(let i=-8;i<=8;i++){
   const x=s*82,z=i*11;
   block(x,2,z,2,6,11,navy);block(x,5,z,2.25,.55,11,gold);
   if(i%2===0)tower(x,z,2,scarlet,true)
  }
  for(const q of camps){
   gate(q.x,q.z-9,4,navy);
   for(const s of [-1,1]){
    const x=q.x+s*10,z=q.z-4;
    solid(x,z,2.2,18);canopy=[x,z,20,4];
    add('pole',copper,x,7,z,2.4,14,2.4);
    for(let j=1;j<7;j++)add('pole',j%2?navy:amber,x,j*2.27,z,2.66,.54,2.66);
    add('s',cyan,x,14,z,2.17);canopy=null
   }
  }
 }
 for(const q of camps){
  for(let i=0;i<2;i++){
   const x=q.x+(i?1:-1)*6.5,z=q.z+2;
   if(stage===2&&ground(x,z)<0)continue;
   faultLines.push({x,z})
  }
 }
}

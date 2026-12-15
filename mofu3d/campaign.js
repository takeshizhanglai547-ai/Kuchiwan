'use strict';
// Island story and combat use independent saves.
const key='inu3D.seven.v2';
let data={stage:0,hero:0,cleared:0,loop:0,coins:0,bag:[],load:[null,null,null],next:1,kills:0,quiet:false,soft:false,auto:true,best:[],seen:[]},saved=true;
try{Object.assign(data,JSON.parse(localStorage.getItem(key)||'{}'))}catch{}
function save(){try{localStorage.setItem(key,JSON.stringify(data))}catch{saved=false}}
const stage=data.stage;
const heroes=['inu','shima','nuko','guard8','genghis'],names=['イッヌ','シマダックス','ヌコ','ガードワン８号','チンギスワーン'];
const roles=[
 ['聖犬士','万能型。斬撃と真空波を使い分ける。',100,12,5.45,.31,'真空波','じげんざん'],
 ['拳聖','最速の手数。連撃で威力アップ。',88,9,6.4,.2,'旋風脚','百れつ肉球パンチ'],
 ['魔法使い','魔力を使って広い範囲を攻撃。通常弾で回復。',72,10,5.2,.42,'流れ星の大魔法','ほしふるよる'],
 ['重戦士','一撃が重く、攻撃中はひるみにくい。',165,23,4.05,.5,'大地ゆらし','メガトンクエイク'],
 ['弓使い','遠くから連射。３射目は敵をつらぬく。',82,11,5.98,.34,'金鷹の五連矢','アローボムレイン']
];
const regions=[
 {name:'風車の花道',lord:'花かんむりの ポポ',hint:'赤い輪から離れよう。花の種が飛んだら横によけよう。',grass:'#9bdc59',fog:0xc1eeff,sky:'1.,1.,1.',color:0xff768f,rocks:[],waves:[[0,1,0],[1,0,2,0]],pattern:['pulse','fan','pounce','ring']},
 {name:'さくらの迷い森',lord:'月うさぎ ミミル',hint:'花びらの道で加速！ 木をよけて着地の印から逃げよう。',grass:'#d2db70',fog:0xffdae1,sky:'1.12,.86,1.04',color:0xff85bb,rocks:[[-5,2,.9],[5,-3,.95]],waves:[[3,1,4,1],[4,3,1,2,1]],pattern:['pounce','pounce','burst','call']},
 {name:'ラムネの水路',lord:'潮ふき カニまる',hint:'水の中では足が遅くなる。二つの橋をダッシュで渡ろう。',grass:'#70d8a7',fog:0xb4f8ff,sky:'.82,1.,1.06',color:0x24c7dc,rocks:[[-7,-1,1],[7,2,1]],waves:[[5,3,2,0],[2,6,5,2,3]],pattern:['fan','dash','cross','ring']},
 {name:'きのこの段々丘',lord:'森の博士 ポルチーニ',hint:'きのこの上で大ジャンプ！ 胞子の輪と回復役に注意。',grass:'#88c876',fog:0xcfdbff,sky:'.85,.79,1.08',color:0xbe89ff,rocks:[[-4,-2,1.25],[0,1,1.35],[5,4,1.1],[-6,5,.9]],waves:[[7,4,0,3,0],[7,8,1,6,1,4]],pattern:['seeds','call','pulse','burst']},
 {name:'はちみつ火山',lord:'炎のこぐま マグマル',hint:'赤く光る地面は噴火の合図。噴火のあとに近づこう。',grass:'#f6b053',fog:0xffc48a,sky:'1.3,.72,.57',color:0xff7b2e,water:0xff8637,rocks:[[-4,0,.85],[4,0,.85],[0,-6,.88]],waves:[[8,6,3,2,5],[9,5,3,8,7,8]],pattern:['dash','seeds','pounce','pulse']},
 {name:'星ふる氷の庭',lord:'雪ぎつね ユキネ',hint:'氷の上は滑るよ。柱を盾にして、分身の弾をかわそう。',grass:'#b6ecff',fog:0xb9d3ff,sky:'.59,.72,1.08',color:0x7acaff,rocks:[[-5,-4,1.36],[5,4,1.36]],waves:[[9,4,6,9,2],[7,6,6,2,9,4]],pattern:['burst','blink','cross','fan']},
 {name:'虹のおしろ',lord:'星くも王 モック',hint:'外から迫る光の輪はジャンプ！ 後半は連続攻撃に気をつけて。',grass:'#b6a5eb',fog:0xd1befc,sky:'.75,.61,1.08',color:0xe692ff,rocks:[[-6,0,1],[6,0,1]],waves:[[6,7,8,3,5],[9,8,5,6,7,4],[6,1,4,8,3,5,0]],pattern:['call','cross','dash','ring','seeds','burst','pounce']}
];
const region=regions[stage],center={x:0,z:stage?0:15},radius=stage?10.8:9;
const poly=(r,n=32)=>Array.from({length:n+1},(_,i)=>[r*Math.sin(i*TAU/n),r*Math.cos(i*TAU/n)]);
region.paths=[poly(8.5),[[0,14],[0,0],[0,-15]]];
if(stage===2)region.paths=[[[0,-14],[-7,-7],[-7,5],[0,12],[7,5],[7,-7],[0,-14]],[[-9,4],[9,4]],[[-9,-5],[9,-5]]];
if(stage===1)region.paths.push([[-9,-6],[-2,-4],[3,2],[9,5]],[[-7,6],[0,-1],[6,-6]]);
if(stage>=3)region.paths.push(poly(4),[[-11,0],[11,0]]);
function fieldHeight(x,z){
 let y=1.14+.16*sin(x*.43)*cos(z*.4);
 if(stage===2)return mix(-.4,1.22,clamp((riverDist(x,z)-1.75)/2.08));
 if(stage===3)y+=.93*clamp((-z+3)/1.85)+1.1*clamp((-z-3)/1.8);
 if(stage===4)y+=1.42*Math.exp(-(x*x+z*z)/18);
 if(stage===6)y+=.77*clamp((6-hypot(x,z))/2);
 return y
}
function paintField(c){
 if(!stage)return;
 if(stage===1){
  for(const s of [-1,1]){
   patch(s*7,0,2.84,1.33,'#ffa4c4');
   for(let j=0;j<7;j++)patch(s*(4.9+j*.71),.24*cos(j*1.88),.29,.29,'#ffe5d7')
  }
 }
 for(let i=0;i<230;i++){
  const a=i*.18,d=10.86+sin(i)*.2;patch(sin(a)*d,cos(a)*d,.12,.12,'#fff5c6')
 }
 if(stage===6){
  for(let j=0;j<4;j++){
   c.beginPath();c.arc(0,0,3.7+j*.146,0,TAU);c.strokeStyle=['#f2959c','#ffea85','#76e5c9','#bca0ea'][j];c.lineWidth=.16;c.stroke()
  }
  for(let j=0;j<12;j++){
   const x=sin(j*PI/6)*4.68,z=cos(j*PI/6)*4.68;patch(x,z,.24,.24,'#fffbed')
  }
 }
 if(stage===5||stage===4){
  for(const [x,z] of [[4,4],[-4,-4],[4,-4],[-4,4]]){
   patch(x,z,2.21,2.21,stage===5?'#e2fdff':'#ea8355');patch(x,z,1.86,1.86,stage===5?'#8ed5ff':'#ac6556')
  }
 }
}
function buildField(){
 for(let j=0;j<100;j++){
  const theta=TAU*j/100,x=cos(theta)*radius,z=center.z+sin(theta)*radius;
  add('small',j%5===0?gold:0xfffbd5,x,floorAt(x,z)+.08,z,.071,j%5===0?.19:.069,.071)
 }
 if(!stage)return;
 if(stage===4||stage===5)for(const i of [-1,1])for(const j of [-1,1]){
  const x=4*i,z=4*j;
  for(let k=0;k<13;k++){
   const a=k*TAU/13,xx=x+2.14*sin(a),zz=z+2.14*cos(a);
   if(stage===4)add('stone',k%3===0?0xffc546:0x99434e,xx,ground(xx,zz),zz,.19,.112,.18,a);
   else add('small',0xfffeff,xx,ground(xx,zz)+.02,zz,.12,.081,.12)
  }
  if(stage===5)for(let k=0;k<3;k++)add('box',0xf4ffff,x,ground(x,z)+.05,z,1.6,.024,.052,0,k*PI/3);
 }
 if(stage===6)for(let i=0;i<6;i++){
  const o=new T.Mesh(new T.RingGeometry(10+i*.49,10.52+i*.49,58,1,0,PI),new T.MeshBasicMaterial({color:[0xdba6ff,0x7bafff,0x68edfb,0x8bea82,0xffeb61,0xff808d][i],side:T.DoubleSide}));
  o.position.set(0,2,-22);scene.add(o)
 }
 if(stage===3)for(let p of platforms){
  for(let i=0;i<8;i++)add('s',0xfff7d3,p.x+sin(i*PI/4)*.95,p.y+.02,p.z+cos(i*PI/4)*.95,.172,.044,.172)
 }
 if(stage===2){
  for(let j=-8;j<=9;j+=1.23){
   if(bridges.some(b=>abs(j-b)<1.63))continue;
   let x=river(j)+cos(j*3)*1.21;
   add('pole',0x52c683,x,.081,j,.44,.06,.43);
   for(let k=0;k<5;k++)add('s',0xff9ad6,x+.13*sin(k*1.26),.17,j+.13*cos(k*1.26),.1,.139,.1)
  }
 }
 for(let i=0;i<26;i++){
  let a=TAU*i/26,x=sin(a)*13,z=cos(a)*13;
  if(abs(x)<2.8)continue;
  if(stage===1)tree(x,z,1.2,1);
  if(stage===2||stage===6){
   if(i%2===0)tower(x,z,stage===2?.95:1.14,region.color,stage===6);
   else tree(x,z,1,stage===2?0:1)
  }
  if(stage===3||stage===4||stage===5){
   const y=ground(x,z),s=1.2+sin(i*3.71)*.28;
   if(stage===3){
    add('pole',cream,x,y+1.56*s,z,.61*s,3.21*s,.61*s);
    add('s',i%2?0xff5364:0xffa345,x,y+3.2*s,z,1.98*s,1.44*s,1.98*s);
    for(let j=0;j<7;j++)add('s',0xfff3cf,x+sin(j*TAU/7)*1.64*s,y+3.91*s,z+cos(j*TAU/7)*1.64*s,.27*s);
   }else{
    add('cone',stage===4?0x994651:0x6292d5,x,y+1,z,2.95*s,6.3*s,2.95*s);
    add('cone',stage===4?0xff9851:0xf1fbff,x,y+3.05*s,z,1.16*s,2.4*s,1.16*s)
   }
  }
 }
 for(const i of [-1,1])for(const j of [-1,1]){
  const x=i*(stage===1?2.8:6.1),z=j*(stage===1?3.6:2.2);
  if(stage===1)tree(x,z,.92,1);
  if(stage===5||stage===6){
   const y=ground(x,z);solid(x,z,.62,2.8);canopy=[x,z,y+3,1.24];
   add('pole',0x9c89c3,x,y+.8,z,.59,1.66,.59);
   for(let h of [.12,1.53])add('pole',gold,x,y+h,z,.69,.16,.69);
   add('stone',region.color,x,y+2.11,z,.53,.79,.53);canopy=null
  }
 }
 for(let i=0;i<14;i++){
  const x=sin(i*TAU/14)*11.28,z=cos(i*TAU/14)*11.28;
  flag(x,floorAt(x,z),z,region.color,1.15)
 }
}

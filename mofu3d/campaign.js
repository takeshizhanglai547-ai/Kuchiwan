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
const region=regions[stage];
const layouts=[
 [[0,15],[-44,-13],[43,6],[0,-46]],
 [[0,26],[-39,8],[29,-32],[-21,-46]],
 [[-9,19],[42,27],[-36,-27],[8,-39]],
 [[0,30],[46,-5],[-48,4],[0,0]],
 [[0,32],[-36,-28],[41,-21],[0,0]],
 [[0,27],[44,15],[-35,-38],[0,0]],
 [[0,24],[-45,-14],[46,-16],[0,-45]]
];
const landmarks=[
 ['風の丘','花の里','月の塔'],['花見の坂','桜の宿','月見台'],['川の市','潮の港','泉の森'],
 ['きのこ村','胞子の崖','森の庵'],['蜜の宿','火吹き峠','琥珀の塔'],['雪の村','氷の庭','星見台'],['虹の宿','雲の森','光の塔']
];
const camps=layouts[stage].map(([x,z],i)=>({x,z,i,name:landmarks[stage][i]||'王の門'}));
const [startCamp,west,east,keep]=camps;
const pt=o=>[o.x,o.z];
const routes=[[pt(startCamp),[startCamp.x,55],[-23,48],[-49,28],pt(west)],
 [pt(startCamp),[0,0],pt(keep)],[pt(west),[-17,3],pt(startCamp),[21,9],pt(east)],
 [pt(west),[-42,-37],pt(keep),[35,-43],pt(east)],
 [pt(east),[50,28],[28,47],[startCamp.x,55]],[[0,0],pt(east)],[[0,0],pt(west)]];
if(stage===2)routes.push([[-45,4],[49,4]],[[-43,-5],[35,-5]]);
const coast=(x,z)=>Math.hypot(x,z)+4*Math.sin(x*.14+stage)+3*Math.cos(z*.16-stage)+2*Math.sin((x+z)*.22);
// Blend the regional landforms into the approaches to the forts.
function relief(x,z){
 const h=sin(.085*x+stage)*cos(.086*z-stage),ridge=sin(.12*x+.061*z);
 switch(stage){
  case 1:return 2.8*(1+h)+1.6*ridge;
  case 2:return .4+.35*h;
  case 3:return 1.55*(2+Math.tanh(4*h)+Math.tanh(4*ridge));
  case 4:return 5.8*Math.exp(-((x+17)**2+(z+16)**2)/342)+2*(1+ridge);
  case 5:return 1.9*(1+Math.tanh(3*ridge))+.9*(1+h);
  case 6:return 4.5*clamp((-z+12)/43)+1.1*h;
  default:return 2.2*(1+h)
 }
}
const checkpoint=()=>data.trails?.[stage]||0;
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
  let a=TAU*i/26,x=sin(a)*(17+i%5*8),z=cos(a)*(18+i%7*6);if(road(x,z)<4||camps.some(q=>hypot(x-q.x,z-q.z)<10)||ground(x,z)<.3)continue;
  if(abs(x)<2.8)continue;
  if(stage===1)tree(x,z,1.2,1);
  if(stage===2||stage===6){
   if(i%2===0)tower(x,z,stage===2?.95:1.14,region.color,stage===6);
   else tree(x,z,1,stage===2?0:1)
  }
  if(stage===3||stage===4||stage===5){
   const y=ground(x,z),s=1.2+sin(i*3.71)*.28;
   solid(x,z,(stage===3?.61:1.85)*s,4.7*s);canopy=[x,z,y+4.7*s,2.9*s];
   if(stage===3){
    add('pole',cream,x,y+1.56*s,z,.61*s,3.21*s,.61*s);
    add('s',i%2?0xff5364:0xffa345,x,y+3.2*s,z,1.98*s,1.44*s,1.98*s);
    for(let j=0;j<7;j++)add('s',0xfff3cf,x+sin(j*TAU/7)*1.64*s,y+3.91*s,z+cos(j*TAU/7)*1.64*s,.27*s);
   }else{
    add('cone',stage===4?0x994651:0x6292d5,x,y+1,z,2.95*s,6.3*s,2.95*s);
    add('cone',stage===4?0xff9851:0xf1fbff,x,y+3.05*s,z,1.16*s,2.4*s,1.16*s)
   }
   canopy=null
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

}

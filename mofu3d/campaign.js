'use strict';
// Island story and combat use independent saves.
const key='inu3D.seven.v2';
let data={stage:0,hero:0,cleared:0,loop:0,coins:0,bag:[],load:[null,null,null],next:1,kills:0,quiet:false,soft:false,auto:true,best:[],seen:[]},saved=true;
try{Object.assign(data,JSON.parse(localStorage.getItem(key)||'{}'))}catch{}
const vista=Number(new URLSearchParams(location.search).get('view'));
const tour=Number.isInteger(vista)&&vista>=1&&vista<=7;
if(tour){data.stage=vista-1;data.trails={};data.lastCamp={};data.soft=true}
function save(){if(tour)return;try{localStorage.setItem(key,JSON.stringify(data))}catch{saved=false}}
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
 {name:'ワンワン王国・城下町',lord:'花かんむりの ポポ',hint:'３つの旗を救って、お城の正門へ。ひびの入った岩は攻撃でくずせるよ。',grass:'#87d754',fog:0xa8e3fc,sky:'1.,1.,1.',color:0xff768f,rocks:[],waves:[[0,1,0],[1,0,2,0]],pattern:['pulse','fan','pounce','ring']},
 {name:'星冠城の大広間',lord:'月うさぎ ミミル',hint:'赤いじゅうたんで加速！ 柱のかげで星の弾をよけよう。',grass:'#e2d7fc',fog:0xb4addf,sky:'1.12,.86,1.04',color:0xff85bb,rocks:[[-5,2,.9],[5,-3,.95]],waves:[[3,1,4,1],[4,3,1,2,1]],pattern:['pounce','pounce','burst','call']},
 {name:'空映しの大湖',lord:'潮ふき カニまる',hint:'橋を走ろう。水に入ったらダッシュで波に乗れるよ。',grass:'#70d8a7',fog:0xb4f8ff,sky:'.88,1.,1.07',color:0x24c7dc,rocks:[[-7,-1,1],[7,2,1]],waves:[[5,3,2,0],[2,6,5,2,3]],pattern:['fan','dash','cross','ring']},
 {name:'巨人たちの山嶺',lord:'森の博士 ポルチーニ',hint:'大昇降機で雲の上へ。金色の台で大ジャンプ！',grass:'#83cdb0',fog:0xcfdbff,sky:'1.,.98,1.04',color:0xbe89ff,rocks:[[-4,-2,1.25],[0,1,1.35],[5,4,1.1],[-6,5,.9]],waves:[[7,4,0,3,0],[7,8,1,6,1,4]],pattern:['seeds','call','pulse','burst']},
 {name:'夕焼けの大鍛冶場',lord:'炎のこぐま マグマル',hint:'赤く光る地面は噴火の合図。噴火のあとに近づこう。',grass:'#f6b053',fog:0xffc48a,sky:'1.3,.72,.57',color:0xff7b2e,water:0xff8637,rocks:[[-4,0,.85],[4,0,.85],[0,-6,.88]],waves:[[8,6,3,2,5],[9,5,3,8,7,8]],pattern:['dash','seeds','pounce','pulse']},
 {name:'極光の氷晶庭園',lord:'雪ぎつね ユキネ',hint:'氷の上は滑るよ。柱を盾にして、分身の弾をかわそう。',grass:'#a7d9ff',fog:0xb9d3ff,sky:'.59,.72,1.08',color:0x7acaff,rocks:[[-5,-4,1.36],[5,4,1.36]],waves:[[9,4,6,9,2],[7,6,6,2,9,4]],pattern:['burst','blink','cross','fan']},
 {name:'天空要塞の甲板',lord:'星くも王 モック',hint:'外から迫る光の輪はジャンプ！ 後半は連続攻撃に気をつけて。',grass:'#ecbb82',fog:0xd1befc,sky:'.75,.61,1.08',color:0xe692ff,rocks:[[-6,0,1],[6,0,1]],waves:[[6,7,8,3,5],[9,8,5,6,7,4],[6,1,4,8,3,5,0]],pattern:['call','cross','dash','ring','seeds','burst','pounce']}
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
const worldSize=stage===1?1:stage===6?1.35:1.88;
const reachEdge=68*worldSize;
for(const [i,q] of layouts[stage].entries())if(i){q[0]*=worldSize;q[1]*=worldSize}
if(stage===1)layouts[1]=[[0,26],[-36,0],[36,0],[0,-44]];
if(stage===2)layouts[2]=[[0,62],[78,22],[-74,-43],[0,-90]];
if(stage===3)layouts[3]=[[0,74],[79,0],[-73,-24],[0,-85]];
const landmarks=[
 ['花の市場','風車の丘','水の庭'],['大回廊','月の間','陽の間'],['船着場','風待ち港','白鳥の島'],
 ['空の駅','巨人の村','笛吹き峠'],['蜜の宿','火吹き峠','琥珀の塔'],['雪の村','氷の庭','星見台'],['主甲板','左の機関','右の機関']
];
const camps=layouts[stage].map(([x,z],i)=>({x,z,i,name:landmarks[stage][i]||['城の正門','玉座','水の門','天の関','火の門','星の門','操舵室'][stage]}));
const [startCamp,west,east,keep]=camps;
const pt=o=>[o.x,o.z];
const routes=stage===1?[[[0,52],[0,-54]],[[-51,0],[51,0]],[[-36,26],[-36,-44],[36,-44],[36,26],[-36,26]]]:
stage===2?[[pt(startCamp),pt(west),pt(keep),pt(east),pt(startCamp)],[pt(startCamp),[0,0],pt(keep)],[pt(east),[0,0],pt(west)]]:
[[pt(startCamp),[0,reachEdge*.85],[-reachEdge*.64,reachEdge*.48],pt(west)],
 [pt(startCamp),[0,0],pt(keep)],[pt(west),[-36,3],pt(startCamp),[31,9],pt(east)],
 [pt(west),[-60,-57],pt(keep),[60,-57],pt(east)],
 [pt(east),[reachEdge*.64,reachEdge*.49],[0,reachEdge*.85]],[[0,0],pt(east)],[[0,0],pt(west)]];
const coast=(x,z)=>stage===1?Math.max(abs(x),abs(z))*1.18:stage===6?Math.max(abs(x)*1.11,abs(z)):Math.hypot(x,z)+4*Math.sin(x*.14+stage)+3*Math.cos(z*.16-stage)+2*Math.sin((x+z)*.22);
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
  if(stage<4)return;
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
 for(let i=0;i<26;i++){
  let a=TAU*i/26,x=sin(a)*(17+i%5*8),z=cos(a)*(18+i%7*6);if(road(x,z)<4||camps.some(q=>hypot(x-q.x,z-q.z)<10)||ground(x,z)<.3)continue;
  if(abs(x)<2.8)continue;
  if(stage===1)tree(x,z,1.2,1);
  if(stage===6){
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

  if(stage===5||stage===6){
   const y=ground(x,z);solid(x,z,.62,2.8);canopy=[x,z,y+3,1.24];
   add('pole',0x9c89c3,x,y+.8,z,.59,1.66,.59);
   for(let h of [.12,1.53])add('pole',gold,x,y+h,z,.69,.16,.69);
   add('stone',region.color,x,y+2.11,z,.53,.79,.53);canopy=null
  }
 }

}

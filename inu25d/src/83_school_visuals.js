(function(){'use strict';
const G=window.G;
// Reading guides for the original sixteen problems in each subject.
const guides=`
舌を巻く→敵ながらあっぱれ
腕前は認める→作戦は？
橋がきしむ→二の足を踏む
困る旅人→商人の態度
あれば→のに
雨はやむ→川は増水
まだ一日→もう一日
古い橋→修理→使える
寺の中→境内
一矢→報いる
部隊を率いる→決戦に臨む
潔く→負けを認める
品質→被害
命令を出す→賛成する
重さ→時間
驚き→除く
100％→残り75％→さらに2/3
原価800円→利益2割→売値
150g・8％→加水→5％
200g・5％→混合→300g・10％
行き4km/h→同じ距離→帰り6km/h
先発5分→差は毎分25m
列車120m→橋480m
6cm→14cm→高さ？
半径6cm→120°→弧＋半径2本
20×15cm²→水位＋2cm
赤3：青5→赤3：青4
12匹→足34本
12日で完成→6日で完成
百の位→十の位→偶数
6で余り3→8で余り3
地図6cm→実際の距離→分速75m
左 50g×12→支点→右 30g×8＋？
鏡との角→30度
電池1個→並列2個
巻き数を変える→他の条件は？
水50g→60度→20度
塩酸＋石灰石→気体？
透明な部分→白い部分
同じ重さ→氷から水へ
表をふさぐ8g→両面1g
ふ入りの葉→光→ヨウ素液
おしべを取る→袋をかぶせる
心臓→肺→心臓
午後6時・南→西へ約90度
午後8時→1か月後
急流→ゆるやかな流れ
乾球25℃→湿球23℃と19℃
北西の風→日本海→山地
温暖→出荷を早める
高原の夏→出荷時期
少雨→水を確保
木曽三川→水害を防ぐ
重い原料→工場の立地
山から平地へ→果樹園
等高線が密→傾き？
奈良時代→新しい田
元寇→御家人の恩賞
楽市・楽座→城下町
江戸と領地→行き来
明治→古い順
国会が指名→任命は？
法律と憲法→最終判断
市の予算→提案→議決`.trim().split('\n');
G.lessonGuides=bank=>bank.forEach((q,i)=>{
 q.fig=guides[i].split('→');q.solve=[q.fig[0],q.answer];
 q.kind=({21:'chase',23:'trapezoid',32:'lever',33:'mirror'})[i];
});
function drawing(q,done){
 const labels=done?q.solve:q.fig;
 const stroke='#24736a',hot='#cf6335';
 const rect=(x,y,w,h,color)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="3" fill="'+color+'"/>';
 const line=(x,y,u,v,c=stroke)=>'<path d="M'+x+' '+y+' L'+u+' '+v+'" stroke="'+c+'" stroke-width="2.5" stroke-linecap="round"/>';
 const shape=points=>'<polygon points="'+points+'" fill="#bde6d5" stroke="'+stroke+'" stroke-width="2"/>';
 const text=(x,y,s)=>'<text text-anchor="middle" fill="#284a48" x="'+x+'" y="'+y+'" font-size="13">'+s+'</text>';
 let art='';
 const v=q.values||[];
 const circle=(x,y,r,c)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+c+'"/>';
 switch(q.kind){
  case 'region':{
   // Schematic regional route, with the northern end on the right.
   const regions=['九州','四国','中国','近畿','中部','関東','東北','北海道'];
   const points=[[30,41],[78,51],[77,28],[119,36],[153,26],[193,37],[225,17],[272,15]];
   for(const [i,[x,y]] of points.entries()){

    if(i&&i!==2)art+=line(points[i-1][0],points[i-1][1],x,y,'#93b4a2');
    if(i===2||i===3)art+=line(points[i-2][0],points[i-2][1],x,y,'#93b4a2');
   }
   for(const [i,[x,y]] of points.entries()){
    const active=v[0]===regions[i]&&(done||v[1]!==0||q.fig.length===3),w=i===7?50:38;
    art+=rect(x-w/2,y-10,w,20,active?'#ffcc72':'#d4e7df')+text(x,y+5,regions[i]);
   }
   art+=text(245,61,'地方の位置（略図）');break;
  }
  case 'history':case 'series':{
   art=line(22,39,272,39)+shape('272,34 288,39 272,44');
   for(let i=0;i<3;i++){
    const x=52+i*95;
    art+=circle(x,39,6,i===1?hot:stroke)+text(x,24,q.kind==='series'?v[0]+4*i:done?v[i]+'年':['古い','中間','新しい'][i]);
    if(i<2&&q.kind==='series')art+=text(x+46,61,'＋4');
   }break;
  }
  case 'kanji':case 'writing':{
   for(let i=0;i<2;i++){
    const x=93+60*i;
    art+=rect(x,7,54,54,'#ffedce')+line(x+27,8,x+27,59,'#f3d6aa')+line(x,34,x+54,34,'#f3d6aa');
    art+='<text x="'+(x+27)+'" y="47" font-family="serif" font-size="36" fill="#16554a" text-anchor="middle">'+(done||q.kind==='kanji'?v[0][i]:'？')+'</text>';
   }break;
  }
  case 'trees':{
   art='<ellipse cx="150" cy="34" rx="87" ry="24" fill="#b6dfec"/>';
   for(let i=0;i<v[0];i++){
    const a=i*2*Math.PI/v[0];art+=circle(150+87*Math.cos(a),34+24*Math.sin(a),2.7,stroke);
   }
   if(done){
    art+=line(104,32,196,32)+circle(104,32,5,stroke)+circle(196,32,5,stroke)+circle(135,32,4,hot)+circle(165,32,4,hot)+text(150,51,'各区間に2本');
   }else art+=text(150,39,'池');break;
  }
  case 'multiples':{
   for(let n=1;n<=12;n++){
    const x=28+(n-1)*22;art+=text(x,20,n);
    if(n%2===0)art+=circle(x,34,5,stroke);
    if(n%3===0)art+=circle(x,51,5,hot);
   }art+=text(10,38,'2')+text(10,55,'3');break;
  }
  case 'spring':{
   for(let i=0;i<3;i++){
    const x=43+i*80;art+=line(x-12,5,x+12,5);
    for(let j=0;j<8;j++)art+=line(x+(j%2?5:-5),6+j*(3+i),x+(j%2?-5:5),6+(j+1)*(3+i));
    art+=rect(x-9,30+8*i,18,10,hot)+text(x+34,37+8*i,['10cm','14cm',done?q.answer:'？'][i]);
   }break;
  }
  case 'stars':art=rect(5,4,290,60,'#213551')+line(94,32,206,32,'#e9c059')+shape('97,25 81,32 97,39')+'<text x="20" y="40" font-size="21" fill="#fff1af">西 ★</text><text x="222" y="40" font-size="21" fill="#fff1af">★ 東</text>';break;
  case 'pulley':art=line(70,5,170,5)+line(102,5,102,35)+line(146,6,146,35,hot)+circle(124,34,22,stroke)+circle(124,34,13,'#cae8da')+rect(116,54,16,12,hot)+text(211,24,'↑ 引くひも')+text(208,59,'荷物');break;
  case 'trapezoid':{
   const w=82*(v.length?v[0]/v[1]:6/14);
   art=shape('68,55 '+(150-w)+',12 '+(150+w)+',12 232,55')+line(150,12,150,55,hot)+text(112,40,q.fig[0])+text(187,42,q.fig[1])+text(264,37,q.fig[2]);break;
  }
  case 'diamond':art=shape('62,34 150,5 238,34 150,63')+line(62,34,238,34)+line(150,5,150,63,hot)+text(102,26,q.fig[1])+text(177,54,q.fig[0]);break;
  case 'triangle':art=shape('92,9 92,57 210,57')+line(92,9,210,9,'#afbcba')+line(210,9,210,57,'#afbcba')+text(58,36,q.fig[0])+text(155,50,q.fig[1]);break;
  case 'semi':art='<path d="M97 58 A53 53 0 0 1 203 58Z" stroke="#24736a" fill="#cfeddf" stroke-width="2"/>'+line(150,58,150,5,hot)+text(239,39,q.fig[0]);break;
  case 'mirror':{
   const a=Number.parseInt(q.fig[1])*Math.PI/180,x=Math.cos(a)*62,y=Math.sin(a)*62;
   art=line(42,56,258,56)+line(150,56,150,3,'#7e9d9c')+line(150-x,56-y,150,56,hot)+line(150,56,150+x,56-y,hot)+text(60,45,q.fig[1])+text(251,46,'鏡');break;
  }
  case 'lever':if(String(q.fig[2]).includes('30g')){
   art=shape('160,21 148,46 172,46')+line(40,21,240,21)+text(48,14,'左12cm')+text(238,14,'右8cm')+text(158,14,'支点')+line(40,21,40,42)+line(220,21,220,50,hot)+line(240,21,240,31)+text(40,56,'50g')+text(196,64,'右6cm・？')+text(252,44,'30g');break;
  }art=shape('166,28 151,57 181,57')+line(28,28,258,28)+line(28,28,28,44)+rect(16,43,24,16,hot)+rect(246,29,24,16,hot)+text(82,18,q.fig[0])+text(230,18,q.fig[2]);break;
  case 'sound':case 'chase':art=line(38,21,242,21)+line(38,47,242,47,hot)+shape('240,16 250,21 240,26')+shape(q.kind==='sound'?'47,42 37,47 47,52':'240,42 250,47 240,52')+rect(253,7,10,53,'#956548');break;
  case 'shade':art=shape('35,57 35,37 75,57')+shape('118,57 118,7 218,57')+text(18,40,'1m')+text(190,28,'？');break;
  case 'fraction':for(let i=0;i<v[0];i++)art+=rect(35+i*230/v[0],14,230/v[0]-3,34,i<v[1]?hot:stroke);break;
  case 'bar':v.forEach((n,i)=>{art+=rect(36,5+20*i,210*n/Math.max(...v),14,i===0?stroke:hot)+text(272,17+20*i,n);});break;
 }
 const escape=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;');
 return (art?'<svg viewBox="0 0 300 68" aria-hidden="true">'+art+'</svg>':'')+
 '<div class="lesson-flow">'+labels.map(s=>'<span>'+escape(s)+'</span>').join('<i aria-hidden="true">›</i>')+'</div>';
}
G.lessonDrawing=drawing;
})();

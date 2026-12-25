// Ninth journey • the last page of the illustrated scroll.
(function(){'use strict';
const G=window.G,F=G.foes,H=F.h;
const chapters=[
 {name:'桃太郎の桃川',kana:'ももたろうのももかわ',shape:'peachOni',boss:'泣き虫赤鬼・モモ丸',pup:'きびだんご小鬼',hp:910,color:'#ff9579',
 intro:'シッヌが拾った絵巻から、どんぶらこ、と大きな桃が流れてきた。中で赤鬼の子が、ちぎれた「めでたし」を抱えて泣いている。',
 epilogue:'きびだんごを半分こすると、鬼のつのから黒い墨がぽたり。巻物の切れはしには、金太郎の山をさす赤い足あとが残った。',
 lines:['鬼の子、おなかが鳴ってるよ。おだんご、いっしょに食べようよ。','ひとつ分けたら、友だちがひとり増えたワン！'],
 lesson:['鬼に金棒','おににかなぼう','強いものに、さらに頼もしい力が加わること。','「鬼に金棒」だワン！ でも、ぼくの金棒はおだんご味だぞ！'],
 change:'桃を割るぞ！ どんぶら、どっかーん！',farewell:'鬼だって、仲間に入りたかったんだワン。おだんご、ひとつは弟くんに！',
 hint:'マッドワンコはたたくたびに怒るにゃ。真っ赤になったら地面を見てジャンプ！'},
 {name:'金太郎の足柄山',kana:'きんたろうのあしがらやま',shape:'cedarBear',boss:'足柄の横綱・クマ五郎',pup:'こぐま力士',hp:1050,color:'#ffbd68',
 intro:'足柄山の丸太橋が真っ二つ。墨でまっ黒になった番人は、金太郎と約束した最後の一番を、もう百回もくり返していた。',
 epilogue:'「これで引き分け！」とクマ五郎が丸太をかつぎ、谷に橋をかけた。向こう岸で、小さな亀が竜宮城の鍵をふっている。',
 lines:['おすもうなら、ぼくも得意。四本足でふんばるワン！','勝ったかって？ ふたりで橋を直したから、ふたりの勝ち！'],
 lesson:['気は優しくて力持ち','きはやさしくてちからもち','力が強くて、心も優しい人のこと。','「気は優しくて力持ち」！ その名にかけて、のこったワン！'],
 change:'土俵は山いっぱいだ！ どすこいっ！',farewell:'まいったワン！ 今度は力くらべより、丸太の橋をいっしょに作ろう。',
 hint:'クマ五郎の四股は正面にひびくにゃ。足を上げたら奥へ回ってみて。'},
 {name:'浦島太郎の竜宮城',kana:'うらしまたろうのりゅうぐうじょう',shape:'reefTurtle',boss:'玉手箱の守り手・カメ姫',pup:'真珠のかめ兵',hp:1120,color:'#79e8df',
 intro:'亀の背に乗って海の底へ。浦島太郎が帰ったあと、竜宮城では時計が逆回り。玉手箱を守るカメ姫だけが、同じ一日を覚えていた。',
 epilogue:'ぱかり。箱から出たのは煙ではなく、ぴかぴかの絵巻だった。紙のすみの満月に、金色の竹が一本すっと伸びる。',
 lines:['箱を開けるの、こわいよね。せーので開けてみようか？','おひげ、はえてない？ よかったあ。次は月までひと泳ぎ！'],
 lesson:['時は金なり','ときはかねなり','時間はお金と同じように貴重だから、大切にしようということ。','「時は金なり」ですワン。竜宮の一秒、お返しあそばせ！'],
 change:'玉手箱よ、潮の流れを巻き戻して！',farewell:'あしたが来るのね！ まずは浦島さんに、百年ぶりのお手紙ですワン。',
 hint:'戻ってくる真珠に気をつけて。行きと帰りで二度よけるにゃ！'},
 {name:'かぐや姫の竹林',kana:'かぐやひめのちくりん',shape:'moonHare',boss:'月の使い・うさかぐや',pup:'望月のうさ丸',hp:1240,color:'#ffda88',
 intro:'竹の中に、月へ帰るはずのうさかぐやが隠れている。「おしまい」を書くと友だちに会えなくなる。そう思って絵巻を破いたのは、この子だった。',
 epilogue:'「物語は何度でも開けるよ」。うさかぐやは三日月の舟にみんなを乗せ、春の来なくなった花咲の里へこぎ出した。',
 lines:['さよならが苦手なの、ぼくも同じだワン。','じゃあ明日の夜も、同じお月さまで待ち合わせ！'],
 lesson:['月とすっぽん','つきとすっぽん','見かけが似ていても、中身にとても大きな違いがあること。','ふたつの月は「月とすっぽん」。本物のわたしはどっちだワン？'],
 change:'月の羽衣、もう一度だけ空を渡らせて！',farewell:'お別れの言葉、変えるワン。「さよなら」じゃなくって、「また明日」！',
 hint:'三日月の突進はジグザグに走るにゃ。光る輪の間に逃げ込もう！'},
 {name:'花咲じいさんの里',kana:'はなさかじいさんのさと',shape:'blossomShiro',boss:'花守りの白犬・ポチ',pup:'桜の子犬',hp:1530,color:'#ffabc8',
 intro:'枯れ木の下で、ポチが灰のかごを抱えてふるえていた。最後の一行にしみこんだ墨が、花咲じいさんとの春の記憶を雪でおおってしまったのだ。',
 epilogue:'ここ掘れ、ワンワン！ 出てきたのは「めでたし、めでたし」の続き。『あくる日も、みんなで遊びました』。桜の下で、絵巻はそっと閉じた。',
 lines:['灰をまくのは、風がふいたとき。ぼくがしっぽで風を起こすよ！','あっ、シッヌがもう一度読んでって。むかしむかし、あるところに……。'],
 lesson:['枯れ木に花が咲く','かれきにはながさく','一度おとろえたものに、再び勢いが戻ること。','もう一度「枯れ木に花が咲く」まで、この桜を守るんだワン！'],
 change:'雪の中で眠るつぼみよ、目を覚ませ！',farewell:'見て、じいちゃん！ ぼくのしっぽにも、ひとつ咲いたワン！',
 hint:'ポチの桜吹雪は二度強くなるにゃ。花が降る前に足もとの輪を見てね。'}
];
const move=(name,pose,windup,recover,...events)=>({name,pose,windup,recover,events});
const circle=(at,x,z,r,zr,dmg,fx,anchor='target',extra={})=>({at,kind:'zone',anchor,x,z,r,zr,dmg,fx,y1:1.9,...extra});
const shot=(at,projectile,angles,speed,damage,extra={})=>({at,kind:'shot',projectile,angles,speed,damage,...extra});
const run=(at,frames,speed,damage,extra={})=>({at,kind:'dash',frames,speed,damage,fx:'windRibbon',reach:1.19,...extra});
const jumpTo=(at,offset)=>({at,kind:'blink',offset});
const decks=[
 [
  move('ころころ三色だんご','cast',28,33,...[-.18,0,.18].map((a,i)=>shot(6+i*9,'candy',[a],.21+i*.034,15,{bounce:true,vy:.10,grav:-.011}))),
  move('桃割りのひと振り','slam',34,38,circle(18,1.25,0,2.1,.94,24,'shock','boss',{launch:.32})),
  move('鬼のかけっこ','rush',30,36,run(6,17,.24,21),shot(30,'candy',[-.16,.16],.28,17)),
  move('きびの実はじけ','spin',39,40,circle(17,0,0,2.15,1.2,23,'shock','boss'),shot(34,'star',[-.26,-.13,0,.13,.26],.29,20)),
  move('どんぶらこ大波','sweep',40,46,...[-1.3,0,1.3].map((z,i)=>circle(16+13*i,0,z,3.2,.36,25,'ring','target',{box:true}))),
  move('桃源郷の千本ノック','cast',44,40,shot(8,'candy',[-.24,0,.24],.25,20,{bounce:true,vy:.13,grav:-.009}),jumpTo(24,-2.2),run(38,15,.26,27)),
 ],
 [
  move('足柄おしだし','rush',32,34,run(6,23,.23,22,{armor:true}),circle(32,.9,0,1.5,.65,23,'dustRing','boss')),
  move('熊の四股ふみ','slam',35,40,...[-1,1].map((z,i)=>circle(16+i*23,1,z*.64,2.3,.59,25,'shock','boss',{y1:.65}))),
  move('山鳴りのつぶて','cast',34,38,shot(10,'rock',[-.22,0,.22],.25,18,{vy:.12,grav:-.009,bounce:true})),
  move('杉山うっちゃり','sweep',38,38,circle(17,1.1,0,2.15,1,26,'shock','boss',{launch:.42}),run(30,17,.28,25,{jump:.22})),
  move('谷渡り三連跳び','rush',42,46,run(5,21,.23,22,{jump:.28}),circle(28,1,0,2,1.3,26,'shock','boss'),run(39,16,.23,25,{back:true,jump:.22})),
  move('足柄山の大雪崩','slam',46,47,...[-1.8,1.8,0].map((x,i)=>circle(16+15*i,x,0,1,1.2,28,'dustRing','target',{launch:.30})))
 ],
 [
  move('往復の真珠','cast',28,33,shot(6,'ball',[-.14,.14],.31,16,{returnAt:18,pierce:1}),shot(26,'ball',[0],.36,19,{returnAt:13})),
  move('甲羅の独楽','spin',31,36,run(5,19,.26,20,{armor:true}),circle(26,0,0,1.8,1.2,22,'ring','boss')),
  move('玉手箱のまどろみ','cast',37,44,circle(20,0,0,1.45,.86,18,'smoke','target',{status:'sleep',linger:16})),
  move('潮目の舞い','rush',37,40,run(7,15,.24,21,{sidestep:.06}),jumpTo(24,-2.3),shot(37,'wave',[-.19,0,.19],.34,23)),
  move('竜宮門・潮返し','sweep',44,48,shot(10,'ball',[-.23,0,.23],.29,24,{opposite:true}),circle(38,0,0,3,.44,28,'windRibbon','target',{box:true})),
  move('千年の泡時計','cast',48,46,shot(13,'ball',[-.32,-.16,0,.16,.32],.24,20,{returnAt:23,pierce:1}),circle(48,0,0,1.4,1.0,26,'magic','target',{status:'slow'}))
 ],
 [
  move('竹の子とび','rush',27,30,run(5,22,.26,22,{jump:.28}),circle(29,.3,0,1.7,.8,24,'stars','boss')),
  move('十五夜のかくれんぼ','sweep',31,35,jumpTo(5,-2),circle(24,1.4,0,2.1,.73,26,'slash','boss')),
  move('金の笹舟','cast',32,36,shot(9,'star',[-.23,0,.23],.31,19),shot(28,'star',[-.11,.11],.35,21)),
  move('竹取の光柱','cast',40,42,...[-1.7,0,1.7].map((x,i)=>circle(18+i*11,x,0,.69,.86,24,'thunder','target',{y1:4}))),
  move('十三夜の逆さ月','spin',39,42,shot(10,'wave',[0],.39,23,{opposite:true}),jumpTo(24,2.1),run(37,16,.29,27)),
  move('羽衣のかげろう','sweep',44,49,jumpTo(7,-2.6),shot(21,'star',[-.15,0,.15],.33,22),jumpTo(35,1.7),circle(54,1.25,0,2.2,1.3,29,'stars','boss'))
 ],
 [
  move('ここ掘れワンワン','slam',30,33,...[0,1.5,-1.5].map((x,i)=>circle(16+i*12,x,0,.85,.78,22,'dustRing','target',{launch:.29}))),
  move('薄紅の風','cast',32,36,shot(10,'heart',[-.25,-.12,0,.12,.25],.26,19,{returnAt:21})),
  move('雪だまりのしっぽ','spin',34,38,circle(16,.36,0,2,1.4,26,'windRibbon','boss'),shot(31,'ice',[-.11,.11],.34,22)),
  move('鈴鳴り春一番','rush',38,40,run(7,19,.31,24,{jump:.25}),shot(30,'heart',[-.22,0,.22],.33,24,{opposite:true})),
  move('枯れ木に花を','cast',43,44,circle(18,0,0,1.45,1.1,26,'magic','target',{y1:3.8}),shot(39,'heart',[-.19,0,.19],.38,25,{returnAt:16})),
  move('花守り・千本桜','spin',46,50,...[-1.25,1.25,0].map((z,i)=>circle(17+16*i,0,z,3.7,.38,29,'windRibbon','target',{y1:3.3,box:true})),shot(63,'heart',[-.14,.14],.35,23))
 ]
];
function fight(e){
 const p=H.target(e);if(!p)return H.stop(e);
 H.face(e,p);
 const pool=e.def.roundMoves,phase=e.phaseLevel||((e._frenzyForm===(e.form||1))?2:1);
 const count=phase===1?3:phase===2&&e.def.thirdPhase?5:pool.length;
 if(e._talePhase!==phase){e._taleCursor=phase===1?0:count-1;e._talePhase=phase;}
 const index=e._taleCursor%count,m=pool[index];
 if(Math.abs(e.x-p.x)>m.reach||Math.abs(e.z-p.z)>m.lanes)return H.walkTo(e,p.x-e.face*Math.min(1.55,m.reach*.55),p.z);
 H.stop(e);
 if(e.cool<=0&&H.attack(e,m,m.windup))e._taleCursor=index+1;
}
const marksOff=e=>G.roundMoves.marks(e,true);
function init(e){e.onInterrupt=()=>marksOff(e);}
const littleMoves=[
 move('きび投げ','cast',27,36,shot(10,'candy',[0],.25,14,{bounce:true,vy:.09,grav:-.01})),
 move('山の突き出し','rush',28,38,run(8,14,.2,17)),
 move('あわぶく','cast',29,37,shot(10,'ball',[-.085,.085],.21,15)),
 move('月うさ跳び','rush',26,36,run(6,17,.21,16,{jump:.22})),
 move('桜しっぽ','spin',26,33,circle(16,.75,0,1.46,.84,16,'windRibbon','boss'))
];
for(const [i,tale]of chapters.entries()){
 const {shape,color}=tale,n=i+1,id='lap9Boss'+n,small='talePup'+n;
 const deck=decks[i];G.roundMoves.register(shape,color,deck.slice(0,-1),deck.at(-1),['honey','column','tide','lightning','wind'][i]);
 F.define(id,{name:tale.boss,title:tale.name,boss:true,elite:true,hp:tale.hp,spd:[.058,.052,.054,.073,.069][i],height:[2.72,2.94,2.62,3.02,2.72][i],radius:i===1?.86:.72,weight:i===1?3:2.5,poise:128+i*6,
  taleShape:shape,thirdPhase:i===4,frenzyStyle:'tales',frenzyColor:color,frenzyLine:tale.change,introLine:tale.lesson[3],rescueLine:tale.farewell,
  score:4900+i*350,xp:170+i*20,roundMoves:G.roundMoves.make(shape,id),build:()=>G.taleModels.build(i,true),init,onKOTick:marksOff,ai:fight});
 const action=littleMoves[i];
 G.roundMoves.register(small,color,[action],action);const m=G.roundMoves.make(small,small)[0];
 F.define(small,{name:tale.pup,hp:80+i*5,spd:i===3?.075:.060,height:1.5,radius:.41,weight:1.1,armor:i===1||i===2?2:0,squad:i%2===0&&i!==4?'ranged':'assault',score:360,xp:26,
  build:()=>G.taleModels.build(i,false),init,onKOTick:marksOff,
  ai(e){const p=H.target(e);if(!p)return H.stop(e);H.face(e,p);
   const range=m.pose==='cast'?4.6:m.pose==='rush'?2.8:1.56;
   if(H.dist(e,p)>range||Math.abs(e.z-p.z)>.66)return H.walkTo(e,p.x-e.face*range*.65,p.z);
   H.stop(e);if(e.cool<=0&&H.token(e))H.attack(e,m,m.windup);
  }});
 const theme=G.journeyScenery.theme(G.stage.THEMES.town,'tales',i);
 const [a,b,c,arena]=theme.marks;
 const guest='talePup'+((i+1)%5+1);
 G.stages.push({id:'lap9stage'+n,no:G.stages.length+1,lap:9,chapter:n,region:'昔話編',journeyStyle:'tales',name:tale.name,kana:tale.kana,tale,intro:tale.intro,epilogue:tale.epilogue,
  length:arena+16,theme,bgm:'stage'+[8,3,20,28,51][i],boss:{type:id,at:arena,x:arena},props:[],
  waves:[{at:a,width:17,foes:[[small,2],['madPup',1]]},{at:b,width:18,foes:[[small,2],[guest,1]],reward:'bone'},{at:c,width:19,foes:[[small,1],[guest,1],['madPup',1]],reward:'coin'}],
  hints:[{at:6,name:'チャム',text:tale.hint}]});
}
G.tales={chapters,decks,fight};
})();

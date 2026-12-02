// Eighth journey: follow the puppet threads from shell island to Inu's twin.
(function(){'use strict';const G=window.G,F=G.foes,H=F.h;
const card=(name,pose,windup,recover,...events)=>({name,pose,windup,recover,events});
const zone=(at,anchor,x,z,r,zr,fx,dmg,y1=1.8,extra={})=>({at,kind:'zone',anchor,x,z,r,zr,fx,dmg,y1,...extra});
const hit=(at,x,z,r,zr,fx,dmg,y1,extra)=>zone(at,'boss',x,z,r,zr,fx,dmg,y1,extra);
const trap=(at,x,z,r,zr,fx,dmg,y1,extra)=>zone(at,'target',x,z,r,zr,fx,dmg,y1,extra);
const shot=(at,projectile,angles,speed,damage,extra={})=>({at,kind:'shot',projectile,angles,speed,damage,...extra});
const dash=(at,frames,speed,reach,fx,damage,extra={})=>({at,kind:'dash',frames,speed,reach,fx,damage,...extra});
const call=(at,type,offsets)=>({at,kind:'call',type,offsets});
const blink=(at,offset)=>({at,kind:'blink',offset});
const decks={
 pangolin:[
  card('鱗まるまり・トゲ突進','rush',30,34,dash(8,23,.25,1.3,'dustRing',24,{armor:true}),hit(33,.6,0,1.7,.8,'shock',24)),
  card('センザン・鱗しぐれ','cast',31,34,shot(9,'snailThorn',[-.24,-.12,0,.12,.24],.29,19),shot(28,'snailThorn',[-.07,.07],.36,21)),
  card('やまあらし・地割れ尾','sweep',35,40,hit(16,1.7,-.6,2.1,.5,'shock',27),hit(34,1.7,.6,2.1,.5,'shock',28)),
  card('返しトゲ・背中の城','spin',37,39,hit(18,0,0,2.3,1.2,'ring',27),shot(34,'snailThorn',[-.25,0,.25],.34,22,{opposite:true})),
  card('金鱗解放・三段ころがり','rush',42,45,dash(9,16,.30,1.45,'shock',27),blink(29,-2.4),dash(44,17,.31,1.5,'shock',29)),
  card('鋼のトゲ山・包囲穿ち','cast',45,48,...[-2,0,2].map((x,i)=>trap(18+i*13,x,0,.9,.9,'stars',29,2.7))),
  card('センザン奥義・千鱗円舞','spin',48,52,shot(10,'snailThorn',[-.28,-.14,0,.14,.28],.36,25),hit(37,0,0,3,1.6,'shock',33))],
 dogbird:[
  card('犬鳥・三枚羽の風','cast',29,33,shot(9,'snailFeather',[-.18,0,.18],.32,20),shot(25,'snailFeather',[-.09,.09],.38,22)),
  card('翼をたたむ急降下','rush',33,38,dash(8,23,.28,1.4,'windRibbon',26,{jump:.28}),hit(35,1.2,0,2.1,1.0,'shock',28)),
  card('断崖の竜巻・巣守り','spin',36,41,trap(17,0,-1.1,2.8,.48,'windRibbon',24,4,{linger:14}),trap(39,0,1.1,2.8,.48,'windRibbon',25,4,{linger:14})),
  card('羽根扇・戻りの風','cast',35,39,shot(10,'snailFeather',[-.25,-.12,0,.12,.25],.29,22,{returnAt:19,pierce:1})),
  card('嵐の翼・三連翔','rush',43,46,dash(9,18,.32,1.4,'windRibbon',28,{jump:.32}),blink(32,2.3),shot(50,'snailFeather',[-.18,0,.18],.42,27)),
  card('雲を裂く天空の爪','sweep',45,49,trap(20,0,0,1.35,1.1,'thunder',31,4),hit(43,0,0,3.2,1.6,'windRibbon',30,4)),
  card('犬鳥奥義・嵐の大回廊','cast',48,53,...[-1.5,0,1.5].map((z,i)=>trap(20+i*15,0,z,4.1,.30,'windRibbon',31,4,{box:true})))],
 army:[
  card('キノコ兵・投げ込み隊','cast',32,36,shot(10,'snailSpore',[-.18,0,.18],.22,20,{vy:.15,grav:-.010,status:'poison'}),call(30,'snailSporePup',[-1.8,1.8])),
  card('ザコアーミー・一斉突撃','cast',37,40,call(10,'snailThornPup',[-2.2,2.2]),trap(34,0,0,2.2,.75,'dustRing',25)),
  card('ねむり傘・胞子爆弾','cast',35,39,shot(12,'snailSpore',[-.14,.14],.26,21,{status:'sleep'}),trap(34,0,0,1.5,.9,'magic',23,2,{status:'sleep'})),
  card('軍配・隊列くずし','sweep',36,39,hit(16,1.3,0,2.5,.8,'shock',26),call(34,'snailSleepPup',[-1.5,1.5])),
  card('毒傘解放・三色砲列','cast',43,47,shot(10,'snailSpore',[-.24,0,.24],.33,25,{status:'poison'}),shot(30,'snailSpore',[-.12,.12],.36,25,{status:'slow'})),
  card('軍団総攻撃・赤傘の陣','cast',45,49,call(10,'snailBeast',[-2.1]),trap(28,-1.7,-.8,1.3,.9,'magic',29),trap(48,1.7,.8,1.3,.9,'magic',30)),
  card('ザコアーミー奥義・万茸行進','spin',49,54,...[-2,0,2].map((x,i)=>trap(19+i*15,x,0,1.1,1.1,'shock',31,3,{status:'slow'})),call(37,'snailSporePup',[-1.8,1.8]))],
 snail:[
  card('スネイル・身代わり召喚','cast',33,37,call(9,'snailImp',[-1.8,1.8]),shot(30,'snailHex',[-.12,0,.12],.28,22,{status:'slow'})),
  card('卑怯な殻・背後の呪文','cast',35,38,blink(8,-2.5),shot(25,'snailHex',[-.16,0,.16],.34,24)),
  card('魔獣契約・紫の門','cast',39,42,call(17,'snailBeast',[-2.2]),trap(36,0,0,1.55,1.0,'magic',27,2.5,{status:'poison'})),
  card('ヌメリの糸・逃げ道封じ','cast',37,40,trap(18,-1.8,0,.65,1.7,'magic',25,2.5,{box:true,status:'slow'}),trap(35,1.8,0,.65,1.7,'magic',25,2.5,{box:true,status:'slow'})),
  card('魔殻解放・悪魔の行列','cast',45,47,call(10,'snailImp',[-2,2]),shot(29,'snailHex',[-.28,-.14,0,.14,.28],.35,27,{returnAt:18})),
  card('四天王の策・虚ろの操り糸','spin',49,52,blink(8,2.4),trap(25,0,-1,3.6,.35,'magic',30,3,{box:true}),blink(39,-2.4),trap(56,0,1,3.6,.35,'magic',31,3,{box:true})),
  card('禁呪・シンルへの最後の糸','cast',52,55,call(12,'snailBeast',[-2.1]),shot(30,'snailHex',[-.24,-.12,0,.12,.24],.40,30),trap(55,0,0,2,1.2,'thunder',35,4))],
 shinru:[
  card('白牙・双影抜刀','sweep',28,33,hit(12,1.6,-.55,2.8,.45,'slash',29),hit(29,1.4,.55,2.8,.45,'slash',30)),
  card('ダークワンワンフォース・裂空波','cast',31,35,shot(10,'snailForce',[-.12,0,.12],.38,25),shot(29,'snailForce',[0],.48,29)),
  card('天翔・闇の逆鱗','rush',32,37,dash(8,18,.27,1.45,'slash',29,{jump:.32}),hit(34,0,0,2.3,1.1,'thunder',31,4)),
  card('双子の剣・影走り','rush',34,38,blink(7,-2.5),dash(23,20,.35,1.5,'slash',31,{armor:true}),hit(48,1,0,2.7,.8,'shock',32)),
  card('白毛覚醒・ダークフォース解放','spin',43,46,hit(20,0,0,3,1.5,'magic',34,4),shot(40,'snailForce',[-.24,-.12,0,.12,.24],.42,30)),
  card('第三形態・零距離の白雷','rush',46,49,blink(8,2.6),hit(26,1.3,0,3.1,.5,'slash',36,3.5),blink(39,-2.6),hit(58,1.3,0,3.1,.5,'thunder',37,3.5)),
  card('シンル奥義・白夜のダークワンワン斬','spin',52,56,shot(12,'snailForce',[-.2,0,.2],.46,32),blink(30,-2.3),hit(49,0,0,3.4,1.6,'slash',40,4),trap(72,0,0,1.6,1.2,'thunder',36,4))]
};
const specs=[['pangolin','センザンワンコ',860,'#d8b88f'],['dogbird','巨翼の犬鳥',920,'#b7c9ed'],['army','キノコ大将・ザコアーミー',1040,'#daa0b8'],['snail','四天王スネイル',1220,'#b2a1da'],['shinru','双子の弟 シンル',1680,'#c9c3ff']];
const places=['トゲ鱗の森','犬鳥の渡り断崖','赤傘軍団の湿地','スネイルの螺旋城','白夜の双子円環'];
const intros=[
 '６２１を救った浜辺に、白い毛と紫の糸が流れ着いた。イッヌの双子の弟シンルが、この島にいるという。トゲの森を守るセンザンワンコが道をふさぐ。',
 '鱗の森で拾った羽根は、空に続く吊り橋を示した。巨大な犬鳥が、操り糸をほどけず巣を守っている。断崖を渡り、城へ向かう風を取り戻そう。',
 '犬鳥が運んだ先は、キノコに化けた兵でいっぱいの湿地。ザコアーミーが小さな仲間を次々と投げ込んでくる。スネイルへの補給路を止めよう。',
 '湿地の軍旗に、ダークワンワン大帝の四天王の印があった。黒幕スネイルは、悪魔や魔獣を身代わりに召喚して逃げ道をふさいでいる。螺旋城へ踏み込もう。',
 'スネイルを退けても、最後の糸は切れなかった。円環で待つのは、イッヌと同じ白い顔の弟シンル。逆立つ毛、鋭い目、闇のフォース。それでも兄の声は届くはずだ。'];
const endings=[
 '金色の鱗から糸がほどけ、センザンワンコが丸い子犬に戻った。白い羽根をくわえ、弟を運んだ犬鳥の断崖を教えてくれた。',
 '荒れていた翼が静まり、犬鳥はやさしく頭を下げた。巣の下には、螺旋城へ物資を運ぶ赤いキノコ軍団の道が見える。',
 '投げられていたキノコ兵たちが、帽子を脱いで笑った。軍旗の裏の地図には、スネイルの召喚門と、白い子犬の牢が記されていた。',
 '殻の陰から逃げ出したスネイルは、最後の操り糸を円環へ伸ばした。「わたしを倒しても、弟は止まらぬ！」。イッヌは迷わず白い光へ走る。',
 '白夜の刃が止まり、紫の糸が花びらになって散った。「兄さん、ずっと声が聞こえてた」。シンルの目にやさしさが戻り、兄弟は島のみんなと朝日を迎えた。'];
specs.forEach(([shape,name,hp,color],i)=>{
 const id='lap8Boss'+(i+1),deck=decks[shape];G.roundMoves.register(shape,color,deck.slice(0,6),deck[6],shape==='dogbird'?'wind':shape==='shinru'?'column':null);
 const moves=G.roundMoves.make(shape,id);moves.forEach((m,j)=>m.heroAnim=['atk1','special','specialUp','specialDash','ult','ult','ult'][j]);
 F.define(id,{name,boss:true,elite:true,hp,spd:shape==='shinru'?.076:shape==='snail'?.039:.060,height:shape==='shinru'?3.0:2.8,radius:.76,weight:2.7,poise:135,score:4500+i*300,xp:150+i*15,
  roundMoves:moves,frenzyStyle:'snail',frenzyColor:color,snailShape:shape,thirdPhase:shape==='shinru'||shape==='snail',summonLimit:shape==='army'?6:shape==='snail'?5:3,
  introLine:[ 'ぼくの鱗は、糸よりも固いぞ！','巣も空も、渡さないワン！','小さな兵も、集まれば大軍だ！','ふふ、わたしの手は汚さぬ！','兄さん…近づくな。ぼくを止めてみろ！'][i],
  rescueLine:shape==='shinru'?'兄さん、ありがとう。一緒に帰ろう。':shape==='snail'?'身代わりの殻から出られたワン！':'助かったワン！ 島のみんなをお願い！',
  build:()=>G.snailModels.build(shape,shape==='shinru'?1.8:1.65),init(e){e.onInterrupt=()=>G.roundMoves.marks(e,true);},onKOTick:e=>G.roundMoves.marks(e,true),
  ai(e){const p=H.target(e);if(!p)return H.stop(e);H.face(e,p);
   const level=e.phaseLevel||((e._frenzyForm===(e.form||1))?2:1),count=level>=3?7:level===2?(e.def.thirdPhase?5:7):3,index=(e._snailMove||0)%count,move=moves[index];
   if(Math.abs(e.x-p.x)>move.reach||Math.abs(e.z-p.z)>move.lanes)return H.walkTo(e,p.x-e.face*Math.min(2,move.reach*.6),p.z);
   H.stop(e);if(e.cool<=0&&H.attack(e,move,move.windup)){e._snailMove=index+1;H.say(e,move.name+'！');}
  }});
 const theme=G.journeyScenery.theme(G.stage.THEMES.town,'snail',i),[a,b,c,arena]=theme.marks;
 const troops=[['snailThornPup','snailSporePup'],['snailWingPup','snailThornPup'],['snailSporePup','snailSleepPup'],['snailImp','snailBeast'],['snailThornPup','snailImp']][i];
 G.stages.push({id:'lap8stage'+(i+1),no:G.stages.length+1,lap:8,chapter:i+1,region:'カタツムリの島編',journeyStyle:'snail',name:places[i],kana:places[i],intro:intros[i],epilogue:endings[i],length:arena+16,theme,bgm:'stage'+(G.stages.length+1),
  waves:[{at:a,width:17,foes:[[troops[0],2],[troops[1],1]]},{at:b,width:18,foes:[[troops[1],2],[troops[0],2]],reward:'bone'},{at:c,width:18,foes:[[troops[0],2],[troops[1],2]],reward:'coin'}],boss:{type:id,at:arena,x:arena},props:[],
  hints:[{at:8,name:'チャム',text:i===4?'強い闇の奥にも、弟くんの心があるにゃ。白い雷の予告を見て！':'スネイルの糸が島を操っているにゃ。合図を見て、仲間を助けよう！'}]});
});
for(const [id,shape,name,hp,status]of [['snailThornPup','thorn','トゲ鱗わんこ',90,null],['snailWingPup','dogbird','羽わんこ',78,null],['snailSporePup','spore','どくキノコ兵',76,'poison'],['snailSleepPup','sleep','ねむりキノコ兵',72,'sleep'],['snailImp','imp','召喚こあくま犬',88,'slow'],['snailBeast','beast','召喚もこもこ魔獣',160,null]]){
 const magic=!!status,action=magic?card('胞子と呪いのひと粒','cast',28,31,shot(9,'snailSpore',[-.08,.08],.26,16,{status})):
  card('島守りの体当たり','rush',27,32,dash(8,17,.20,1.1,'shock',20,{armor:shape==='beast'}));
 G.roundMoves.register(id,'#c0a4cf',[action],action);const move=G.roundMoves.make(id,id)[0];
 F.define(id,{name,hp,spd:shape==='beast'?.043:.062,height:1.6,radius:.43,weight:shape==='beast'?2:1,armor:shape==='thorn'||shape==='beast'?2:0,elite:shape==='beast',squad:magic?'ranged':'assault',score:350,xp:22,
  build:()=>G.snailModels.build(shape,.95),onKOTick:e=>G.roundMoves.marks(e,true),init(e){e.onInterrupt=()=>G.roundMoves.marks(e,true);},
  ai(e){const p=H.target(e);if(!p)return H.stop(e);H.face(e,p);const reach=magic?4.5:1.8;if(H.dist(e,p)>reach||Math.abs(e.z-p.z)>.6)return H.walkTo(e,p.x-e.face*reach*.7,p.z);H.stop(e);if(e.cool<=0&&H.token(e))H.attack(e,move,move.windup);}});
}
G.snailCampaign={bosses:specs.map((_,i)=>'lap8Boss'+(i+1)),decks,places,intros,endings};
})();

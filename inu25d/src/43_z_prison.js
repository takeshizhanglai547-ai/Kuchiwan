// The lighthouse penitentiary. Prisoners, guards and wardens share the articulated dog rig.
(function(){
'use strict';
const G=window.G,F=G.foes,H=F.h;
function dog(type,i){
 const fur=['#b8916e','#939db6','#596070','#bf8151','#dca184','#fff5df'][i],
 suit=['#333c56','#48738d','#393044','#a25a3a','#b54c61','#fffdf4'][i],gold='#ffbd43',ink='#262139',milk='#fff1d6';
 return G.uniformDog(type,{fur,light:milk,suit,sleeve:suit,pants:ink,ear:i<3?'pointy':'floppy',earCol:i===5?milk:fur,
  headR:i===3||i===4?[.39,.32,.46]:[.37,.365,.4],collar:i===5?ink:gold,studs:i===3,
  gear(p,k){
   const {R,hs,BL,bi,boneAt}=k,ball=(c,pos,...size)=>p.add(R.s,c,pos,null,size);
   p.on(bi(BL,'head'));
   if(i<2){
    ball(suit,hs(0,.83,0),.425,.16,.46);ball(ink,hs(.69,.65,0),.29,.045,.38);
    ball(gold,hs(1.02,.88,0),.044,.084,.072);
    if(i===1)for(const side of [-1,1])ball('#56faff',hs(.89,.13,side*.45),.051,.089,.122);
   }else if(i===2){
    ball('#db3446',hs(-.08,.63,0),.38,.125,.421);
    for(const sign of [-1,1])ball(milk,hs(.91,-.26,.35*sign),.09,.102,.117);
   }else if(i===5){
    for(let j=-3;j<=3;j++)ball('#fffdf7',hs(.17,.96-.044*j*j,j*.29),.21,.153,.134);
    for(const side of [-1,1]){
     p.add(R.tor(.126,.021),ink,hs(.96,.12,side*.46),[0,Math.PI/2-side*.34,0]);
     ball('#fff',hs(1.045,-.31,side*.235),.10,.058,.119);
     ball(ink,hs(.72,-.97,side*.19),.04,.071,.095);
    }
    ball(ink,hs(1,.13,0),.023,.016,.075);ball('#fff',hs(.77,-.59,0),.094,.129,.094);
   }else{
    for(const side of [-1,1]){
     ball('#ffe4bb',hs(.84,-.32,side*.39),.165,.134,.16);
     ball('#fff',hs(1.13,-.34,side*.48),.029,.079,.033);
     if(i===4)ball('#ff647e',hs(.36,.85,.48+side*.22),.092,.115,.133);
    }
    if(i===4)ball(gold,hs(.48,.85,.48),.08,.08,.08);
   }
   for(const arm of ['armF','armB']){
    p.on(bi(BL,arm));const [x,y,z]=boneAt(BL,arm);
    if(i===2){ball('#e83447',[x+.08,y-.22,z],.171,.18,.168);ball(milk,[x,y-.077,z],.115,.049,.108);}
    if(arm==='armB')continue;
    if(i===3||i===4){
     const c=i===4?'#ffda86':milk;
     p.add(R.cyl,c,[x+.31,y-.22,z],[0,0,Math.PI/2],[.09,1.16,.09]);
     for(const end of [-.26,.88])for(const dy of [-.099,.099])ball(c,[x+end,y-.22+dy,z],.132,.128,.122);
    }else if(i===0||i===5){
     p.add(R.cyl,ink,[x+.18,y-.2,z],[0,0,Math.PI/2],[.049,.78,.049]);ball(gold,[x+.57,y-.2,z],.075,.075,.075);
    }
   }
  }},[1.07,1,1.61,1.88,1.83,1.71][i]);
}
const move=(name,pose,...events)=>({name,pose,windup:pose==='slam'?34:25,recover:28,events});
const smash=(at,dmg,r=1.5,anchor='boss')=>({at,kind:'zone',anchor,x:anchor==='boss'?1:0,z:0,r,zr:r*.54,dmg,fx:'shock',y1:1.9,launch:.24});
const dash=(at,damage,frames=15)=>({at,kind:'dash',frames,speed:.29,damage,fx:'windRibbon',reach:1.29});
const shot=(at,damage,angles=[-.18,0,.18])=>({at,kind:'shot',projectile:'star',angles,speed:.29,damage});
for(const [i,type] of ['jailGuard','jailWatch'].entries()){
 const a=i?move('警告三連弾','cast',shot(6,14)):move('警棒たたき','slam',smash(12,19,1.12));
 G.roundMoves.register(type,'#ff985a',[a],a);
 const m=G.roundMoves.make(type,type)[0];
 F.define(type,{name:i?'監視員ワンコ':'獄卒ワンコ',hp:i?105:132,spd:i?.063:.077,height:1.56,radius:.42,weight:1.3,armor:i?0:2,squad:i?'ranged':'assault',score:410,xp:31,build:dog(type,i),
  ai(e){const p=H.target(e);if(!p)return H.stop(e);H.face(e,p);
   if(H.dist(e,p)>(i?4.7:1.64)||Math.abs(e.z-p.z)>.69)return H.walkTo(e,p.x-e.face*(i?3.5:.9),p.z);
   H.stop(e);if(e.cool<=0&&H.token(e))H.attack(e,m,m.windup);
  }});
}
const rows=[
 ['鉄格子の地下リング','ブルマック','暗い独房に、しましまの服と小さな鍵。倒れたら仲間に鍵を渡そう。全員が捕まる前に、灯台の門を開けるんだ。','グローブの中から通行証が落ちた。裏には大きな骨の足あとがついている。','先手必勝','せんてひっしょう','相手より先に行動すると有利になること。','先手必勝！ ごあいさつは左ジャブだワン！','ゴングはまだだ！ 右もいくぞ！','タオルを投げるよ。次は友だちとして一戦だワン！',
 [move('左右のジャブ','rush',dash(4,18,8),smash(16,20)),move('飛び込みフック','slam',dash(5,19),smash(23,28)),move('鉄拳アッパー','sweep',smash(9,30,1.7)),move('ロープ際の連打','rush',dash(4,22),smash(21,19),smash(32,25)),move('逆転の十秒','spin',dash(4,24),smash(23,36,2.4))]],
 ['骨の積み荷桟橋','グッパ','通行証をかざすと、積み荷がむくりと動いた。山ほどの骨を抱いたブルドッグが橋をふさいでいる。','砕けた骨の中に、洗濯場につながる細いはしご。上から石けんの香りがする。','骨が折れる','ほねがおれる','手間がかかって苦労すること。','おまえらの見張りは骨が折れるワン！','この特大の骨なら折れっこないぞ！','一本くらい、おやつに持っていきな！',
 [move('大骨ごつん','slam',smash(14,32,2.1)),move('積み荷崩し','cast',smash(18,26,1.4,'target')),move('骨ぐるま','spin',dash(6,26),smash(24,28,2)),move('桟橋かち割り','slam',smash(13,28,2.6),smash(31,27,1.5,'target')),move('百年骨の地響き','slam',smash(12,34,2.7),shot(20,24))]],
 ['屋上の洗濯場','グッぱのかーちゃん','干したシーツのすきまに赤い光が走った。お洗濯のじゃまをされたかーちゃんが、黄金の骨を振り上げる。','白いシーツを結んで塔へ渡ろう。窓の向こうで、黒縁メガネがきらりと光った。','目を光らせる','めをひからせる','油断せずに注意深く見張ること。','母ちゃんが目を光らせてる限り、脱走は無理だワン！','おしおきは倍返しだよ！','帰ったら、ちゃんと手を洗うんだよ！',
 [move('黄金ほね払い','sweep',smash(12,31,2.35)),move('洗濯ばさみ飛ばし','cast',shot(5,19),shot(19,20,[-.09,.09])),move('布団たたき','slam',smash(14,27,1.5,'target'),smash(32,30,1.7,'target')),move('大回転すすぎ','spin',dash(5,25,21),smash(28,32,2.25)),move('母ちゃん大掃除','rush',shot(4,21),dash(17,28),smash(36,33,2.5))]],
 ['夜明けの監獄灯台','カーネルワンダース','最後の鍵は所長の胸元に。白い毛をふわりとなびかせ、所長は赤い非常ボタンに肉球をのせた。','灯台に朝日がともる。鍵をひねると、捕まった仲間の扉もいっせいに開いた。みんなで潮風の中を走り出す。','最後の砦','さいごのとりで','もう後がない、最後に頼れる守り。','このわしが最後の砦！ 門は開けさせんワン！','全灯点火！ 夜を昼に変えてやろう！','降参じゃ。朝ごはんはみんなで食べようワン。',
 [move('鍵束の散弾','cast',shot(5,23,[-.32,-.16,0,.16,.32])),move('所長のステッキ','sweep',smash(10,32,2)),move('灯台サーチライト','cast',smash(13,28,1.55,'target'),shot(27,21)),move('非常ベル','rush',dash(6,31),shot(26,24)),move('全棟一斉照射','cast',shot(6,23),smash(19,34,1.85,'target'),shot(32,25,[-.24,-.08,.08,.24]))]]
];
rows.forEach(([name,boss,intro,epilogue,term,reading,meaning,quote,change,farewell,deck],i)=>{
 const n=i+1,type='lap10Boss'+n,color=['#ff5858','#ffc86a','#ff88b9','#98ebff'][i];
 G.roundMoves.register(type,color,deck.slice(0,-1),deck.at(-1),'lightning');
 F.define(type,{name:boss,title:name,boss:true,elite:true,hp:1220+170*i,spd:[.088,.057,.069,.071][i],height:2.7,radius:.79,weight:3,poise:162,
  frenzyColor:color,frenzyLine:change,introLine:quote,rescueLine:farewell,score:5500+i*450,xp:220,roundMoves:G.roundMoves.make(type,type),build:dog(type,i+2),ai:G.tales.fight,
  init(e){e.onInterrupt=()=>G.roundMoves.marks(e,true);},onKOTick:e=>G.roundMoves.marks(e,true)});
 const theme=G.journeyScenery.theme(G.stage.THEMES.town,'mecha',i),[a,b,c,arena]=theme.marks;
 G.stages.push({id:'lap10stage'+n,no:G.stages.length+1,lap:10,chapter:n,region:'脱獄編',journeyStyle:'prison',name,kana:name,theme,intro,epilogue,
  tale:{lesson:[term,reading,meaning,quote],lines:['この鍵を仲間とつなぐよ。'+name+'へ！',boss+'、外でまた会おうね！'],farewell,boss},
  length:arena+16,bgm:'stage'+[33,34,35,36][i],boss:{type,at:arena,x:arena},props:[],
  waves:[a,b,c].map((at,j)=>({at,width:19,foes:[['jailGuard',j===1?1:2],['jailWatch',j===1||i===3?2:1]],reward:j===1?'bone':'coin'})),
  hints:[{at:4,name:'チャム',text:'赤い光はジャンプ！ カメラの照らす円から出ないと増援が来るにゃ。'}]});
});
})();
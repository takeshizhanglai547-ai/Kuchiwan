// Each stage has two separately painted scenes; portraits follow the actual rigs.
(function(){'use strict';const G=window.G;
const ids=['inu','shima','nuko','guard8','watch','wanden','mack','kuro','genghis','trio'];
const ready='@@STORY_ASSET:heroes-ready-v3.webp@@',happy='@@STORY_ASSET:heroes-clear-v3.webp@@';
const atlases=[
 ['kingdom',0,[0,208,387,570,763,932,1074,1223,1374,1536],'@@STORY_ASSET:events-kingdom-v3.webp@@'],
 ['insects',9,[0,307,614,920,1227,1536],'@@STORY_ASSET:events-insects-v3.webp@@'],
 ['space',14,[0,383,765,1149,1536],'@@STORY_ASSET:events-space-v3.webp@@'],
 ['myth',18,[0,510,1022,1536],'@@STORY_ASSET:events-myth-v3.webp@@'],
 ['war-a',21,[0,254,510,766,1022,1278,1536],'@@STORY_ASSET:events-war-a-v3.webp@@'],
 ['war-b',27,[0,306,613,920,1228,1536],'@@STORY_ASSET:events-war-b-v3.webp@@'],
 ['mecha',32,[0,307,612,919,1227,1536],'@@STORY_ASSET:events-mecha-v3.webp@@'],
 ['bitter',37,[0,182,349,510,665,830,1001,1155,1334,1536],'@@STORY_ASSET:events-bitter-v3.webp@@'],
 ['snail',46,[0,306,613,920,1227,1536],'@@STORY_ASSET:events-snail-v3.webp@@']
];
if(G.tales){
 const start=G.stages.findIndex(s=>s.lap===9);
 atlases.push(['tales',start,[0,307,614,921,1228,1536],'@@STORY_ASSET:events-tales-v3.webp@@']);
 G.mapArt[9]='@@STORY_ASSET:tales-map.webp@@';
 G.mapPins[9]=[[15,68],[32,32],[49,69],[70,32],[86,69]];
}
const frames=[];for(const [chapter,start,bounds,src]of atlases)for(let i=0;i<bounds.length-1;i++)for(const clear of [false,true]){
 const rect=[(clear?512:0)+4,bounds[i]+4,504,bounds[i+1]-bounds[i]-8];
 frames.push({stage:start+i,clear,chapter,src,rect,ratio:rect[2]/rect[3],id:'story-v3-'+(start+i)+'-'+(clear?'clear':'start')});
}
// Lighthouse route and eight chapter panels drawn at display resolution.
function prisonPanel(i,clear,map=false){
 const accent=['#e74d56','#da945a','#ec7393','#f8f1cf'][i],sky=clear?'#ffc581':['#514373','#435b8d','#806397','#cb7371'][i];
 const towers=Array.from({length:8},(_,j)=>{
  const y=195-(j*53+i*31)%89;
  return '<g transform="translate('+j*128+' '+y+')"><rect width="126" height="230" rx="9" fill="#434663"/><path d="M8 0V-18H28V0H92V-18H114V0" fill="#434663"/><path d="M22 34h12m21 0h12m21 0h12M22 69h12m54 0h12" stroke="#ffd77c" stroke-width="16"/></g>';
 }).join('');
 const badge=['<circle cx="-95" cy="42" r="44" fill="#ef4645"/><circle cx="95" cy="42" r="44" fill="#ef4645"/>','<path d="M-88 40Q-124 10-132 45Q-164 82-108 85L80 85Q125 115 122 73Q146 23 90 40Z" fill="#fff1cb"/>','<path d="M-42-86L-90-114V-51ZM-42-86L0-112V-55Z" fill="#ff586e"/>','<g fill="none" stroke="#282438" stroke-width="10"><circle cx="-38" cy="-18" r="30"/><circle cx="38" cy="-18" r="30"/><path d="M-8-18H8"/></g>'][i];
 const pup='<g transform="translate(490 161)" stroke="#39314b" stroke-width="6" stroke-linejoin="round"><ellipse cy="78" rx="83" ry="70" fill="'+accent+'"/><ellipse rx="110" ry="90" fill="'+(i===3?'#fff8e8':i===0?'#9091a8':'#eda878')+'"/><path d="M-77-62Q-144-67-115 19Q-80 9-77-62M77-62Q144-67 115 19Q80 9 77-62" fill="'+accent+'"/><ellipse cy="27" rx="53" ry="31" fill="#fff0dc"/><ellipse cy="12" rx="12" ry="8" fill="#352e44"/><path d="M-17 31Q0 49 17 31" fill="none"/><path d="'+(clear?'M-53-13q15-24 30 0M23-13q15-24 30 0':'M-48-23v12M48-23v12')+'" stroke-linecap="round" stroke-width="11"/>'+badge+'</g>';
 const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 600"><defs><linearGradient id="d" x2="0" y2="1"><stop stop-color="'+sky+'"/><stop offset="1" stop-color="#ffdfa1"/></linearGradient></defs><rect width="1024" height="600" fill="url(#d)"/><circle cx="756" cy="87" r="61" fill="#fff1bd"/>'+towers+'<path d="M822 307L853 82H912L946 307Z" fill="#ffe2b1"/><path d="M822 82L881 30L942 82Z M842 175H923V215H842Z" fill="#d85852"/><path d="M851 96L43 0V122Z" fill="#fff8c2" opacity=".42"/><rect y="300" width="1024" height="300" fill="#5391a6"/><path d="M0 415Q225 235 417 365T1024 286V445Q658 535 463 452T0 564Z" fill="#778091" stroke="#f9ca92" stroke-width="17"/>'+(map?'':pup)+'</svg>';
 return 'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg).replace(/'/g,'%27');
}
if(G.stages.some(s=>s.lap===10)){
 G.mapArt[10]=prisonPanel(3,true,true);G.mapPins[10]=[[12,66],[36,44],[60,68],[85,33]];
 for(const [stage,s] of G.stages.entries())if(s.lap===10)for(const clear of [false,true])
  frames.push({stage,clear,chapter:'prison',src:prisonPanel(s.chapter-1,clear),rect:[0,0,1024,304],ratio:1024/304,id:'prison-'+stage+'-'+clear});
}
function frame(stage,clear){const f=frames.find(f=>f.stage===stage&&f.clear===!!clear);if(!f)throw Error('Missing illustrated scene '+stage+'/'+clear);return f;}
function crop(src,rect,width,height,label,id){return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="'+rect.join(' ')+'" preserveAspectRatio="xMidYMid meet" role="img" aria-label="'+label+'" data-scene="'+id+'"><image href="'+src+'" width="'+width+'" height="'+(id.startsWith("prison-")?600:height)+'"/></svg>';}
function environment(stage,id,clear){const f=frame(stage,clear);return crop(f.src,f.rect,1024,1536,G.stages[stage].name+(clear?'・救出後の手描き挿絵':'・出発の手描き挿絵'),f.id);}
function portrait(hero,clear){if(hero==='trio'||hero==='genghis'){const src=G.heroes.portrait(hero,{size:420,expr:clear?'happy':'normal'});return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 384 512" role="img" aria-label="チンギスワーン" data-phase="'+(clear?'clear':'start')+'"><image href="'+src+'" x="-25" y="40" width="434" height="434"/></svg>';}const i=Math.max(0,ids.indexOf(hero));return crop(clear?happy:ready,[i%4*384+2,Math.floor(i/4)*512+2,380,508],1536,1024,(G.story.heroes[hero]?.name||hero)+(clear?'の笑顔':'の構え'),'hero-v3-'+hero+'-'+!!clear);}
G.storyComic={frame,frames,portrait,environment,vignette(hero,clear,stage){const f=frame(stage,clear),r=[...f.rect];r[0]+=r[2]*.48;r[2]*=.52;return crop(f.src,r,1024,1536,G.stages[stage].name+'のひとこま',f.id+'-detail');}};
G.storybook.passage=(stage,clear)=>({svg:environment(stage,'route',clear),caption:clear?G.stages[stage].name+' → '+(G.stages[stage+1]?.name||'みんなの待つ朝'):G.stages[stage].name+'へ、仲間とともに'});
// Narration and spoken lines have different jobs. Every hero responds in their own voice.
const voices={
 trio:{start:[s=>s+'までかけっこだ！ 末っ子、フライングだぞ！',s=>s+'に着いたら、三匹そろって合図だワン！',s=>s+'から声がする！ お耳を六つ、すませよう。'],clear:[k=>'「'+k+'」だって！ 兄ちゃん、三匹で声をそろえてみよう。',k=>'「'+k+'」を覚えたよ。おやつは三等分ね！']},
 genghis:{start:[s=>s+'へ、風を追って行くワン！ ぼくの矢が道をひらく。',s=>s+'の声、馬の耳にも届いている。いっしょに迎えに行こう。',s=>s+'では、弦を引く前にまわりを見よう。急がば回れだワン！'],clear:[k=>'「'+k+'」を旅の矢筒に。遠い草原にも伝えたいワン。',k=>'「'+k+'」も覚えたワン。相棒、帰りはゆっくり歩こうね。']},
 inu:{start:[s=>s+'だね。こわくても、ぼくが先に行くワン！',s=>s+'で待ってる子がいる。いっしょに迎えに行こう！',s=>s+'の向こうにも、帰りたいおうちがあるんだ。'],clear:[k=>'「'+k+'」かあ。剣だけじゃなく、心も強くなれたワン！',k=>'今日のおみやげは「'+k+'」！ みんなにも教えよう。']},
 shima:{start:[s=>s+'でおけいこ開始！ 足さばきなら、まかせて！',s=>s+'か。こぶしを出す前に、相手の目を見るよ。',s=>s+'まで来たぞ！ 深呼吸して、いち、にっ！'],clear:[k=>'「'+k+'」も、おけいこで覚えるぞ。はいっ、礼！',k=>'こぶしより先に「'+k+'」が心に届いたよ！']},
 nuko:{start:[s=>s+'に、星のしおりをはさみましょう。迷わないように。',s=>s+'の暗がりにも、小さな光はあるはずよ。',s=>s+'の声が聞こえるわ。杖より先に、耳をすませて。'],clear:[k=>'「'+k+'」。やさしい魔法みたいな言葉ね。',k=>'「'+k+'」を星のノートに。笑顔もいっしょに描くわ！']},
 guard8:{start:[s=>s+'は、ぼくの後ろについてきて。足もと、だいじょうぶ？',s=>s+'の道はせまそうだね。ハンマーを横に持つよ！',s=>s+'でも、みんなの盾になる。おなかに力、ぎゅっ！'],clear:[k=>'「'+k+'」も覚えたし、けが人もゼロ。よかったあ。',k=>'「'+k+'」って、守るときにも使えそうだね！']},
 watch:{start:[s=>s+'へ、怪盗参上。今夜のお宝は、なくした笑顔さ。',s=>s+'の仕掛け、帽子のつば越しに見抜いてみせよう。',s=>s+'に届いた招待状。さて、種も仕掛けも見せてもらおう！'],clear:[k=>'「'+k+'」、いただいたよ。宝石より光るおみやげだ！',k=>'帽子にしまおう、「'+k+'」。忘れたら、また取り出せる。']},
 wanden:{start:[s=>s+'。刃を抜く前に、風の向きを読む。',s=>s+'で会おう。斬るのは闇、守るのは命だ。',s=>s+'の一歩、ゆるがぬ心で踏み出そう。'],clear:[k=>'「'+k+'」。よき言葉だ。刀とともに、胸におさめよう。',k=>'「'+k+'」を道しるべに。次も、心を静かに。']},
 mack:{start:[s=>s+'のパトロール開始！ 帽子よし、仲間よし！',s=>s+'から救援だって？ 保安官、ただいま到着だぜ！',s=>s+'の安全は、この星のバッジにかけて守るぜ！'],clear:[k=>'事件解決！ 報告書には「'+k+'」って書いておくぜ。',k=>'「'+k+'」か。いい言葉は、町じゅうに配りたいぜ！']},
 kuro:{start:[s=>s+'か。…後ろは見ている。安心して進め。',s=>s+'でも、この剣の重さは変わらない。守る重さだ。',s=>s+'の声を聞いた。…迎えに行く。それだけだ。'],clear:[k=>'「'+k+'」。…覚えた。帰る道で、もう一度考える。',k=>'「'+k+'」か。…悪くない。剣より長く、残るものもある。']}
};
for(const hero of ids)for(let i=0;i<G.stages.length;i++){
 const voice=voices[hero],h=G.story.heroes[hero],s=G.stages[i],word=G.proverbs.at(i);
 if(s.tale&&hero==='inu'){[h.start[i],h.clear[i]]=s.tale.lines;continue;}
 h.start[i]=voice.start[i%3](s.name);h.clear[i]=voice.clear[i%2](word.term);
}
const reunions={
 trio:['６２１、三匹まとめて受け止めるよ！','６２１、もうひとり分、輪を広げよう！','シッヌ！ お兄ちゃんが待ってるよ！','おかえり！ 兄弟でぎゅっとしよう！'],
 genghis:['６２１、赤い風の向こうにも、きみの居場所はあるワン！','６２１、相棒の背中も空いている。いっしょに帰ろうワン。','シッヌ、紫の糸よりも、きみを呼ぶ兄さんの声を聞くワン！','おかえり、シッヌ。ふたりの帰り道を、この弓で守るワン。'],
 inu:['６２１、赤い光がこわくても大丈夫。帰る場所を、一緒に探そう。','６２１、海の音が聞こえるね。きみも、ぼくらの仲間だワン。','シッヌ、兄さんだよ。鋭い目の奥にいる、いつものきみを迎えに来た！','おかえり、シッヌ。今度の朝ごはんは、双子で半分こだワン！'],
 shima:['６２１、手のひらを見て。こぶしじゃなくて、握手しに来たんだ！','６２１、かたいこぶしも開けたね。仲直りの礼、いっしょに！','シッヌ、兄さんの呼ぶ方へ！ ぼくの声も、道しるべにして！','兄弟そろって、いち、にっ！ シッヌ、今度はいっしょにおけいこだ！'],
 nuko:['６２１、その赤は傷つけるためだけの光じゃない。星に聞いてみましょう。','６２１の赤い光も、やさしい星ね。夜の海を照らしましょう。','シッヌ、紫の糸より、兄さんとの絆のほうが強いわ。','シッヌ、白い毛に朝の星が似合うわ。もう、悪い夢はおしまい。'],
 guard8:['６２１、光が重たかったら、ぼくも一緒に支えるよ。','６２１、その灯りで帰り道が見えるね。みんな、ぼくの後ろへ！','シッヌ、こわがらなくていい。兄さんと、ぼくの盾がついてる。','おかえり、シッヌ。兄さんのとなりが、いちばん安心だよね。'],
 watch:['６２１、今夜は何も盗まない。きみの本当の願いを聞きたいのさ。','６２１、赤い光は奪わないよ。みんなの灯りに変えよう。','シッヌ、この操り糸の種は見抜いた。あとは、きみの勇気さ。','シッヌ、今日いちばんのお宝は、兄弟そろった笑顔だね！'],
 wanden:['６２１。赤い波にも、静かな心で向き合おう。きみの声を聞くために。','６２１、光をおさめよう。ともに帰る道は、もう見えている。','シッヌよ。刃で絆は断たぬ。断つのは、きみを縛る闇だけだ。','兄弟の手がつながった。シッヌ、この静かな朝を忘れぬように。'],
 mack:['６２１、番号じゃなく、きみの話を聞かせてくれ。保安官がついてるぜ。','６２１、迷子の事件は解決！ 町へ帰る道、案内するぜ！','シッヌ、兄さんがお迎えだ！ 悪い糸は、保安官が見逃さないぜ！','双子の再会、かくにん完了！ シッヌ、帰ったらミルクで乾杯だ！'],
 kuro:['６２１。番号の奥にいる、きみの声を聞きに来た。','６２１、赤い光を消す必要はない。…ともに歩ける。それでいい。','シッヌ。きみを斬りに来たんじゃない。兄のところへ連れ帰る。','…おかえり、シッヌ。兄の手を握れ。剣は、俺が持っている。']
};
for(const hero of ids){const h=G.story.heroes[hero],s=reunions[hero];h.start[45]=s[0];h.clear[45]=s[1];h.start[50]=s[2];h.clear[50]=s[3];}
if(G.chapterDialogues.rows[49])G.chapterDialogues.rows[49].clear='スネイルの殻から小さな犬が顔を出した。最後の紫の糸だけが、シッヌの待つ白い円環へ続く。';
const css=document.createElement('style');css.textContent=`
.inu-story.inu-story .comic-strip{grid-template-columns:1.2fr 1fr;grid-template-rows:auto auto;gap:14px;align-items:stretch}
.inu-story.inu-story .opening{grid-column:1;grid-row:1;transform:rotate(-.35deg);background:#fffaf1}
.inu-story.inu-story .event-art{position:relative;aspect-ratio:var(--event-ratio,1.65);overflow:hidden;background:#f3eadb}
.inu-story.inu-story .event-art svg{position:absolute;inset:0;width:100%;height:100%}
.inu-story.inu-story .location{position:relative;inset:auto;display:table;max-width:calc(100% - 20px);font-size:11px;margin:10px 10px 3px;transform:rotate(-1deg)}
.inu-story.inu-story .synopsis{position:relative;inset:auto;margin:0;border:0;background:none;box-shadow:none;padding:9px 14px 15px;font-size:15px;line-height:1.8}
.inu-story.inu-story .hero-panel{grid-column:2;grid-row:1 / 3;min-height:340px;transform:rotate(.35deg);background:linear-gradient(145deg,#fff6e8,#f8e3e4)}
.inu-story.inu-story .hero-art{right:-6px;bottom:0;width:84%;height:83%;mix-blend-mode:normal}
.inu-story.inu-story .character-line{top:16px;left:13px;max-width:85%;font-size:17px;padding:14px 18px;background:#fffdf7}
.inu-story.inu-story .speaker{bottom:14px;left:13px;max-width:70%;background:#fffcf1ed}
.inu-story.inu-story .sound{top:auto;bottom:46px;right:12px;font-size:21px}
.inu-story.inu-story .after-panel{grid-column:1;grid-row:2;grid-template-columns:1.6fr .85fr;min-height:115px;align-content:start;background:#f6f0e0}
.inu-story.inu-story .after-art{mix-blend-mode:normal;min-height:115px;max-height:165px}
.inu-story.inu-story .bridge{padding:13px 9px 13px 14px;font-size:14px;line-height:1.8}
.inu-story.inu-story .word-keepsake{grid-column:1 / -1;padding:13px 15px 15px;border-top:1px dashed #c7ad86;background:#fff9e8}
.inu-story.inu-story .word-keepsake small{font-size:11px;color:#98794b;letter-spacing:.07em;font-weight:800}
.inu-story.inu-story .word-term{margin:15px 0 6px;color:#67503d;font-size:18px;font-weight:800;line-height:2.2;overflow-wrap:anywhere}
.inu-story.inu-story rt{font-size:9px;font-weight:600;letter-spacing:0;line-height:1.4}
.inu-story.inu-story .word-meaning{margin:0;font-size:14px;line-height:1.75;color:#77644c}
@media(max-aspect-ratio:4/5){
 .inu-story.inu-story .card{padding:15px 12px 0}.inu-story.inu-story .comic-strip{grid-template-columns:1fr;grid-template-rows:auto auto auto;gap:12px}
 .inu-story.inu-story .opening{grid-column:1;grid-row:1}.inu-story.inu-story .hero-panel{grid-column:1;grid-row:2;min-height:250px}
 .inu-story.inu-story .hero-art{width:57%;height:100%;right:-4px;bottom:0}.inu-story.inu-story .character-line{max-width:53%;font-size:15px;left:10px;top:15px;padding:12px 13px}
 .inu-story.inu-story .after-panel{grid-column:1;grid-row:3}.inu-story.inu-story .synopsis{font-size:14px;padding:8px 12px 13px}
 .inu-story.inu-story .bridge{font-size:13px}.inu-story.inu-story .speaker{font-size:11px;bottom:10px;left:10px}
 .inu-story.inu-story .word-term{font-size:17px}.inu-story.inu-story .actions{padding-bottom:15px}
}
@media(max-height:480px) and (min-aspect-ratio:4/5){.inu-story.inu-story .comic-strip{grid-template-columns:1.2fr 1fr;grid-template-rows:auto auto}.inu-story.inu-story .hero-panel{min-height:320px}.inu-story.inu-story .character-line{font-size:14px}.inu-story.inu-story .synopsis{font-size:13px}}
`;document.head.append(css);
})();

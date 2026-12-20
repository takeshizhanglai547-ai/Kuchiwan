// Cham's travelling journal. Draw without replacement, independently of stage.
(function(){'use strict';
const G=window.G,bank=[];
function add(topic,data){
 for(const line of data.trim().split('\n')){
  const [question,answer,b,c,note]=line.split('|');
  bank.push({topic,question,answer,b,c,note});
 }
}
add('慣用句',`
心配して落ち着かない。何を「もむ」？|気|胸|腕|「気をもむ」は結果を心配して、そわそわすること。
「舌を巻く」のはどんなとき？|見事な技に感心したとき|言い訳をするとき|秘密を守るとき|驚くほど優れた腕前をほめるときに使うよ。
相手の弱みにつけこむことを何という？|足元を見る|足を洗う|足が出る|足元を見る人に、値段をつり上げられないようにね。
「首を長くする」とは？|楽しみに待つ|自慢する|困り果てる|帰りを首を長くして待つ、と使うよ。
敵も味方も「一目置く」。どんな意味？|実力を認める|注意深く見張る|急いで逃げる|囲碁で弱い側が先に石を置くことに由来するよ。
「二の足を踏む」とは？|ためらう|急いで進む|失敗を繰り返す|一歩目の次の足をすぐに出せない様子だよ。
腕前を試したくて、何が「鳴る」？|腕|鼻|指|「腕が鳴る」は、力を発揮したくてたまらないこと。
「水を差す」に近いのは？|楽しい気分を壊す|仲直りさせる|力を貸す|盛り上がった話に水を差す、と使うよ。
何度も聞かされて「耳に…」？|たこができる|風が吹く|根が生える|同じ注意を何度も聞いて、うんざりすることだよ。
「骨を折る」とは？|苦労して力を尽くす|途中であきらめる|相手をおどかす|仲間のために骨を折る、と使えるよ。
「胸をなで下ろす」のは？|ほっとしたとき|腹が立ったとき|期待するとき|心配が消えて安心する様子だよ。
「折り紙を付ける」とは？|品質や実力を保証する|手紙に絵を添える|約束を取り消す|刀などの鑑定書を折り紙と呼んだことに由来するよ。
`);
add('漢字の読み',`
険しい「山頂」の読みは？|さんちょう|さんてい|やまいただ|頂は「いただき」。山のいちばん上だよ。
「境内」を歩く。読みは？|けいだい|きょうない|けいない|神社やお寺の敷地を表すよ。
「潔い」決断。読みは？|いさぎよい|ここちよい|こころよい|未練がなく、きっぱりした様子。
「志」を胸に進む。読みは？|こころざし|こころがけ|おもむき|こうしたい、と心に決めた目標だよ。
「往復」の読みは？|おうふく|おうぷく|おんふく|往は行くこと、復は戻ること。
「収穫」の読みは？|しゅうかく|しゅうとく|しゅかく|作物を取り入れること。得た成果にも使うよ。
「一矢」を報いる。読みは？|いっし|いちや|いっや|相手に少しでも反撃するという意味だよ。
「若干」の違い。読みは？|じゃっかん|わかぼし|にゃっかん|はっきり数を決めず、少しという意味で使うよ。
「沿岸」を守る。読みは？|えんがん|そいがん|えいがん|海や川の岸に沿った場所のこと。
「臨む」の読みは？|のぞむ|いどむ|はげむ|試合に臨む、のように大切な場に向かうこと。
「貴重」な品。読みは？|きちょう|きじゅう|とうちょう|価値が高くて大切なものだよ。
「率いる」の読みは？|ひきいる|もちいる|しいる|仲間をまとめて先頭に立つことだよ。
`);
add('漢字の書き取り',`
「きけん」な道。正しい表記は？|危険|危検|危倹|険には、けわしいという意味があるよ。
仲間を「すくう」。どの字を書く？|救う|拾う|助う|救助の「救」。危ないところから助けること。
旅の「けいかく」を立てる。|計画|系画|計格|計は、はかる、考えるという意味。
道具の「せいのう」を比べる。|性能|成能|精農|性質と能力を合わせた言葉だよ。
大工が橋の品質を「ほしょう」する。|保証|保障|補償|確かだと請け合うのは保証。損失を埋めるのは補償。
隊長の「しじ」に従う。|指示|支持|師事|やり方を示すのは指示。応援するのは支持。
水の量を「はかる」。|量る|計る|図る|体積や重さは量る、時間は計るよ。
宝の「かち」を見極める。|価値|勝ち|家地|値打ちのことだから、にんべんの価と値。
「いがい」な結末に驚く。|意外|以外|異外|予想の外なら意外。それを除くときは以外。
道に「まよう」。|迷う|惑う|違う|迷路の「迷」。惑うは「まどう」だよ。
「せいかく」な地図を描く。|正確|性格|正格|正しく確かなこと。性格は人の気質だよ。
山道で「たいりょく」を温存する。|体力|耐力|対力|体を動かす力のこと。耐力は耐える力だよ。
`);
add('算数の公式',`
台形の面積を求める式は？|（上底＋下底）×高さ÷2|上底×下底÷2|（上底＋下底）×高さ|同じ台形を二つ合わせると平行四辺形になるよ。
円の面積を求める式は？|半径×半径×円周率|直径×円周率|半径×円周率|直径×円周率は円周の長さだよ。
ひし形の面積は？|対角線×もう一方の対角線÷2|一辺×一辺|対角線の和÷2|二本の対角線を縦と横にした長方形の半分だよ。
円柱の体積は？|底面積×高さ|底面の円周×高さ|底面積×高さ÷3|底面の円周×高さは側面積だよ。
速さを求める式は？|道のり÷時間|道のり×時間|時間÷道のり|1時間に進む距離なら、距離を時間で割るよ。
全体の平均は？|合計÷個数|合計×個数|最大値と最小値の平均|全部を同じ量に分け直してみよう。
食塩水の濃度（％）は？|食塩の重さ÷食塩水の重さ×100|食塩の重さ÷水の重さ×100|水の重さ÷食塩の重さ×100|分母には食塩と水を合わせた重さを使うよ。
直線の道の両端にも木を植える。木の本数は？|間の数＋1|間の数－1|間の数と同じ|間が二つなら木は三本。一直線の道で考えよう。
向かい合って同時に出発。出会うまでの時間は？|初めの距離÷速さの和|初めの距離÷速さの差|初めの距離×速さの和|同じ時間に二人が進む距離を足すよ。
同じ方向へ追いつくまでの時間は？|初めの距離÷速さの差|初めの距離÷速さの和|初めの距離×速さの差|後ろの人が速いとき、速さの差だけ毎時間近づくよ。
扇形の弧の長さは？|円周×中心角÷360度|円の面積×中心角÷360度|直径×中心角÷360度|円周のうち、中心角が占める割合をかけるよ。
三角形の面積は？|底辺×高さ÷2|底辺×斜辺÷2|底辺×高さ|高さは底辺に垂直に測ろう。
`);
let deck=[],last;
function shuffle(a){for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
function draw(){
 if(!deck.length){deck=shuffle(bank.slice());if(deck[deck.length-1]===last)deck.reverse();}
 const q=last=deck.pop();return {...q,choices:shuffle([q.answer,q.b,q.c])};
}
function show(panel,e,stage){
 const q=draw(),clear=e.kind==='clear',name=G.stages[stage].name;
 const el=(tag,parent,text)=>{const node=document.createElement(tag);parent.appendChild(node);node.textContent=text;return node;};
 panel.querySelector('.card').classList.add('journal-hidden');
 const box=el('article',panel,'');box.className='travel-page';
 el('style',box,`
 .inu-story .card.journal-hidden{display:none!important}
 .inu-story .travel-page{width:min(94vw,490px);box-sizing:border-box;max-height:89dvh;overflow:auto;padding:clamp(14px,3vh,26px);background:linear-gradient(#fff9e7,#ffeccf);color:#422d22;border:3px double #b78950;border-radius:20px;box-shadow:0 16px 50px #19122277;text-align:left;font:600 16px/1.48 sans-serif;touch-action:pan-y}
 .travel-page h3{font-size:20px;margin:14px 0}.travel-page p{margin:8px 0}
 .travel-page b{color:#80451a;font-size:14px}
 .inu-story .travel-page button{display:block;width:100%;font:bold 16px/1.4 sans-serif;color:#3f2b20;background:#fffdf7;border:1px solid #bb9064;border-radius:11px;margin:8px 0;padding:11px;text-align:left;white-space:normal}
 .inu-story .travel-page button:disabled{opacity:1}
 .inu-story .travel-page button.right,.inu-story .travel-page button.continue{background:#155b52;color:white;text-align:center}
 .inu-story .travel-page button.wrong{background:#ffe0d8;color:#8a2524}
 `);
 el('b',box,'チャムの旅日記　✦　'+q.topic);
 el('p',box,clear?'「'+name+'」の旅の記録、最後の一行をいっしょに仕上げるニャ！':'「'+name+'」へ出発する前に、旅の手帳にあるなぞを解いてみようニャ！');
 el('h3',box,q.question);
 const buttons=q.choices.map((v,i)=>{const b=el('button',box,(i+1)+'　'+v);b.onclick=()=>answer(i);return b;});
 const note=el('p',box,'');note.setAttribute('role','status');
 const next=el('button',box,'答えと解説を見る');next.className='continue';
 let done=false;
 function answer(i){
  if(done||G.story.paused)return;
  done=true;
  buttons.forEach((b,j)=>{b.disabled=true;if(q.choices[j]===q.answer){b.className='right';b.textContent='✓　'+q.answer;}else if(i===j)b.className='wrong';});
  note.textContent=(q.choices[i]===q.answer?'大正解ニャ！ ':'答えは「'+q.answer+'」。')+q.note;
  next.textContent=clear?'旅の記録を閉じる':'出発する';next.focus();next.scrollIntoView?.({block:'nearest'});
 }
 next.onclick=()=>G.story.skip();buttons[0].focus();
 return {get done(){return done;},advance(){if(done)return true;answer(-1);return false;},key(code){
  if(done)return;
  if(/^Digit[123]$/.test(code))answer(Number(code.slice(-1))-1);
  else if(code==='Tab')buttons[(buttons.indexOf(document.activeElement)+1)%3].focus();
  else if(code==='Enter'||code==='Space')document.activeElement?.click();
 }};
}
G.travelBook={draw,show,bank};
})();

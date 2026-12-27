// Cham's travelling journal. Draw without replacement, independently of stage.
(function(){'use strict';
const G=window.G,bank=[];
function add(topic,data){
 for(const line of data.trim().split('\n')){
  const [question,answer,b,c,note]=line.split('|');
  bank.push({topic,question,answer,b,c,note});
 }
}
add('国語',`
「彼は敵ながらあっぱれだ」と隊長が舌を巻いた。隊長の気持ちは？|相手の腕前に感心した|相手の言葉に腹を立てた|言い間違えて恥ずかしい|「舌を巻く」は、あまりに見事で驚き、感心すること。
「彼の腕には一目置くが、作戦には反対だ」。認めているのは？|彼の実力|彼の意見|彼の立場の弱さ|一目置くのは、相手が自分より優れていると認めることだよ。
「橋がきしんだので二の足を踏んだ」。このあとに続く行動は？|渡ろうとしてためらった|同じ失敗を繰り返した|走って橋を渡り切った|「二の足を踏む」は、次の一歩を出せずに迷うこと。
「あの商人は旅人の足元を見る」。どんな商売？|困っている人に高く売る|旅人の靴を無料で直す|値札を見やすく置く|「足元を見る」は、弱みにつけこむこと。急ぐ旅人には高くても売れると考えたんだね。
「地図さえあれば、迷わなかったのに」。実際は？|地図がなく、迷った|地図があり、迷わなかった|地図があったのに迷った|「あれば…のに」は実際と違うことを仮定し、残念に思う表現。
「雨はやんだ。（　）、川の水はまだ増えている」。最も自然なのは？|ところが|したがって|つまり|雨がやめば水も引く、という予想に反するので逆接を使うよ。
「まだ一日もある」と「もう一日しかない」。同じなのは？|残りの時間|話し手の安心感|話し手の焦り|どちらも残りは一日。「も」と「しか」で、余裕と焦りが分かれるよ。
「橋は古い。だが、何度も修理されてきた。だから今も使える」。使える直接の理由は？|何度も直したから|古い橋だから|何度も渡ったから|「だから」の前の文が理由。逆接の後の内容をつかもう。
「道中、寺の境内で休んだ」。境内の読みは？|けいだい|きょうない|けいない|境内は寺や神社の敷地。「境」を「けい」、「内」を「だい」と読むよ。
「敵に一矢を報いる」の一矢の読みは？|いっし|いちや|ひとや|「いっしをむくいる」は、少しでも相手に反撃すること。
「部隊を率いて、決戦に臨む」の読みの組は？|ひきいて・のぞむ|もちいて・のぞむ|ひきいて・いどむ|率いるは先頭に立つこと。「いどむ」は挑むと書くよ。
「潔く負けを認める」の潔くは？|いさぎよく|こころよく|きよく|潔いは未練がなくきっぱりした様子。「こころよく」は快く。
「商品の品質をホショウする」「被害をホショウする」の順に選ぼう。|保証・補償|保障・保証|補償・保障|品質を請け合うのが保証。損害を埋めるのが補償。権利を守るのが保障。
「出発のシジを出す」「提案をシジする」。正しい順は？|指示・支持|支持・指示|指示・師事|やることを示すのが指示。提案に賛成して支えるのが支持。
「重さをハカる」「時間をハカる」。正しい順は？|量る・計る|計る・測る|測る・図る|重さや体積は量る、時間は計る、距離や高さは測るよ。
「イガイな勝利」「隊長イガイの全員」。正しい順は？|意外・以外|以外・意外|意外・意外|思いがけないのは意外。その人を除くなら以外。
`);
add('算数',`
所持金の25％を使い、残りの3分の1を仲間に渡すと、手元に600円残った。初めはいくら？|1200円|900円|1800円|残る割合は 3/4 × 2/3 ＝ 1/2。600円は初めの半分だよ。
定価の2割引きで売っても原価800円の2割の利益。定価は？|1200円|1152円|1000円|売値は800×1.2＝960円。定価の8割なので960÷0.8＝1200円。
8％の食塩水150gに水を加えて5％にする。加える水は？|90g|60g|240g|食塩は12gのまま。全体は12÷0.05＝240g。元の150gを引くよ。
5％の食塩水200gと10％の食塩水300gを混ぜると？|8％|7.5％|6％|食塩は10＋30＝40g。40÷500×100＝8％。重さが違うから濃度の平均にはならないよ。
同じ道を行きは時速4km、帰りは時速6kmで歩いた。往復の平均の速さは？|時速4.8km|時速5km|時速5.2km|片道を12kmとすると往復24kmで5時間。平均の速さは全道のり÷全時間。
分速60mで出発した仲間を、5分後に分速85mで追う。追い始めて何分後に並ぶ？|12分後|10分後|17分後|差は300m。毎分25mずつ縮まるので300÷25＝12分。
長さ120mの列車が長さ480mの橋を渡り切るのに30秒。秒速は？|20m|16m|12m|先頭が橋に入ってから最後尾が出るまで、橋と列車の長さの和だけ進むよ。600÷30＝20。
上底6cm、下底14cmの台形。面積が70cm²なら高さは？|7cm|3.5cm|10cm|（上底＋下底）×高さ÷2＝面積。70×2÷20＝7cm。
半径6cm、中心角120度の扇形。周りの長さは？ 円周率は3.14。|24.56cm|12.56cm|18.56cm|弧は12×3.14÷3＝12.56cm。周りには半径2本も含めるよ。
底面が20cm×15cmの水そうに、石を完全に沈めると水位が2cm上がった。石の体積は？|600cm³|300cm³|1200cm³|押しのけた水の体積と同じ。底面積×上がった高さ＝20×15×2。
赤と青の玉の比が3対5。青を4個取り出すと3対4。初めの合計は？|32個|28個|24個|赤の数が同じなので、青の比の差1が4個。初めは8倍の32個。
犬と鳥が計12匹、足は計34本。犬は何匹？|5匹|7匹|6匹|全部鳥なら24本。犬に替えると2本増えるから（34－24）÷2＝5匹。
1人で12日かかる仕事を、1人で6日かかる仲間と一緒にする。何日で終わる？|4日|3日|9日|1日分を足すと1/12＋1/6＝1/4。全体を1とすると4日。
1、2、3、4から異なる数字を3個使って作る3桁の偶数は何通り？|12通り|24通り|8通り|一の位は2か4の2通り。百の位は残り3通り、十の位は2通り。2×3×2。
6で割っても8で割っても3余る、最小の2桁の正の整数は？|27|21|51|3を引くと6と8の公倍数。最小公倍数24に3を足すよ。
縮尺2万5000分の1の地図で6cmの道。分速75mで歩くと何分？|20分|15分|25分|6×25000＝150000cm＝1500m。1500÷75＝20分。
`);
add('理科',`
てこの左、支点から12cmに50gのおもり。右8cmに30gがある。右6cmにあと何gでつり合う？|60g|100g|40g|左は12×50＝600。右は8×30＝240。足りない360を6で割るよ。
鏡の面と光のなす角が30度。反射角は？|60度|30度|90度|入射角は鏡に垂直な線との角。90－30＝60度。反射角も同じだよ。
同じ豆電球2個を並列にし、電池1個につなぐ。電池が理想的なら、1個のときと比べた各電球の明るさは？|ほぼ同じ|暗くなる|明るくなる|並列では、どちらの豆電球にも電池1個分の電圧がかかるよ。
電磁石の強さと巻き数の関係を調べたい。変えてよい条件は？|巻き数だけ|巻き数と電流の大きさ|巻き数と鉄心の太さ|調べる条件だけを変えよう。巻き数で電流も変わりやすいので電流計で確かめるよ。
ある物質は水100gに60度で80g、20度で30gまで溶ける。60度の水50gに40g溶かし、20度にすると何g出る？|25g|15g|10g|水50gなら20度で溶けるのは15g。40－15＝25gが結晶になるよ。
うすい塩酸に石灰石を入れた。出た気体を確かめる最適な方法は？|石灰水を通して白くにごるか見る|火のついた線香が激しく燃えるか見る|湿った赤色リトマス紙が青くなるか見る|石灰石と塩酸から二酸化炭素が出るよ。白いにごりは炭酸カルシウム。
水を沸とうさせたとき、やかんの口のすぐ近くは透明で、少し先は白い。白く見えるものは？|冷えてできた小さな水滴|気体の水蒸気|小さな酸素の泡|気体の水蒸気は透明。冷えると液体の粒になり、光を散らすよ。
氷を全部とかしたとき、とけた水の体積は元の氷より？|小さくなる|大きくなる|変わらない|水は凍ると体積が増えるよ。とけると重さはそのままで体積が減るんだ。
葉の表だけにワセリンを塗ると水が8g減り、裏だけでは3g、両面では1g減った。葉以外から減る量は同じとする。裏からの蒸散量は？|7g|2g|5g|表をふさいだ8gは裏と茎などの分。両面をふさいだ1gを引くよ。
一晩暗所に置いたふ入りの葉に光を当てた。脱色後、ヨウ素液で青紫色になるのは？|光が当たった緑の部分|光が当たった白い部分|光をさえぎった緑の部分|光合成には光と葉緑体が必要。デンプンができた所が青紫色になるよ。
花粉の働きを調べるとき、花が開く前におしべを取り、袋をかぶせる目的は？|意図しない受粉を防ぐ|光合成を止める|根からの吸水を止める|自分の花粉と、風や虫で運ばれるほかの花粉の両方を防ぐよ。
ヒトの血液が肺を通ると、肺に入る直前より増えるものは？|酸素|二酸化炭素|消化された養分|肺で酸素を取り込み、二酸化炭素を出すよ。養分を吸収する主な場所は小腸。
東京で午後6時に右半分が光る半月が真南に見えた。月が西に沈むのはおよそ何時？|夜中の0時|午後9時|明け方の6時|上弦の月だよ。南から西まで約90度、1時間に約15度動くので約6時間。
ある星が午後8時に真南に見えた。約1か月後、同じ位置に来る時刻は？|午後6時ごろ|午後10時ごろ|午後8時ごろ|地球の公転で星は毎日約4分早く同じ位置に来るよ。30日で約2時間早まる。
同じ川で、流れが急に弱まったとき、同じ材質の砂・れき・泥のうち先に沈みやすいのは？|れき|砂|泥|大きな粒ほど先に沈みやすいよ。細かい泥は遠くまで運ばれるんだ。
乾球はどちらも25度。湿球が甲では23度、乙では19度。湿度が高いのは？|甲|乙|同じ|空気が乾くほど水が蒸発して湿球の温度が下がるよ。温度差の小さい甲が高湿度。
`);
add('社会',`
冬に北西の季節風が吹くと、日本海側に大雪が降りやすい理由は？|日本海で水分を含んだ風が山を上るから|太平洋から湿った風が山を下るから|乾いた風が海上でさらに乾くから|大陸からの風は日本海で水蒸気を取り込み、山を上ると冷えて雪雲を作るよ。
夏の降水量が多く、冬も温暖。太平洋側で、ビニールハウスを使い野菜を早く出荷する県は？|高知県|長野県|青森県|高知平野では温暖な気候を生かして出荷を早める促成栽培が盛んだよ。
長野県の高原でレタスを夏に出荷する。平地より出荷時期を遅らせる栽培は？|抑制栽培|促成栽培|二毛作|高原の涼しさで成長をゆるやかにするよ。二毛作は同じ畑で年に違う作物を作ること。
雨が比較的少なく、大きな川も少ない讃岐平野。農業用水を確保するため多く造られたのは？|ため池|輪中|防風林|瀬戸内は山地に囲まれ雨が少ない地域。輪中は水害から集落などを守る堤防だよ。
濃尾平野の木曽三川の下流で、集落や田畑を堤防で囲む工夫は？|輪中|扇状地|干拓|低い土地を洪水から守るために周囲を囲むよ。干拓は水を抜いて陸地にすること。
鉄鉱石や石炭を海外から大量に運ぶ製鉄所に適した場所は？|大型船が接岸できる臨海部|水はけのよい山の斜面|人口が多い駅前|重い原料を船から直接運び込めると、陸上輸送の費用を減らせるよ。
扇状地の中央部に果樹園が多い主な理由は？|砂やれきが多く、水はけがよい|泥が多く水がたまりやすい|海水が入りこみやすい|川が山地から平地に出る所で大きな粒が積もり、水が地中にしみこみやすいよ。
地形図で、同じ高さの差を表す等高線が最も密な場所は？|急な斜面|ゆるやかな斜面|必ず谷底|同じ高さだけ上るのに水平距離が短いほど傾きは急だよ。
墾田永年私財法で認められたことは？|新しく開いた田の永久私有|すべての農民の税の免除|武士だけの土地所有|奈良時代に開墾を進めるために出されたよ。のちの荘園の広がりにもつながった。
元寇の後、鎌倉幕府が御家人に十分な恩賞を与えにくかったのはなぜ？|防衛戦で新たな領地がほとんど得られなかった|参勤交代に費用がかかった|刀狩で武器を失った|土地を与える御恩と奉公の関係がゆらいだよ。参勤交代は江戸時代。
織田信長が城下町で楽市・楽座を進めた目的は？|商人の自由な取引を促す|農民から武器を集める|キリスト教を禁じる|商売の特権や制限を減らし、城下町に商人を集めようとしたんだ。
江戸幕府が大名に江戸と領地を行き来させた制度と、その影響は？|参勤交代で街道や宿場が発達|鎖国で宿場がなくなった|廃藩置県で街道が発達|大名行列で人や物が移動したよ。廃藩置県は明治時代。
古い順に並んでいるのは？|廃藩置県→大日本帝国憲法発布→日清戦争|日清戦争→廃藩置県→大日本帝国憲法発布|大日本帝国憲法発布→廃藩置県→日清戦争|1871年、1889年、1894年の順。地方制度を変え、憲法を定めた後に戦争が始まったよ。
国会が内閣総理大臣を指名した後、憲法に従い任命するのは？|天皇|最高裁判所長官|衆議院議長|国会が指名し、天皇が国事行為として任命するよ。指名と任命の違いがポイント。
ある法律が憲法に反していないか、具体的な裁判で最終判断するのは？|最高裁判所|内閣|参議院|裁判所には違憲審査権があり、最高裁判所が最終的に判断するよ。
市の予算案を作成して議会に提出する人と、議決する機関の組は？|市長と市議会|市議会と市長|知事と国会|市長が予算案を作り、市議会が審議して議決するよ。両方を住民が直接選ぶね。
`);
G.lessonGuides(bank);
function register(topic,question,answer,b,c,note,fig,solve,kind,values){
 bank.push({topic,question,answer,b,c,note,fig,solve,kind,values});
}
for(const load of [G.lessonJapanese,G.lessonMath,G.lessonScience,G.lessonSociety])load(register);
const subjects=['国語','算数','理科','社会'],decks=new Map();
let order=[],previous;
function shuffle(a){for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
function draw(){
 // 20 draws = 4 five-question stories. Each subject gets the extra slot once.
 if(!order.length){
  const cycle=shuffle(subjects.slice());
  if(cycle[0]===previous)cycle.reverse();
  for(let i=0;i<5;i++)order.push(...cycle);
 }
 const topic=previous=order.shift();
 let deck=decks.get(topic);
 if(!deck?.length){
  deck=shuffle(bank.filter(q=>q.topic===topic));
  if(topic==='国語'){
   const readings=deck.filter(q=>q.kind==='reading'),rest=deck.filter(q=>q.kind!=='reading');
   // Space passages through the deck, including a passage in the first quiz.
   deck=[];
   while(readings.length){
    const group=rest.splice(0,4);
    group.splice(readings.length===1?4:Math.floor(Math.random()*5),0,readings.pop());
    deck.push(...group);
   }
   deck.push(...rest);
   const first=deck.findIndex(q=>q.kind==='reading'&&q.question.split('\n').length===3);
   if(deck[deck.length-1].values[1]==='入試のことば'&&first>=0)
    [deck[first],deck[deck.length-1]]=[deck[deck.length-1],deck[first]];
  }
  decks.set(topic,deck);
 }
 const q=deck.pop();return {...q,choices:shuffle([q.answer,q.b,q.c])};
}
const owners=new Set();
let bonus=0,pending=0,earned=0;
G.bus.on('stageStart',()=>{
 owners.clear();bonus=0;earned=0;
 if(G._arena)return;
 for(const p of G.coop?.enabled?G.coop.players:[G.player])if(p&&!p.companion)owners.add(p);
 bonus=pending;pending=0;
});
G.bus.on('stageClear',()=>{owners.clear();bonus=0;});
function award(clear,count=5){
 if(G._arena)return 0;
 const score=Math.min(5,Math.max(0,count));
 if(clear){pending=Math.max(pending,score*2);return pending;}
 const total=Math.max(earned,score*4);
 bonus+=total-earned;earned=total;return bonus;
}
function percent(p){return owners.has(p)?bonus:0;}
const css=`
.inu-story .card.journal-hidden{display:none!important}
.inu-story .travel-page{width:min(95vw,508px);box-sizing:border-box;max-height:92vh;max-height:92dvh;overflow:auto;overscroll-behavior:contain;padding:15px;background:#fff9ed;color:#412f26;border:2px solid #ce9653;border-radius:20px;box-shadow:0 7px 0 #815034,0 18px 55px #19122277;text-align:left;font:600 16px/1.46 sans-serif;touch-action:pan-y}
.inu-story .travel-page[data-mark="retry"]{background:#e1e3ec;border-color:#82879e;box-shadow:0 7px #535971,0 18px 58px #14132db0}
.travel-page[data-mark="retry"] .talk{background:#f5f4ff;border-color:#9496b8}
.travel-page[data-mark="retry"] .book-head strong{background:#535977}
.inu-story .travel-page[data-mark="win"]{background:linear-gradient(#ffefac,#fffaf0 44%);border-color:#ffb828}
.travel-page .teacher{position:relative}
.travel-page .salute{position:absolute;left:5%;top:6%;pointer-events:none;z-index:3}
.salute i{position:absolute;width:7px;height:13px;border-radius:70%;background:currentColor;box-shadow:0 0 4px #fff;transform:rotate(var(--angle)) translateY(-48px);opacity:0;animation:mofuBurst .86s ease-out var(--lag) both}
@keyframes mofuBurst{0%{opacity:1;transform:rotate(var(--angle)) translateY(-6px) scale(.4)}55%{opacity:1}100%{opacity:0;transform:rotate(var(--angle)) translateY(-79px) scale(.6)}}
@media(prefers-reduced-motion:reduce){.salute{display:none}}
.travel-page .book-head{display:flex;align-items:center;justify-content:space-between;font-size:14px;color:#744529;gap:6px}
.book-head strong{font-size:15px;color:#fff6da;background:#19574e;border-radius:9px;padding:4px 12px}
.travel-page .trail{display:flex;gap:6px;margin:10px 0}
.trail i{flex:1;height:6px;background:#e6d8c5;border-radius:6px}
.trail .now{background:#edac39}.trail .yes{background:#269278}.trail .no{background:#cb856d}
.travel-page .teacher{display:flex;align-items:center;gap:12px}
.travel-page .mofu{flex:0 0 clamp(64px,10vh,90px);aspect-ratio:1;border-radius:50%;background-image:url("@@STORY_ASSET:mofu-mentor.webp@@");background-size:300% 200%;box-shadow:0 0 0 2px #dca858}
.travel-page .talk{position:relative;flex:1;background:white;border:1.5px solid #d6b17c;border-radius:16px;padding:9px 11px;font-size:15px}
.travel-page .talk:before{content:'';position:absolute;left:-6px;top:46%;width:10px;height:10px;transform:rotate(45deg);background:white;border-left:1.5px solid #d6b17c;border-bottom:1.5px solid #d6b17c}
.travel-page .talk b{display:block;color:#945229;font-size:12px}
.travel-page h3{white-space:pre-line;font:800 clamp(16px,4.6vw,20px)/1.45 sans-serif;text-align:left;margin:12px 0;color:#32261e}
.travel-page .guide{border:1px solid #c0d9c7;background:linear-gradient(#dfefdf66 1px,transparent 1px),linear-gradient(90deg,#dfefdf66 1px,transparent 1px),#f2faf3;background-size:15px 15px;border-radius:12px;padding:8px;margin:10px 0}
.travel-page .guide svg{display:block;width:100%;height:68px}
.lesson-flow{display:flex;align-items:center;justify-content:center;gap:5px;color:#174d46;font-size:14px;text-align:center}
.lesson-flow span{border:1px solid #b9d5c9;border-radius:8px;padding:5px 7px;background:#fff;overflow-wrap:anywhere;min-width:0}
.lesson-flow span:last-child{background:#d7efe4}.lesson-flow i{font:800 23px sans-serif;color:#9a6024}
.inu-story .travel-page button{display:block;width:100%;font:bold 16px/1.4 sans-serif;color:#3f2b20;background:#fff;border:1px solid #b99065;border-radius:11px;margin:8px 0;padding:11px;text-align:left;white-space:normal;min-height:44px}
.inu-story .travel-page button.continue{background:#19574e;color:white;text-align:center;margin-bottom:4px}
.inu-story .travel-page button.peek{background:transparent;color:#725338;box-shadow:none;border:1px dashed #b89465;font-size:14px}
.travel-page .reading{white-space:pre-line;background:#fffdf7;border-left:4px solid #b66b34;font:600 16px/1.65 sans-serif;padding:8px 11px;border-radius:4px 12px 12px 4px;overflow-wrap:anywhere}
.travel-page .reading::first-line{color:#8b461f;font-weight:900}
.travel-page .explain{counter-reset:point;margin:9px 0;padding:11px 12px;background:white;border:1px solid #d6cab3;border-radius:13px;color:#343038;font:600 16px/1.62 sans-serif}
.travel-page .explain b{display:block;font-size:14px;color:#186258}
.travel-page .explain p{position:relative;padding-left:27px;margin:6px 0;overflow-wrap:anywhere}
.travel-page .explain p::before{counter-increment:point;content:counter(point);position:absolute;left:0;top:3px;width:20px;line-height:20px;background:#16695e;text-align:center;color:white;border-radius:50%;font-size:13px}
.travel-page .source{display:block;color:#665241;font-size:12px;margin:6px 0}
.travel-page .payout{color:#704411;background:#ffe391;padding:6px 9px;border-radius:10px;margin:6px 0;text-align:center;font-size:14px}
.travel-page .answer-key{color:#155b52;font-weight:800;margin:10px 0 4px}
.travel-page .miss{color:#9b3e26;font-size:14px}
.travel-page .prize{text-align:center;color:#754414;border-radius:9px;padding:6px;background:#ffeac0;font-size:14px}
.travel-page .where{font-size:12px;color:#75573e;margin-top:4px}
@media(max-height:550px){.inu-story .travel-page{padding:10px}.travel-page .mofu{flex-basis:52px}.travel-page .talk{padding:5px 9px}.travel-page h3{margin:6px 0}}
`;
const tips={
 国語:['前後の言葉をつないで考えてみようぞ。','実際に使う場面を思いうかべるのじゃ。'],
 算数:['何を求めるのかな？ 単位にも注目じゃ。','分かっている数を整理してみようぞ。'],
 理科:['条件が変わると何が起こるかのう？','観察したことを思い出すのじゃ。'],
 社会:['地名や人物、手がかりになる言葉を探すのじゃ。','知っていることを結びつけてみようぞ。']
};
const hints={
 reading:'決め手になる一文を探すのじゃ。空欄は前後をつないで読んでみよう。',
 region:'まずは地方をしぼろう。地名と地形が手がかりじゃ。',
 history:'年表は左ほど昔じゃ。時代を分けて考えよう。',
 kanji:'二つの字を声に出して読んでみるのじゃ。',
 writing:'音が同じでも意味は違うぞ。使う場面に注目じゃ。',
 mirror:'光の角度は鏡に垂直な線から測るのじゃ。',
 lever:'支点からの距離と重さをかけて比べるぞい。',
 trees:'一周する道には端がないのがポイントじゃ。',
 multiples:'上下の丸が両方つく数に注目じゃ。',
 fraction:'同じ大きさに分けて、何個分か数えよう。',
 trapezoid:'同じ台形を逆さにしてもう一つ並べるとどうなる？',
 triangle:'同じ三角形二つで長方形ができるぞ。',
 diamond:'対角線を縦と横にした長方形と比べるのじゃ。',
 semi:'曲がった所だけでなく、まっすぐな辺もあるのう。',
 spring:'ばねの長さと伸びた長さは違うのじゃ。',
 sound:'声は行って帰ってくるぞい。片道は何秒かな？',
 pulley:'下の滑車を支えるひもは何本かな？',
 stars:'空の星は１時間に約15度動くんじゃよ。',
 chase:'二人の差が毎分どれだけ縮むか考えよう。',
 shade:'同じ時刻なら高さと影の長さの比に注目じゃ。',
 series:'はじめの数から何回足したか数えるのじゃ。'
};
function show(panel,e,stage){
 const clear=e.kind==='clear',name=G.stages[stage].name;
 const el=(tag,parent,text='',cls='')=>{const node=document.createElement(tag);parent.appendChild(node);node.textContent=text;node.className=cls;return node;};
 panel.querySelector('.card').classList.add('journal-hidden');
 const box=el('article',panel,'','travel-page');
 el('style',panel,css);
 const results=[];
 let q,review=false,score=0,buttons,next,closed=false;
 function render(){
  const i=results.length-Number(review),last=i===4,hit=results[i]?.hit,skip=results[i]?.skip;
  box.replaceChildren();
  box.setAttribute('data-mark',!review||skip?'':hit?'win':'retry');
  const header=el('div',box,'','book-head');
  el('strong',header,q.topic);el('span',header,'第 '+(i+1)+' 問 ／ 5 問');el('span',header,'★ '+score+' 問正解');
  el('div',box,name+'　·　'+(clear?'旅のふりかえり':'出発前の腕だめし'),'where');
  const trail=el('div',box,'','trail');
  for(let n=0;n<5;n++)el('i',trail,'',results[n]?(results[n].hit?'yes':'no'):n===i?'now':'');
  const mentor=el('div',box,'','teacher');
  const face=el('div',mentor,'','mofu');
  const index=review?(skip?3:hit?(score===5?4:1):2):i%2?5:0;
  face.style.backgroundPosition=(index%3)*50+'% '+Math.floor(index/3)*100+'%';
  face.setAttribute('role','img');face.setAttribute('aria-label','モフじい・'+['考え中','にっこり','励まし','読書中','大喜び','ウインク'][index]);
  const talk=el('div',mentor,'','talk');talk.setAttribute('aria-live','polite');
  el('b',talk,review&&!skip?(hit?'🎆 正解！　モフじい':'もう一歩！　モフじい'):'モフじい');
  if(review&&hit){
   for(const left of ['5%','91%']){
    const burst=el('div',mentor,'','salute');burst.style.left=left;burst.setAttribute('aria-hidden','true');
    for(let n=0;n<16;n++){
     const ray=el('i',burst);
     ray.setAttribute('style','--angle:'+n*22.5+'deg;--lag:'+((left==='5%'?0:120)+n%2*140)+'ms;color:'+['#ff5b60','#00bba2','#ffad00','#a674ed'][n%4]);
    }
   }
  }
  const line=skip?'わしと一緒に考え方を見てみよう。':hit?(score===5?'五問ぜんぶ正解じゃ！ お見事じゃのう！':['その通りじゃ！','よく気づいたのう！','お見事、さすがじゃ！'][i%3]):['惜しかったのう。ここがコツじゃ。','間違いは成長のもとじゃぞ。'][i%2];
  el('span',talk,review?line:(hints[q.kind]||tips[q.topic][i%2]));
  el('h3',box,q.question,q.kind==='reading'?'reading':'');
  if(review){
   if(!hit&&!skip)el('div',box,'選んだ答え　'+results[i].choice,'miss');
   el('div',box,'✓ 正解　'+q.answer,'answer-key');
  }
  el('div',box,'','guide').innerHTML=G.lessonDrawing(q,review);
  if(review){
   const note=el('section',box,'','explain');
   el('b',note,({国語:'読み解くヒント',算数:'解き方',理科:'観察と考え方',社会:'覚えるつながり'})[q.topic]);
   for(const part of q.note.match(/[^。]+。?/g)||[])el('p',note,part);
   if(q.kind==='reading')el('small',note,q.values[0],'source');
   const paid=results.reduce((sum,r)=>sum+(r.coins||0),0);
   const reward=results[i].coins;
   el('div',box,(hit?(reward?'＋'+reward+' ¢　':'加算なし・保存状態を確認　'):'')+'今回の5問で '+paid+' ¢','payout');
  }
  buttons=review?[]:q.choices.map((v,j)=>{
   const b=el('button',box,(j+1)+'　'+v,'choice');b.type='button';b.onclick=()=>answer(j);return b;
  });
  const amount=score*(clear?2:4);
  el('div',box,(clear?'次のステージ':'このステージ')+'　'+(review?'攻撃力 ＋'+(clear?amount:bonus)+'％':'1問で30 ¢ ＆ 攻撃力 ＋'+(clear?2:4)+'％'),'prize');
  next=el('button',box,review?(last?(clear?'旅の記録を閉じる':'出発する'):'次の問題へ'):'答えと解説を見る','continue'+(review?'':' peek'));
  next.type='button';next.onclick=()=>G.story.skip();
  (buttons[0]||next).focus({preventScroll:true});box.scrollTop=0;
 }
 function answer(j){
  if(review||closed||G.story.paused)return;
  const choice=q.choices[j],hit=choice===q.answer;
  results.push({choice,hit,skip:j<0});review=true;
  if(j>=0){
   G.audio?.sfx?.(hit?'ok':'cancel',{pitch:hit?1.07:.76,vol:.82});
   if(hit)G.audio?.sfx?.('ok',{pitch:1.6,delay:.16,vol:.56});
  }
  if(hit){
   award(clear,++score);
   results[results.length-1].coins=G.camp?.quizReward?.()||0;
  }
  render();
 }
 function begin(){q=draw();review=false;render();}
 begin();
 return {get done(){return review;},advance(){
  if(!review){answer(-1);return false;}
  if(results.length===5){closed=true;return true;}
  begin();return false;
 },key(code){
  if(closed)return;
  if(!review&&/^Digit[123]$/.test(code))answer(Number(code.slice(-1))-1);
  else if(code==='Tab'){const all=[...buttons,next];all[(all.indexOf(document.activeElement)+1)%all.length].focus();}
  else if(code==='Enter'||code==='Space')(review?next:document.activeElement)?.click();
 }};
}
G.travelBook={draw,show,bank,percent,award};
})();

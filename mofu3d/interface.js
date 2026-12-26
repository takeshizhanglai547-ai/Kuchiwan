'use strict';
const menuRow=(...buttons)=>'<div class="row">'+buttons.join('')+'</div>';
function travel(n){if(tour){location.href='?v=620&view='+(n+1);return}data.stage=n;save();try{sessionStorage.setItem('mofu.start','1')}catch{}location.reload()}
function party(){front.choose(true)}
function commands(){
 let h='',acts={};
 const add=(slot,air)=>{
  const t=technique(slot,air),id=(air?'a':'g')+slot;
  acts[id]=()=>{resume();if(air&&p.grounded){if(p.act){toast('技が おわってからね',1);return}start('jump')}start('hit',slot)};
  h+='<button class="command" data-id="'+id+'"><strong>'+cmdLabel[slot]+'</strong><span>'+t.name+'</span></button>'
 };
 cmdOrder.forEach(s=>add(s,false));
 h+='<h3>ジャンプ中</h3>';cmdOrder.slice(4).forEach(s=>add(s,true));
 panel('commands','<h2>'+names[data.hero]+' の わざ</h2><small>左レバーで矢印の順になぞり、最後にこうげき！<br>左右反転・↓→・→↓→ でもOK。技名タップでも出せるよ。</small><div class="cmds">'+h+'</div><small>ひっさつ　'+roles[data.hero][6]+'　／　おうぎ　'+roles[data.hero][7]+'</small>',acts)
}
function inventory(chosen){
 const a=data.bag.find(f=>f.id===chosen)||data.bag.at(-1);
 let actions={auto:()=>{data.auto=!data.auto;save();inventory(a?.id)}};
 let head='<h2>たからぶくろ　★ '+data.coins+'</h2><div class="totals">攻撃 '+atk().toFixed(1)+'　体力 '+maxHP()+'　速さ '+speed().toFixed(1)+'</div>';
 let gear=slots.map((s,i)=>{
  const f=worn(i);
  if(!f)return '<span>'+s+'<small>まだ ないよ</small></span>';
  actions['w'+i]=()=>inventory(f.id);return btn(s+'<small>'+titleOf(f)+'</small>','w'+i,a===f)
 }).join('');
 let list='',detail='<p>雲をはらって宝箱を集めよう！</p>';
 if(a){
  const on=data.load.includes(a.id),price=6+5*a.level+3*a.rank;
  const current=worn(a.slot);
  detail='<b style="color:'+hues[a.rank]+'">'+tiers[a.rank]+'　'+titleOf(a)+'</b><small>'+itemStat(a)+'　'+extras[a.affix]+' Lv.'+(a.rank+1)+(current&&!on?'　（装備中 '+itemStat(current)+'）':'')+'</small>'+menuRow(!on?btn('装備','wear',true):'',a.level<5?btn('強化 ★'+price,'up',data.coins>=price):'最大強化',!on?btn('分解 ★+'+(2+a.rank),'sell'):'');
  actions.wear=()=>{wear(a);inventory(a.id)};
  actions.sell=()=>{if(on)return;data.coins+=2+a.rank;data.bag=data.bag.filter(f=>f!==a);save();inventory()};
  actions.up=()=>{if(a.level>=5||data.coins<price){$('detail').querySelector('small').textContent='星が あと '+(price-data.coins)+' 個 必要だよ';return}
   const old=maxHP();a.level++;data.coins-=price;p.hp+=maxHP()-old;save();inventory(a.id)};
  for(const f of [...data.bag].reverse()){
   actions['p'+f.id]=()=>inventory(f.id);
   list+=btn('<b style="color:'+hues[f.rank]+'">'+(data.load.includes(f.id)?'✓ ':'')+titleOf(f)+'</b><small>'+itemStat(f)+'</small>','p'+f.id,f===a)
  }
 }
 panel('bag',head+'<div class="gear">'+gear+'</div><div id="detail">'+detail+'</div>'+menuRow(btn('自動装備　'+(data.auto?'あり':'なし'),'auto'))+'<div class="items">'+list+'</div><small>自動装備は基本の数値が上がると交代。32個を超えると未装備の低ランク品から星に変わるよ。</small>',actions)
}
function stagePanel(){
 let acts={},h=regions.map((r,i)=>{
  const clear=data.cleared>i,locked=i>data.cleared;
  acts[i]=()=>{if(!locked)travel(i)};
  return '<button '+(locked?'disabled':'')+' data-id="'+i+'" class="pick '+(stage===i?'primary':'')+'"><strong style="background:#'+r.color.toString(16).padStart(6,'0')+'">'+(clear?'✓':i+1)+'</strong><span>'+r.name+'<small>'+r.lord+'</small></span></button>'
 }).join('');
 panel('map','<h2>七つの試練　'+(data.loop+1)+'周目</h2><div class="routes">'+h+'</div><small>拠点の解放と装備は自動で保存。装備と星は残るよ。<br>'+region.hint+'</small>',acts)
}
function help(){
 panel('help','<h2>バトルのコツ</h2><p class="hint">地図で旗を選び、３拠点を好きな順に救って★へ。強い攻撃で地面にくぼみができるよ。木箱やつぼを攻撃すると星が出るよ。<br>左で移動、右をなぞって見まわすよ。オレンジのダッシュは長押しで走り続けるよ。<br>こうげき長押しで連続技。矢印とこうげきでコマンド技。赤い輪はジャンプか回避！ 当たる直前によけたら「ナイス！」。約2.2秒、敵や敵の弾がゆっくりに。無敵で攻撃はすべて会心だよ。 ボスの黄色いゲージをためて攻めよう。<br>顔で仲間交代。かばんで装備と強化。水色は奥義、紫はヌコの魔力。魔力は通常弾を当てても回復するよ。</p><small>WASD・矢印で移動　Q/E・ドラッグで視点<br>J/Z 攻撃　Shift ダッシュ　Space/I ジャンプ　K/X 回避<br>H/C 必殺　O/V 奥義　M 地図　P 仲間　B 装備　T 技　Esc メニュー</small>'+menuRow(btn('もどる','menu',true)),{menu})
}
function menu(){
 panel('menu','<h2>ワンワン王国と空あるく城</h2><p>'+region.name+'</p><small>'+region.hint+'</small>'+menuRow(btn('つづける','back',true),btn('ステージ','stage'),btn('展望台','view'),btn('世界をみる','worlds'),btn('なかま','party'),btn('カメラ　'+['近め','標準','広め'][data.range??1],'range'),btn('BGM　'+music.text,'music'),btn('画面ゆれ　'+(data.lightFX?'なし':'あり'),'light'),btn('効果音　'+(data.quiet?'オフ':'オン'),'fx'),btn('わざ','cmd'),btn('そうび','inv'),btn('あそびかた','help'),btn('むずかしさ　'+(data.soft?'やさしい':'ふつう'),'diff'),btn('のんびり島','walk'),btn('やり直す','again'),btn('タイトルへ','title'))+'<small>'+(tour?'見学中は保存されません。':saved?'装備とクリアしたステージは自動で保存。':'このブラウザでは きろくできないよ。')+'<br>BGM　シューマン『子供のためのアルバム』より<br>「のんびり島」で前の探索版に行けるよ。</small>',{help,party,worlds:skyway.travelMenu,view:()=>{resume();skyway.vista()},light:()=>{data.lightFX=!data.lightFX;save();menu()},range:()=>{data.range=((data.range??1)+1)%3;save();menu()},music:()=>{music.cycle();menu()},fx:()=>{$('sound').click();menu()},title:()=>{if(tour)location.href='?v=620';else front.title()},cmd:commands,stage:stagePanel,inv:()=>inventory(),walk:()=>location.href='walk.html?v=620',diff:()=>{data.soft=!data.soft;save();menu()},again:()=>travel(stage)})
}
function finishStage(){
 const gifts=drops.splice(0);for(const d of gifts)pickDrop(d);
 const prize=bossPrize;
 if(data.trails)delete data.trails[stage];data.cleared=Math.max(data.cleared,stage+1);data.best[stage]=Math.min(data.best[stage]||1e6,clock);save();
 const end=stage===6;
 panel('win','<h2>'+(end?'島に にじが もどったよ！':region.name+'　クリア！')+'</h2><p>'+region.lord+'は 笑顔になった！</p><small>'+['花の市場に笑顔が戻ったよ。星冠城の扉がひらいた！','玉座のうしろの扉をぬけると、空を映す湖が見えた。','湖のむこうで、大昇降機の歯車が動きだした！','巨人が雲の下の鍛冶場に案内してくれるよ。','あたためた星の鍵を持って極光の庭へ。','氷の橋を渡って、空あるく城に乗りこもう！','「いっしょに遊ぼうよ！」 星くも王も その一言を 待っていたんだ。'][stage]+'</small><p>★ '+data.coins+'　'+clock.toFixed(1)+' 秒　最大 '+comboMax+' HIT</p>'+(prize?'<p class="prize">'+tiers[prize.rank]+'　'+titleOf(prize)+'　'+itemStat(prize)+'</p>':'')+menuRow(btn(end?'次の周へ':stage===2?'大昇降機に乗る':regions[stage+1].name+'へ','next',true),btn('もう一度','again'),btn('ステージ選択','map'))+(end?'<small>次の周では仲間と装備を引き継いで、もっと強い相手に挑めるよ。</small>':''),{next:()=>{if(end){data.loop++;data.cleared=0;data.best=[];data.trails={}}travel(end?0:stage+1)},again:()=>travel(stage),map:stagePanel},false)
}
function retryPanel(){
 panel('lose','<h2>ひとやすみ しよう</h2><p>'+region.hint+'</p><small>集めた星と宝物は ちゃんと残るよ。</small>'+menuRow(btn('もう一度','again',true),btn('やさしくする','soft'),btn('ステージ選択','map')),{again:()=>travel(stage),soft:()=>{data.soft=true;travel(stage)},map:stagePanel},false)
}
function radar(){wild.map($('mini'),true)}
let hudKey='',timer=0;
function ui(dt){
 const aliveCount=enemies.filter(alive).length,isBoss=boss&&!boss.dead,mp=data.hero===2;
 const stamp=[wild.target().i,wild.status(),aliveCount,wave,data.hero,data.coins,Math.ceil(p.hp),maxHP(),Math.round(p.mp),Math.round(p.power),Math.ceil(p.cool),combo,boss?.hp,boss?.broken>0,runningDash(),started].join('/');
 if(stamp!==hudKey){
  hudKey=stamp;
  $('hearts').innerHTML='<i style="width:'+100*p.hp/maxHP()+'%"></i><span>♥ '+Math.ceil(p.hp)+' / '+maxHP()+'</span>';
  $('mana').hidden=!mp;$('mana').firstChild.style.width=p.mp+'%';$('gauge').firstChild.style.width=p.power+'%';
  $('goal').textContent=wild.target().name;$('count').textContent=wild.status();
  $('purse').lastElementChild.textContent=data.coins;
  $('special').classList.toggle('dim',p.cool>0||mp&&p.mp<46);
  $('special').lastElementChild.textContent=p.cool>0?Math.ceil(p.cool):'';
  $('ult').classList.toggle('dim',p.power<100);$('dash').classList.toggle('running',runningDash());
  if(combo>=2&&$('combo').textContent!==combo+' HIT!')impact.pulse($('combo'));
  $('combo').textContent=combo>=2?combo+' HIT!':'';
  $('boss').style.display=isBoss?'block':'none';
  if(isBoss){
   $('boss').querySelector('b').textContent=boss.broken?'ブレイク！':(boss.ward>0&&!impact.nice()?'変身中　':boss.phase?'本気！ ':'')+region.lord;
   $('boss').querySelector('i').style.width=100*boss.hp/boss.max+'%';
   $('boss').querySelector('div').style.setProperty('--lag',100*boss.hp/boss.max+'%');
   $('boss').style.setProperty('--break',clamp(boss.guard/(boss.max*.42))*100+'%')
  }
  $('hints').hidden=started;$('hints').textContent=stage?region.hint:'３つの旗を たすけよう！　右上で地図'
 }
 if((timer-=dt)<0){radar();timer=.1}
 $('hit').classList.toggle('counter',p.counter>0);
 const near=aim(12)||wild.target();const waypoint=$('waypoint');
 waypoint.hidden=true;
 if(near&&!won&&!down){
  const v=new V(near.x,near.y+near.s,near.z).project(cam);
  const guide=near.i!==undefined;
  waypoint.style.color=guide?'#00a888':'#ff6539';
  if((guide&&dist(p,near)>12)||v.z>1||v.z<0||abs(v.x)>.96||abs(v.y)>.95){
   const a=angle-toward(p,near)+PI/2;
   waypoint.hidden=false;waypoint.style.transform='translate(-50%,-50%) rotate('+a+'rad) translateY(-17vmin)'
  }
 }
 if((infoTime-=dt)<=0)$('toast').style.opacity=0;
 for(let e of enemies)if(!e.dead&&!e.big){
  project(e.bar,e.x,e.root.position.y+1.73,e.z,started&&dist(e,p)<15);
  e.bar.firstChild.style.width=clamp(e.hp/e.max)*100+'%';e.bar.style.setProperty('--lag',e.bar.firstChild.style.width);
  e.bar.classList.toggle('warn',e.wind>0&&!impact.nice())
 }
 for(let i=popups.length-1;i>=0;i--){
  let f=popups[i];f.life-=dt;
  if(f.life<=0){f.el.remove();popups.splice(i,1);continue}
  project(f.el,f.x,f.y+1.5*(.76-f.life),f.z,true);f.el.style.opacity=clamp(f.life*4)
 }
 const seq=directions.filter(f=>performance.now()-f.at<720).map(f=>arrows[f.dir]).join('');
 $('moves').textContent=seq.length>1?seq:''
}
function runningDash(){return dashHeld||dashGrace>0}
$('bag').innerHTML=icon('<path d="M10 9V6Q10 2 16 2T22 6V9M4 13Q4 8 9 8H23Q28 8 28 13V25Q28 29 24 29H8Q4 29 4 25ZM9 20H23V25H9Z" stroke="currentColor" fill="none" stroke-width="3"/>');
$('bag').onclick=$('purse').onclick=()=>inventory();$('moveList').onclick=commands;
$('face').onclick=party;$('menu').onclick=menu;$('task').onclick=$('radar').onclick=()=>mapPanel();
$('sound').onclick=()=>{data.quiet=!data.quiet;soundUI();save();unlock();sound('pop')};
window.addEventListener('pointerdown',e=>{if(e.pointerType!=='touch')unlock()},{passive:true});
window.addEventListener('touchend',unlock,{passive:true});window.addEventListener('contextmenu',e=>e.preventDefault());

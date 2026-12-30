// User-facing command reference generated from the actual published dispatch and definitions.
(function(){'use strict';const G=window.G;let panel=null,priorFocus=null;
const names={inu:'イッヌ',shima:'シマ',nuko:'ヌコ',guard8:'ガードワン８号',watch:'ワッチ',wanden:'ワンデン',mack:'マック',kuro:'黒犬士',trio:'ワンコ三兄弟',genghis:'チンギスワーン'};
const groups={ground:'地上コマンド',upgrade:'成長する地上技',combo:'通常コンボ',charge:'ため攻撃', 'air-command':'空中コマンド','air-direction':'空中の方向攻撃','air-rave':'空中連携','grab-entry':'つかむ',throw:'つかみからの技',chord:'地上の同時押し技','ground-ultimate':'地上おうぎ','air-ultimate':'空中おうぎ'};
function node(tag,parent,text){const e=document.createElement(tag);if(text!=null)e.textContent=text;parent?.append(e);return e;}
function close(){if(!panel)return;panel.remove();panel=null;G.input.clear();G.published?.resetInput();G.commands.reset();priorFocus?.focus?.();}
function open(){if(panel)return;priorFocus=document.activeElement;G.input.clear();G.published?.resetInput();
 panel=node('section',document.body);panel.className='inu-command-guide';panel.setAttribute('role','dialog');panel.setAttribute('aria-modal','true');panel.setAttribute('aria-label','わざとコマンド');
 const style=node('style',panel);style.textContent='.inu-command-guide{position:fixed;inset:4vh max(12px,calc((100vw - 980px)/2));z-index:10000;display:flex;flex-direction:column;background:#fffaf0;color:#263c51;border:3px solid #86bdd2;border-radius:18px;box-shadow:0 8px 35px #172f5177;font:15px/1.55 system-ui,sans-serif;overflow:hidden;touch-action:pan-y}.inu-command-guide header{padding:10px 14px;background:#e5f5ff;display:flex;gap:12px;align-items:center;flex-wrap:wrap}.inu-command-guide h2{font-size:19px;margin:0;flex:1}.inu-command-guide button,.inu-command-guide select{font:inherit;min-height:40px;border:1px solid #7aa6b8;border-radius:9px;background:white;color:#243e50;padding:5px 12px;touch-action:manipulation}.inu-command-guide article{overflow:auto;padding:12px 18px;overscroll-behavior:contain}.inu-command-guide p{margin:5px 0 12px}.inu-command-guide table{border-collapse:collapse;width:100%;font-size:14px}.inu-command-guide th,.inu-command-guide td{text-align:left;border-bottom:1px solid #cbdce2;padding:7px 5px;vertical-align:top}.inu-command-guide h3{margin:14px 0 4px;font-size:16px;color:#315f84}.inu-command-guide .notes{background:#f0f5e6;border-radius:10px;padding:10px}.inu-command-guide small{font-size:12px}.inu-command-guide footer{padding:7px 14px;background:#e5f5ff;font-size:12px}@media(max-height:440px){.inu-command-guide{inset:5px 12px}.inu-command-guide header{padding:5px 10px}.inu-command-guide article{padding:7px 14px}.inu-command-guide header h2{font-size:17px}}';
 const header=node('header',panel);node('h2',header,'わざとコマンド');const hero=node('select',header);hero.setAttribute('aria-label','キャラクター');for(const [id,name]of Object.entries(names)){const o=node('option',hero,name);o.value=id;}hero.value=G.player?.type||G.game?.heroId||'inu';
 const level=node('select',header);level.setAttribute('aria-label','技のレベル');for(const l of [1,3,5,6,7,9,10,12,20]){const o=node('option',level,'Lv '+l);o.value=String(l);}level.value=String([1,3,5,6,7,9,10,12,20].filter(l=>l<=(G.player?.level||1)).at(-1));
 const end=node('button',header,'とじる ×');end.onclick=close;const body=node('article',panel);body.tabIndex=0;
 const draw=()=>{body.replaceChildren();const id=hero.value,lv=Number(level.value),all=G.publishedCatalog.rows.filter(r=>r.hero===id),cost={ground:1,air:1};
  node('p',body,'矢印は右向きの例。左向きでは前・後ろを入れかえる。左右で横移動、上下で奥・手前へ移動。上下＋攻撃では方向技を選び、技の動作中はレーン移動を止めます。スマホのスティックも同じ操作です。こうげき J/Z、ジャンプ I/Space、よける K/X、つかむ L/U/Shift、必殺 H/C、奥義 O/V。');
  const n=node('div',body);n.className='notes';node('p',n,'スマホ：左レバー＋右の６ボタン。前＋攻撃、↓＋攻撃、↑＋攻撃、↓↑＋攻撃、波動 ↓↘→＋攻撃、昇竜 →↓↘＋攻撃。これらは必殺・奥義ボタンなしで出せます。原作の ↓→／→↓→ も使えます。長いコマンドが単純な方向技より優先です。');
  if(id!=='trio')node('p',n,'通常攻撃は押し直すと連携。長押しして離すとため攻撃。空中はジャンプをもう一度で２段ジャンプ、よけるは１回だけ。');
  node('p',n,'つかみ中：前＋攻撃＝小攻撃（6・保持継続）、無方向・↑・↓・後ろ＋攻撃＝原作の決め技。つかむをもう一度で解放、何もしなくても180Fで解放。原作で同じだった前入力に小攻撃を追加しました。ウォッチは原作通り、無方向／上下／後ろは盗み技です。');
  node('p',n,'ボスも原作通りつかめます。ただし登場中・無敵・変身中・空中の相手は不可。正面の近い地上の敵をねらってください。つかみ中は画面に状態と操作を表示します。');
  if(id==='trio')node('p',n,'３匹そろっていると、必殺技・コマンド技・奥義の間は無敵！ 前＋攻撃のあと、もう一度攻撃で弟も飛びつくよ。必殺は連打で加速！ １匹倒れると弟が交代して、技の威力や回数が減るよ。３匹全員が倒れてはじめて残機を１つ使うよ。');
  if(id==='genghis'){node('p',n,'前：周囲を巻き込む爆弾矢。↑：山なりに落ちる矢。↓↑：3波のアローレイン。波動：溜めて雷の貫通矢。昇竜：回転矢で斜め上昇。後ろ→前：弓を回して突進。↓：スライディング中に攻撃を押し直すと矢を連射。空中↓は真下に5連射、空中波動は地面に6秒間炎を残す火矢、空中↓↑は少し浮遊して矢の雨。');node('p',n,'必殺ボタンで10秒間騎乗し、全方向へ自動連射。移動で体当たり、攻撃で騎射、↑＋攻撃で連射、↓＋攻撃で槍の薙ぎ払い。奥義はアローボムレイン、騎乗中の奥義は画面を駆ける馬上乱射射撃。終了後12秒で再騎乗できます。被弾や敵の対空攻撃には注意。');}
  node('p',n,'必殺ボタンは（チンギスワーンの騎乗を除き）地上の攻撃＋つかむ専用技と同じ（ストック消費なし、540F待機）。奥義ボタンは地上／空中の奥義（必要ストックを消費）。不足時は通常攻撃へ化けません。従来の回転＋攻撃、空中の攻撃＋つかむも残しています。');
  node('p',n,'おうぎストック：地上 '+cost.ground+' ／空中 '+cost.air+' 必要。ストック不足では発動しません。');
  node('p',n,'つよい：敵の体力はふつうと同じ。最大3体が左右から包囲し、攻撃開始は12Fずつずれます。雑魚の予告は最低18F、攻撃を避けた後は28Fの反撃機会。残機は3。奥義ストックを温存し、つかみ・投げで集団を崩しましょう。');
  node('p',n,'イベント：ステージ開始・クリアでは漫画の物語が入ります。30F後から「つづける」／Enter／Spaceで進めます。ボスのセリフは戦闘を止めず吹き出しで表示。変身中は無敵となり、見た目・技・BGMが変化します。');
  node('p',n,'道中：段差を上がると、細い吊り橋・石橋・昇降足場のある橋が現れます。切れ目はジャンプ、動く足場は高さを見て渡ろう。落下すると少しのHPを失い、上から岸へ復帰します。落下だけで残機を失うことはありません。橋の先のコインや回復も探してみてね。');
  node('p',n,'道中の段差は奥・手前にも続いています。ジャンプで上がり、岩の間は奥行きも使って道を選ぼう。高い寄り道にはコインがあります。大きな振り子・落石・ピストンに当たると大きく吹き飛ぶので、動きを見て渡ってね。');
  node('p',n,'敵は被弾すると、つぶれたり伸びたり、星を回して痛がります。ボスは痛そうな顔をしてもスーパーアーマーで反撃を続けるので、武器の動きを見てよけよう。強い近接打撃には短いヒットストップがあります。');
  node('p',n,'追加の敵：狙い撃ちわんこの赤い照準は撃つ場所の予告。照準が止まったら上下のラインを変えて回避。スカイアーマーわんこは普通の攻撃を大きく軽減します。空襲後の着地中につかみ、方向＋攻撃で鎧ごと投げましょう。');
  node('p',n,'全8周・51ステージ。王国、蟲の世界、宇宙人編、神話編、戦国編、メカワンコ編、討伐編、カタツムリの桃編を旅します。黒犬士とチンギスワーンもキャラクター選択から使えます。ボスは体力半分未満で姿と攻撃が変化。ダークわんわん大帝は第3形態まで、変身ごとにカットシーンが入ります。');
  node('p',n,'クリア後はチャムのお店へ。専用武器は原2Dと同じ効果で、持っている武器の切り替えは無料です。オトモは人間2人とは別にチームで3体まで。ガチャはゲーム内90コイン、全7種が各1/7、重複30コイン返還。課金はありません。');
  node('p',n,'道具はチャムのお店で購入し、一時停止の「道具を使う」からP1・P2を選んで使えます。各9個まで共有。コソドロわんこは命中で攻撃力と最大HPを奪う中ボス。倒せば能力が戻ります。リトライ・退出でも安全に戻り、永久セーブには残りません。');
  for(const [group,title]of Object.entries(groups)){let rows=all.filter(r=>r.group===group&&r.level<=lv);
   if(group==='charge')rows=rows.filter(r=>r.level===Math.max(...rows.map(r=>r.level)));
   if(!rows.length)continue;node('h3',body,title);const table=node('table',body),thead=node('thead',table),tr=node('tr',thead);for(const x of ['入力／段','技','発生・持続／備考'])node('th',tr,x);const tb=node('tbody',table);
   for(const r of rows){const tr=node('tr',tb);node('td',tr,r.command);node('td',tr,(r.level>1?'Lv'+r.level+' ':'')+r.name);const notes=[];if(r.active)notes.push('有効 '+r.active[0]+'〜'+r.active[1]+'F');if(r.duration)notes.push('全体 '+r.duration+'F');if(r.note)notes.push(r.note);if(r.hold)notes.push('溜め上限 '+r.hold+'F');node('td',tr,notes.join(' ／ ')||'専用動作');}
  }
  node('h3',body,'つなぎ・押し直し');if(id!=='trio')node('p',body,'通常コンボからは ↓→／→↓→／↓↑ へキャンセル。コマンド技からは別のコマンド枠へ３技まで。同じ枠へは繋ぎ直せません。空中コマンドは空中で繋ぎ、着地すると技を終えます。連打で延長・追加する技も押しっぱなしでは増えません。');
  node('small',body,'1F＝1/60秒。波動 ↓↘→ は下から前20F以内・開始から攻撃28F以内・最後の前から9F以内。昇竜 →↓↘ は各区間20F以内・開始から攻撃40F以内・最後の斜めから9F以内。↓↑は下→上30F以内＋上を保ち34F以内。ダッシュは後ろ→前18F以内＋前から10F以内。押し直さない限り別の技を自動発動しません。');
 };
 hero.onchange=level.onchange=draw;draw();node('footer',panel,'この一覧は2D原本の実際の入力分岐・技定義から生成。技のレベル選択は表示だけです。');end.focus();
}
window.addEventListener('keydown',e=>{if(!panel)return;if(e.code==='Escape'){e.preventDefault();close();}e.stopImmediatePropagation();},true);
G.commandGuide={open,close,get visible(){return !!panel;}};
})();

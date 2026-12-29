// Cham's inter-stage shop. Canonical prices/equipment and the atomic shared
// wallet transaction belong to G.camp; this modal sends stock IDs only.
(function(){'use strict';const G=window.G;let active=null;
const HERO={inu:'イッヌ',shima:'シマダックス',nuko:'ヌコ',guard8:'ガードワン8号',watch:'ワッチ',wanden:'ワンデン',mack:'マック',kuro:'黒犬士',trio:'ワンコ三兄弟',genghis:'チンギスワーン'};
const REASON={insufficient_coins:'コインが足りないニャ。',insufficient:'コインが足りないニャ。',not_enough:'コインが足りないニャ。',invalid_weapon:'その武器は扱えないニャ。',wrong_hero:'この仲間には装備できないニャ。',ineligible:'この仲間には装備できないニャ。',not_owned:'まだ武器庫にないニャ。','not-owned':'まだ出会っていない仲間だニャ。','party-full':'同行できる仲間は、P1とP2を合わせて3匹までだニャ。',invalid_player:'仲間の情報を確認してほしいニャ。',equip_failed:'装備できなかったニャ。コインは使っていないよ。',busy:'少し待ってほしいニャ。'};
function clearControls(){G.ui?.touch?.release?.();G.coop?.clearInputs?.();G.input?.clearEdges?.(true);G.input?.clear?.();G.commands?.reset?.();for(const p of G.camp?.players?.()||[])G.published?.resetInput?.(p);}
function element(tag,parent,text){const e=document.createElement(tag);if(text!=null)e.textContent=text;parent?.append(e);return e;}
function button(parent,text,action,fn){const e=element('button',parent,text);e.type='button';e.dataset.chamAction=action;e.onclick=fn;return e;}
function roster(){return Array.from(G.camp?.players?.()||[]).filter(Boolean);}
function catalog(p){return Array.from(G.camp?.catalog?.(p)||[],r=>({...r}));}
function wallet(){const n=G.camp?.wallet?.();return Number.isSafeInteger(n)&&n>=0?n:0;}
function focusables(root){return Array.from(root.querySelectorAll('button,select')).filter(e=>{if(e.disabled)return false;for(let n=e;n&&n!==root;n=n.parentElement||n.parent)if(n.hidden)return false;return true;});}
function message(text){if(active){active.message.textContent=text;active.message.setAttribute('role','status');}}
function setBusy(on){if(!active)return;active.busy=on;for(const e of active.root.querySelectorAll('button,select'))e.disabled=on||e.dataset.chamEquipped==='1'||e.dataset.chamBlocked==='1';}
function close(finished,force){const s=active;if(!s||s.busy&&!force)return false;active=null;if(!s.inventory&&G.sceneName===s.scene){G.audio?.bgm?.(null);G.audio?.pause?.(s.priorPaused);}s.root.remove();clearControls();
 if(G.sceneName===s.scene){if(G.sceneName==='play'&&G.scenes.play?.pause)G.scenes.play.pause(s.priorPaused);else G.paused=s.priorPaused;}
 if(s.focus?.isConnected!==false)s.focus?.focus?.();if(finished&&!s.done){s.done=true;try{G.camp?.save?.();}catch(e){G.logError?.('cham.save',e);}try{s.onDone?.();}catch(e){G.logError?.('cham.onDone',e);}}
 return true;}
async function transact(row){if(active?.inventory)return;const s=active;if(!s||s.busy)return;const p=s.players[s.index];if(!p)return;setBusy(true);G.audio?.unlock?.();
 try{const result=await Promise.resolve(row.owned?G.camp.equip(p,row.id):G.camp.purchase(p,row.id));if(active!==s)return;
  setBusy(false);renderRows();message(result?.ok?(row.owned?'武器庫から「'+row.name+'」に持ち替えたニャ。':'「'+row.name+'」を手に入れたニャ！'):(result?.message||REASON[result?.reason]||result?.reason||'購入できなかったニャ。コインと装備条件を確認してね。'));
 }catch(e){if(active===s){setBusy(false);renderRows();message('購入処理を完了できなかったニャ。所持品とコインを確認してね。');}G.logError?.('cham.purchase',e);}}
function showMerchandise(card,row,family,label){
 const art=element('div',card);art.className='cham-display';
 art.setAttribute('aria-hidden','true');
 art.innerHTML=G.treasures?.icon(row)||G.storybook?.merchandise(row,family)||'';
 element('small',art,label);
}
function renderRows(){const s=active;if(!s)return;s.list.replaceChildren();s.wallet.textContent=wallet()+' ¢';s.wallet.setAttribute('aria-label','みんなのコイン '+wallet()+' ¢');for(const e of s.playerTools)e.hidden=s.tab==='companions';for(const e of s.weaponTools)e.hidden=s.tab!=='weapons';for(const [tab,e]of Object.entries(s.tabs))e.setAttribute('aria-pressed',String(tab===s.tab));
 s.list.className='cham-list';
 s.list.setAttribute('aria-label',({weapons:'武器の品ぞろえ',companions:'仲間ガチャと編成',tools:'道具の品ぞろえ'})[s.tab]||'試着室');
 if(s.tab==='companions')return renderCompanions(s);if(s.tab==='tools')return renderTools(s);const p=s.players[s.index];
 if(!p){element('p',s.list,'仲間の情報を確認できません。買い物をせずに次へ進めます。');return;}
 if(s.tab==='armor'||s.tab==='costume'){
  const tab=s.tab;
  return G.wardrobeShop.render(s,{element,button,setBusy,message,refresh:renderRows,current:()=>active===s&&s.tab===tab&&!s.inventory});
 }
 const all=catalog(p).filter(r=>r.eligible!==false),kind=p.type||p.kind;
 const rows=all.filter(r=>s.filter==='owned'?r.owned:s.filter==='own'?(r.owner||r.who)===kind:true).sort((a,b)=>((a.owner||a.who)!==kind)-((b.owner||b.who)!==kind)||(a.cost||0)-(b.cost||0)||String(a.id).localeCompare(String(b.id)));
 s.count.textContent=(HERO[kind]||kind)+'の '+rows.length+' 品 / 装備できる武器 '+all.length+' 品';
 if(!rows.length){element('p',s.list,s.filter==='owned'?'武器庫はまだ空だニャ。専用の武器から選んでね。':'この分類には武器がないニャ。');return;}
 for(const row of rows){const card=element('article',s.list);card.className='cham-item';card.dataset.weaponId=row.id;
  showMerchandise(card,row,G.equipmentVisual?.family?.(row)||'sword',row.owned?'持っている':'');
  card.classList?.toggle?.('is-worn',!!row.equipped);
  const top=element('div',card);top.className='cham-item-top';element('h3',top,row.name);const price=element('strong',top,row.equipped?'装備中':row.owned?'持替え無料':row.cost+' ¢');price.className='cham-price';
  const values=G.weaponArts?.stats(row)||row,h=G.handles?.find(row.owner||row.who,row.id);
  element('p',card,'攻撃 ×'+Number(values.dmg||1).toFixed(2)+'　吹飛 ×'+Number(row.kb||1).toFixed(2));
  if(G.weaponArts)element('div',card,G.weaponArts.label(row)).className='cham-trait';
  if(h){
   const line=element('div',card);line.className='cham-handling';
   for(const [label,value] of [[h.speed?'射程':'リーチ',h.reach?(h.reach/60).toFixed(2)+'m':'画面端'],['前隙',h.start+'F'],['後隙',h.end+'F']]){
    const cell=element('span',line,label);element('b',cell,value);
   }

  }
  const detail=element('details',card);element('summary',detail,'拡大・奥義・使い方');
  if(G.treasures)element('div',detail).innerHTML=G.treasures.icon(row);
  element('small',detail,'性能は通常攻撃の初段。60F ＝ 1秒');
  const moves=element('p',detail);moves.className='cham-moves';moves.textContent='地上奥義：'+(row.ultName||'キャラ本来の技')+' / 空中奥義：'+(row.airName||'キャラ本来の技');
  if(row.owned&&G.camp?.rank){
   const level=G.camp.rank(p,row.id),fee=G.camp.price(level);
   element('div',card,'鍛錬 ＋'+level+'　与ダメージ ＋'+level*8+'％'+(fee?' → ＋'+(level+1)*8+'％':'　極')).className='cham-trait forge-rank';
   if(fee){
    const text='強化 ＋'+(level+1)+'　'+fee+' ¢';
    const forge=button(card,text,'forge',()=>{
     if(active!==s||s.busy||s.players[s.index]!==p)return;
     if(wallet()>=fee&&forge.textContent===text){forge.textContent='決定　'+fee+' ¢ を払う';message('もう一度押すと、この武器の与ダメージが＋'+(level+1)*8+'％になるニャ。');return;}
     const result=G.camp.temper(p,row.id,level);
     if(result.ok){G.audio?.sfx('levelup');renderRows();}
     message(result.ok?row.name+' を ＋'+result.level+' に強化したニャ！':result.reason);
    });
    forge.dataset.weaponId=row.id;
   }
  }
  const buy=button(card,row.equipped?'装備中':row.owned?'無料で持ち替える':'購入して装備',row.owned?'equip':'buy',()=>transact(row));buy.dataset.weaponId=row.id;buy.dataset.chamEquipped=row.equipped?'1':'0';buy.disabled=!!row.equipped;
 }
}
function toolCatalog(p){return Array.from(G.camp?.toolCatalog?.(p)||[],r=>({...r}));}
async function toolAction(action,row){if(active?.inventory&&action!=='use')return;const s=active;if(!s||s.busy)return;const p=s.players[s.index];if(action==='use'&&!p)return;const target=s.index;setBusy(true);G.audio?.unlock?.();try{const result=await Promise.resolve(action==='buy'?G.camp.purchaseTool(row.id):G.camp.useTool(p,row.id));if(active!==s)return;setBusy(false);renderRows();message(result?.ok?(action==='buy'?'「'+row.name+'」を1個しまったニャ。回復するときは対象を選んで使ってね。':'P'+(target+1)+'の'+(HERO[p.type||p.kind]||p.type||p.kind)+'に「'+row.name+'」を使ったニャ。'):(result?.message||REASON[result?.reason]||result?.reason||'道具を使えなかったニャ。対象と所持数を確認してね。'));}catch(e){if(active===s){setBusy(false);renderRows();message('道具の処理を完了できなかったニャ。保存状態と所持数を確認してね。');}G.logError?.('cham.tool',e);}}
function renderTools(s){const p=s.players[s.index],rows=toolCatalog(p);s.count.textContent=s.inventory?'一時停止中の道具袋。「使う」で共有在庫を1個消費します。':'道具はみんなの共有在庫。購入しただけでは回復せず、「使う」で1個消費します。';
 const info=element('article',s.list);info.className='cham-item cham-gacha';element('h3',info,'回復の道具');element('p',info,s.inventory?'使う対象は上のP1／P2で選べます。満タンなど効果がないときは消費しません。道具の購入・武器の持替え・仲間の編成はクリア後のチャムのお店でできます。閉じると一時停止画面へ戻ります。':'元の2D版の価格・実効果を使い、購入後に保管できるようにしました。使う対象は上のP1／P2で選べます。各道具は9個まで。満タンなど効果がないときは消費しません。');
 if(p){const r=G.published?.native?.(p)?.player||p;const status=element('p',info,'対象：P'+(s.index+1)+' '+(HERO[p.type||p.kind]||p.type||p.kind)+'　体力 '+Math.max(0,Number(r.hp)||0)+' / '+(Number(r.maxHp)||0)+'　奥義 '+Math.max(0,Number(r.dim??p.dim)||0)+' / '+(Number(r.dimMax??p.dimMax)||0));status.dataset.chamToolTarget='1';}
 if(!rows.length){element('p',info,'道具の情報を確認できません。武器や仲間のタブをご利用ください。');return;}
 for(const row of rows){const count=Math.max(0,Number(row.count)||0),cap=Math.max(1,Number(row.cap)||9),card=element('article',s.list);card.className='cham-item';card.dataset.toolId=row.id;if(!s.inventory)showMerchandise(card,row,row.id,'回復の棚');const top=element('div',card);top.className='cham-item-top';element('h3',top,row.name);if(!s.inventory){const price=element('strong',top,row.cost+' ¢');price.className='cham-price';}element('p',card,row.description||'');const stock=element('p',card,'共有の所持数 '+count+' / '+cap);stock.dataset.chamToolStock=row.id;
  if(!s.inventory){const buy=button(card,count>=cap?'所持上限です':'1個購入（'+row.cost+' ¢）','tool-buy',()=>toolAction('buy',row));buy.dataset.toolId=row.id;buy.dataset.chamBlocked=count>=cap?'1':'0';buy.disabled=count>=cap;}
  const usable=!!p&&count>0&&row.canUse===true,use=button(card,p?'P'+(s.index+1)+'に使う':'使用対象がいません','tool-use',()=>toolAction('use',row));use.dataset.toolId=row.id;use.dataset.chamBlocked=usable?'0':'1';use.disabled=!usable;if(!usable){const reason=count===0?'まだ所持していません。':!p?'対象を選んでください。':REASON[row.reason]||row.reason||'今は効果がありません。';element('p',card,reason);}
 }
}
function drawDescription(r,prefix){return (prefix||'')+(HERO[r.hero]||r.hero)+(r.duplicate?'はすでに仲間。'+(r.refund||0)+'コイン戻ったニャ。':'と出会ったニャ！');}
async function companionAction(action,hero,slot){if(active?.inventory)return;const s=active;if(!s||s.busy)return;setBusy(true);G.audio?.unlock?.();try{const result=await Promise.resolve(action==='draw'?G.camp.draw():action==='party'?G.camp.party(hero,slot):G.camp.unparty(hero));if(active!==s)return;setBusy(false);renderRows();message(result?.ok?(action==='draw'?drawDescription(result):action==='party'?(HERO[hero]||hero)+'をP'+(slot+1)+'の同行仲間にしたニャ。':(HERO[hero]||hero)+'は武器屋で待機するニャ。'):(result?.message||REASON[result?.reason]||result?.reason||'編成を変更できなかったニャ。'));}catch(e){if(active===s){setBusy(false);renderRows();message('処理を完了できなかったニャ。保存状態とコインを確認してね。');}G.logError?.('cham.companion',e);}}
function renderCompanions(s){const data=G.camp.profile?.()||{},owned=data.companions?.owned||[],party=data.companions?.party||[],pool=Array.from(G.companions?.pool||[]),cost=G.companions?.cost||90,refund=G.companions?.duplicateRefund||30,max=G.companions?.maxActive||3;
 s.count.textContent='出会った仲間 '+owned.length+' / '+pool.length+' 匹　同行 '+party.length+' / '+max+' 匹（P1・P2合計）';
 if(G.companionTactics)element('p',s.list,'オトモは主人公と同じくらい丈夫だニャ。コンボや得意技で共闘し、道で拾った回復アイテムは仲間にも分けられるよ！');
 const offer=element('article',s.list);offer.className='cham-item cham-gacha';element('h3',offer,'仲間ガチャ');element('p',offer,'1回 '+cost+' ゲーム内コイン。全'+pool.length+'種が同じ確率、各1/'+pool.length+'（約'+(100/Math.max(1,pool.length)).toFixed(2)+'％）。重複した仲間は増えず、'+refund+'コインが戻ります。');element('p',offer,'初めての仲間は、空きがあればP1に同行します。同行できるのはP1・P2を合わせて'+max+'匹まで。入替えと同行先の変更は無料です。');button(offer,cost+'コインで1回引く','draw',()=>companionAction('draw'));
 if(data.lastDraw?.hero){const last=element('p',offer,drawDescription(data.lastDraw,'前回の結果：'));last.dataset.chamLastDraw='1';}
 for(const hero of pool){const card=element('article',s.list);card.className='cham-item';card.dataset.companionId=hero;element('h3',card,HERO[hero]||hero);const member=party.find(p=>(typeof p==='string'?p:p.hero)===hero),has=owned.some(p=>(typeof p==='string'?p:p.hero)===hero);
  if(!has){element('p',card,'まだ出会っていません。仲間ガチャで出会えます。');continue;}
  element('p',card,member?'同行中：P'+(Math.min(Number(member.leaderSlot)||0,Math.max(0,s.players.length-1))+1):'待機中。次の冒険へ連れていけます。');
  const label=element('label',card,'同行先 '),select=element('select',label);select.dataset.chamLeader=hero;select.setAttribute('aria-label',(HERO[hero]||hero)+'の同行先');for(let i=0;i<Math.max(1,s.players.length);i++){const option=element('option',select,'P'+(i+1));option.value=String(i);}select.value=String(Math.min(Number(member?.leaderSlot)||0,Math.max(0,s.players.length-1)));
  const add=button(card,member?'同行先を変更':'同行する','party',()=>companionAction('party',hero,Number(select.value)||0));add.dataset.companionId=hero;if(member){const remove=button(card,'待機させる','unparty',()=>companionAction('unparty',hero));remove.dataset.companionId=hero;}
 }
}
function open(options,inventory=false){
 if(!inventory&&(G.sceneName!=='play'||!G.scenes.play?.cleared))return false;
 if(inventory&&(G.sceneName!=='play'||!G.paused||G.scenes.play?.cleared||G.scenes.play?.over||G.story?.blocked))return false;
 if(active||!G.camp?.players||!document.body||(inventory?(!G.camp.toolCatalog||!G.camp.useTool):(!G.camp.catalog||!G.camp.purchase||!G.camp.equip)))return false;
 const opt=inventory?{}:options||{},priorPaused=!!G.paused,scene=G.sceneName,focus=document.activeElement;clearControls();
 if(scene==='play'&&G.scenes.play?.pause)G.scenes.play.pause(true);else G.paused=true;
 if(!inventory){G.audio?.unlock?.();G.audio?.bgm?.('cham');G.audio?.pause?.(false);}
 const root=element('section',document.body);root.className=inventory?'cham-shop':'cham-shop cham-market';root.setAttribute('role','dialog');root.setAttribute('aria-modal','true');root.setAttribute('aria-label',inventory?'一時停止中の道具袋':'アイテムショップ チャム');
 const css=element('style',root);css.textContent='.cham-shop{position:fixed;inset:0;z-index:12500;display:grid;place-items:center;background:#142838e8;color:#243a4a;font:15px/1.45 system-ui,sans-serif;padding:max(10px,env(safe-area-inset-top)) max(12px,env(safe-area-inset-right)) max(10px,env(safe-area-inset-bottom)) max(12px,env(safe-area-inset-left));box-sizing:border-box;touch-action:pan-y}.cham-shop *{box-sizing:border-box}.cham-shop .cham-card{width:min(1100px,100%);max-height:100%;display:flex;flex-direction:column;overflow:hidden;border:3px solid #d9b26b;border-radius:22px;background:#fff8e9;box-shadow:0 15px 70px #0007}.cham-shop header,.cham-shop footer{padding:12px 18px;background:#f2dfb8}.cham-shop h2{font-size:clamp(20px,3vmin,28px);margin:0}.cham-shop header p{margin:4px 0 8px}.cham-shop .cham-toolbar,.cham-shop footer{display:flex;gap:9px;flex-wrap:wrap;align-items:center}.cham-shop label{display:flex;gap:6px;align-items:center}.cham-shop button,.cham-shop select{font:inherit;color:#1d3748;min-height:44px;border:2px solid #b8985e;border-radius:10px;padding:7px 12px;background:#fff;touch-action:manipulation}.cham-shop button{cursor:pointer;font-weight:700}.cham-shop button:disabled{opacity:.62;cursor:default}.cham-shop button:focus-visible,.cham-shop select:focus-visible{outline:4px solid #398faa;outline-offset:1px}.cham-shop .cham-wallet{margin-left:auto;font-weight:800;color:#775016;white-space:nowrap}.cham-shop .cham-count{margin:0;padding:7px 18px;background:#fff1d4;font-size:13px}.cham-shop .cham-list{overflow:auto;overscroll-behavior:contain;padding:12px;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;min-height:70px;touch-action:pan-y}.cham-shop .cham-gacha{grid-column:1/-1}.cham-shop .cham-item{border:1px solid #d7c59f;border-radius:13px;padding:12px;background:#fffdfa;min-width:0}.cham-shop .cham-item-top{display:flex;gap:8px;align-items:start;justify-content:space-between}.cham-shop h3{margin:0;font-size:17px}.cham-shop .cham-price{white-space:nowrap;color:#885b13;font-size:13px}.cham-shop .cham-item p{font-size:12px;margin:7px 0;overflow-wrap:anywhere}.cham-shop .cham-moves{color:#526579}.cham-shop .cham-item button{width:100%}.cham-shop .cham-message{flex:1 1 180px;margin:0;font-size:13px}.cham-shop .cham-finish{background:#245b63;color:white;border-color:#245b63}@media(max-width:620px){.cham-shop .cham-list{grid-template-columns:1fr}.cham-shop header,.cham-shop footer{padding:9px 11px}.cham-shop .cham-wallet{margin-left:0}.cham-shop .cham-card{border-radius:14px}}@media(max-height:470px){.cham-shop{padding:4px 8px}.cham-shop header{padding:5px 10px}.cham-shop header p{display:none}.cham-shop h2{font-size:20px}.cham-shop footer{padding:5px 10px}.cham-shop .cham-count{padding:3px 10px}.cham-shop .cham-list{padding:7px;gap:7px}.cham-shop .cham-item{padding:8px}.cham-shop .cham-list{grid-template-columns:repeat(2,minmax(0,1fr))}}';
 if(!inventory)css.textContent+=`
 .cham-market{background:radial-gradient(ellipse at 15% 0%,#ffd2ce 0%,transparent 58%),radial-gradient(ellipse at 88% 12%,#d9d6ff 0%,transparent 57%),#fff3df;color:#52364a}
 .cham-market .cham-card{width:min(1400px,100%);height:100%;max-height:100%;border:1px solid #e2a6a9;border-radius:15px;background:#fff8ee;box-shadow:0 20px 90px #000c}
 .cham-market header{position:relative;background:linear-gradient(105deg,#ffe8e3,#ffdbed);border-bottom:1px solid #efb8bb}
 .cham-market .cham-cat{float:right;width:clamp(75px,16vw,155px);margin:-3px 0 0 10px;border:0;padding:0 6px 3px;background:linear-gradient(transparent 82%,#c68868 82%,#dda984 89%,#a46955 91%);border-radius:10px}.cham-cat:active svg{transform:translateY(2px)}.cham-cat svg{width:100%;display:block}.cham-market header p{color:#624057}.cham-market h2{font-size:clamp(23px,4.6vmin,42px);color:#733c56}
 .cham-market .cham-kicker,.cham-market .cham-display small{font-size:10px;letter-spacing:.24em;font-weight:800;color:#884f69}
 .cham-market .cham-toolbar{margin-top:6px}.cham-market button,.cham-market select{background:#fff4f7;color:#653f52;border:1px solid #dda9b8;border-radius:7px}
 .cham-market button[aria-pressed=true],.cham-market button[data-cham-action=buy],.cham-market .cham-finish{background:linear-gradient(110deg,#ffd4df,#ffadcb);color:#57283e;border-color:#d687a4}
 .cham-market .cham-wallet{color:#ffd4df;background:#fff1be;padding:.45em .8em;border:1px solid #e0b977;border-radius:999px}
 .cham-market .cham-count{background:#fff0e8;color:#6f4553;border-bottom:1px solid #edbfb4}
 .cham-market .cham-list{background:repeating-linear-gradient(90deg,#f3d2ab 0,#f3d2ab 2px,#fce6ca 3px,#fce6ca 34px);flex:1;min-height:0;align-content:start;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}
 .cham-market .cham-item{background:linear-gradient(150deg,#ffffff,#fff1f7);border:1px solid #e6b6c4;border-radius:10px;padding:10px}
 .cham-market .cham-price,.cham-market .cham-moves{color:#81506c}.cham-market footer{background:#ffe4ed;border-top:1px solid #edb9cb}
 .cham-display{position:relative;display:grid;place-items:center;min-height:100px;margin-bottom:8px;border:2px solid #d4a785;border-bottom:10px solid #b78464;border-radius:8px;overflow:hidden;background:radial-gradient(ellipse at 48% 28%,#fff7db,#f1d4b8 76%);box-shadow:inset 0 -5px 13px #bc967e55,0 3px 0 #e8c4a6}
 .cham-display svg{width:min(100%,158px);height:88px;filter:drop-shadow(1px 3px 2px #72524533)}
 .cham-display small{position:absolute;bottom:2px;left:5px;padding:0 4px;background:#fff3d7;border-radius:3px;color:#77465f}
 @media(max-width:720px){.cham-market .cham-list{grid-template-columns:repeat(2,minmax(0,1fr))}}
 @media(max-width:390px){.cham-market .cham-list{grid-template-columns:1fr}}
 @media(max-height:480px){.cham-market .cham-display{min-height:50px}.cham-market .cham-display svg{height:58px}.cham-market .cham-kicker{display:none}.cham-market .cham-toolbar{margin-top:3px}}
 `;
 if(!inventory&&G.wardrobeShop)css.textContent+=G.wardrobeShop.css;
 if(!inventory)css.textContent+=G.marketStyle||'';
 const card=element('div',root);card.className='cham-card';const header=element('header',card);
 if(!inventory){
  const cat=button(header,'','cham-greet',()=>message('いらっしゃいニャ！　防具も着ぐるみも試着できるよ。'));cat.className='cham-cat';cat.setAttribute('aria-label','猫の店主チャムに話しかける');
  cat.innerHTML='<svg viewBox="0 0 150 124"><g stroke="#684452" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"><path d="M104 109Q142 112 137 90Q135 81 129 87" fill="none" stroke-width="9"/><path d="M46 111Q40 81 74 76Q109 78 103 111Z" fill="#fff1db"/><path d="M57 92Q76 99 94 91L101 114H49Z" fill="#ffafc8"/><path d="M34 44L32 15Q34 9 42 15L63 27Q75 23 88 28L109 13Q115 10 117 18L116 48Q127 61 118 76Q104 92 74 91Q38 92 27 74Q20 61 34 44Z" fill="#fff0d5"/><path d="M40 35L39 21L53 31M98 31L110 22L110 36" fill="#f5abc2" stroke="none"/><path d="M59 54v4m33-4v4M71 65q5 5 10 0m-5 3q-3 8-9 4m9-4q3 8 9 4" fill="none"/><path d="M34 64l-12-2m13 8l-11 3m92-9l13-2m-13 8l12 3" fill="none" stroke-width="2"/><circle cx="46" cy="69" r="6" fill="#ffbdc8" stroke="none"/><circle cx="105" cy="69" r="6" fill="#ffbdc8" stroke="none"/><circle cx="76" cy="99" r="5" fill="#ffd57a"/></g></svg>';
 }
 if(!inventory)element('div',header,'王 国 御 用 達　✦　道 具 店').className='cham-kicker';
 element('h2',header,inventory?'道具袋 — 一時停止中':'チャムのアイテムショップ');element('p',header,inventory?'所持している道具を使えます。閉じると一時停止画面に戻ります。':'おつかれさまニャ！　コインはみんなで共有、装備は仲間ごとに選べるよ。');
 const tabs=element('div',header);tabs.className='cham-toolbar cham-tabs';const tabButtons={};
 function tab(id,label,hint){
  tabButtons[id]=button(tabs,label,'tab-'+id,()=>{
   if(active?.root!==root||active.busy)return;
   active.tab=id;active.tryOn=null;renderRows();active.list.scrollTop=0;message(hint);
  });
 }
 if(!inventory){
  tab('weapons','武器','武器庫の武器は無料で持ち替えられるニャ。');
  if(G.wardrobeShop&&G.wardrobe){
   tab('armor','防具','防具は4か所。買った品はみんなで使えるニャ。');
   tab('costume','着ぐるみ','買った着ぐるみは何度でも着替えられるニャ。');
  }
  if(G.camp.toolCatalog&&G.camp.purchaseTool&&G.camp.useTool)tab('tools','道具','買った道具は冒険中の道具袋からも使えるニャ。');
  if(G.camp.draw&&G.companions?.pool)tab('companions','仲間','仲間ガチャで出会ったオトモを連れていくニャ。');
 }
 const tools=element('div',header);tools.className='cham-toolbar';const plabel=element('label',tools,'対象 '),players=roster(),pick=element('select',plabel);pick.dataset.chamPlayer='1';pick.setAttribute('aria-label','装備・道具を使う仲間');
 players.forEach((p,i)=>{const option=element('option',pick,'P'+(i+1)+' '+(HERO[p.type||p.kind]||p.type||p.kind));option.value=String(i);});
 let flabel=null,filter=null;if(!inventory){flabel=element('label',tools,'表示 ');filter=element('select',flabel);filter.dataset.chamFilter='1';filter.setAttribute('aria-label','武器の分類');for(const [value,label]of [['own','専用の武器'],['all','装備できるすべて'],['owned','武器庫']]){const option=element('option',filter,label);option.value=value;}}
 const coin=element('strong',tools);coin.className='cham-wallet';coin.hidden=inventory;const count=element('p',card);count.className='cham-count';const list=element('div',card);list.className='cham-list';list.setAttribute('aria-label','武器の品ぞろえ');
 const footer=element('footer',card),msg=element('p',footer,inventory?'使う相手と道具を選んでください。操作中も戦闘は一時停止しています。':'いらっしゃい！ 気になる品を選んでニャ。');msg.className='cham-message';msg.setAttribute('aria-live','polite');const cancel=button(footer,inventory?'道具袋を閉じる':'結果に戻る','cancel',()=>close(false));let finish=null;if(!inventory){finish=button(footer,'買い物を終えて次へ','finish',()=>close(true));finish.className='cham-finish';}
 active={root,card,message:msg,list,count,wallet:coin,players,index:0,filter:'own',tab:inventory?'tools':'weapons',inventory,tabs:tabButtons,playerTools:[plabel],weaponTools:flabel?[flabel]:[],busy:false,priorPaused,scene,focus,onDone:typeof opt.onDone==='function'?opt.onDone:null,done:false};
 pick.onchange=()=>{if(!active||active.busy)return;active.index=Math.max(0,Math.min(players.length-1,Number(pick.value)||0));active.tryOn=null;renderRows();message(active.tab==='tools'?'選んだプレイヤーが道具の使用対象だニャ。':'選んだ仲間の装備を見ているニャ。');};
 if(filter)filter.onchange=()=>{if(!active||active.busy)return;active.filter=['own','all','owned'].includes(filter.value)?filter.value:'own';renderRows();};
 root.addEventListener('pointerdown',e=>e.stopPropagation(),{passive:true});root.addEventListener('click',e=>e.stopPropagation());renderRows();(players.length?pick:finish||cancel).focus();return true;
}
window.addEventListener('keydown',e=>{if(!active)return;e.stopImmediatePropagation();if(e.code==='Escape'){e.preventDefault();if(!active.busy)close(false);return;}if(e.code==='Tab'){e.preventDefault();const focusable=focusables(active.root),i=focusable.indexOf(document.activeElement);if(focusable.length)focusable[(i+(e.shiftKey?-1:1)+focusable.length)%focusable.length].focus();return;}if(e.target?.tagName==='SELECT')return;if(['Enter','Space'].includes(e.code)&&e.target?.tagName==='BUTTON')return;e.preventDefault();},true);
G.bus?.on('scene',()=>{if(active)close(false,true);});
G.cham={open:options=>open(options,false),openTools:()=>open(null,true),close:()=>close(false),catalog,toolCatalog,get isOpen(){return !!active;},get busy(){return !!active?.busy;},refresh(){if(active&&!active.busy)renderRows();}};
})();

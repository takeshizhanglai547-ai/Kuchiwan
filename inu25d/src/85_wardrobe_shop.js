// Cham's fitting room. A preview is a detached outfit. Only the action
// beneath the comparison sends a stock ID to the shared camp wallet.
(function(){'use strict';const G=window.G;
const labels={head:'頭',chest:'上半身',legs:'下半身',cape:'マント'};
function render(s,{element,button,current,refresh,setBusy,message}){
 const p=s.players[s.index],costume=s.tab==='costume',slot=costume?'costume':s.armorSlot||'head';
 const gear=G.wardrobe.equipped(p),items=G.wardrobe.catalog(p).filter(r=>r.slot===slot);
 const focus=items.find(r=>r.id===s.tryOn)||items.find(r=>r.equipped)||items[0];
 const defense=G.wardrobe.defense(p),base=gear[slot]?.defense||0;
 const future=defense-base+focus.defense;
 const preview={...gear,[slot]:focus};
 if(!costume)preview.costume=null;
 s.list.setAttribute('aria-label',costume?'着ぐるみの試着室':'防具の試着室');
 s.list.className='cham-list cham-dressing';
 s.count.textContent=costume?'着ぐるみは見た目だけ。防具の効果や技はそのままだニャ。':
  gear.costume?'今は着ぐるみを着ているよ。試着の間だけ防具を見せるニャ。':'部位と品物を選んで、試着してみてニャ。';
 function choose(id){
  if(!current()||s.busy)return;
  s.tryOn=id;
  refresh();
  s.list.scrollTop=0;
  s.list.querySelector?.('[data-cham-action="try-on"][aria-pressed="true"]')?.focus({preventScroll:true});
 }
 if(!costume){
  const slots=element('div',s.list);slots.className='cham-slots';slots.setAttribute('role','group');slots.setAttribute('aria-label','防具の部位');
  for(const [key,label] of Object.entries(labels)){
   const b=button(slots,'','slot-'+key,()=>{
    if(!current()||s.busy)return;
    s.armorSlot=key;s.tryOn=null;refresh();s.list.scrollTop=0;
    s.list.querySelector?.('[data-cham-action="slot-'+key+'"]')?.focus({preventScroll:true});
   });
   b.setAttribute('aria-pressed',String(key===slot));
   element('span',b,label);element('small',b,gear[key]?'軽減 '+gear[key].defense+'%':'なし');
   b.setAttribute('aria-label',label+'　'+(gear[key]?.name||'装備なし'));
  }
 }
 const display=element('section',s.list);display.className='cham-mirror';
 const picture=element('div',display);picture.className='cham-portrait';
 const hero=G.wardrobeVisual?.portrait?.(p,preview);
 if(hero){
  const img=element('img',picture);img.alt='「'+focus.name+'」を試着した姿';img.src=hero;
 }else picture.innerHTML=G.treasures?.icon(focus)||G.wardrobeArt(focus);
 const detail=element('div',display);detail.className='cham-description';
 element('small',detail,focus.equipped?'装備中':(costume?'着ぐるみ':labels[slot])+'　試着中');
 element('h3',detail,focus.name);
 const meter=element('p',detail);meter.className='cham-mitigation';
 element('span',meter,'ダメージ軽減');
 element('strong',meter,defense+'%'+(future!==defense?' → '+future+'%':''));
 meter.dataset.change=future>defense?'up':future<defense?'down':'same';
 const price=focus.equipped?'はずす':focus.owned?'装備する':'購入して装備　'+focus.cost+' ¢';
 const operation=focus.equipped?'remove':focus.owned?'equip':'buy';
 const confirm=button(detail,price,'wardrobe-'+operation,async()=>{
  if(!current()||s.busy||s.players[s.index]!==p||!confirm.isConnected)return;
  setBusy(true);
  try{
   const result=await Promise.resolve(operation==='remove'?G.wardrobe.unequip(p,slot):
    operation==='equip'?G.wardrobe.equip(p,focus.id):G.wardrobe.purchase(p,focus.id));
   if(!current())return;
   setBusy(false);s.tryOn=focus.id;refresh();
   message(result?.ok?'「'+focus.name+'」を'+(operation==='remove'?'はずしたニャ。':'装備したニャ！'):(result?.reason||'着替えられなかったニャ。'));
  }catch(err){
   if(current()){setBusy(false);refresh();message('着替えを確認できなかったニャ。');}
   G.logError?.('wardrobe',err);
  }
 });
 confirm.dataset.wardrobeId=focus.id;confirm.className='cham-dress-action';
 const shelf=element('div',s.list);shelf.className='cham-rail';
 for(const item of items){
  const card=button(shelf,'','try-on',()=>choose(item.id));card.dataset.wardrobeId=item.id;
  card.setAttribute('aria-pressed',String(item.id===focus.id));
  card.className='cham-garment';
  const image=element('span',card);image.className='cham-garment-image';image.innerHTML=G.treasures?.icon(item)||G.wardrobeArt(item);
  element('span',card,item.name).className='cham-piece-name';
  const desc=element('span',card);desc.className='cham-item-tag';
  if(!costume)element('span',desc,'軽減 '+item.defense+'%');
  element('strong',desc,item.equipped?'装備中':item.owned?'持っている':item.cost+' ¢');
 }
}
const css=`
.cham-market{grid-template-rows:minmax(0,1fr);grid-template-columns:minmax(0,1fr);font-family:'M PLUS Rounded 1c','Yu Gothic',sans-serif}
.cham-market [hidden]{display:none!important}
.cham-market .cham-wallet{color:#744521;background:#fff2bd;border-color:#e6b55f}
.cham-market .cham-wallet::before{content:'みんなのコイン ';}
.cham-market .cham-tabs{display:grid;grid-template-columns:1fr 1fr 1.6fr 1fr 1fr;clear:both;gap:5px}
.cham-market .cham-tabs button{padding:6px 1px;white-space:nowrap;font-size:clamp(13px,3.7vw,17px);border-radius:12px}
.cham-market .cham-tabs button[aria-pressed=true]{background:#8e405d;color:#fff9f3;border-color:#863251;box-shadow:inset 0 -3px #78354e}
.cham-market .cham-list.cham-dressing{display:grid;grid-template-columns:minmax(0,4fr) minmax(0,6fr);grid-auto-rows:auto;gap:12px 18px;align-content:start;padding:16px}
.cham-slots{grid-column:1/-1;display:grid;grid-template-columns:repeat(4,1fr);gap:7px}
.cham-market .cham-slots button{display:flex;align-items:center;justify-content:center;gap:9px;border:1px solid #d79590;border-radius:12px;background:#fffbf5}
.cham-market .cham-slots button[aria-pressed=true]{border:2px solid #b45567;background:#ffdee4}
.cham-slots small{font-weight:500;font-size:12px}
.cham-mirror{display:flex;flex-direction:column;align-items:center;justify-content:center;background:linear-gradient(155deg,#fffdf6,#fff6eb);border:1px solid #d8a192;box-shadow:0 3px #cd927d;border-radius:18px;padding:14px;gap:12px}
.cham-portrait{width:min(100%,240px);aspect-ratio:1;display:grid;place-items:center;position:relative;border-radius:50% 50% 38% 38%;border:4px solid #fff9dc;outline:2px solid #e6b968;background:radial-gradient(ellipse at center 77%,#fff9e0 0 21%,transparent 22%),radial-gradient(circle at 50% 50%,#fffce7,#ffe4ed 72%);overflow:hidden}
.cham-portrait svg,.cham-portrait img{width:100%;display:block}
.cham-description{min-width:0;width:100%;text-align:center}
.cham-description small{color:#954561;letter-spacing:.07em;font-size:13px;font-weight:700}
.cham-market .cham-description h3{font-size:clamp(17px,2.5vw,23px);color:#612c46}
.cham-mitigation{display:flex;align-items:center;justify-content:center;gap:9px;margin:5px 0 9px;font-size:13px;white-space:nowrap;color:#785c58}
.cham-mitigation strong{color:#643d52;font-size:17px}
.cham-mitigation[data-change=up] strong{color:#197055}
.cham-mitigation[data-change=down] strong{color:#993e39}
.cham-market .cham-dress-action{width:100%;max-width:296px;font-size:16px;border-radius:13px;color:#fff;background:#9c3f5d;border:0;border-bottom:3px solid #792b47;padding:6px}
.cham-market .cham-dress-action:active{transform:translateY(1px)}
.cham-rail{display:grid;gap:12px;grid-template-columns:repeat(2,minmax(0,1fr))}
.cham-market .cham-garment{display:flex;flex-direction:column;justify-content:center;align-items:center;position:relative;min-width:0;padding:8px;border:2px solid #dfaa9c;background:#fffdf7;border-radius:15px;box-shadow:0 3px #d29780}
.cham-market .cham-garment[aria-pressed=true]{background:#ffeff1;border:2px solid #bb4862;box-shadow:0 3px #b54d67}
.cham-market .cham-garment[aria-pressed=true]::after{content:'✓';position:absolute;top:5px;right:5px;font-size:13px;line-height:22px;width:22px;border-radius:50%;background:#ac4260;color:#fff}
.cham-garment-image{display:grid;width:100%;place-items:center;border-radius:9px;background:radial-gradient(ellipse at center,#fffadd,#ffe5ca);box-shadow:inset 0 -3px #ebb885}
.cham-garment-image svg{width:100%;max-height:clamp(90px,17vh,158px);filter:drop-shadow(0 2px 1px #7a423733)}
.cham-piece-name{font-size:clamp(14px,2.25vw,19px);margin-top:5px}
.cham-item-tag{font-size:13px;display:flex;align-items:center;justify-content:center;gap:9px;color:#70605f}
.cham-item-tag strong{color:#814851}
@media(min-width:701px) and (max-height:900px){
 .cham-market .cham-card header,.cham-market .cham-card footer{padding:7px 14px}
 .cham-market .cham-cat{width:86px}
 .cham-market .cham-card h2{font-size:28px}
 .cham-market header p{margin:0;font-size:13px}
 .cham-market .cham-garment-image svg{max-height:clamp(70px,calc(24vh - 78px),134px)}
 .cham-market .cham-portrait{width:clamp(85px,calc(39vh - 117px),225px)}
 .cham-market .cham-mirror{gap:6px;padding:10px}
}
@media(min-width:701px) and (min-height:481px) and (max-height:695px){
 .cham-market .cham-kicker,.cham-market header p,.cham-market .cham-cat{display:none}
 .cham-market .cham-card h2{font-size:21px}
 .cham-market .cham-description h3{font-size:16px}
 .cham-market .cham-mirror{flex-direction:row}
 .cham-market .cham-dress-action{font-size:12px}
 .cham-market .cham-mitigation,.cham-market .cham-mitigation strong{font-size:12px}
 .cham-market .cham-list.cham-dressing{padding:9px;gap:8px}
 .cham-market .cham-garment{padding:4px}
 .cham-market .cham-piece-name{font-size:14px}
}
@media(max-width:700px) and (min-height:481px){
 .cham-market .cham-list.cham-dressing{grid-template-columns:1fr;padding:10px;gap:10px}
 .cham-market .cham-slots{gap:4px}
 .cham-market .cham-slots button{flex-direction:column;gap:0;padding:2px 0;font-size:14px;line-height:1.25;min-height:48px}
 .cham-market .cham-mirror{flex-direction:row;padding:10px 8px;gap:10px}
 .cham-portrait{width:35%;flex-shrink:0}
 .cham-description{flex:1}
 .cham-market .cham-description h3{font-size:clamp(14px,4.2vw,19px)}
 .cham-market .cham-dress-action{font-size:clamp(12px,3.4vw,16px);padding:3px}
 .cham-mitigation{gap:4px;font-size:12px;margin:3px 0 6px}
 .cham-mitigation strong{font-size:clamp(12px,3.8vw,16px)}
 .cham-rail{gap:9px}
 .cham-market .cham-garment{padding:6px}
 .cham-garment-image svg{max-height:clamp(57px,10vh,109px)}
 .cham-piece-name{font-size:clamp(12px,3.55vw,17px)}
 .cham-item-tag{font-size:12px;gap:7px}
}
@media(max-width:700px){
 .cham-market .cham-card header,.cham-market .cham-card footer{padding:7px 9px}
 .cham-market .cham-kicker{font-size:10px;letter-spacing:.06em}
 .cham-market .cham-card h2{font-size:clamp(16px,4.75vw,23px)}
 .cham-market header p{display:none}
 .cham-market .cham-cat{width:55px;margin:0 0 0 4px}
 .cham-market .cham-toolbar{gap:4px;justify-content:space-between}
 .cham-market .cham-toolbar label,.cham-market .cham-wallet{font-size:12px}
 .cham-market .cham-toolbar select{max-width:38vw;padding:4px;font-size:13px}
 .cham-market .cham-wallet{margin-left:auto;padding:.35em .6em}
 .cham-market .cham-count{font-size:12px;padding:6px 9px}
 .cham-market footer{gap:6px}
 .cham-market footer button{flex:1 1 auto;font-size:14px;padding:6px}
 .cham-market footer .cham-message{flex:1 1 100%;font-size:12px}
 .cham-market .cham-wallet::before{content:''}
}
@media(max-height:480px){
 .cham-market .cham-card header{display:grid;grid-template-columns:1.1fr 1fr;gap:4px;padding:4px 8px;align-items:center}
 .cham-market header p,.cham-market .cham-kicker,.cham-market .cham-card h2,.cham-market .cham-cat{display:none}
 .cham-market .cham-toolbar{margin:0;gap:3px}
 .cham-market .cham-toolbar label,.cham-market .cham-wallet,.cham-market .cham-count{font-size:12px}
 .cham-market .cham-toolbar select,.cham-market .cham-tabs button{min-height:40px;padding:4px 2px;font-size:13px}
 .cham-market .cham-toolbar select{max-width:16vw}
 .cham-market .cham-list.cham-dressing{grid-template-columns:minmax(0,1fr) minmax(0,1.2fr);padding:8px;gap:8px}
 .cham-market .cham-slots button{padding:3px;min-height:39px;font-size:13px}
 .cham-market .cham-mirror{padding:6px;gap:8px;flex-direction:row;align-self:start}
 .cham-market .cham-portrait{width:30%;flex-shrink:0}
 .cham-description{flex:1}
 .cham-market .cham-description h3,.cham-mitigation strong{font-size:14px}
 .cham-mitigation{gap:4px;font-size:11px}
 .cham-market .cham-dress-action{font-size:12px;padding:4px 2px}
 .cham-rail{gap:6px}
 .cham-market .cham-garment{padding:3px}
 .cham-garment-image svg{height:clamp(42px,12vh,59px)}
 .cham-piece-name,.cham-item-tag{font-size:11px;line-height:1.25}
 .cham-market .cham-card footer{padding:3px 8px;gap:5px}
 .cham-market footer .cham-message{flex:1 1 100px;font-size:12px}
 .cham-market footer button{min-height:39px;font-size:13px}
}
@media(max-height:370px){
 .cham-market .cham-slots button{padding:1px;min-height:34px}
 .cham-market .cham-description small{font-size:11px}
 .cham-market .cham-mitigation{margin:2px 0}
 .cham-market .cham-mitigation strong{font-size:12px}
 .cham-market .cham-dress-action{min-height:36px}
 .cham-market .cham-list.cham-dressing{gap:6px;padding:5px 7px}
 .cham-market .cham-mirror{padding:4px}
 .cham-market .cham-garment-image svg{height:25px}
}
`;
G.wardrobeShop={render,css};
})();

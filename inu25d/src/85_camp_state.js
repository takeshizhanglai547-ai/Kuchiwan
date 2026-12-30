// Local, versioned shop/companion profile. Never modifies the original save key.
(function(){'use strict';const G=window.G,KEY='inu25d_camp_v1',MAX=999999,ids=['inu','shima','nuko','guard8','watch','wanden','mack','kuro','genghis','trio'];let state=null,runId='',nonce=0,busy=false,error='',unsupported=false;
const copy=x=>JSON.parse(JSON.stringify(x)),integer=x=>Number.isFinite(x)?Math.max(0,Math.min(MAX,Math.floor(x))):0;
// Everyone can wear an unlocked piece, but each hero and player seat keeps a
// separate outfit. Only IDs are saved. Prices and defense come from this shop.
const armorSlots=['head','chest','legs','cape'],slots=[...armorSlots,'costume'],stock=new Map();
garment('prison','costume','#eee8d9','#30334a','しましま脱獄隊',240);
garment('panda','costume','#fff8ef','#342f46','笹もちパンダ',260);
garment('dragon','costume','#529d9e','#ffd780','ちびドラゴン',300);
garment('penguin','costume','#384d79','#ffb548','氷海ペンギン',280);
function garment(series,slot,color,trim,name,cost,defense=0){
 const id=series+'_'+slot;
 stock.set(id,Object.freeze({id,series,slot,color,trim,name,cost,defense}));
}
for(const [series,color,trim,items] of [
 ['sprout','#71b687','#af7145',[['若葉の羽根ぼうし',55,2],['木の実の革よろい',75,3],['森歩きのすね当て',50,2],['そよ風のマント',45,1]]],
 ['sakura','#e987a6','#943f60',[['花びらのかぶと',120,3],['桜武者の胴丸',165,5],['花結びのはかま',115,3],['花吹雪の羽織',90,2]]],
 ['moon','#43589d','#cde5fa',[['三日月のかぶと',220,4],['月光の胸当て',285,7],['星くずの脚甲',230,5],['夜空のマント',185,3]]],
 ['sun','#ce4650','#ffd36a',[['太陽の王冠',360,6],['日輪の王鎧',480,10],['王家の黄金脚甲',385,7],['あかつきの外套',320,5]]]
,
 ["pearl","#319ec7","#ffdbef",[["真珠の貝冠",210,5],["海鳴りの胸甲",252,6],["潮騒の脚甲",168,4],["波しぶきの外套",168,4]]],
 ["bat","#613592","#f67ede",[["宵闇の翼兜",192,4],["夜蝙蝠の革鎧",384,8],["影踏みの長靴",240,5],["紫月のマント",288,6]]],
 ["ice","#95ceff","#fffaff",[["氷晶の翼冠",378,7],["雪原の白銀鎧",486,9],["氷河の脚甲",324,6],["粉雪のケープ",216,4]]],
 ["tiger","#392f48","#ffad20",[["雷虎の耳兜",360,6],["虎王の戦鎧",540,9],["稲妻の爪靴",540,9],["雷雲の羽織",360,6]]],
 ["jade","#13745d","#ffce65",[["翡翠竜の角兜",528,8],["竜鱗の重鎧",792,12],["天駆ける竜脚",528,8],["朱房の竜衣",462,7]]]
])items.forEach((args,i)=>garment(series,armorSlots[i],color,trim,...args));
garment('rabbit','costume','#ffcad9','#f18aa8','もちもちうさぎ',120);
garment('bear','costume','#ad7652','#ffd9a0','はちみつぐま',150);
garment('frog','costume','#88c96c','#fff0aa','雨ふりかえる',180);
garment('fox','costume','#e68038','#fff1d5','こんこんきつね',210);
function cleanWardrobe(saved){
 const owned=[...stock.keys()].filter(id=>Array.isArray(saved?.owned)&&saved.owned.includes(id)),worn={};
 for(const hero of ids)for(const seat of [0,1]){
  const key=seat+':'+hero,entry=saved?.worn?.[key];
  if(!entry)continue;
  for(const slot of slots){
   const id=entry[slot];
   if(owned.includes(id)&&stock.get(id)?.slot===slot)(worn[key]??={})[slot]=id;
  }
 }
 return {owned,worn};
}
function clean(s){const out={v:1,coins:integer(s?.coins),weapons:{},equipped:{},tools:Object.fromEntries(['potion','fullPotion','energy','manju'].map(id=>[id,Math.min(9,integer(s?.tools?.[id]))])),companions:s?.companions||{owned:[],party:[]},receipt:{run:typeof s?.receipt?.run==='string'?s.receipt.run.slice(0,100):'',credited:integer(s?.receipt?.credited)},drawSeq:integer(s?.drawSeq),lastDraw:s?.lastDraw||null};
 out.wardrobe=cleanWardrobe(s?.wardrobe);
 out.ruinFinds={};
 for(const h of ids){
  const stages=s?.ruinFinds?.[h];
  if(Array.isArray(stages))out.ruinFinds[h]=[...new Set(stages.filter(i=>Number.isInteger(i)&&i>=0&&i<1000))];
 }
 out.forge={};
 for(const [key,value] of Object.entries(s?.forge||{})){
  if(/^[a-z0-9]+:[a-zA-Z0-9_]{1,70}$/.test(key))out.forge[key]=Math.min(5,integer(value));
 }
 for(const h of ids){out.weapons[h]=Array.isArray(s?.weapons?.[h])?[...new Set(s.weapons[h].filter(x=>typeof x==='string'&&x.length<70&&/^[a-zA-Z0-9_]+$/.test(x)&&!['__proto__','constructor','prototype'].includes(x)))].slice(0,128):[];for(const slot of [0,1]){const k=slot+':'+h,v=s?.equipped?.[k]??(slot===0?s?.equipped?.[h]:null);if(typeof v==='string'&&v.length<70&&/^[a-zA-Z0-9_]+$/.test(v)&&!['__proto__','constructor','prototype'].includes(v))out.equipped[k]=v;}}
 if(G.companions?.normalize)out.companions=G.companions.normalize(out.companions);const d=s?.lastDraw;out.lastDraw=d&&ids.includes(d.hero)?{hero:d.hero,duplicate:!!d.duplicate,refund:Math.min(90,integer(d.refund)),seq:integer(d.seq)}:null;return out;}
function load(){if(state)return state;try{const raw=JSON.parse(localStorage.getItem(KEY)||'null');unsupported=Number(raw?.v)>1;state=clean(raw);}catch(_){state=clean(null);}return state;}
function store(next){if(unsupported){error='新しい版の保存です。この版では変更できません。';return false;}try{localStorage.setItem(KEY,JSON.stringify(next));state=next;error='';return true;}catch(_){error='保存できないため購入できません。コインは消費していません。';return false;}}
function players(){return G.coop?.enabled?G.coop.players.slice():G.player?[G.player]:[];}
function permitted(p){return G.sceneName==='play'&&G.scenes.play?.cleared&&players().includes(p);}
function catalog(p){const n=G.published?.native(p);if(!n)return [];const s=load(),owned=s.weapons[p.type]||[];return n.equipmentCatalog().filter(r=>r.eligible).map(r=>({...r,owned:r.default||owned.includes(r.id),equipped:n.player.weapon===r.id})).sort((a,b)=>(a.owner===p.type?0:1)-(b.owner===p.type?0:1)||a.cost-b.cost||a.id.localeCompare(b.id));}
function change(p,id,buy){if(busy)return {ok:false,reason:'処理中です'};if(!permitted(p))return {ok:false,reason:'買い物はステージクリア後にできます'};const r=catalog(p).find(r=>r.id===id);if(!r)return {ok:false,reason:'このキャラでは使えません'};
 const s=load();if(!r.owned&&!buy)return {ok:false,reason:'まだ持っていません'};const cost=r.owned?0:r.cost;if(s.coins<cost)return {ok:false,reason:'コインが足りません'};const n=G.published.native(p),before=n.equipmentSnapshot(),next=copy(s);next.coins-=cost;if(!next.weapons[p.type].includes(id))next.weapons[p.type].push(id);next.equipped[(p.coopSlot===1?1:0)+':'+p.type]=id;busy=true;
 try{if(!n.equipStock(id,true))return {ok:false,reason:'装備できません'};if(!store(next)){n.restoreEquipment(before);return {ok:false,reason:error};}try{G.game.publishedCarry=G.published.native(G.player).carry();G.equipmentVisual?.sync(p);}catch(err){G.logError?.('camp visual refresh',err);}return {ok:true,cost,wallet:next.coins,owned:true};}catch(_){n.restoreEquipment(before);return {ok:false,reason:'購入を完了できませんでした。コインは消費していません'};}finally{busy=false;}}
function toolUseAllowed(p){return G.sceneName==='play'&&!G.scenes.play?.over&&!G.story?.blocked&&(G.scenes.play?.cleared||G.paused)&&players().includes(p);}
function toolCatalog(p){const n=G.published?.native(p);if(!n)return [];const s=load(),r=n.player;return n.toolCatalog().map(t=>{const count=s.tools[t.id]||0,canUse=toolUseAllowed(p)&&!p.dead&&r.hp>0&&((t.id==='potion'||t.id==='fullPotion')?r.hp<r.maxHp:t.id==='energy'?r.dim<r.dimMax:r.hp<r.maxHp||r.dim<r.dimMax);return {...t,count,cap:9,canUse,reason:canUse?'':'回復不要、または今は使用できません'};});}
function purchaseTool(id){if(busy||G.sceneName!=='play'||!G.scenes.play?.cleared)return {ok:false,reason:'道具はクリア後のお店で購入できます'};const p=players()[0],row=toolCatalog(p).find(t=>t.id===id);if(!row)return {ok:false,reason:'不明な道具です'};const s=load();if((s.tools[id]||0)>=9)return {ok:false,reason:'この道具は9個までです'};if(s.coins<row.cost)return {ok:false,reason:'コインが足りません'};busy=true;try{const next=copy(s);next.coins-=row.cost;next.tools[id]=(next.tools[id]||0)+1;if(!store(next))return {ok:false,reason:error};return {ok:true,cost:row.cost,wallet:next.coins,count:next.tools[id]};}finally{busy=false;}}
function useTool(p,id){if(busy||!toolUseAllowed(p)||p.dead)return {ok:false,reason:'今は使用できません'};const row=toolCatalog(p).find(t=>t.id===id);if(!row||!row.canUse||row.count<=0)return {ok:false,reason:row?.reason||'道具を持っていません'};const n=G.published.native(p),before=n.toolSnapshot(),next=copy(load());busy=true;try{if(!n.applyTool(id))return {ok:false,reason:'回復不要です'};next.tools[id]--;if(!store(next)){n.restoreTool(before);return {ok:false,reason:error};}p.hp=n.player.hp;p.maxHp=n.player.maxHp;p.sp=n.player.dim;try{if(G.game)G.game.publishedCarry=G.published.native(G.player).carry();}catch(err){G.logError?.('camp tool refresh',err);}return {ok:true,count:next.tools[id],hp:p.hp,dim:n.player.dim};}catch(_){n.restoreTool(before);return {ok:false,reason:'使用を完了できませんでした'};}finally{busy=false;}}
const prices=[800,1600,2800,4400,6500];
function rank(p,id){return load().forge[p.type+':'+id]||0;}
function temper(p,id,expected){
 if(busy||!permitted(p))return {ok:false,reason:'クリア後に強化できます'};
 const row=catalog(p).find(r=>r.id===id&&r.owned);
 if(!row)return {ok:false,reason:'所持している武器を選んでね'};
 const level=rank(p,id),cost=prices[level],s=load();
 if(level!==expected||!cost)return {ok:false,reason:'強化段階を確認してね'};
 if(s.coins<cost)return {ok:false,reason:'あと'+(cost-s.coins)+' ¢ 必要だニャ'};
 const next=copy(s);next.coins-=cost;next.forge[p.type+':'+id]=level+1;
 return store(next)?{ok:true,cost,level:level+1}:{ok:false,reason:error};
}
// A cache unlocks a compatible weapon permanently, without changing the current combo.
// A building's rare find is saved with its weapon, never when it spawns.
// A missed pickup can therefore be recovered on the next attempt.
function ruinAvailable(p,index){return !load().ruinFinds[p.type]?.includes(index);}
function personal(p){return catalog(p).filter(r=>!r.default&&r.owner===p.type&&!r.owned);}
function cache(p,index,source='skyway'){
 const ruins=source==='building';
 if(busy||p.dead||!players().includes(p)||G.sceneName!=='play'||!ruins&&G.scenes.play?.cleared)return;
 if(ruins&&!ruinAvailable(p,index))return;
 let hero=p,rows=personal(p);
 // The Bichons fight bare-pawed. Look for a teammate with a usable weapon.
 if(ruins&&p.type==='trio'){
  for(const ally of [...players(),...(G.companions?.ents||[])]){
   if(ally===p||ally.dead||ally.removed)continue;
   const eligible=personal(ally);
   if(eligible.length){hero=ally;rows=eligible;break;}
  }
 }
 const next=copy(load()),item=rows[index%rows.length];
 if(item)next.weapons[hero.type].push(item.id);
 else next.coins=integer(next.coins+400);
 if(ruins)(next.ruinFinds[p.type]??=[]).push(index);
 if(!store(next))return;
 const who=hero===p?'':(hero.meta?.name||'仲間')+'の';
 return item?who+item.name+' を入手！':'武器コンプリート！ ＋400 ¢';
}
// Credit quiz coins directly. The clear receipt tracks field earnings only.
function quizReward(){
 if(busy||G._arena||G.sceneName!=='play')return 0;
 const s=load(),next=copy(s);
 next.coins=integer(s.coins+30);
 return store(next)?next.coins-s.coins:0;
}
const api=G.camp={key:KEY,quizReward,rank,temper,cache,ruinAvailable,price:level=>prices[level],players,toolCatalog,purchaseTool,useTool,wallet:()=>load().coins,profile:()=>copy(clean(load())),catalog,purchase:(p,id)=>change(p,id,true),equip:(p,id)=>change(p,id,false),get error(){return error;},
 beginRun(){runId=Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,10)+'-'+(++nonce);},
 creditAtClear(){if(!G.scenes.play?.cleared)return false;if(!runId)this.beginRun();const s=load(),earned=integer(G.game?.coins),credited=s.receipt.run===runId?s.receipt.credited:0,delta=Math.max(0,earned-credited);if(!delta)return true;const next=copy(s);next.coins=integer(next.coins+delta);next.receipt={run:runId,credited:earned};return store(next);},
 apply(p){const s=load(),id=s.equipped[(p.coopSlot===1?1:0)+':'+p.type];if(id&&(s.weapons[p.type]||[]).includes(id)){const row=catalog(p).find(r=>r.id===id);if(row)G.published.native(p).equipStock(id,true);}G.equipmentVisual?.sync(p);G.wardrobeVisual?.sync(p);},
 draw(){if(busy||!G.scenes.play?.cleared||!G.companions?.roll)return {ok:false,reason:'今はガチャを使えません'};const s=load();if(s.coins<90)return {ok:false,reason:'90コインが必要です'};busy=true;try{const draw=G.companions.roll(copy(s.companions),Math.random()),next=copy(s);next.coins=integer(s.coins-90+(draw.refund||0));next.companions=draw.next;next.drawSeq=integer(next.drawSeq+1);next.lastDraw={hero:draw.hero,duplicate:!!draw.duplicate,refund:draw.refund||0,seq:next.drawSeq};if(!store(next))return {ok:false,reason:error};return {ok:true,...next.lastDraw,wallet:next.coins};}finally{busy=false;}},
 party(hero,slot=0){if(!G.scenes.play?.cleared||!G.companions)return {ok:false,reason:'編成はクリア後のお店でできます'};if(!Number.isInteger(slot)||slot<0||slot>=players().length)return {ok:false,reason:'同行先を確認してください'};const next=copy(load()),result=G.companions.equip(next.companions,hero,slot);if(result?.ok===false)return result;next.companions=result?.next||result;return store(clean(next))?{ok:true}:{ok:false,reason:error};},
 unparty(hero){if(!G.scenes.play?.cleared||!G.companions)return {ok:false,reason:'編成はクリア後のお店でできます'};const next=copy(load()),result=G.companions.unequip(next.companions,hero);next.companions=result?.next||result;return store(clean(next))?{ok:true}:{ok:false,reason:error};}
};
function wardrobeKey(p){
 const seat=p.coopSlot??(G.coop?.enabled&&G.coop.players[1]===p?1:0);
 return (seat===1?1:0)+':'+p.type;
}
function equipped(p){
 if(p?.prisoner&&!G.scenes?.play?.cleared)return {costume:stock.get('prison_costume')};
 const worn=p&&!p.companion?load().wardrobe.worn[wardrobeKey(p)]:null;
 return Object.fromEntries(slots.map(slot=>[slot,stock.get(worn?.[slot])||null]));
}
function defense(p){
 if(!p||p.companion)return 0;
 const worn=load().wardrobe.worn[wardrobeKey(p)];
 return worn?armorSlots.reduce((sum,slot)=>sum+(stock.get(worn[slot])?.defense||0),0):0;
}
function dress(p,id,action){
 if(busy||!permitted(p)||!ids.includes(p?.type))return {ok:false,reason:'ステージクリア後に着替えられます'};
 const s=load(),key=wardrobeKey(p),remove=action==='remove',saved=s.wardrobe.worn[key];
 const item=stock.get(remove&&slots.includes(id)?saved?.[id]:id);
 if(!item||remove&&item.slot!==id)return {ok:false,reason:'装備を確認してニャ'};
 const owned=s.wardrobe.owned.includes(item.id);
 if(!owned&&action!=='buy')return {ok:false,reason:'まだ持っていないニャ'};
 const cost=owned?0:item.cost;
 if(s.coins<cost)return {ok:false,reason:'あと '+(cost-s.coins)+' ¢ 必要だニャ'};
 busy=true;
 try{
  const next=copy(s),w=next.wardrobe;
  next.coins=s.coins-cost;
  if(!owned)w.owned.push(item.id);
  const outfit=w.worn[key]??={};
  if(remove)delete outfit[item.slot];
  else outfit[item.slot]=item.id;
  if(!store(next))return {ok:false,reason:error};
  try{G.wardrobeVisual?.sync(p);}catch(err){G.logError?.('wardrobe visual refresh',err);}
  return {ok:true,cost,wallet:next.coins,defense:defense(p)};
 }finally{busy=false;}
}
G.wardrobe={
 catalog(p){const items=equipped(p),owned=load().wardrobe.owned;
  return [...stock.values()].map(item=>({...item,owned:owned.includes(item.id),equipped:items[item.slot]===item}));},
 equipped,defense,purchase:(p,id)=>dress(p,id,'buy'),equip:(p,id)=>dress(p,id,'equip'),unequip:(p,slot)=>dress(p,slot,'remove')
};
})();

// Play from stage 1, spending only coins earned in this browser profile.
// Reuse the existing campaign bot unchanged, intercepting its shop turn before
// it would pick a weapon. All garment purchases go through actual touch events.
// node tests/25d/wardrobe_playthrough.mjs --url=inu25d/app/game.html --out=evidence/dressing
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {pathToFileURL} from 'node:url';
import {spawn} from 'node:child_process';
import {setTimeout as delay} from 'node:timers/promises';
import assert from 'node:assert/strict';

const args=Object.fromEntries(process.argv.slice(2).map(s=>{
  const eq=s.indexOf('=');assert(eq>2,'use --option=value');return [s.slice(2,eq),s.slice(eq+1)];
}));
const input=args.url||'inu25d/app/game.html';
const page=/^https?:|^file:/.test(input)?new URL(input):pathToFileURL(path.resolve(input.split('#')[0]));
page.hash='test';
const out=path.resolve(args.out||'evidence/wardrobe-playthrough');
const width=Number(args.width||390),height=Number(args.height||844);
const report={status:'RUNNING',url:page.href,width,height,stages:[],actions:[],baseline:[]};
const items=[['sprout_head',55,2],['sprout_chest',75,3],['sprout_legs',50,2],['sprout_cape',45,1]];
const armourIds=items.map(row=>row[0]).sort();
const suit='rabbit_costume';
const bot=fs.readFileSync(new URL('public_playthrough_bot.js',import.meta.url),'utf8');
fs.mkdirSync(out,{recursive:true});
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'inu-wardrobe-preview-'));
const chrome=spawn(process.env.CHROME||'C:/Program Files/Google/Chrome/Application/chrome.exe',
  ['--headless=new','--no-first-run','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],
  {windowsHide:true,stdio:'ignore'});
let channel;
try{
  const portFile=path.join(profile,'DevToolsActivePort');
  for(let i=0;i<100&&!fs.existsSync(portFile);i++)await delay(100);
  const port=fs.readFileSync(portFile,'utf8').split(/\r?\n/)[0];
  const tabs=await(await fetch('http://127.0.0.1:'+port+'/json/list')).json();
  channel=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);
  await new Promise((resolve,reject)=>{channel.onopen=resolve;channel.onerror=reject;});
  const pending=new Map();let next=0;
  channel.onmessage=message=>{
    const {id,error,result}=JSON.parse(message.data);
    if(!pending.has(id))return;
    const {resolve,reject}=pending.get(id);pending.delete(id);
    if(error)reject(Error(error.message));else resolve(result);
  };
  function send(method,params={}){
    return new Promise((resolve,reject)=>{
      const id=++next;pending.set(id,{resolve,reject});channel.send(JSON.stringify({id,method,params}));
    });
  }
  async function evaluate(expression){
    const r=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});
    if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);
    return r.result.value;
  }
  async function shot(name){
    const {data}=await send('Page.captureScreenshot',{format:'png'});
    fs.writeFileSync(path.join(out,name+'.png'),Buffer.from(data,'base64'));
  }
  async function tap(action,id){
    const sel='[data-cham-action="'+action+'"]'+(id?'[data-wardrobe-id="'+id+'"]':'');
    const {x,y}=await evaluate('('+locate.toString()+')('+JSON.stringify(sel)+')');
    await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
    await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await delay(95);
  }
  const snapshot=()=>evaluate('window.__wearMenu()');
  async function order(id,cost,defense,removing=false){
    const slot=id.split('_')[1],costume=id===suit;
    await tap(costume?'tab-costume':'tab-armor');
    if(!costume)await tap('slot-'+slot);
    const before=await snapshot();await tap('try-on',id);
    const trial=await snapshot();
    assert.equal(trial.preview,id,'wrong preview');
    assert(trial.png,'the real 3D preview did not load');
    assert.equal(before.wallet,trial.wallet,'preview spent coins');
    assert.deepEqual(before.gear,trial.gear,'preview changed live outfit');
    assert.equal(before.defense,trial.defense,'preview changed live defense');
    const action=removing?'wardrobe-remove':'wardrobe-buy';
    await tap(action,id);
    const after=await snapshot();
    assert.equal(after.wallet,before.wallet-cost,'wrong wallet debit for '+id);
    assert.equal(after.defense,before.defense+defense,'wrong defense for '+id);
    assert.deepEqual(before.stats,after.stats,'equipment changed fighter stats');
    assert.equal(after.gear[slot],removing?null:id,'shop did not change equipped item');
    assert.equal(after.labelWallet,after.wallet,'visible wallet out of sync');
    assert.equal(after.labelDefense,after.defense+'%','visible mitigation out of sync');
    assert.deepEqual(after.errors,[]);
    report.actions.push({stage:after.stage,action,id,previousCoins:before.wallet,remainingCoins:after.wallet,
      defense:after.defense,gear:after.gear,stats:after.stats});
    console.log(action,id,'coins',after.wallet,'defense',after.defense);
  }
  async function run(){
    await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true});
    await send('Emulation.setTouchEmulationEnabled',{enabled:true});
    await send('Page.navigate',{url:page.href});
    for(let i=0;i<250;i++){
      await delay(200);
      if(await evaluate('!!(window.G?.ready && G.wardrobeVisual && G.wardrobe && G.wardrobeShop)'))break;
    }
    report.version=await evaluate('document.querySelector("meta[name=innu-app-build]")?.content||null');
    if(args.version)assert.equal(report.version,args.version,'wrong published version');
    assert(await evaluate('!!window.G?.wardrobeShop'),'missing fitting room');
    await evaluate('window.__playOptions={firstStage:0,lastStage:10,hero:"inu",diff:"normal"};'+bot);
    await evaluate('('+observe.toString()+')()');
    let phase='earning',count=0;
    for(let stage=1;stage<=10;stage++){
      let state;
      for(let n=0;n<200;n++){
        state=await evaluate('window.__wearPlay()');
        if(state.photo)await shot('stage-'+stage+'-'+phase);
        if(state.open)break;
      }
      assert(state.open,'shop not reached at stage '+stage);
      const row=await evaluate('window.__wearResult()');
      assert.equal(row.stage,stage,'skipped a stage');
      assert(row.cleared&&row.completed===row.waves&&row.crossed>=row.waves,'stage not fully cleared');
      assert.deepEqual(row.errors,[]);
      assert.equal(row.autoBuys,0,'bot spent coins outside the shop interface');
      report.stages.push({...row,phase});
      console.log('stage',stage,phase,'coins',row.wallet,'accepted hits',row.hits.length,'drawn',row.drawn);
      if(phase!=='earning'){
        assert.equal(row.defense,8,'armor missing at stage start');
        const expected=phase==='costume'?[suit]:armourIds;
        assert.deepEqual(row.drawn,expected,'wrong outfit actually rendered');
        assert.equal(row.costume,phase==='costume'?suit:null);
        assert.deepEqual(row.armor,armourIds,'armor was lost under costume');
        assert(row.attacks>0,'no weapon attack with outfit');
        assert(row.hits.length>0,'no natural incoming hit was observed');
        for(const hit of row.hits){
          assert(Math.abs(hit.mul/hit.base-.92)<1e-6,'wrong in-combat mitigation');
          assert.equal(hit.after,hit.base,'defense leaked across hits');
        }
        assert(row.hits.some(h=>h.loss===Math.round(h.raw*h.mul)&&h.loss<Math.round(h.raw*h.base)),
          'no accepted hit reduced HP loss by the expected amount');
      }
      if(phase==='restored'){
        report.status='PASS';
        break;
      }else if(phase==='costume'){
        await order(suit,0,0,true);
        await tap('tab-armor');await shot('restored-armor');
        phase='restored';
      }else if(phase==='armor'){
        if(row.wallet>=120){
          await order(suit,120,0);
          await shot('bought-costume');
          phase='costume';
        }
      }else{
        while(count<items.length&&(await snapshot()).wallet>=items[count][1])await order(...items[count++]);
        if(count===4){await shot('bought-armor');phase='armor';}
      }
      await tap('finish');
      assert(!await evaluate('G.cham.isOpen'),'shop did not close');
    }
    assert.equal(report.status,'PASS','did not finish armor, costume and restoration sequence');
    assert.equal(report.actions.length,6);
  }
  try{await run();}
  catch(e){
    report.status='FAIL';report.error=e.stack;
    try{report.current=await evaluate('window.__wearMenu?.()');report.latest=await evaluate('window.__playAudit?.status()');await shot('failure');}catch{}
    console.error(e);process.exitCode=1;
  }
  fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));
  console.log(report.status,path.join(out,'report.json'));
  await send('Browser.close');
}finally{
  channel?.close();
  for(let i=0;i<10&&chrome.exitCode==null;i++)await delay(100);
  if(chrome.exitCode==null)chrome.kill();
  const resolved=fs.realpathSync(profile);
  assert(path.dirname(resolved)===fs.realpathSync(os.tmpdir())&&
    /^inu-wardrobe-preview-[a-zA-Z0-9]{6}$/.test(path.basename(resolved)));
  fs.rmSync(resolved,{recursive:true,force:true,maxRetries:5});
}

async function locate(sel){
  const b=document.querySelector(sel);
  if(!b||b.disabled)throw Error('button unavailable '+sel);
  b.scrollIntoView({behavior:'instant',block:'center',inline:'nearest'});
  await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
  const rect=b.getBoundingClientRect(),x=rect.left+rect.width/2,y=rect.top+rect.height/2;
  if(!b.contains(document.elementFromPoint(x,y)))throw Error('covered button '+sel+' at '+x+','+y);
  return {x,y};
}
function observe(){
  const G=window.G,audit=window.__playAudit;
  let record;
  function stageStart(){
    const p=G.player,n=G.published.native(p),gear=G.wardrobe.equipped(p);
    const s=record={stage:G.game.stageIndex+1,defense:G.wardrobe.defense(p),
      armor:['head','chest','legs','cape'].map(k=>gear[k]?.id).filter(Boolean).sort(),
      costume:gear.costume?.id||null,seen:new Set(),hits:[],attacks:0,photo:false};
    p.rig.root.traverse(o=>{
      if(!o.isMesh||!o.geometry.userData.wardrobe||o.userData.isOutline)return;
      const old=o.onBeforeRender;
      o.onBeforeRender=function(){
        if(o.material.opacity>.9)s.seen.add(o.geometry.userData.wardrobe);
        old.apply(this,arguments);
      };
    });
    // Observe the multiplier inside the native hit, alongside actual HP loss.
    // We only forward the game's original calls. Never inject a hit or force HP.
    for(const method of ['receive','incomingProjectile']){
      const prior=n[method];
      n[method]=function(...args){
        const hp=n.player.hp,mul=n.player.defMul;
        const out=prior.apply(this,args),loss=hp-n.player.hp;
        if(loss>0)s.hits.push({method,mul,raw:method==='receive'?args[1]:args[0].dmg*2,loss});
        return out;
      };
    }
  }
  const real=G.published.receiveDamage;
  G.published.receiveDamage=function(p,...args){
    if(p!==G.player)return real.apply(this,arguments);
    const n=G.published.native(p),base=n.player.defMul,from=record.hits.length;
    const result=real.apply(this,arguments);
    for(const h of record.hits.slice(from)){h.base=base;h.after=n.player.defMul;}
    return result;
  };
  stageStart();G.bus.on('stageStart',stageStart);
  window.__wearPlay=()=>{
    let photo=false;
    for(let j=0;j<120&&!G.cham.isOpen;j++){
      const state=audit.pump(4);
      if(state.cue)audit.ackCue();
      if(state.finished)throw Error('unexpected end of campaign');
      if(G.player.publishedMotion)record.attacks++;
      if(!record.photo&&!G.story.blocked&&G.game.stageTime>=200&&state.foes>0){
        record.photo=photo=true;
        break;
      }
    }
    return {open:G.cham.isOpen,photo};
  };
  window.__wearResult=()=>{
    const row=audit.records.at(-1);
    return {...record,seen:undefined,drawn:[...record.seen].sort(),wallet:G.camp.wallet(),
      cleared:G.scenes.play.cleared,waves:row.waves.length,completed:row.waves.filter(w=>w.end).length,
      crossed:row.crossed.length,autoBuys:row.purchases.length,errors:G.errors};
  };
  window.__wearMenu=()=>{
    const p=G.player,n=G.published.native(p).player,gear=G.wardrobe.equipped(p),img=document.querySelector('.cham-portrait img');
    const stats=[n.maxHp,n.atkMul,n.defMul,n.spdMul,n.coinMul,n.dimMax,n.weapon,n.costume,p.radius,p.height];
    return {stage:G.game.stageIndex+1,stats,wallet:G.camp.wallet(),defense:G.wardrobe.defense(p),
      gear:Object.fromEntries(Object.entries(gear).map(([key,item])=>[key,item?.id||null])),
      labelWallet:parseInt(document.querySelector('.cham-wallet')?.textContent),
      labelDefense:document.querySelector('.cham-mitigation strong')?.textContent,
      preview:document.querySelector('.cham-dress-action')?.dataset.wardrobeId,
      png:!!(img?.naturalWidth&&img.src.startsWith('data:image/png')),errors:G.errors};
  };
}

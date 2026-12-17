// Run against an offline build. Capture the exact 3D try-on previews from the
// shop's API for every hero, without touching any game saves.
// node tests/25d/wardrobe_gallery.mjs inu25d/app/game.html evidence/wardrobe
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {pathToFileURL} from 'node:url';
import {spawn} from 'node:child_process';
import {setTimeout as delay} from 'node:timers/promises';
import assert from 'node:assert/strict';

const input=path.resolve(process.argv[2]||'inu25d/app/game.html');
const out=path.resolve(process.argv[3]||'evidence/wardrobe');
assert(fs.existsSync(input),'offline game file missing');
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
  await send('Emulation.setDeviceMetricsOverride',{width:1920,height:2160,deviceScaleFactor:1,mobile:false});
  await send('Page.navigate',{url:pathToFileURL(input).href+'#test'});
  for(let i=0;i<120;i++){
    await delay(180);
    if(await evaluate('!!(window.G?.renderer && G.wardrobeVisual && G.wardrobe)'))break;
  }
  const report=await evaluate('('+gallery.toString()+')()');
  assert.equal(report.unique,72,'missing or duplicated hero/wardrobe preview');
  assert.deepEqual(report.errors,[]);
  const png=await send('Page.captureScreenshot',{format:'png'});
  fs.writeFileSync(path.join(out,'gallery.png'),Buffer.from(png.data,'base64'));
  console.log('PASS 72 distinct rendered previews for the nine heroes in '+path.join(out,'gallery.png'));
  await evaluate('document.getElementById("gallery").remove()');
  await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
  await delay(200);
  for(const [type,series] of [['inu','sakura'],['kuro','fox'],['genghis','sun'],['nuko','frog']]){
    const r=await evaluate('('+combat.toString()+')("'+type+'","'+series+'")');
    assert.deepEqual(r.errors,[]);
    assert(r.drawn.length===r.expected && r.foes>0 && r.attack,type+' outfit not drawn in combat '+JSON.stringify(r));
    const png=await send('Page.captureScreenshot',{format:'png'});
    fs.writeFileSync(path.join(out,type+'-'+series+'.png'),Buffer.from(png.data,'base64'));
    console.log('PASS',type,series,r.attack,r.drawn.join(', '));
  }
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
async function gallery(){
  const G=window.G;
  G.stop();
  const grid=document.createElement('div');
  grid.id='gallery';
  Object.assign(grid.style,{position:'fixed',inset:'0',background:'#f8eddf',display:'grid',
    gridTemplateColumns:'repeat(8, 240px)',gridAutoRows:'240px',zIndex:'2147483600'});
  const images=[],unique=new Set();
  for(const type of G.heroes.ids){
    const p={type},stock=G.wardrobe.catalog(p);
    for(const s of ['sprout','sakura','moon','sun','rabbit','bear','frog','fox']){
      const outfit=Object.fromEntries(stock.filter(a=>a.series===s).map(a=>[a.slot,a]));
      const url=G.wardrobeVisual.portrait(p,outfit);
      if(!url)throw Error('Missing preview for '+type+'/'+s+': '+JSON.stringify(G.errors));
      unique.add(url);
      const img=new Image();img.src=url;img.width=img.height=240;
      images.push(img.decode());grid.appendChild(img);
    }
  }
  document.body.appendChild(grid);await Promise.all(images);
  return {unique:unique.size,errors:G.errors};
}
function combat(type,series){
  const G=window.G;
  G.audio.setMuted(true);
  const p=G.debug.play(type,0,'normal'),drawn=new Set();
  const outfit=Object.fromEntries(G.wardrobe.catalog(p).filter(a=>a.series===series).map(a=>[a.slot,a]));
  G.wardrobeVisual.sync(p,outfit);
  p.rig.root.traverse(o=>{
    if(!o.isMesh||!o.geometry.userData.wardrobe||o.userData.isOutline)return;
    const old=o.onBeforeRender;
    o.onBeforeRender=function(){drawn.add(o.geometry.userData.wardrobe);old.apply(this,arguments);};
  });
  G.step(35);G.story.skip();G.step(165);
  G.foes.spawn('wanhei',p.x+2.5,0);
  G.input.touch.x=1;
  G.step(17);
  G.input.touch.x=0;
  G.debug.press('attack',6);
  return {errors:G.errors,drawn:[...drawn],expected:Object.keys(outfit).length,
    foes:G.foesAlive(),attack:p.publishedMotion?.id||p.atk?.def?.id};
}

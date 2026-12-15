'use strict';
// Arranged from Schumann, Album für die Jugend, Op.68, Schuberth & Co.
// 2nd edition, 1849, plate 1232, pp.1,8,10. IMSLP #300406.
// Phrases are reduced, transposed, revoiced and repeated for seamless loops.
// Every tone is rendered locally. No samples, recordings or external requests.
const music=(()=>{
 const tunes={
  lobby:{name:'メロディー',tempo:92,beats:8,mel:[
   '76:2 74:2 72:2 71:2','69 72 71 74 72:2 67:2','79:2 77:2 76:2 72:2','71:2 66:2 67:2 -:2',
   '76:2 74:2 72:2 71:2','69 72 71 74 72:2 67:2','79:2 77:2 76:2 72:2','71:2 66:2 67:2 -:2',
   '74:2 72:2 71:2 -:2','76:2 74:2 72:2 -:2','81:2 79:2 76:2 74:2','74 76 77 79 76 72 70 74',
   '76:2 74:2 72:2 71:2','69 72 71 74 72:2 67:2','81:2 79:2 76:2 72:2','74 76 71 74 72:2 -:2'],
   low:[
    '48 55 52 55 50 55 48 52','53 48 55 53 52 55 53 52','52 55 48 55 52 55 48 55','50 55 48 50 47:2 43:2',
    '48 55 52 55 50 55 48 52','53 48 55 53 52 55 53 52','52 55 48 55 52 55 48 55','50 55 48 50 47:2 43:2',
    '54 57 52 57 50 57 54 57','50 55 48 55 47 55 54 57','54 57 52 57 50 57 48 57','55 60 48 49 50:2 55:2',
    '48 55 52 55 50 55 48 52','53 48 55 53 52 55 53 52','53 60 52 60 50 55 48 55','53 57 55 57 52 55 48:2']},
  battle:{name:'楽しき農夫',tempo:119,beats:8,mel:[
   '69:3 72 76:3 69','74 77 81 77 76:3 72','74 72 65 74 72 69 65 72','67:2 65:2 64:3 60',
   '69:3 72 76:3 69','74 77 81 77 76:3 72','74 72 65 74 72 69 65 72','65:2 64:2 65:3 60',
   '77:3 76 74:3 72','77 76 74 72 74:3 72',
   '69:3 72 76:3 69','74 77 81 77 76:3 72','74 72 65 74 72 69 65 72','65:2 64:2 65:3 60'],
   low:[
    '41 60+65 60+65 - 48 60+64 60+64 -','46 58+62 58+62 - 48 60+64 60+64 -','46 58+62 58+62 - 41 57+60 57+60 -','48 55+60 55+60 - 48 55+58 55+58 -',
    '41 60+65 60+65 - 48 60+64 60+64 -','46 58+62 58+62 - 48 60+64 60+64 -','46 58+62 58+62 - 41 57+60 57+60 -','48 55+60 55+60 - 41 57+60 57+60 -',
    '53 57+60 57+60 - 48 55+58 55+58 -','53 57+60 57+60 - 48 55+58 55+58 -',
    '41 60+65 60+65 - 48 60+64 60+64 -','46 58+62 58+62 - 48 60+64 60+64 -','46 58+62 58+62 - 41 57+60 57+60 -','48 55+60 55+60 - 41 57+60 57+60 -']},
  boss:{name:'勇敢な騎手',tempo:160,beats:6,mel:[
   '69 64 69 72 69 72','76 72 76 81 76 72','72 68 72 72 68 64','69 64 72 71:2 64',
   '69 64 69 72 69 72','76 72 76 81 76 72','72 68 72 72 68 64','69 64 68 69:2 64',
   '76:3 72:2 76','79:3 76:2 79','77 74 72 71:2 69','67:2 65 64:2 67',
   '76:3 72:2 76','79:3 76:2 79','77 74 72 71:2 69','67:2 65 64:2 64',
   '69 64 69 72 69 72','76 72 76 81 76 72','72 68 72 72 68 64','69 64 68 69:2 64'],
   low:[
    '45+52+57 - - 45+52+57 - -','45+52+57 - 48+52+57 45+52+57 - -','40+52+56 - 47+52+56 40+52+56 - -','45+52+57 - 45+52+57 40+52+56 - -',
    '45+52+57 - - 45+52+57 - -','45+52+57 - 48+52+57 45+52+57 - -','40+52+56 - 47+52+56 40+52+56 - -','45+52+57 - 40+52+56 45+52+57 - -',
    '48 43 48 52 48 52','55 52 55 60 55 52','53 50 47 43 50 47','48 43 48 52 48 52',
    '48 43 48 52 48 52','55 52 55 60 55 52','53 50 47 43 50 47','48 43 48 52 48 52',
    '45+52+57 - - 45+52+57 - -','45+52+57 - 48+52+57 45+52+57 - -','40+52+56 - 47+52+56 40+52+56 - -','45+52+57 - 40+52+56 45+52+57 - -']}
 };
 const buffers={},rate=24000;
 function render(key){
  if(buffers[key])return buffers[key];
  const tune=tunes[key],step=30/tune.tempo;
  const length=Math.round(tune.mel.length*tune.beats*step*rate);
  const out=audioCtx.createBuffer(2,length,rate),l=out.getChannelData(0),r=out.getChannelData(1);
  const samples={};
  function voice(note,count,low){
   const key2=[note,count,low].join();
   if(samples[key2])return samples[key2];
   const f=440*2**((note-69)/12),len=count*step,soft=key==='lobby',bass=note<53;
   const tail=soft?.51:.24;
   const a=new Float32Array(Math.ceil((len+tail)*rate));
   const w=Math.PI*2*f;
   for(let i=0;i<a.length;i++){
    const t=i/rate,phase=w*t;
    const attack=Math.min(1,t/(soft?.012:.006));
    const release=Math.exp(-Math.max(0,t-len*(soft?.96:.8))*6/tail);
    const decay=Math.exp(-t*(low?5:soft?1.95:2.95));
    let v=Math.sin(phase)+Math.sin(2*phase)*.22+Math.sin(3*phase)*.117;
    if(soft&&!low)v+=.24*Math.sin(4.01*phase)*Math.exp(-t*12)+.38*Math.sin(phase*1.002);
    if(key==='battle'&&!low)v+=.19*Math.sin(phase*5)*Math.exp(-t*6)+.19*Math.sin(phase*.998);
    if(key==='boss')v+=.25*Math.sin(phase*3)+.14*Math.sin(phase*5)+.11*Math.sin(phase*4);
    if(bass)v+=.59*Math.sin(phase/2);
    a[i]=v*attack*release*decay
   }
   return samples[key2]=a
  }
  for(const track of ['mel','low']){
   const low=track==='low';
   tune[track].forEach((bar,b)=>{
    let k=0;
    for(const e of bar.split(' ')){
     const [group,d='1']=e.split(':'),count=Number(d);
     const start=Math.round((b*tune.beats+k)*step*rate);
     if(group!=='-')for(const note of group.split('+').map(Number)){
      const tone=voice(note,count,low),g=(low?note<53?.147:.088:.203)*(k===0?1:.86);
      for(let i=0;i<tone.length;i++){
       const j=(start+i)%length,v=tone[i]*g;
       l[j]+=v*(low?1:.89);r[j]+=v*(low?.82:1);
       l[(j+3821)%length]+=v*.101;r[(j+4789)%length]+=v*.108
      }
     }
     k+=count
    }
    if(k!==tune.beats)throw Error('Score bar '+b)
   })
  }
  return buffers[key]=out
 }
 let bus,source,desired='lobby',active='',level;
 try{level=Number(localStorage.getItem('mofu3d.audio')??2)}catch{level=2}
 const gain=()=>[0,.21,.42,.68][level]||0;
 function play(){
  if(!audioCtx||audioCtx.state!=='running'||document.hidden||!level||active===desired)return;
  const now=audioCtx.currentTime;
  if(source){
   bus.gain.cancelScheduledValues(now);bus.gain.setTargetAtTime(0,now,.07);source.stop(now+.36)
  }
  source=audioCtx.createBufferSource();bus=audioCtx.createGain();
  source.buffer=render(desired);source.loop=true;source.connect(bus).connect(audioCtx.destination);
  bus.gain.setValueAtTime(0,now);bus.gain.linearRampToValueAtTime(gain(),now+.4);
  source.start();active=desired
 }
 function start(){
  if(!level)return;
  unlock();
  if(!audioCtx)return;
  if(audioCtx.state!=='running')audioCtx.resume().then(play).catch(()=>{});else play()
 }
 function cycle(){
  level=(level+1)%4;
  try{localStorage.setItem('mofu3d.audio',level)}catch{}
  if(bus){bus.gain.cancelScheduledValues(audioCtx.currentTime);bus.gain.setTargetAtTime(gain(),audioCtx.currentTime,.05)}
  if(level)start()
 }
 document.addEventListener('visibilitychange',()=>{
  if(!audioCtx)return;
  if(document.hidden)audioCtx.suspend().catch(()=>{});else if(level||!data.quiet)audioCtx.resume().then(play).catch(()=>{})
 });
 for(const t of ['click','touchend','keydown','pointerup'])window.addEventListener(t,start,{capture:true,passive:true});
 return {set(name){desired=name;play()},cycle,start,get text(){return ['オフ','小','中','大'][level]},get song(){return tunes[desired].name},get active(){return active},get level(){return level}}
})();

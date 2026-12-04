'use strict';const {scene}=require('./motion_visual_cpu.cjs'),{readModule}=require('./input_cpu.cjs'),vm=require('node:vm'),assert=require('node:assert/strict');
for(const hero of ['inu','wanden','kuro'])for(const slot of ['combo','up','fwd','dash','hadou','dp']){
 const f=scene(hero,false,[]),{G,p}=f,heard=[];f.env.c.document.hidden=false;G.audio={sfx:(name,options)=>heard.push({name,options,tick:G.time.tick})};vm.runInContext(readModule('71_action_sound.js'),f.env.c);G.bus.on('swing',d=>G.actionSound.swing(d));
 if(slot!=='combo')f.motion(slot);f.key('KeyJ');f.step();f.key('KeyJ',false);for(let t=0;t<160;t++)f.step();
 const sounds=heard.filter(s=>s.name.startsWith('blade'));assert(sounds.length>=1,hero+'/'+slot+' audible blade without any target');assert(sounds.length<=4,'no repeated sound every active frame');assert.equal(G.published.trace(p).hits.length,0,'sound belongs to the stroke, not hit detection');
 const before=heard.length;G.paused=true;G.actionSound.swing({ent:p,kind:'slash',def:{}});assert.equal(heard.length,before);G.paused=false;
}
console.log('PASS18 real native sword actions without targets, including draw/dash states; one-shot blade sound, no hit required, silent while paused');

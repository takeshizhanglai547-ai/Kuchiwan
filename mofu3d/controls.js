const canvas=$('world');
function stickTo(x,z){
 const dx=x-stick.ox,dz=z-stick.oz,l=Math.max(joyRadius,hypot(dx,dz));
 stick.x=dx/l;stick.z=dz/l;remember()
 $('knob').style.transform='translate('+stick.x*joyRadius+'px,'+stick.z*joyRadius+'px)'
}
canvas.onpointerdown=e=>{
 if(skyway.playing){skyway.skip();return}
 if(paused)return;
 canvas.setPointerCapture(e.pointerId);
 if(e.clientX-canvas.getBoundingClientRect().left<canvas.clientWidth*.46&&stick.id===null){
  const el=$('joystick'),w=el.offsetWidth,b=el.getBoundingClientRect(),x=b.x+w*.5,z=b.y+w*.5,near=hypot(x-e.clientX,z-e.clientY)<w*.67;
  stick.id=e.pointerId;stick.ox=near?x:e.clientX;stick.oz=near?z:e.clientY;joyRadius=w*.285;
  const rect=canvas.getBoundingClientRect();
  stick.ox=clamp(stick.ox,rect.left+w/2,rect.right-w/2);stick.oz=clamp(stick.oz,rect.top+w/2,rect.bottom-w/2);
  el.style.left=stick.ox-w*.5-rect.left+'px';el.style.top=stick.oz-w*.5-rect.top+'px';stickTo(e.clientX,e.clientY)
 }else if(drag.id===null)Object.assign(drag,{id:e.pointerId,x:e.clientX,y:e.clientY})
};
canvas.onpointermove=e=>{
 if(paused)return;
 if(stick.id===e.pointerId)stickTo(e.clientX,e.clientY);
 if(drag.id===e.pointerId){
  autoFace=time+2.5;angle-=(e.clientX-drag.x)*.007;tilt=clamp(tilt-(e.clientY-drag.y)*.004,.05,.88);drag.x=e.clientX;drag.y=e.clientY;started=true
 }
};
canvas.onlostpointercapture=canvas.onpointerup=canvas.onpointercancel=e=>{
 if(stick.id===e.pointerId){stick.id=null;stickTo(stick.ox,stick.oz);$('joystick').style.top=$('joystick').style.left=''}
 if(drag.id===e.pointerId)drag.id=null
};
for(let [id] of spec){
 const b=$(id);
 b.onpointerdown=e=>{if(paused)return;e.preventDefault();b.setPointerCapture(e.pointerId);b.classList.add('down');if(id==='hit')held=true;start(id)};
 b.onlostpointercapture=b.onpointercancel=b.onpointerup=()=>{b.classList.remove('down');if(id==='dash')dashHeld=false;if(id==='hit')held=false}
}
const bindings={ShiftLeft:'dash',ShiftRight:'dash',KeyZ:'hit',KeyJ:'hit',Space:'jump',KeyI:'jump',KeyK:'roll',KeyX:'roll',KeyH:'special',KeyC:'special',KeyO:'ult',KeyV:'ult'};
addEventListener('keydown',e=>{
 if(e.metaKey||e.ctrlKey||e.altKey||e.repeat)return;
 const k=e.code;
 if(skyway.playing){skyway.skip();return}
 if(front.state!=='game'){front.key(k,e);return}
 if(k==='Escape'&&(won||down))return;
 if(k==='Escape'){if(paused)resume();else menu();return}
 if(paused){if(k==='Enter'&&mode==='talk')resume();if(k==='KeyM'&&mode==='map')resume();return}
 unlock();e.preventDefault();keys.add(k);remember();if(k==="KeyB")inventory();if(k==="KeyT")commands();if(k==="KeyP")party();
 if(k==='KeyM')mapPanel();
 let id=bindings[k];if(id){if(id==='hit')held=true;$(id).classList.add('down');start(id)}
});
addEventListener('keyup',e=>{keys.delete(e.code);remember();let id=bindings[e.code];if(id){if(id==='dash')dashHeld=false;if(id==='hit')held=false;$(id).classList.remove('down')}});

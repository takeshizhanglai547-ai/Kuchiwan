'use strict';
let last=performance.now(),slowFrames=0,quality=1;
const viewport={w:0,h:0};
function size(){
 const vv=window.visualViewport,root=$('playframe');
 const w=Math.max(1,Math.floor(vv?.width||innerWidth)),h=Math.max(1,Math.floor(vv?.height||innerHeight));
 root.style.left=(vv?.offsetLeft||0)+'px';root.style.top=(vv?.offsetTop||0)+'px';
 if(viewport.w===w&&viewport.h===h)return;
 if(viewport.w&&w!==viewport.w)clearInput();
 viewport.w=w;viewport.h=h;
 root.style.width=w+'px';root.style.height=h+'px';
 root.style.setProperty('--x1',w/100+'px');root.style.setProperty('--y1',h/100+'px');
 root.classList.toggle('portrait',w<h);
 root.classList.toggle('short',w>=h&&h<530);
 renderer.setPixelRatio(Math.min(devicePixelRatio||1,2,Math.sqrt(1700000/(w*h))*quality));
 renderer.setSize(w,h,false);cam.aspect=w/h;cam.fov=cam.aspect<1?60:49;
 cam.updateProjectionMatrix();front.layout();
 if(paused&&front.state==='game'){camera(0);renderer.render(scene,cam)}
}
addEventListener('resize',size);
addEventListener('orientationchange',()=>{size();setTimeout(size,250);setTimeout(size,600)});
window.visualViewport?.addEventListener('resize',size);
window.visualViewport?.addEventListener('scroll',size);
addEventListener('pageshow',size);addEventListener('blur',clearInput);
document.addEventListener('visibilitychange',()=>{clearInput();if(document.hidden&&started&&!paused&&!won&&!down&&front.state==='game')menu()});
function frame(dt){
 if(skyway.playing){skyway.animate(dt);return}
 const live=impact.advance(dt,simulate);
 if(started&&!down&&!won&&drag.id===null&&vector().v<.14&&!keys.has('KeyQ')&&!keys.has('KeyE')){
  const e=aim(14);
  if(e&&time>autoFace&&dist(e,p)>1.55)angle=turn(angle,PI/2-toward(p,e),clamp(live*1.5))
 }
 camera(live);skyway.update(live);impact.cameraKick();ui(dt);renderer.render(scene,cam);impact.draw(dt)
}
function loop(now){
 const dt=clamp((now-last)/1000,.001,.075);last=now;
 if(front.state!=='game')front.draw(dt);
 else if(!paused){
  frame(dt);
  if(started&&quality>.68){
   slowFrames=clamp(slowFrames+(dt>.039?1:-.4),0,90);
   if(slowFrames>=90){
    quality*=.8;slowFrames=0;
    renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.85,Math.sqrt(1650000/(viewport.w*viewport.h))*quality))
   }
  }
 }
 requestAnimationFrame(loop)
}
equip(data.hero);size();front.boot();$('loading').hidden=true;requestAnimationFrame(loop);

'use strict';
let last=performance.now(),slowFrames=0,quality=1;
function size(){
 clearInput();renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.85,Math.sqrt(1650000/(innerWidth*innerHeight))*quality));
 renderer.setSize(innerWidth,innerHeight,false);cam.aspect=innerWidth/innerHeight;cam.fov=cam.aspect<1?57:47;cam.updateProjectionMatrix()
}
addEventListener('resize',size);addEventListener('blur',clearInput);
document.addEventListener('visibilitychange',()=>{clearInput();if(document.hidden&&started&&!paused&&!won&&!down)menu()});
function frame(dt){
 time+=dt;
 if(hitStop>0)hitStop-=dt;
 else{
  for(let t=dt;t>.000001&&!paused;t-=1/60)simulate(Math.min(1/60,t));
  updateFX(dt)
 }
 if(started&&!down&&!won&&drag.id===null&&vector().v<.14&&!keys.has('KeyQ')&&!keys.has('KeyE')){
  const e=aim(14);
  if(e&&time>autoFace&&dist(e,p)>1.55){
   const desired=PI/2-toward(p,e);
   angle=turn(angle,desired,clamp(dt*2.2))
  }
 }
 camera(dt);ui(dt);renderer.render(scene,cam)
}
function loop(now){
 const dt=clamp((now-last)/1000,.001,.075);last=now;
 if(!paused){
  frame(dt);
  if(started&&quality>.68){
   slowFrames=clamp(slowFrames+(dt>.039?1:-.4),0,90);
   if(slowFrames>=90){
    quality*=.8;slowFrames=0;
    renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.85,Math.sqrt(1650000/(innerWidth*innerHeight))*quality))
   }
  }
 }
 requestAnimationFrame(loop)
}
equip(data.hero);size();beginWave();frame(.016);$('loading').hidden=true;requestAnimationFrame(loop);

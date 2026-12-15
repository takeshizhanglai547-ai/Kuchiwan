function pose(rig,x,y,z,dir,anim,dt,s=1,extra={}){
 rig.root.position.set(x,y,z);rig.root.rotation.y=dir;rig.root.scale.setScalar(s);
 rig.update({anim,animT:time*60,face:1,...extra},dt);
 if(rig.heroId==='inu'&&anim==='idle'){rig.n.armR.rotation.y-=1.07;rig.n.armR.rotation.x-=.25;}
 rig.n.yaw.rotation.y=0;rig.n.neck.rotation.y+=.22+.28*rig.st.aim;
}
const icon=(body,view=32)=>'<svg viewBox="0 0 '+view+' '+view+'" fill="currentColor" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">'+body+'</svg>';
const paw='<ellipse cx="5" cy="14" rx="3.3" ry="4.5" transform="rotate(-23 5 14)"/><ellipse cx="12" cy="7.5" rx="3.45" ry="4.75"/><ellipse cx="21" cy="7.5" rx="3.45" ry="4.75"/><ellipse cx="28" cy="14" rx="3.2" ry="4.5" transform="rotate(23 28 14)"/><path d="M6 24 Q16 4 27 24 Q30 32 19 29 Q16 28 12 29 Q1 32 6 24"/>';
const star='<path d="M14 3Q16 -1 18 3L22 10 30 12Q33 13 30 16L25 21 26 29Q26 32 23 30L16 27 9 30Q6 32 6 28L7 21 2 16Q-1 12 3 12L10 10Z"/>';
const goldIcon=icon('<g fill="#ffca27" stroke="#a85b1a" stroke-width="2">'+star+'</g><path fill="#fff7ae" d="M16 5 13 15 6 14 12 12Z"/><path stroke="#8e431d" stroke-width="2.5" d="M13 16v3M19 16v3"/>');
const heart=c=>icon('<path stroke="#973a36" stroke-width="2" fill="'+c+'" d="M16 29C11 26 1 18 1 10 1 1 12 0 16 7 21 0 31 1 31 10 31 18 21 26 16 29Z"/><path fill="none" stroke="#ffebe0" stroke-width="3" d="M6 12q0 -5 4 -5"/>');
const icons={
 dash:'<path d="M3 5h8l9 11-9 11H3l9-11z M16 5h7l9 11-9 11h-7l9-11z"/>',hit:paw,jump:'<path d="M1 16 16 2 31 16H22V26H10V16Z"/><rect x="10" y="28" width="12" height="3" rx="1"/>',
 roll:'<path d="M27 16a11 11 0 1 1-7-10" fill="none" stroke="white" stroke-width="4"/><path d="M30 1 30 13 18 11Z"/><circle cx="16" cy="16" r="4"/>',
 special:'<path d="M14 1 Q15 13 27 15 Q15 16 14 31 Q12 17 1 15 Q12 13 14 1M26 1 28 6 32 8 28 10 26 15 24 10 20 8 24 6Z"/>',
 ult:'<path d="M2 8 10 14 16 4 22 14 30 8 27 25H5Z"/><path stroke="white" stroke-width="3" d="M6 29H26"/><circle cx="2" cy="7" r="2"/><circle cx="16" cy="4" r="2"/><circle cx="30" cy="7" r="2"/>'
};
$('menu').innerHTML=icon('<path stroke="currentColor" stroke-width="4.5" d="M4 7h24M4 16h24M4 25h24"/>');
function soundUI(){$('sound').innerHTML=icon('<path d="M2 11H9L17 4V28L9 21H2Z"/><path fill="none" stroke="currentColor" stroke-width="3" d="'+(data.quiet?'M21 12l9 9m0-9-9 9':'M22 10q6 6 0 12M26 6q10 10 0 20')+'"/>')}
soundUI();$('star').innerHTML=goldIcon;$('purse').firstElementChild.innerHTML=goldIcon;
$('knob').innerHTML=icon(paw);
$('joystick').insertAdjacentHTML('afterbegin',icon([0,90,180,270].map(a=>'<path transform="rotate('+a+' 50 50)" fill="#fffde8" d="M43 15 50 6 57 15Z"/>').join(''),100));
const spec=[
 ['dash','ダッシュ',.66,2.02,.34,'#ffb65c','#f26928'],
 ['hit','こうげき',1,0,.13,'#ff8f9c','#f23c61'],
 ['jump','ジャンプ',.78,1.1,0,'#74dfff','#169df3'],
 ['roll','よける',.66,1.32,.9,'#78e9b3','#14b98c'],
 ['special','ひっさつ',.77,.22,1.29,'#ffdb52','#ff931c'],
 ['ult','おうぎ',.62,1.08,1.75,'#e298ff','#9c55eb']
];
for(const [id,label,s,x,y,a,b] of spec){
 const el=document.createElement('button');el.id=id;el.className='skill';el.style.cssText='--s:'+s+';--x:'+x+';--y:'+y+';--c:'+a+';--d:'+b;
 el.innerHTML=icon('<g fill="white">'+icons[id]+'</g>')+'<span>'+label+'</span><em></em>';$('buttons').append(el)
}
let audioCtx,noise;
function unlock(){
 if(!(window.AudioContext||window.webkitAudioContext))return;
 if(!audioCtx){audioCtx=new (window.AudioContext||window.webkitAudioContext)();noise=audioCtx.createBuffer(1,audioCtx.sampleRate*.7,audioCtx.sampleRate);
 const a=noise.getChannelData(0);for(let j=0;j<a.length;j++)a[j]=Math.random()*2-1}
 if(audioCtx.state==='suspended'||audioCtx.state==='interrupted')audioCtx.resume().catch(()=>{})
}
// Short filtered noise bursts for rustles, steps, splashes and impacts.
function sound(type){
 if(!audioCtx||data.quiet||audioCtx.state!=='running')return;
 const [from,to,d,v,q]=({swish:[3800,380,.22,.18,1],hit:[580,68,.16,.44,.6],pop:[620,2800,.13,.16,6],hop:[340,1530,.19,.13,4],step:[640,120,.064,.09,.6],wave:[390,3300,.5,.19,1],splash:[3400,920,.18,.085,.8]})[type];
 let src=audioCtx.createBufferSource(),filter=audioCtx.createBiquadFilter(),g=audioCtx.createGain(),t=audioCtx.currentTime;
 src.buffer=noise;filter.type='bandpass';filter.Q.value=q;filter.frequency.setValueAtTime(from,t);filter.frequency.exponentialRampToValueAtTime(to,t+d);
 g.gain.setValueAtTime(v,t);g.gain.exponentialRampToValueAtTime(.001,t+d);src.connect(filter).connect(g).connect(audioCtx.destination);src.start();src.stop(t+d)
}
function toast(msg,t=2){$('toast').textContent=msg;$('toast').style.opacity=1;infoTime=t}
function gem(x,z,y,c=0xffbc14,shape='star'){
 const root=group();mesh(root,shape,c,0,0,0,.276);mesh(root,shape,0xffec62,0,0,.05,.222);
 for(let i of [-1,1])mesh(root,'small',0x70331f,.052*i,0,.106,.016,.043,.014);
 root.position.set(x,y,z);return root
}
const particles=[],shots=[],swings=[];
function burst(x,y,z,c=0xffe039,n=12){
 for(let i=0;i<n;i++){
  let o=mesh(scene,i%3?'small':'spark',i%2?c:0xfffcc4,x,y,z,.1),a=rand(0,TAU),v=rand(.9,3);
  particles.push({o,vx:v*sin(a),vz:v*cos(a),vy:rand(1.5,4),life:rand(.35,.68)})
 }
}
function ripple(x,y,z,r,c,d=.36){
 let o=mesh(scene,'ring',c,x,y,z,.2);o.rotation.x=-PI/2;swings.push({o,r,d,t:0})
}
function arc(){
 const pivot=group();pivot.position.set(p.x,p.y+.69,p.z);pivot.rotation.y=p.dir;
 const g=new T.RingGeometry(.81,1,44,1,-1.28,2.56),mat=new T.MeshBasicMaterial({color:p.chain%2?0xfff9d3:0x98faff,transparent:true,side:T.DoubleSide,depthWrite:false});
 const o=new T.Mesh(g,mat);pivot.add(o);o.rotation.x=PI/2;pivot.rotateX([.25,-.26,-.89,.67,1.13][p.chain]||.2);
 swings.push({o,r:1.85,d:.23,t:0,pivot})
}
function updateFX(dt){
 for(let i=particles.length-1;i>=0;i--){
  const a=particles[i];a.life-=dt;a.vy-=10*dt;a.o.position.x+=a.vx*dt;a.o.position.z+=a.vz*dt;a.o.position.y+=a.vy*dt;a.o.scale.setScalar(Math.max(0,a.life*.24));a.o.rotation.y=angle;a.o.rotation.z+=dt*4;
  if(a.life<0){scene.remove(a.o);particles.splice(i,1)}
 }
 for(let i=swings.length-1;i>=0;i--){
  let a=swings[i],k=clamp((a.t+=dt)/a.d);a.o.scale.setScalar(a.r*(.4+.6*Math.sin(k*PI/2)));
  if(a.pivot){a.o.material.opacity=1-k*k;a.o.rotation.z=(k-.5)*1.6}else a.o.scale.z=.18;
  if(k>=1){scene.remove(a.pivot||a.o);if(a.pivot){a.o.geometry.dispose();a.o.material.dispose()}swings.splice(i,1)}
 }
}
const keys=new Set(),stick={id:null,x:0,z:0},drag={id:null};
let held=false,stepTime=0,boost=0,joyRadius=1;
function clearInput(){
 keys.clear();directions.length=0;lastDir='';dashHeld=false;dashGrace=0;queued=null;stick.id=drag.id=null;stick.x=stick.z=0;held=false;p.queue=0;
 $('knob').style.transform='';$('joystick').style.left=$('joystick').style.top='';document.querySelectorAll('.down').forEach(e=>e.classList.remove('down'))
}
function vector(){
 let x=stick.x+Number(keys.has('KeyD')||keys.has('ArrowRight'))-Number(keys.has('KeyA')||keys.has('ArrowLeft'));
 let z=stick.z+Number(keys.has('KeyS')||keys.has('ArrowDown'))-Number(keys.has('KeyW')||keys.has('ArrowUp')),l=hypot(x,z);
 return {dir:heading(x*cos(angle)+z*sin(angle),-x*sin(angle)+z*cos(angle)),v:clamp(l)}
}
// Direction is the rotation that carries the rig's local +X axis to the travel vector.
function heading(dx,dz){return atan2(-dz,dx)}
function toward(a,b){return heading(b.x-a.x,b.z-a.z)}
function turn(a,b,k){return a+atan2(sin(b-a),cos(b-a))*k}
function project(el,x,y,z,show){
 const v=new V(x,y,z).project(cam);
 el.hidden=!show||v.z>1||v.z<0||abs(v.x)>1||abs(v.y)>1;
 if(!el.hidden){el.style.left=(v.x+1)*50+'%';el.style.top=(1-v.y)*50+'%'}
}
function btn(txt,id,main=false){return '<button class="'+(main?'primary':'')+'" data-id="'+id+'">'+txt+'</button>'}
function panel(id,html,actions={},close=true){
 clearInput();paused=true;mode=id;$('shade').hidden=false;
 $('panel').innerHTML=(close?'<button aria-label="とじる" class="back" data-id="back">×</button>':'')+html;
 $('panel').scrollTop=0;
 $('panel').querySelectorAll('button').forEach(b=>b.onclick=actions[b.dataset.id]||resume)
}
function resume(){paused=false;mode='';$('shade').hidden=true;clearInput();last=performance.now()}

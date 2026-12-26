'use strict';
const front=(()=>{
 const lobby=new T.Scene(),view=new T.OrthographicCamera(-6,6,4,-4,.1,100);
 lobby.add(new T.HemisphereLight(0xfffbfb,0xffe7dc,1.65));
 for(let [x,y,z,c,n] of [[-4,6,4,0xfff1d9,2.2],[4,4,-6,0xd8f7ff,1.4]]){
  const light=new T.DirectionalLight(c,n);light.position.set(x,y,z);lobby.add(light)
 }
 const skyBackdrop=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
  depthWrite:false,depthTest:false,
  vertexShader:'varying vec2 v; void main(){ v=uv;gl_Position=vec4(position.xy,0.,1.); }',
  fragmentShader:`varying vec2 v;
  void main(){
   vec3 c=mix(vec3(1.,.972,.785),vec3(.30,.788,1.),smoothstep(.33,1.03,v.y));
   float r=atan(v.y-.48,v.x-.5);
   c+=vec3(.059,.042,.013)*smoothstep(.2,.83,sin(23.*r));
   gl_FragColor=vec4(c,1.);
  }`
 }));skyBackdrop.renderOrder=-100;skyBackdrop.frustumCulled=false;lobby.add(skyBackdrop);
 const cast=heroes.map(id=>{const rig=G.heroes.build(id);lobby.add(rig.root);return rig});
 const shadows=cast.map(()=>{const m=new T.Mesh(shadeGeo,shadeMat);lobby.add(m);return m});
 const land=group(lobby),horizon=group(lobby),sparkles=[],clouds=[];
 function builder(parent,fn){
  const b=G.look.builder();
  function add(k,c,x,y,z,w,h=w,d=w,a=0){b.add(shapes[k],c,[x,y,z],[0,0,a],[w,h,d])}
  fn(add);
  const m=b.mesh({outline:false});parent.add(m)
 }
 let seed=711;
 const rnd=()=>((seed=seed*16807%2147483647)/2147483647);
 builder(land,add=>{
  add('pole',0xd8864b,0,-.72,0,4.71,1.08,3.72);
  add('pole',0xffce66,0,-.32,0,4.94,.37,3.93);
  add('pole',0x87d448,0,-.15,0,5.05,.29,4.07);
  add('s',0xb7df59,0,-.194,0,5.04,.194,4.07);
  add('s',0xffdf8e,0,-.076,0,3.82,.082,2.43);
  for(let j=0;j<75;j++){
   let a=j*TAU/75,x=cos(a)*5,z=sin(a)*3.97;
   add('s',[0x65ca58,0x92d856,0x48bd79][j%3],x,-.21,z,.34,.3,.36);
   add('s',0xffd669,x*.954,-.71,z*.95,.094)
  }
  for(let j=0;j<87;j++){
   const a=rnd()*TAU,r=.77+rnd()*.197,x=cos(a)*5*r,z=sin(a)*4*r,g=.74+rnd()*.38;
   if(z>0&&Math.abs(x)<1.07)continue;
   const c=[0xfffbeb,0xff648e,0xff943a,0xffda36,0xfff7cf][j%5];
   add('pole',0x56b361,x,.128*g,z,.023,.26*g,.023);
   add('s',0x4aba67,x+.061,.096,z,.113,.04,.04,.45);
   for(let k=0;k<5;k++){
    const t=k*TAU/5;add('small',c,x+sin(t)*.082*g,.28*g+cos(t)*.076*g,z,.074*g,.08*g,.064*g)
   }
   add('small',0xffae28,x,.281*g,z+.044,.066*g)
  }
 });
 builder(horizon,add=>{
  for(let i=-13;i<=13;i++){
   const s=.94+rnd()*1.27;
   add('s',[0x77dac2,0x89dfcb,0x90d7ed,0x60c5bc][(i+13)%4],i*1.91,-2.5,-6,2.82,s*1.72,1.95);
  }
  for(let i=-12;i<=12;i++){
   const s=.76+rnd()*.86;
   add('s',i%2?0x91d75c:0x60c991,i*1.4,-2.21,-4.5,1.74,s*1.89,1.94);
   if(abs(i)<3)continue;
   add('pole',0xb97045,i*1.3,-.53,-3.5,.094,1.52,.094);
   for(let j=-1;j<=1;j++)add('s',i%3?0x55cc85:0xffa4bd,i*1.3+j*.38,.13+.22*(1-abs(j)),-3.5,.6,.71,.67)
  }
  for(let s of [-1,1]){
   for(let i of [-1,0,1]){
    const x=5.65*s+i*.75,h=i===0?2.35:1.62;
    add('pole',0xffefd0,x,h/2-.18,-3,.41,h,.41);
    add('cone',i===0?0xff7290:0x6e95ef,x,h+.31,-3,.59,1.28,.59);
    add('s',0xffc745,x,h+.976,-3,.102);
    add('s',0x668da1,x,h-.6,-2.6,.112,.21,.063);
    if(!i){add('pole',0xffb03c,x,h+1.27,-3,.028,.68,.028);add('cone',0xff586f,x+.32,h+1.469,-3,.171,.61,.06,-PI/2)}
   }
  }
 });
 for(let i=0;i<10;i++){
  const o=group(lobby);
  builder(o,add=>{
   for(let k=-2;k<=2;k++)add('s',0xfffdf0,k*.66,.59*(1-abs(k)/2),0,.91,1.05-.235*abs(k),1)
  });
  o.userData.size=.35+rnd()*.37;
  clouds.push({o,x:rnd(),y:.1+rnd()*.51})
 }
 for(let i=0;i<36;i++){
  const o=mesh(lobby,i%6?'spark':'star',i%3?0xfffdda:0xffc825,0,0,0,1);
  sparkles.push({o,x:rnd(),y:rnd(),size:rnd()*.009+.005})
 }
 const logo=$('emblem');
 const layers=(s,x,y,size,fill,stroke,w)=>[ [stroke,w+13,7],['#fffef2',w+7,0],[stroke,w,0],[fill,0,0]].map(([c,b,dy])=>
  '<text text-anchor="middle" x="'+x+'" y="'+(y+dy)+'" font-size="'+size+'" font-weight="1000" stroke-linejoin="round" fill="'+c+'" stroke="'+c+'" stroke-width="'+b+'">'+s+'</text>').join('');
 logo.innerHTML='<svg viewBox="0 0 700 260" role="img"><defs><linearGradient id="lemon" x2="0%" y2="100%"><stop stop-color="#fff474"/><stop offset="1" stop-color="#ffac2a"/></linearGradient></defs>'+
 '<g transform="rotate(-3 350 118)">'+layers('もふもふ',350,68,64,'#fffbe1','#684232',8)+
 layers('イッヌ',322,190,139,'url(#lemon)','#753a26',13)+
 '<g transform="rotate(10 576 136)">'+layers('3D',578,161,68,'#7cf0f0','#244f70',8)+'</g>'+
 '<g transform="translate(84 84) rotate(-17) scale(1.86)" fill="#ff9459" stroke="#fff8df" stroke-width="2">'+paw+'</g>'+
 '<g transform="translate(495 12) rotate(18) scale(1.45)" fill="#ffcc35" stroke="white" stroke-width="2">'+star+'</g></g>'+
 '<path d="M102 199L193 212 192 254 97 243 122 223ZM598 199L507 212 508 254 603 243 578 223Z" fill="#cb3d57" stroke="#843737" stroke-width="4"/>'+
 '<rect x="142" y="198" width="416" height="58" rx="20" fill="#f95368" stroke="#833e34" stroke-width="5"/><rect x="153" y="206" width="394" height="41" rx="14" fill="none" stroke="#ffd094" stroke-dasharray="5 6" stroke-width="2"/>'+
 '<text x="350" y="239" fill="#fffde3" font-weight="1000" text-anchor="middle" font-size="29" letter-spacing="1.2">ワンワン王国と空あるく城</text></svg>';
 let state='title',selected=data.hero,returning=false,elapsed=0,changed=0,scale=1,span=10,width=12,offset=0,base=0;
 const profile=['#ffbb40','#63bcec','#c692ff','#ff9666','#4bc0b0'];
 function layout(){
  const {w,h}=viewport,portrait=w<h,selecting=state==='pick';
  if(!w||!h)return;
  width=selecting?(portrait?4.64:Math.max(8.3,w/h*4.13)):Math.max(8.35,w/h*5.59);
  span=width*h/w;
  const tx=selecting&&!portrait?.259:.5,ty=selecting?(portrait?.414:.705):.667;
  offset=width*(.5-tx);base=span*(ty-.5);
  scale=selecting?Math.min(width*(portrait?.23:.108),span*(portrait?.182:.321)):Math.min(width*.119,span*.147);
  view.left=-width/2;view.right=width/2;view.top=span/2;view.bottom=-span/2;
  view.position.set(offset,base+5.03,24);view.lookAt(offset,base,0);view.updateProjectionMatrix();
  const g=selecting?scale*.422:scale;
  land.scale.set(g,g,g);
  horizon.position.set(offset,base-span*.181-1.23,-4);
  horizon.scale.setScalar(Math.min(span*.154,width*.07));
  for(let c of clouds){c.o.scale.setScalar(c.o.userData.size*Math.min(1,width/9));c.o.position.set(offset+(c.x-.5)*width*1.27,base+span*(.49-c.y)-2.41,-12)}
 }
 function display(next){
  state=next;clearInput();paused=next!=='game';$('shade').hidden=true;
  $('foyer').hidden=next==='game';$('splash').hidden=next!=='title';$('selectHero').hidden=next!=='pick';
  $('hitArt').hidden=next!=='game';$('hud').hidden=next!=='game';$('musicBtn').textContent='BGM　'+music.text;
  $('foyer').classList.toggle('picking',next==='pick');
  layout()
 }
 function title(){
  if(wave>0){location.reload();return}
  display('title');music.set('lobby');
  $('playBtn').textContent=data.kills||data.cleared||checkpoint()?'つづきから あそぶ':'ぼうけんを はじめる';
  $('titleHint').textContent='第 '+(stage+1)+' ステージ　'+region.name;
 }
 function select(i){
  selected=(i+heroes.length)%heroes.length;changed=elapsed;
  const [job,desc,hp,attack,speed,interval,skill]=roles[selected];
  $('heroName').textContent=names[selected];$('className').textContent=job;
  $('trait').textContent=desc;$('skillName').textContent='★ ひっさつ　'+skill;
  $('pickCard').style.setProperty('--hero',profile[selected]);
  $('abilities').innerHTML=[['体力',hp,165],['攻撃',attack,23],['速さ',speed.toFixed(1),6.4]].map(([s,n,m])=>'<div><b>'+s+'</b><span>'+n+'</span><i><em style="width:'+Math.round(n/m*100)+'%"></em></i></div>').join('');
  Array.from($('portraits').children).forEach((b,j)=>b.setAttribute('aria-pressed',j===selected?'true':'false'));
 }
 function choose(back=false){
  returning=back;display('pick');select(data.hero);
  $('launch').textContent=back?'この子に こうたい':'この子で 出発！';
  music.set('lobby')
 }
 function battle(change=true){
  if(change){equip(selected);save()}
  display('game');mode='';last=performance.now();
  if(!wave){beginWave();p.dir=PI/2;skyway.arrive()}
  music.set(boss&&!boss.dead?'boss':'battle');frame(.001)
 }
 function back(){if(returning)battle(false);else title()}
 function draw(dt){
  elapsed+=dt;
  const single=state==='pick';
  const placement=[ [0,.73,1.22],[-1.41,-.02,1],[1.42,-.06,1.05],[2.82,-.79,.89],[-2.8,-.75,.99] ];
  for(let i=0;i<heroes.length;i++){
   const rig=cast[i],shade=shadows[i];
   rig.root.visible=shade.visible=!single||selected===i;
   if(!rig.root.visible)continue;
   const [x,z,size]=single?[0,0,i===3?.88:1]:placement[i],s=scale*size;
   const phase=elapsed+2.1*i,just=single&&elapsed-changed<.77;
   const anim=just?'pose':!single&&i===0&&elapsed%6<1.1?'cheer':'idle';
   pose(rig,x*scale,.03,z*scale,-1.53-.11*x+.12*sin(phase*1.6),anim,dt,s,{animT:(just?elapsed-changed:phase)*60});
   shade.position.set(x*scale,.024,z*scale);shade.scale.setScalar(s*.65)
  }
  for(let c of clouds)c.o.position.x=offset+(c.x-.5)*width*1.27+.46*sin(elapsed*.3+c.x*12);
  for(let a of sparkles){
   const k=elapsed*1.63+a.x*31;
   a.o.position.set(offset+(a.x-.5)*width,base+span*(a.y-.29)+.16*sin(k),-2.6);
   a.o.scale.setScalar((.84+.47*sin(k*1.77))*Math.min(width,span)*a.size*1.42);
   a.o.rotation.z=.28*sin(k)
  }
  renderer.render(lobby,view)
 }
 function key(k,e){
  if(e.target?.tagName==='BUTTON'&&['Space','Enter'].includes(k))return;
  if(['Enter','Space'].includes(k)){e.preventDefault();if(state==='title')choose();else battle()}
  else if(state==='pick'){
   if(k==='ArrowLeft'||k==='KeyA')select(selected-1);
   if(k==='ArrowRight'||k==='KeyD')select(selected+1);
   if(k==='Escape')back()
  }
 }
 for(let j=0;j<heroes.length;j++){
  const b=document.createElement('button');
  b.innerHTML='<img alt="" src="'+faces[j]+'">';b.setAttribute('aria-label',names[j]);
  b.onclick=()=>select(j);$('portraits').append(b)
 }
 $('musicBtn').onclick=()=>{music.cycle();$('musicBtn').textContent='BGM　'+music.text};
 $('playBtn').onclick=()=>choose();$('homeBtn').onclick=back;$('launch').onclick=()=>battle();
 $('prev').onclick=()=>select(selected-1);$('next').onclick=()=>select(selected+1);
 function boot(){
  let skip=false;
  try{skip=sessionStorage.getItem('mofu.start')==='1';sessionStorage.removeItem('mofu.start')}catch{}
  if(skip||tour)battle(false);else title()
 }
 return {title,boot,choose,key,layout,draw,get state(){return state},get selected(){return selected}}
})();

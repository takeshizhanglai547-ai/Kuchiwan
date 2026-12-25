// Timed checkpoint beams and spotlights. Scanners summon once per checkpoint.
(function(){
'use strict';
const G=window.G,T=window.THREE,stage=G.stage,load=stage.load,unload=stage.unload,tick=stage.tick;
let root,age=0;
const devices=[],assets=[];
function clear(){
 root?.removeFromParent();root=null;age=0;
 for(const a of assets)a.dispose();
 assets.length=devices.length=0;
}
function mesh(parent,geo,color,x,y,z,alpha=1){
 const m=new T.MeshBasicMaterial({color,transparent:alpha<1,opacity:alpha,depthWrite:alpha===1});
 const o=new T.Mesh(geo,m);assets.push(geo,m);parent.add(o);o.position.set(x,y,z);return o;
}
function install(st){
 root=new T.Group();root.name='watchtower-security';G.scene.add(root);
 const steel='#35405a',gold='#ffc760';
 for(const [i,w] of st.waves.entries()){
  const x=w.at+1,base=G.terrain?.heightAt(x)||0;
  const group=new T.Group();root.add(group);group.position.set(x,base,0);
  const box=(a,b,c,col,px,py,pz)=>mesh(group,new T.BoxGeometry(a,b,c),col,px,py,pz);
  // Rails at the rear of the lane, with paired amber lamps.
  for(let j=-7;j<=7;j++)box(.095,3.75,.11,steel,j,1.8,-3.1);
  for(const y of [.35,3.5])box(14.6,.14,.18,steel,0,y,-3.1);
  for(const j of [-7,7])box(.32,.22,.32,gold,j,3.75,-3.1);
  box(.14,4.5,.18,steel,0,2.25,-2.85);
  box(.14,.14,3,steel,0,4.46,-1.4);
  const lens=box(.84,.49,.6,'#dddcd8',0,4.18,0);
  const lamp=box(.44,.18,.42,gold,0,3.91,0);
  const cone=mesh(group,new T.ConeGeometry(1.22,4,24,1,true),gold,0,2,0,.21);
  const pool=mesh(group,new T.CircleGeometry(1.22,32),gold,0,.045,0,.48);pool.rotation.x=-Math.PI/2;
  const dx=i%2?3.5:-3.5;
  for(const z of [-2.56,2.22]){
   box(.32,.82,.28,steel,dx,.41,z);box(.23,.16,.33,gold,dx,.52,z);
  }
  const beam=box(.074,.084,4.86,'#fff2e1',dx,.52,-.17);
  const glow=mesh(group,new T.BoxGeometry(.26,.24,4.86),'#ff214a',dx,.52,-.17,.6);
  devices.push({x,laser:x+dx,base,beam,glow,cone,lamp,lens,pool,lock:new WeakMap(),cool:new WeakMap(),offset:i*53,alarm:false});
 }
}
function step(){
 if(!root||stage.done||G.paused||G.story?.blocked)return;
 age++;
 for(const d of devices){
  const t=age+d.offset,phase=t%150;
  d.live=phase>=48&&phase<126;
  d.beam.visible=d.live;d.glow.visible=d.live||phase<48&&phase%12<7;
  d.glow.material.opacity=d.live?.66:.27;
  const z=Math.sin(t*.031)*1.32-.13;
  d.pool.position.z=z;d.cone.position.z=z/2;
  d.cone.rotation.x=d.lens.rotation.x=-Math.atan2(z,4);d.cone.scale.y=Math.hypot(4,z)/4;
  let alert=false;
  for(const p of G.coop?.enabled?G.coop.players:[G.player]){
   if(!p||p.dead||p.removed)continue;
   if(d.live&&Math.abs(p.x-d.laser)<.36&&p.y<d.base+.69&&p.y+p.height>d.base+.36&&age>=(d.cool.get(p)||0)){
    if(G.combat.damage(p,Math.max(38,Math.round(p.maxHp*.29)),{kind:'fire',power:2,dir:-p.face,unblockable:true,terrain:true,up:.26})){
     d.cool.set(p,age+70);G.fx?.burst?.('shock',p.x,p.y+.48,p.z,{scale:1.5,color:'#ff4936'});
    }
   }
   if(d.alarm)continue;
   const seen=Math.hypot(p.x-d.x,p.z-z)<1.22&&p.y<d.base+3.8;
   const count=seen?(d.lock.get(p)||0)+1:0;d.lock.set(p,count);
   if(count)alert=true;
   if(count>=24){
    d.alarm=true;G.ui?.banner?.('見つかった！','獄卒と監視員が来る！',90);
    for(const side of [-1,1])G.foes.spawn(side<0?'jailGuard':'jailWatch',d.x+side*3,side,{entrance:'ready',face:-side});
   }
  }
  d.cone.visible=d.pool.visible=!d.alarm;
  for(const o of [d.cone,d.pool,d.lamp])o.material.color.set(d.alarm?'#536382':alert?'#ff4737':'#ffda58');
 }
}
stage.load=function(...args){clear();const v=load.apply(this,args);if(this.info?.lap===10&&!G._arena)install(this.info);return v;};
stage.unload=function(){clear();return unload.apply(this,arguments);};
stage.tick=function(){const v=tick.apply(this,arguments);step();return v;};
G.security={devices,step};
})();
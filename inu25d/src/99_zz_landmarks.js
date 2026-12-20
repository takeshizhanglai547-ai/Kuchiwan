// Each passage specifies its mechanism, travel pattern and safe side.
// 0 rolling wheel, 1 falling boulder, 2 fire vent, 3 frost, 4 lightning,
// 5 whirlwind, 6 sliding saw, 7 rising thorn bed.
(function(){'use strict';
const G=window.G,T=window.THREE,pi=Math.PI;
const rows=`
麦畑の荷車 0 0
鐘楼の落石 1 1
夜花の旋風 5 3
瑠璃の結晶 3 4
甲板の回転刃 6 5
雪崩の氷柱 3 6
魔城の火口 2 2
陣地の逆茂木 7 5
鬼門の業火 2 0
バラのいばら 7 3
巣から落ちる琥珀 1 4
糸巻きの刃 6 2
巣穴の岩玉 0 6
女王の羽風 5 4
漏電アンテナ 4 1
彗星の氷尾 3 0
炉心の熱波 2 6
衛星放電 4 5
天空の神罰 4 0
潮の渦 5 1
冥河の氷牙 3 2
天守の火薬庫 2 5
瓦の雨 1 0
戦車の車輪 0 4
陣旗の落雷 4 6
川霧のつむじ風 5 0
石垣崩し 1 2
吹雪の結晶 3 1
槍ぶすま 7 2
海風の大渦 5 5
城門の丸のこ 6 3
桜島の噴煙 2 4
廃車の車軸 0 2
切断機 6 6
架線の放電 4 3
溶鉄の噴出口 2 1
暴走ローター 6 0
貝殻の針山 7 1
南風の試練 5 2
星砂の電光 4 4
珊瑚の牙 7 6
月の氷壁 3 5
桜紋の回転刃 6 1
樽の大行進 0 5
崩れる断崖 1 6
赤珊瑚の電流 4 2
鱗の針床 7 4
翼の竜巻 5 6
落下する巨大胞子 1 5
殻の暴走 0 3
双子の霜柱 3 3
桃の大玉 0 1
足柄の大岩 1 3
竜宮の煮え潮 2 3
伸びる竹の子 7 0
花吹雪の渦 5 7`.trim().split('\n').map(line=>{const [name,k,v]=line.split(' ');return {name,k:+k,v:+v};});
const tint=['#da864b','#8f7562','#ff6328','#72d5ff','#bc91ff','#58dbc2','#a0b9cf','#8bb451'];
const paths=[[-1],[1],[0],[-1,1],[1,-1],[-1,0,1],[1,0,-1],[0,1,-1]];
const owned=[],live=[];let root,tick=0;
function own(o){owned.push(o);return o;}
for(const r of G.platforms.profiles){
 const spec=rows[r.index],route=r.landforms.filter(l=>l.topB-l.topA>3).sort((a,b)=>(b.topB-b.topA)-(a.topB-a.topA))[0];
 if(!route||!spec)continue;
 const {v,k,name}=spec,span=route.topB-route.topA;
 const traps=r.landmarks=[];
 // Build raised, walkable refuges on one side of each mechanism.
 paths[v].forEach((lane,i,lanes)=>{
  const z=lane*1.14-.16,ideal=route.topA+span*(i+1)/(lanes.length+1);
  const blocks=route.platforms.filter(q=>['gate','rock','loft','refuge'].includes(q.role));
  function locate(origin,width,depth,side){
   let best=origin,score=Infinity;
   for(let x=route.topA+width/2;x<=route.topB-width/2;x+=.18){
    const penalty=blocks.reduce((n,q)=>n+(Math.abs(side-q.z)<(depth+q.d)/2?Math.max(0,(width+q.w)/2-Math.abs(q.x-x)):0),0);
    const cost=Math.abs(origin-x)+penalty*100+traps.reduce((n,t)=>n+Math.max(0,1.45-Math.abs(x-t.x))*8,0);
    if(cost<score){score=cost;best=x;}
   }
   return best;
  }
  const x=locate(ideal,k===0?2.95:1.28,k===0||k===6?5:1.25,z);
  const p={id:'refuge-'+r.index+'-'+i,x:x-.45,z:lane>0?-1.56:1.12,w:1.2+.13*(k%4),d:.95,y:route.height+.51+.08*(k%3),tier:4,kind:'terraces',solid:true,landform:route.id,role:'refuge'};
  p.x=locate(p.x,p.w,p.d,p.z);
  p.baseY=p.y;
  if(!route.platforms.some(q=>(q.role==='gate'||q.role==='rock'||q.role==='loft')&&Math.abs(p.x-q.x)<(q.w+p.w)/2&&Math.abs(p.z-q.z)<(q.d+p.d)/2)){route.platforms.push(p);r.platforms.push(p);}
  traps.push({...spec,x,z,y:route.height,offset:i*39,period:148+v*6+k*2});
 });
 G.stages[r.index].hints.push({at:route.a-1.4,name:'チャム',text:name+'に注意！ 金色の輪が赤くなったら、横にかわすか高い足場へ！'});
 G.stages[r.index].hints.sort((a,b)=>a.at-b.at);
}
function clear(){root?.removeFromParent();root=null;for(const o of owned)o.dispose();owned.length=live.length=0;}
function load(){
 clear();tick=0;const traps=G.platforms.current?.landmarks;if(!traps||G._arena)return;
 root=new T.Group();G.scene.add(root);
 const stone=own(new T.IcosahedronGeometry(.58,1)),ring=own(new T.TorusGeometry(.76,.045,6,36)),spike=own(new T.ConeGeometry(.19,1.12,6)),wheel=own(new T.TorusGeometry(.45,.12,7,24));
 for(const t of traps){
  const group=new T.Group();root.add(group);group.name=t.name;
  const mat=own(new T.MeshStandardMaterial({color:tint[t.k],roughness:.38,metalness:.28,emissive:tint[t.k],emissiveIntensity:.22}));
  const warn=own(new T.MeshBasicMaterial({color:0xffcc66,transparent:true,opacity:.86}));
  const mark=new T.Mesh(ring,warn);mark.rotation.x=-pi/2;root.add(mark);
  function part(g,x,y,z,angle=0){const m=new T.Mesh(g,mat);m.position.set(x,y,z);m.rotation.z=angle;group.add(m);}
  if(t.k===1)part(stone,0,0,0);
  if(t.k===0||t.k===6){part(wheel,0,0,0);for(let j=0;j<8;j++){const a=pi*j/4;part(spike,.35*Math.sin(a),.35*Math.cos(a),0,-a);group.children.at(-1).scale.set(.7,t.k===6?.68:.35,.7);}}
  if(t.k===7)for(let i=-2;i<=2;i++)part(spike,i*.26,.5,(i%2)*.22,i*.14);
  live.push({...t,group,mark,warn,hits:new Set()});
 }
}
function step(){
 if(!root||G.paused||G.story?.blocked||G.hitStop>0||G.game.cutinT>0||G.scenes.play?.cleared)return;
 tick++;
 for(const t of live){
  const {x,y,k,group,mark,period}=t,u=(tick+t.offset)%period,travel=k===6||k===0;
  const z=travel?-.2+1.54*Math.sin((tick+t.offset)*2*pi/period):t.z;
  const X=x+(k===0?1.2*Math.cos((tick+t.offset)*2*pi/period):0);
  const hot=u>=72&&u<108;
  mark.position.set(X,y+.058,z);t.warn.color.set(hot?0xff4525:0xffcc62);t.warn.opacity=u<24?.24:hot?.98:.7+.27*Math.sin(u*.26);
  mark.scale.setScalar(hot?1.06:.78+.25*Math.min(1,u/72));
  group.visible=hot||travel||k===1&&u>=42&&u<72;
  group.position.set(X,y+.56+(k===1?Math.max(0,72-u)*.15:0),z);
  if(k===7){group.position.y=y;group.scale.y=Math.max(.04,Math.min(1,(u-70)/5,(109-u)/5));}
  if(travel){group.rotation.z=-tick*.14;group.scale.setScalar(hot?1:.46);}
  if(!hot){t.hits.clear();continue;}
  if(u===72&&k>=2&&k<=5&&Math.abs(G.player.x-x)<14)G.elementalFx?.emit(['fire','ice','lightning','tornado'][k-2],x,y,z,{height:2.4,radius:.79,life:36,y});
  for(const p of G.coop?.enabled?G.coop.players:[G.player]){
   if(!p||p.dead||t.hits.has(p)||Math.abs(p.x-X)>.72||Math.abs(p.z-z)>.79||p.y>y+.46||p.y<y-.3)continue;
   if(G.combat.damage(p,8,{kind:['blunt','blunt','fire','ice','thunder','wind','slash','blunt'][k],power:1,dir:-p.face,terrain:true,up:0})){
    t.hits.add(p);G.bus.emit('terrainHit',{ent:p,kind:t.name,id:t.offset});
   }
  }
 }
}
const start=G.stage.load,end=G.stage.unload,update=G.stage.tick;
G.stage.load=function(...args){const result=start.apply(this,args);load();return result;};
G.stage.unload=function(){clear();return end.call(this);};
G.stage.tick=function(...args){const result=update.apply(this,args);step();return result;};
G.bus.on('scene',e=>{if(e.name!=='play')clear();});
G.landmarks={rows,live,step,clear};
})();

// Full-depth banks make the height changes real at every lane. Raised routes
// then split or weave between visible rocks: depth is a route choice, not a way
// to walk through/under a staircase. All changes stay outside combat arenas.
(function(){'use strict';const G=window.G,T=window.THREE,owned=[];let current=null,root=null;const min=G.cfg.ZMIN,max=G.cfg.ZMAX,mid=(min+max)/2,depth=max-min+1.4;
const palettes={10:['#8799af','#434e69','#ffb65e'],1:['#b9cba0','#b6ac91','#ebd7ac'],2:['#a4c69d','#8e9e7d','#e8c8d3'],3:['#b6c3cf','#7b8d9e','#bfe2e4'],4:['#b2d5c9','#8aacae','#e9dfbe'],5:['#c8c6a1','#a48f7d','#e7d2b1'],6:['#a4b9b4','#6e818c','#dbb78c'],7:['#d8c6a1','#b2a38a','#f0d9b0'],8:['#b8c6a6','#a49ca7','#e4c3d0'],9:['#b8c990','#ad745b','#ffe0ad']};
for(const r of G.platforms.profiles){const routes=[];r.hills=[];
 for(const c of r.crossings||[])for(const p of c.platforms)if(p.solid){p.z=mid;p.d=depth;}
 for(const [j,h]of r.legacyHills.entries()){
  if((r.crossings||[]).some(c=>c.a>h.a&&c.b<h.b))continue;
  const span=h.b-h.a;if(span<4)continue;const id='landform-'+r.index+'-'+j,ps=[];
  const put=(suffix,x,z,w,d,y,role='bank')=>{const p={id:id+'-'+suffix,x,z,w,d,y,baseY:y,tier:Math.max(1,Math.round(y/.65)),kind:'terraces',solid:true,lift:false,landform:id,role};ps.push(p);return p;};
  const route={id,a:h.a,b:h.b,kind:['switchback','split-deck','rock-garden'][(r.index+j)%3],platforms:ps,gates:[],height:.65,logger:h.logger};routes.push(route);
  if(span<9){put('step',(h.a+h.b)/2,mid,Math.max(.8,span*.38),depth,.65);}
  else{const levels=span>=14?3:2,height=levels*.65;route.height=height;
   for(let i=0;i<levels;i++){put('up'+i,h.a+.8+i*1.5,mid,1.55,depth,.65*(i+1));put('down'+i,h.b-.8-i*1.5,mid,1.55,depth,.65*(i+1));}
   const a=h.a+.8+(levels-1)*1.5+.6,b=h.b-.8-(levels-1)*1.5-.6,w=b-a;route.topA=a;route.topB=b;put('top',(a+b)/2,mid,w+.1,depth,height);
   function gate(x,z){const gap=1.6;route.gates.push({x,z,width:gap});for(const [k,lo,hi]of [[0,min-.7,z-gap/2],[1,z+gap/2,max+.7]])if(hi-lo>.12)put('gate'+route.gates.length+'-'+k,x,(lo+hi)/2,.65,hi-lo,height+1.05,'gate');}
   if(w>3.4){if(route.kind==='switchback'){gate(a+w*.25,-.95);gate(a+w*.75,.70);}else if(route.kind==='split-deck'){gate(a+w*.50,.85);put('loft',a+w*.53,-1.55,Math.min(4.2,w*.75),1.10,height+.85,'loft');}else{for(let k=0;k<3;k++)put('rock'+k,a+w*(k+1)/4,k%2?-.8:.8,.85,1.7,height+.70+(k%2)*.16,'rock');}}
   for(const h of r.features)if(h.x>route.a&&h.x<route.b){h.x=(a+b)/2;h.z=.65;}
  }
  r.platforms=r.platforms.filter(p=>p.x<h.a||p.x>h.b).concat(ps);r.hazards=r.hazards.filter(p=>p.x<h.a||p.x>h.b);
  for(const p of G.stages[r.index].props)if(p.x>h.a&&p.x<h.b)p.x=p.x<(h.a+h.b)/2?h.a-.6:h.b+.6;
 }
 r.landforms=routes;r.platforms.sort((a,b)=>a.x-b.x);
 const first=routes[0];if(first)G.stages[r.index].hints.push({at:Math.max(1,first.a-1.8),name:'チャム',text:'段差は奥や手前からも通り抜けられないにゃ。ジャンプで上がって、岩の間は奥・手前に進路を選ぼう！ 高い寄り道にはコインもあるよ。'});
}
function own(o){owned.push(o);return o;}
function mesh(g,m,name){const o=new T.Mesh(own(g),m);o.name=name;o.castShadow=o.receiveShadow=true;root.add(o);return o;}
function clear(){root?.removeFromParent();for(const o of new Set(owned))o.dispose?.();owned.length=0;root=current=null;}
function load(){clear();current=G.platforms.current;if(!current||!G.terrain.active||G._arena)return;root=new T.Group();root.name='winding-raised-adventure-routes';G.scene.add(root);const b=G.look.builder(),g=G.look.geo,pal=palettes[current.lap],positions=[],uv=[],colors=[],idx=[];
 const box=(color,x,y,z,w,h,d,rot)=>b.add(g.rbox(w,h,d,.09,3),color,[x,y,z],rot),orb=(color,x,y,z,s)=>b.add(g.sphere(1,9,6),color,[x,y,z],null,s);
 for(const route of current.landforms){for(const p of route.platforms){p.visual=root;
   if(p.role==='gate'||p.role==='rock'){box(pal[1],p.x,p.y-.48,p.z,p.w,.96,p.d);for(let j=0;j<Math.ceil(p.d/.4);j++){const z=p.z-p.d/2+(j+.5)*p.d/Math.ceil(p.d/.4);orb(pal[0],p.x,p.y-.04,z,[p.w*.58,.12,.25]);if(j%2===0)orb(pal[2],p.x+.05,p.y+.09,z,[.085,.055,.09]);}continue;}
   box(pal[1],p.x,p.y/2-.04,p.z,p.w,p.y-.08,p.d);
   const count=Math.min(18,Math.ceil(p.w/.7));for(const side of [-1,1])for(let j=0;j<count;j++){const x=p.x-p.w/2+(j+.5)*p.w/count,z=p.z+side*p.d/2;orb(j%3?pal[1]:pal[2],x,p.y*.45,z,[p.w/count*.53,p.y*.48,.16]);orb(pal[0],x,p.y-.065,z,[p.w/count*.53,.14,.21]);if(j%4===0){orb('#8aa583',x,p.y+.07,z,[.06,.14,.05]);orb(pal[2],x,p.y+.22,z,[.10,.035,.10]);}}
   const at=positions.length/3;positions.push(p.x-p.w/2,p.y+.008,p.z-p.d/2,p.x-p.w/2,p.y+.008,p.z+p.d/2,p.x+p.w/2,p.y+.008,p.z-p.d/2,p.x+p.w/2,p.y+.008,p.z+p.d/2);idx.push(at,at+1,at+2,at+2,at+1,at+3);for(let i=0;i<4;i++){const x=positions[(at+i)*3],z=positions[(at+i)*3+2];uv.push(x/8,(max+.7-z)/depth);colors.push(1,1,1);}
  }
  // A winding gravel line and paw signs make the useful depth changes readable.
  if(route.topA){const a=route.topA,end=route.topB,h=route.height;for(let i=0;i<28;i++){const x=a+(end-a)*(i+.5)/28,z=route.kind==='switchback'?-Math.sin((i+.5)/28*Math.PI*2)*.8:route.kind==='split-deck'?.65:Math.sin((i+.5)/28*Math.PI*2)*.65;box(pal[2],x,h+.018,z,(end-a)/28+.025,.025,.70,[0,Math.cos(i/28*Math.PI*2)*.10,0]);}
   for(const gate of route.gates){box(pal[1],gate.x-.5,h+.35,gate.z,.07,.70,.07);box(pal[2],gate.x-.5,h+.72,gate.z,.42,.26,.06);for(const s of [-1,1])orb('#fff0ce',gate.x-.5+s*.09,h+.77,gate.z+.04,[.05,.035,.015]);orb('#fff0ce',gate.x-.5,h+.67,gate.z+.04,[.085,.055,.018]);}
  }
  const loft=route.platforms.find(p=>p.role==='loft');if(loft)for(let i=0;i<4;i++)G.pickups?.spawn?.('coin',loft.x+(i-1.5)*.42,loft.z,{burst:false,y:loft.y+.35});
  if(route.logger&&route.topB&&G.foes.types.hillLogger){const e=G.foes.spawn('hillLogger',route.topB-.6,-.65,{entrance:'ready'});e.ignoreForClear=true;e.entered=true;e.state='idle';e.cool=45;e._hill={a:route.a,b:route.b};G.terrain.sentinels.push(e);}
 }
 mesh(b.build(),own(G.look.vmat({instance:true,rough:.92})),'sculpted-route-banks-and-wayfinding');
 const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));geo.setIndex(idx);geo.computeVertexNormals();const map=G.stage.paintGround?own(G.stage.paintGround()):null;if(map)map.wrapS=T.RepeatWrapping;mesh(geo,own(new T.MeshStandardMaterial({map,vertexColors:true,color:G.stage.info?.theme?.beltTint||'#ffffff',roughness:.94})),'painted-full-depth-terraces');
}
const stageLoad=G.stage.load,unload=G.stage.unload;G.stage.load=function(...args){clear();const out=stageLoad.apply(this,args);load();return out;};G.stage.unload=function(){clear();return unload.call(this);};G.bus.on('scene',e=>{if(e.name!=='play')clear();});
G.adventurePaths={load,clear,get current(){return current;},debug:()=>({root,owned})};
})();

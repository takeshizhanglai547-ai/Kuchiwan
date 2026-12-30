// Climb to an upper bridge, jump its broken span and collect a high-route reward.
// The gorge is a real cut in the ground. Falling costs HP, never a life, and
// restores only the falling player from above; P2 and the world keep running.
(function(){'use strict';const G=window.G,T=window.THREE,PI=Math.PI,owned=[],cuts=[],recovering=new Set(),falling=new Set();let current=null,root=null;
const ease=v=>{v=G.U.clamp(v,0,1);return v*v*(3-2*v);};
const themes={10:['#63748e','#a6b7ca','#3e4860','#78bcd4'],1:['#d2c3a3','#aabf91','#9b8165','#8bbfc4'],2:['#c2b891','#a4c49b','#887b61','#9bc6b3'],3:['#8c9eae','#d5e0dc','#62788c','#83b9d4'],4:['#ded8c8','#b4d8cf','#91b6ba','#7dc5d1'],5:['#b3947e','#d7c29c','#785a59','#9ebfc1'],6:['#899c9e','#b7c4bd','#596e7b','#d8b292'],7:['#cfb58b','#ebd6a8','#9d8064','#8dd0c7'],8:['#c1b5af','#e4c5d4','#8b7e8b','#a8c9bd'],9:['#cc8767','#f6dc9b','#884936','#77c1ba']};
for(const r of G.platforms.profiles){
 const h=r.legacyHills.find(h=>h.b-h.a>=16.6);if(!h)continue;
 const center=(h.a+h.b)/2,width=3.8+(r.index%3)*.25,a=center-width/2,b=center+width/2,z=r.index%2?-.25:.10;
 const c={id:'crossing-'+r.index,a,b,z,z0:G.cfg.ZMIN-.65,z1:G.cfg.ZMAX+.65,y:2.46,bottom:-3.6,gap:1.05+(r.index%3)*.12,lap:r.lap,kind:['rope','arch','lift'][r.index%3],platforms:[]};
 const put=(id,x,y,w,tier,solid=false)=>c.platforms.push({id:c.id+'-'+id,x,z,w,d:solid?2.35:c.kind==='rope'?1.45:c.kind==='arch'?2.10:1.85,y,baseY:y,tier,solid,lift:false,kind:'bridges',crossing:c.id});
 for(let i=0;i<3;i++)put('up'+i,a-5.0+i*1.8,.82*(i+1),1.70,i+1,true);
 const left=a-.55,right=center-c.gap/2,far=center+c.gap/2,end=b+.55;
 put('near',(left+right)/2,c.y,right-left,3);put('far',(far+end)/2,c.y,end-far,3);
 for(let i=0;i<3;i++)put('down'+i,b+1.4+i*1.8,.82*(3-i),1.70,3-i,true);
 if(c.kind==='lift'){put('ferry',center,2.06,.78,2);c.platforms.at(-1).lift=true;}
 r.platforms=r.platforms.filter(p=>p.x<h.a||p.x>h.b).concat(c.platforms).sort((a,b)=>a.x-b.x);
 r.features=r.features.filter(p=>p.x<h.a||p.x>h.b);r.hazards=r.hazards.filter(p=>p.x<h.a||p.x>h.b);r.crossings=[c];
 const stage=G.stages[r.index];for(const prop of stage.props)if(prop.x>h.a&&prop.x<h.b)prop.x=prop.x<center?a-6.7:b+6.7;
 for(const hint of stage.hints)if(hint.text.includes('低い道も安全'))hint.text='高い道へジャンプにゃ！ 足元を見ながら、橋の向こうへ進もう。';
 stage.hints.push({at:a-8,name:'チャム',text:c.kind==='lift'?'動く足場が上がるのを待つか、ジャンプで渡ろう！ 落ちても岸へ戻れるにゃ。':c.kind==='rope'?'細い吊り橋は足元に注意にゃ。切れ目はジャンプ！ 落ちても少しのダメージで岸へ戻れるよ。':'石橋の切れ目はジャンプにゃ！ 落ちても少しのダメージで岸へ戻れるよ。向こうのごほうびを目指そう！'});
}
function pitAt(x,z){return current?.crossings?.find(c=>x>c.a&&x<c.b&&z>c.z0&&z<c.z1)||null;}
function groundAt(x,z,floor=0){return pitAt(x,z)?.bottom??floor;}
function own(o){owned.push(o);return o;}
function mesh(g,m,parent=root){const o=new T.Mesh(own(g),m);o.castShadow=o.receiveShadow=true;parent.add(o);return o;}
// Rebuild the original rectangular ground grid at exact gorge boundaries. The
// surviving vertices retain interpolated terrain colour and paint coordinates.
function cutGround(o,holes){if(!o?.geometry?.index)return;const original=o.geometry,p=original.attributes.position,uv=original.attributes.uv,col=original.attributes.color;
 const xs=[...new Set(Array.from({length:p.count},(_,i)=>p.getX(i)))].sort((a,b)=>a-b),zs=[...new Set(Array.from({length:p.count},(_,i)=>p.getZ(i)))].sort((a,b)=>a-b),nx=xs.length,nz=zs.length;if(nx*nz!==p.count)return;
 const xx=[...new Set([...xs,...holes.flatMap(c=>[c.a,c.b]).filter(x=>x>xs[0]&&x<xs.at(-1))])].sort((a,b)=>a-b),zz=[...new Set([...zs,...holes.flatMap(c=>[c.z0,c.z1]).filter(z=>z>zs[0]&&z<zs.at(-1))])].sort((a,b)=>a-b);
 const pos=[],tex=[],colors=[],idx=[],locate=(list,v)=>{let i=0;while(i<list.length-2&&list[i+1]<v)i++;return[i,(v-list[i])/(list[i+1]-list[i])];};
 for(const z of zz)for(const x of xx){const [i,u]=locate(xs,x),[j,v]=locate(zs,z),ids=[j*nx+i,j*nx+i+1,(j+1)*nx+i,(j+1)*nx+i+1],weights=[(1-u)*(1-v),u*(1-v),(1-u)*v,u*v];
  const mix=(attr,k)=>ids.reduce((sum,id,n)=>sum+weights[n]*attr.array[id*attr.itemSize+k],0);pos.push(x,mix(p,1),z);tex.push(uv?mix(uv,0):0,uv?mix(uv,1):0);colors.push(col?mix(col,0):1,col?mix(col,1):1,col?mix(col,2):1);
 }
 for(let j=0;j<zz.length-1;j++)for(let i=0;i<xx.length-1;i++){const x=(xx[i]+xx[i+1])/2,z=(zz[j]+zz[j+1])/2;if(holes.some(c=>x>c.a&&x<c.b&&z>c.z0&&z<c.z1))continue;const a=j*xx.length+i,b=a+1,d=a+xx.length+1,c=a+xx.length;idx.push(a,c,b,b,c,d);}
 const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));geo.setAttribute('uv',new T.Float32BufferAttribute(tex,2));geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));geo.setIndex(idx);geo.computeVertexNormals();geo.computeBoundingSphere();o.geometry=geo;cuts.push({o,original,geo});
}
function art(c){const palette=themes[c.lap],b=G.look.builder(),g=G.look.geo,metal=c.lap===3||c.lap===6,flora=c.lap===2||c.lap===8;
 const box=(color,x,y,z,w,h,d,rot)=>b.add(g.rbox(w,h,d,.045,2),color,[x,y,z],rot),orb=(color,x,y,z,s)=>b.add(g.sphere(1,10,7),color,[x,y,z],null,s);
 // Layered cut banks, a recessed bed and irregular stones belong to the same landscape.
 for(const x of [c.a-.08,c.b+.08]){box(palette[0],x,-1.8,0,.18,3.6,c.z1-c.z0);for(let row=0;row<6;row++)for(let j=0;j<8;j++)box(row%2?palette[0]:palette[2],x+(x<c.a?-.02:.02),-.24-row*.52,c.z0+(j+.5)*(c.z1-c.z0)/8,.23,.38,(c.z1-c.z0)/8*.88);}
 for(const z of [c.z0-.05,c.z1+.05])box(palette[2],(c.a+c.b)/2,-1.85,z,c.b-c.a,.0+3.7,.14);
 const water=mesh(new T.PlaneGeometry(c.b-c.a-.1,c.z1-c.z0-.1),own(new T.MeshStandardMaterial({color:palette[3],roughness:.30,metalness:metal?.28:0,transparent:true,opacity:.82,emissive:palette[3],emissiveIntensity:.08})));water.rotation.x=-PI/2;water.position.set((c.a+c.b)/2,c.bottom+.10,0);water.name='crossing-deep-bed';
 for(const p of c.platforms){p.visual=root;if(p.lift)continue;
  if(p.solid){box(palette[0],p.x,p.y/2,p.z,p.w,p.y,p.d);for(let row=0;row<Math.floor(p.y/.28);row++)for(let j=0;j<4;j++)box(palette[row%2?0:2],p.x+(j-1.5)*p.w*.24+(row%2?.05:0),.13+row*.28,p.z+p.d*.5+.02,p.w*.22,.21,.07);box(palette[1],p.x,p.y-.045,p.z,p.w+.06,.09,p.d+.06);}
  else{const count=Math.ceil(p.w/.24);for(let j=0;j<count;j++)box(j%3?palette[0]:palette[1],p.x-p.w/2+(j+.5)*p.w/count,p.y-.08,p.z,p.w/count-.024,.16,p.d);for(const side of [-1,1]){box(palette[2],p.x,p.y-.23,p.z+side*p.d*.39,p.w,.14,.12);
    const count=Math.ceil(p.w/.6);for(let j=0;j<=count;j++){const x=p.x-p.w/2+j*p.w/count;box(palette[2],x,p.y+.36,p.z+side*p.d*.47,.07,.90,.07);orb(palette[1],x,p.y+.84,p.z+side*p.d*.47,[.055,.055,.055]);}
    for(let j=0;j<12;j++){const u=(j+.5)/12,x=p.x-p.w/2+u*p.w,y=p.y+.64-Math.sin(u*PI)*.16;box(metal?'#a9d7d6':palette[2],x,y,p.z+side*p.d*.47,p.w/12+.02,.045,.045,[0,0,-Math.cos(u*PI)*.15]);}
    if(c.kind==='arch')for(let j=0;j<12;j++){const u=(j+.5)/12,x=p.x-p.w/2+u*p.w;box(palette[0],x,p.y-.45-Math.sin(u*PI)*.42,p.z+side*p.d*.39,p.w/12+.03,.17,.16,[0,0,-Math.cos(u*PI)*.32]);}
   }
  }
 }
 // Broken ends are visible, but not disguised as an intact bridge surface.
 const mid=(c.a+c.b)/2;for(const side of [-1,1])for(let i=0;i<3;i++)box(palette[2],mid+side*(c.gap/2-.045),c.y-.13,c.z+(i-1)*.47,.17,.16,.30,[0,0,side*.28]);
 for(const x of [c.a-6.2,c.b+6.2]){box(palette[2],x,.43,c.z+1.48,.08,.86,.08);box(palette[1],x,.89,c.z+1.48,.90,.46,.10);for(const s of [-1,1])orb('#f5e6c3',x+s*.18,.96,c.z+1.55,[.11,.07,.022]);orb('#f5e6c3',x,.80,c.z+1.55,[.16,.10,.022]);}
 for(const x of [c.a-.22,c.b+.22])for(const side of [-1,1])for(let j=0;j<4;j++){const z=side*(1.45+j*.34);orb(palette[j%2?0:1],x+.08*Math.sin(j*3),.08,z,[.18,.11,.18]);if(flora){orb('#8baf94',x,.20,z,[.08,.20,.06]);orb(c.lap===8?'#e7bdd1':'#e8d3a5',x,.40,z,[.11,.045,.10]);}}
 const o=mesh(b.build(),own(G.look.vmat({instance:true,rough:.86})));o.name='crafted-bridge-and-gorge';G.look.outline(o,.012,'#6c6861');
 const ferry=c.platforms.find(p=>p.lift);if(ferry){const group=new T.Group(),b=G.look.builder();root.add(group);group.name='crossing-moving-ferry';group.position.set(ferry.x,0,ferry.z);
  b.add(g.rbox(ferry.w,.16,ferry.d,.06,2),palette[1],[0,ferry.y-.08,0]);for(const side of [-1,1]){b.add(g.cylinder(.035,.035,2.1,8),palette[2],[0,ferry.y-1.1,side*ferry.d*.42]);b.add(g.sphere(.07,10,7),'#f2d99e',[0,ferry.y+.06,side*ferry.d*.42]);}b.add(g.rbox(.28,.02,.28,.03,2),'#a6d9ca',[0,ferry.y+.012,0],[0,PI/4,0]);const m=mesh(b.build(),own(G.look.vmat({instance:true,rough:.75})),group);G.look.outline(m,.012,'#6c6861');ferry.visual=group;ferry.artY=ferry.y;
 }
 // A short coin trail above the far span rewards the actual crossing.
 for(let i=0;i<5;i++)G.pickups?.spawn?.('coin',mid+c.gap/2+.30+i*.24,c.z,{burst:false,y:c.y+.40});
 G.pickups?.spawn?.('bone',c.b+1.4,c.z,{burst:false,y:c.y+.35});
}
function clear(){for(const q of cuts.splice(0)){if(q.o.geometry===q.geo)q.o.geometry=q.original;q.geo.dispose();}root?.removeFromParent();for(const q of new Set(owned))q.dispose?.();owned.length=0;root=current=null;for(const p of recovering)delete p._fallRecovery;for(const p of falling)delete p._crossingFall;recovering.clear();falling.clear();}
function load(){clear();if(!G.terrain.active||G._arena)return;current=G.platforms.current;if(!current?.crossings?.length)return;root=new T.Group();root.name='meaningful-bridge-crossings';G.scene.add(root);const env=G.stage.env?.root;cutGround(env?.getObjectByName('belt'),current.crossings);cutGround(env?.getObjectByName('surround'),current.crossings);for(const c of current.crossings)art(c);}
function freeGrip(p,n){const r=n.player;if(r.grabbedByEnemy?.owner)G.published.releaseEnemyHold(p,r.grabbedByEnemy.owner);const victim=r.grabEnemy||r._kuroCarry?.enemy||r._kuroThrow?.enemy;if(victim){victim.grabbedBy=0;victim.controlled=false;victim.state='walk';if(victim.target){victim.target.grabbedBy=0;victim.target.publishedReactive=false;victim.target.state='idle';}}r.grabEnemy=null;r._kuroCarry=null;r._kuroThrow=null;}
function startRecovery(p,ctx,c){const n=ctx.ref,r=n.player;if(p._fallRecovery||p.dead)return;
 freeGrip(p,n);const requested=Math.min(12,Math.max(6,Math.round(r.maxHp*.07))),damage=G.scenes.play?.cleared||G.trio?.protected?.(p)?0:Math.max(0,Math.min(requested,r.hp-1));
 r.hp=Math.max(1,r.hp-damage);p.hp=r.hp;if(damage){ctx.trace.hurt.push({tick:n.clock,damage,terrain:'fall'});G.bus.emit('hurt',{ent:p,dmg:damage,terrain:true});}
 const near=p.x<(c.a+c.b)/2,target=c.platforms.find(q=>q.id===c.id+(near?'-up2':'-down0'));
 r.atk=null;r.charge=0;r.comboStep=0;r.vx=r.vz=0;r.djUsed=false;r.jDown=r.jDrop=r.jHammer=false;r.state='jump';r.invuln=p.inv=Math.max(100,r.invuln||0);G.combat.cancel(p);G.published.resetInput(p);
 p._fallRecovery={t:0,x:target.x,z:target.z,y:target.y,platform:target.id,damage};recovering.add(p);p.hurtPresentation=null;
 G.bus.emit('terrainFall',{ent:p,damage,crossing:c.id,target:{x:target.x,y:target.y,z:target.z}});G.bus.emit('controlHint',{text:damage?'落下 −'+damage+'！ ふわっと岸へ復帰します。':'ふわっと岸へ復帰！ 残機は減りません。'});
 G.fx?.burst?.('sparkle',target.x,target.y+.3,target.z,{color:'#fff1b9',count:7,scale:1});
}
function recover(p,ctx){const s=p._fallRecovery,r=ctx.ref.player;if(!s)return;const t=++s.t,u=G.U.clamp((t-8)/40,0,1),y=s.y+(1-ease(u))*2.8;
 r.x=s.x*60;p.z=s.z;r.z=(y-ctx.floor)*60;r.vz=0;r.vx=0;r.state='jump';r.atk=null;r.invuln=p.inv=Math.max(90,r.invuln||0);ctx.surfaceFloor=s.y;ctx.surfaceAdjusted=true;p.supportSurface=null;p.onGround=false;
 if(t>=48){r.z=(s.y-ctx.floor)*60;r.state='land';r.landT=r.landMax=9;r.djUsed=false;p.supportSurface=s.platform;delete p._fallRecovery;recovering.delete(p);G.published.resetInput(p);G.bus.emit('land',{ent:p,hard:false});}
}
const native=G.platforms.native;G.platforms.native=function(p,ctx,old){native.call(this,p,ctx,old);if(!current||ctx.referenceMovement)return;
 if(!p._fallRecovery){const r=ctx.ref.player,c=pitAt(r.x/60,p.z),y=ctx.floor+r.z/60;
  if(c&&!p.supportSurface&&r.vz<=0&&y<c.y-.08&&!p._crossingFall){p._crossingFall={c,threshold:Math.max(-1.05,old.y-1.15)};falling.add(p);}
  const f=p._crossingFall;if(f&&p.supportSurface){delete p._crossingFall;falling.delete(p);}
  else if(f&&y<f.threshold){startRecovery(p,ctx,f.c);delete p._crossingFall;falling.delete(p);}
 }
 if(p._fallRecovery)recover(p,ctx);
};
const read=G.commandInputs.read;G.commandInputs.read=function(p,ctx){if(!p._fallRecovery)return read.call(this,p,ctx);ctx.ref.clearInput();return{left:false,right:false,up:false,down:false,attack:false,grab:false,dodge:false,pressed:{attack:false,grab:false,jump:false,dodge:false},cards:[],taps:[],downs:[],rotation:-999};};
const phys=G.phys;G.phys=function(e,bounds){phys.call(this,e,bounds);if(current&&e.team===1&&!e.dead&&e.y< -1.05){const c=pitAt(e.x,e.z);if(c){e.x=e.px=e.x<(c.a+c.b)/2?c.a-1.4:c.b+1.4;e.z=e.pz=c.z;e.y=e.py=c.y;e.vx=e.vy=e.vz=0;e.onGround=true;}}};
const jump=G.terrain.shouldJump;G.terrain.shouldJump=function(p){return jump(p)||!!current&&current.crossings.some(c=>{const edge=p.face>0?c.a:c.b,d=(edge-p.x)*p.face,mid=(c.a+c.b)/2;return d>0&&d<1.6||p.y>c.y-.1&&Math.abs(p.x-mid)<c.gap/2+1.0;});};
const stageLoad=G.stage.load,unload=G.stage.unload;G.stage.load=function(...a){clear();const out=stageLoad.apply(this,a);load();return out;};G.stage.unload=function(){clear();return unload.call(this);};
G.bus.on('scene',d=>{if(d.name!=='play')clear();});G.crossings={groundAt,pitAt,load,clear,get current(){return current;},get recovering(){return recovering;},debug:()=>({root,cuts,owned})};
})();

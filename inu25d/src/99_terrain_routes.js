// Real raised ground and jumpable hazards between the existing combat arenas.
(function(){'use strict';const G=window.G,T=window.THREE,F=G.foes,H=F.h,PI=Math.PI,profiles=[],logs=[],sentinels=[],collected=new Set();let current=null,root=null,clock=0,owned=[],logArt=null,groundMap=null,shoulderMap=null;const damageTimes=new WeakMap();
const palettes={10:['#71859a','#424c6b'],1:['#b0bd7b','#a29474'],2:['#a6c687','#768f67'],3:['#b0b2cc','#787b9d'],4:['#a0cfc8','#739eac'],5:['#c6b78e','#958876'],6:['#9caeb0','#6f7c86'],7:['#e4cf9d','#b9a580'],8:['#a6c7a9','#8c9d8f'],9:['#a6c49b','#96775b']};
const textures=new Map();function trailTexture(lap){if(textures.has(lap))return textures.get(lap);const canvas=document.createElement('canvas');canvas.width=512;canvas.height=256;const c=canvas.getContext('2d'),p=palettes[lap];c.fillStyle=p[0];c.fillRect(0,0,512,256);c.fillStyle=lap===3?'#c1bed4':lap===6?'#a4b6b4':lap===4?'#c4dbcf':lap===7?'#e9d8b2':'#e3d5ae';c.beginPath();c.moveTo(0,48);for(let x=0;x<=512;x+=16)c.lineTo(x,48+Math.sin(x*.055)*7);c.lineTo(512,208);for(let x=512;x>=0;x-=16)c.lineTo(x,208+Math.sin(x*.049)*6);c.closePath();c.fill();for(let i=0;i<130;i++){const x=(i*83.37)%512,y=(i*47.13)%256;c.fillStyle=i%3===0?'#fff8df66':p[1]+'55';c.beginPath();c.ellipse(x,y,2+i%3,1.2,Math.sin(i),0,PI*2);c.fill();}if(lap===6||lap===3){c.strokeStyle=lap===6?'#637b7b66':'#b6e7ed66';c.lineWidth=2;for(let x=0;x<512;x+=64){c.beginPath();c.moveTo(x,0);c.lineTo(x,256);c.stroke();}}const map=new T.CanvasTexture(canvas);map.wrapS=T.RepeatWrapping;map.colorSpace=T.SRGBColorSpace;map.anisotropy=2;textures.set(lap,map);return map;}
function buildProfile(d,index){if(d.athleticRoute)return d.athleticRoute;const events=[...d.waves.map(w=>({ref:w,old:w.at,width:w.width||16})),...[d.mid,d.boss].filter(Boolean).map(b=>({ref:b,old:b.at,width:b.width||20}))].sort((a,b)=>a.old-b.old);const points=[{old:0,x:0},...events.map((e,i)=>({old:e.old,x:e.old+i*18}))];
 function map(x){let a=points[0];for(let i=1;i<points.length;i++){const b=points[i];if(x<=b.old)return a.x+(x-a.old)/(b.old-a.old)*(b.x-a.x);a=b;}return a.x+x-a.old;}
 const originalLength=d.length;for(const e of events){const at=map(e.old);if(Number.isFinite(e.ref.x))e.ref.x=map(e.ref.x);e.ref.at=at;e.x=at;}for(const p of d.props)p.x=map(p.x);for(const h of d.hints)h.at=map(h.at);d.length=map(d.length);
 const hills=[],hazards=[];for(let i=0;i<events.length;i++){const a=i?events[i-1].x+Math.max(12.5,events[i-1].width*.65):3,b=events[i].x-8.2;if(b-a<4.5)continue;const hill={id:'hill-'+index+'-'+i,a:a+.2,b:b-.2,height:i?1.2+(index%3)*.28:.8,peak:.35+(index%2)*.10,logger:i>0&&(i+index)%2===0};hill.topA=hill.a+(hill.b-hill.a)*hill.peak;hill.topB=hill.topA+.8;hills.push(hill);
  if(i>0||index%2===0){const x=hill.a+(hill.b-hill.a)*.78,kind=(index+i)%4===0?'lava':'spikes';hazards.push({id:'hazard-'+index+'-'+i,kind,x,width:kind==='lava'?1.9:1.55,z:0,zr:3.0,hill});d.hints.push({at:Math.max(1,hill.a-2),name:'チャム',text:hill.logger?'坂の上から丸太が来るにゃ。転がる道を見て、ジャンプか横によけよう！':kind==='lava'?'あつあつの地面だにゃ！ 手前でジャンプして、向こうへ渡ろう。':'トゲの手前でジャンプにゃ。着地する場所も、よく見てね！'});}}
 const p={index,lap:d.lap||1,length:d.length,originalLength,events:events.map(e=>({at:e.x,width:e.width})),hills,hazards};d.athleticRoute=p;return p;
}
G.stages.forEach((d,i)=>profiles.push(buildProfile(d,i)));if(G.stage.env)G.stage.env.idx=-1;
function heightAt(x,z=0){return baseAt(x,z)+(G.craters?.offset(x,z)||0);}
function baseAt(x,z=0){if(!current)return 0;let y=0;for(const h of current.hills){if(x<h.a||x>h.b)continue;const v=x<h.topA?(x-h.a)/(h.topA-h.a):x<=h.topB?1:(h.b-x)/(h.b-h.topB);y=Math.max(y,h.height*Math.max(0,v));}return y*G.U.clamp(1-Math.max(0,G.cfg.ZMIN-z,z-G.cfg.ZMAX)/2,0,1);}
function mat(color,options={}){const m=new T.MeshStandardMaterial({color,roughness:.9,...options});owned.push(m);return m;}
function mesh(geo,m,parent=root){owned.push(geo);const o=new T.Mesh(geo,m);o.receiveShadow=true;o.castShadow=true;parent.add(o);return o;}
function instances(geo,m,positions,parent=root){const o=new T.InstancedMesh(geo,m,positions.length),d=new T.Object3D();owned.push(o,geo);positions.forEach((p,i)=>{d.position.fromArray(p);d.updateMatrix();o.setMatrixAt(i,d.matrix);});o.instanceMatrix.needsUpdate=true;o.castShadow=o.receiveShadow=true;parent.add(o);return o;}
function hillMesh(h){
 const position=[],uv=[],idx=[],col=[],xs=Array.from({length:41},(_,i)=>G.U.lerp(h.a,h.b,i/40)).concat([h.topA,h.topB]).sort((a,b)=>a-b),zs=[G.cfg.ZMIN-.6,G.cfg.ZMIN,G.cfg.ZMAX,G.cfg.ZMAX+.8],row=zs.length,z0=G.cfg.ZMIN-.6,z1=G.cfg.ZMAX+.8;
 for(const x of xs)for(let j=0;j<row;j++){const z=zs[j],y=heightAt(x,z),v=.94+.035*Math.sin(x*1.7+z*2);position.push(x,y+.012,z);uv.push(x/8,(z1-z)/(z1-z0));col.push(v,v,v);}
 for(let i=0;i<xs.length-1;i++)for(let j=0;j<row-1;j++){const a=i*row+j;idx.push(a,a+row,a+1,a+1,a+row,a+row+1);}const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(position,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setAttribute('color',new T.Float32BufferAttribute(col,3));geo.setIndex(idx);geo.computeVertexNormals();
 if(!groundMap){groundMap=G.stage.paintGround?G.stage.paintGround():trailTexture(current.lap);if(G.stage.paintGround)owned.push(groundMap);}
 const def=G.stages[current.index],top=mesh(geo,mat(def.theme.beltTint||'#ffffff',{map:groundMap,vertexColors:true,side:T.DoubleSide}));top.name='continuous-painted-slope';top.castShadow=false;
 // The shoulders use the *surrounding* terrain paint and identical world UVs.
 // Feather the outside of the sculpted bank; a belt-texture rectangle is never
 // stretched over the meadow, ruins or snow beside the real walking strip.
 if(!shoulderMap&&G.stage.paintGround){shoulderMap=G.stage.paintGround('surround');owned.push(shoulderMap);}
 const sp=[],su=[],sc=[],si=[],sz=[G.cfg.ZMIN-3,G.cfg.ZMIN-1.4,G.cfg.ZMIN-.6,G.cfg.ZMAX+.8,G.cfg.ZMAX+1.4,G.cfg.ZMAX+3];
 for(const x of xs)for(let j=0;j<sz.length;j++){const z=sz[j],y=heightAt(x,z),v=.99,alpha=j===0||j===5?0:1;sp.push(x,y+.009,z);su.push(x/4,-z/4);sc.push(v,v,v,alpha);}
 for(let i=0;i<xs.length-1;i++)for(const j of [0,1,3,4]){const a=i*6+j;si.push(a,a+6,a+1,a+1,a+6,a+7);}
 const sg=new T.BufferGeometry();sg.setAttribute('position',new T.Float32BufferAttribute(sp,3));sg.setAttribute('uv',new T.Float32BufferAttribute(su,2));sg.setAttribute('color',new T.Float32BufferAttribute(sc,4));sg.setIndex(si);sg.computeVertexNormals();const shoulders=mesh(sg,mat(def.theme.sideTint||'#ffffff',{map:shoulderMap||groundMap,vertexColors:true,transparent:true,depthWrite:false,side:T.DoubleSide}));shoulders.name='feathered-landscape-bank';shoulders.castShadow=false;

 // Merged planting and stone retaining edges, never separate floating planks.
 const b=G.look.builder(),q=G.sceneryCraft?.geometry(),stone=G.look.geo.rbox(.39,.26,.35,.075,2),grass=G.look.geo.sphere(1,7,5),flower=G.look.geo.sphere(1,6,4),pal=palettes[current.lap],metal=current.lap===3||current.lap===6;
 for(let i=0;i<Math.ceil((h.b-h.a)*2.2);i++){const x=G.U.lerp(h.a,h.b,(i+.5)/Math.ceil((h.b-h.a)*2.2));for(const side of [-1,1]){const z=side<0?G.cfg.ZMIN-.85:G.cfg.ZMAX+.85,y=heightAt(x,z);if(i%2===0)b.add(stone,metal?'#8b9eaf':i%3?'#b9b5a1':'#dbceb2',[x,y+.075,z],[0,Math.sin(i)*.23,.08*Math.sin(i)],[1,.8+Math.sin(i)*.15,1]);
 if(!metal){for(let k=0;k<3;k++)b.add(grass,pal[0],[x+(k-1)*.09,y+.14,z+side*.30],[0,0,(k-1)*.4],[.045,.13+(i%3)*.02,.035]);if(i%4===0){b.add(grass,'#809c75',[x,y+.17,z+side*.42],null,[.20,.14,.15]);for(let k=0;k<4;k++){const a=k*PI/2;b.add(flower,current.lap===8?'#e6b6c9':i%3?'#f0d8ad':'#edd0d3',[x+Math.cos(a)*.09,y+.30,z+side*.42+Math.sin(a)*.09],null,[.08,.035,.07]);}b.add(flower,'#d4ae73',[x,y+.32,z+side*.42],null,.045);}}
 else if(i%3===0)b.add(stone,current.lap===3?'#b4dedf':'#d5b28d',[x,y+.12,z],null,[.6,.22,.45]);}}
 // On high banks the exposed shoulder is finished with layered masonry.
 for(let i=0;i<8;i++){const x=G.U.lerp(h.a,h.b,(i+.5)/8),y=heightAt(x);for(const side of [-1,1])for(let j=0;j<Math.floor(y/.32);j++){const z=side<0?G.cfg.ZMIN-1.8:G.cfg.ZMAX+1.8;b.add(stone,metal?'#70838b':'#9caa8f',[x+(j%2)*.15,.12+j*.28,z],null,[1.5,1,1.1]);}}
 const g=b.build();if(g){const detail=mesh(g,mat('#ffffff',{vertexColors:true}));detail.name='slope-stonework-and-wildflowers';}
}
function hazardMesh(h){const group=new T.Group();group.name=h.id;root.add(group);h.visual=group;const ground=heightAt(h.x);group.position.set(h.x,ground+.025,h.z);
 if(h.kind==='spikes'){
 const metal=mat(current.lap===6?'#c4d4d5':'#dddac8',{roughness:.38,metalness:.24}),base=mat('#82908c');const plate=mesh(new T.BoxGeometry(h.width,.09,5.2),base,group);plate.position.y=.02;
 instances(G.look.geo.rbox(.28,.08,.26,.035,2).clone(),mat('#baad96'),Array.from({length:30},(_,i)=>[(Math.floor(i/10)-1)*h.width*.31,.085,-2.35+i%10*.52]),group);
 const cone=new T.ConeGeometry(.14,.48,10);instances(cone,metal,Array.from({length:30},(_,i)=>[(Math.floor(i/10)-1)*h.width*.31,.32,-2.35+i%10*.52]),group);
 for(const z of [-2.67,2.67]){const edge=mesh(G.look.geo.rbox(h.width+.18,.16,.15,.04,2).clone(),mat('#a9a38e'),group);edge.position.set(0,.07,z);}
 }else{
 const rim=mat('#706977'),lavaMat=mat('#ee8654',{emissive:'#e95131',emissiveIntensity:.55,roughness:.42});const lava=mesh(new T.PlaneGeometry(h.width,5.15,8,20),lavaMat,group);lava.rotation.x=-PI/2;lava.position.y=.03;h.lava=lava;
 instances(G.look.geo.rbox(.36,.14,.38,.07,2).clone(),rim,Array.from({length:26},(_,i)=>i<24?[(i%2?1:-1)*(h.width*.5+.10),.055,-2.55+Math.floor(i/2)*.47]:[0,.055,(i%2?1:-1)*2.64]),group);
 // Branching yellow-hot channels cross a dark orange crust.
 const b=G.look.builder();for(let j=0;j<15;j++){const z=-2.4+j*.34;for(let k=0;k<3;k++)b.add(G.look.geo.rbox(.40,.015,.055,.01,1),'#ffcf79',[(k-1)*h.width*.30,.052,z+Math.sin(j*1.9+k)*.1],[0,Math.sin(j+k)*.3,0]);}const veins=mesh(b.build(),mat('#ffffff',{vertexColors:true,emissive:'#e68c35',emissiveIntensity:.24}),group);veins.name='lava-branching-hot-veins';
 instances(new T.SphereGeometry(.085,9,6),mat('#f6b663',{emissive:'#e68e37',emissiveIntensity:.3}),Array.from({length:8},(_,j)=>[Math.sin(j*2)*h.width*.3,.04,-2.1+j*.6]),group);
 }

 group.rotation.z=Math.atan((heightAt(h.x+.1)-heightAt(h.x-.1))/.2);const pole=mesh(new T.CylinderGeometry(.035,.035,.85,6),mat('#b38b67'));pole.position.set(h.x-1.6,ground+.43,G.cfg.ZMAX+.45);const sign=mesh(new T.ConeGeometry(.25,.36,3),mat('#ffdda1'));sign.position.set(h.x-1.6,ground+.96,G.cfg.ZMAX+.45);sign.rotation.z=0;
}
function spawnLog(owner){if(!current||logs.length>=7)return;if(!logArt){logArt={wood:mat('#b98d68'),ends:mat('#e8c99a'),cylinder:new T.CylinderGeometry(.35,.35,1.5,12),ring:new T.TorusGeometry(.24,.025,5,14),cap:new T.CircleGeometry(.32,18),rings:[new T.TorusGeometry(.10,.009,3,18),new T.TorusGeometry(.19,.009,3,18)]};owned.push(logArt.cylinder,logArt.ring,logArt.cap,...logArt.rings);}const z=G.U.clamp((G.player?.z||0),G.cfg.ZMIN+.4,G.cfg.ZMAX-.4),group=new T.Group();group.name='rolling-hill-log';const roll=new T.Mesh(logArt.cylinder,logArt.wood);group.add(roll);roll.rotation.x=PI/2;for(const s of [-1,1]){const cap=new T.Mesh(logArt.ring,logArt.ends);group.add(cap);cap.position.z=s*.76;}
 for(const side of [-1,1]){const disk=new T.Mesh(logArt.cap,logArt.ends);disk.position.z=side*.758;if(side<0)disk.rotation.y=PI;group.add(disk);for(const ringGeo of logArt.rings){const ring=new T.Mesh(ringGeo,logArt.wood);ring.position.z=side*.766;group.add(ring);}}
 root.add(group);logs.push({root:group,x:owner.x-.65,z,age:0,owner,angle:0,geometry:roll.geometry});G.bus.emit('terrainLog',{owner,x:owner.x,z});
}
const loggerMove={id:'hillLoggerRoll',name:'丸太転がし',pose:'throw',anim:'special',len:44,recover:100,hits:[],motion:[{at:17,kind:'shot'}],fn(e,t){if(t===17)spawnLog(e);}};
if(F.types.thrower)F.define('hillLogger',{...F.types.thrower,name:'丸太ころがしわんこ',hp:95,spd:0,elite:true,armor:2,score:160,xp:12,terrainSentry:true,ai(e){const p=H.target(e);if(!p)return;H.stop(e);H.face(e,p);if(Math.abs(p.x-e.x)<9&&e.cool<=0)H.attack(e,loggerMove,32);}});
function clear(){for(const e of sentinels.splice(0))if(!e.removed)G.world.remove(e);root?.removeFromParent();for(const o of new Set(owned))o.dispose();owned=[];root=null;current=null;logArt=null;groundMap=null;shoulderMap=null;logs.length=0;collected.clear();}
function load(index){clear();if(G._arena||G.sceneName!=='play')return;current=profiles[index];for(const h of current.hills)h.spawned=false;root=new T.Group();root.name='athletic-route';G.scene.add(root);for(const h of current.hills)hillMesh(h);for(const h of current.hazards)hazardMesh(h);}
function hit(p,h,damage){let table=damageTimes.get(p);if(!table){table=new Map();damageTimes.set(p,table);}if((table.get(h.id)||0)>clock)return;const accepted=G.combat.damage(p,damage,{kind:h.kind==='lava'?'fire':'blunt',power:1,dir:-p.face,unblockable:true,terrain:true,up:0});if(accepted){table.set(h.id,clock+65);G.bus.emit('terrainHit',{ent:p,kind:h.kind,id:h.id});}}
function actors(){return [...(G.coop?.enabled?G.coop.players:[G.player]),...(G.companions?.ents||[])].filter(p=>p&&!p.dead&&!p.removed);}
function tick(){if(!current||G.paused||G.story?.blocked||G.hitStop>0||G.game.cutinT>0||G.scenes.play?.cleared)return;clock++;const p=G.player;if(!p)return;
 for(const h of current.hills)if(!G.stage.st.active&&h.logger&&!h.spawned&&p.x>h.a-5){h.spawned=true;const e=F.spawn('hillLogger',h.topA+.4,0,{entrance:'ready',face:-1});e.y=heightAt(e.x);e.py=e.y;e.entered=true;e.ignoreForClear=true;e.state='idle';e.cool=35;e._hill=h;sentinels.push(e);}
 for(const e of sentinels)if(!e.removed&&p.x>e._hill.b+7)G.world.remove(e);
 for(const h of current.hazards){if(h.lava)h.lava.material.emissiveIntensity=.6+Math.sin(clock*.10)*.16;for(const a of actors())if(Math.abs(a.x-h.x)<h.width*.5+a.radius*.45&&Math.abs(a.z-h.z)<h.zr&&a.y-heightAt(a.x,a.z)<(h.kind==='spikes'?.58:.38))hit(a,h,h.kind==='lava'?17:12);
  if(p.x>h.x+1.7&&!collected.has(h.id)){collected.add(h.id);for(let i=0;i<3;i++)G.pickups.spawn('coin',h.x+2+i*.3,0,{burst:false,y:heightAt(h.x+2)+.3});if(collected.size===1)G.pickups.spawn('bone',h.x+2.7,.5,{burst:false,y:heightAt(h.x+2.7)+.3});}}
 for(let i=logs.length-1;i>=0;i--){const l=logs[i];l.age++;l.x-=.115;l.angle+=.24;const y=(G.platforms?.floorAt(l.x,l.z,Infinity)??heightAt(l.x,l.z))+.36;l.root.position.set(l.x,y,l.z);l.root.rotation.z=l.angle;for(const a of actors())if(Math.abs(a.x-l.x)<.55+a.radius&&Math.abs(a.z-l.z)<.86&&a.y-(G.platforms?.floorAt(a.x,a.z,a.y+.05)??heightAt(a.x,a.z))<.75)hit(a,{id:'log-'+(l.owner.id)+'-'+Math.floor(l.age/100),kind:'log'},11);if(l.age>150||l.x<l.owner._hill.a-3){l.root.removeFromParent();logs.splice(i,1);}}
}
const oldLoad=G.stage.load,oldUnload=G.stage.unload,oldTick=G.stage.tick;G.stage.load=function(index){clear();const out=oldLoad.call(this,index);load(this.index);return out;};G.stage.unload=function(){clear();return oldUnload.call(this);};G.stage.tick=function(){oldTick.call(this);tick();};G.bus.on('scene',d=>{if(d.name!=='play')clear();});
const propSpawn=G.props.spawn;G.props.spawn=function(kind,x,z,...args){const e=propSpawn.call(this,kind,x,z,...args);if(e){e.y=e.py=heightAt(x,z);}return e;};
G.terrain={get active(){return !!current;},get current(){return current;},profiles,baseAt,heightAt,clear,tick,load,logs,sentinels,spawnLog,shouldJump(p){if(!current)return false;return current.hazards.some(h=>{const d=(h.x-p.x)*p.face;return d>.4&&d<1.7+h.width*.5;})||logs.some(l=>Math.abs(l.x-p.x)<1.8&&Math.abs(l.z-p.z)<1);}};
})();

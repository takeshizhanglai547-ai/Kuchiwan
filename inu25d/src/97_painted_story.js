// Embedded watercolor atlases: offline-safe, clipped at display time, never remote.
(function(){'use strict';
const G=window.G,T=window.THREE;
const journeys='@@STORY_ASSET:journey-watercolor-v2.png@@';
let clipId=0;
function crop(src,x,y,w,h,iw,ih,label,fit='xMidYMid slice'){
 const id='story-paint-'+(++clipId);
 return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="'+[x,y,w,h].join(' ')+'" preserveAspectRatio="'+fit+'" role="img" aria-label="'+label+'"><defs><clipPath id="'+id+'"><rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'"/></clipPath></defs><image clip-path="url(#'+id+')" href="'+src+'" width="'+iw+'" height="'+ih+'"/></svg>';
}
const sheet=document.createElement('style');sheet.textContent=`
.inu-story .card{background-color:#fff9ef;box-shadow:5px 7px 0 #d8b0b6,0 24px 75px #17213270}
.inu-story .comic-panel{border-color:#947b7b;border-width:1.5px;box-shadow:1px 2px 0 #7a51541a}
.inu-story .hero-panel{background:#fff9ef}
.inu-story .hero-panel::before{opacity:.3}
.inu-story .hero-art{right:-3px;width:61%;bottom:0;height:100%;mix-blend-mode:multiply}
.inu-story .character-line{box-shadow:2px 3px 0 #ad8b9020;background:#fffdf6;font-weight:700}
.inu-story .character-line::after{background:#fffdf6}
.inu-story .after-panel{background:#f4f0e3}
.inu-story .after-art{mix-blend-mode:multiply}
.inu-story .opening>svg{top:0;height:100%}
.inu-story .synopsis{background:#fffaf1ed;font-weight:600}
@media(max-aspect-ratio:4/5){.inu-story .hero-art{width:61%;height:100%;right:-3px;bottom:0}.inu-story .after-art{max-height:125px}.inu-story .character-line{max-width:56%;left:10px;font-size:15px}}
@media(max-height:480px) and (min-aspect-ratio:4/5){.inu-story .hero-art{width:49%;height:100%;bottom:0}.inu-story .character-line{font-size:13px}}
`.replace(/\.inu-story/g,'.inu-story.inu-story');document.head.append(sheet);
// An illustrated island page uses the same nine clickable route nodes as the campaign.
const island=crop(journeys,1,1153,510,382,1024,1536,'討伐編の南国の島');
G.mapArt[7]='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(island);
const make=G.fx.makeProjectile.bind(G.fx),geometry=new T.OctahedronGeometry(.17),material=new T.MeshStandardMaterial({color:'#ff9a91',emissive:'#ff394e',emissiveIntensity:1.1,roughness:.2});
G.fx.makeProjectile=kind=>{
 if(kind!=='coral')return make(kind);
 const obj=new T.Group(),mesh=new T.Mesh(geometry,material);mesh.scale.set(1.8,.6,.65);obj.add(mesh);
 return {obj,update(p){obj.rotation.y=-Math.atan2(p.vz,p.vx);mesh.rotation.x=p.age*.12;
  if(p.age%4===0)G.fx.burst('spark',p.x,p.y,p.z,{color:'#ff8e94',count:2,scale:.35});},dispose(){}};
};
G.bus.on('scene',()=>G.roundMoves&&G.world.ents.filter(e=>e.def?.bitterHero).forEach(e=>G.roundMoves.marks(e,true)));
})();

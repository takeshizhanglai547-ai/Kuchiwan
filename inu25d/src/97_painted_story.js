// Embedded watercolor atlases: offline-safe, clipped at display time, never remote.
(function(){'use strict';
const G=window.G,T=window.THREE;
const heroes='@@STORY_ASSET:heroes-watercolor-v2.png@@';
const journeys='@@STORY_ASSET:journey-watercolor-v2.png@@';
const kingdom='@@STORY_ASSET:kingdom-watercolor-v2.png@@';
const coral='@@STORY_ASSET:coral-621-v1.png@@';
const ids=['inu','shima','nuko','guard8','watch','wanden','mack','kuro'];
let clipId=0;
function crop(src,x,y,w,h,iw,ih,label,fit='xMidYMid slice'){
 const id='story-paint-'+(++clipId);
 return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="'+[x,y,w,h].join(' ')+'" preserveAspectRatio="'+fit+'" role="img" aria-label="'+label+'"><defs><clipPath id="'+id+'"><rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'"/></clipPath></defs><image clip-path="url(#'+id+')" href="'+src+'" width="'+iw+'" height="'+ih+'"/></svg>';
}
function portrait(hero,clear,index){
 const n=Math.max(0,ids.indexOf(hero)),x=n%4*384,y=Math.floor(n/4)*512;
 return crop(heroes,x+2,y+2,380,508,1536,1024,(G.heroes.get(hero)?.nameKanji||hero)+(clear?'の笑顔':'の旅立ち'),'xMidYMax meet');
}
function environment(index,id,clear){
 const stage=G.stages[index],lap=stage?.lap||1;
 if(lap===1){const n=Math.max(0,Math.min(8,index));return crop(kingdom,n%3*512+1,Math.floor(n/3)*512+1,510,510,1536,1536,stage?.name+'の手描き物語');}
 const n=lap===7?(stage.chapter===9?7:6):Math.max(1,Math.min(5,lap-1));
 return crop(journeys,n%2*512+1,Math.floor(n/2)*384+1,510,382,1024,1536,stage?.name+(clear?'から次の旅へ':'への旅立ち'));
}
const oldVignette=G.storyComic.vignette;
const lines={
 inu:['闇の力より、みんなを守る光を！','剣をおさめよう。もう、ひとりじゃないよ！'],
 shima:['同じ拳法なら、心で負けないぞ！','拳を合わせて、仲直りの礼だ！'],
 nuko:['黒い魔法も、やさしい星に戻せるわ。','島の星が戻ったわ。もう安心してね！'],
 guard8:['闇が重くても、ぼくが受け止める！','よし、みんな無事だ。ゆっくり帰ろう。'],
 watch:['その闇の仕掛け、見破ってみせよう。','取り戻したお宝は、きみの笑顔さ！'],
 wanden:['刃を曇らせる闇、ここで断ち切る。','刀をおさめよ。ともに島を歩こう。'],
 mack:['南の島の平和、保安官が守るぜ！','闇の事件は解決！ 船へ案内するぜ。'],
 kuro:['似ているな。だが、その剣の使い方は違う。','強さは、帰る場所を守るためにある。']
};
for(const hero of ids)for(let index=37;index<46;index++){
 const h=G.story.heroes[hero];
 h.start[index]=index===45?'６２１。その赤い光の向こうへ、会いに来た。':lines[hero][0];
 h.clear[index]=index===45?'６２１も、島のみんなも。いっしょに帰ろう。':lines[hero][1];
}
G.storyComic={portrait,environment,vignette(hero,clear,index){
 if(G.stages[index]?.lap===7&&G.stages[index].chapter===9)return crop(coral,0,0,1254,1254,1254,1254,clear?'６２１と仲直り':'赤い光をまとう６２１','xMidYMid meet');
 return portrait(hero,clear,index)||oldVignette(hero,clear,index);
}};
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
const passage=G.storybook.passage;
G.storybook.passage=(index,clear)=>{
 const s=G.stages[index];if(s?.lap!==7)return passage(index,clear);
 const next=G.stages[index+1];return {svg:environment(index,'route',clear),caption:clear?(s.name+' → '+(next?.name||'みんなの帰る浜辺')):s.name+'へ、仲間とともに'};
};
const make=G.fx.makeProjectile.bind(G.fx),geometry=new T.OctahedronGeometry(.17),material=new T.MeshStandardMaterial({color:'#ff9a91',emissive:'#ff394e',emissiveIntensity:1.1,roughness:.2});
G.fx.makeProjectile=kind=>{
 if(kind!=='coral')return make(kind);
 const obj=new T.Group(),mesh=new T.Mesh(geometry,material);mesh.scale.set(1.8,.6,.65);obj.add(mesh);
 return {obj,update(p){obj.rotation.y=-Math.atan2(p.vz,p.vx);mesh.rotation.x=p.age*.12;
  if(p.age%4===0)G.fx.burst('spark',p.x,p.y,p.z,{color:'#ff8e94',count:2,scale:.35});},dispose(){}};
};
G.bus.on('scene',()=>G.roundMoves&&G.world.ents.filter(e=>e.def?.bitterHero).forEach(e=>G.roundMoves.marks(e,true)));
})();

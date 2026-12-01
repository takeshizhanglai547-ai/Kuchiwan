// Scale applied damage once; never rescale a parent shell and its children.
// Origin tags survive splitting, explosions, weapon changes and lingering fire.
(function(){'use strict';const G=window.G;
function profile(source,r){
 const o=source.origin||{hero:r.kind,state:r.state,move:r.atk?.type},move=o.move||'',shot=source.shot;
 if(source.grab||!source.ranged)return {id:'unchanged',scale:1};
 if(o.hero==='mack'){
  if(o.state==='fworks')return {id:'milk-fireworks',scale:.5};
  if(/^mkShotgun/.test(move))return {id:'shotgun',scale:.65};
  if(/^mkBazooka/.test(move))return {id:'bazooka',scale:.72};
  if(/^mkGL/.test(move)||shot?.glKind)return {id:'grenade-launcher',scale:.65};
  if(/^mkGrenade/.test(move))return {id:'grenade',scale:.75};
  if(o.air&&o.down)return {id:'mack-air-rain',scale:.65};
  if(o.state==='mkflame'||/^mkFlame/.test(move))return {id:'flame',scale:.8};
  if(o.state==='mkraid')return {id:'air-raid',scale:.8};
 }
 if(o.hero==='nuko'&&o.air&&o.down)return {id:'nuko-down-fire',scale:.75};
 return {id:'unchanged',scale:1};
}
G.rangedBalance={profile,scale:(source,r)=>profile(source,r).scale};
})();

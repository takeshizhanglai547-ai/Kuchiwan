// Each atlas is a four-column, five-row sheet. CSS shares the decoded
// image across the stock cards, fitting room and expanded weapon details.
(function(){'use strict';
const G=window.G,slots=new Map();
const sets=[
 'sprout_head sprout_chest sprout_legs sprout_cape sakura_head sakura_chest sakura_legs sakura_cape moon_head moon_chest moon_legs moon_cape sun_head sun_chest sun_legs sun_cape rabbit_costume bear_costume frog_costume fox_costume',
 'dagger katana rapier flamberge chakram lance gsword estoc falchion sabre claymore khopesh gladius urumi zweihander dawnsword fists sansetsu bostaff kali',
 'meteorh ironfan nunchaku2 tekko chui hookswd rope guandao emeici whipchain dadao shaolin wand orb icerod bell tarot broom grimoire flamerod',
 'thunderod crystal voodoo censer gravrod mirrorw bloomrod starbow ghammer pillar anchor jackdrill bshield chainsaw wreckball ramplate ironfist pilebunker flamethr gatling2',
 'breaker magnetarm turbine junkarm watch/dagger whip boomerang yoyo crossbow canesword kunai smokebomb net caltrop grapple sickle bombsatchel fishhook lockpick coinpurse',
 'inuboshi nodachi kodachi nagamaki muramasa shirasaya tachi zanbatou2 jitte yari naginata2 kusarigama2 wakizashi otachi iaito tessen2 mack/fists revolver smg laserrifle',
 'flamer railgun sniper autoshot grenadel minigun plasma harpoon nailgun acidgun coilgun shotcane kuroSlayer kuroFurnace kuroDawn genghisBow genghisEagle genghisSky',
 'pearl_head pearl_chest pearl_legs pearl_cape bat_head bat_chest bat_legs bat_cape ice_head ice_chest ice_legs ice_cape tiger_head tiger_chest tiger_legs tiger_cape jade_head jade_chest jade_legs jade_cape'
];
sets.forEach((row,page)=>row.split(' ').forEach((id,cell)=>slots.set(id,{page,cell})));
function icon(item){
 const slot=slots.get((item.owner||item.who)+'/'+item.id)||slots.get(item.id);
 if(!slot)return '';
 const {page,cell}=slot;
 return '<span aria-hidden="true" class="cham-jewel sheet-'+page+'" style="background-position:'+((cell%4)*100/3)+'% '+(Math.floor(cell/4)*25)+'%"></span>';
}
G.treasures={icon,slots};
G.marketStyle+=`
.cham-market .sheet-0{background-image:url("@@STORY_ASSET:treasure-0.webp@@")}
.cham-market .sheet-1{background-image:url("@@STORY_ASSET:treasure-1.webp@@")}
.cham-market .sheet-2{background-image:url("@@STORY_ASSET:treasure-2.webp@@")}
.cham-market .sheet-3{background-image:url("@@STORY_ASSET:treasure-3.webp@@")}
.cham-market .sheet-4{background-image:url("@@STORY_ASSET:treasure-4.webp@@")}
.cham-market .sheet-5{background-image:url("@@STORY_ASSET:treasure-5.webp@@")}
.cham-market .sheet-7{background-image:url("@@STORY_ASSET:treasure-7.webp@@")}
.cham-market .sheet-6{background-image:url("@@STORY_ASSET:treasure-6.webp@@")}
.cham-market .cham-jewel{display:block;width:100%;aspect-ratio:1;background-size:400% 500%;background-repeat:no-repeat;pointer-events:none}
.cham-market .cham-list .cham-item .cham-display:has(.cham-jewel),.cham-market .cham-list .cham-garment-image:has(.cham-jewel){background:#101d2a;overflow:hidden;box-shadow:0 0 0 1px #be9155,inset 0 0 12px #0008}
.cham-market .cham-display .cham-jewel{max-width:150px}
.cham-market .cham-display .cham-jewel+small{display:none}
.cham-market .cham-garment-image .cham-jewel{max-width:clamp(68px,14vh,144px)}
.cham-market details .cham-jewel{max-width:210px;border-radius:12px;margin:6px auto;border:2px solid #c39958}
@media(max-height:510px){.cham-market .cham-garment-image .cham-jewel,.cham-market .cham-display .cham-jewel{max-width:50px}}
`;
})();

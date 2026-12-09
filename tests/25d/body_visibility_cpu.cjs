'use strict';const assert=require('node:assert/strict'),{fixture,place,step}=require('./encounter_access_harness.cjs');
const f=fixture(),{G}=f;G.stage.st.ptr=G.stage.st.seq.length;place(f,12);
function count(e){let n=0;e.rig.root.traverseVisible(o=>{if(o.isMesh&&!o.userData.isOutline&&o.material.opacity>.8)n+=o.geometry.getAttribute('position')?.count||0;});return n;}
for(const [type,helper]of [['wanhei',false],['caterpillarPup',false],['mysticFamiliar',true],['hillLogger',true]]){
 const e=G.foes.spawn(type,13,0,{entrance:'ready'});e.state='idle';e.cool=99999;e.entered=true;e.inv=0;e.ignoreForClear=helper;
 e.rig.update(e,1/60);const hp=e.hp,body=e.rig._accessBody;assert(body);
 // Root-only visibility checks used to pass this completely invisible body.
 body.parent.visible=false;assert(e.rig.root.visible);assert.equal(count(e),0);
 e.rig.update(e,1/60);assert(count(e)>50,'actual visible body geometry is restored for '+type);assert.equal(e.hp,hp);
 body.visible=false;e.rig.update(e,1/60);assert(count(e)>50,type+' hidden mesh is restored');
 // A rig animation can change alpha AFTER the access tick. Repair before draw.
 const update=e.rig.update;let faded=false;e.rig.update=function(...a){e.rig.setAlpha(0);faded=true;return update.apply(this,a);};
 step(f,1);assert(faded&&count(e)>50,type+' visibility repaired after rig animation');assert.equal(e.hp,hp);
 e.rig.update=update;G.world.remove(e);
}
console.log('PASS hidden inner body group/mesh and late alpha changes restore real geometry, including summoned and terrain helpers; HP is preserved');
{const e=G.foes.spawn('wanhei',13,0,{entrance:'burrow'});step(f,8);assert(e.intangible&&e._mobArrival);const pivot=e.rig._arrivalPivot;assert(pivot.position.y<-.8,'real emergence stays below its warning mound');e.rig.root.visible=false;e.rig.update(e,1/60);assert(!e.rig.root.visible,'do not expose protected hidden arrivals');e.rig.root.visible=true;step(f,65);assert(!e.intangible&&!e._mobArrival);assert(count(e)>50);G.world.remove(e);}
console.log('PASS legitimate underground entrance stays protected and becomes a visible living opponent');
{const h=fixture(),g=h.G;g.stage.st.ptr=g.stage.st.seq.length;const r=g.adventurePaths.current.landforms.find(r=>r.topA);place(h,(r.topA+r.topB)/2,.65,r.height);
 const helpers=g.world.ents.filter(e=>e.type==='hillLogger'),hp=helpers.map(e=>e.hp);assert(helpers.length>0);
 g.foes.spawn('wanhei',h.p.x+.6,.65,{entrance:'carry'});
 for(let t=0;t<150;t++){step(h);for(const [i,e]of helpers.entries()){assert(e.y>=g.encounterAccess.solidFloor(e)-.08,'natural hill sentry cannot remain buried inside the route at tick '+t);assert.equal(e.hp,hp[i]);}}
 console.log('PASS naturally spawned hill sentries stay above solid terrain with unchanged HP, although they do not count toward wave clearing');
}
{const h=fixture(),g=h.G;g.stage.st.ptr=g.stage.st.seq.length;
 const q=g.adventurePaths.current.landforms[0].platforms.find(p=>p.role==='bank'&&p.y<.7),edge=q.x-q.w/2;
 const crowd=[];for(let i=0;i<8;i++){const e=g.foes.spawn('wanhei',edge-.30-i*.01,q.z,{entrance:'ready'});Object.assign(e,{state:'idle',entered:true,cool:99999,inv:0});crowd.push(e);}
 step(h);
 assert(crowd.some(e=>e.x>edge),'real body separation pushed a crowd member over the ledge edge');
 for(const e of crowd)assert(e.y>=g.encounterAccess.solidFloor(e)-.08,'no frame may draw a crowd member inside solid ground after separation');
 console.log('PASS real dense-crowd separation at a ledge is resolved before rendering');
}

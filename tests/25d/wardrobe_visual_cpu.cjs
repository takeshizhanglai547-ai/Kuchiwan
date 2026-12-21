'use strict';
const {game}=require('./published_harness.cjs'),{readModule}=require('./input_cpu.cjs');
const vm=require('node:vm'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const names=['inu','shima','nuko','guard8','watch','wanden','mack','genghis','kuro'];
function setup(type){
  const g=game(type,{actualRig:true,foes:[]});
  let save=JSON.stringify({v:1,coins:30000});
  g.env.c.localStorage={getItem:()=>save,setItem:(_,v)=>{save=v;}};
  for(const file of ['85_camp_state.js','88_equipment_visuals.js','88_wardrobe_visuals.js'])
    vm.runInContext(readModule(file),g.env.c,{filename:file});
  g.G.scenes.play.cleared=true;
  return g;
}
function parts(rig){
  const visible=[];
  rig.root.updateMatrixWorld(true);
  rig.root.traverseVisible(o=>{
    if(!o.isMesh||o.userData.isOutline||!o.geometry.userData.wardrobe)return;
    assert(o.matrixWorld.elements.every(Number.isFinite),'nonfinite equipped joint');
    assert(o.material===rig.mat,'wearables must follow per-rig fade and hit flash');
    assert(o.children.every(child=>!child.userData.isOutline||child.geometry===o.geometry),'outdated silhouette');
    const pos=o.geometry.attributes.position.array;
    assert(pos.length>60&&pos.every(Number.isFinite),'missing or nonfinite wardrobe mesh');
    visible.push(o);
  });
  return visible;
}
function ids(rig){return [...new Set(parts(rig).map(o=>o.geometry.userData.wardrobe))].sort();}
function signature(rig){
  const hash=crypto.createHash('sha256');
  for(const o of parts(rig))hash.update(Buffer.from(o.geometry.attributes.position.array.buffer));
  return hash.digest('hex');
}
const armour=['sprout_head','sakura_chest','moon_legs','sun_cape'];
for(const type of names){
  const {G,p,n,step,key}=setup(type),rig=p.rig,j=rig.n;
  const original={head:j.head.geometry,body:j.body.geometry,leg:j.legR.children[0].geometry,
    tip:rig.tip,base:rig.base,eyes:j.eyes,face:j.mouth,outlineCount:rig.outlines.length};
  const stats=()=>JSON.stringify([p.hp,p.maxHp,p.radius,p.height,rig.radius,rig.height,n.equipmentSnapshot()]);
  const before=stats(),stock=G.wardrobe.catalog(p);
  assert.equal(stock.length,40);
  const shapes=new Set();
  for(const piece of stock){
    assert(G.wardrobe.purchase(p,piece.id).ok);
    assert.deepEqual(ids(rig),[piece.id],'new purchase must draw exactly the requested item');
    shapes.add(signature(rig));
    assert.equal(stats(),before,'wardrobe affected combat dimensions or weapon stock');
    const prior=rig.outfit;
    G.wardrobeVisual.sync(p);
    assert(prior===rig.outfit,'unchanged gear must not rebuild');
    assert(G.wardrobe.unequip(p,piece.slot).ok);
    assert(!rig.outfit&&!parts(rig).length,'removed wardrobe must detach');
    assert(j.head.geometry===original.head&&j.body.geometry===original.body&&
      j.legR.children[0].geometry===original.leg,'original face, body and shoes must be restored');
    assert.equal(rig.outlines.length,original.outlineCount,'orphan wardrobe outline');
  }
  assert.equal(shapes.size,40,'duplicate wearable geometry');
  for(const id of armour)assert(G.wardrobe.equip(p,id).ok);
  assert.deepEqual(ids(rig),[...armour].sort());
  const hero=signature(rig),defense=G.wardrobe.defense(p);
  assert(defense>0);
  const cape=parts(rig).find(o=>o.geometry.userData.wardrobe==='sun_cape');
  assert(cape.parent===j.hips,'cape must follow the spine');
  const angle=cape.rotation.z;
  for(let t=0;t<20;t++)rig.update({...p,anim:'run',vx:.1,animT:t},1/60);
  assert(Math.abs(cape.rotation.z-angle)>.09,'cape must swing when running');
  for(const suit of ['bear_costume','frog_costume','fox_costume','rabbit_costume']){
    assert(G.wardrobe.equip(p,suit).ok);
    assert.deepEqual(ids(rig),[suit],'costume must visually replace all armour');
    assert.equal(G.wardrobe.defense(p),defense);
    assert.equal(stats(),before);
    assert(j.eyes===original.eyes&&j.mouth===original.face,'native expressions must survive');
    assert(rig.tip===original.tip&&rig.base===original.base,'weapon anchors must survive');
    assert(j.armR.children[0].geometry.userData.wardrobe===suit&&
      j.legL.children[0].geometry.userData.wardrobe===suit,'costume must also dress arms and feet');
    assert(!j.cape?.visible&&!j.earL?.visible&&!j.halo?.visible,'old accessories must not intersect the hood');
    assert(parts(rig).some(o=>o.parent===j.neck),'hood must follow the head');
    rig.setAlpha(.3);assert(parts(rig).every(o=>!o.children.some(c=>c.userData.isOutline&&c.visible)));
    rig.setAlpha(1);assert(!j.halo?.visible,'hat and halo overlap on fade recovery');
    for(const anim of ['run','jump','hurt','atk1'])for(const face of [-1,1]){
      rig.update({...p,face,anim,animT:9,flashT:anim==='hurt'?3:0},1/60);
      assert(parts(rig).length>=7);
    }
    assert(G.wardrobe.unequip(p,'costume').ok);
    assert.equal(signature(rig),hero,'taking off a costume must reveal exactly the same armour');
  }
  assert(G.wardrobe.equip(p,'rabbit_costume').ok);
  G.scenes.play.cleared=false;
  key('KeyJ');step(1);key('KeyJ',false);step(5);
  assert(p.publishedMotion&&p.publishedMotion.id,'dressed hero must perform an actual attack');
  assert.deepEqual(ids(rig),['rabbit_costume']);
  const next=G.playerCtl.create(type,4,0);
  G.camp.apply(next);
  assert.deepEqual(ids(next.rig),['rabbit_costume'],'stage recreation must reapply costume');
  next.rig.dispose();
  assert(!next.rig.outfit&&parts(next.rig).length===0,'disposed rig retained wearable');
  assert.deepEqual(Array.from(G.errors),[]);
}
console.log('PASS 9 heroes × 40 distinct wardrobe shapes, 36 suit overlays, fade, animation, native attacks, stage recreation and disposal');
{
  const {G,p}=setup('inu'),q=G.playerCtl.create('inu',7,0);
  p.coopSlot=0;q.coopSlot=1;G.coop={enabled:true,players:[p,q]};
  assert(G.camp.purchase(p,'katana').ok);
  const sword=G.equipmentVisual.inspect(p).mesh;
  assert(G.wardrobe.purchase(p,'moon_head').ok);
  assert(G.wardrobe.purchase(q,'bear_costume').ok);
  assert.deepEqual(ids(p.rig),['moon_head']);assert.deepEqual(ids(q.rig),['bear_costume']);
  assert(sword.visible&&sword.parent.parent===p.rig.n.wpn,'shop sword must remain on wrist');
  G.wardrobeVisual.clear(p);
  assert.deepEqual(ids(q.rig),['bear_costume']);
  assert(p.rig.n.halo.visible,'hero halo must return after hat removal');
}
console.log('PASS same-hero co-op outfits, equipped sword and original halo restoration');

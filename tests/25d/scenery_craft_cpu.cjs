'use strict';
const {fixture}=require('./terrain_routes_cpu.cjs'),{readModule}=require('./input_cpu.cjs'),vm=require('node:vm'),assert=require('node:assert/strict');
const f=fixture(),{G,env}=f;let code=readModule('39_scenery_craft.js');
if(process.env.CRAFT_MUTATION==='missing')code=code.replace('G.sceneryCraft={build,family,geometry}','G.sceneryCraft={build(){return true;},family,geometry}');
vm.runInContext(code,env.c);const rows=[];
for(let index=0;index<51;index++){
 G.stage.load(index);assert.equal(G.stages[index].sceneryEdition,'storybook-craft-1');
 assert(G.stage.env.stats.sceneryTris>35000,'the actual merged scenery must contain the new architectural detail');
 const slope=G.scene.getObjectByName('continuous-painted-slope');assert(slope&&slope.material.map,'real sloped ground uses the painted stage map');
 const ground=G.scene.getObjectByName('belt');assert(ground);assert.equal(slope.material.map.image.width,ground.material.map.image.width);assert.equal(slope.material.map.image.height,ground.material.map.image.height);
 assert(G.scene.getObjectByName('slope-stonework-and-wildflowers'),'actual merged planting mesh');
 G.scene.updateMatrixWorld(true);G.scene.traverse(o=>assert(o.matrixWorld.elements.every(Number.isFinite)));
 rows.push({index,tris:G.stage.env.stats.sceneryTris,meshes:G.stage.env.stats.sceneryMeshes});G.stage.unload();assert(!G.terrain.active);assert(!G.scene.getObjectByName('continuous-painted-slope'));
}
assert(rows.every(r=>r.meshes<140),'chunk batching bounds the static render groups');
console.log('PASS all51 actual scenery builds, finite transforms, curved architecture, stage-matched painted slopes, merged planting and scene disposal');

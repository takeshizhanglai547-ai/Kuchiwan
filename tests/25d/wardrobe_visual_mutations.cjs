'use strict';
const assert=require('node:assert/strict'),path=require('node:path'),{spawnSync}=require('node:child_process');
const {readModule}=require('./input_cpu.cjs');
const file='88_wardrobe_visuals.js';
for(const [name,from,to] of [
  ['cape must swing when running','st.cSwing.x*.85','0'],
  ['hood must follow the head','attach(n.neck,suit||outfit.head','attach(n.hips,suit||outfit.head'],
  ['original face, body and shoes must be restored','for(const [o,geo] of changed)o.geometry=geo;',''],
  ['costume must also dress arms and feet',"for(const arm of [n.armL,n.armR])swap(arm.children[0],artwork(suit,'sleeve'));",''],
  ['old accessories must not intersect the hood','hide(n.earL);hide(n.earR);',''],
  ['wardrobe affected combat dimensions or weapon stock','rig.outfit.pose();','rig.radius*=1.2;rig.outfit.pose();']
]){
  assert(readModule(file).includes(from),'mutation target missing');
  const run=spawnSync(process.execPath,[path.join(__dirname,'wardrobe_visual_cpu.cjs')],{
    encoding:'utf8',env:{...process.env,INU25D_CPU_MUTATION:JSON.stringify({file,from,to})},timeout:60000
  });
  assert(run.status===1&&run.stderr.includes('AssertionError')&&run.stderr.includes(name),
    'Missed mutation or unrelated failure: '+name+' '+run.stderr.slice(-500));
  console.log('PASS detected '+name);
}

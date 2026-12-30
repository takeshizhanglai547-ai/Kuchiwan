'use strict';
// Run in the WebGL test page. Draw one continuous range of surface normals
// under a horizontal key. Neither a flat fill nor smooth lighting can pass.
function celProbe(){
  const T=window.THREE, r=window.G.renderer;
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.1,4);
  camera.position.z=2;
  const lamp=new T.DirectionalLight(0xffffff,2);
  const strip=new T.PlaneGeometry(2,2);
  const {normal,position}=strip.attributes;
  for(let i=0;i<normal.count;i++)normal.setXYZ(i,position.getX(i)*.8,0,.6);
  const materials=[G.look.matInstance(0xb0b0b0),new T.MeshStandardMaterial({color:0xb0b0b0}),new T.MeshLambertMaterial({color:0xb0b0b0})];
  const plane=new T.Mesh(strip,materials[0]);
  scene.add(plane,lamp);
  const target=new T.WebGLRenderTarget(128,4),old=r.getRenderTarget(),row=new Uint8Array(128*4);
  const levels=[];
  function sample(direction){
    lamp.position.set(direction,0,0);
    r.render(scene,camera);
    r.readRenderTargetPixels(target,0,2,128,1,row);
    return [14,29,44,84,99,114].map(i=>row[i*4]);
  }
  try{
    r.setRenderTarget(target);
    for(const m of materials){
      plane.material=m;
      const a=sample(1),b=sample(-1);
      if(a[0]+15>=a[5]||a.some((v,i)=>Math.abs(v-a[i<3?0:5])>1||Math.abs(v-b[5-i])>1)){
        throw new Error(m.type+' expected two bands reversing with light: '+a+' / '+b);
      }
      levels.push([a[0],a[5]]);
    }
    plane.material=materials[0];
    materials[0].userData.uFlash.value=.9;
    if(sample(1)[0]<=levels[0][0])throw new Error('lost the character hit flash');
    return levels;
  }finally{
    r.setRenderTarget(old);target.dispose();strip.dispose();
    for(const m of materials)m.dispose();
  }
}
module.exports=celProbe;
if(require.main===module){
  const {open,test,runAll}=require('./harness');
  test('cel lighting follows the key, with two flat bands and visible hit flash',async()=>{
    const page=await open();
    try{await page.run(celProbe);}finally{await page.close();}
  });
  runAll();
}

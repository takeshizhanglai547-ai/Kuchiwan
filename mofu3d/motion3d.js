function collide(p){
 for(let o of solids){
  if(abs(p.x-o.x)>o.r+.34||abs(p.z-o.z)>o.r+.34)continue;
  let dx=p.x-o.x,dz=p.z-o.z,d=hypot(dx,dz),r=o.r+.33;
  if(d<r&&d>.0001){p.x=o.x+r*dx/d;p.z=o.z+r*dz/d}
 }
 for(const b of platforms){
  const d=dist(p,b);
  if(d<b.r+.09&&d>0&&p.y<b.y-.24){
   p.x=b.x+(p.x-b.x)*(b.r+.09)/d;p.z=b.z+(p.z-b.z)*(b.r+.09)/d;
  }
 }
}
function camera(dt){
 const portrait=cam.aspect<1;
 const span=clamp((1.15-cam.aspect)/.68);
 const range=(data.range??1);
 camera.explore=mix(camera.explore||0,aim(12)?0:1,1-Math.exp(-dt*3));
 let pitch=clamp(tilt-.095+.105*span-camera.explore*.255,.075+.055*span,1.08);
 let r=(10.05+5.2*span)*[.83,1,1.23][range];
 if(portrait)r=Math.max(r,(range===2?8.9:7.3)/(2*cam.aspect*Math.tan(cam.fov*PI/360)));
 let dx=sin(angle),dz=cos(angle);
 camY=mix(camY,p.y-(p.grounded?0:clamp((p.y-floorAt(p.x,p.z))*.69,0,1.3)),1-Math.exp(-10*dt));
 const danger=boss&&!boss.dead?1:0;r+=danger*1.48;
 let h=camY+1.38+danger*.37+camera.explore*.51;
 let minPitch=pitch;
 for(let i=.18;i<1.05;i+=.1){
  let x=p.x+r*i*dx,z=p.z+r*i*dz,top=ground(x,z)+.5;

  minPitch=Math.max(minPitch,Math.atan2(top-h,r*i))
 }
 camera.extra=mix(camera.extra||0,clamp(minPitch-pitch,0,1.21-pitch),1-Math.exp(-dt*12));pitch+=camera.extra;
 shake=data.lightFX?0:Math.max(0,shake-dt);
 cam.position.set(p.x+dx*r*cos(pitch)+shake*.23*sin(time*122),h+sin(pitch)*r+shake*.125*cos(time*99),p.z+dz*r*cos(pitch));
 focus.value.set(p.x,p.y+.69,p.z);cam.rotation.set(-pitch,angle,0,'YXZ');cam.updateMatrixWorld();atmosphere(time,p.x,p.z)
}

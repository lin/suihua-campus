import square from './data/square231.json';

// Approximate each parked bicycle by its wheelbase with rounded ends.
const bicycles = square.bikes.map(([,x,y,angle,height=1.08,width=.225]) => {
  const a=angle*Math.PI/180;
  return {x,z:-y,height,width,u:Math.cos(a),v:-Math.sin(a)};
});

export function constrainParking(capsule,velocity,radius,offset){
  const p=capsule.start;
  if(p.x < -157 || p.x > -89 || p.z < -34 || p.z > 2 ||
      p.y-radius >= square.base+1.2 || capsule.end.y+radius <= square.base) return;
  for(const bike of bicycles){
    if(p.y-radius >= square.base+bike.height) continue;
    const limit=radius+bike.width;
    const dx=p.x-bike.x, dz=p.z-bike.z;
    if(Math.abs(dx)>1.6 || Math.abs(dz)>1.6) continue;
    const along=Math.max(-.68,Math.min(.68,dx*bike.u+dz*bike.v));
    const nx=dx-along*bike.u, nz=dz-along*bike.v;
    const dist=Math.hypot(nx,nz);
    if(dist>=limit) continue;
    if(dist<1e-7) offset.set(-bike.v,0,bike.u);
    else offset.set(nx/dist,0,nz/dist);
    const inward=velocity.dot(offset);
    if(inward<0) velocity.addScaledVector(offset,-inward);
    capsule.translate(offset.multiplyScalar(limit-dist));
  }
}

import {BoxGeometry,Mesh} from 'three';
import trees from './data/estateTrees239.json';

const NORTH_DZ = 1.41;

// Only loaded with the outside pack. Each box uses project XY and top elevation.
export function marketCollision(group){
  function slab(x,y,z,w,d,h,angle=0){
    const m=new Mesh(new BoxGeometry(w,h,d));
    m.position.set(x,(z+NORTH_DZ)-h/2,-y);
    m.rotation.y=angle;
    group.add(m);
  }
  const a=-9.4*Math.PI/180;
  function along(i,j,z,w,d,h){
    slab(-267+i*Math.cos(a)-j*Math.sin(a),22+i*Math.sin(a)+j*Math.cos(a),z,w,d,h,a);
  }
  slab(-271,-2,.145,82,52,.5);
  slab(-223.2,0,.19,16,22,.26);
  // Half-width DormLane weathered concrete road + North Gate apron
  slab(-223.2,82,.19,7.6,172,.23);
  slab(-218.5,120,.19,16,25,.23);
  // Foreground canteen brick sidewalk
  slab(-214.5,-3,.19,10.2,15.5,.23);
  along(0,0,8.15,68,11.8,8.1);
  along(0,-8.99,.195,71.8,6.4,.14);
  // Glazed extension at 冬梅超市 and the shutter of the last bay.
  along(22.4,-6.35,8.50,11.07,1.00,8.03);
  along(-19.6,-5.99,3.12,5.0,.29,2.65); // Vacant storefront roller shutter
  along(30.8,-6.26,3.08,5.41,.90,2.61);
  along(0,-6.46,.335,67.2,1.18,.14);
  along(0,-6.12,.475,67.2,.64,.14);
  // Roadside dumpster at left curb of DormLane
  slab(-227.75,11.4,1.32,1.2,1.5,1.1);
  for(const {x,z} of trees) if(x<-227&&x>-304&&-z<106)
    slab(x,-z,4,.29,.29,4);
  for(const i of [-25,-3,20])along(i,-12.5,5,.2,.2,5);
}

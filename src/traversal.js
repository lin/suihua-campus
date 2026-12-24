import { MathUtils, BufferGeometry, Line, LineBasicMaterial, Ray, Vector3 } from 'three';

// Probes use the same solid surfaces as the player capsule.
export function traversal(scene, world, capsule, velocity) {
  const ray = new Ray(), anchor = new Vector3(), radial = new Vector3();
  const inward = new Vector3(), normal = new Vector3(), hand = new Vector3();
  const rope = new Line(new BufferGeometry().setFromPoints([hand, anchor]),
    new LineBasicMaterial({ color: 0xfff6dc }));
  rope.frustumCulled = rope.visible = false;
  scene.add(rope);
  let wristBone;
  let mode = '', length = 0, retry = 0, coast = 0;
  const roof = new Vector3(), approach = new Vector3(), planar = new Vector3();
  const probe = capsule.clone();
  let crossingHeight = 0;
  let hasRoof = false, elapsed = 0, finished = false;
  const clearance = .575;

  // Look down just inside the struck facade. Require a supporting surface
  // and enough space for the whole capsule before committing to a landing.
  function findRoof(hit) {
    approach.subVectors(hit.position, capsule.start).setY(0).normalize();
    const down = new Ray(new Vector3(), new Vector3(0,-1,0));
    for (const depth of [1.6, .75, 2.8]) {
      down.origin.copy(hit.position).addScaledVector(approach, depth);
      down.origin.y += 42;
      const top = world.rayIntersect(down);
      if (!top || top.position.y < hit.position.y-.35 ||
          top.triangle.getNormal(normal).y < .65) continue;
      roof.copy(top.position);
      probe.copy(capsule);
      probe.translate(planar.subVectors(roof,capsule.start).setY(roof.y+capsule.radius+.1-capsule.start.y));
      if (world.capsuleIntersect(probe)) continue;
      // A parapet can be taller than the surface we intend to stand on.
      crossingHeight = roof.y;
      for (let offset = -1.35; offset < depth; offset += .15) {
        down.origin.copy(hit.position).addScaledVector(approach,offset);
        down.origin.y = roof.y + 5;
        const edge = world.rayIntersect(down);
        if (edge) crossingHeight = Math.max(crossingHeight,edge.position.y);
      }
      anchor.y = crossingHeight;
      return true;
    }
    return false;
  }

  function wall(direction, height, range = .77, setback = 0) {
    ray.origin.copy(capsule.start).addScaledVector(direction, -setback);
    ray.origin.y += height;
    ray.direction.copy(direction);
    const hit = world.rayIntersect(ray);
    if (!hit || hit.distance > range + setback) return false;
    hit.triangle.getNormal(normal);
    return Math.abs(normal.y) < .32 && normal.dot(direction) < -.6 ? hit.distance - setback : false;
  }
  // A wide canopy may extend behind the head, outside the horizontal
  // probes. Follow its underside out to the leading edge before rising.
  const ledge = new Vector3();
  let underLedge = false;
  function overhead() {
    if (underLedge) {
      if (capsule.start.y - capsule.radius <= ledge.y) {
        return ledge.dot(inward) - capsule.start.dot(inward);
      }
      underLedge = false;
    }
    ray.origin.copy(capsule.end);
    ray.direction.set(0,1,0);
    const hit = world.rayIntersect(ray);
    if (!hit || hit.distance > capsule.radius + .28) return Infinity;
    ray.origin.copy(hit.position).addScaledVector(inward,-8);
    ray.origin.y += .04;
    ray.direction.copy(inward);
    const lip = world.rayIntersect(ray);
    if (!lip || lip.distance >= 8) return Infinity;
    ledge.copy(lip.position);
    underLedge = true;
    return lip.distance - 8;
  }

  function hook(forward) {
    ray.origin.copy(capsule.start);
    ray.origin.y += .85;
    for (const turn of [0, -.32, .32, -.65, .65]) {
      for (const slope of [1.2, .8, .52, .34, .22]) {
        const c = Math.cos(turn), s = Math.sin(turn);
        ray.direction.set(c*forward.x-s*forward.z, slope, s*forward.x+c*forward.z).normalize();
        const hit = world.rayIntersect(ray);
        if (!hit || hit.distance > 60 || hit.position.y < ray.origin.y + 3) continue;
        anchor.copy(hit.position);
        hasRoof = findRoof(hit);
        elapsed = 0;
        length = radial.subVectors(anchor, capsule.start).length();
        velocity.y = Math.max(velocity.y, 9);
        velocity.addScaledVector(ray.direction, 5);
        return true;
      }
    }
    return false;
  }
  function reset() {
    mode = '';
    finished = false;
    retry = coast = 0;
    rope.visible = false;
  }
  return {
    reset,
    get mode() { return mode; },
    get elevation() { return Math.asin(Math.min(1, radial.y)); },
    get coasting() { return coast > 0; },
    update(dt, held, forward, move, grounded) {
      retry -= dt;
      coast = grounded ? 0 : Math.max(0, coast - dt);
      if (!held) {
        finished = false;
        if (mode === 'swing') coast = .65;
        mode = '';
        retry = 0;
        return;
      }
      if (finished) return;
      if (!mode && retry <= 0) {
        retry = .18;
        if (wall(forward, .55, .68)) {
          inward.set(-normal.x, 0, -normal.z).normalize();
          underLedge = false;
          mode = 'climb';
        } else if (hook(forward)) mode = 'swing';
      }
      if (mode === 'climb') {
        // Sample at the feet, chest and above the head. Back away from
        // projecting ledges before the top sphere hits their underside.
        let gap = overhead();
        for (const y of [-.23, .57, 1.12, 1.36, 1.55]) {
          const d = wall(inward, y, 1.8, 1.5);
          if (d !== false) gap = Math.min(gap, d);
        }
        if (!Number.isFinite(gap)) {
          velocity.copy(inward).multiplyScalar(3.8);
          velocity.y = 4;
          mode = '';
          finished = true;
          coast = .45;
          return;
        }
        velocity.copy(inward).multiplyScalar(MathUtils.clamp((gap-clearance)*26,-5,2));
        velocity.y = gap < .4 ? 0 : 2.8;
        radial.copy(inward);
      } else if (mode === 'swing') {
        elapsed += dt;
        if (elapsed > 7) {
          mode = '';
          finished = true;
          return;
        }
        // Holding through the initial arc reels the player up the outside
        // of the wall. Only cross the edge once both feet are above it.
        if (hasRoof && elapsed > .38) {
          const start = capsule.start;
          const above = start.y - capsule.radius - crossingHeight;
          const over = above > .3;
          planar.subVectors(over ? roof : anchor, start).setY(0);
          if (!over) planar.addScaledVector(approach, -1.35);
          if (over && planar.length() < .32) {
            velocity.set(0,0,0);
            mode = '';
            finished = true;
            return;
          }
          radial.subVectors(anchor,start).normalize();
          velocity.copy(planar).multiplyScalar(4).clampLength(0,15);
          velocity.y = MathUtils.clamp((.75-above)*5,-3,12);
          return Math.atan2(-approach.x,-approach.z);
        }
        // Reel in under tension, leaving tangential velocity free.
        radial.subVectors(anchor, capsule.start);
        const distance = radial.length();
        if (distance < 2 || radial.y < 0) {
          mode = '';
          coast = retry = .4;
          return;
        }
        radial.normalize();
        length = Math.max(2, length - dt*8);
        const pull = Math.max(0, (distance-length)*55 - velocity.dot(radial)*8);
        velocity.addScaledVector(radial, dt*Math.min(95,pull))
          .addScaledVector(move, dt*10).clampLength(0,24);
      } else return;
      return Math.atan2(-radial.x, -radial.z);
    },
    draw(root, firstPerson) {
      rope.visible = mode === 'swing';
      if (!rope.visible) return;
      wristBone ??= root.getObjectByName('J_Bip_R_Hand');
      if (wristBone && !firstPerson) wristBone.getWorldPosition(hand);
      else root.localToWorld(hand.set(.28,1.32,-.45));
      rope.geometry.setFromPoints([hand, anchor]);
    }
  };
}

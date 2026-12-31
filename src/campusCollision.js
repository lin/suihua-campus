import { Octree } from 'three/examples/jsm/math/Octree.js';

// Keep Three's exact triangle tests and traversal. A spatial octree duplicates
// large terrain faces in every overlapping cell around fine railings. Instead
// partition by centroid and give each child bounds covering its entire faces.
export class CampusCollision extends Octree {
  split(level) {
    const faces = this.triangles;
    const { min, max } = this.bounds;
    let axis = 'x';
    for (const key of ['y', 'z']) {
      if (max[key] - min[key] > max[axis] - min[axis]) axis = key;
    }
    const sum = t => t.a[axis] + t.b[axis] + t.c[axis];
    const middle = faces.reduce((s, t) => s + sum(t), 0) / faces.length;
    const left = new CampusCollision();
    const right = new CampusCollision();
    for (const t of faces) (sum(t) < middle ? left : right).addTriangle(t);
    if (Math.min(left.triangles.length, right.triangles.length) < faces.length / 16) {
      // Bound recursion even for coincident centers and extreme outliers.
      for (const child of [left, right]) {
        child.bounds.makeEmpty();
        child.triangles.length = 0;
      }
      faces.forEach((t, i) => (i < faces.length / 2 ? left : right).addTriangle(t));
    }
    faces.length = 0;
    for (const child of [left, right]) {
      if (!child.triangles.length) continue;
      child.box = child.bounds.clone().expandByScalar(1e-5);
      this.subTrees.push(child);
      if (child.triangles.length > 16 && level < 32) child.split(level + 1);
    }
    return this;
  }
}

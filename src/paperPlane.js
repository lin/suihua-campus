import * as THREE from "three";

// All folds converge at the nose (-Z). Duplicate vertices for crisp creases.
export function createPaperPlane() {
  const vertices = [], colors = [];
  const nose = [0, .07, -1.25];
  function facet(a, b, c, tint) {
    vertices.push(...a, ...b, ...c);
    const rgb = new THREE.Color(tint).toArray();
    colors.push(...rgb, ...rgb, ...rgb);
  }
  for (const side of [-1, 1]) {
    const keel = [0, -.32, .84];
    const root = [side * .105, 0, .87];
    const stripe = [side * .87, .133, .668];
    const edge = [side * .94, .145, .65];
    const tip = [side * 1.04, .185, .63];
    const fold = [side * .31, .055, .14];
    facet(nose, keel, root, 0x93aed2);
    facet(nose, root, fold, 0xdce8fa);
    facet(root, stripe, fold, 0xfffdf4);
    facet(nose, fold, stripe, 0xf4f8ff);
    facet(nose, stripe, edge, 0xd82d40);
    facet(nose, edge, tip, 0x3268bf);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  const plane = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({
    vertexColors: true, side: THREE.DoubleSide, roughness: .92,
  }));
  plane.name = "PaperPlane";
  plane.castShadow = true;
  plane.visible = false;
  return plane;
}

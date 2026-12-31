import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * Architectural ground floodlights & facade wall-washers positioned ~2-3 m in front
 * of the Art Building, Main Teaching Building (G1), and Main Gate, matching the
 * Suihua No.1 High School night reference photographs.
 *
 * Coordinates below are defined in Blender metres [bx, by, bz] and converted to
 * Three.js world space [bx, bz, -by] when building fixtures and shader constants.
 */

// [bx, by, bz, aimBx, aimBy, reach, spread, r, g, b]
// Color RGB is linear pre-exposure multiplier (tuned for ACES Filmic at night exposure 4.6).
// Art Building north (-X) and south (+X) doors (Y 122-128): keep the door approaches clear.
const ART_UPLIGHTS = [
  // Corner pylon front (-X facing, wall X=93.40 -> lamps 2.4 m out at X=91.0)
  [91.0, 105.5, 0.05,  1, 0,  11.0, 1.9,  1.02, 1.03, 0.98],
  [91.0, 109.1, 0.05,  1, 0,  11.0, 1.9,  0.96, 0.97, 0.92],
  // West/south return wall of Art Building (facing -Y, wall Y=104.2 -> lamps 2.4 m out at Y=101.8)
  [96.6, 101.8, 0.05,  0, 1,  10.0, 2.3,  0.95, 0.96, 0.91],
  [104.5, 101.8, 0.05, 0, 1,  10.0, 2.3,  0.95, 0.96, 0.91],
  // Projecting SouthSolidBlock front (-X facing, wall X=94.60 -> lamps 2.4 m out at X=92.2)
  [92.2, 112.9, 0.05,  1, 0,  11.0, 2.0,  1.06, 1.07, 1.01],
  [92.2, 116.9, 0.05,  1, 0,  11.0, 2.0,  1.06, 1.07, 1.01],
  // Middle glass-bay vertical wall piers (-X facing, piers X=97.71 -> lamps 2.4 m out at X=95.3)
  [95.3, 132.0, 0.05,  1, 0,  10.5, 1.65, 1.08, 1.09, 1.02],
  [95.3, 134.8, 0.05,  1, 0,  10.5, 1.65, 1.05, 1.06, 1.00],
];

const ART_UPLIGHTS_S = [
  // Art Building South facade (+X facing, wall X=108.8 -> lamps 2.5 m out at X=111.3, aiming -X)
  [111.3, 106.5, 0.05, -1, 0,  11.5, 2.3,  1.00, 1.01, 0.96],
  [111.3, 112.5, 0.05, -1, 0,  11.5, 2.3,  1.00, 1.01, 0.96],
  [111.3, 118.5, 0.05, -1, 0,  11.5, 2.3,  1.00, 1.01, 0.96],
  [111.3, 131.9, 0.05, -1, 0,  11.5, 2.3,  1.00, 1.01, 0.96],
  [111.3, 138.0, 0.05, -1, 0,  11.5, 2.3,  1.00, 1.01, 0.96],
  [111.3, 144.0, 0.05, -1, 0,  11.5, 2.3,  1.00, 1.01, 0.96],
  [111.3, 150.0, 0.05, -1, 0,  11.5, 2.3,  1.00, 1.01, 0.96],
  [111.3, 154.5, 0.05, -1, 0,  11.5, 2.2,  0.96, 0.97, 0.92],
];

// Keep both north door approaches clear at Y=-6.50 and 88.40 (lights at ±5 m).
const G1_UPLIGHTS = [
  // South End Block front (-X facing, wall X=91.8 -> lamps 2.5 m out at X=89.3)
  [89.3, -11.5, 0.05,  1, 0,  12.0, 2.2,  0.92, 0.93, 0.90],
  [89.3,  -1.5, 0.05,  1, 0,  12.0, 2.2,  0.92, 0.93, 0.90],
  // South Wing front (-X facing, wall X=96.5 -> lamps 2.5 m out at X=94.0)
  [94.0,   6.0, 0.05,  1, 0,  12.5, 2.4,  0.96, 0.97, 0.93],
  [94.0,  12.5, 0.05,  1, 0,  12.5, 2.4,  0.96, 0.97, 0.93],
  [94.0,  19.0, 0.05,  1, 0,  12.5, 2.4,  0.96, 0.97, 0.93],
  [94.0,  25.5, 0.05,  1, 0,  12.5, 2.4,  0.96, 0.97, 0.93],
  // Central Pavilion flanking entrance portals (portals X=87.8 -> lamps 2.3 m out at X=85.5)
  [85.5,  31.5, 0.05,  1, 0,  12.0, 2.2,  1.04, 1.05, 1.00],
  [85.5,  50.4, 0.05,  1, 0,  12.0, 2.2,  1.04, 1.05, 1.00],
  // North Wing front (-X facing, wall X=96.5 -> lamps 2.5 m out at X=94.0)
  [94.0,  56.4, 0.05,  1, 0,  12.5, 2.4,  0.96, 0.97, 0.93],
  [94.0,  62.9, 0.05,  1, 0,  12.5, 2.4,  0.96, 0.97, 0.93],
  [94.0,  69.4, 0.05,  1, 0,  12.5, 2.4,  0.96, 0.97, 0.93],
  [94.0,  75.9, 0.05,  1, 0,  12.5, 2.4,  0.96, 0.97, 0.93],
  // North End Block front (-X facing, wall X=91.8 -> lamps 2.5 m out at X=89.3)
  [89.3,  83.4, 0.05,  1, 0,  12.0, 2.2,  0.92, 0.93, 0.90],
  [89.3,  93.4, 0.05,  1, 0,  12.0, 2.2,  0.92, 0.93, 0.90],
];

// Grade 1 Teaching Building South side (+X facing), original spacing
const G1_UPLIGHTS_S = [
  // South End Block rear (+X facing, wall X=107.4 -> lamps 2.5 m out at X=109.9)
  [109.9, -11.5, 0.05, -1, 0,  12.0, 2.2,  0.92, 0.93, 0.90],
  [109.9,  -6.5, 0.05, -1, 0,  12.0, 2.2,  0.92, 0.93, 0.90],
  [109.9,  -1.5, 0.05, -1, 0,  12.0, 2.2,  0.92, 0.93, 0.90],
  // South Wing rear (+X facing, wall X=110.9 -> lamps 2.5 m out at X=113.4)
  [113.4,   6.0, 0.05, -1, 0,  12.5, 2.4,  0.96, 0.97, 0.93],
  [113.4,  12.5, 0.05, -1, 0,  12.5, 2.4,  0.96, 0.97, 0.93],
  [113.4,  19.0, 0.05, -1, 0,  12.5, 2.4,  0.96, 0.97, 0.93],
  [113.4,  25.5, 0.05, -1, 0,  12.5, 2.4,  0.96, 0.97, 0.93],
  // Central Pavilion flanking south entrance portals (portals X=117.3 -> lamps 2.3 m out at X=119.6)
  [119.6,  31.5, 0.05, -1, 0,  12.0, 2.2,  1.04, 1.05, 1.00],
  [119.6,  50.4, 0.05, -1, 0,  12.0, 2.2,  1.04, 1.05, 1.00],
  // North Wing rear (+X facing, wall X=110.9 -> lamps 2.5 m out at X=113.4)
  [113.4,  56.4, 0.05, -1, 0,  12.5, 2.4,  0.96, 0.97, 0.93],
  [113.4,  62.9, 0.05, -1, 0,  12.5, 2.4,  0.96, 0.97, 0.93],
  [113.4,  69.4, 0.05, -1, 0,  12.5, 2.4,  0.96, 0.97, 0.93],
  [113.4,  75.9, 0.05, -1, 0,  12.5, 2.4,  0.96, 0.97, 0.93],
  // North End Block rear (+X facing, wall X=107.4 -> lamps 2.5 m out at X=109.9)
  [109.9,  83.4, 0.05, -1, 0,  12.0, 2.2,  0.92, 0.93, 0.90],
  [109.9,  88.4, 0.05, -1, 0,  12.0, 2.2,  0.92, 0.93, 0.90],
  [109.9,  93.4, 0.05, -1, 0,  12.0, 2.2,  0.92, 0.93, 0.90],
];

// Gate wall runs at ~-8.0 deg; outward street normal is (-0.140, -0.990) in Blender XY,
// so lamps aimed from street into the gate use aim = (+0.140, +0.990).
const GATE_UPLIGHTS = [
  // Left sloped wing wall: warm amber/orange uplight matching the reference night photo
  [-29.5,  -8.0, 0.03,  0.14,  0.99,  7.5, 3.2,  1.85, 0.80, 0.18],
  // Left gate tower front panel: crisp cool-white uplight washing up the stone shaft
  [-23.5, -11.6, 0.03,  0.14,  0.99, 11.2, 2.5,  1.25, 1.35, 1.42],
  // Center inscription wall ("绥化市第一中学"): 3 even white floodlights ~2.2 m out
  [ -5.1, -10.8, 0.03,  0.14,  0.99,  4.8, 2.4,  1.42, 1.43, 1.38],
  [ -1.6, -11.3, 0.03,  0.14,  0.99,  4.8, 2.4,  1.46, 1.47, 1.42],
  [  1.9, -11.8, 0.03,  0.14,  0.99,  4.8, 2.4,  1.42, 1.43, 1.38],
  // Center inscription wall rear motto subtle white wash
  [ -1.5,  -6.2, 0.03, -0.14, -0.99,  4.2, 3.6,  0.65, 0.67, 0.65],
  // Right guardhouse front, north pier & wing panel: crisp white uplights ~2.3 m out
  [ 17.6, -17.4, 0.03,  0.14,  0.99,  8.8, 2.4,  1.18, 1.21, 1.21],
  [ 20.6, -18.0, 0.03,  0.14,  0.99,  9.0, 2.5,  1.22, 1.25, 1.25],
  [ 26.8, -16.1, 0.03,  0.14,  0.99,  6.2, 2.4,  1.05, 1.08, 1.08],
];

// Upward spotlights seated on the left gate tower ledge (MainGate_LeftSpot) lighting the flared white crown
const GATE_CROWN_SPOTS = [
  [-25.38, -8.32, 10.56],
  [-21.06, -8.93, 10.56],
  [-24.75, -5.05, 10.56],
  [-20.55, -5.65, 10.56],
];

const ALL_GROUND_UPLIGHTS = [...ART_UPLIGHTS, ...ART_UPLIGHTS_S, ...G1_UPLIGHTS, ...G1_UPLIGHTS_S, ...GATE_UPLIGHTS];

function glslList(list) {
  return list.map(([bx, by, bz, ax, ay, reach, spread, r, g, b]) =>
    `uLight += evalUplight(uWPos, uWNorm, vec3(${bx.toFixed(2)}, ${(bz + 0.14).toFixed(2)}, ${(-by).toFixed(2)}), ` +
    `vec3(${ax.toFixed(3)}, 0.0, ${(-ay).toFixed(3)}), ${reach.toFixed(2)}, ${spread.toFixed(2)}, ` +
    `vec3(${r.toFixed(2)}, ${g.toFixed(2)}, ${b.toFixed(2)}));`
  ).join('\n          ');
}

function glslCrownSpots() {
  return GATE_CROWN_SPOTS.map(([bx, by, bz]) =>
    `uLight += evalCrownSpot(uWPos, uWNorm, vec3(${bx.toFixed(2)}, ${bz.toFixed(2)}, ${(-by).toFixed(2)}), vec3(2.0, 2.05, 2.15));`
  ).join('\n          ');
}

const UPLIGHT_GLSL_HELPERS = `
uniform float uUplightPower;
varying vec3 uWPos;
varying vec3 uWNorm;

vec3 evalUplight(vec3 pos, vec3 N, vec3 lp, vec3 aim, float reach, float spread, vec3 col) {
  vec3 toP = pos - lp;
  float dist = length(toP);
  if (dist > reach * 1.9) return vec3(0.0);
  vec3 dir = toP / max(dist, 0.001);
  // Wall surface must face the floodlight; allow gentle wrap for bevels/mullions, zero bleed through backs.
  float ndotl = smoothstep(-0.06, 0.42, dot(N, -dir));
  if (ndotl <= 0.001) return vec3(0.0);
  float fwd = dot(toP, aim);
  if (fwd < -0.25) return vec3(0.0);
  vec3 right = vec3(-aim.z, 0.0, aim.x);
  float side = abs(dot(toP, right));
  float up = max(0.0, toP.y);
  // Asymmetric architectural wall-washer beam widens naturally as it travels upward.
  float coneW = spread * (0.44 + 0.135 * up + 0.11 * max(0.0, fwd));
  float horizFall = exp(-(side * side) / (coneW * coneW));
  float depthFall = exp(-max(0.0, fwd - 2.65) * 0.48) * smoothstep(-0.15, 0.55, fwd);
  float vertFall = exp(-pow(up / reach, 1.50) * 2.15) * (0.62 + 0.38 * smoothstep(-0.05, 0.65, up));
  float atten = 1.0 / (1.0 + 0.042 * dist * dist);
  return col * ndotl * horizFall * depthFall * vertFall * atten;
}

vec3 evalCrownSpot(vec3 pos, vec3 N, vec3 lp, vec3 col) {
  vec3 toP = pos - lp;
  if (toP.y < -0.15 || toP.y > 2.4) return vec3(0.0);
  float dist = length(toP);
  if (dist > 4.6) return vec3(0.0);
  vec3 dir = toP / max(dist, 0.001);
  float facing = 0.32 + 0.68 * smoothstep(-0.15, 0.45, dot(N, -dir));
  float atten = exp(-dist * 0.62) / (1.0 + 0.18 * dist * dist);
  return col * facing * atten;
}
`;

const TARGET_MAT_RE = /^Mat_(G1Panels|G1Ivory|G1Porcelain|G1WhiteConcrete159|G1EyeSlat270|G1CanopySteel270|G1CurtainMull270|G1CurvedMull270|Main_Plinth|Main_TrimWhite|SeniorMasonry|CanopyWhite188|CanopyFlashing188|Art57_Ivory|Art57_Anodized|Granite_Steps|Plaza_|DormTread17|Gold_Text|GatePale23|GateRose23|GateSlate23|GateGranite201|GateRib23|GateEdge23|GateCut23|GateInlay23|GateWindowFrame165|InscriptionStone|Lawn_|Footpath_|Square_|Ground_Base|West_Road|Road_Asphalt)|^Gate108_/;

// Build once per batch. Local +Z is the optical axis, X is the hinge axis.
function floodlightGeometry() {
  const parts = [];
  const black = 0x15171a, edge = 0x202226, steel = 0x73767a;
  function add(geometry, color, x, y, z) {
    const part = geometry.index ? geometry.toNonIndexed() : geometry;
    part.deleteAttribute('uv');
    part.translate(x, y, z);
    const rgb = new T.Color(color);
    const colors = new Float32Array(part.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) rgb.toArray(colors, i);
    part.setAttribute('color', new T.BufferAttribute(colors, 3));
    parts.push(part);
  }
  function box(w, h, d, color, ...center) {
    add(new T.BoxGeometry(w, h, d), color, ...center);
  }
  function batch() {
    const geometry = mergeGeometries(parts);
    parts.length = 0;
    return geometry;
  }

  // Cast housing, cooling ribs and deep open bezel.
  box(.242, .158, .094, black, 0, 0, -.029);
  for (let i = -4; i <= 4; i++) box(.009, .14, .022, black, i * .024, 0, -.087);
  for (const side of [-1, 1]) {
    box(.28, .02, .088, black, 0, side * .09, .052);
    box(.025, .16, .088, black, side * .1275, 0, .052);
    box(.28, .02, .009, edge, 0, side * .09, .1005);
    box(.025, .16, .009, edge, side * .1275, 0, .1005);
    for (const top of [-1, 1]) {
      add(new T.CylinderGeometry(.006, .006, .002, 10).rotateX(Math.PI / 2),
        0x060708, side * .127, top * .09, .105);
    }
    add(new T.CylinderGeometry(.014, .014, .036, 8).rotateZ(Math.PI / 2),
      black, side * .137, 0, 0);
    add(new T.CylinderGeometry(.010, .010, .006, 6).rotateZ(Math.PI / 2),
      steel, side * .157, 0, 0);
  }

  // Four inward-facing reflector facets taper to a single LED substrate.
  const rim = (w, h, z) => [[-w,-h,z], [w,-h,z], [w,h,z], [-w,h,z]];
  const outer = rim(.115, .080, .096), inner = rim(.034, .026, .023);
  const facets = new T.BufferGeometry();
  const vertices = [];
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    vertices.push(...outer[i], ...outer[j], ...inner[j], ...outer[i], ...inner[j], ...inner[i]);
  }
  facets.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  facets.computeVertexNormals();
  add(facets, 0xd5d6d6, 0, 0, 0);
  box(.069, .053, .005, 0xf1f0ea, 0, 0, .0205);
  box(.041, .032, .001, 0xead580, 0, 0, .0235);
  const head = batch();

  // Fixed U bracket. The two mounting slots remain open through the foot.
  for (const side of [-1, 1]) {
    box(.009, .215, .036, black, side * .148, .1075, 0);
    box(.305, .009, .012, black, 0, .0045, side * .023);
    box(.049, .009, .034, black, side * .128, .0045, 0);
  }
  box(.080, .009, .034, black, 0, .0045, 0);
  return { head, bracket: batch() };
}

/**
 * Installs both:
 * 1) Physical ground-mounted floodlight housings, glowing lens faces, lens sprites & subtle ground spill pools
 * 2) Localized GLSL wall-washer shading on Art Building, Main Teaching Building (G1), and Main Gate materials
 *
 * Returns an update(lit) callback for applyState().
 */
export function installFacadeUplights(campus, glowGroup, softDiskTex, powerUniform, isMobile = false) {
  // --- 1. Physical ground floodlight housings (always visible, compact charcoal fixtures) ---
  const fixtureGroup = new T.Group();
  fixtureGroup.name = 'FacadeFloodlightFixtures';
  campus.add(fixtureGroup);

  const count = ALL_GROUND_UPLIGHTS.length;
  const bodyMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.45 });
  const lensMat = new T.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });

  const { head, bracket } = floodlightGeometry();
  const bodyMesh = new T.InstancedMesh(head, bodyMat, count);
  const bracketMesh = new T.InstancedMesh(bracket, bodyMat, count);
  const lensMesh = new T.InstancedMesh(new T.PlaneGeometry(0.23, 0.11), lensMat, count);
  lensMesh.name = 'FacadeFloodlightLenses';

  const poolWhiteMat = new T.MeshBasicMaterial({
    map: softDiskTex,
    color: 0xeaf2ff,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    fog: true,
  });
  const poolAmberMat = new T.MeshBasicMaterial({
    map: softDiskTex,
    color: 0xffaa44,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    fog: true,
  });
  const lensHaloWhite = new T.SpriteMaterial({
    map: softDiskTex,
    color: 0xf0f6ff,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    fog: false,
  });
  const lensHaloAmber = new T.SpriteMaterial({
    map: softDiskTex,
    color: 0xffae4a,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    fog: false,
  });

  const dummy = new T.Object3D();
  const whitePools = [];
  const amberPools = [];

  ALL_GROUND_UPLIGHTS.forEach(([bx, by, bz, ax, ay, , spread, r, g, b], i) => {
    const tx = bx, ty = bz, tz = -by;
    const aimX = ax, aimZ = -ay;
    const yaw = Math.atan2(aimX, aimZ); // local +Z points along (aimX, 0, aimZ)
    const isAmber = r > b * 2.0;

    // Fixed bracket
    dummy.position.set(tx, ty, tz);
    dummy.rotation.set(0, yaw, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    bracketMesh.setMatrixAt(i, dummy.matrix);

    // Tilted floodlight head aiming upward (~52 deg) at facade
    dummy.position.set(tx, ty + 0.21, tz);
    dummy.rotation.order = 'YXZ';
    dummy.rotation.set(-0.90, yaw, 0);
    dummy.updateMatrix();
    bodyMesh.setMatrixAt(i, dummy.matrix);

    // Emissive glass face slightly forward of housing (+Z in local tilted frame)
    const fwd = new T.Vector3(0, 0, 0.106).applyEuler(dummy.rotation);
    dummy.position.set(tx + fwd.x, ty + 0.21 + fwd.y, tz + fwd.z);
    dummy.updateMatrix();
    lensMesh.setMatrixAt(i, dummy.matrix);
    lensMesh.setColorAt(i, new T.Color(isAmber ? 0xffb85c : 0xf4f8ff));

    // Soft additive lens halo sprite at night
    const sp = new T.Sprite(isAmber ? lensHaloAmber : lensHaloWhite);
    sp.position.set(tx + fwd.x * 1.4, ty + 0.26 + fwd.y, tz + fwd.z * 1.4);
    sp.scale.setScalar(isAmber ? 1.15 : 0.92);
    glowGroup.add(sp);

    // Ground bounce pool shifted ~1.1 m toward wall base
    const poolInfo = { x: tx + aimX * 1.1, y: ty + 0.035, z: tz + aimZ * 1.1, s: Math.max(4.4, spread * 1.75) };
    if (isAmber) amberPools.push(poolInfo);
    else whitePools.push(poolInfo);
  });

  if (lensMesh.instanceColor) lensMesh.instanceColor.needsUpdate = true;
  fixtureGroup.add(bodyMesh, bracketMesh);
  glowGroup.add(lensMesh);

  if (whitePools.length) {
    const meshW = new T.InstancedMesh(new T.PlaneGeometry(1, 1), poolWhiteMat, whitePools.length);
    whitePools.forEach(({ x, y, z, s }, i) => {
      meshW.setMatrixAt(i, new T.Matrix4().makeRotationX(-Math.PI / 2).scale(new T.Vector3(s, s, 1)).setPosition(x, y, z));
    });
    glowGroup.add(meshW);
  }
  if (amberPools.length) {
    const meshA = new T.InstancedMesh(new T.PlaneGeometry(1, 1), poolAmberMat, amberPools.length);
    amberPools.forEach(({ x, y, z, s }, i) => {
      meshA.setMatrixAt(i, new T.Matrix4().makeRotationX(-Math.PI / 2).scale(new T.Vector3(s, s, 1)).setPosition(x, y, z));
    });
    glowGroup.add(meshA);
  }

  // Tiny white halo sprites on the 4 gate crown ledge spots
  for (const [bx, by, bz] of GATE_CROWN_SPOTS) {
    const sp = new T.Sprite(lensHaloWhite);
    sp.position.set(bx, bz + 0.16, -by);
    sp.scale.setScalar(1.35);
    glowGroup.add(sp);
  }

  // --- 2. Localized GLSL Wall-Washer Shader Injection (desktop only; avoids 20-30s mobile shader compile stall) ---
  if (!isMobile) {
  const artBlock = glslList(ART_UPLIGHTS);
  const artSouthBlock = glslList(ART_UPLIGHTS_S);
  const g1Block = glslList(G1_UPLIGHTS);
  const g1SouthBlock = glslList(G1_UPLIGHTS_S);
  const gateBlock = glslList(GATE_UPLIGHTS);
  const crownBlock = glslCrownSpots();

  const seen = new Set();
  campus.traverse(({ material: m }) => {
    if (!m || seen.has(m) || !TARGET_MAT_RE.test(m.name || '')) return;
    seen.add(m);
    const isMetallicInlay = m.name === 'Mat_GateInlay23' || m.name === 'Mat_Gold_Text';
    const isSoffit = m.name === 'Gate108_Soffit' || m.name === 'Gate108_Aluminium' || m.name === 'Gate108_Fold';
    const prevCompile = m.onBeforeCompile;
    const prevKey = m.customProgramCacheKey;
    const tag = isMetallicInlay ? 'inlay' : isSoffit ? 'soffit' : 'wall';
    m.customProgramCacheKey = () => `${prevKey ? prevKey.call(m) : 'std'}_uplight285_${tag}`;
    m.onBeforeCompile = (shader, renderer) => {
      if (prevCompile) prevCompile.call(m, shader, renderer);
      shader.uniforms.uUplightPower = powerUniform;
      shader.vertexShader = `
        varying vec3 uWPos;
        varying vec3 uWNorm;
      ` + shader.vertexShader.replace('#include <begin_vertex>', `
        #include <begin_vertex>
        uWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        uWNorm = normalize(mat3(modelMatrix) * objectNormal);
      `);
      const albedoExpr = isMetallicInlay
        ? 'max(diffuseColor.rgb, vec3(0.55, 0.38, 0.16))'
        : isSoffit
          ? 'max(diffuseColor.rgb, vec3(0.75, 0.78, 0.82))'
          : 'diffuseColor.rgb';
      shader.fragmentShader = UPLIGHT_GLSL_HELPERS + shader.fragmentShader.replace('#include <opaque_fragment>', `
        if (uUplightPower > 0.01 && uWPos.y < 21.5) {
          vec3 uLight = vec3(0.0);
          // Zone 1a: Art Building North/West (Blender X in [88..106], Y in [99..142] -> Three.js Z in [-142..-99])
          if (uWPos.x > 88.0 && uWPos.x < 106.0 && uWPos.z < -99.0 && uWPos.z > -142.0) {
            ${artBlock}
          }
          // Zone 1b: Art Building South (Blender X in [105..116], Y in [101..159] -> Three.js Z in [-159..-101])
          if (uWPos.x > 105.0 && uWPos.x < 116.0 && uWPos.z < -101.0 && uWPos.z > -159.0) {
            ${artSouthBlock}
          }
          // Zone 2a: Main Teaching Building G1 North (Blender X in [83..103], Y in [-18..99] -> Three.js Z in [-99..18])
          if (uWPos.x > 83.0 && uWPos.x < 103.0 && uWPos.z < 18.0 && uWPos.z > -99.0) {
            ${g1Block}
          }
          // Zone 2b: Main Teaching Building G1 South (Blender X in [103..124], Y in [-18..99] -> Three.js Z in [-99..18])
          if (uWPos.x > 103.0 && uWPos.x < 124.0 && uWPos.z < 18.0 && uWPos.z > -99.0) {
            ${g1SouthBlock}
          }
          // Zone 3: Main Gate (Blender X in [-40..33], Y in [-21..0] -> Three.js Z in [0..21])
          if (uWPos.x > -40.0 && uWPos.x < 33.0 && uWPos.z > 0.0 && uWPos.z < 21.0) {
            ${gateBlock}
            if (uWPos.y > 10.2 && uWPos.x < -18.5 && uWPos.x > -27.5) {
              ${crownBlock}
            }
          }
          outgoingLight += (${albedoExpr}) * uLight * uUplightPower;
        }
        #include <opaque_fragment>
      `);
    };
    m.needsUpdate = true;
  });
  }

  return function updateUplights(lit) {
    poolWhiteMat.opacity = lit * 0.24;
    poolAmberMat.opacity = lit * 0.28;
    lensHaloWhite.opacity = lit * 0.42;
    lensHaloAmber.opacity = lit * 0.50;
  };
}

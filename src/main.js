import { constrainParking } from './squareParking.js';
import { campusShadows } from './campusShadows.js';
import bins from './data/bins174.json';
import { cinematic } from './cinematic.js';
import { gateClock } from './gateClock.js';
import { benches } from './benches.js';
import { basketballGame } from './basketball.js';
import { vegetation } from './vegetation.js';
import { photoDetails } from './photoDetails.js';
import { groundFinish, groundView } from './ground.js';
import { createTrackDust } from './trackDust.js';
import { traversal } from './traversal.js';
import { dressUniform } from './uniform.js';
import { studentAppearance } from './studentAppearance.js';
import { studentRig } from './studentRig.js';
import { lighting } from './lighting.js';
import { memories, MEMORIES_ENABLED } from './memories.js';
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/examples/jsm/loaders/DRACOLoader.js";
import { Octree } from "three/examples/jsm/math/Octree.js";
import { Capsule } from "three/examples/jsm/math/Capsule.js";

// ---------------------------------------------------------------------------
// Constants & Spawn Configuration (Blender Y-up export: glTF.z = -Blender.y)
// ---------------------------------------------------------------------------
// Main Gate is at Blender Y = -9 (Three.js z = +9); Left gate is open beside the guardhouse tower (X ~ -13).
// Spawn OUTSIDE the Main Gate on the Forecourt at (-13.0, 0.25, 22.0) looking North (-Z) through the open left gate!
const SPAWN_POS = groundView
  ? new THREE.Vector3(groundView[0],groundView[2],-groundView[1])
  : new THREE.Vector3(-13.0, 0.25, 22.0);
const SPAWN_YAW = groundView?.[3] ?? 0.0; // 0 rad -> facing -Z (North toward Main Gate & Central Sculpture Plaza)

const GRAVITY = 20.0;
const WALK_SPEED = 5.8;
const RUN_SPEED = 11.2;
const FLY_SPEED = 14.0;
const FLY_FAST_SPEED = 28.0;
const FLY_VERT_SPEED = 10.5;
const JUMP_VELOCITY = 7.4;
const STEPS_PER_FRAME = 5;
const CAPSULE_RADIUS = 0.32;
// Keep the existing world scale after shortening hip-to-ankle length by 15%.
const PLAYER_HEIGHT = 1.579;
const FIRST_PERSON_EYE_H = 1.499;

// ---------------------------------------------------------------------------
// Renderer, Scene & Camera
// ---------------------------------------------------------------------------
const isMobileDevice = /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || window.innerWidth <= 820 || matchMedia("(pointer:coarse)").matches;

const container = document.getElementById("canvas-container");
const renderer = new THREE.WebGLRenderer({
  antialias: true,
  powerPreference: isMobileDevice ? "default" : "high-performance",
});
const hdr = renderer.extensions.has("EXT_color_buffer_float") || renderer.extensions.has("EXT_color_buffer_half_float");
renderer.setPixelRatio(Math.min(window.devicePixelRatio, isMobileDevice ? 1.5 : 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.outputColorSpace = THREE.SRGBColorSpace;
container.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x87ceeb);
scene.fog = new THREE.FogExp2(0xdbeafe, 0.00045);

const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.18, 1000);

// ---------------------------------------------------------------------------
// Real PureSky Blue Sky & Clouds Dome (exported from kloofendal_48d_partly_cloudy_puresky_4k.exr)
// ---------------------------------------------------------------------------
const sunDir = new THREE.Vector3();
const phi = THREE.MathUtils.degToRad(90 - 44);
const theta = THREE.MathUtils.degToRad(142);
sunDir.setFromSphericalCoords(1, phi, theta);

// Hemisphere + Ambient fill so shaded facades remain bright & airy
const hemiLight = new THREE.HemisphereLight(0xd4eeff, 0x8ea378, 0.85);
hemiLight.position.set(0, 120, 0);
scene.add(hemiLight);

const ambientLight = new THREE.AmbientLight(0xffffff, 0.30);
scene.add(ambientLight);

// Primary Sunlight with player-centered crisp shadow frustum
const sunLight = new THREE.DirectionalLight(0xfffaf0, 2.4);
sunLight.castShadow = true;
const shadowRes = isMobileDevice ? 1024 : 2048;
sunLight.shadow.mapSize.set(shadowRes, shadowRes);
sunLight.shadow.camera.near = 10;
sunLight.shadow.camera.far = 360;
const shadowExtent = 75;
sunLight.shadow.camera.left = -shadowExtent;
sunLight.shadow.camera.right = shadowExtent;
sunLight.shadow.camera.top = shadowExtent;
sunLight.shadow.camera.bottom = -shadowExtent;
sunLight.shadow.bias = -0.0005;
sunLight.shadow.normalBias = 0.03;
scene.add(sunLight);
scene.add(sunLight.target);

// ---------------------------------------------------------------------------
// Stylized Smooth 3D Student Character (1.70m, Authentic Suihua No.1 High School
// Royal-Blue + White-Stripe + Crimson-Shoulder Tracksuit Uniform & ID Badge!)
// ---------------------------------------------------------------------------
function createStudentCharacter() {
  const root = new THREE.Group();

  const matSkin = new THREE.MeshStandardMaterial({ color: 0xf4c7a1, roughness: 0.68 });
  const matHair = new THREE.MeshStandardMaterial({ color: 0x1b1f27, roughness: 0.78 });
  const matUniformBlue = new THREE.MeshStandardMaterial({ color: 0x1a53b8, roughness: 0.58 });
  const matUniformWhite = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.62 });
  const matUniformRed = new THREE.MeshStandardMaterial({ color: 0xc82333, roughness: 0.56 });
  const matPantsBlue = new THREE.MeshStandardMaterial({ color: 0x18479e, roughness: 0.66 });
  const matShoeWhite = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.50 });
  const matShoeSole = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.75 });
  const matEye = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.25 });

  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  // Smooth Legs with white tracksuit side stripe & rounded sneakers (hip pivot at y = 0.76)
  function makeLeg(xOffset) {
    const pivot = new THREE.Group();
    pivot.position.set(xOffset, 0.76, 0);

    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.082, 0.48, 8, 14), matPantsBlue);
    leg.position.y = -0.34;
    leg.castShadow = true;
    pivot.add(leg);

    // Classic white vertical side stripe down the outer tracksuit pant leg
    const sideSign = Math.sign(xOffset);
    const stripe = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.46, 6, 8), matUniformWhite);
    stripe.position.set(sideSign * 0.072, -0.34, 0);
    pivot.add(stripe);

    // Rounded sneaker
    const shoeUpper = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.10, 6, 12), matShoeWhite);
    shoeUpper.rotation.x = Math.PI / 2;
    shoeUpper.position.set(0, -0.68, -0.035);
    shoeUpper.castShadow = true;
    pivot.add(shoeUpper);

    const shoeSole = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.076, 0.035, 12), matShoeSole);
    shoeSole.scale.set(1.0, 1.0, 1.45);
    shoeSole.position.set(0, -0.73, -0.03);
    pivot.add(shoeSole);

    return pivot;
  }

  const leftLeg = makeLeg(-0.105);
  const rightLeg = makeLeg(0.105);
  bodyGroup.add(leftLeg, rightLeg);

  // Sculpted Tracksuit Torso (Royal Blue with White V-collar, White side panels, Zipper & Chest ID Badge)
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.195, 0.165, 0.56, 16), matUniformBlue);
  torso.scale.set(1.12, 1.0, 0.68);
  torso.position.y = 1.04;
  torso.castShadow = true;
  bodyGroup.add(torso);

  // Rounded hips / jacket hem
  const jacketHem = new THREE.Mesh(new THREE.SphereGeometry(0.175, 16, 12), matUniformBlue);
  jacketHem.scale.set(1.08, 0.55, 0.68);
  jacketHem.position.y = 0.78;
  bodyGroup.add(jacketHem);

  // Rounded upper chest / shoulders
  const shoulders = new THREE.Mesh(new THREE.SphereGeometry(0.20, 16, 12), matUniformBlue);
  shoulders.scale.set(1.18, 0.52, 0.68);
  shoulders.position.y = 1.30;
  shoulders.castShadow = true;
  bodyGroup.add(shoulders);

  // Bold White diagonal side/shoulder tracksuit stripes (left & right front + back, per real uniform photo!)
  for (const side of [-1, 1]) {
    const sideStripe = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.44, 6, 10), matUniformWhite);
    sideStripe.position.set(side * 0.185, 1.05, 0.0);
    sideStripe.rotation.z = side * -0.08;
    bodyGroup.add(sideStripe);

    // White front/back shoulder yoke accent
    const shoulderWhite = new THREE.Mesh(new THREE.CapsuleGeometry(0.038, 0.16, 6, 10), matUniformWhite);
    shoulderWhite.position.set(side * 0.165, 1.29, 0.0);
    shoulderWhite.rotation.z = side * 0.42;
    bodyGroup.add(shoulderWhite);
  }

  // White undershirt V-neck & blue collar
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.10, 0.08, 14), matUniformBlue);
  collar.position.y = 1.34;
  bodyGroup.add(collar);

  const vNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.04, 0.11, 12), matUniformWhite);
  vNeck.position.set(0, 1.31, -0.075);
  bodyGroup.add(vNeck);

  // Front white zipper line
  const zipper = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.48, 0.015), matUniformWhite);
  zipper.position.set(0, 1.02, -0.125);
  bodyGroup.add(zipper);

  // Iconic Left-Chest Student ID Badge (胸牌: white card with small red photo square!)
  const badgeCard = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.046, 0.008), matUniformWhite);
  badgeCard.position.set(0.085, 1.13, -0.128);
  bodyGroup.add(badgeCard);
  const badgePhoto = new THREE.Mesh(new THREE.BoxGeometry(0.020, 0.026, 0.010), matUniformRed);
  badgePhoto.position.set(0.066, 1.13, -0.129);
  bodyGroup.add(badgePhoto);

  // Smooth Arms with White Shoulder Strip + Signature Crimson Red Upper-Sleeve Patch!
  function makeArm(xOffset) {
    const pivot = new THREE.Group();
    pivot.position.set(xOffset, 1.28, 0);
    const sideSign = Math.sign(xOffset);

    // Blue sleeve
    const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.062, 0.36, 8, 12), matUniformBlue);
    sleeve.position.y = -0.22;
    sleeve.castShadow = true;
    pivot.add(sleeve);

    // White upper-shoulder sleeve panel (per real uniform photo)
    const upperWhite = new THREE.Mesh(new THREE.CylinderGeometry(0.066, 0.068, 0.10, 12), matUniformWhite);
    upperWhite.position.y = -0.04;
    pivot.add(upperWhite);

    // Signature Crimson Red chevron band on upper sleeve!
    const redBand = new THREE.Mesh(new THREE.CylinderGeometry(0.067, 0.067, 0.085, 12), matUniformRed);
    redBand.position.y = -0.125;
    pivot.add(redBand);

    // White outer sleeve stripe
    const armStripe = new THREE.Mesh(new THREE.CapsuleGeometry(0.015, 0.32, 4, 8), matUniformWhite);
    armStripe.position.set(sideSign * 0.056, -0.22, 0);
    pivot.add(armStripe);

    // Rounded hand
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.052, 10, 10), matSkin);
    hand.position.y = -0.46;
    pivot.add(hand);

    return pivot;
  }

  const leftArm = makeArm(-0.275);
  const rightArm = makeArm(0.275);
  bodyGroup.add(leftArm, rightArm);

  // Smooth Neck & Rounded Head (y = 1.38 .. 1.70, facing -Z)
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.062, 0.10, 12), matSkin);
  neck.position.y = 1.38;
  bodyGroup.add(neck);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.145, 18, 16), matSkin);
  head.scale.set(0.96, 1.05, 0.98);
  head.position.y = 1.54;
  head.castShadow = true;
  bodyGroup.add(head);

  // Sculpted Hair Cap + Back Hair + Bangs
  const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.154, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.58), matHair);
  hairCap.position.set(0, 1.555, 0.012);
  hairCap.rotation.x = -0.18;
  hairCap.castShadow = true;
  bodyGroup.add(hairCap);

  const hairBack = new THREE.Mesh(new THREE.SphereGeometry(0.148, 16, 12), matHair);
  hairBack.scale.set(0.95, 0.85, 0.65);
  hairBack.position.set(0, 1.52, 0.065);
  bodyGroup.add(hairBack);

  // Subtle Ears
  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), matSkin);
    ear.scale.set(0.55, 1.0, 0.8);
    ear.position.set(side * 0.138, 1.53, 0.0);
    bodyGroup.add(ear);
  }

  // Eyes facing -Z
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.017, 10, 10), matEye);
  eyeL.position.set(-0.052, 1.545, -0.132);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.052;
  bodyGroup.add(eyeL, eyeR);

  return { root, bodyGroup, leftLeg, rightLeg, leftArm, rightArm };
}

const student = createStudentCharacter();
scene.add(student.root);

// ---------------------------------------------------------------------------
// Physics State: Official Three.js Octree + Capsule
// ---------------------------------------------------------------------------
const worldOctree = new Octree();
let worldReady = false;
let updateClock, updateDetails, updateGrass;

const playerCollider = new Capsule(
  new THREE.Vector3(SPAWN_POS.x, SPAWN_POS.y + CAPSULE_RADIUS, SPAWN_POS.z),
  new THREE.Vector3(SPAWN_POS.x, SPAWN_POS.y + PLAYER_HEIGHT - CAPSULE_RADIUS, SPAWN_POS.z),
  CAPSULE_RADIUS
);
const playerVelocity = new THREE.Vector3();
const floorNormal = new THREE.Vector3(0, 1, 0);
const parkour = traversal(scene, worldOctree, playerCollider, playerVelocity);
const updateTrackDust = createTrackDust(scene);
const seatController = benches();
const bball = basketballGame(scene);
let lastHorizSpeed = 0;
let playerOnFloor = false;
let airborneTime = 0;
let visualFeetY = SPAWN_POS.y;
let smoothSlopeGrade = 0;

let cameraYaw = SPAWN_YAW;
let cameraPitch = 0.22; // slight downward look in 3rd-person
let characterYaw = SPAWN_YAW;
let isFirstPerson = false;
let isFlying = false;
let landing = false;
let liftTime = 0;
let flightCamera = 0;
let flightBank = 0;
let clearance = Infinity;
let walkCycle = 0;

// Optional Custom Rigged Cartoon/Anime Avatar Loader (/student.glb)
// Drop any rigged Mixamo / Ready Player Me / VRoid .glb at web-walkthrough/public/student.glb!
let customAvatarMixer = null;
let customAvatarActions = {};
let activeAvatarAction = null;

function playAvatarAnim(stateName) {
  if (!customAvatarMixer) return;
  const next = customAvatarActions[stateName] || customAvatarActions.idle || Object.values(customAvatarActions)[0];
  if (next && next !== activeAvatarAction) {
    if (activeAvatarAction) activeAvatarAction.fadeOut(0.18);
    next.reset().fadeIn(0.18).play();
    activeAvatarAction = next;
  }
}

let animateStudent = null;

function mountAvatar(gltf) {
  const av = gltf.scene;
  av.updateMatrixWorld(true);
  if (!gltf.animations.length && av.getObjectByName('J_Bip_C_Hips')) {
    studentAppearance(av);
    av.updateMatrixWorld(true);
    animateStudent = studentRig(av);
    animateStudent(1, 0, {});
    av.updateMatrixWorld(true);
    bball.attachHands(av.getObjectByName('J_Bip_R_Hand'), av.getObjectByName('J_Bip_L_Hand'));
  }
  const box = new THREE.Box3().setFromObject(av);
  const h = box.max.y - box.min.y;
  if (h > 0.05) {
    const s = PLAYER_HEIGHT / h;
    av.scale.setScalar(s);
    av.updateMatrixWorld(true);
    box.setFromObject(av);
    av.position.y -= box.min.y;
  }
  dressUniform(av, renderer);
  av.traverse((c) => {
    if (c.isMesh) {
      c.castShadow = true;
      c.receiveShadow = true;
    }
  });
  // Rotate 180° if avatar faces +Z by default (standard glTF/Mixamo convention -> our character faces -Z)
  av.rotation.y = Math.PI;
  student.bodyGroup.visible = false;
  student.root.add(av);

  if (gltf.animations && gltf.animations.length > 0) {
    customAvatarMixer = new THREE.AnimationMixer(av);
    for (const clip of gltf.animations) {
      const n = clip.name.toLowerCase();
      const act = customAvatarMixer.clipAction(clip);
      if (n.includes("idle") || n.includes("stand")) customAvatarActions.idle = act;
      else if (n.includes("run") || n.includes("sprint")) customAvatarActions.run = act;
      else if (n.includes("walk")) customAvatarActions.walk = act;
      else if (n.includes("jump") || n.includes("fly") || n.includes("fall")) customAvatarActions.jump = act;
      else if (!customAvatarActions.idle) customAvatarActions.idle = act;
    }
    playAvatarAnim("idle");
  }
}

// ---------------------------------------------------------------------------
// Load Campus GLB (with Offline Local Draco Decoder)
// ---------------------------------------------------------------------------
const loadingOverlay = document.getElementById("loading-overlay");
const loadingBar = document.getElementById("loading-bar-fill");
const loadingStatus = document.getElementById("loading-status");
const loadingBytes = document.getElementById("loading-bytes");
const loadingTrack = document.querySelector(".loading-bar-track");
const loadingRetry = document.getElementById("loading-retry");
loadingRetry.addEventListener("click", () => window.location.reload());
function setDownloadProgress(percent) {
  loadingTrack.setAttribute("aria-valuenow", String(Math.round(percent)));
  loadingBar.style.width = `${percent}%`;
}
function showLoadingError(message) {
  loadingStatus.textContent = message;
  loadingOverlay.setAttribute("aria-busy", "false");
  loadingRetry.hidden = false;
  setDownloadProgress(Number(loadingTrack.getAttribute("aria-valuenow")) || 0);
}

const BASE = import.meta.env.BASE_URL;
const dracoLoader = new DRACOLoader();
dracoLoader.setDecoderPath(`${BASE}draco/`);
// Use JS decoder on mobile to avoid iOS Safari / WeChat WebView WASM worker hangs over LAN HTTP
if (isMobileDevice) {
  dracoLoader.setDecoderConfig({ type: "js" });
  dracoLoader.setWorkerLimit(1);
} else {
  dracoLoader.setWorkerLimit(2);
}

const gltfLoader = new GLTFLoader();
gltfLoader.setDRACOLoader(dracoLoader);
gltfLoader.loadAsync(`${BASE}student.glb`).then(mountAvatar).catch(error => {
  console.warn('校服角色加载失败，使用默认人物', error);
});

// Only feed the lightweight merged Terrain & SolidStructure meshes into Octree (<6k tris -> <150ms even on mobile!)
const COLLIDER_MESH_PATTERN = /Campus_Terrain|Campus_SolidStructure|Props_SoccerGoal_/i;

gltfLoader.load(
  `${BASE}campus.glb?v=${Date.now()}`,
  (gltf) => {
    setDownloadProgress(100);
    loadingStatus.textContent = "正在准备校园…";

    const campus = gltf.scene;
    campusRoot = campus;
    const shadeRoots=groundFinish(campus,renderer);
    const collisionGroup = new THREE.Group();
    let colliderCount = 0;

    campus.traverse((child) => {
      if (child.isMesh) {
        // At dusk the 3 mm paint layer and flat slabs self-shadow in bands.
        // Keep receiving shadows from the hoops, posts and nearby trees.
        child.castShadow = !['Mat_SillShade14','Slabs75','Chalk75','CourtWire75'].includes(child.material?.name) &&
          (!isMobileDevice || /SolidStructure|FacadeDetails/i.test(child.name));
        child.receiveShadow = true;
        if (child.material && child.material.map) {
          child.material.map.anisotropy = isMobileDevice ? 2 : 4;
        }
        const checkName = `${child.name} ${child.parent?.name || ""}`;
        // The narrow steel shafts are separate from the collidable granite bases.
        if (COLLIDER_MESH_PATTERN.test(checkName) || child.material?.name === 'Flag195_Brushed') {
          const clone = child.clone();
          child.updateWorldMatrix(true, false);
          clone.matrixAutoUpdate = false;
          clone.matrix.copy(child.matrixWorld);
          clone.matrixWorld.copy(child.matrixWorld);
          collisionGroup.add(clone);
          colliderCount++;
        }
      }
    });

    scene.add(campus);
    setupLights(campus);
    updateClock=gateClock(campus, setupLights.getMinutes);
    updateDetails=photoDetails(scene,campus);

    // Yield 60ms so mobile browsers paint "构建校园物理碰撞体…" before Octree build
    setTimeout(async () => {
      try {
        if (colliderCount > 0) {
          // Thresholds live only in the physics group. Coordinates use Blender XY.
          // Keep the open leaves, landings and exterior walkways accessible.
          const thresholds = [
            // x, y, width in X, depth in Y, bottom, top
            [-168.25, 65.43, 1.50, .14, 1.60, 4.52], // 连廊西入口
            [-177.5625, 131.07, 4.61, .14, 1.60, 4.62], // 热水房
            ...[90.333, 104.333].map(y => [-185.07, y, .14, 1.90, 2.40, 4.65]), // 高一寝室旁
            ...[134.42, 153.6].map(x => [x, 151.48, 2.04, .14, -.40, 1.96]), // 操场旁
          ];
          for (const [x,y,w,d,bottom,top] of thresholds) {
            const stop = new THREE.Mesh(new THREE.BoxGeometry(w, top-bottom, d));
            stop.position.set(x, (bottom+top)/2, -y);
            collisionGroup.add(stop);
          }
          worldOctree.fromGraphNode(collisionGroup);
        } else {
          worldOctree.fromGraphNode(campus);
        }
        resetPlayer();
        loadingStatus.textContent = "正在准备植被与光影…";
        const plants = vegetation(scene,campus,isMobileDevice,shadeRoots,sunDir,sunLight);
        updateGrass = plants.update;
        await plants.ready;
        updateShadows(0, student.root.position, sunDir, true, setupLights.state.playing);
        await renderFrame.warm?.();
        worldReady = true;
        setDownloadProgress(100);
        loadingStatus.textContent = "校园已就绪";
        loadingOverlay.setAttribute("aria-busy", "false");
        setTimeout(() => loadingOverlay.classList.add("hidden"), 350);


      } catch (e) {
        console.error("Octree build error:", e);
        showLoadingError("校园准备失败，请重新加载");
      }
    }, 60);
  },
  (xhr) => {
    const loaded = (xhr.loaded / 1_000_000).toFixed(1);
    if (xhr.total > 0) {
      const ratio = Math.min(1, xhr.loaded / xhr.total);
      setDownloadProgress(ratio * 100);
      loadingBytes.textContent = `${loaded}/${(xhr.total / 1_000_000).toFixed(1)}M 已加载`;
      loadingStatus.textContent = ratio === 1 ? "正在准备校园…" : "正在加载校园…";
    } else {
      // Some hosts omit Content-Length: never invent a total or percentage.
      loadingBytes.textContent = `${loaded}M 已加载`;
      loadingStatus.textContent = "正在加载校园…";
    }
  },
  (err) => {
    console.error("Failed to load /campus.glb:", err);
    showLoadingError("加载失败，请检查网络后重试");
  }
);

// ---------------------------------------------------------------------------
// Input Handling (WASD, Shift, Space, V, R, Mouse Drag & Pointer Lock)
// ---------------------------------------------------------------------------
const keyStates = {};
let campusRoot = null;
const setupLights = lighting(scene,sunLight,sunDir,hemiLight,ambientLight,isMobileDevice,hdr);
const updateShadows = campusShadows(scene, sunLight, isMobileDevice, [student.root, bball.ball]);
const renderFrame = cinematic(renderer,scene,camera,[student.root,bball.ball],isMobileDevice,hdr);
const album = memories(scene,camera,student.root);

// ---------------------------------------------------------------------------
// High-Resolution Clean Screenshot Export (No UI, No Character)
// ---------------------------------------------------------------------------
const screenshotBtn = document.getElementById("screenshot-btn");
const screenshotLabel = document.getElementById("screenshot-label");
let screenshotBusy = false;
let screenshotResetTimer = null;

function buildScreenshotFilename() {
  const clockText = (document.getElementById("env-trigger-text")?.textContent || "12:30")
    .trim()
    .replace(":", "");
  const now = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  return `suihua-yizhong-${clockText}-${stamp}.png`;
}

function captureCleanHighResScreenshot() {
  if (screenshotBusy) return;
  screenshotBusy = true;
  if (screenshotResetTimer) {
    clearTimeout(screenshotResetTimer);
    screenshotResetTimer = null;
  }
  if (screenshotBtn) {
    screenshotBtn.disabled = true;
    screenshotBtn.dataset.state = "busy";
  }
  if (screenshotLabel) screenshotLabel.textContent = "导出中…";

  requestAnimationFrame(() => {
    const prevPixelRatio = renderer.getPixelRatio();
    const prevSize = new THREE.Vector2();
    renderer.getSize(prevSize);
    const prevStudentVisible = student.root.visible;
    const hideBall = Boolean(bball.holding && bball.ball);
    const prevBallVisible = bball.ball ? bball.ball.visible : true;

    const vw = Math.max(1, window.innerWidth);
    const vh = Math.max(1, window.innerHeight);
    const maxDim = Math.min(isMobileDevice ? 2560 : 3840, renderer.capabilities.maxTextureSize || 4096);
    const maxExportPixels = isMobileDevice ? 2560 * 1440 : 3840 * 2160;
    const longEdge = Math.max(vw, vh, 1);
    const exportScale = Math.min(maxDim / longEdge, Math.sqrt(maxExportPixels / Math.max(1, vw * vh)));
    const targetW = Math.max(1, Math.round(vw * exportScale));
    const targetH = Math.max(1, Math.round(vh * exportScale));

    let outCanvas = null;
    try {
      student.root.visible = false;
      if (hideBall) bball.ball.visible = false;

      renderer.setPixelRatio(1);
      renderer.setSize(targetW, targetH, false);
      renderFrame(targetW * targetH);

      outCanvas = document.createElement("canvas");
      outCanvas.width = targetW;
      outCanvas.height = targetH;
      const ctx = outCanvas.getContext("2d");
      if (!ctx) throw new Error("2D canvas context unavailable");
      ctx.drawImage(renderer.domElement, 0, 0, targetW, targetH);
    } catch (err) {
      console.error("High-res screenshot capture failed:", err);
      outCanvas = null;
    } finally {
      student.root.visible = prevStudentVisible;
      if (hideBall && bball.ball) bball.ball.visible = prevBallVisible;
      renderer.setPixelRatio(prevPixelRatio);
      renderer.setSize(prevSize.x, prevSize.y, false);
      renderFrame();
    }

    const finishUi = (ok) => {
      screenshotBusy = false;
      if (screenshotBtn) {
        screenshotBtn.disabled = false;
        screenshotBtn.dataset.state = ok ? "done" : "";
      }
      if (screenshotLabel) screenshotLabel.textContent = ok ? "已保存" : "截屏";
      if (ok) {
        screenshotResetTimer = setTimeout(() => {
          if (screenshotBtn) screenshotBtn.dataset.state = "";
          if (screenshotLabel) screenshotLabel.textContent = "截屏";
          screenshotResetTimer = null;
        }, 1600);
      }
    };

    if (!outCanvas) {
      finishUi(false);
      return;
    }

    const filename = buildScreenshotFilename();
    const triggerDownload = (href, revoke) => {
      const a = document.createElement("a");
      a.href = href;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      if (revoke) setTimeout(() => URL.revokeObjectURL(href), 1500);
    };

    if (outCanvas.toBlob) {
      outCanvas.toBlob((blob) => {
        if (blob) {
          triggerDownload(URL.createObjectURL(blob), true);
          finishUi(true);
        } else {
          try {
            triggerDownload(outCanvas.toDataURL("image/png"), false);
            finishUi(true);
          } catch (err) {
            console.error("Screenshot dataURL fallback failed:", err);
            finishUi(false);
          }
        }
      }, "image/png");
    } else {
      try {
        triggerDownload(outCanvas.toDataURL("image/png"), false);
        finishUi(true);
      } catch (err) {
        console.error("Screenshot dataURL export failed:", err);
        finishUi(false);
      }
    }
  });
}

screenshotBtn?.addEventListener("click", (e) => {
  e.stopPropagation();
  captureCleanHighResScreenshot();
});
let memoryEditor = null;
if (import.meta.env.DEV && MEMORIES_ENABLED) {
  import('./memoryEditor.js').then(({ initMemoryEditor }) => {
    initMemoryEditor({
      scene,
      camera,
      domElement: renderer.domElement,
      album,
      getCampus: () => campusRoot,
      getPlayerPos: () => feetPosVec,
      teleportTo: (pos) => {
        if (!Array.isArray(pos) || pos.length < 3) return;
        const tx = pos[0];
        const ty = pos[1];
        const tz = pos[2] + 3.2;
        playerCollider.start.set(tx, ty + CAPSULE_RADIUS, tz);
        playerCollider.end.set(tx, ty + PLAYER_HEIGHT - CAPSULE_RADIUS, tz);
        playerVelocity.set(0, 0, 0);
        visualFeetY = ty;
        updateCharacterAndCamera(0.016);
      },
    }).then((ed) => {
      memoryEditor = ed;
    });
  });
}
let isDragging = false;
let lastMouseX = 0;
let lastMouseY = 0;

const viewBadge = document.getElementById("view-badge");
const flyBadge = document.getElementById("fly-badge");
const btnFly = document.getElementById("btn-fly");
const btnView = document.getElementById("btn-view");
const btnReset = document.getElementById("btn-reset");

// Mobile / Portrait HUD elements
const mobileFlyBadge = document.getElementById("mobile-fly-badge");
const mBtnView = document.getElementById("m-btn-view");
const mBtnReset = document.getElementById("m-btn-reset");
const mBtnFly = document.getElementById("m-btn-fly");
const mFlyLabel = document.getElementById("m-fly-label");
const mBtnJump = document.getElementById("m-btn-jump");
const mJumpLabel = document.getElementById("m-jump-label");
const mBtnDown = document.getElementById("m-btn-down");
const joyZone = document.getElementById("joy-zone");
const joyBase = document.getElementById("joy-base");
const joyKnob = document.getElementById("joy-knob");

const touchState = {
  joyX: 0,
  joyY: 0,
  joyRun: false,
  jumpHeld: false,
  downHeld: false,
  joyPointerId: null,
  lookPointerId: null,
  lookLastX: 0,
  lookLastY: 0,
};

function hapticTap() {
  try {
    navigator.vibrate?.(10);
  } catch {}
}

const grip = document.getElementById('m-btn-grip');
function holdGrip(held) {
  touchState.grip = held;
  grip.classList.toggle('pressed', held);
}
grip.addEventListener('pointerdown', e => {
  e.preventDefault();
  grip.setPointerCapture(e.pointerId);
  holdGrip(true);
  hapticTap();
});
grip.addEventListener('lostpointercapture', () => holdGrip(false));
window.addEventListener('blur', () => {
  for (const key in keyStates) keyStates[key] = false;
  holdGrip(false);
  touchState.lookPointerId = null;
  isDragging = false;
});

function setColliderFeet(x, y, z) {
  playerCollider.start.set(x, y + CAPSULE_RADIUS, z);
  playerCollider.end.set(x, y + PLAYER_HEIGHT - CAPSULE_RADIUS, z);
}

function sitOnBench() {
  if (isFlying || parkour.mode || !seatController.sit()) return false;
  playerVelocity.set(0, 0, 0);
  playerOnFloor = true;
  airborneTime = 0;
  floorNormal.set(0, 1, 0);
  return true;
}

function standUpFromBench() {
  const out = seatController.stand();
  if (!out) return false;
  setColliderFeet(out.x, out.y + 0.02, out.z);
  playerVelocity.set(0, 0, 0);
  playerOnFloor = true;
  airborneTime = 0;
  floorNormal.set(0, 1, 0);
  return true;
}

if (seatController.button) {
  seatController.button.addEventListener('click', (e) => {
    e.stopPropagation();
    hapticTap();
    if (seatController.sitting) standUpFromBench();
    else sitOnBench();
  });
}

function toggleFlightMode(forceState) {
  parkour.reset();
  if (seatController.sitting) standUpFromBench();
  holdGrip(false);
  // Explicit state changes are teleports or contact. F toggles a guided descent.
  if (typeof forceState === "boolean") {
    isFlying = forceState;
    landing = false;
    liftTime = 0;
  } else if (isFlying) {
    landing = !landing;
    liftTime = 0;
  } else {
    isFlying = true;
    liftTime = playerOnFloor ? .62 : 0;
    playerOnFloor = false;
    bball.cancelIfBlocked(feetPosVec, characterYaw);
  }
  grip.style.display = isFlying ? "none" : "";
  const action = landing ? "悬停" : isFlying ? "降落" : "飞行";
  document.getElementById("flight-action").textContent = action;
  document.getElementById("space-action").textContent = isFlying ? "上升" : "跳跃";
  document.getElementById("grip-key").style.display = isFlying ? "none" : "";
  document.getElementById("descend-key").style.display = isFlying ? "" : "none";
  if (flyBadge) flyBadge.style.display = isFlying ? "inline-flex" : "none";
  if (btnFly) btnFly.textContent = action + " (F)";
  if (mobileFlyBadge) mobileFlyBadge.style.display = isFlying ? "inline-flex" : "none";
  if (mBtnFly) mBtnFly.classList.toggle("active-flight", isFlying);
  if (mFlyLabel) mFlyLabel.textContent = action;
  if (mJumpLabel) mJumpLabel.textContent = isFlying ? "上升" : "跳跃";
  if (!isFlying) touchState.downHeld = false;
  if (mBtnDown) mBtnDown.style.display = isFlying ? "flex" : "none";
}

function toggleCameraMode() {
  isFirstPerson = !isFirstPerson;
  student.root.visible = !isFirstPerson;
  if (viewBadge) viewBadge.textContent = isFirstPerson ? "第一人称" : "第三人称";
  if (mBtnView) mBtnView.textContent = isFirstPerson ? "第三人称" : "第一人称";
  cameraPitch = THREE.MathUtils.clamp(cameraPitch, isFirstPerson ? -1.1 : -0.35, 1.15);
}

if (groundView) {
  toggleCameraMode();
  cameraPitch = groundView[4];
}

function goToBasketballCourt() {
  seatController.reset();
  if (isFlying) toggleFlightMode(false);
  parkour.reset();
  setColliderFeet(-12.9, 0.06, -148.6);
  playerVelocity.set(0, 0, 0);
  floorNormal.set(0, 1, 0);
  visualFeetY = 0.06;
  smoothSlopeGrade = 0;
  cameraYaw = 0;
  cameraPitch = isFirstPerson ? 0.05 : 0.24;
  characterYaw = 0;
  feetPosVec.set(-12.9, 0.06, -148.6);
  bball.toggleBall(feetPosVec, characterYaw);
}

document.getElementById("m-btn-court").addEventListener("click", goToBasketballCourt);
const btnCourt = document.getElementById("btn-court");
if (btnCourt) btnCourt.addEventListener("click", goToBasketballCourt);

function resetPlayer() {
  seatController.reset();
  bball.cancelIfBlocked(feetPosVec, characterYaw);
  toggleFlightMode(groundView?.[5] === true);
  setColliderFeet(SPAWN_POS.x, SPAWN_POS.y, SPAWN_POS.z);
  playerVelocity.set(0, 0, 0);
  floorNormal.set(0, 1, 0);
  visualFeetY = SPAWN_POS.y;
  smoothSlopeGrade = 0;
  cameraYaw = SPAWN_YAW;
  cameraPitch = isFirstPerson ? (groundView?.[4] ?? 0.0) : 0.22;
  characterYaw = SPAWN_YAW;
}

if (btnFly) {
  btnFly.addEventListener("click", (e) => {
    e.stopPropagation();
    toggleFlightMode();
  });
}

if (btnView) {
  btnView.addEventListener("click", (e) => {
    e.stopPropagation();
    toggleCameraMode();
  });
}

if (btnReset) {
  btnReset.addEventListener("click", (e) => {
    e.stopPropagation();
    resetPlayer();
  });
}

// Mobile Topbar & Action Cluster Listeners (multi-touch safe)
if (mBtnView) {
  mBtnView.addEventListener("click", (e) => {
    e.stopPropagation();
    hapticTap();
    toggleCameraMode();
  });
}
if (mBtnReset) {
  mBtnReset.addEventListener("click", (e) => {
    e.stopPropagation();
    hapticTap();
    resetPlayer();
  });
}
if (mBtnFly) {
  mBtnFly.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    e.stopPropagation();
    hapticTap();
    toggleFlightMode();
  });
}
if (mBtnJump) {
  const setJump = (on) => {
    touchState.jumpHeld = on;
    mBtnJump.classList.toggle("pressed", on);
  };
  mBtnJump.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    e.stopPropagation();
    hapticTap();
    mBtnJump.setPointerCapture?.(e.pointerId);
    setJump(true);
  });
  mBtnJump.addEventListener("pointerup", () => setJump(false));
  mBtnJump.addEventListener("pointercancel", () => setJump(false));
}
if (mBtnDown) {
  const setDown = (on) => {
    touchState.downHeld = on;
    mBtnDown.classList.toggle("pressed", on);
  };
  mBtnDown.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    e.stopPropagation();
    hapticTap();
    mBtnDown.setPointerCapture?.(e.pointerId);
    setDown(true);
  });
  mBtnDown.addEventListener("pointerup", () => setDown(false));
  mBtnDown.addEventListener("pointercancel", () => setDown(false));
}

// Left Thumb Virtual Joystick (smooth 360° analog walk + push-to-rim auto sprint!)
if (joyZone && joyBase && joyKnob) {
  const JOY_MAX_R = 44;
  const updateJoyFromPoint = (clientX, clientY) => {
    const rect = joyBase.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > JOY_MAX_R) {
      dx = (dx / dist) * JOY_MAX_R;
      dy = (dy / dist) * JOY_MAX_R;
    }
    joyKnob.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;
    const normDist = Math.min(1, dist / JOY_MAX_R);
    touchState.joyX = normDist > 0.12 ? dx / JOY_MAX_R : 0;
    touchState.joyY = normDist > 0.12 ? -dy / JOY_MAX_R : 0; // up = +forward
    touchState.joyRun = normDist > 0.84;
  };

  const resetJoy = () => {
    touchState.joyPointerId = null;
    touchState.joyX = 0;
    touchState.joyY = 0;
    touchState.joyRun = false;
    joyBase.classList.remove("active");
    joyKnob.style.transform = "translate3d(0, 0, 0)";
  };

  joyZone.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (touchState.joyPointerId !== null) return;
    touchState.joyPointerId = e.pointerId;
    joyZone.setPointerCapture?.(e.pointerId);
    joyBase.classList.add("active");
    updateJoyFromPoint(e.clientX, e.clientY);
  });
  joyZone.addEventListener("pointermove", (e) => {
    if (e.pointerId !== touchState.joyPointerId) return;
    e.preventDefault();
    updateJoyFromPoint(e.clientX, e.clientY);
  });
  joyZone.addEventListener("pointerup", (e) => {
    if (e.pointerId === touchState.joyPointerId) resetJoy();
  });
  window.addEventListener("blur", resetJoy);
  joyZone.addEventListener("lostpointercapture", e => {
    if (e.pointerId === touchState.joyPointerId) resetJoy();
  });
  joyZone.addEventListener("pointercancel", (e) => {
    if (e.pointerId === touchState.joyPointerId) resetJoy();
  });
}

// Multi-Touch Free Camera Look on the 3D Canvas (works simultaneously with left joystick!)
renderer.domElement.addEventListener("pointerdown", (e) => {
  if (e.pointerType !== "touch") return;
  if (touchState.lookPointerId !== null) return;
  renderer.domElement.setPointerCapture(e.pointerId);
  touchState.lookPointerId = e.pointerId;
  touchState.lookLastX = e.clientX;
  touchState.lookLastY = e.clientY;
});
renderer.domElement.addEventListener("pointermove", (e) => {
  if (e.pointerType !== "touch" || e.pointerId !== touchState.lookPointerId) return;
  const dx = e.clientX - touchState.lookLastX;
  const dy = e.clientY - touchState.lookLastY;
  touchState.lookLastX = e.clientX;
  touchState.lookLastY = e.clientY;
  cameraYaw -= dx * 0.0058;
  cameraPitch = THREE.MathUtils.clamp(
    cameraPitch + dy * 0.0046,
    isFirstPerson ? -1.1 : -0.35,
    1.15
  );
});
const releaseTouchLook = (e) => {
  if (e.pointerId === touchState.lookPointerId) touchState.lookPointerId = null;
};
renderer.domElement.addEventListener("pointerup", releaseTouchLook);
renderer.domElement.addEventListener("pointercancel", releaseTouchLook);
renderer.domElement.addEventListener("lostpointercapture", releaseTouchLook);

window.addEventListener("keydown", (e) => {
  if (album.dialog?.open) return;
  if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
  if (e.code === 'KeyE') {
    if (seatController.sitting) { standUpFromBench(); return; }
    if (seatController.hasNearby && sitOnBench()) return;
    if (bball.pickupIfNear(feetPosVec)) return;
    album.open();
    return;
  }
  if (e.code === 'KeyB' && !e.repeat) {
    if (!seatController.sitting && !isFlying && !parkour.mode) {
      bball.toggleBall(feetPosVec, characterYaw);
    }
    return;
  }
  if (e.code === 'KeyJ' && !e.repeat) {
    if (bball.holding && !seatController.sitting && !isFlying && !parkour.mode) {
      bball.startShoot(feetPosVec, characterYaw);
    }
    return;
  }
  if (seatController.sitting && ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
    standUpFromBench();
  }
  const wasDown = Boolean(keyStates[e.code]);
  keyStates[e.code] = true;
  if (e.code === "KeyF" && !wasDown && !e.repeat) toggleFlightMode();
  if (e.code === "KeyV" && !wasDown) toggleCameraMode();
  if (e.code === "KeyR" && !wasDown) resetPlayer();
  if (e.code === "Space") e.preventDefault();
});

window.addEventListener("keyup", (e) => {
  keyStates[e.code] = false;
  if (e.code === 'KeyJ' && bball.charging) {
    bball.releaseShoot(feetPosVec, characterYaw);
  }
});

renderer.domElement.addEventListener("contextmenu", (e) => {
  if (bball.holding) e.preventDefault();
});

let mouseDownX = 0;
let mouseDownY = 0;
const markerClickRaycaster = new THREE.Raycaster();
const markerClickNDC = new THREE.Vector2();

renderer.domElement.addEventListener("mousedown", (e) => {
  if (e.button === 0) {
    isDragging = true;
    lastMouseX = e.clientX;
    lastMouseY = e.clientY;
    mouseDownX = e.clientX;
    mouseDownY = e.clientY;
  } else if (e.button === 2 && bball.holding && !seatController.sitting && !isFlying && !parkour.mode) {
    e.preventDefault();
    bball.startShoot(feetPosVec, characterYaw);
  }
});

renderer.domElement.addEventListener("dblclick", () => {
  if (memoryEditor?.isPicking?.()) return;
  if (document.pointerLockElement !== renderer.domElement) {
    renderer.domElement.requestPointerLock?.();
  }
});

window.addEventListener("mouseup", (e) => {
  if (e.button === 0) {
    const wasClick = isDragging && Math.hypot(e.clientX - mouseDownX, e.clientY - mouseDownY) < 5;
    isDragging = false;
    if (
      wasClick &&
      e.target === renderer.domElement &&
      !memoryEditor?.isPicking?.() &&
      document.pointerLockElement !== renderer.domElement &&
      !album.dialog?.open
    ) {
      const rect = renderer.domElement.getBoundingClientRect();
      markerClickNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      markerClickNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      markerClickRaycaster.setFromCamera(markerClickNDC, camera);
      const clickedMemory = album.pickMarkerAt(markerClickRaycaster);
      if (clickedMemory) album.open(clickedMemory);
    }
  }
  if (e.button === 2 && bball.charging) {
    bball.releaseShoot(feetPosVec, characterYaw);
  }
});

window.addEventListener("mousemove", (e) => {
  const sensitivity = 0.0028;
  if (document.pointerLockElement === renderer.domElement) {
    cameraYaw -= e.movementX * sensitivity;
    cameraPitch += e.movementY * sensitivity;
  } else if (isDragging) {
    const dx = e.clientX - lastMouseX;
    const dy = e.clientY - lastMouseY;
    lastMouseX = e.clientX;
    lastMouseY = e.clientY;
    cameraYaw -= dx * sensitivity * 1.4;
    cameraPitch += dy * sensitivity * 1.4;
  } else {
    return;
  }
  const minPitch = isFirstPerson ? -1.2 : -0.28;
  const maxPitch = isFirstPerson ? 1.2 : 1.15;
  cameraPitch = THREE.MathUtils.clamp(cameraPitch, minPitch, maxPitch);
});

window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ---------------------------------------------------------------------------
// Movement, Stair-Friendly Octree Collision & Character Animation
// ---------------------------------------------------------------------------
const forwardVec = new THREE.Vector3();
const sideVec = new THREE.Vector3();
const moveDir = new THREE.Vector3();

function getForwardVector() {
  forwardVec.set(-Math.sin(cameraYaw), 0, -Math.cos(cameraYaw)).normalize();
  return forwardVec;
}

function getSideVector() {
  sideVec.set(Math.cos(cameraYaw), 0, -Math.sin(cameraYaw)).normalize();
  return sideVec;
}

function lerpAngle(a, b, t) {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

function handleControls(dt) {
  moveDir.set(0, 0, 0);
  if (keyStates["KeyW"] || keyStates["ArrowUp"]) moveDir.add(getForwardVector());
  if (keyStates["KeyS"] || keyStates["ArrowDown"]) moveDir.sub(getForwardVector());
  if (keyStates["KeyD"] || keyStates["ArrowRight"]) moveDir.add(getSideVector());
  if (keyStates["KeyA"] || keyStates["ArrowLeft"]) moveDir.sub(getSideVector());

  // Blend in smooth 360° mobile virtual joystick input when keyboard isn't steering
  if (moveDir.lengthSq() < 0.001 && (Math.abs(touchState.joyX) > 0.01 || Math.abs(touchState.joyY) > 0.01)) {
    moveDir.addScaledVector(getForwardVector(), touchState.joyY);
    moveDir.addScaledVector(getSideVector(), touchState.joyX);
  }

  const isMoving = moveDir.lengthSq() > 0.001;
  const isRunning = Boolean(keyStates["ShiftLeft"] || keyStates["ShiftRight"] || touchState.joyRun);

  if (seatController.sitting) {
    if (isMoving || keyStates["Space"] || touchState.jumpHeld) {
      standUpFromBench();
    } else {
      playerVelocity.set(0, 0, 0);
      characterYaw = lerpAngle(characterYaw, seatController.yaw, Math.min(1, 14 * dt));
      return;
    }
  }

  if (isFlying) {
    const flySpeed = landing ? WALK_SPEED : isRunning ? FLY_FAST_SPEED : FLY_SPEED;
    if (isMoving) moveDir.normalize();
    const response = isMoving ? 4.6 : 6;
    playerVelocity.x = THREE.MathUtils.damp(playerVelocity.x, moveDir.x * flySpeed, response, dt);
    playerVelocity.z = THREE.MathUtils.damp(playerVelocity.z, moveDir.z * flySpeed, response, dt);
    const speed = Math.hypot(playerVelocity.x, playerVelocity.z);
    let turn = 0;
    if (speed > .5) {
      const yaw = Math.atan2(-playerVelocity.x, -playerVelocity.z);
      // Include steering intent while momentum is still catching up.
      const steering = isMoving ? Math.sin(Math.atan2(-moveDir.x, -moveDir.z) - characterYaw) : 0;
      turn = THREE.MathUtils.clamp(steering + 1.6 * Math.sin(yaw - characterYaw), -1, 1)
        * Math.min(1, speed / 7);
      characterYaw = lerpAngle(characterYaw, yaw, 1 - Math.exp(-8 * dt));
    }
    flightBank = THREE.MathUtils.damp(flightBank, turn, 6, dt);

    const up = keyStates.Space || touchState.jumpHeld;
    const down = keyStates.KeyC || keyStates.KeyQ || touchState.downHeld;
    if (up && landing) toggleFlightMode();
    if (up || down) liftTime = 0;
    liftTime = Math.max(0, liftTime - dt);
    const rise = FLY_VERT_SPEED * (isRunning ? 1.6 : 1);
    // Ease out the initial lift and flare above the actual surface, including roofs.
    const descent = Math.min(landing ? 7 : rise, 1.25 + 2.4 * clearance);
    const targetY = up ? rise : down || landing ? -descent :
      5 * THREE.MathUtils.smoothstep(liftTime, 0, .36);
    playerVelocity.y = THREE.MathUtils.damp(playerVelocity.y, targetY, targetY < 0 ? 9 : 7, dt);
    return;
  }

  if ((bball.charging || bball.jumping) && bball.desiredYaw.active) {
    characterYaw = lerpAngle(characterYaw, bball.desiredYaw.yaw, Math.min(1, 14 * dt));
    playerVelocity.x *= Math.exp(-10 * dt);
    playerVelocity.z *= Math.exp(-10 * dt);
    return;
  }

  if (worldReady) {
    if (isMoving) moveDir.normalize();
    const yaw = parkour.update(dt, keyStates.KeyG || touchState.grip,
      getForwardVector(), moveDir, playerOnFloor);
    if (yaw !== undefined) {
      characterYaw = lerpAngle(characterYaw, yaw, 1 - Math.exp(-15*dt));
      playerOnFloor = false;
      return;
    }
    if (parkour.coasting) {
      playerVelocity.addScaledVector(moveDir, 9*dt);
      return;
    }
  }
  const targetSpeed = isRunning ? RUN_SPEED : WALK_SPEED;

  if (isMoving) {
    moveDir.normalize();
    const accel = playerOnFloor ? 38.0 : 12.0;
    playerVelocity.x = THREE.MathUtils.lerp(playerVelocity.x, moveDir.x * targetSpeed, Math.min(1, accel * dt));
    playerVelocity.z = THREE.MathUtils.lerp(playerVelocity.z, moveDir.z * targetSpeed, Math.min(1, accel * dt));

    // Smoothly turn student toward travel direction
    const desiredYaw = Math.atan2(-moveDir.x, -moveDir.z);
    characterYaw = lerpAngle(characterYaw, desiredYaw, Math.min(1, 14 * dt));
  } else {
    const damping = Math.exp((playerOnFloor ? -12 : -2.5) * dt);
    playerVelocity.x *= damping;
    playerVelocity.z *= damping;
  }

  if (playerOnFloor && (keyStates["Space"] || touchState.jumpHeld)) {
    playerVelocity.y = JUMP_VELOCITY;
    playerOnFloor = false;
  }
}

// Stair & slope traversal helpers: step up risers, follow slopes tangentially,
// and snap smoothly onto downward stairs/slopes without airborne jitter.
const stepRay = new THREE.Ray(new THREE.Vector3(), new THREE.Vector3(0, -1, 0));
const snapRay = new THREE.Ray(new THREE.Vector3(), new THREE.Vector3(0, -1, 0));
const stepProbe = playerCollider.clone();
const stepOffset = new THREE.Vector3();
const stepDir = new THREE.Vector3();
const stepHitNormal = new THREE.Vector3();
const deltaPos = new THREE.Vector3();
const feetPosVec = new THREE.Vector3();
const MIN_FLOOR_NORMAL_Y = 0.52;
const MAX_STEP_UP = 0.34;
const MAX_STEP_DOWN = 0.38;

function tryStepUp(normal, wasOnFloor) {
  if (isFlying || !wasOnFloor || playerVelocity.y > 0.1 || normal.y > 0.88) return false;
  const horizSpeed = Math.hypot(playerVelocity.x, playerVelocity.z);
  lastHorizSpeed = horizSpeed;
  if (horizSpeed > 0.05) {
    stepDir.set(playerVelocity.x / horizSpeed, 0, playerVelocity.z / horizSpeed);
  } else {
    stepDir.set(-normal.x, 0, -normal.z);
    if (stepDir.lengthSq() < 1e-4) return false;
    stepDir.normalize();
  }
  if (normal.x * stepDir.x + normal.z * stepDir.z >= -0.05) return false;

  for (const reach of [CAPSULE_RADIUS + 0.04, CAPSULE_RADIUS + 0.15]) {
    stepRay.origin.copy(playerCollider.start).addScaledVector(stepDir, reach);
    stepRay.origin.y += MAX_STEP_UP - CAPSULE_RADIUS;
    const hit = worldOctree.rayIntersect(stepRay);
    if (!hit || hit.distance <= 0.001 || hit.distance >= MAX_STEP_UP - 0.005) continue;
    hit.triangle.getNormal(stepHitNormal);
    if (stepHitNormal.y < 0.62) continue;

    const rise = MAX_STEP_UP - hit.distance + 0.003;
    stepOffset.set(stepDir.x * 0.025, rise, stepDir.z * 0.025);
    stepProbe.copy(playerCollider);
    stepProbe.translate(stepOffset);
    const obstruction = worldOctree.capsuleIntersect(stepProbe);
    if (obstruction) {
      if (obstruction.depth > 0.018 || obstruction.normal.y < 0.62) continue;
      stepProbe.translate(obstruction.normal.multiplyScalar(obstruction.depth));
    }
    playerCollider.copy(stepProbe);
    playerVelocity.y = 0;
    playerOnFloor = true;
    floorNormal.copy(stepHitNormal);
    return true;
  }
  return false;
}

function trySnapToGround() {
  snapRay.origin.copy(playerCollider.start);
  const hit = worldOctree.rayIntersect(snapRay);
  if (!hit) return false;
  const drop = hit.distance - CAPSULE_RADIUS;
  if (drop <= 0.001 || drop > MAX_STEP_DOWN) return false;
  hit.triangle.getNormal(stepHitNormal);
  if (stepHitNormal.y < MIN_FLOOR_NORMAL_Y) return false;

  stepOffset.set(0, -(drop - 0.002), 0);
  playerCollider.translate(stepOffset);
  const res = worldOctree.capsuleIntersect(playerCollider);
  if (res && res.depth >= 1e-5) {
    if (res.normal.y >= MIN_FLOOR_NORMAL_Y) {
      playerCollider.translate(res.normal.multiplyScalar(res.depth));
    } else {
      // Undo snap if it pushed into a steep side wall
      playerCollider.translate(stepOffset.negate());
      return false;
    }
  }
  playerOnFloor = true;
  floorNormal.copy(stepHitNormal);
  playerVelocity.y = 0;
  return true;
}

// The narrow triangles around the tapered chimney can push a capsule sideways
// at the seams. Keep the lower sphere tangent to the round concrete base.
function constrainChimneyBase() {
  const {x, y, z} = playerCollider.start;
  if (y > 4.6 || y < 1.6 || Math.abs(x + 144) > 2 || Math.abs(z + 148) > 2) return;
  const radius = 1.4 - (y - 1.6) * .21 / 2.82 + CAPSULE_RADIUS + .004;
  const distance = Math.hypot(x + 144, z + 148);
  if (distance >= radius) return;
  stepOffset.set(distance ? x + 144 : 1, 0, z + 148).normalize();
  const inward = playerVelocity.dot(stepOffset);
  if (inward < 0) playerVelocity.addScaledVector(stepOffset, -inward);
  playerCollider.translate(stepOffset.multiplyScalar(radius - distance));
}

function resolvePlayerCollisions(wasOnFloor) {
  constrainChimneyBase();
  constrainParking(playerCollider,playerVelocity,CAPSULE_RADIUS,stepOffset);
  // Bins share a dense decorative mesh. Resolve their cylindrical footprint separately.
  for (const [bx, by, base] of bins) {
    const {x,y,z} = playerCollider.start;
    if (y - CAPSULE_RADIUS >= base + .925 || playerCollider.end.y + CAPSULE_RADIUS <= base) continue;
    const dx = x - bx, dz = z + by;
    const distance = Math.hypot(dx, dz);
    const radius = .306 + CAPSULE_RADIUS;
    if (distance >= radius) continue;
    stepOffset.set(distance ? dx : 1, 0, dz).normalize();
    const inward = playerVelocity.dot(stepOffset);
    if (inward < 0) playerVelocity.addScaledVector(stepOffset, -inward);
    playerCollider.translate(stepOffset.multiplyScalar(radius - distance));
  }
  seatController.collide(playerCollider, playerVelocity);
  playerOnFloor = false;

  for (let pass = 0; pass < 2; pass++) {
    const result = worldOctree.capsuleIntersect(playerCollider);
    if (!result) break;

    if (result.normal.y > MIN_FLOOR_NORMAL_Y) {
      playerOnFloor = true;
      floorNormal.copy(result.normal);
      if (playerVelocity.y < 0) playerVelocity.y = 0;
      if (result.depth >= 1e-5) {
        if (result.normal.y > 0.65) {
          // Lift vertically onto walkable slopes without pushing backward.
          const liftY = Math.min(result.depth / result.normal.y, result.depth * 1.5);
          stepOffset.set(0, liftY, 0);
          playerCollider.translate(stepOffset);
        } else {
          playerCollider.translate(result.normal.multiplyScalar(result.depth));
        }
      }
    } else {
      if (tryStepUp(result.normal, wasOnFloor)) return;
      playerVelocity.addScaledVector(result.normal, -result.normal.dot(playerVelocity));
      if (result.depth >= 1e-5) {
        playerCollider.translate(result.normal.multiplyScalar(result.depth));
      }
    }
  }

  if (!playerOnFloor && wasOnFloor && !isFlying && !parkour.mode && playerVelocity.y <= 0.1) {
    trySnapToGround();
  }
}

function updatePhysics(dt) {
  if (!worldReady) return;

  if (seatController.sitting) {
    const t = 1 - Math.exp(-16 * dt);
    const sx = THREE.MathUtils.lerp(playerCollider.start.x, seatController.seatPos.x, t);
    const sy = THREE.MathUtils.lerp(playerCollider.start.y - CAPSULE_RADIUS, seatController.seatPos.y, t);
    const sz = THREE.MathUtils.lerp(playerCollider.start.z, seatController.seatPos.z, t);
    setColliderFeet(sx, sy, sz);
    playerVelocity.set(0, 0, 0);
    playerOnFloor = true;
    airborneTime = 0;
    return;
  }

  const wasOnFloor = playerOnFloor;

  // Eliminate tiny sub-millimeter horizontal drift when standing still
  if (playerOnFloor && Math.abs(playerVelocity.x) < 0.02 && Math.abs(playerVelocity.z) < 0.02) {
    playerVelocity.x = 0;
    playerVelocity.z = 0;
  }

  if (!isFlying) {
    if (wasOnFloor && !parkour.mode && playerVelocity.y <= 0.05) {
      // Follow the supporting slope plane tangentially with a tiny downward seat bias.
      const slopeVy = THREE.MathUtils.clamp(
        -(floorNormal.x * playerVelocity.x + floorNormal.z * playerVelocity.z) / Math.max(0.55, floorNormal.y),
        -10, 10
      );
      deltaPos.set(playerVelocity.x * dt, (slopeVy - 0.15) * dt, playerVelocity.z * dt);
    } else {
      playerVelocity.y -= GRAVITY * dt;
      deltaPos.copy(playerVelocity).multiplyScalar(dt);
    }
  } else {
    deltaPos.copy(playerVelocity).multiplyScalar(dt);
  }

  playerCollider.translate(deltaPos);
  resolvePlayerCollisions(wasOnFloor);
  if (isFlying && playerOnFloor && deltaPos.y < 0) toggleFlightMode(false);

  if (playerOnFloor || isFlying) {
    airborneTime = 0;
  } else {
    airborneTime += dt;
  }

  // Keep player inside campus bounds & prevent falling out of world or flying too high
  const pos = playerCollider.start;
  const clampedX = THREE.MathUtils.clamp(pos.x, -230, 260);
  const clampedY = THREE.MathUtils.clamp(pos.y, -20, 145);
  const clampedZ = THREE.MathUtils.clamp(pos.z, -210, 110);
  if (clampedX !== pos.x || clampedY !== pos.y || clampedZ !== pos.z) {
    playerCollider.translate(new THREE.Vector3(clampedX - pos.x, clampedY - pos.y, clampedZ - pos.z));
  }
  if (pos.y < -15) {
    resetPlayer();
  }
}

function updateCharacterAndCamera(dt) {
  const feetX = playerCollider.start.x;
  const feetY = playerCollider.start.y - CAPSULE_RADIUS;
  const feetZ = playerCollider.start.z;

  if (Math.abs(feetY - visualFeetY) > 1.2) {
    visualFeetY = feetY;
  } else {
    const follow = (playerOnFloor && !isFlying && !parkour.mode) ? 20 : 32;
    visualFeetY = THREE.MathUtils.lerp(visualFeetY, feetY, 1 - Math.exp(-follow * dt));
    visualFeetY = THREE.MathUtils.clamp(visualFeetY, feetY - 0.35, feetY + 0.35);
  }

  student.root.position.set(feetX, visualFeetY + bball.jumpOffset, feetZ);
  student.root.rotation.y = characterYaw;
  if (!isFlying) flightBank = 0;
  flightCamera = THREE.MathUtils.damp(flightCamera, isFlying && !landing ? 1 : 0, 4, dt);

  // Walking / running / jumping / flying / sitting animation
  const horizSpeed = Math.hypot(playerVelocity.x, playerVelocity.z);
  lastHorizSpeed = horizSpeed;
  let targetGrade = 0;
  if (playerOnFloor && !seatController.sitting && horizSpeed > 0.25) {
    const dirX = playerVelocity.x / horizSpeed;
    const dirZ = playerVelocity.z / horizSpeed;
    const surfGrade = -(floorNormal.x * dirX + floorNormal.z * dirZ) / Math.max(0.55, floorNormal.y);
    const stepGrade = THREE.MathUtils.clamp((feetY - visualFeetY) * 2.8, -0.6, 0.6);
    targetGrade = THREE.MathUtils.clamp(
      Math.abs(surfGrade) > Math.abs(stepGrade) ? surfGrade : stepGrade,
      -0.8, 0.8
    );
  }
  smoothSlopeGrade = THREE.MathUtils.lerp(smoothSlopeGrade, targetGrade, 1 - Math.exp(-10 * dt));

  const isAirborne = !isFlying && !seatController.sitting && airborneTime > 0.14;
  if (customAvatarMixer) {
    customAvatarMixer.update(dt);
    if (isFlying || isAirborne) playAvatarAnim("jump");
    else if (seatController.sitting) playAvatarAnim("idle");
    else if (horizSpeed > WALK_SPEED + 1.0) playAvatarAnim("run");
    else if (horizSpeed > 0.25) playAvatarAnim("walk");
    else playAvatarAnim("idle");
  }

  if (animateStudent) {
    animateStudent(dt, horizSpeed, {
      vertical: playerVelocity.y,
      flying: isFlying,
      bank: flightBank,
      flare: playerVelocity.y < 0 ? 1 - THREE.MathUtils.smoothstep(clearance, .1, 2) : 0,
      mode: seatController.sitting ? 'sit' : parkour.mode,
      elevation: parkour.elevation,
      slope: smoothSlopeGrade,
      airborne: !playerOnFloor && !seatController.sitting && (airborneTime > .075 || playerVelocity.y > 1),
      run: THREE.MathUtils.smoothstep(horizSpeed, WALK_SPEED, RUN_SPEED),
      basketball: bball.rigState,
    });
  } else if (seatController.sitting) {
    student.bodyGroup.rotation.x = THREE.MathUtils.lerp(student.bodyGroup.rotation.x, -0.06, 10 * dt);
    student.leftLeg.rotation.x = THREE.MathUtils.lerp(student.leftLeg.rotation.x, -1.45, 10 * dt);
    student.rightLeg.rotation.x = THREE.MathUtils.lerp(student.rightLeg.rotation.x, -1.45, 10 * dt);
    student.leftArm.rotation.x = THREE.MathUtils.lerp(student.leftArm.rotation.x, -0.45, 10 * dt);
    student.rightArm.rotation.x = THREE.MathUtils.lerp(student.rightArm.rotation.x, -0.45, 10 * dt);
    student.bodyGroup.position.y = THREE.MathUtils.lerp(student.bodyGroup.position.y, -0.28, 10 * dt);
  } else if (isFlying) {
    // Smooth gliding / superhero flight pose
    const tilt = Math.min(0.45, horizSpeed * 0.025);
    student.bodyGroup.rotation.x = THREE.MathUtils.lerp(student.bodyGroup.rotation.x, -tilt, 8 * dt);
    student.leftLeg.rotation.x = THREE.MathUtils.lerp(student.leftLeg.rotation.x, 0.25, 8 * dt);
    student.rightLeg.rotation.x = THREE.MathUtils.lerp(student.rightLeg.rotation.x, 0.12, 8 * dt);
    student.leftArm.rotation.x = THREE.MathUtils.lerp(student.leftArm.rotation.x, 0.45, 8 * dt);
    student.rightArm.rotation.x = THREE.MathUtils.lerp(student.rightArm.rotation.x, 0.45, 8 * dt);
    student.bodyGroup.position.y = Math.sin(performance.now() * 0.004) * 0.07;
  } else if (isAirborne) {
    // Dynamic airborne jump pose
    student.bodyGroup.rotation.x = THREE.MathUtils.lerp(student.bodyGroup.rotation.x, 0, 10 * dt);
    student.leftLeg.rotation.x = THREE.MathUtils.lerp(student.leftLeg.rotation.x, 0.45, 10 * dt);
    student.rightLeg.rotation.x = THREE.MathUtils.lerp(student.rightLeg.rotation.x, -0.35, 10 * dt);
    student.leftArm.rotation.x = THREE.MathUtils.lerp(student.leftArm.rotation.x, -0.85, 10 * dt);
    student.rightArm.rotation.x = THREE.MathUtils.lerp(student.rightArm.rotation.x, -0.85, 10 * dt);
    student.bodyGroup.position.y = THREE.MathUtils.lerp(student.bodyGroup.position.y, 0.04, 10 * dt);
  } else if (horizSpeed > 0.25) {
    student.bodyGroup.rotation.x = THREE.MathUtils.lerp(student.bodyGroup.rotation.x, 0, 10 * dt);
    const strideFreq = horizSpeed > WALK_SPEED + 1.0 ? 13.5 : 9.0;
    const strideAmp = horizSpeed > WALK_SPEED + 1.0 ? 0.78 : 0.52;
    walkCycle += dt * strideFreq;
    const swing = Math.sin(walkCycle) * strideAmp;
    student.leftLeg.rotation.x = swing;
    student.rightLeg.rotation.x = -swing;
    student.leftArm.rotation.x = -swing * 0.85;
    student.rightArm.rotation.x = swing * 0.85;
    student.bodyGroup.position.y = Math.abs(Math.cos(walkCycle)) * 0.045;
  } else {
    student.bodyGroup.rotation.x = THREE.MathUtils.lerp(student.bodyGroup.rotation.x, 0, 10 * dt);
    student.leftLeg.rotation.x = THREE.MathUtils.lerp(student.leftLeg.rotation.x, 0, 12 * dt);
    student.rightLeg.rotation.x = THREE.MathUtils.lerp(student.rightLeg.rotation.x, 0, 12 * dt);
    student.leftArm.rotation.x = THREE.MathUtils.lerp(student.leftArm.rotation.x, 0, 12 * dt);
    student.rightArm.rotation.x = THREE.MathUtils.lerp(student.rightArm.rotation.x, 0, 12 * dt);
    student.bodyGroup.position.y = THREE.MathUtils.lerp(student.bodyGroup.position.y, 0, 12 * dt);
  }

  // Update Camera (1st-person eye height vs. smooth 3rd-person orbit follow)
  if (isFirstPerson) {
    const eyeY = seatController.sitting ? seatController.seatTopY + 0.72 : visualFeetY + bball.jumpOffset + FIRST_PERSON_EYE_H;
    camera.position.set(feetX, eyeY, feetZ);
    const lookTarget = new THREE.Vector3(
      feetX - Math.sin(cameraYaw) * Math.cos(cameraPitch),
      eyeY - Math.sin(cameraPitch),
      feetZ - Math.cos(cameraYaw) * Math.cos(cameraPitch)
    );
    camera.lookAt(lookTarget);
  } else {
    const pivotH = seatController.sitting ? 1.02 : PLAYER_HEIGHT - 0.25;
    const pivot = new THREE.Vector3(feetX, visualFeetY + pivotH, feetZ);
    const camDist = seatController.sitting ? 4.2 : 5 + 2.2 * flightCamera;
    const offsetX = Math.sin(cameraYaw) * Math.cos(cameraPitch) * camDist;
    const offsetY = Math.sin(cameraPitch) * camDist + (seatController.sitting ? 0.45 : 0.65);
    const offsetZ = Math.cos(cameraYaw) * Math.cos(cameraPitch) * camDist;
    const desiredCamPos = new THREE.Vector3(
      pivot.x + offsetX,
      Math.max(visualFeetY + 0.45, pivot.y + offsetY),
      pivot.z + offsetZ
    );
    camera.position.lerp(desiredCamPos, Math.min(1, 14 * dt));
    camera.lookAt(pivot);
  }
}

// ---------------------------------------------------------------------------
// Main Animation Loop
// ---------------------------------------------------------------------------
const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);
  const frameDt = Math.min(0.05, clock.getDelta());
  if (album.dialog?.open) {
    renderFrame();
    return;
  }
  clearance = Infinity;
  if (isFlying && worldReady) {
    snapRay.origin.copy(playerCollider.start);
    const hit = worldOctree.rayIntersect(snapRay);
    if (hit) clearance = Math.max(0, hit.distance - CAPSULE_RADIUS);
  }
  const subDt = frameDt / STEPS_PER_FRAME;

  for (let i = 0; i < STEPS_PER_FRAME; i++) {
    handleControls(subDt);
    updatePhysics(subDt);
  }

  updateCharacterAndCamera(frameDt);
  parkour.draw(student.root, isFirstPerson);
  setupLights.update(frameDt, camera);
  updateShadows(frameDt, student.root.position, sunDir, worldReady, setupLights.state.playing);
  renderer.toneMappingExposure = THREE.MathUtils.damp(
    renderer.toneMappingExposure, setupLights.exposure(), 5, frameDt
  );
  updateClock?.();
  updateDetails?.(frameDt,camera);
  updateGrass?.(camera);
  if (worldReady) {
    album.update(playerCollider.start, frameDt);
    memoryEditor?.update?.(frameDt);
    feetPosVec.set(
      playerCollider.start.x,
      playerCollider.start.y - CAPSULE_RADIUS,
      playerCollider.start.z
    );
    seatController.update(feetPosVec, !isFlying && !parkour.mode && playerOnFloor);
    updateTrackDust(frameDt, feetPosVec, characterYaw, lastHorizSpeed, !isFlying && !parkour.mode && playerOnFloor && !seatController.sitting);
    student.root.updateMatrixWorld(true);
    bball.update(frameDt, feetPosVec, characterYaw, lastHorizSpeed, !isFlying && !parkour.mode && !seatController.sitting);
  }
  renderFrame();
}

animate();

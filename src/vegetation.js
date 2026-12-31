import * as T from 'three';
import { ASSET_BASE } from './assetBase.js';
import estateTrees from './data/estateTrees239.json';
import estateShrubs from './data/estateShrubs262.json';
import { envUniforms } from './environment.js';
import { DEFAULT_WILLOW_PARAMS, mountWillowTuner } from './willowTuner.js';

const deciduousShootMeshes = [];
const winterWillowMeshes = [];

/**
 * Procedural bare winter weeping-willow whip curtain texture:
 * delicate vertical tawny/olive-brown slender twigs swaying in winter.
 */
function createWinterWillowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 512, 512);
  const rand = generator(202612);

  // Draw 46 slender drooping willow whips with subtle organic waviness & fine side shoots
  for (let i = 0; i < 46; i++) {
    const x0 = 22 + rand() * 468;
    const len = 240 + rand() * 255;
    const y0 = rand() * 32;
    const sway = (rand() - 0.5) * 34;
    const width = 1.0 + rand() * 1.45;
    const tone = rand();
    // Authentic Northeast winter willow whip tones: muted tawny-olive / pale golden-brown
    const r = Math.round(132 + tone * 44);
    const g = Math.round(118 + tone * 38);
    const b = Math.round(86 + tone * 28);
    ctx.strokeStyle = `rgba(${r},${g},${b},${(0.72 + rand() * 0.25).toFixed(2)})`;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';

    ctx.beginPath();
    ctx.moveTo(x0, y0);
    const steps = 10;
    let px = x0, py = y0;
    for (let s = 1; s <= steps; s++) {
      const f = s / steps;
      const nx = x0 + Math.sin(f * Math.PI * (1.2 + rand() * 0.4) + i) * (5 + f * 9) + sway * f * f;
      const ny = y0 + len * f;
      ctx.lineTo(nx, ny);
      // Occasional tiny winter bud / delicate secondary whiplet
      if (s > 1 && s < steps - 1 && rand() < 0.32) {
        const sideDir = rand() < 0.5 ? -1 : 1;
        const subLen = 24 + rand() * 44;
        ctx.moveTo(nx, ny);
        ctx.lineTo(nx + sideDir * (6 + rand() * 10), ny + subLen);
        ctx.moveTo(nx, ny);
      }
      px = nx;
      py = ny;
    }
    ctx.stroke();
  }

  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

const TAU = Math.PI * 2;
const v = (x, y, z) => new T.Vector3(x, y, z);
const polar = (a, r, y) => v(Math.cos(a) * r, y, Math.sin(a) * r);

function generator(seed) {
  return () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296);
}

const BASE = ASSET_BASE;
const loader = new T.TextureLoader();
function nature(file, repeat = true) {
  const texture = loader.load(`${BASE}nature13/` + file);
  if (!file.includes('Normal')) texture.colorSpace = T.SRGBColorSpace;
  if (repeat) texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}

// Shared live uniforms for wind & dynamic sun translucency (updated every frame)
const foliageUniforms = {
  uTime: { value: 0 },
  uSunDir: { value: new T.Vector3(0.45, 0.72, 0.52).normalize() },
  uSunColor: { value: new T.Color(0xfffaf0).multiplyScalar(2.4) },
};

function buffer() {
  const pos = [], col = [], uv = [], idx = [], norms = [];
  function point(p, n, t, u = 0, w = 0) {
    pos.push(p.x, p.y, p.z);
    norms.push(n.x, n.y, n.z);
    col.push(t[0], t[1], t[2]);
    uv.push(u, w);
  }
  function geometry() {
    const g = new T.BufferGeometry();
    for (const [name, data, n] of [
      ['position', pos, 3],
      ['color', col, 3],
      ['uv', uv, 2],
      ['normal', norms, 3],
    ]) {
      g.setAttribute(name, new T.Float32BufferAttribute(data, n));
    }
    g.setIndex(idx);
    return g;
  }
  return { point, geometry, idx, get count() { return pos.length / 3; } };
}

/**
 * Deterministic spatial species classifier for Northeast China campus layout:
 * - Poplars (杨树): street-side rows, west roadside, outer perimeter, track edge, windbreaks.
 * - Weeping Willows (垂柳): central plaza/park lawns, teaching building forecourts & courtyards.
 */
function classifyDeciduous(tree) {
  const { x, z } = tree;
  // Outside west gate / street & outer perimeter windbreaks -> Poplar
  if (z > 4 || z < -118 || x > 124 || x < -190) return 'poplar';
  // G3 teaching building slope & terrace steps band -> all Weeping Willow
  if (x >= -92 && x <= -61 && z >= -118 && z <= -5) return 'willow';
  // West fence roadside strip -> Poplar
  if (z > -16) return 'poplar';
  // Central plaza, park path, and main front lawns -> Weeping Willow
  if (x >= -92 && x <= 88 && z >= -118 && z <= -16) return 'willow';
  // Deterministic hash for mixed courtyard & teaching-building forecourts
  const h = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453;
  const f = h - Math.floor(h);
  // G3 Teaching / Tech / Dorm courtyards: ~62% willow, 38% poplar
  if (x < -92) return f < 0.62 ? 'willow' : 'poplar';
  // G1 Main Building / Art Building inner lawns: ~55% willow, 45% poplar
  return f < 0.55 ? 'willow' : 'poplar';
}

function botanical(kind, variant, mature = false, willowParams = null) {
  const isPine = kind === 'pine';
  const isPoplar = kind === 'poplar';
  const isWillow = kind === 'willow';
  const isBush = kind === 'bush';
  const rng = generator(2089 + variant * 137 + kind.charCodeAt(0) * 31);
  const wood = buffer();
  const tips = buffer();

  // Species bark base tint
  const barkTint = isPoplar
    ? [0.96, 0.96, 0.89]
    : isWillow
      ? [0.76, 0.67, 0.55]
      : isPine
        ? [0.98, 0.78, 0.63]
        : [0.72, 0.64, 0.52];

  function stem(a, b, r, s, n = 6, mode = false) {
    const dir = b.clone().sub(a);
    if (dir.lengthSq() < 1e-6) return;
    dir.normalize();
    const ref = Math.abs(dir.z) > 0.92 ? v(1, 0, 0) : v(0, 0, 1);
    const across = dir.clone().cross(ref).normalize();
    const start = wood.count;
    for (let i = 0; i <= n; i++) {
      const normal = across.clone().applyAxisAngle(dir, i * TAU / n);
      const value = 0.84 + rng() * 0.28;
      const tint = (mode ? [1, 1, 1] : barkTint).map(c => c * value);
      // UV.y sentinel offsets encode special bark regions in fragment shader:
      //  < -25: pine winter straw wrap
      //  < -10: whitewash lime band
      //  >  20: pale upper poplar bark with lenticels
      const offset = mode === 'wrap' ? -32 : mode === 'white' ? -16 : mode === 'poplarUpper' ? 24 : 0;
      const u = i / n;
      wood.point(a.clone().addScaledVector(normal, r), normal, tint, u, offset + a.y * 0.79);
      wood.point(b.clone().addScaledVector(normal, s), normal, tint, u, offset + b.y * 0.79);
      if (i === n) break;
      const j = start + i * 2, k = j + 2;
      wood.idx.push(j, k, j + 1, k, k + 1, j + 1);
    }
  }

  // Volumetric spherical normal + canopy AO for lush GTA6/RDR2-style crown shading
  function crownLighting(p, center, radiusX, radiusY, baseShade, tipBoost = 0) {
    const dx = (p.x - center.x) / radiusX;
    const dy = (p.y - center.y) / radiusY;
    const dz = (p.z - center.z) / radiusX;
    const radial = Math.min(1.25, Math.hypot(dx, dy * 0.88, dz));
    const heightNorm = Math.max(0, Math.min(1, (dy + 1.0) * 0.5));
    // Deep interior occlusion -> bright upper/outer crown shell
    const ao = 0.42 + 0.44 * Math.min(1, radial) + 0.22 * heightNorm + tipBoost;
    const light = Math.min(1.12, Math.max(0.32, baseShade * ao));
    const normal = v(dx, 0.55 + dy * 0.85, dz).normalize();
    return { normal, light };
  }

  // Curved leaf-cluster card (for poplar, pine, bush)
  function card(root, angle, length, rise, width, twist, center, radX, radY, bend = 0.08, tint = [1, 1.01, 0.94], ao = 1.0) {
    const dir = polar(angle, length, rise);
    const dirNorm = dir.clone().normalize();
    const side = polar(angle + Math.PI / 2, width * 0.5, 0).applyAxisAngle(dirNorm, twist);
    const tip = root.clone().add(dir);
    const baseShade = (0.86 + rng() * 0.26) * ao;
    const sections = [0, 0.48, 1];
    for (const w of sections) {
      for (const u of [0, 1]) {
        const arch = Math.sin(Math.PI * w);
        const p = root.clone().lerp(tip, w)
          .addScaledVector(side, (2 * u - 1) * (0.74 + 0.28 * arch));
        p.y -= length * bend * arch;
        const { normal, light } = crownLighting(p, center, radX, radY, baseShade, 0.12 * w);
        tips.point(p, normal, [light * tint[0], light * tint[1], light * tint[2]], u, w);
      }
      if (w > 0) {
        const k = tips.count - 4;
        tips.idx.push(k, k + 1, k + 2, k + 2, k + 1, k + 3);
      }
    }
  }

  // Soft fountain-arched weeping willow plume (rises & arches outward first, then drapes gracefully down)
  function willowCurtain(top, outAngle, length, width, outwardArc, center, radX, radY, crestLift = 0.24) {
    const outDir = polar(outAngle, 1, 0);
    const side = polar(outAngle + Math.PI / 2, width * 0.5, 0);
    const baseShade = 0.86 + rng() * 0.24;
    // 随机微风侧偏量，打破垂直死板感
    const swayAmp = (rng() - 0.5) * 0.35 * width;
    const swayPhase = rng() * Math.PI * 2;

    const segs = [0, 0.20, 0.45, 0.72, 1.0];
    const uSteps = [0, 0.5, 1]; // 增加中间点，让横向真正拱起

    for (const w of segs) {
      const outOffset = outwardArc * Math.sin(Math.min(1, w * 1.25) * Math.PI * 0.52)
        + 0.06 * Math.sin(w * Math.PI * 1.6);
      const archRise = crestLift * Math.sin(Math.min(1, w * 2.2) * Math.PI * 0.5) * (1.0 - w);
      const dropY = archRise - length * Math.pow(w, 1.28);

      // 关键修改：顶部收窄(0.42)，中段蓬松，底部收尖，消除树顶锯齿
      const widthTap = 0.42 + 0.65 * Math.sin(w * Math.PI * 0.85) - 0.22 * w;
      // 随下落逐渐增强的轻微侧摆
      const lateralSway = swayAmp * Math.pow(w, 1.4) + 0.05 * width * Math.sin(w * Math.PI * 2.0 + swayPhase);

      for (const u of uSteps) {
        const edge = Math.abs(2 * u - 1); // u=0.5 时为 0（凸出），两边为 1（向后弯）
        const p = top.clone()
          .addScaledVector(outDir, outOffset)
          .addScaledVector(side, (2 * u - 1) * widthTap + lateralSway);

        // 中间高、两边略垂且向后包拢，形成蓬松体积
        p.y += dropY - edge * (1.0 - w * 0.65) * 0.28 * width;
        p.addScaledVector(outDir, -edge * 0.22 * width);

        const { normal, light } = crownLighting(p, center, radX, radY, baseShade, 0.18 * (1 - w));

        // 顶部偏暖黄绿(受光通透)，下部略偏冷绿
        const topWarmth = (1.0 - w) * 0.10;
        const r = light * (0.98 + topWarmth);
        const g = light * (1.04 + topWarmth * 0.5);
        const b = light * (0.86 - topWarmth * 0.3);

        tips.point(p, normal, [r, g, b], u, 1.0 - w);
      }

      if (w > 0) {
        // 每行现在是 3 个顶点，拼 2 个四边形（4 个三角形）
        const k = tips.count - 6;
        tips.idx.push(
          k, k + 1, k + 3,     k + 3, k + 1, k + 4, // 左半片
          k + 1, k + 2, k + 4, k + 4, k + 2, k + 5  // 右半片
        );
      }
    }
  }

  if (isBush) {
    // Real woody multi-stem shrub core + dense layered irregular mound of curved sprigs
    const crownCenter = v(0, 0.44, 0);
    const stemCount = 11 + (variant % 3) * 2;
    for (let i = 0; i < stemCount; i++) {
      const a = i * 2.39996 + rng() * 0.4;
      const r1 = 0.12 + rng() * 0.22;
      const h1 = 0.22 + rng() * 0.24;
      const base = polar(a, rng() * 0.08, -0.03);
      const mid = polar(a, r1, h1);
      const end = mid.clone().add(polar(a + (rng() - 0.5) * 0.6, 0.14 + rng() * 0.18, 0.12 + rng() * 0.20));
      stem(base, mid, 0.022, 0.012, 5);
      stem(mid, end, 0.012, 0.004, 4);
    }
    const cardCount = 64;
    for (let i = 0; i < cardCount; i++) {
      const a = i * 2.39996 + rng() * 0.35;
      const isOuter = i >= 22;
      const r0 = isOuter ? (0.14 + rng() * 0.26) : (rng() * 0.16);
      const y0 = isOuter ? (0.08 + rng() * 0.32) : (0.06 + rng() * 0.22);
      const len = isOuter ? (0.34 + rng() * 0.26) : (0.26 + rng() * 0.20);
      const rise = isOuter ? (0.20 + rng() * 0.36) : (0.28 + rng() * 0.32);
      const w = 0.52 + rng() * 0.26;
      card(polar(a, r0, y0), a + (rng() - 0.5) * 0.8, len, rise, w, rng() * Math.PI, crownCenter, 0.68, 0.52, -0.06);
    }
  } else if (isPine) {
    // Northeast Black/Scots Pine (松树): keep authentic winter wrap & 4 wooden support props
    const radius = 0.092 + (variant % 3) * 0.013;
    const leanX = (rng() - 0.5) * 0.14;
    const leanZ = (rng() - 0.5) * 0.14;
    const axis = y => v(leanX * (y / 8.2), y, leanZ * (y / 8.2));

    // Lower wrapped trunk + upper reddish flaky trunk
    stem(axis(-0.08), axis(0.28), radius * 1.24, radius * 1.10, 12, mature ? false : 'wrap');
    stem(axis(0.28), axis(2.60), radius * 1.10, 0.078, 12, mature ? false : 'wrap');
    stem(axis(2.60), axis(5.40), 0.078, 0.044, 10);
    stem(axis(5.40), axis(8.30), 0.044, 0.011, 8);

    // 4 wooden support braces + collar
    for (let i = 0; !mature && i < 4; i++) {
      const a = i * TAU / 4 + 0.32;
      stem(polar(a, 1.23, -0.06), axis(2.58).add(polar(a, 0.082, 0)), 0.044, 0.032, 7, 'white');
    }
    if (!mature) stem(axis(2.46), axis(2.55), 0.165, 0.142, 12);

    const crownCenter = v(leanX * 0.65, 5.55, leanZ * 0.65);

    // 固化松树参数（用户精调）
    const pineInnerTint = [0.294, 0.627, 0.565]; // #4ba090
    const pineOuterTint = [0.424, 0.918, 0.792]; // #6ceaca
    const coreCount = 18;
    const boughs = 46;
    const cScale = 0.85;

    // 1. 新增：沿树干的暗色内核簇，专门堵住中间透天缝隙
    for (let i = 0; i < coreCount; i++) {
      const t = i / Math.max(1, coreCount);
      const a = i * 2.39996 + rng() * 0.4;
      const root = axis(2.85 + 4.95 * t);
      const coreLen = (0.48 + 0.35 * (1 - t)) * (0.85 + 0.3 * rng()) * cScale;
      const coreW = coreLen * 0.95;
      card(root, a, coreLen, 0.05 + rng() * 0.15, coreW, (rng() - 0.5) * 1.2, crownCenter, 2.3, 2.9, -0.05, pineInnerTint, 0.52 + 0.15 * t);
    }

    // 2. 加密大枝：58 -> 74
    for (let k = 0; k < boughs; k++) {
      const t = k / boughs;
      const a = k * 2.39996 + rng() * 0.45;
      const p = axis(2.62 + 5.48 * t + rng() * 0.12);
      const r = (2.38 - 1.30 * t - 0.86 * t * t) * (0.78 + 0.32 * rng());
      const d = polar(a, r, (rng() - 0.42) * 0.40 + t * 0.38);
      const mid = p.clone().addScaledVector(d, 0.52);
      mid.y -= 0.11 * r; // 略微增加下垂感，让树冠更厚重
      const end = p.clone().add(d);
      end.y += 0.055 * r;
      stem(p, mid, 0.026 - 0.015 * t, 0.013, 5);
      stem(mid, end, 0.013, 0.004, 4);

      // 加密枝条上的松针簇，并从 f=0.06 就开始覆盖
      const count = 7 + Math.floor(r * 3.4 + t * 3);
      for (let j = 0; j < count; j++) {
        const f = 0.06 + 0.90 * (j + rng() * 0.45) / count;
        const root = f < 0.52 ? p.clone().lerp(mid, f / 0.52) : mid.clone().lerp(end, (f - 0.52) / 0.48);
        const sign = j % 2 ? 1 : -1;
        const ang = a + sign * (0.42 + rng() * 0.65);

        // 放大单簇尺寸，让松针团块自然重叠
        const len = (0.34 + r * 0.28) * (0.78 + rng() * 0.42) * (1 - 0.34 * f) * cScale;
        const rise = 0.04 + rng() * 0.22;
        const w = (0.32 + len * 0.62) * Math.min(1.25, 0.4 + 0.6 * cScale);

        // 由内向外渐变：树干附近暗且偏冷，枝梢亮且偏暖
        const ao = 0.56 + 0.48 * f + 0.08 * t;
        const tint = [
          pineInnerTint[0] + (pineOuterTint[0] - pineInnerTint[0]) * f,
          pineInnerTint[1] + (pineOuterTint[1] - pineInnerTint[1]) * f,
          pineInnerTint[2] + (pineOuterTint[2] - pineInnerTint[2]) * f
        ];

        // 每簇都做横+斜双片交叉，消除平视单薄感
        card(root, ang, len, rise, w, sign * (0.25 + rng() * 0.40), crownCenter, 2.3, 2.9, -0.07, tint, ao);
        card(root, ang + sign * 0.20, len * 0.92, rise + 0.10, w * 0.94, sign * (1.15 + rng() * 0.45), crownCenter, 2.3, 2.9, -0.05, tint, ao * 1.04);
      }

      // 枝梢饱满新芽簇
      const tipAo = 0.96 + 0.12 * t;
      card(end.clone().addScaledVector(polar(a, -0.14, -0.02), 1), a, 0.42 + 0.18 * (1 - t), 0.16 + 0.12 * t, 0.44, rng() * 0.6, crownCenter, 2.3, 2.9, -0.08, pineOuterTint, tipAo);
      card(end.clone().addScaledVector(polar(a, -0.12, -0.02), 1), a + 0.18, 0.38 + 0.16 * (1 - t), 0.20 + 0.12 * t, 0.40, 1.35 + rng() * 0.5, crownCenter, 2.3, 2.9, -0.06, pineOuterTint, tipAo);
    }

    // Leader apex needle tuft (树顶加密)
    for (let i = 0; i < 8; i++) {
      const a = i * TAU / 8 + rng() * 0.35;
      card(axis(7.85 + rng() * 0.25), a, 0.44, 0.48, 0.46, rng() * 0.8, crownCenter, 2.3, 2.9, -0.05, pineOuterTint, 1.08);
    }
  } else if (isWillow) {
    // Realistic tall Northeast Weeping Willow (垂柳):
    // Tall visible slightly-leaning furrowed trunk (0..3.4m exposed!) + sculptural arching Y-limbs + airy multi-cloud cascading crown
    const radius = 0.145 + (variant % 4) * 0.014;
    const leanAng = rng() * TAU;
    const leanMag = 0.24 + rng() * 0.18;
    const axis = y => {
      const hNorm = Math.max(0, y) / 5.4;
      const lean = leanMag * Math.pow(hNorm, 1.28);
      return v(
        Math.cos(leanAng) * lean + Math.sin(y * 0.85 + variant) * 0.07,
        y,
        Math.sin(leanAng) * lean + Math.cos(y * 0.72 + variant) * 0.07
      );
    };
    // Tall, clearly visible trunk: flared root -> whitewashed lower trunk (0..1.35m) -> dark furrowed trunk up to 5.1m
    stem(axis(-0.10), axis(0.32), radius * 1.62, radius * 1.18, 12, 'white');
    stem(axis(0.32), axis(1.32), radius * 1.18, radius * 1.02, 12, 'white');
    stem(axis(1.32), axis(2.75), radius * 1.02, radius * 0.88, 11);
    stem(axis(2.75), axis(4.05), radius * 0.88, radius * 0.56, 9);
    stem(axis(4.05), axis(5.10), radius * 0.56, 0.028, 7);

    // Smooth quadratic Bézier arching branch
    function curvedBranch(p0, p1, p2, r0, r1, segs = 4, sides = 5) {
      const pts = [];
      for (let s = 0; s <= segs; s++) {
        const u = s / segs;
        const inv = 1 - u;
        pts.push(v(
          inv * inv * p0.x + 2 * inv * u * p1.x + u * u * p2.x,
          inv * inv * p0.y + 2 * inv * u * p1.y + u * u * p2.y,
          inv * inv * p0.z + 2 * inv * u * p1.z + u * u * p2.z
        ));
      }
      for (let s = 0; s < segs; s++) {
        const ra = r0 + (r1 - r0) * (s / segs);
        const rb = r0 + (r1 - r0) * ((s + 1) / segs);
        stem(pts[s], pts[s + 1], ra, rb, sides);
      }
      return pts;
    }

    const crownCenter = axis(5.45);
    const mainLimbs = willowParams ? Math.round(willowParams.mainLimbs) : 7;
    const drapeScale = willowParams ? willowParams.drapeScale : 1.0;
    const widthScale = willowParams ? willowParams.widthScale : 1.0;
    const domeCount = willowParams ? Math.round(willowParams.domeCount) : 26;
    for (let k = 0; k < mainLimbs; k++) {
      const t = k / mainLimbs;
      const a = k * 2.39996 + rng() * 0.48;
      // Limbs fork HIGH (y = 2.95 .. 4.45m) so the entire trunk & lower V-forks are proudly visible!
      const startY = 2.95 + 1.50 * t;
      const base = axis(startY);
      const reach = (1.55 + rng() * 0.55) * (1.06 - 0.28 * t);
      const peakLift = 1.45 + rng() * 0.52 + 0.30 * t;
      const ctrl = base.clone().add(polar(a, reach * 0.46, peakLift * 0.94));
      const tip = base.clone().add(polar(a, reach, peakLift * 0.65));
      const boughPts = curvedBranch(base, ctrl, tip, 0.068 * (1 - 0.24 * t), 0.014, 4, 6);

      // 2 secondary spreading limbs per main bough (visible from below, tucked inside upper foliage clouds)
      for (const [nodeIdx, j] of [[2, -1], [3, 1]]) {
        const subA = a + j * (0.48 + rng() * 0.24);
        const subOrigin = boughPts[nodeIdx].clone();
        const subReach = 0.52 + rng() * 0.30;
        const subLift = 0.24 + rng() * 0.18;
        const subCtrl = subOrigin.clone().add(polar(subA, subReach * 0.50, subLift * 0.85));
        const subTip = subOrigin.clone().add(polar(subA, subReach, -0.06 - rng() * 0.10));
        const subPts = curvedBranch(subOrigin, subCtrl, subTip, 0.022, 0.005, 3, 4);

        // Long graceful weeping willow curtains draping down to y = 1.60 .. 2.35m (lower trunk & whitewash stay cleanly visible!)
        for (const c of [1, 2, 3]) {
          const anchor = subPts[c].clone().add(polar(subA, 0.24, 0.44));
          const skirtFloor = 1.60 + rng() * 0.78;
          const drapeLen = Math.max(1.85, Math.min(3.65, anchor.y - skirtFloor)) * drapeScale;
          const curtainW = (1.18 + rng() * 0.44) * widthScale;
          const outA = subA + (rng() - 0.5) * 0.85;
          willowCurtain(anchor, outA, drapeLen, curtainW, 0.44 + rng() * 0.24, crownCenter, 3.3, 2.8, 0.28);
        }
      }

      // Outer cascading weeping plumes around each primary bough cluster
      for (const idx of [2, 3, 4]) {
        const anchor = boughPts[idx].clone().add(polar(a, 0.28, 0.50));
        const skirtFloor = 1.50 + rng() * 0.80;
        const drapeLen = Math.max(2.05, Math.min(3.85, anchor.y - skirtFloor)) * drapeScale;
        const outA = a + (rng() - 0.5) * 0.72;
        willowCurtain(anchor, outA, drapeLen, (1.24 + rng() * 0.40) * widthScale, 0.48 + rng() * 0.24, crownCenter, 3.3, 2.8, 0.30);
        if (idx === 4) {
          willowCurtain(anchor.clone().add(v(0, 0.12, 0)), outA + 1.15, drapeLen * 0.88, 1.08 * widthScale, 0.32, crownCenter, 3.3, 2.8, 0.24);
        }
      }
    }

    // Lush, full, softly undulating upper dome
    for (let i = 0; i < domeCount; i++) {
      const a = i * 2.39996 + rng() * 0.45;
      const ring = i / Math.max(1, domeCount);
      const rad = 0.12 + Math.sqrt(ring) * 1.92;
      const cloudWave = 0.32 * Math.sin(a * 3.0 + variant * 1.7);
      const domeH = 6.55 - 1.20 * Math.pow(rad / 1.98, 1.55) + cloudWave + (rng() - 0.5) * 0.28;
      const topAnchor = axis(domeH).add(polar(a, rad, 0));
      const drapeLen = (2.45 + 1.10 * ring + rng() * 0.65) * drapeScale;
      willowCurtain(topAnchor, a, drapeLen, (1.32 + rng() * 0.40) * widthScale, 0.48 + rng() * 0.24, crownCenter, 3.3, 2.8, 0.30 * (1 - 0.35 * ring));
    }
  } else {
    // Northeast Poplar (杨树): tall, stately, upward-reaching multi-tier scaffold + full ovoid-columnar leaf crown
    const radius = 0.105 + (variant % 4) * 0.014;
    const sway = (rng() - 0.5) * 0.12;
    const axis = y => v(
      sway * y * 0.25 + Math.sin(y * 0.65 + variant) * 0.045,
      y,
      Math.cos(y * 0.55 + variant) * 0.045
    );
    // Root flare + whitewash lower section + fissured mid trunk + pale upper poplar bark
    stem(axis(-0.10), axis(0.32), radius * 1.56, radius * 1.15, 12, 'white');
    stem(axis(0.32), axis(1.22), radius * 1.15, radius * 0.98, 12, 'white');
    stem(axis(1.22), axis(2.55), radius * 0.98, radius * 0.82, 11);
    stem(axis(2.55), axis(4.40), radius * 0.82, 0.048, 9, 'poplarUpper');
    stem(axis(4.40), axis(6.05), 0.048, 0.018, 7, 'poplarUpper');

    const crownCenter = axis(4.95);
    const primaryCount = 16;
    for (let k = 0; k < primaryCount; k++) {
      const t = k / primaryCount;
      const a = k * 2.39996 + rng() * 0.42;
      const base = axis(2.15 + 3.65 * t);
      // Classic poplar silhouette: fuller mid-lower crown, tapering gracefully upward
      const profile = Math.sin(Math.pow(t, 0.72) * Math.PI * 0.88 + 0.26);
      const reach = (0.72 + 0.92 * profile) * (0.82 + rng() * 0.34);
      const rise = 0.78 + rng() * 0.55 + 0.25 * t; // upward 35-55 deg poplar limbs
      const fork = base.clone().add(polar(a, reach, rise));
      stem(base, fork, 0.052 * (1 - 0.45 * t), 0.025 * (1 - 0.35 * t), 5, t > 0.2 ? 'poplarUpper' : false);

      // 3 secondary upward-spreading twigs per primary limb
      for (let j = -1; j <= 1; j++) {
        const subA = a + j * (0.56 + rng() * 0.22);
        const subLen = (0.48 + rng() * 0.62) * (0.95 - 0.38 * t);
        const subRise = 0.42 + rng() * 0.85;
        const end = fork.clone().add(polar(subA, subLen, subRise));
        stem(fork, end, 0.022 * (1 - 0.35 * t), 0.005, 4, 'poplarUpper');

        // Volumetric curved poplar leaf clusters per twig
        const clustersPerTwig = 4;
        for (let i = 0; i < clustersPerTwig; i++) {
          const cf = 0.22 + 0.78 * ((i + rng() * 0.4) / clustersPerTwig);
          const root = fork.clone().lerp(end, cf);
          const cardA = subA + (rng() - 0.5) * 2.6;
          const cardLen = 0.62 + rng() * 0.44;
          const cardRise = (rng() - 0.22) * 0.95;
          const cardW = 0.76 + rng() * 0.42;
          card(root, cardA, cardLen, cardRise, cardW, rng() * Math.PI, crownCenter, 2.25, 2.85, 0.06);
        }
      }
    }
    // Crown apex clusters for full poplar spire
    const apexCount = 8;
    for (let i = 0; i < apexCount; i++) {
      const a = i * 2.39996 + rng() * 0.5;
      const root = axis(5.65 + rng() * 0.65).add(polar(a, rng() * 0.42, 0));
      card(root, a, 0.65 + rng() * 0.35, 0.65 + rng() * 0.55, 0.78 + rng() * 0.28, rng() * Math.PI, crownCenter, 2.25, 2.85, 0.04);
    }
  }

  return [wood.count > 0 ? wood.geometry() : null, tips.geometry()];
}

// Next-gen foliage shader: 3-tier wind + coherent volumetric normals + sunlit subsurface translucency
function applyFoliageShader(material, kind, sssStrength, sssTintHex, windScale, range = 0) {
  const sssTint = new T.Color(sssTintHex);
  const isWillow = kind === 'willow';
  const isGrass = kind === 'grass';
  const isPine = kind === 'pine';

  material.customProgramCacheKey = () => `foliage_v4_${kind}`;
  material.onBeforeCompile = shader => {
    shader.uniforms.uTime = foliageUniforms.uTime;
    shader.uniforms.uSunDir = foliageUniforms.uSunDir;
    shader.uniforms.uSunColor = foliageUniforms.uSunColor;
    shader.uniforms.uSssTint = { value: sssTint };
    shader.uniforms.uSssStrength = { value: sssStrength };
    shader.uniforms.uEnvSnow = envUniforms.uSnow;
    shader.uniforms.uEnvWet = envUniforms.uWet;

    shader.vertexShader = `
      uniform float uTime;
      varying vec3 vWorldPos;
      varying float vTipMask;
    ` + shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      vec3 instBase = vec3(0.0);
      #ifdef USE_INSTANCING
        instBase = instanceMatrix[3].xyz;
      #endif
      float t = uTime;
      float gust = sin(dot(instBase.xz, vec2(0.11, 0.07)) + t * 1.15 + position.y * 0.32)
                 + 0.45 * sin(dot(instBase.xz, vec2(-0.05, 0.14)) + t * 2.05);
      float flutter = sin(position.x * 5.1 + position.z * 4.3 + t * 4.2 + instBase.x * 0.7);
      ${isWillow ? `
        // Willow curtain: anchored at top (uv.y=1), cascading silk-like wave toward tips (uv.y=0)
        float drape = clamp(1.0 - uv.y, 0.0, 1.0);
        float bend = pow(drape, 1.45) * 0.145 * ${windScale.toFixed(3)};
        float wave = sin(drape * 3.4 - t * 2.6 + instBase.x * 0.4 + position.x * 1.8);
        transformed.xz += vec2(0.88, 0.48) * bend * (gust * 0.85 + 0.55 * wave + 0.18 * flutter);
        vTipMask = 0.55 + 0.45 * drape;
      ` : isGrass ? `
        // Fade continuously in 3D before an instance leaves the metre-grid cache.
        float d = distance(cameraPosition, instBase);
        float bend = max(0.0, position.y) * 0.12 * ${windScale.toFixed(3)};
        transformed.xz += vec2(0.92, 0.38) * bend * (gust * 0.75 + 0.32 * flutter);
        transformed *= 1.0 - smoothstep(${(range*.58).toFixed(2)}, ${(range-.8).toFixed(2)}, d);
        vTipMask = clamp(position.y * 6.5, 0.0, 1.0);
      ` : `
        // Tier 1 macro tree sway + Tier 2 branch bob + Tier 3 leaf shimmer
        float hFlex = smoothstep(1.2, 6.5, position.y) * 0.075 * ${windScale.toFixed(3)};
        float leafFlex = uv.y * ${isPine ? '0.012' : '0.026'} * ${windScale.toFixed(3)};
        transformed.xz += vec2(0.90, 0.42) * (hFlex * gust + leafFlex * (0.6 * gust + 0.55 * flutter));
        transformed.y += leafFlex * 0.35 * flutter;
        vTipMask = 0.45 + 0.55 * uv.y;
      `}
      vec4 wp4 = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        wp4 = instanceMatrix * wp4;
      #endif
      vWorldPos = (modelMatrix * wp4).xyz;
    `);

    shader.fragmentShader = `
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uSssTint;
      uniform float uSssStrength;
      uniform float uEnvSnow;
      uniform float uEnvWet;
      varying vec3 vWorldPos;
      varying float vTipMask;
    ` + shader.fragmentShader
      .replace('#include <map_fragment>', isGrass
        ? `
          #include <map_fragment>
          if (uEnvWet > 0.01) diffuseColor.rgb *= mix(1.0, 0.76, uEnvWet);
        `
        : `
          #ifdef USE_MAP
            float farLeaf = smoothstep(15.0, 65.0, distance(cameraPosition, vWorldPos));
            vec4 sampledDiffuseColor = texture2D(map, vMapUv, mix(-0.35, 0.15, farLeaf));
            // Compensate for lost alpha coverage as distant leaf clusters average down.
            sampledDiffuseColor.a = min(1.0, sampledDiffuseColor.a * (1.0 + .10 * farLeaf));
            diffuseColor *= sampledDiffuseColor;
          #endif
          ${isPine ? `
            if (uEnvSnow > 0.01) {
              float pineSnow = smoothstep(0.42, 0.88, vTipMask) * (0.55 + 0.45 * sin(vWorldPos.x * 2.3 + vWorldPos.z * 1.9));
              diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.91, 0.96), clamp(pineSnow * 0.72, 0.0, 0.78) * uEnvSnow);
            }
          ` : ''}
          if (uEnvWet > 0.01) diffuseColor.rgb *= mix(1.0, 0.78, uEnvWet);
        `)
      .replace('#include <normal_fragment_begin>', `
        #include <normal_fragment_begin>
        // Preserve spherical crown lighting coherently on both sides of thin leaf cards
        normal *= faceDirection;
      `)
      .replace('#include <lights_fragment_end>', `
        #include <lights_fragment_end>
        // Physically inspired backlit subsurface scattering (SSS) & soft canopy wrap
        vec3 wView = normalize(cameraPosition - vWorldPos);
        vec3 wSun = normalize(uSunDir);
        float sunUp = smoothstep(-0.04, 0.22, wSun.y);
        float backScatter = pow(clamp(dot(wView, -wSun), 0.0, 1.0), 3.0);
        vec3 wNorm = normalize(inverseTransformDirection(normal, viewMatrix));
        float wrapLight = clamp(dot(wNorm, wSun) * 0.5 + 0.5, 0.0, 1.0);
        float trans = (0.20 * wrapLight + 0.92 * backScatter) * vTipMask * uSssStrength * sunUp;
        reflectedLight.directDiffuse += diffuseColor.rgb * uSssTint * uSunColor * (trans * 0.26);
        // Prevent sky-dome specular washout / frosty white sheen on upward-facing foliage cards
        reflectedLight.directSpecular *= ${isPine ? '0.06' : isGrass ? '0.04' : '0.16'};
        reflectedLight.indirectSpecular *= ${isPine ? '0.05' : isGrass ? '0.04' : '0.12'};
      `);
  };
}

// Bark material with authentic campus whitewash, pine straw wrap, and poplar pale upper bark
function createBarkMaterial(kind, map, normalMap) {
  const isPoplar = kind === 'poplar';
  const mat = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: isPoplar ? 0.86 : 0.92,
    metalness: 0.0,
    envMapIntensity: 0.14,
    map,
    normalMap,
    normalScale: new T.Vector2(isPoplar ? 0.58 : 0.76, isPoplar ? 0.58 : 0.76),
  });
  mat.customProgramCacheKey = () => `bark_v3_${kind}`;
  mat.onBeforeCompile = shader => {
    shader.uniforms.uEnvSnow = envUniforms.uSnow;
    shader.uniforms.uEnvWet = envUniforms.uWet;
    shader.vertexShader = 'varying vec3 vBarkNorm;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      vBarkNorm = normalize(objectNormal);
    `);
    shader.fragmentShader = 'uniform float uEnvSnow;\nuniform float uEnvWet;\nvarying vec3 vBarkNorm;\n' + shader.fragmentShader.replace('#include <map_fragment>', `
      #include <map_fragment>
      if (vMapUv.y < -25.0) {
        float h = (vMapUv.y + 32.0) / 0.79;
        float phase = h / 0.164 - vMapUv.x;
        float edge = abs(fract(phase + 0.5) - 0.5);
        float seam = (1.0 - smoothstep(0.01, 0.075, edge)) * (1.0 - smoothstep(0.05, 0.48, fwidth(phase)));
        if (h < 2.49) diffuseColor.rgb = vec3(0.76, 0.77, 0.73) * (1.0 - 0.18 * seam) + diffuseColor.rgb * 0.10;
      } else if (vMapUv.y < -10.0) {
        // Traditional Chinese campus limewash band on lower trunk
        diffuseColor.rgb = vec3(0.56, 0.55, 0.50) + diffuseColor.rgb * 0.42;
      } else if (vMapUv.y > 18.0) {
        // Subtle Northeast poplar grey-brown upper bark (linear space: ~0.12, NOT chalk white)
        float hP = vMapUv.y - 24.0;
        float band = smoothstep(1.9, 4.2, hP);
        vec2 lc = vec2(fract(vMapUv.x * 7.0) - 0.5, fract(hP * 2.2 + floor(vMapUv.x * 7.0) * 0.37) - 0.5);
        float lenticel = 1.0 - smoothstep(0.06, 0.14, abs(lc.x) * 0.55 + abs(lc.y) * 1.45);
        vec3 paleBark = mix(diffuseColor.rgb * 1.18 + vec3(0.025, 0.026, 0.020), vec3(0.125, 0.128, 0.105), 0.42);
        diffuseColor.rgb = mix(diffuseColor.rgb, paleBark * (1.0 - 0.24 * lenticel), band * 0.55);
      }
      if (uEnvSnow > 0.01) {
        float frost = smoothstep(0.42, 0.85, normalize(vBarkNorm).y) * 0.68 * uEnvSnow;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.88, 0.92, 0.96), frost);
      }
      if (uEnvWet > 0.01) {
        diffuseColor.rgb *= mix(1.0, 0.68, uEnvWet);
      }
    `);
  };
  return mat;
}

// A campus-wide batch defeats both eye and shadow frustum tests. Reuse
// geometry and materials, but let Three cull local groups independently.
export const estateGrove = new T.Group();
function addGrove(scene, source, seasonal, rows=[]) {
  const tiles = new Map(), m = new T.Matrix4(), c = new T.Color();
  const created = [];
  for (let i=0; i<source.count; i++) {
    source.getMatrixAt(i,m);
    const key = (rows[i]?.estate ? 'estate:' : '') + (Math.floor(m.elements[12]/52)*1024 + Math.floor(m.elements[14]/52));
    if (!tiles.has(key)) tiles.set(key,[]);
    tiles.get(key).push(i);
  }
  for (const indices of tiles.values()) {
    const tile = new T.InstancedMesh(source.geometry,source.material,indices.length);
    tile.name = source.name;
    tile.castShadow = source.castShadow;
    tile.receiveShadow = source.receiveShadow;
    tile.visible = source.visible;
    indices.forEach((id,j) => {
      source.getMatrixAt(id,m);
      source.getColorAt(id,c);
      tile.setMatrixAt(j,m);
      tile.setColorAt(j,c);
    });
    tile.computeBoundingSphere();
    tile.boundingSphere.radius += 1; // Wind displacement
    (rows[indices[0]]?.estate ? estateGrove : scene).add(tile);
    seasonal?.push(tile);
    created.push({ tile, indices });
  }
  return created;
}

export async function plant(scene, manifest, mobile, campus) {
  // Build fast downward raycaster onto terrain so every tree root sits flush on platforms/slopes (zero floating!)
  const terrainMeshes = [];
  if (campus) {
    campus.updateMatrixWorld(true);
    campus.traverse(o => {
      if (o.isMesh && /Campus_Terrain/.test(o.name + ' ' + (o.parent?.name || ''))) {
        terrainMeshes.push(o);
      }
    });
  }
  const raycaster = new T.Raycaster();
  const rayOrigin = new T.Vector3();
  const rayDown = new T.Vector3(0, -1, 0);
  function snapGroundY(x, fallbackY, z) {
    if (!terrainMeshes.length) return fallbackY;
    rayOrigin.set(x, fallbackY + 3.0, z);
    raycaster.set(rayOrigin, rayDown);
    raycaster.far = 6.0;
    const hits = raycaster.intersectObjects(terrainMeshes, false);
    if (hits.length) {
      const hy = hits[0].point.y;
      if (Math.abs(hy - fallbackY) <= 1.8) return hy - 0.04;
    }
    return fallbackY;
  }

  const files = [
    'poplar_leaves.webp',
    'willow_fronds.webp',
    'pine_needles.webp',
    'shrub_leaves.webp',
    'bark.jpg',
    'fir.jpg',
    'barkNormal.jpg',
  ];
  const images = await Promise.all(files.map(file => loader.loadAsync(`${BASE}nature13/` + file)));
  const [poplarTex, willowTex, pineTex, shrubTex, barkTex, firTex, normalMap] = images;
  for (const texture of images) {
    if (texture !== normalMap) texture.colorSpace = T.SRGBColorSpace;
    texture.anisotropy = mobile ? 2 : 4;
    if (texture === barkTex || texture === firTex || texture === normalMap) {
      texture.wrapS = texture.wrapT = T.RepeatWrapping;
    }
  }

  // Split deciduous into authentic Poplar (杨树) and Weeping Willow (垂柳),
  // while respecting any explicit satellite-aligned poplar/willow entries.
  const speciesManifest = {
    pine: manifest.pine || [],
    poplar: [...(manifest.poplar || [])],
    willow: [...(manifest.willow || [])],
    bush: manifest.bush || [],
  };
  for (const tree of (manifest.deciduous || [])) {
    speciesManifest[classifyDeciduous(tree)].push(tree);
  }

  scene.add(estateGrove);
  for (const tree of estateTrees) {
    const entry = { ...tree, estate: true };
    if (tree.species === 'willow') speciesManifest.willow.push(entry);
    else speciesManifest.poplar.push(entry);
  }
  speciesManifest.bush.push(...estateShrubs.map(s => ({ ...s, estate: true })));

  const leafConfig = {
    poplar: { tex: poplarTex, color: 0xc2d4b8, rough: 0.78, env: 0.14, sss: 0.88, sssTint: 0xd2ec72, wind: 1.05, variants: 4 },
    willow: { tex: willowTex, color: 0xb6cc9e, rough: 0.76, env: 0.14, sss: 1.02, sssTint: 0xdcf074, wind: 1.25, variants: 4 },
    pine:   { tex: pineTex,   color: 0x59b17f, rough: 0.66, env: 0.07, sss: 0.18, sssTint: 0x5c7546, wind: 0.35, variants: 4 },
    bush:   { tex: shrubTex,  color: 0xbccfAE, rough: 0.80, env: 0.12, sss: 0.72, sssTint: 0xc4e268, wind: 0.85, variants: 3 },
  };

  const winterWillowTex = createWinterWillowTexture();
  const winterWillowMat = new T.MeshStandardMaterial({
    color: 0xd8cbb8,
    map: winterWillowTex,
    vertexColors: true,
    side: T.DoubleSide,
    roughness: 0.90,
    metalness: 0.0,
    envMapIntensity: 0.08,
    alphaTest: 0.24,
  });
  applyFoliageShader(winterWillowMat, 'willow', 0.18, 0xc8b896, 1.15);

  const rand = generator(201007);
  const willowMeshes = [];
  let willowLeafMat = null;
  const maturePines = speciesManifest.pine.filter(t => t.mature);
  speciesManifest.pine = speciesManifest.pine.filter(t => !t.mature);
  for (const [kind, trees, mature] of [...Object.entries(speciesManifest), ['pine', maturePines, true]]) {
    if (!trees.length) continue;
    const cfg = leafConfig[kind];
    const woodMat = createBarkMaterial(kind, kind === 'pine' ? firTex : barkTex, normalMap);
    const leafMat = new T.MeshStandardMaterial({
      color: cfg.color,
      map: cfg.tex,
      vertexColors: true,
      side: T.DoubleSide,
      roughness: cfg.rough,
      metalness: 0.0,
      envMapIntensity: cfg.env,
      alphaTest: 0.42,
    });
    if (kind === 'willow') willowLeafMat = leafMat;
    applyFoliageShader(leafMat, kind, cfg.sss, cfg.sssTint, cfg.wind);

    const variants = cfg.variants;
    for (let id = 0; id < variants; id++) {
      const group = trees.filter((_, i) => i % variants === id);
      if (!group.length) continue;
      const transforms = group.map(tree => {
        const dummy = new T.Object3D();
        const groundY = tree.estate ? tree.y : snapGroundY(tree.x, tree.y, tree.z);
        dummy.position.set(tree.x, groundY, tree.z);
        dummy.rotation.y = tree.ry;
        const rBase = kind === 'willow' ? 1.04 : kind === 'poplar' ? 0.96 : 0.74;
        const hBase = kind === 'poplar' ? 1.08 : kind === 'willow' ? 0.95 : 0.74;
        const r = tree.s * rBase * (0.86 + rand() * 0.24);
        dummy.scale.set(r, tree.s * hBase * (0.93 + rand() * 0.15), r * (0.90 + rand() * 0.20));
        dummy.updateMatrix();
        return dummy.matrix;
      });
      const [woodGeo, leafGeo] = botanical(kind, id, mature, null);
      let willowEntry = null;
      if (kind === 'willow') {
        willowEntry = { id, mature, woodTiles: [], leafTiles: [], baseMatrices: transforms.map(m => m.clone()) };
        willowMeshes.push(willowEntry);
      }
      [woodGeo, leafGeo].forEach((g, i) => {
        if (!g) return;
        const mesh = new T.InstancedMesh(g, i ? leafMat : woodMat, group.length);
        mesh.name = kind + (i ? '_shoots' : '_branches');
        mesh.castShadow = mesh.receiveShadow = true;
        transforms.forEach((matrix, j) => {
          mesh.setMatrixAt(j, matrix);
          const warmth = rand();
          if (i === 0) {
            const b = 0.86 + warmth * 0.24;
            mesh.setColorAt(j, new T.Color(b, b * 0.98, b * 0.95));
          } else if (kind === 'pine') {
            mesh.setColorAt(j, new T.Color(0.84 + warmth * 0.22, 0.88 + rand() * 0.18, 0.84 + rand() * 0.16));
          } else if (kind === 'willow') {
            mesh.setColorAt(j, new T.Color(0.88 + warmth * 0.24, 0.90 + rand() * 0.18, 0.80 + rand() * 0.16));
          } else {
            mesh.setColorAt(j, new T.Color(0.84 + warmth * 0.28, 0.86 + rand() * 0.20, 0.80 + rand() * 0.16));
          }
        });
        const seasonal = i === 1 && kind !== 'pine';
        if (seasonal) mesh.visible = envUniforms.uSnow.value < 0.5;
        const tiles = addGrove(scene,mesh,seasonal ? deciduousShootMeshes : null,group);
        if (willowEntry) willowEntry[i ? 'leafTiles' : 'woodTiles'].push(...tiles);
        if (i === 1 && kind !== 'pine') {

          if (kind === 'willow') {
            const winterMesh = new T.InstancedMesh(g, winterWillowMat, group.length);
            winterMesh.name = 'willow_winter_twigs';
            winterMesh.castShadow = false;
            winterMesh.receiveShadow = true;
            transforms.forEach((matrix, j) => {
              winterMesh.setMatrixAt(j, matrix);
              const wTone = 0.86 + rand() * 0.22;
              winterMesh.setColorAt(j, new T.Color(wTone, wTone * 0.96, wTone * 0.88));
            });
            winterMesh.visible = envUniforms.uSnow.value >= 0.5;
            addGrove(scene,winterMesh,winterWillowMeshes);
          }
        }
      });
    }
  }

  if (willowMeshes.length && willowLeafMat) {
    const tmpScale = new T.Matrix4();
    const tmpMat = new T.Matrix4();
    const applyScale = (s) => {
      tmpScale.makeScale(s, s, s);
      for (const entry of willowMeshes) {
        for (const list of [entry.woodTiles, entry.leafTiles]) {
          for (const { tile, indices } of list) {
            indices.forEach((id, j) => {
              tmpMat.multiplyMatrices(entry.baseMatrices[id], tmpScale);
              tile.setMatrixAt(j, tmpMat);
            });
            tile.instanceMatrix.needsUpdate = true;
            tile.computeBoundingSphere();
            if (tile.boundingSphere) tile.boundingSphere.radius += 1;
          }
        }
      }
    };
    const applyMat = (p) => {
      willowLeafMat.color.set(p.color);
      willowLeafMat.roughness = p.rough;
      willowLeafMat.envMapIntensity = p.env;
      willowLeafMat.needsUpdate = true;
    };
    const rebuildWillows = (p) => {
      for (const entry of willowMeshes) {
        const [newWood, newLeaf] = botanical('willow', entry.id, entry.mature, p);
        const replaceTiles = (tiles, newGeo) => {
          if (!newGeo || !tiles.length) return;
          const oldGeo = tiles[0].tile.geometry;
          for (const { tile } of tiles) {
            tile.geometry = newGeo;
          }
          if (oldGeo && oldGeo !== newGeo) oldGeo.dispose();
        };
        replaceTiles(entry.woodTiles, newWood);
        replaceTiles(entry.leafTiles, newLeaf);
      }
    };
    if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('willowTuner')) {
      mountWillowTuner({
        onScaleChange: applyScale,
        onMaterialChange: applyMat,
        onRebuild: rebuildWillows,
        onReset: () => {
          applyScale(DEFAULT_WILLOW_PARAMS.scale);
          applyMat(DEFAULT_WILLOW_PARAMS);
          rebuildWillows(null);
        },
      });
    }
  }
}

// Index the exported terrain in 4 m cells. Test the uppermost surface so paths
// laid over lawn slabs, raised beds and sloped aprons keep their true edges.
function terrainIndex(campus) {
  const cells = new Map();
  campus.updateMatrixWorld(true);
  campus.traverse(o => {
    if (!o.isMesh || !/Campus_Terrain/.test(o.name + ' ' + o.parent.name)) return;
    const geo = o.geometry;
    if (!geo.index) return;
    const point = i => new T.Vector3().fromBufferAttribute(geo.attributes.position, geo.index.getX(i)).applyMatrix4(o.matrixWorld);
    for (let i = 0; i < geo.index.count; i += 3) {
      const a = point(i), b = point(i + 1), c = point(i + 2);
      const det = (b.x - a.x) * (c.z - a.z) - (c.x - a.x) * (b.z - a.z);
      if (det >= -0.00001) continue;
      const lawn = o.material.name === 'Mat_Lawn_Green' || o.material.name === 'Mat_Ground_Grass';
      const tri = { a, b: b.clone().sub(a), c: c.clone().sub(a), det, lawn };
      for (let x = Math.floor(Math.min(a.x, b.x, c.x) / 4); x <= Math.floor(Math.max(a.x, b.x, c.x) / 4); x++)
        for (let z = Math.floor(Math.min(a.z, b.z, c.z) / 4); z <= Math.floor(Math.max(a.z, b.z, c.z) / 4); z++) {
          const key = x * 1024 + z;
          if (!cells.has(key)) cells.set(key, []);
          cells.get(key).push(tri);
        }
    }
  });
  return (x, z) => {
    let top = -Infinity, green = false;
    for (const { a, b, c, det, lawn } of cells.get(Math.floor(x / 4) * 1024 + Math.floor(z / 4)) || []) {
      const u = ((x - a.x) * c.z - (z - a.z) * c.x) / det;
      const w = ((z - a.z) * b.x - (x - a.x) * b.z) / det;
      if (u < 0 || w < 0 || u + w > 1) continue;
      const y = a.y + u * b.y + w * c.y;
      if (y > top) { top = y; green = lawn; }
    }
    return green ? top : null;
  };
}

function grass(scene, campus, mobile, sunDir, sunLight) {
  const sample = terrainIndex(campus);
  const blades = buffer(), rng = generator(92);
  for (let i = 0; i < 30; i++) {
    const a = i * 2.39996;
    const root = polar(a, 0.18 * Math.sqrt(rng()), -0.008);
    const tip = root.clone().add(polar(a, 0.020 + 0.052 * rng(), 0.048 + 0.088 * rng()));
    const side = polar(a + 1.57, 0.005 + rng() * 0.006, 0);
    const n = v(0, 1, 0), k = blades.count;
    // Deep grounded root shadow -> natural sunlit grass tip (matched to matte lawn surface)
    for (const s of [-1, 1]) blades.point(root.clone().addScaledVector(side, s), n, [0.036, 0.062, 0.018]);
    blades.point(tip, n, [0.19, 0.28, 0.082]);
    blades.idx.push(k, k + 1, k + 2);
  }
  // Crossed scanned Bermuda tufts with physically grounded vertex colors (no 1.92x glowing tips!)
  const tufts = buffer();
  const cuts = [[11, 100, 49, 138], [69, 98, 114, 138], [131, 87, 182, 139], [194, 80, 236, 139], [6, 35, 79, 76]];
  for (let j = 0; j < 5; j++) {
    const [l, t, r, b] = cuts[j];
    const a = j * 2.39996;
    const root = polar(a, 0.072, -0.005);
    const k = tufts.count;
    for (const [u, w] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      const p = root.clone().add(polar(a + 1.57, (u - 0.5) * 0.205, w * (j === 4 ? 0.122 : 0.175)));
      tufts.point(p, v(0, 1, 0), w ? [0.74, 0.86, 0.56] : [0.28, 0.36, 0.20], (u ? r : l) / 250, 1 - (w ? t : b) / 250);
    }
    tufts.idx.push(k, k + 1, k + 2, k + 2, k + 1, k + 3);
  }

  const radius = mobile ? 9 : 15;
  const maxBlades = mobile ? 2600 : 10500;
  const maxClumps = mobile ? 1200 : 4800;

  const bladeMat = new T.MeshStandardMaterial({
    side: T.DoubleSide,
    vertexColors: true,
    roughness: 0.96,
    metalness: 0.0,
    envMapIntensity: 0.06,
  });
  applyFoliageShader(bladeMat, 'grass', 0.42, 0xcbe868, 1.0, radius);

  const mesh = new T.InstancedMesh(blades.geometry(), bladeMat, maxBlades);
  mesh.name = 'NearbyGrass';
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  mesh.count = 0;

  const clumpMat = new T.MeshStandardMaterial({
    map: nature('bermuda.webp', false),
    side: T.DoubleSide,
    vertexColors: true,
    roughness: 0.96,
    metalness: 0.0,
    envMapIntensity: 0.06,
    alphaTest: 0.34,
  });
  applyFoliageShader(clumpMat, 'grass', 0.40, 0xcbe868, 0.95, radius*.85);

  const clumps = new T.InstancedMesh(tufts.geometry(), clumpMat, maxClumps);
  clumps.receiveShadow = true;
  clumps.frustumCulled = false;
  clumps.name = 'Bermuda';
  clumps.count = 0;

  scene.add(mesh, clumps);
  // Deterministic one-metre cells survive camera steps. Cache only the active
  // square, including empty cells, so a teleport cannot grow the cache.
  const cells = new Map();
  const color = new T.Color();
  for (const object of [mesh, clumps]) object.instanceMatrix.setUsage(T.DynamicDrawUsage);
  function cell(i, j) {
    const key = i * 65536 + j;
    let entry = cells.get(key);
    if (entry) return entry.plants;
    const plants = [];
    cells.set(key, { i, j, plants });
    const rand = generator(Math.imul(i, 73856093) ^ Math.imul(j, 19349663));
    for (let k = 0; k < (mobile ? 9 : 14); k++) {
      const x = i + rand(), z = j + rand(), angle = TAU * rand(), size = rand();
      const y = sample(x, z);
      if (y === null) continue;
      const patch = 0.78 + 0.12 * Math.sin(x * 2.8 + z + Math.sin(z * 2.7) * 3)
        + 0.13 * Math.sin(z * 4 - x + Math.cos(x * 2.1) * 3) + 0.06 * Math.cos(x * 11 + z * 12);
      plants.push({ x, y, z, size, patch, c: Math.cos(angle), s: Math.sin(angle),
        tuft: k % 2 === 0 && size > 0.22 });
    }
    return plants;
  }
  function upload(attr, count) {
    if (!attr || !count) return;
    attr.clearUpdateRanges();
    attr.addUpdateRange(0, count * attr.itemSize);
    attr.needsUpdate = true;
  }
  let previous;

  let lastWinter = null;

  return camera => {
    foliageUniforms.uTime.value = performance.now() * 0.001;
    if (sunDir) foliageUniforms.uSunDir.value.copy(sunDir);
    if (sunLight) foliageUniforms.uSunColor.value.copy(sunLight.color).multiplyScalar(sunLight.intensity);

    const isWinter = envUniforms.uSnow.value >= 0.5;
    if (lastWinter !== isWinter) {
      lastWinter = isWinter;
      mesh.visible = !isWinter;
      clumps.visible = !isWinter;
      for (const m of deciduousShootMeshes) m.visible = !isWinter;
      for (const m of winterWillowMeshes) m.visible = isWinter;
    }
    if (isWinter) return;

    // All blades have faded before this height. Skip both uploads and cell generation.
    mesh.visible = clumps.visible = camera.position.y < radius + 5;
    if (!mesh.visible) return;
    const x0 = Math.round(camera.position.x), z0 = Math.round(camera.position.z);
    if (previous === x0 * 1024 + z0) return;
    previous = x0 * 1024 + z0;
    mesh.count = clumps.count = 0;

    for (const [key, entry] of cells) {
      if (Math.abs(entry.i-x0)>radius || Math.abs(entry.j-z0)>radius) cells.delete(key);
    }
    for (let i = x0 - radius; i <= x0 + radius; i++) {
      for (let j = z0 - radius; j <= z0 + radius; j++) {
        for (const {x,y,z,size,patch,c,s,tuft} of cell(i,j)) {
          const d2 = (x-x0)**2 + (z-z0)**2;
          if (d2 >= radius*radius) continue;
          const h = (0.52 + size * 0.78) * patch;
          // Y-axis rotation without Object3D/quaternion work.
          const a = mesh.instanceMatrix.array;
          if (mesh.count >= maxBlades) continue;
          const offset = mesh.count * 16;
          a[offset]=c; a[offset+2]=-s; a[offset+5]=h; a[offset+8]=s; a[offset+10]=c;
          a[offset+12]=x; a[offset+13]=y; a[offset+14]=z;
          if (tuft && d2 < (radius*.85)**2 && clumps.count < maxClumps) {
            const b=clumps.instanceMatrix.array, o=clumps.count++ * 16;
            b[o]=c; b[o+2]=-s; b[o+5]=h;
            b[o+8]=s; b[o+10]=c; b[o+12]=x; b[o+13]=y; b[o+14]=z;
          }
          mesh.setColorAt(mesh.count++, color.setRGB(.76+.28*size,.78+patch*.26,.74));
        }
      }
    }
    upload(clumps.instanceMatrix, clumps.count);
    upload(mesh.instanceMatrix, mesh.count);
    upload(mesh.instanceColor, mesh.count);
  };
}

export function vegetation(scene, campus, mobile, shadeRoots, sunDir, sunLight) {
  const ready = fetch(`${BASE}foliage_manifest.json?v=` + Date.now())
    .then(r => r.json())
    .then(manifest => {
      shadeRoots(manifest);
      return plant(scene, manifest, mobile, campus);
    })
    .catch(e => console.error('Vegetation', e));
  return {ready, update:grass(scene, campus, mobile, sunDir, sunLight)};
}

import * as THREE from 'three';

// 16 park benches in the central sculpture plaza (Props_ParkBench_01..12, 15..18).
// Converted from Blender Z-up (x, y, z, rz) to Three.js Y-up (x, z, -y, yaw = rz).
// Seat slats top is +0.455 m above bench origin; backrest is on local -forward (-0.20 m).
const BENCH_DATA = [
  [ 19.972, 0.170,  -91.509,  1.5655],
  [ 19.105, 0.170,  -96.224,  1.9065],
  [ 16.226, 0.170,  -99.535,  2.6663],
  [ 11.678, 0.170, -101.049,  3.0073],
  [ -1.509, 0.170, -101.972,  3.1363],
  [ -6.224, 0.170, -101.105, -2.8059],
  [ -9.535, 0.170,  -98.226, -2.0461],
  [-11.049, 0.170,  -93.678, -1.7051],
  [-11.972, 0.170,  -80.491, -1.5761],
  [-11.105, 0.170,  -75.776, -1.2351],
  [ -8.226, 0.170,  -72.465, -0.4753],
  [ -3.678, 0.170,  -70.951, -0.1343],
  [  9.509, 0.170,  -70.028, -0.0053],
  [ 14.224, 0.170,  -70.895,  0.3357],
  [ 17.535, 0.170,  -73.774,  1.0955],
  [ 19.049, 0.170,  -78.322,  1.4365],
];

const SEAT_HEIGHT = 0.455;
const SEAT_FORWARD = 0.08;
const SEAT_HALF_SPAN = 0.56;
const STAND_FORWARD = 0.75;
const INTERACT_RANGE = 2.25;
const BENCH_HALF_W = 0.93;
const BENCH_HALF_D = 0.38;
const BENCH_HEIGHT = 0.94;

export function benches() {
  const list = BENCH_DATA.map(([x, y, z, yaw]) => {
    const cos = Math.cos(yaw), sin = Math.sin(yaw);
    return {
      x, y, z, yaw,
      // Local +X along bench width, local +Y (facing out from backrest) in Three.js XZ.
      rx: cos, rz: -sin,
      fx: -sin, fz: -cos,
    };
  });

  const button = document.getElementById('seat-prompt');
  const seatPos = new THREE.Vector3();
  const standPos = new THREE.Vector3();
  let active = null;
  let nearby = null;
  let nearbySlot = 0;

  function computeSeatPoint(bench, slot, out) {
    out.set(
      bench.x + bench.rx * slot + bench.fx * SEAT_FORWARD,
      bench.y,
      bench.z + bench.rz * slot + bench.fz * SEAT_FORWARD
    );
    return out;
  }

  function computeStandPoint(bench, slot, out) {
    out.set(
      bench.x + bench.rx * slot + bench.fx * STAND_FORWARD,
      bench.y,
      bench.z + bench.rz * slot + bench.fz * STAND_FORWARD
    );
    return out;
  }

  function updatePrompt() {
    if (!button) return;
    const desktop = matchMedia('(pointer:fine)').matches;
    if (active) {
      button.hidden = false;
      const label = desktop ? '起身  [E / 移动]' : '点击起身';
      if (button.textContent !== label) button.textContent = label;
    } else if (nearby) {
      button.hidden = false;
      const label = desktop ? '坐在长椅上  [E]' : '坐在长椅上';
      if (button.textContent !== label) button.textContent = label;
    } else {
      button.hidden = true;
    }
  }

  return {
    get sitting() { return Boolean(active); },
    get hasNearby() { return Boolean(nearby); },
    get seatPos() { return seatPos; },
    get standPos() { return standPos; },
    get seatTopY() { return active ? active.y + SEAT_HEIGHT : 0; },
    get yaw() { return active ? active.yaw : 0; },
    button,

    update(feetPos, canSit) {
      if (active) {
        updatePrompt();
        return;
      }
      if (!canSit) {
        nearby = null;
        updatePrompt();
        return;
      }
      let bestDist = INTERACT_RANGE;
      let bestBench = null;
      let bestSlot = 0;
      for (const b of list) {
        if (Math.abs(feetPos.y - b.y) > 1.25) continue;
        const dx = feetPos.x - b.x;
        const dz = feetPos.z - b.z;
        const along = THREE.MathUtils.clamp(dx * b.rx + dz * b.rz, -SEAT_HALF_SPAN, SEAT_HALF_SPAN);
        const px = b.x + b.rx * along + b.fx * SEAT_FORWARD;
        const pz = b.z + b.rz * along + b.fz * SEAT_FORWARD;
        const d = Math.hypot(feetPos.x - px, feetPos.z - pz);
        if (d < bestDist) {
          bestDist = d;
          bestBench = b;
          bestSlot = along;
        }
      }
      nearby = bestBench;
      nearbySlot = bestSlot;
      updatePrompt();
    },

    sit() {
      if (active || !nearby) return false;
      active = nearby;
      computeSeatPoint(active, nearbySlot, seatPos);
      computeStandPoint(active, nearbySlot, standPos);
      updatePrompt();
      return true;
    },

    stand() {
      if (!active) return null;
      const out = standPos.clone();
      active = null;
      updatePrompt();
      return out;
    },

    reset() {
      active = null;
      nearby = null;
      updatePrompt();
    },

    collide(capsule, velocity) {
      if (active) return;
      const r = capsule.radius;
      const feetY = capsule.start.y - r;
      const headY = capsule.end.y + r;
      for (const b of list) {
        if (feetY >= b.y + BENCH_HEIGHT || headY <= b.y + 0.02) continue;
        const dx = capsule.start.x - b.x;
        const dz = capsule.start.z - b.z;
        const lx = dx * b.rx + dz * b.rz;
        const lf = dx * b.fx + dz * b.fz;
        if (Math.abs(lx) >= BENCH_HALF_W + r || Math.abs(lf) >= BENCH_HALF_D + r) continue;

        const clx = THREE.MathUtils.clamp(lx, -BENCH_HALF_W, BENCH_HALF_W);
        const clf = THREE.MathUtils.clamp(lf, -BENCH_HALF_D, BENCH_HALF_D);
        const ox = lx - clx;
        const of = lf - clf;
        const distSq = ox * ox + of * of;
        if (distSq >= r * r) continue;

        let nx = 0, nf = 0, pen = 0;
        if (distSq > 1e-8) {
          const dist = Math.sqrt(distSq);
          nx = ox / dist;
          nf = of / dist;
          pen = r - dist;
        } else {
          const px = BENCH_HALF_W - Math.abs(lx);
          const pf = BENCH_HALF_D - Math.abs(lf);
          if (px < pf) {
            nx = lx >= 0 ? 1 : -1;
            pen = px + r;
          } else {
            nf = lf >= 0 ? 1 : -1;
            pen = pf + r;
          }
        }
        const wnx = nx * b.rx + nf * b.fx;
        const wnz = nx * b.rz + nf * b.fz;
        capsule.start.x += wnx * pen;
        capsule.start.z += wnz * pen;
        capsule.end.x += wnx * pen;
        capsule.end.z += wnz * pen;
        const inward = velocity.x * wnx + velocity.z * wnz;
        if (inward < 0) {
          velocity.x -= wnx * inward;
          velocity.z -= wnz * inward;
        }
      }
    },
  };
}

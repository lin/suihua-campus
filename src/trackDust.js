import * as T from 'three';
import { envUniforms } from './environment.js';

/**
 * Dynamic footstep dust puffs ("使劲跑能扬灰") on the 400m dirt/cinder playground.
 * Uses a lightweight pooled Sprite system so sprinting kicks up warm dusty ash-ochre
 * clouds that rise, expand, drift with the breeze, and fade smoothly.
 */
function makeDustTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0.0, 'rgba(214, 194, 166, 0.72)');
  g.addColorStop(0.42, 'rgba(196, 174, 144, 0.38)');
  g.addColorStop(0.76, 'rgba(176, 154, 126, 0.12)');
  g.addColorStop(1.0, 'rgba(165, 145, 118, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}

export function createTrackDust(scene) {
  const POOL = 72;
  const tex = makeDustTexture();
  const group = new T.Group();
  group.name = 'TrackDustPuffs';
  scene.add(group);

  const puffs = [];
  for (let i = 0; i < POOL; i++) {
    const mat = new T.SpriteMaterial({
      map: tex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      color: 0xd9c6aa,
    });
    const sprite = new T.Sprite(mat);
    sprite.visible = false;
    group.add(sprite);
    puffs.push({
      sprite,
      mat,
      life: 0,
      maxLife: 1,
      vx: 0,
      vy: 0,
      vz: 0,
      startScale: 0.25,
      endScale: 1.25,
      peakOpacity: 0.45,
    });
  }

  let cursor = 0;
  let emitAccum = 0;

  function spawn(x, y, z, yaw, running) {
    const p = puffs[cursor];
    cursor = (cursor + 1) % POOL;
    // Slight offset behind the sneaker
    const bx = -Math.sin(yaw) * 0.22 + (Math.random() - 0.5) * 0.24;
    const bz = -Math.cos(yaw) * 0.22 + (Math.random() - 0.5) * 0.24;
    p.sprite.position.set(x + bx, y + 0.08 + Math.random() * 0.06, z + bz);
    p.life = 0;
    p.maxLife = running ? (0.85 + Math.random() * 0.55) : (0.55 + Math.random() * 0.35);
    // Kick backward & upward, then drift gently in the breeze
    const kick = running ? (0.65 + Math.random() * 0.55) : 0.2;
    p.vx = -Math.sin(yaw) * kick + (Math.random() - 0.5) * 0.45 + 0.22;
    p.vy = running ? (0.48 + Math.random() * 0.45) : (0.20 + Math.random() * 0.20);
    p.vz = -Math.cos(yaw) * kick + (Math.random() - 0.5) * 0.45;
    p.startScale = running ? (0.28 + Math.random() * 0.14) : 0.18;
    p.endScale = running ? (1.15 + Math.random() * 0.55) : 0.58;
    p.peakOpacity = running ? (0.36 + Math.random() * 0.16) : 0.16;
    p.sprite.scale.setScalar(p.startScale);
    p.mat.opacity = 0;
    p.sprite.visible = true;
  }

  const dayCol = new T.Color(0xd9c6aa);
  const nightCol = new T.Color(0x2d2c30); // dark muted ash-blue so unlit sprites don't glow under night exposure
  const curCol = new T.Color();

  return function updateTrackDust(dt, feetPos, yaw, horizSpeed, onGround) {
    const ev = envUniforms.uEvening.value;
    // SpriteMaterial is unlit while night toneMappingExposure is boosted (~4.6x);
    // attenuate both linear color and opacity smoothly with uEvening.
    curCol.copy(dayCol).lerp(nightCol, ev);
    const nightAlphaMul = 1.0 - 0.52 * ev;

    // Update active puffs
    for (let i = 0; i < POOL; i++) {
      const p = puffs[i];
      if (!p.sprite.visible) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.sprite.visible = false;
        continue;
      }
      const t = p.life / p.maxLife;
      // Air drag + gentle upward billow
      const drag = Math.exp(-dt * 2.1);
      p.vx *= drag;
      p.vz *= drag;
      p.vy *= Math.exp(-dt * 1.4);
      p.sprite.position.x += (p.vx + 0.14) * dt;
      p.sprite.position.y += p.vy * dt;
      p.sprite.position.z += p.vz * dt;
      const sc = T.MathUtils.lerp(p.startScale, p.endScale, 1 - (1 - t) * (1 - t));
      p.sprite.scale.setScalar(sc);
      const fadeIn = Math.min(1, t / 0.16);
      const fadeOut = Math.pow(1 - t, 1.5);
      p.mat.color.copy(curCol);
      p.mat.opacity = p.peakOpacity * nightAlphaMul * fadeIn * fadeOut;
    }

    // No dust in winter snow or rain, or when airborne/still
    if (!onGround || horizSpeed < 1.1) return;
    if (envUniforms.uSnow.value >= 0.35 || envUniforms.uWet.value >= 0.35) return;

    // Check if feet are on the dirt playground (project X in [129, 217], project Y = -z in [-36, 128])
    const px = feetPos.x;
    const py = -feetPos.z;
    if (px < 129 || px > 217 || py < -36 || py > 128) return;

    const running = horizSpeed > 3.6;
    const interval = running ? 0.042 : 0.18;
    emitAccum += dt;
    while (emitAccum >= interval) {
      emitAccum -= interval;
      spawn(feetPos.x, feetPos.y, feetPos.z, yaw, running);
      if (running && Math.random() < 0.45) {
        spawn(feetPos.x, feetPos.y, feetPos.z, yaw, true);
      }
    }
  };
}

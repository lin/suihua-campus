import * as THREE from 'three';

// 12 real basketball hoops extracted from high_school_layout2010_v134.blend
// (Blender (X, Y, Z) -> Three.js (X, Z, -Y)).
// Each entry: [rimX, rimY, rimZ, boardX, boardY, boardZ, fwdX, fwdZ]
const HOOPS = [
  [-44.906, 3.120, -154.732, -44.903, 3.465, -155.098, -0.0075,  1.0000],
  [-45.092, 3.120, -129.865, -45.094, 3.465, -129.499,  0.0073, -1.0000],
  [-28.907, 3.120, -154.613, -28.904, 3.465, -154.979, -0.0075,  1.0000],
  [-29.092, 3.120, -129.745, -29.095, 3.465, -129.379,  0.0074, -1.0000],
  [-12.907, 3.120, -154.493, -12.904, 3.465, -154.859, -0.0075,  1.0000],
  [-13.093, 3.120, -129.626, -13.095, 3.465, -129.260,  0.0075, -1.0000],
  [  3.093, 3.120, -154.374,   3.095, 3.465, -154.740, -0.0075,  1.0000],
  [  2.907, 3.120, -129.507,   2.904, 3.465, -129.141,  0.0075, -1.0000],
  [ 19.092, 3.120, -154.255,  19.095, 3.465, -154.621, -0.0075,  1.0000],
  [ 18.907, 3.120, -129.387,  18.904, 3.465, -129.021,  0.0076, -1.0000],
  [ 35.092, 3.120, -154.135,  35.094, 3.465, -154.501, -0.0073,  1.0000],
  [ 34.906, 3.120, -129.268,  34.903, 3.465, -128.902,  0.0077, -1.0000],
].map(([rx, ry, rz, bx, by, bz, fx, fz]) => ({
  rim: new THREE.Vector3(rx, ry, rz),
  board: new THREE.Vector3(bx, by, bz),
  fwd: new THREE.Vector3(fx, 0, fz).normalize(),
}));

const COURT_FLOOR_Y = 0.046;
const COURT_BOUNDS = { minX: -54.2, maxX: 44.2, minZ: -162.0, maxZ: -122.0 };
const BALL_RADIUS = 0.122;
const RIM_RADIUS = 0.236;
const GRAVITY = 15.8;
const THREE_PT_DIST = 6.75;
const PICKUP_RANGE = 2.45;
const SWEET_CENTER = 0.72;
const SWEET_PERFECT = 0.065;
const SWEET_GOOD = 0.135;

function createBasketballTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d');

  // Rich orange-tan pebbled leather base
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#d9661f');
  grad.addColorStop(0.5, '#c95616');
  grad.addColorStop(1, '#b64910');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  // Subtle leather pebble grain
  ctx.fillStyle = 'rgba(70, 24, 4, 0.14)';
  for (let i = 0; i < 1800; i++) {
    const x = (i * 197) % 512;
    const y = (i * 89 + (i % 7) * 13) % 256;
    ctx.fillRect(x, y, 2, 2);
  }

  // Classic black basketball seams
  ctx.strokeStyle = '#1d1917';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';

  // Equator seam
  ctx.beginPath();
  ctx.moveTo(0, 128);
  ctx.lineTo(512, 128);
  ctx.stroke();

  // Meridian seams
  for (const x of [128, 384]) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 256);
    ctx.stroke();
  }

  // Side curved ribs
  for (const cx of [0, 256, 512]) {
    ctx.beginPath();
    for (let y = 0; y <= 256; y += 6) {
      const t = (y / 256) * Math.PI;
      const dx = Math.sin(t) * 66;
      const px = cx + (cx === 512 ? -dx : dx);
      if (y === 0) ctx.moveTo(px, y);
      else ctx.lineTo(px, y);
    }
    ctx.stroke();
    if (cx === 256) {
      ctx.beginPath();
      for (let y = 0; y <= 256; y += 6) {
        const t = (y / 256) * Math.PI;
        const px = cx - Math.sin(t) * 66;
        if (y === 0) ctx.moveTo(px, y);
        else ctx.lineTo(px, y);
      }
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

const AUDIO_ENABLED = false;

function createAudioEffects() {
  if (!AUDIO_ENABLED) {
    return { bounce() {}, rim() {}, swish() {} };
  }
  let ctx = null;
  function ensure() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) ctx = new AC();
    }
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }

  return {
    bounce(strength = 1) {
      const ac = ensure();
      if (!ac) return;
      const now = ac.currentTime;
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = 'sine';
      const vol = THREE.MathUtils.clamp(strength, 0.12, 1) * 0.16;
      osc.frequency.setValueAtTime(145 + strength * 35, now);
      osc.frequency.exponentialRampToValueAtTime(52, now + 0.085);
      gain.gain.setValueAtTime(vol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
      osc.connect(gain).connect(ac.destination);
      osc.start(now);
      osc.stop(now + 0.1);
    },
    rim(strength = 0.8) {
      const ac = ensure();
      if (!ac) return;
      const now = ac.currentTime;
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = 'triangle';
      const vol = THREE.MathUtils.clamp(strength, 0.2, 1) * 0.14;
      osc.frequency.setValueAtTime(340, now);
      osc.frequency.exponentialRampToValueAtTime(190, now + 0.14);
      gain.gain.setValueAtTime(vol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.connect(gain).connect(ac.destination);
      osc.start(now);
      osc.stop(now + 0.17);
    },
    swish() {
      const ac = ensure();
      if (!ac) return;
      const now = ac.currentTime;
      const len = Math.floor(ac.sampleRate * 0.22);
      const buf = ac.createBuffer(1, len, ac.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.sin((i / len) * Math.PI);
      const src = ac.createBufferSource();
      src.buffer = buf;
      const filter = ac.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1800, now);
      filter.frequency.exponentialRampToValueAtTime(750, now + 0.2);
      filter.Q.value = 1.4;
      const gain = ac.createGain();
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      src.connect(filter).connect(gain).connect(ac.destination);
      src.start(now);
      src.stop(now + 0.23);

      // Subtle happy chime for scoring
      const chime = ac.createOscillator();
      const cg = ac.createGain();
      chime.type = 'sine';
      chime.frequency.setValueAtTime(659.25, now + 0.03);
      chime.frequency.setValueAtTime(880, now + 0.11);
      cg.gain.setValueAtTime(0.08, now + 0.03);
      cg.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
      chime.connect(cg).connect(ac.destination);
      chime.start(now + 0.03);
      chime.stop(now + 0.31);
    },
  };
}

export function basketballGame(scene) {
  const sfx = createAudioEffects();

  // 3D Basketball mesh
  const ballGeo = new THREE.SphereGeometry(BALL_RADIUS, 28, 20);
  const ballMat = new THREE.MeshStandardMaterial({
    map: createBasketballTexture(),
    roughness: 0.68,
    metalness: 0.02,
  });
  const ball = new THREE.Mesh(ballGeo, ballMat);
  ball.castShadow = true;
  ball.receiveShadow = true;
  ball.position.set(-13.0, COURT_FLOOR_Y + BALL_RADIUS, -141.5);
  scene.add(ball);

  // Subtle ground shadow ring beneath the ball (helps depth perception in air)
  const shadowGeo = new THREE.CircleGeometry(BALL_RADIUS * 1.18, 24);
  const shadowMat = new THREE.MeshBasicMaterial({
    color: 0x0f172a,
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
  });
  const ballShadow = new THREE.Mesh(shadowGeo, shadowMat);
  ballShadow.rotation.x = -Math.PI / 2;
  ballShadow.position.set(ball.position.x, COURT_FLOOR_Y + 0.006, ball.position.z);
  scene.add(ballShadow);

  // Subtle rim celebration ring (pulses when scoring)
  const pulseGeo = new THREE.RingGeometry(RIM_RADIUS * 0.85, RIM_RADIUS * 1.25, 32);
  const pulseMat = new THREE.MeshBasicMaterial({
    color: 0x22c55e,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const rimPulse = new THREE.Mesh(pulseGeo, pulseMat);
  rimPulse.rotation.x = -Math.PI / 2;
  rimPulse.visible = false;
  scene.add(rimPulse);

  // Subtle dotted trajectory arc while charging a shot
  const ARC_DOTS = 16;
  const arcGroup = new THREE.Group();
  arcGroup.visible = false;
  const arcDotGeo = new THREE.SphereGeometry(0.038, 10, 8);
  const arcDotMat = new THREE.MeshBasicMaterial({
    color: 0xf97316,
    transparent: true,
    opacity: 0.72,
  });
  const arcDots = [];
  for (let i = 0; i < ARC_DOTS; i++) {
    const m = new THREE.Mesh(arcDotGeo, arcDotMat);
    arcGroup.add(m);
    arcDots.push(m);
  }
  scene.add(arcGroup);

  // DOM elements
  const hudEl = document.getElementById('bball-hud');
  const scoreEl = document.getElementById('bball-score');
  const streakEl = document.getElementById('bball-streak');
  const distEl = document.getElementById('bball-dist');
  const meterWrap = document.getElementById('bball-meter-wrap');
  const meterFill = document.getElementById('bball-meter-fill');
  const toastEl = document.getElementById('bball-toast');
  const promptBtn = document.getElementById('bball-prompt');
  const shootBtn = document.getElementById('bball-shoot-btn');
  const dropBtn = document.getElementById('bball-drop-btn');

  // Game state
  const ballVel = new THREE.Vector3();
  const prevBallPos = ball.position.clone();
  let mode = 'loose'; // 'loose' | 'dribble' | 'charge' | 'jump' | 'flight'
  let dribblePhase = 0;
  let lastBounceIdx = 0;
  let charge = 0;
  let chargeDir = 1;
  let gatherT = 0;
  let jumpT = 0;
  let jumpActive = false;
  let jumpReleased = false;
  let jumpOffset = 0;
  let pendingPower = 0.72;
  let releaseTimer = 0;
  let rightHandBone = null;
  let leftHandBone = null;
  const handRPos = new THREE.Vector3();
  const handLPos = new THREE.Vector3();
  let targetHoop = HOOPS[4];
  let shotOriginDist = 0;
  let shotScored = false;
  let shotHitRim = false;
  let shotHitBoard = false;
  let shotFlightTime = 0;
  let points = 0;
  let makes = 0;
  let attempts = 0;
  let streak = 0;
  let pulseTimer = 0;
  let toastTimer = 0;
  let inCourtZone = false;
  let nearBall = false;

  const tmpVec = new THREE.Vector3();
  const tmpVec2 = new THREE.Vector3();
  const desiredYawRef = { active: false, yaw: 0 };

  function showToast(text, tone = 'score') {
    if (!toastEl) return;
    toastEl.textContent = text;
    toastEl.dataset.tone = tone;
    toastEl.hidden = false;
    toastTimer = 1.9;
  }

  function updateScoreUI() {
    if (scoreEl) scoreEl.textContent = `${points} 分 (${makes}/${attempts})`;
    if (streakEl) {
      streakEl.textContent = streak >= 2 ? `连中 ×${streak}` : '自由投篮';
      streakEl.dataset.hot = streak >= 2 ? '1' : '0';
    }
  }

  function isInsideCourtZone(pos) {
    return (
      pos.x >= COURT_BOUNDS.minX &&
      pos.x <= COURT_BOUNDS.maxX &&
      pos.z >= COURT_BOUNDS.minZ &&
      pos.z <= COURT_BOUNDS.maxZ &&
      pos.y < 3.5
    );
  }

  function pickBestHoop(feetPos, playerYaw) {
    const fwdX = -Math.sin(playerYaw);
    const fwdZ = -Math.cos(playerYaw);
    let best = HOOPS[4];
    let bestScore = Infinity;
    for (const h of HOOPS) {
      const dx = h.rim.x - feetPos.x;
      const dz = h.rim.z - feetPos.z;
      const d = Math.hypot(dx, dz);
      if (d > 24) continue;
      // Favor hoops in front of the player & where player is on the court side of the backboard
      const dotLook = (dx * fwdX + dz * fwdZ) / Math.max(0.01, d);
      const courtSide = ((feetPos.x - h.board.x) * h.fwd.x + (feetPos.z - h.board.z) * h.fwd.z) > -0.35;
      const score = d - dotLook * 4.5 + (courtSide ? 0 : 8.0);
      if (score < bestScore) {
        bestScore = score;
        best = h;
      }
    }
    return best;
  }

  function computeShotVelocity(startPos, hoop, powerNorm) {
    // Error from sweet spot (0 = perfect)
    const err = powerNorm - SWEET_CENTER;
    const absErr = Math.abs(err);
    const aim = hoop.rim.clone();

    if (absErr <= SWEET_PERFECT) {
      // Clean swish right through the rim center
    } else if (absErr <= SWEET_GOOD) {
      // Slightly off-center: bank or rattle in
      const sign = err >= 0 ? 1 : -1;
      aim.addScaledVector(hoop.fwd, -sign * 0.085);
    } else {
      // Miss short or long depending on charge error
      const missMag = THREE.MathUtils.clamp((absErr - SWEET_GOOD) * 1.75, 0.16, 0.72);
      const sign = err >= 0 ? -1 : 1; // overcharged goes deeper (toward board), undercharged stays short
      aim.addScaledVector(hoop.fwd, sign * missMag);
    }

    const dx = aim.x - startPos.x;
    const dz = aim.z - startPos.z;
    const horizDist = Math.hypot(dx, dz);

    // Choose a clean high-arc apex above the rim
    const apexY = Math.max(hoop.rim.y + 0.95, startPos.y + 0.85) + THREE.MathUtils.clamp(horizDist * 0.16, 0.35, 1.85);
    const vy = Math.sqrt(2 * GRAVITY * Math.max(0.25, apexY - startPos.y));
    const tUp = vy / GRAVITY;
    const tDown = Math.sqrt(2 * Math.max(0.08, apexY - aim.y) / GRAVITY);
    const flightT = tUp + tDown;

    return {
      vel: new THREE.Vector3(dx / flightT, vy, dz / flightT),
      flightT,
    };
  }

  function pickup(feetPos) {
    if (mode === 'dribble' || mode === 'charge') return true;
    mode = 'dribble';
    dribblePhase = Math.PI * 0.5;
    lastBounceIdx = 0;
    jumpActive = false;
    jumpOffset = 0;
    ballVel.set(0, 0, 0);
    if (feetPos) {
      ball.position.set(feetPos.x, feetPos.y + 0.85, feetPos.z);
    }
    sfx.bounce(0.55);
    updateScoreUI();
    return true;
  }

  function drop(feetPos, playerYaw) {
    if (mode !== 'dribble' && mode !== 'charge') return false;
    mode = 'loose';
    charge = 0;
    jumpActive = false;
    jumpOffset = 0;
    arcGroup.visible = false;
    const fx = -Math.sin(playerYaw);
    const fz = -Math.cos(playerYaw);
    ball.position.set(feetPos.x + fx * 0.45, Math.max(COURT_FLOOR_Y + BALL_RADIUS + 0.25, feetPos.y + 0.65), feetPos.z + fz * 0.45);
    ballVel.set(fx * 1.4, 1.2, fz * 1.4);
    return true;
  }

  function startCharge(feetPos, playerYaw) {
    if (mode !== 'dribble' || !inCourtZone) return false;
    targetHoop = pickBestHoop(feetPos, playerYaw);
    mode = 'charge';
    charge = 0.10;
    chargeDir = 1;
    gatherT = 0;
    return true;
  }

  function launchBallFromApex(feetPos, playerYaw) {
    const hoop = targetHoop || pickBestHoop(feetPos, playerYaw);
    const fx = -Math.sin(playerYaw);
    const fz = -Math.cos(playerYaw);
    const rx = Math.cos(playerYaw);
    const rz = -Math.sin(playerYaw);
    const releasePos = new THREE.Vector3();
    if (rightHandBone) {
      rightHandBone.getWorldPosition(handRPos);
      releasePos.set(
        handRPos.x + fx * 0.08,
        handRPos.y + 0.06,
        handRPos.z + fz * 0.08
      );
    } else {
      releasePos.set(
        feetPos.x + fx * 0.30 + rx * 0.11,
        feetPos.y + jumpOffset + 1.96,
        feetPos.z + fz * 0.30 + rz * 0.11
      );
    }
    ball.position.copy(releasePos);
    prevBallPos.copy(releasePos);

    const { vel } = computeShotVelocity(releasePos, hoop, pendingPower);
    ballVel.copy(vel);

    mode = 'flight';
    shotScored = false;
    shotHitRim = false;
    shotHitBoard = false;
    shotFlightTime = 0;
    shotOriginDist = Math.hypot(hoop.rim.x - feetPos.x, hoop.rim.z - feetPos.z);
    attempts += 1;
    updateScoreUI();
    sfx.bounce(0.45);
  }

  function releaseShot(feetPos, playerYaw) {
    if (mode !== 'charge') return false;
    pendingPower = charge;
    charge = 0;
    arcGroup.visible = false;
    // Start 2K-style standing jump shot: rise smoothly, release at apex!
    mode = 'jump';
    jumpActive = true;
    jumpReleased = false;
    jumpT = 0;
    jumpOffset = 0;
    return true;
  }

  function handleBallPhysics(dt, floorY) {
    prevBallPos.copy(ball.position);
    ballVel.y -= GRAVITY * dt;
    ball.position.addScaledVector(ballVel, dt);
    if (mode === 'flight') shotFlightTime += dt;

    // Spin visual
    const horizSpeed = Math.hypot(ballVel.x, ballVel.z);
    if (horizSpeed > 0.05) {
      ball.rotation.x += (ballVel.z / BALL_RADIUS) * dt * 0.65;
      ball.rotation.z -= (ballVel.x / BALL_RADIUS) * dt * 0.65;
    }

    // Backboard & rim collisions for all hoops when ball is high
    if (ball.position.y > 2.3) {
      for (const h of HOOPS) {
        const dxB = ball.position.x - h.board.x;
        const dyB = ball.position.y - h.board.y;
        const dzB = ball.position.z - h.board.z;
        if (Math.abs(dxB) > 1.8 || Math.abs(dzB) > 1.8 || Math.abs(dyB) > 1.2) continue;

        // Backboard plane check (1.8m wide x 1.05m tall)
        const signedD = dxB * h.fwd.x + dzB * h.fwd.z;
        const sideD = dxB * -h.fwd.z + dzB * h.fwd.x;
        if (Math.abs(sideD) <= 0.92 && Math.abs(dyB) <= 0.56 && signedD < BALL_RADIUS && signedD > -0.18) {
          const vn = ballVel.x * h.fwd.x + ballVel.z * h.fwd.z;
          if (vn < 0) {
            ball.position.addScaledVector(h.fwd, BALL_RADIUS - signedD);
            ballVel.x -= 1.62 * vn * h.fwd.x;
            ballVel.z -= 1.62 * vn * h.fwd.z;
            ballVel.y *= 0.85;
            shotHitBoard = true;
            sfx.bounce(0.75);
          }
        }

        // Rim torus collision (ring at h.rim, radius RIM_RADIUS)
        const rdx = ball.position.x - h.rim.x;
        const rdz = ball.position.z - h.rim.z;
        const rHoriz = Math.hypot(rdx, rdz);
        const rdy = ball.position.y - h.rim.y;
        if (rHoriz > 0.001 && rHoriz < RIM_RADIUS + BALL_RADIUS + 0.08 && Math.abs(rdy) < BALL_RADIUS + 0.08) {
          // Closest point on rim ring
          const ringX = h.rim.x + (rdx / rHoriz) * RIM_RADIUS;
          const ringZ = h.rim.z + (rdz / rHoriz) * RIM_RADIUS;
          tmpVec.set(ball.position.x - ringX, rdy, ball.position.z - ringZ);
          const distToTube = tmpVec.length();
          const tubeRad = 0.016;
          if (distToTube < BALL_RADIUS + tubeRad && distToTube > 0.0001) {
            tmpVec.divideScalar(distToTube);
            ball.position.set(
              ringX + tmpVec.x * (BALL_RADIUS + tubeRad),
              h.rim.y + tmpVec.y * (BALL_RADIUS + tubeRad),
              ringZ + tmpVec.z * (BALL_RADIUS + tubeRad)
            );
            const vn = ballVel.dot(tmpVec);
            if (vn < 0) {
              ballVel.addScaledVector(tmpVec, -1.55 * vn);
              ballVel.multiplyScalar(0.82);
              shotHitRim = true;
              sfx.rim(Math.min(1, Math.abs(vn) / 6));
            }
          }
        }

        // Score detection: ball crosses rim height downward inside hoop opening
        if (!shotScored && prevBallPos.y >= h.rim.y && ball.position.y < h.rim.y && ballVel.y < -0.5) {
          const tCross = (prevBallPos.y - h.rim.y) / Math.max(0.001, prevBallPos.y - ball.position.y);
          const cx = THREE.MathUtils.lerp(prevBallPos.x, ball.position.x, tCross);
          const cz = THREE.MathUtils.lerp(prevBallPos.z, ball.position.z, tCross);
          const distCenter = Math.hypot(cx - h.rim.x, cz - h.rim.z);
          if (distCenter < RIM_RADIUS - 0.025) {
            shotScored = true;
            // Net drag slows the ball cleanly as it drops through
            ballVel.x *= 0.28;
            ballVel.z *= 0.28;
            ballVel.y = Math.max(ballVel.y * 0.65, -3.5);

            const isThree = shotOriginDist >= THREE_PT_DIST;
            const pts = isThree ? 3 : 2;
            points += pts;
            makes += 1;
            streak += 1;
            updateScoreUI();
            sfx.swish();

            rimPulse.position.set(h.rim.x, h.rim.y + 0.01, h.rim.z);
            rimPulse.scale.setScalar(1);
            rimPulse.visible = true;
            pulseTimer = 0.65;

            const style = !shotHitRim && !shotHitBoard
              ? (isThree ? '空心三分！' : '空心入网！')
              : shotHitBoard
                ? (isThree ? '打板三分！' : '打板命中！')
                : (isThree ? '三分命中！' : '中投命中！');
            const combo = streak >= 3 ? ` · ${streak}连中` : '';
            showToast(`${style} +${pts}${combo}`, 'score');
          }
        }
      }
    }

    // Floor bounce
    const groundY = Math.max(COURT_FLOOR_Y, floorY) + BALL_RADIUS;
    if (ball.position.y <= groundY) {
      ball.position.y = groundY;
      if (Math.abs(ballVel.y) > 0.65) {
        sfx.bounce(Math.min(1, Math.abs(ballVel.y) / 9));
        ballVel.y = -ballVel.y * 0.72;
        ballVel.x *= 0.88;
        ballVel.z *= 0.88;
      } else {
        ballVel.y = 0;
        const damp = Math.exp(-2.8 * dt);
        ballVel.x *= damp;
        ballVel.z *= damp;
      }

      if (mode === 'flight' && shotFlightTime > 0.45) {
        if (!shotScored) {
          streak = 0;
          updateScoreUI();
          showToast('差一点，去捡球再来！', 'miss');
        }
        mode = 'loose';
      }
    }

    // Keep ball inside court fence when bouncing in court zone
    if (ball.position.x < COURT_BOUNDS.minX && ball.position.z < -120 && ball.position.z > -164) {
      ball.position.x = COURT_BOUNDS.minX;
      ballVel.x = Math.abs(ballVel.x) * 0.6;
    } else if (ball.position.x > COURT_BOUNDS.maxX && ball.position.z < -120 && ball.position.z > -164) {
      ball.position.x = COURT_BOUNDS.maxX;
      ballVel.x = -Math.abs(ballVel.x) * 0.6;
    }
    if (ball.position.z < COURT_BOUNDS.minZ && ball.position.x > -56 && ball.position.x < 46) {
      ball.position.z = COURT_BOUNDS.minZ;
      ballVel.z = Math.abs(ballVel.z) * 0.6;
    } else if (ball.position.z > COURT_BOUNDS.maxZ && ball.position.x > -56 && ball.position.x < 46) {
      ball.position.z = COURT_BOUNDS.maxZ;
      ballVel.z = -Math.abs(ballVel.z) * 0.6;
    }
  }

  const fine = matchMedia('(pointer:fine)');
  let lastPrompt;
  function updatePromptUI(canInteract) {
    const desktop = fine.matches;
    const state = [mode, inCourtZone, canInteract, nearBall, desktop].join('/');
    if (lastPrompt === state) return;
    lastPrompt = state;
    if (shootBtn) shootBtn.textContent = desktop ? '按住投篮 (J)' : '按住投篮';
    if (dropBtn) dropBtn.textContent = desktop ? '放球 (B)' : '放球';
    const holding = mode === 'dribble' || mode === 'charge' || mode === 'jump';

    if (hudEl) {
      hudEl.hidden = !inCourtZone;
    }
    if (meterWrap) {
      meterWrap.hidden = !inCourtZone || mode !== 'charge';
    }
    if (shootBtn) {
      shootBtn.hidden = !inCourtZone || !(mode === 'dribble' || mode === 'charge');
    }
    if (dropBtn) {
      dropBtn.hidden = !inCourtZone || !(mode === 'dribble' || mode === 'charge');
    }

    if (promptBtn) {
      if (!inCourtZone || !canInteract || holding) {
        promptBtn.hidden = true;
      } else if (nearBall) {
        promptBtn.hidden = false;
        const label = desktop ? '捡起篮球  [E / B]' : '捡起篮球';
        if (promptBtn.textContent !== label) promptBtn.textContent = label;
      } else {
        promptBtn.hidden = false;
        const label = desktop ? '召唤篮球  [B]' : '拿球开打';
        if (promptBtn.textContent !== label) promptBtn.textContent = label;
      }
    }
  }

  // Bind UI buttons
  if (promptBtn) {
    promptBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      pickup(lastFeetPos);
    });
  }
  if (dropBtn) {
    dropBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      drop(lastFeetPos, lastYaw);
    });
  }
  if (shootBtn) {
    let shooter = null;
    shootBtn.addEventListener('pointerdown', e => {
      e.preventDefault();
      e.stopPropagation();
      if (shooter !== null || !startCharge(lastFeetPos, lastYaw)) return;
      shooter = e.pointerId;
      shootBtn.setPointerCapture(e.pointerId);
    });
    shootBtn.addEventListener('pointerup', e => {
      if (shooter !== e.pointerId) return;
      shooter = null;
      releaseShot(lastFeetPos, lastYaw);
    });
    const cancel = e => {
      if (e.type !== 'blur' && shooter !== e.pointerId) return;
      shooter = null;
      if (mode === 'charge') {
        mode = 'dribble';
        arcGroup.visible = false;
        charge = gatherT = 0;
      }
    };
    shootBtn.addEventListener('pointercancel', cancel);
    shootBtn.addEventListener('lostpointercapture', cancel);
    window.addEventListener('blur', cancel);
  }

  const lastFeetPos = new THREE.Vector3();
  let lastYaw = 0;

  updateScoreUI();

  return {
    ball,
    get holding() { return mode === 'dribble' || mode === 'charge' || mode === 'jump'; },
    get charging() { return mode === 'charge'; },
    get jumping() { return jumpActive; },
    get jumpOffset() { return jumpOffset; },
    get inCourtZone() { return inCourtZone; },
    get nearBall() { return nearBall; },
    get desiredYaw() { return desiredYawRef; },
    get rigState() {
      if (jumpActive) {
        return { mode: 'jump', phase: 0, charge: pendingPower, gather: 1, jumpT, released: jumpReleased, release: 0 };
      }
      if (mode === 'dribble') {
        return { mode: 'dribble', phase: dribblePhase, charge: 0, gather: 0, jumpT: 0, released: false, release: 0 };
      }
      if (mode === 'charge') {
        return { mode: 'charge', phase: dribblePhase, charge, gather: gatherT, jumpT: 0, released: false, release: 0 };
      }
      if (releaseTimer > 0) {
        return { mode: 'release', phase: 0, charge: 0, gather: 0, jumpT: 1, released: true, release: releaseTimer / 0.38 };
      }
      return null;
    },

    attachHands(rBone, lBone) {
      rightHandBone = rBone || null;
      leftHandBone = lBone || null;
    },

    toggleBall(feetPos, playerYaw) {
      if (mode === 'dribble' || mode === 'charge') {
        return drop(feetPos, playerYaw);
      }
      if (feetPos && isInsideCourtZone(feetPos)) {
        return pickup(feetPos);
      }
      return false;
    },

    pickupIfNear(feetPos) {
      if (inCourtZone && nearBall && mode === 'loose') return pickup(feetPos);
      return false;
    },

    startShoot(feetPos, playerYaw) {
      return startCharge(feetPos, playerYaw);
    },

    releaseShoot(feetPos, playerYaw) {
      return releaseShot(feetPos, playerYaw);
    },

    cancelIfBlocked(feetPos, playerYaw) {
      if (mode === 'dribble' || mode === 'charge') drop(feetPos, playerYaw);
    },

    update(dt, feetPos, playerYaw, horizSpeed, canPlay) {
      lastFeetPos.copy(feetPos);
      lastYaw = playerYaw;
      inCourtZone = isInsideCourtZone(feetPos);
      desiredYawRef.active = false;

      if (releaseTimer > 0) releaseTimer = Math.max(0, releaseTimer - dt);

      if (pulseTimer > 0) {
        pulseTimer = Math.max(0, pulseTimer - dt);
        const p = 1 - pulseTimer / 0.65;
        rimPulse.scale.setScalar(1 + p * 1.15);
        pulseMat.opacity = (1 - p) * 0.78;
        if (pulseTimer <= 0) rimPulse.visible = false;
      }

      if (toastTimer > 0) {
        toastTimer = Math.max(0, toastTimer - dt);
        if (toastTimer <= 0 && toastEl) toastEl.hidden = true;
      }

      if ((!canPlay || !inCourtZone) && (mode === 'dribble' || mode === 'charge')) {
        drop(feetPos, playerYaw);
        if (!inCourtZone) {
          ball.position.x = THREE.MathUtils.clamp(ball.position.x, COURT_BOUNDS.minX + 0.5, COURT_BOUNDS.maxX - 0.5);
          ball.position.z = THREE.MathUtils.clamp(ball.position.z, COURT_BOUNDS.minZ + 0.5, COURT_BOUNDS.maxZ - 0.5);
          ball.position.y = COURT_FLOOR_Y + BALL_RADIUS;
          ballVel.set(0, 0, 0);
        }
      }

      const fx = -Math.sin(playerYaw);
      const fz = -Math.cos(playerYaw);
      const rx = Math.cos(playerYaw);
      const rz = -Math.sin(playerYaw);

      if (mode === 'dribble') {
        // Crisp, rhythmic basketball dribble cadence: ~1.55 bounces/sec idle, up to ~2.25 running
        const bouncesPerSec = 1.55 + THREE.MathUtils.clamp(horizSpeed * 0.11, 0, 0.72);
        dribblePhase += dt * bouncesPerSec * Math.PI;
        const bounceIdx = Math.floor(dribblePhase / Math.PI);
        if (bounceIdx !== lastBounceIdx) {
          lastBounceIdx = bounceIdx;
          sfx.bounce(0.30 + Math.min(0.32, horizSpeed * 0.05));
        }

        // Parabolic gravity bounce synced directly to the real right hand bone!
        const u = (dribblePhase % Math.PI) / Math.PI;
        const arc = Math.pow(4 * u * (1 - u), 0.78);
        const groundY = feetPos.y + BALL_RADIUS;
        if (rightHandBone) {
          rightHandBone.getWorldPosition(handRPos);
          const bx = handRPos.x + fx * 0.03;
          const bz = handRPos.z + fz * 0.03;
          const topY = Math.max(groundY + 0.18, handRPos.y - BALL_RADIUS - 0.015);
          ball.position.set(bx, THREE.MathUtils.lerp(groundY, topY, arc), bz);
        } else {
          const handY = feetPos.y + 0.84;
          const bx = feetPos.x + rx * 0.21 + fx * 0.33;
          const bz = feetPos.z + rz * 0.21 + fz * 0.33;
          ball.position.set(bx, THREE.MathUtils.lerp(groundY, handY, arc), bz);
        }
        ball.rotation.x += dt * (3.2 + horizSpeed * 1.5);

        targetHoop = pickBestHoop(feetPos, playerYaw);
        if (distEl && targetHoop) {
          const d = Math.hypot(targetHoop.rim.x - feetPos.x, targetHoop.rim.z - feetPos.z);
          const tag = d >= THREE_PT_DIST ? '三分线外' : d >= 3.2 ? '中距离' : '篮下';
          const label = `${tag} ${d.toFixed(1)}m`;
          if (distEl.textContent !== label) distEl.textContent = label;
        }
        arcGroup.visible = false;
      } else if (mode === 'charge') {
        // Smooth one-way gather to shooting pocket (0 -> 1 in 0.30s) so pose holds rock-steady
        gatherT = Math.min(1, gatherT + dt / 0.30);
        // Oscillate shot power bar smoothly
        charge += chargeDir * dt * 1.05;
        if (charge >= 1) { charge = 1; chargeDir = -1; }
        else if (charge <= 0.08) { charge = 0.08; chargeDir = 1; }

        targetHoop = pickBestHoop(feetPos, playerYaw);
        const aimDx = targetHoop.rim.x - feetPos.x;
        const aimDz = targetHoop.rim.z - feetPos.z;
        desiredYawRef.active = true;
        desiredYawRef.yaw = Math.atan2(-aimDx, -aimDz);

        // Nest ball cleanly between right shooting hand & left guide hand
        if (rightHandBone && leftHandBone) {
          rightHandBone.getWorldPosition(handRPos);
          leftHandBone.getWorldPosition(handLPos);
          ball.position.set(
            THREE.MathUtils.lerp(handLPos.x, handRPos.x, 0.58) + fx * 0.075,
            THREE.MathUtils.lerp(handLPos.y, handRPos.y, 0.65) + 0.045,
            THREE.MathUtils.lerp(handLPos.z, handRPos.z, 0.58) + fz * 0.075
          );
        } else {
          const pocketY = feetPos.y + 1.24 + gatherT * 0.32;
          ball.position.set(
            feetPos.x + fx * 0.28 + rx * 0.10,
            pocketY,
            feetPos.z + fz * 0.28 + rz * 0.10
          );
        }

        if (meterFill) {
          meterFill.style.width = `${Math.round(charge * 100)}%`;
          const err = Math.abs(charge - SWEET_CENTER);
          meterFill.dataset.zone = err <= SWEET_PERFECT ? 'perfect' : err <= SWEET_GOOD ? 'good' : 'miss';
        }
        if (distEl) {
          const d = Math.hypot(aimDx, aimDz);
          const tag = d >= THREE_PT_DIST ? '三分出手' : d >= 3.2 ? '中投出手' : '近筐出手';
          const label = `${tag} ${d.toFixed(1)}m`;
          if (distEl.textContent !== label) distEl.textContent = label;
        }

        // Render preview arc dots from the future apex release point
        const apexPreviewStart = tmpVec.set(
          feetPos.x + fx * 0.30 + rx * 0.11,
          feetPos.y + 0.44 + 1.96,
          feetPos.z + fz * 0.30 + rz * 0.11
        );
        const { vel, flightT } = computeShotVelocity(apexPreviewStart, targetHoop, charge);
        arcGroup.visible = true;
        for (let i = 0; i < ARC_DOTS; i++) {
          const t = ((i + 1) / (ARC_DOTS + 1)) * flightT;
          tmpVec2.set(
            apexPreviewStart.x + vel.x * t,
            apexPreviewStart.y + vel.y * t - 0.5 * GRAVITY * t * t,
            apexPreviewStart.z + vel.z * t
          );
          arcDots[i].position.copy(tmpVec2);
        }
      } else {
        // Free ball physics (loose or in-flight) unless still rising in jump-shot hand
        if (mode !== 'jump') {
          const floorEst = isInsideCourtZone(ball.position) ? COURT_FLOOR_Y : feetPos.y;
          handleBallPhysics(dt, floorEst);
        }
      }

      // Advance 2K-style standing jump-shot arc (crisp 80ms anticipation dip -> explosive leap -> apex release)
      if (jumpActive) {
        const JUMP_DUR = 0.64;
        jumpT = Math.min(1, jumpT + dt / JUMP_DUR);
        const airT = THREE.MathUtils.clamp((jumpT - 0.10) / 0.84, 0, 1);
        jumpOffset = Math.sin(airT * Math.PI) * 0.48;

        if (targetHoop) {
          const aimDx = targetHoop.rim.x - feetPos.x;
          const aimDz = targetHoop.rim.z - feetPos.z;
          desiredYawRef.active = true;
          desiredYawRef.yaw = Math.atan2(-aimDx, -aimDz);
        }

        if (!jumpReleased) {
          if (rightHandBone) {
            rightHandBone.getWorldPosition(handRPos);
            ball.position.set(
              handRPos.x + fx * 0.075,
              handRPos.y + 0.055,
              handRPos.z + fz * 0.075
            );
          } else {
            const riseFrac = Math.min(1, jumpT / 0.42);
            const handY = feetPos.y + jumpOffset + THREE.MathUtils.lerp(1.56, 1.96, riseFrac);
            ball.position.set(
              feetPos.x + fx * 0.29 + rx * 0.11,
              handY,
              feetPos.z + fz * 0.29 + rz * 0.11
            );
          }
          if (jumpT >= 0.42) {
            jumpReleased = true;
            launchBallFromApex(feetPos, playerYaw);
          }
        }

        if (jumpT >= 1) {
          jumpActive = false;
          jumpOffset = 0;
          releaseTimer = 0.38;
        }
      }

      // Ground shadow ring follows ball XZ
      const shadowGround = isInsideCourtZone(ball.position) ? COURT_FLOOR_Y : Math.min(feetPos.y, ball.position.y - BALL_RADIUS);
      const heightAbove = Math.max(0, ball.position.y - BALL_RADIUS - shadowGround);
      ballShadow.position.set(ball.position.x, shadowGround + 0.008, ball.position.z);
      const sScale = THREE.MathUtils.clamp(1.05 - heightAbove * 0.14, 0.35, 1.15);
      ballShadow.scale.setScalar(sScale);
      shadowMat.opacity = THREE.MathUtils.clamp(0.24 - heightAbove * 0.045, 0.04, 0.24);

      const distToBall = Math.hypot(ball.position.x - feetPos.x, ball.position.z - feetPos.z);
      nearBall = mode === 'loose' && distToBall < PICKUP_RANGE && Math.abs(ball.position.y - (feetPos.y + BALL_RADIUS)) < 1.3;

      updatePromptUI(canPlay);
    },
  };
}

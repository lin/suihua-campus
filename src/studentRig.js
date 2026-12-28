import { Euler, Quaternion, MathUtils } from 'three';

// Rotate around the model's axes in its bind pose. VRoid joints each have
// their own local axes, including opposite axes on the left and right.
export function studentRig(model) {
  const rotation = new Euler();
  const target = new Quaternion();
  function joint(name) {
    const bone = model.getObjectByName('J_Bip_' + name);
    if (!bone?.isBone) throw new Error('Missing student joint: ' + name);
    const rest = bone.getWorldQuaternion(new Quaternion());
    const parentInverse = bone.parent.getWorldQuaternion(new Quaternion()).invert();
    return (x, z, blend, y = 0) => {
      target.setFromEuler(rotation.set(x, y, z)).premultiply(parentInverse).multiply(rest);
      bone.quaternion.slerp(target, blend);
    };
  }

  // The model carries matching vertex and normal deltas for each gather.
  function fold(name) {
    const mesh = model.getObjectByName(name);
    const weights = mesh?.morphTargetInfluences;
    return (amount, blend) => {
      if (weights) weights[0] = MathUtils.lerp(weights[0],MathUtils.clamp(amount,0,1),blend);
    };
  }
  const waist = fold('Jacket');
  const sides = ['L', 'R'].map((side, i) => ({
    sign: i ? -1 : 1,
    sleeve: fold(i ? 'Sleeve001' : 'Sleeve'),
    trouser: fold(i ? 'Track_pants001' : 'Track_pants'),
    shoulder: joint(side + '_Shoulder'),
    arm: joint(side + '_UpperArm'),
    elbow: joint(side + '_LowerArm'),
    wrist: joint(side + '_Hand'),
    fingers: ['Index', 'Middle', 'Ring', 'Little', 'Thumb'].map(name =>
      [1, 2, 3].map(n => joint(side + '_' + name + n))),
    thigh: joint(side + '_UpperLeg'),
    knee: joint(side + '_LowerLeg'),
    foot: joint(side + '_Foot'),
  }));
  const spine = joint('C_Spine');
  const hips = model.getObjectByName('J_Bip_C_Hips');
  const height = hips.position.y;
  const chest = joint('C_Chest');
  const pelvis = joint('C_Hips');
  const neck = joint('C_Neck');
  let phase = 0, time = 0, climbPhase = 0, impact = 0, fall = 0;
  let glide = 0, flightWeight = 0;
  return (dt, speed, {run = 0, vertical = 0, airborne, flying, bank = 0, flare = 0, mode, elevation = .6, slope = 0, basketball = null}) => {
    flightWeight = MathUtils.damp(flightWeight, flying ? 1 : 0, 8, dt);
    const blend = 1 - Math.exp(-(flying || flightWeight > .1 ? 9 : 24) * dt);
    glide = MathUtils.damp(glide, flying ? MathUtils.smoothstep(speed, 1, 16) * (1 - flare) : 0, 6, dt);
    const float = Math.sin(time * 2.8) * (1 - glide) * (1 - flare);
    const climbRate = MathUtils.clamp(vertical / 10, -1, 1);
    // Positive yaw turns left. The avatar faces +Z before the mount's half-turn.
    const turn = flying ? bank * (1 - flare) : 0;
    const roll = -.50 * turn;
    const climb = mode === 'climb', swing = mode === 'swing', sit = mode === 'sit';
    const ground = !mode && !airborne && !flying;
    const pace = ground ? MathUtils.smoothstep(speed, .08, 3.8) : 0;
    const grade = ground ? MathUtils.clamp(slope, -1, 1) : 0;
    time += dt;
    if (ground) phase += dt * pace * (8.8 + 4.6 * run);
    if (climb) climbPhase += dt * 8;
    // Store peak descent speed until contact, then absorb it in both legs.
    impact *= Math.exp(-10 * dt);
    if (ground && fall > 2) impact = Math.min(1, fall / 8);
    fall = flying ? flare * 3.8 : airborne && !mode ? Math.max(fall, -vertical) : 0;
    if (!ground) impact = 0;
    const drop = MathUtils.smoothstep(-vertical, -3, 5);
    const breath = Math.sin(time * 2.5) * (sit ? 0.85 : ground ? 1-pace : 0);
    const beat = Math.sin(phase)*pace;
    const bDrib = ground && basketball?.mode === 'dribble';
    const bDribU = bDrib ? (basketball.phase % Math.PI) / Math.PI : 0;
    const bDribPump = bDrib ? Math.pow(4 * bDribU * (1 - bDribU), 0.78) : 0;
    const bGather = ground && basketball?.mode === 'charge' ? MathUtils.smoothstep(basketball.gather ?? 1, 0, 1) : 0;
    const bJump = basketball?.mode === 'jump';
    const bJumpT = bJump ? basketball.jumpT : 0;
    const bJumpDip = bJump && bJumpT < 0.16 ? Math.sin((bJumpT / 0.16) * Math.PI) : 0;
    const bJumpLand = bJump && bJumpT > 0.84 ? Math.sin(((bJumpT - 0.84) / 0.16) * Math.PI) : 0;
    const bAir = bJump ? Math.sin(MathUtils.clamp((bJumpT - 0.10) / 0.84, 0, 1) * Math.PI) : 0;
    const bLookUp = bGather > 0 ? 0.20 * bGather : bJump ? 0.24 * Math.max(0.4, bAir) : basketball?.mode === 'release' ? 0.18 * basketball.release : 0;
    const dribIdle = bDrib ? (1 - pace) : 0;
    const bob = flying ? .038 * float + .05 * glide : sit ? -0.345 + .003*breath
      : bJump ? -0.075 * bJumpDip - 0.065 * bJumpLand
      : pace * ((.032 + .045*run)*Math.cos(phase)**2 - .024)
      + .005*breath - .105*impact - .095*bGather
      - dribIdle * (0.042 + (1 - bDribPump) * 0.026);
    hips.position.y = MathUtils.lerp(hips.position.y, height + bob, sit ? 1 - Math.exp(-14 * dt) : blend);
    const lean = sit ? -.09 + .018*breath : climb ? .035 : swing ? -.36 : flying ? .08 + glide * (.94 - .23 * climbRate) + .024 * float :
      bJump ? -0.07 * bAir + 0.12 * bJumpDip + 0.09 * bJumpLand :
      bGather > 0 ? 0.15 * bGather :
      bDrib ? MathUtils.lerp(0.14 + (1 - bDribPump) * 0.045, pace * (.09 + .21*run + grade*.15), pace) :
      airborne ? .15 - .12*drop : pace*(.08+.21*run + grade*.15) + .39*impact + .025*breath;
    // Align right shooting shoulder toward hoop during jump shot; subtle rhythm sway during dribble
    const bTwist = (bGather > 0 || bJump || basketball?.mode === 'release')
      ? 0.20
      : bDrib ? dribIdle * (-0.08 + (1 - bDribPump) * 0.07) : 0;
    const twist = sit ? 0 : climb ? .17*Math.sin(climbPhase) : swing ? .23 : bTwist + (bGather > 0 || bJump ? 0 : beat*(.12+.12*run));
    // Counter the raised sternum in the bind pose with a relaxed upper back.
    waist(sit ? .24 : .12 + .58*Math.abs(beat) + .8*impact + .55*Math.abs(lean), 1-Math.exp(-12*dt));
    const relax = sit ? .11 : ground ? .16 - .065*run : 0;
    chest(relax, 0, blend, .13*turn);
    pelvis(lean*(flying ? .78 : .38), roll - .055*beat, blend, -twist*.52);
    spine(lean*(flying ? .22 : .62), swing ? -.16 : .08*beat + roll*.18, blend, twist*1.45);
    neck(-relax*.73 - lean*.78 - bLookUp - (climb || swing ? .34 : 0), -.03*beat - roll*.48, blend, -twist*.74 + .32*turn);

    for (const { sign, shoulder, arm, elbow, wrist, fingers, thigh, knee, foot, sleeve, trouser } of sides) {
      // Opposite limbs lead. Delay the heel lift and the arm return.
      const stride = sign*beat;
      const recovery = pace*Math.max(0, sign*Math.cos(phase-.28));
      const reach = -sign*Math.sin(phase-.22)*pace;
      const uphill = Math.max(0, grade);
      const downhill = Math.max(0, -grade);
      let bend = .07 + recovery*(.63+.85*run + uphill*.32) + downhill*.14*pace + .98*impact;
      let lift = -stride*(.52+.34*run) - .48*bend - uphill*.12*pace - .17*impact;
      let pitch = .13 + pace*(.12+.35*run) - reach*(.46+.36*run) + .56*impact;
      let spread = 1.36 - .12*pace - .4*impact + breath*.025;
      let flexion = .21 + pace*(.28+.88*run) + reach*.2;
      let open = .025, toe = -.8*(lift+bend) + .35*recovery;
      if (sit) {
        lift = -1.48;
        bend = 1.48;
        open = .065;
        toe = .03;
        pitch = .09 + breath*.008;
        spread = 1.19;
        flexion = .26;
      } else if (climb) {
        const pull = sign*Math.sin(climbPhase);
        bend = .96 + .48*pull;
        lift = -.65 - .39*pull;
        open = .39;
        toe = -.38;
        pitch = -1.63 + .71*pull;
        spread = 1.19;
        flexion = .42 + .34*pull;
      } else if (swing) {
        const gripSide = sign < 0;
        lift = gripSide ? -1.38 : .28;
        bend = gripSide ? 1.32 : .56;
        open = .23;
        toe = .22;
        pitch = gripSide ? -1.83 - elevation : .84;
        spread = gripSide ? 1.46 : .68;
        flexion = gripSide ? .13 : .55;
      } else if (flying) {
        // Relax one knee in hover, trail both feet in cruise and reach for the floor on approach.
        const hover = (1 - glide) * (1 - flare);
        lift = (.17 + sign*.018)*glide - (.26 + sign*.19 + .05*float)*hover - .05*flare;
        bend = (.55 + sign*.22 + .06*float)*hover + (.16 + sign*.025)*glide + .12*flare;
        open = .055 + .09*hover;
        toe = .39*hover + .49*glide - .07*flare;
        // Tuck the inside limbs and let the outer arm follow the arc.
        const inside = Math.max(0, sign*turn);
        bend += .51*inside;
        lift -= .09*inside;
        pitch = .10 - .16*glide + .035*float;
        spread = 1.09 - .49*glide - .07*climbRate + .04*float + sign*.13*turn + .13*flare;
        flexion = .34 - .06*glide + .04*float + .76*inside;
      } else if (airborne) {
        lift = -.48 - sign*(.68-.47*drop);
        bend = .96 + sign*.27 - .44*drop;
        open = .17;
        toe = .28 - .34*drop;
        pitch = (-.48 + sign*1.05)*(1-drop) - .23*drop;
        spread = 1.08 - .64*drop;
        flexion = .89 - .55*drop;
      } else if (basketball) {
        if (basketball.mode === 'dribble') {
          const pump = bDribPump;
          // Athletic staggered basketball stance when standing/slow-dribbling
          if (dribIdle > 0.05) {
            const push = 1 - pump;
            const stanceLift = (sign > 0 ? -0.22 : 0.06) - push * 0.06;
            const stanceBend = 0.24 + push * 0.10;
            lift = MathUtils.lerp(lift, stanceLift, dribIdle);
            bend = MathUtils.lerp(bend, stanceBend, dribIdle);
            open = MathUtils.lerp(open, 0.085, dribIdle);
            toe = MathUtils.lerp(toe, -(stanceLift + stanceBend) * 0.82, dribIdle);
          }
          if (sign < 0) {
            // Right arm dribbles rhythmically with forearm forward over the ball
            pitch = -0.14 - pump * 0.26;
            spread = 1.24;
            flexion = 1.02 + pump * 0.56;
          } else {
            // Left guard/balance arm slightly raised & bent, subtly counter-bobbing
            pitch = -0.32 + (1 - pump) * 0.08 + reach * 0.16;
            spread = 1.20;
            flexion = 0.76 - (1 - pump) * 0.08;
          }
        } else if (basketball.mode === 'charge') {
          // Smooth one-way 2K gather into staggered athletic stance & forehead set point
          const g = bGather;
          lift = (sign < 0 ? -0.26 : -0.08) * g - 0.12 * g;
          bend = 0.14 + 0.44 * g;
          open = 0.065;
          toe = -(lift + bend) * 0.85;
          if (sign < 0) {
            // Right shooting arm: tucked elbow, rises smoothly to right forehead set point
            pitch = MathUtils.lerp(-0.55, -1.68, g);
            spread = 1.38;
            flexion = MathUtils.lerp(1.10, 1.36, g);
          } else {
            // Left guide hand: supports side of ball smoothly
            pitch = MathUtils.lerp(-0.45, -1.52, g);
            spread = 1.22;
            flexion = MathUtils.lerp(0.95, 1.28, g);
          }
        } else if (basketball.mode === 'jump') {
          // 2K jump shot: brief dip -> vertical elevation -> apex extension -> soft landing
          const jt = basketball.jumpT;
          const air = bAir;
          const ext = MathUtils.smoothstep(jt, 0.14, 0.42);
          const land = bJumpLand;
          const dip = bJumpDip;
          lift = (sign < 0 ? -0.22 : -0.09) * air - 0.22 * dip - 0.18 * land;
          bend = 0.08 * air + 0.56 * dip + 0.46 * land;
          open = 0.05;
          toe = 0.34 * air - 0.25 * dip - 0.22 * land;
          if (sign < 0) {
            // Right shooting arm extends cleanly straight up & forward
            pitch = MathUtils.lerp(-1.68, -2.42, ext);
            spread = 1.42;
            flexion = MathUtils.lerp(1.36, 0.08, ext);
          } else {
            // Left guide hand stays at forehead height & peels off cleanly
            pitch = MathUtils.lerp(-1.52, -1.78, ext);
            spread = MathUtils.lerp(1.22, 1.30, ext);
            flexion = MathUtils.lerp(1.28, 0.52, ext);
          }
        } else if (basketball.mode === 'release') {
          // Hold follow-through smoothly after landing, then relax
          const k = MathUtils.smoothstep(basketball.release, 0, 1);
          if (sign < 0) {
            pitch = MathUtils.lerp(pitch, -2.32, k);
            spread = MathUtils.lerp(spread, 1.42, k);
            flexion = MathUtils.lerp(flexion, 0.10, k);
          } else {
            pitch = MathUtils.lerp(pitch, -1.55, k);
            spread = MathUtils.lerp(spread, 1.32, k);
            flexion = MathUtils.lerp(flexion, 0.48, k);
          }
        }
      }
      const drape = 1-Math.exp(-15*dt);
      sleeve(.62*flexion + .23*Math.abs(reach), drape);
      trouser(.73*bend + .22*Math.abs(stride), drape);
      thigh(lift, sign*open, blend);
      knee(bend, 0, blend);
      foot(toe, 0, blend);
      // Settle the collar line, then sweep the upper arms back from the shoulder.
      const dropShoulder = flying ? .14 + .12*glide + .02*sign*turn : 0;
      const sweep = flying ? .36*glide + .31*sign*turn : 0;
      shoulder(0, -sign*dropShoulder, blend, sign*.28*sweep);
      arm(pitch, -sign*(spread - dropShoulder), blend, sign*.72*sweep);
      const dribbleRight = sign < 0 && basketball?.mode === 'dribble';
      const dribblePump = dribbleRight ? bDribPump : 0;
      elbow(sit ? -sign * .26 : 0, -sign*(sit ? .10 : .09), blend, -sign*flexion);
      const goose = sign < 0 && ((basketball?.mode === 'jump' && basketball.jumpT > 0.36) || basketball?.mode === 'release');
      const cocked = sign < 0 && (basketball?.mode === 'charge' || (basketball?.mode === 'jump' && basketball.jumpT <= 0.36));
      if (dribbleRight) {
        // Keep forearm straight forward (elbow X=0) and roll ONLY the wrist so palm faces flat down onto the ball
        wrist(1.38, -0.38 + dribblePump * 0.56, blend, 0);
      } else if (goose) {
        // Gooseneck follow-through: wrist flexed downward (Z = -0.82), palm facing rim
        wrist(0.18, -0.82, blend, 0);
      } else if (cocked) {
        // Shooting pocket: wrist cocked back (Z = +0.52) under the ball
        wrist(-0.32, 0.52, blend, 0);
      } else {
        wrist(sit ? -sign*.52 : sign*.15, sit ? sign*.52 : -sign*.07, blend, sit ? 0 : sign*(.06+reach*.045));
      }
      const grip = flying ? .48 : sit ? .22 : dribbleRight ? .68 : climb ? .42 : swing || run > .5 ? 1.75 : 1;
      fingers.forEach(([base, middle, tip], i) => {
        if (i === 4) {
          base(0, -sign * .22, blend, sign * .29);
          middle(0, -sign * .14 * grip, blend, sign * .12);
          tip(0, -sign * .16 * grip, blend);
        } else {
          const curl = -sign * (.28 + i * .065) * grip;
          base(0, curl * .76, blend);
          middle(0, curl * 1.21, blend);
          tip(0, curl * .58, blend);
        }
      });
    }
  };
}

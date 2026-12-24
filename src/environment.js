import * as T from 'three';

/**
 * Shared reactive uniforms consumed by campus materials, vegetation, fountain, and sky.
 */
export const envUniforms = {
  uTime: { value: 0 },
  uSunDir: { value: new T.Vector3(0.45, 0.72, 0.52).normalize() },
  uSunElev: { value: 0.72 },
  uSnow: { value: 0 },      // 0 = summer, 1 = winter snow cover
  uWet: { value: 0 },       // 0 = dry, 1 = rain-slicked surfaces
  uOvercast: { value: 0 },  // 0 = clear, 0.75 = overcast, 0.92 = heavy rain/snow
  uEvening: { value: 0 },   // 0 = day, 1 = night (drives lamps/classrooms)
};

// Suihua latitude (~46.63° N) in radians
const LAT_RAD = T.MathUtils.degToRad(46.63);
const SIN_LAT = Math.sin(LAT_RAD);
const COS_LAT = Math.cos(LAT_RAD);

/**
 * Compute authentic sun direction in Three.js campus coordinates:
 *   North = -X, South = +X, East = -Z, West = +Z, Up = +Y
 * @param {number} minutes - Time of day in [0, 1440)
 * @param {'summer'|'winter'} season
 * @param {T.Vector3} outVec
 * @returns {{ elev: number, sinElev: number }}
 */
export function computeSunDirection(minutes, season, outVec) {
  // Summer solstice-ish (+21.5°) vs. Winter solstice-ish (-21.5°)
  const declDeg = season === 'winter' ? -21.5 : 21.5;
  const decl = T.MathUtils.degToRad(declDeg);
  const sinD = Math.sin(decl);
  const cosD = Math.cos(decl);

  // Suihua is ~127°E (Beijing time is 120°E) -> solar noon around 11:42
  const hours = ((minutes % 1440) + 1440) % 1440 / 60;
  const hourAngle = T.MathUtils.degToRad((hours - 11.7) * 15.0);
  const sinH = Math.sin(hourAngle);
  const cosH = Math.cos(hourAngle);

  const sinElev = SIN_LAT * sinD + COS_LAT * cosD * cosH;
  // Horizontal components: East (+E) in morning, North (+N) toward north
  const east = -cosD * sinH;
  const north = COS_LAT * sinD - SIN_LAT * cosD * cosH;

  // Map to Three.js axes: +X = South (-north), +Y = Up (sinElev), +Z = West (-east)
  outVec.set(-north, sinElev, -east).normalize();
  return {
    elev: Math.asin(T.MathUtils.clamp(sinElev, -1, 1)),
    sinElev,
  };
}

/**
 * Compute directional light vector (uses sun above horizon, gentle high moon at night
 * so shadows never shoot upward from beneath the ground).
 */
export function computeShadowLightDir(sunVec, outLightDir) {
  if (sunVec.y > 0.04) {
    outLightDir.copy(sunVec);
  } else {
    // Smoothly transition to a soft elevated moonlight direction from SE/S
    const t = T.MathUtils.smoothstep(sunVec.y, -0.10, 0.04);
    const moon = new T.Vector3(0.32, 0.62, -0.45).normalize();
    outLightDir.copy(moon).lerp(new T.Vector3(sunVec.x, Math.max(0.08, sunVec.y), sunVec.z).normalize(), t).normalize();
  }
  return outLightDir;
}

/**
 * Evaluate continuous lighting palette for any minute of the day, season, and weather.
 */
export function evaluateAtmosphere(minutes, season, weather) {
  const trueSun = new T.Vector3();
  const { sinElev } = computeSunDirection(minutes, season, trueSun);

  const isWinter = season === 'winter';
  const isOvercast = weather === 'overcast';
  const isPrecip = weather === 'precip';
  const cloudiness = isPrecip ? 0.92 : isOvercast ? 0.74 : 0.0;

  // Smooth elevation factors (physically grounded: golden/amber only when sun is truly low < ~8°)
  const dayFactor = T.MathUtils.smoothstep(sinElev, -0.04, 0.20);
  const highSun = T.MathUtils.smoothstep(sinElev, 0.03, 0.28);
  // Warm sunset/sunrise band peaks right near the horizon (sinElev ~ 0.02, i.e. ~1°),
  // fading out naturally above ~10° (sinElev ~ 0.17) so mid-afternoon is never overly red
  const golden = Math.max(0, 1 - Math.abs(sinElev - 0.02) / 0.13);
  const goldenSmooth = golden * golden * (3 - 2 * golden);
  const twilight = T.MathUtils.smoothstep(sinElev, -0.09, 0.04);
  // Evening lamp power: turns on smoothly as sun dips below ~7°
  const evening = 1.0 - T.MathUtils.smoothstep(sinElev, -0.03, 0.12);
  // Extra lamp boost in gloomy rain/overcast dusk
  const lampPower = T.MathUtils.clamp(evening + (isPrecip ? 0.22 * (1 - highSun) : isOvercast ? 0.08 * (1 - highSun) : 0), 0, 1);

  // Sun / Moon directional light color (warm pale gold at low sun, amber only right at horizon)
  const colDay = new T.Color(isWinter ? 0xfff8ee : 0xfffbf4);
  const colGolden = new T.Color(0xffbd7a);
  const colNight = new T.Color(0x9bbdff);
  const sunColor = colNight.clone()
    .lerp(colGolden, twilight)
    .lerp(colDay, highSun);
  if (cloudiness > 0) {
    const cloudSunTint = new T.Color(isWinter ? 0xdde7f3 : 0xd0d8e2);
    sunColor.lerp(cloudSunTint, cloudiness * 0.65 * dayFactor);
  }

  // Sun / Moon intensity
  const clearDayIntensity = isWinter ? 2.15 : 2.45;
  const clearIntensity = T.MathUtils.lerp(0.20, clearDayIntensity, dayFactor) + goldenSmooth * 0.45;
  const weatherAtten = isPrecip ? 0.22 : isOvercast ? 0.36 : 1.0;
  const sunIntensity = Math.max(0.16, clearIntensity * T.MathUtils.lerp(1.0, weatherAtten, dayFactor));

  // Hemisphere sky & ground bounce colors
  const hemiSkyDay = new T.Color(isWinter ? 0xdbeafe : 0xd4eeff);
  const hemiSkyGolden = new T.Color(0xb8b5e8);
  const hemiSkyNight = new T.Color(0x3a588c);
  const hemiSky = hemiSkyNight.clone().lerp(hemiSkyGolden, twilight).lerp(hemiSkyDay, highSun);
  if (cloudiness > 0) {
    const overcastDaySky = new T.Color(isPrecip ? (isWinter ? 0xb4c2d1 : 0x8e9ba8) : (isWinter ? 0xcbd5e1 : 0xb4bfcc));
    const overcastNightSky = new T.Color(isWinter ? 0x1a263b : 0x131d2e);
    const overcastSky = overcastNightSky.lerp(overcastDaySky, dayFactor);
    hemiSky.lerp(overcastSky, cloudiness * 0.88);
  }

  const hemiGroundDay = new T.Color(isWinter ? 0xd8e2ec : 0x8ea378);
  const hemiGroundNight = new T.Color(isWinter ? 0x1e293b : 0x141c2b);
  const hemiGround = hemiGroundNight.clone().lerp(hemiGroundDay, dayFactor);

  let hemiIntensity = T.MathUtils.lerp(0.24, isWinter ? 0.95 : 0.85, dayFactor) + goldenSmooth * 0.16;
  if (cloudiness > 0) {
    // Overcast / snow brightens diffuse fill slightly in daytime, stays moody at night
    const cloudHemiMul = isPrecip ? (isWinter ? 1.06 : 0.84) : 1.04;
    hemiIntensity *= T.MathUtils.lerp(0.82, cloudHemiMul, dayFactor);
  }

  let ambientIntensity = T.MathUtils.lerp(0.05, isWinter ? 0.36 : 0.30, dayFactor);
  if (cloudiness > 0) {
    const cloudAmbMul = isPrecip ? (isWinter ? 1.12 : 0.90) : 1.08;
    ambientIntensity *= T.MathUtils.lerp(0.85, cloudAmbMul, dayFactor);
  }

  const envIntensity = T.MathUtils.lerp(0.028, isWinter ? 0.62 : 0.56, dayFactor) * (isPrecip ? 0.52 : isOvercast ? 0.72 : 1.0);

  // Fog color & density (always stays dark at night so fog matches night sky and never washes out buildings or leaf edges)
  const fogDay = new T.Color(isWinter ? 0xe4eef8 : 0xdbeafe);
  const fogGolden = new T.Color(isWinter ? 0xc9a084 : 0xd4966a);
  const fogNight = new T.Color(0x0c1528);
  const fogColor = fogNight.clone().lerp(fogGolden, twilight * (1 - highSun * 0.7)).lerp(fogDay, highSun);
  if (cloudiness > 0) {
    const overcastDayFog = new T.Color(isPrecip ? (isWinter ? 0xcad6e3 : 0x7d8a98) : (isWinter ? 0xd5dfe9 : 0xb5c0cc));
    const overcastNightFog = new T.Color(isWinter ? 0x111a2a : 0x0a101b);
    const overcastFog = overcastNightFog.lerp(overcastDayFog, dayFactor);
    fogColor.lerp(overcastFog, cloudiness * 0.90);
  }

  let fogDensity = T.MathUtils.lerp(0.0011, 0.00048, highSun) + goldenSmooth * 0.00025;
  if (isOvercast) fogDensity += T.MathUtils.lerp(0.00035, 0.00075, dayFactor);
  if (isPrecip) fogDensity += T.MathUtils.lerp(0.00075, isWinter ? 0.0019 : 0.0022, dayFactor);

  return {
    trueSun,
    sinElev,
    dayFactor,
    highSun,
    goldenSmooth,
    twilight,
    lampPower,
    cloudiness,
    sunColor,
    sunIntensity,
    hemiSky,
    hemiGround,
    hemiIntensity,
    ambientIntensity,
    envIntensity,
    fogColor,
    fogDensity,
    snow: isWinter ? 1.0 : 0.0,
    wet: !isWinter && isPrecip ? 1.0 : 0.0,
    rainActive: !isWinter && isPrecip,
    snowActive: isWinter && isPrecip,
  };
}

/**
 * Procedural atmospheric sky dome with real sun disk, solar corona, moving clouds,
 * dusk/dawn horizon glow, and night stars + moon.
 */
export function createSkyDome(scene) {
  const skyUniforms = {
    uSkyMap: { value: null },
    uHasSkyMap: { value: 0 },
    uSunDir: { value: new T.Vector3(0.45, 0.72, 0.52).normalize() },
    uTime: { value: 0 },
    uCloudiness: { value: 0 },
    uSnow: { value: 0 },
    uZenith: { value: new T.Color(0x2d6cc4) },
    uHorizon: { value: new T.Color(0xc8e4fb) },
    uSunTint: { value: new T.Color(0xfff6dd) },
    uFogColor: { value: new T.Color(0xdbeafe) },
    uDayFactor: { value: 1 },
    uGolden: { value: 0 },
    uStarAlpha: { value: 0 },
  };

  const mat = new T.ShaderMaterial({
    uniforms: skyUniforms,
    side: T.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vWorldDir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D uSkyMap;
      uniform float uHasSkyMap;
      uniform vec3 uSunDir;
      uniform float uTime;
      uniform float uCloudiness;
      uniform float uSnow;
      uniform vec3 uZenith;
      uniform vec3 uHorizon;
      uniform vec3 uSunTint;
      uniform vec3 uFogColor;
      uniform float uDayFactor;
      uniform float uGolden;
      uniform float uStarAlpha;
      varying vec3 vWorldDir;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      vec2 sampleEqUV(vec3 d, float drift) {
        float u = fract(atan(d.z, d.x) / 6.2831853 + 0.5 + drift);
        float v = clamp(asin(clamp(d.y, -1.0, 1.0)) / 3.14159265 + 0.5, 0.002, 0.998);
        return vec2(u, v);
      }

      void main() {
        vec3 dir = normalize(vWorldDir);
        vec3 sunU = normalize(uSunDir);
        float h = clamp(dir.y, 0.0, 1.0);

        // Fallback atmospheric Rayleigh gradient (used before /sky.jpg loads and for night/overcast blending)
        float horizonPow = pow(1.0 - h, 3.0);
        vec3 procSky = mix(uZenith, uHorizon, horizonPow);

        vec3 sky = procSky;
        if (uHasSkyMap > 0.5) {
          // Sample real 4K PureSky photographic panorama (tex is SRGBColorSpace -> already linear in WebGL2).
          // Negative LOD bias prevents the 1px atan() wrap-around mipmap seam on the meridian.
          vec2 uv = sampleEqUV(dir, uTime * 0.00035);
          vec3 photoLin = texture2D(uSkyMap, uv, -8.0).rgb;
          float photoLum = dot(photoLin, vec3(0.2126, 0.7152, 0.0722));
          // Detect photographic clouds (bright & low saturation compared to deep blue sky)
          float maxC = max(photoLin.r, max(photoLin.g, photoLin.b));
          float minC = min(photoLin.r, min(photoLin.g, photoLin.b));
          float sat = (maxC - minC) / max(0.001, maxC);
          float photoCloud = smoothstep(0.32, 0.08, sat) * smoothstep(0.18, 0.55, photoLum);

          // 1. Clear daytime: preserve the exact original bright photographic /sky.jpg look
          vec3 daySky = mix(photoLin, photoLin * vec3(0.95, 0.98, 1.04), uSnow * 0.35);

          // 2. Dawn / Sunset grading on the real photographic sky & clouds
          vec3 duskTint = mix(vec3(0.45, 0.56, 0.88), vec3(1.12, 0.76, 0.52), pow(1.0 - h, 1.7));
          vec3 duskSky = photoLin * duskTint;
          // Real clouds catch warm champagne-apricot light at sunset
          duskSky += photoCloud * vec3(0.38, 0.21, 0.10) * (0.30 + 0.70 * pow(1.0 - h, 1.5));

          // 3. Night grading: deep starlit blue with subtle real cloud silhouettes
          vec3 nightSky = mix(uZenith, uHorizon, horizonPow) * (0.80 + 0.20 * photoCloud);

          // Blend smoothly across 24 hours
          sky = mix(nightSky, duskSky, smoothstep(0.0, 0.45, uDayFactor));
          sky = mix(sky, daySky, smoothstep(0.28, 0.92, uDayFactor) * (1.0 - uGolden * 0.85));

          // 4. Overcast / Rain / Snow: thicken & desaturate real photographic cloud detail
          if (uCloudiness > 0.01) {
            vec2 uv2 = sampleEqUV(dir, -uTime * 0.00025 + 0.37);
            vec3 photo2 = texture2D(uSkyMap, uv2, -8.0).rgb;
            float deckLum = mix(photoLum, max(photoLum, dot(photo2, vec3(0.2126, 0.7152, 0.0722))), 0.55);
            float cloudVar = clamp(0.66 + (deckLum - 0.38) * 0.60, 0.40, 1.06);
            vec3 overcastBase = mix(uZenith, uHorizon, pow(1.0 - h, 1.8));
            vec3 overcastSky = overcastBase * cloudVar;
            sky = mix(sky, overcastSky, uCloudiness * 0.90);
          }
        }

        // Delicate warm horizon glow strictly toward the sun azimuth when sun is low
        float cosTheta = clamp(dot(dir, sunU), -1.0, 1.0);
        float sunDot = max(0.0, cosTheta);
        float sunAngle = acos(cosTheta);
        float lowBand = pow(1.0 - h, 3.6);
        float sunAzGlow = pow(sunDot, 4.0) * lowBand * uGolden * (1.0 - 0.78 * uCloudiness);
        vec3 horizonGlowCol = mix(vec3(1.0, 0.74, 0.42), vec3(0.95, 0.42, 0.16), pow(1.0 - h, 3.5));
        sky += horizonGlowCol * sunAzGlow * 0.36;

        // Physically sized Sun Disk (~0.66° diameter) with subtle limb darkening & Mie aureole
        float sunVisible = smoothstep(-0.025, 0.02, sunU.y) * smoothstep(-0.015, 0.01, dir.y);
        float clearVis = 1.0 - uCloudiness * 0.94;
        float rSun = 0.0058;
        float diskMask = 1.0 - smoothstep(rSun * 0.86, rSun * 1.12, sunAngle);
        float rNorm = clamp(sunAngle / rSun, 0.0, 1.0);
        float limb = sqrt(max(0.0, 1.0 - rNorm * rNorm));
        vec3 diskCol = mix(uSunTint * vec3(1.0, 0.84, 0.62), vec3(1.0, 0.99, 0.95), 0.45 + 0.55 * limb);

        float tightGlare = exp(-sunAngle * 42.0) * 0.45;
        float midAureole = exp(-sunAngle * 11.0) * 0.16;
        float wideScatter = exp(-sunAngle * 3.2) * 0.05;
        vec3 aureoleTint = mix(vec3(1.0, 0.95, 0.86), vec3(1.0, 0.76, 0.46), uGolden);
        sky += aureoleTint * (tightGlare * clearVis + midAureole * (0.35 + 0.65 * clearVis) + wideScatter) * sunVisible;
        sky += diskCol * diskMask * 4.5 * clearVis * sunVisible;

        // Sparse, natural city-campus night stars & realistic moon (~0.62° diameter)
        if (uStarAlpha > 0.01 && dir.y > 0.0) {
          float starClear = uStarAlpha * (1.0 - uCloudiness * 0.95);
          vec2 starUV = dir.xz / (dir.y + 0.25) * 66.0;
          vec2 cell = floor(starUV);
          vec2 f = fract(starUV) - 0.5;
          float rnd = hash21(cell);
          if (rnd > 0.992) {
            float d = length(f - (vec2(hash21(cell + 7.1), hash21(cell + 19.3)) - 0.5) * 0.65);
            float mag = pow((rnd - 0.992) / 0.008, 1.6);
            float twinkle = 0.78 + 0.22 * sin(uTime * 1.8 + rnd * 120.0);
            float star = smoothstep(0.085, 0.0, d) * (0.28 + 0.72 * mag) * twinkle * smoothstep(0.10, 0.42, dir.y);
            sky += vec3(0.84, 0.90, 1.0) * star * starClear * 0.58;
          }
          vec3 moonDir = normalize(vec3(0.32, 0.62, -0.45));
          float moonAngle = acos(clamp(dot(dir, moonDir), -1.0, 1.0));
          float moonHalo = exp(-moonAngle * 18.0) * 0.12;
          float moonDisk = 1.0 - smoothstep(0.0048, 0.0062, moonAngle);
          sky += vec3(0.84, 0.91, 1.0) * (moonHalo + moonDisk * 1.6) * starClear;
        }

        // Below-horizon soft blend into fog so distant ground never shows a hard seam
        float lowerBlend = smoothstep(0.04, -0.05, dir.y);
        sky = mix(sky, uFogColor, lowerBlend);

        gl_FragColor = vec4(sky, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });

  const mesh = new T.Mesh(new T.SphereGeometry(480, 40, 24), mat);
  mesh.name = 'DynamicSkyDome';
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  scene.add(mesh);

  function setTexture(tex) {
    skyUniforms.uSkyMap.value = tex;
    skyUniforms.uHasSkyMap.value = tex ? 1 : 0;
  }

  function update(camera, atmo, dt) {
    mesh.position.copy(camera.position);
    skyUniforms.uTime.value += dt;
    skyUniforms.uSunDir.value.copy(atmo.trueSun);
    skyUniforms.uCloudiness.value = atmo.cloudiness;
    skyUniforms.uSnow.value = atmo.snow;
    skyUniforms.uDayFactor.value = atmo.dayFactor;
    skyUniforms.uGolden.value = atmo.goldenSmooth;
    skyUniforms.uStarAlpha.value = 1.0 - T.MathUtils.smoothstep(atmo.sinElev, -0.14, 0.01);
    skyUniforms.uFogColor.value.copy(atmo.fogColor);

    // Zenith & Horizon palette (in linear space via THREE.Color)
    const isWinter = atmo.snow > 0.5;
    const zNight = new T.Color(0x050c1f);
    const zDusk = new T.Color(0x23447c);
    const zDay = new T.Color(isWinter ? 0x3b78bd : 0x2669c2);
    const zenith = zNight.clone().lerp(zDusk, atmo.twilight).lerp(zDay, atmo.highSun);

    const hNight = new T.Color(0x132240);
    const hDusk = new T.Color(isWinter ? 0xd49876 : 0xe08d58);
    const hDay = new T.Color(isWinter ? 0xd9e8f6 : 0xbde0fb);
    const horizon = hNight.clone().lerp(hDusk, atmo.twilight * (1 - atmo.highSun * 0.78)).lerp(hDay, atmo.highSun);

    if (atmo.cloudiness > 0) {
      const cZenith = new T.Color(isWinter ? 0x9aaab9 : 0x6f7c8a).multiplyScalar(0.08 + 0.92 * atmo.dayFactor);
      const cHorizon = new T.Color(isWinter ? 0xcad5e2 : 0x9aa6b3).multiplyScalar(0.10 + 0.90 * atmo.dayFactor);
      zenith.lerp(cZenith, atmo.cloudiness * 0.88);
      horizon.lerp(cHorizon, atmo.cloudiness * 0.88);
    }

    skyUniforms.uZenith.value.copy(zenith);
    skyUniforms.uHorizon.value.copy(horizon);
    skyUniforms.uSunTint.value.copy(atmo.sunColor);
  }

  return { mesh, update, setTexture, uniforms: skyUniforms };
}

/**
 * GPU-wrapped precipitation system (Rain streaks + Snowflakes) centered around camera.
 */
export function createPrecipitation(scene, isMobile) {
  const boxW = 46;
  const boxH = 26;

  // --- 1. Rain Streaks (LineSegments with GPU wrap-around) ---
  const rainCount = isMobile ? 1200 : 2600;
  const rainPos = new Float32Array(rainCount * 2 * 3);
  const rainSeed = new Float32Array(rainCount * 2 * 3); // x: speed, y: isBottom, z: phase
  for (let i = 0; i < rainCount; i++) {
    const x = (Math.random() - 0.5) * boxW;
    const y = Math.random() * boxH;
    const z = (Math.random() - 0.5) * boxW;
    const speed = 15.0 + Math.random() * 6.0;
    const phase = Math.random() * 100.0;
    for (let v = 0; v < 2; v++) {
      const idx = (i * 2 + v) * 3;
      rainPos[idx] = x;
      rainPos[idx + 1] = y;
      rainPos[idx + 2] = z;
      rainSeed[idx] = speed;
      rainSeed[idx + 1] = v; // 0 = top, 1 = bottom tail
      rainSeed[idx + 2] = phase;
    }
  }
  const rainGeo = new T.BufferGeometry();
  rainGeo.setAttribute('position', new T.BufferAttribute(rainPos, 3));
  rainGeo.setAttribute('aSeed', new T.BufferAttribute(rainSeed, 3));

  const rainUniforms = {
    uTime: { value: 0 },
    uCenter: { value: new T.Vector3() },
    uColor: { value: new T.Color(0xd2e2f2) },
    uOpacity: { value: 0.36 },
  };

  const rainMat = new T.ShaderMaterial({
    uniforms: rainUniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: `
      attribute vec3 aSeed;
      uniform float uTime;
      uniform vec3 uCenter;
      varying float vAlpha;
      void main() {
        vec3 box = vec3(${boxW.toFixed(1)}, ${boxH.toFixed(1)}, ${boxW.toFixed(1)});
        vec3 p = position;
        p.y -= uTime * aSeed.x;
        p.x += uTime * 1.45;
        // Wrap around camera position
        vec3 rel = mod(p - uCenter + box * 0.5, box) - box * 0.5;
        vec3 world = uCenter + rel;
        // Slight wind slant on bottom vertex of streak
        if (aSeed.y > 0.5) {
          world.y -= 0.72;
          world.x += 0.08;
        }
        // Fade gently near edges of box & ground
        float horizFade = 1.0 - smoothstep(${(boxW * 0.32).toFixed(1)}, ${(boxW * 0.49).toFixed(1)}, length(rel.xz));
        vAlpha = horizFade * (aSeed.y > 0.5 ? 1.0 : 0.25);
        gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying float vAlpha;
      void main() {
        gl_FragColor = vec4(uColor, uOpacity * vAlpha);
      }
    `,
  });

  const rainLines = new T.LineSegments(rainGeo, rainMat);
  rainLines.name = 'RainPrecipitation';
  rainLines.frustumCulled = false;
  rainLines.visible = false;
  scene.add(rainLines);

  // --- 2. Snowflakes (Points with soft radial disc & gentle wind drift) ---
  const snowCount = isMobile ? 1100 : 2400;
  const snowPos = new Float32Array(snowCount * 3);
  const snowSeed = new Float32Array(snowCount * 3); // x: fallSpeed, y: size, z: phase
  for (let i = 0; i < snowCount; i++) {
    snowPos[i * 3] = (Math.random() - 0.5) * boxW;
    snowPos[i * 3 + 1] = Math.random() * boxH;
    snowPos[i * 3 + 2] = (Math.random() - 0.5) * boxW;
    snowSeed[i * 3] = 1.35 + Math.random() * 1.15;
    snowSeed[i * 3 + 1] = 2.6 + Math.random() * 3.8;
    snowSeed[i * 3 + 2] = Math.random() * Math.PI * 2;
  }
  const snowGeo = new T.BufferGeometry();
  snowGeo.setAttribute('position', new T.BufferAttribute(snowPos, 3));
  snowGeo.setAttribute('aSeed', new T.BufferAttribute(snowSeed, 3));

  const snowUniforms = {
    uTime: { value: 0 },
    uCenter: { value: new T.Vector3() },
    uColor: { value: new T.Color(0xf4f8ff) },
    uOpacity: { value: 0.82 },
    uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2) },
  };

  const snowMat = new T.ShaderMaterial({
    uniforms: snowUniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: `
      attribute vec3 aSeed;
      uniform float uTime;
      uniform vec3 uCenter;
      uniform float uPixelRatio;
      varying float vAlpha;
      void main() {
        vec3 box = vec3(${boxW.toFixed(1)}, ${boxH.toFixed(1)}, ${boxW.toFixed(1)});
        vec3 p = position;
        p.y -= uTime * aSeed.x;
        p.x += sin(uTime * 0.85 + aSeed.z) * 1.4 + uTime * 0.55;
        p.z += cos(uTime * 0.72 + aSeed.z * 1.3) * 1.1;
        vec3 rel = mod(p - uCenter + box * 0.5, box) - box * 0.5;
        vec3 world = uCenter + rel;
        float horizFade = 1.0 - smoothstep(${(boxW * 0.30).toFixed(1)}, ${(boxW * 0.49).toFixed(1)}, length(rel.xz));
        vec4 mvPos = viewMatrix * vec4(world, 1.0);
        gl_Position = projectionMatrix * mvPos;
        float dist = max(1.5, -mvPos.z);
        gl_PointSize = clamp(aSeed.y * uPixelRatio * (22.0 / dist), 1.5, 11.0);
        vAlpha = horizFade * smoothstep(0.6, 2.5, dist);
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - vec2(0.5));
        if (d > 0.5) discard;
        float soft = smoothstep(0.5, 0.12, d);
        gl_FragColor = vec4(uColor, soft * uOpacity * vAlpha);
      }
    `,
  });

  const snowPoints = new T.Points(snowGeo, snowMat);
  snowPoints.name = 'SnowPrecipitation';
  snowPoints.frustumCulled = false;
  snowPoints.visible = false;
  scene.add(snowPoints);

  function update(camera, atmo, dt) {
    rainLines.visible = atmo.rainActive;
    snowPoints.visible = atmo.snowActive;

    if (atmo.rainActive) {
      rainUniforms.uTime.value += dt;
      rainUniforms.uCenter.value.copy(camera.position);
      const bright = T.MathUtils.lerp(0.32, 0.88, atmo.dayFactor);
      rainUniforms.uColor.value.setRGB(bright * 0.88, bright * 0.94, bright);
      rainUniforms.uOpacity.value = T.MathUtils.lerp(0.24, 0.42, atmo.dayFactor);
    }

    if (atmo.snowActive) {
      snowUniforms.uTime.value += dt;
      snowUniforms.uCenter.value.copy(camera.position);
      const bright = T.MathUtils.lerp(0.45, 0.98, atmo.dayFactor);
      snowUniforms.uColor.value.setRGB(bright * 0.94, bright * 0.97, bright);
    }
  }

  return { update, rainLines, snowPoints };
}

/**
 * Inject procedural winter snow accumulation & summer rain wetness into standard campus materials.
 * Safely chains onto any existing onBeforeCompile callback.
 */
const WEATHER_NOISE_GLSL = `
float wHash2(vec2 p){
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.5);
  return fract(p.x * p.y);
}
float wNoise2(vec2 p){
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(wHash2(i), wHash2(i + vec2(1.0, 0.0)), f.x),
    mix(wHash2(i + vec2(0.0, 1.0)), wHash2(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}
`;

const patchedWeatherMats = new WeakSet();

export function applyWeatherSurface(material, opts = {}) {
  if (!material || !material.isMeshStandardMaterial || patchedWeatherMats.has(material)) return;
  const name = material.name || '';
  // Skip glass, lamps, LED clock, glowing trims
  if (/Glass|Lamp|Light|Clock|Vent14/i.test(name)) return;
  patchedWeatherMats.add(material);

  const prevCompile = material.onBeforeCompile;
  const prevKey = material.customProgramCacheKey;
  const snowScale = opts.snowScale ?? 1.0;

  material.customProgramCacheKey = () => {
    const base = prevKey ? prevKey.call(material) : 'std';
    return `${base}_wth135_${snowScale}`;
  };

  material.onBeforeCompile = (shader, renderer) => {
    if (prevCompile) prevCompile.call(material, shader, renderer);
    shader.uniforms.uEnvSnow = envUniforms.uSnow;
    shader.uniforms.uEnvWet = envUniforms.uWet;

    shader.vertexShader = `
      varying vec3 wEnvPos;
      varying vec3 wEnvNorm;
    ` + shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      wEnvPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
      wEnvNorm = normalize(mat3(modelMatrix) * objectNormal);
    `);

    shader.fragmentShader = `
      uniform float uEnvSnow;
      uniform float uEnvWet;
      varying vec3 wEnvPos;
      varying vec3 wEnvNorm;
      ${WEATHER_NOISE_GLSL}
    ` + shader.fragmentShader
      .replace('#include <map_fragment>', `
        #include <map_fragment>
        if (uEnvSnow > 0.005) {
          float upFace = smoothstep(0.46, 0.80, normalize(wEnvNorm).y);
          float drift = wNoise2(wEnvPos.xz * 0.09) * 0.65 + wNoise2(wEnvPos.xz * 0.42) * 0.35;
          float snowMask = clamp(upFace * smoothstep(0.16, 0.58, drift + 0.34 * upFace) * ${snowScale.toFixed(2)}, 0.0, 0.94) * uEnvSnow;
          vec3 snowCol = mix(vec3(0.84, 0.89, 0.95), vec3(0.95, 0.97, 0.99), drift);
          diffuseColor.rgb = mix(diffuseColor.rgb, snowCol, snowMask);
        }
        if (uEnvWet > 0.005) {
          float wetUp = smoothstep(0.32, 0.85, normalize(wEnvNorm).y);
          float puddle = smoothstep(0.30, 0.72, wNoise2(wEnvPos.xz * 0.16) * 0.6 + wNoise2(wEnvPos.xz * 0.55) * 0.4);
          float wetMask = wetUp * (0.58 + 0.42 * puddle) * uEnvWet;
          diffuseColor.rgb *= mix(1.0, 0.62, wetMask);
        }
      `)
      .replace('#include <roughnessmap_fragment>', `
        #include <roughnessmap_fragment>
        if (uEnvSnow > 0.005) {
          float sUp = smoothstep(0.46, 0.80, normalize(wEnvNorm).y);
          roughnessFactor = mix(roughnessFactor, 0.80, sUp * 0.85 * uEnvSnow);
        }
        if (uEnvWet > 0.005) {
          float wUp = smoothstep(0.32, 0.85, normalize(wEnvNorm).y);
          float wPuddle = smoothstep(0.30, 0.72, wNoise2(wEnvPos.xz * 0.16) * 0.6 + wNoise2(wEnvPos.xz * 0.55) * 0.4);
          roughnessFactor = mix(roughnessFactor, mix(0.24, 0.09, wPuddle), wUp * uEnvWet);
        }
      `);
  };
  material.needsUpdate = true;
}

/**
 * Format minutes [0..1439] as "HH:MM"
 */
export function formatMinutes(minutes) {
  const total = ((Math.round(minutes) % 1440) + 1440) % 1440;
  const h = Math.floor(total / 60);
  const m = total % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/**
 * Human-readable Chinese period label for the current time & season.
 */
export function getPeriodLabel(minutes, season) {
  const h = (((minutes % 1440) + 1440) % 1440) / 60;
  if (season === 'winter') {
    if (h < 6.0) return '冬夜';
    if (h < 8.2) return '冬晨';
    if (h < 11.0) return '上午';
    if (h < 13.8) return '正午';
    if (h < 15.5) return '午后';
    if (h < 17.2) return '黄昏';
    return '冬夜';
  }
  if (h < 4.5) return '深夜';
  if (h < 6.5) return '清晨';
  if (h < 11.0) return '上午';
  if (h < 14.0) return '正午';
  if (h < 17.2) return '午后';
  if (h < 20.0) return '黄昏';
  return '晚自习';
}

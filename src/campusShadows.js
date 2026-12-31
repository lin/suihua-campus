import * as T from 'three';

// Three r172 supplies both shadow transforms and samplers. The second light
// carries only the static depth map, so evaluate the sun's BRDF just once.
function installShadowBlend() {
  const source = T.ShaderChunk.lights_fragment_begin;
  const start = source.indexOf('DirectionalLight directionalLight;');
  const end = source.indexOf('#if ( NUM_RECT_AREA_LIGHTS', start);
  if (start < 0 || end < 0) throw new Error('Unexpected Three.js directional lighting chunk');
  T.ShaderChunk.lights_fragment_begin = source.slice(0, start) + `
    getDirectionalLightInfo( directionalLights[0], directLight );
    #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
      if (directLight.visible && receiveShadow) {
        vec4 localCoord = vDirectionalShadowCoord[0];
        vec2 edge = abs(localCoord.xy - 0.5);
        float nearWeight = 1.0 - smoothstep(0.34, 0.495, max(edge.x, edge.y));
        // At low sun angles the depth planes can cross the visible ground too.
        nearWeight *= smoothstep(0.0, 0.12, localCoord.z) * (1.0 - smoothstep(0.88, 1.0, localCoord.z));
        float localShade = 1.0;
        float distantShade = 1.0;
        if (nearWeight > 0.0) {
          DirectionalLightShadow s = directionalLightShadows[0];
          localShade = getShadow(directionalShadowMap[0], s.shadowMapSize,
            s.shadowIntensity, s.shadowBias, s.shadowRadius, localCoord);
        }
        #if NUM_DIR_LIGHT_SHADOWS > 1
          if (nearWeight < 1.0 && directionalLightShadows[1].shadowIntensity > 0.0) {
            DirectionalLightShadow s = directionalLightShadows[1];
            vec4 coord = vDirectionalShadowCoord[1];
            vec2 border = abs(coord.xy - 0.5);
            float fade = 1.0 - smoothstep(0.45, 0.495, max(border.x, border.y));
            distantShade = getShadow(directionalShadowMap[1], s.shadowMapSize,
              s.shadowIntensity * fade, s.shadowBias, s.shadowRadius, coord);
          }
        #endif
        directLight.color *= mix(distantShade, localShade, nearWeight);
      }
    #endif
    RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
  #endif
  ` + source.slice(end);
}

export function campusShadows(scene, sun, mobile, actors) {
  installShadowBlend();
  const texel = 2 * sun.shadow.camera.right / sun.shadow.mapSize.x;
  const right = new T.Vector3(), up = new T.Vector3();
  const cachedDir = new T.Vector3();
  const pendingDir = new T.Vector3();
  let far, refresh, idle = 0;
  if (!mobile) {
    far = new T.DirectionalLight(0xffffff, 0);
    far.castShadow = true;
    far.target.position.set(12, 8, -50);
    far.shadow.mapSize.set(2048, 2048);
    Object.assign(far.shadow.camera, {left:-285, right:285, top:285, bottom:-285, near:5, far:700});
    far.shadow.bias = -.0004;
    far.shadow.normalBias = .12;
    far.shadow.autoUpdate = false;
    far.shadow.intensity = 0;
    // Only filter this light's culling pass. Actors still cast live local shadows.
    const frustum = far.shadow.getFrustum();
    const intersects = frustum.intersectsObject.bind(frustum);
    const dynamic = new WeakSet();
    frustum.intersectsObject = obj => !dynamic.has(obj) && intersects(obj);
    scene.add(far, far.target);
    refresh = dir => {
      for (const actor of actors) actor.traverse(obj => dynamic.add(obj));
      far.position.copy(far.target.position).addScaledVector(dir, 350);
      far.shadow.needsUpdate = true;
      cachedDir.copy(dir);
    };
  }

  function snap(center, axis) {
    const v = center.dot(axis);
    center.addScaledVector(axis, Math.round(v / texel) * texel - v);
  }

  // Snap in the sun's image plane, not along campus axes. Keep the near
  // footprint over the ground even when the camera climbs above the roofs.
  return (dt, feet, dir, ready, playing, invalidate = false) => {
    const center = sun.target.position;
    center.set(feet.x, T.MathUtils.clamp(feet.y, 0, 18), feet.z);
    right.crossVectors(sun.shadow.camera.up, dir).normalize();
    up.crossVectors(dir, right);
    snap(center, right);
    snap(center, up);
    sun.position.copy(center).addScaledVector(dir, 130);
    if (!far || !ready) return;
    if (invalidate) {
      far.shadow.intensity = 0;
      cachedDir.set(0, 0, 0);
    }

    // Do not draw a second campus every frame during time playback or dragging.
    if (!pendingDir.equals(dir)) {
      pendingDir.copy(dir);
      idle = 0;
    }
    const changed = !cachedDir.equals(dir);
    if (playing || changed) {
      far.shadow.intensity = Math.max(0, far.shadow.intensity - dt * 6);
      idle = playing ? 0 : idle + dt;
      if (!playing && (!far.shadow.map || (idle >= .2 && far.shadow.intensity === 0))) {
        refresh(dir);
        idle = 0;
      }
    } else {
      idle = 0;
      far.shadow.intensity = Math.min(1, far.shadow.intensity + dt * 3);
    }
  };
}

import * as T from 'three';

// One tileable linear sample contains normal XY and correlated roughness.
// Differentiate wrapped height noise before mip generation to avoid seams.
function grainMap() {
  const size = 256, height = new Float32Array(size * size);
  let seed = 136;
  for (let step = 1; step <= 16; step *= 2) {
    const n = size / step;
    const grid = Float32Array.from({length:n*n}, () => {
      seed = Math.imul(seed,1664525) + 1013904223 | 0;
      return seed / 4294967296;
    });
    const at = (x,y) => grid[(x%n)+(y%n)*n];
    for (let i=0; i<height.length; i++) {
      const x=(i%size)/step, y=Math.floor(i/size)/step;
      const u=Math.floor(x), v=Math.floor(y);
      const row = j => T.MathUtils.lerp(at(u,j),at(u+1,j),x-u);
      height[i] += T.MathUtils.lerp(row(v),row(v+1),y-v) * Math.sqrt(step);
    }
  }
  const bytes = new Uint8ClampedArray(height.length*4);
  const h = (x,y) => height[(x&255)+256*(y&255)];
  for (let i=0; i<height.length; i++) {
    const x=i%256, y=i>>8;
    bytes.set([128+58*(h(x-1,y)-h(x+1,y)),128+58*(h(x,y-1)-h(x,y+1)),
      128+32*height[i],255],4*i);
  }
  const map = new T.DataTexture(new Uint8Array(bytes.buffer),size,size);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.generateMipmaps = map.needsUpdate = true;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.magFilter = T.LinearFilter;
  return map;
}

export function surfaceQueue(scene) {
  const grain = grainMap(), seen = new WeakSet(), pending = new Set([scene]);
  // Defer until the asset's own weather, fabric and glass hooks have been installed.
  function watch({child}) { pending.add(child); }
  function finish(m) {
    if (!m?.isMeshStandardMaterial || seen.has(m)) return;
    seen.add(m);
    const normals = !m.normalMap && !m.bumpMap;
    const rough = !m.roughnessMap;
    if (!normals && !rough) return;
    const smooth = /glass|mirror|chrome|screen|lamp|clock/i.test(m.name) || m.roughness < .28;
    const strength = smooth ? .012 : m.metalness > .55 ? .045 : .105;
    const compile = m.onBeforeCompile, key = m.customProgramCacheKey();
    m.customProgramCacheKey = () => key + ':grain:' + normals + rough;
    m.onBeforeCompile = (shader,renderer) => {
      compile.call(m,shader,renderer);
      shader.uniforms.grainMap = {value:grain};
      shader.uniforms.grainStrength = {value:strength};
      // Oblique rest-space projection also works on merged geometry with no UVs.
      shader.vertexShader = 'varying vec2 grainUV;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
        #include <begin_vertex>
        grainUV = (position.xy + position.z * vec2(.63,-.82)) * 2.4;
      `);
      shader.fragmentShader = 'varying vec2 grainUV; uniform sampler2D grainMap; uniform float grainStrength;\n' +
        shader.fragmentShader.replace('#include <roughnessmap_fragment>', `
          #include <roughnessmap_fragment>
          vec3 grainSample = texture2D(grainMap, grainUV).xyz * 2.0 - 1.0;
          ${rough ? 'roughnessFactor = clamp(roughnessFactor + grainSample.z * grainStrength, .045, 1.0);' : ''}
        `);
      if (normals) shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>', `
        #include <normal_fragment_maps>
        vec3 gx = cross(dFdy(-vViewPosition), normal);
        vec3 gy = cross(normal, dFdx(-vViewPosition));
        vec3 gt = gx*dFdx(grainUV.x) + gy*dFdy(grainUV.x);
        vec3 gb = gx*dFdx(grainUV.y) + gy*dFdy(grainUV.y);
        float gs = inversesqrt(max(1e-18, max(dot(gt,gt),dot(gb,gb))));
        normal = normalize(normal + (gt*grainSample.x + gb*grainSample.y)*gs*grainStrength);
      `);
    };
    m.needsUpdate = true;
  }
  return () => {
    for (const root of pending) root.traverse(o => {
      o.addEventListener('childadded',watch);
      if (o.isMesh) Array.isArray(o.material) ? o.material.forEach(finish) : finish(o.material);
    });
    pending.clear();
  };
}

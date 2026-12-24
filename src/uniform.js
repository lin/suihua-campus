import {
  DataTexture, LinearFilter, LinearMipmapLinearFilter, MeshPhysicalMaterial,
  RepeatWrapping, ShaderChunk,
} from 'three';

// A small seamless swatch of alternating knit loops. Mipmaps average the
// yarn relief away at walking distance without filtering the colour atlas.
function knit(anisotropy) {
  const size = 128;
  const normals = new Uint8Array(size*size*4);
  const roughness = new Uint8Array(normals.length);
  const tau = Math.PI*2;
  for (let i=0; i<size*size; i++) {
    const x = tau*(i%size)/16, y = tau*Math.floor(i/size)/16;
    const loop = x + .65*Math.sin(y);
    const dx = .62*Math.sin(loop) + .17*Math.sin(2*loop);
    const dy = .4*Math.cos(y)*Math.sin(loop) + .32*Math.sin(y*2);
    const nz = 1/Math.hypot(dx,dy,1);
    normals.set([128+127*dx*nz,128+127*dy*nz,128+127*nz,255],4*i);
    roughness[4*i+1] = 233 + 16*Math.cos(loop) + 5*Math.sin(2*y);
  }
  return [normals,roughness].map(data => {
    const tile = new DataTexture(data,size,size);
    tile.wrapS = tile.wrapT = RepeatWrapping;
    tile.magFilter = LinearFilter;
    tile.minFilter = LinearMipmapLinearFilter;
    tile.generateMipmaps = true;
    tile.anisotropy = anisotropy;
    tile.needsUpdate = true;
    return tile;
  });
}

// The sleeve stripe is 64 texels wide in the 2048px school atlas.
// Shape its pressed edges in tangent space, leaving the printed colours intact.
const tailoring = `
  vec2 uvCloth = vMapUv;
  float around = uvCloth.x * 6.2831853;
  float stripe = uvCloth.y * 2048.0 - (1034.5 - 35.5*cos(around));
  float edge = stripe - clamp(floor(stripe/64.0 + .5),0.,1.)*64.0;
  float pixel = fwidth(stripe);
  float detail = 1.0 - smoothstep(1.5, 6.0, pixel);
  // At macro distances the atlas stair-steps by whole texels. Sample the
  // fabric on each side and resolve the curved join over one screen pixel.
  vec2 gradX = dFdx(uvCloth), gradY = dFdy(uvCloth);
  if (abs(edge) < 6.0 && pixel < 2.0) {
    vec2 joinUV = uvCloth - vec2(0.,edge/2048.);
    vec2 pad = vec2(0.,4./2048.);
    vec3 lower = textureGrad(map,joinUV-pad,gradX,gradY).rgb;
    vec3 upper = textureGrad(map,joinUV+pad,gradX,gradY).rgb;
    float aa = max(.02,pixel*.5);
    float weight = (1.-smoothstep(2.,6.,abs(edge))) * (1.-smoothstep(1.,2.,pixel));
    diffuseColor.rgb = mix(diffuseColor.rgb,mix(lower,upper,smoothstep(-aa,aa,edge)),weight);
  }
  float seam = edge * exp(-.36*edge*edge) * detail;
  mapN.xy += vec2(.018*sin(around),-.16) * seam;

`;

export function dressUniform(model, renderer) {
  let fabric;
  const max = renderer.capabilities.getMaxAnisotropy();
  const tiles = new Map();
  model.traverse(mesh => {
    const original = mesh.material;
    if (original?.name !== 'Suihua • 2010' || !original.map) return;
    if (!fabric) {
      fabric = new MeshPhysicalMaterial({
        name: original.name, map: original.map, color: original.color, side: original.side,
      });
      fabric.map.anisotropy = Math.min(16,max);
      fabric.roughness = .69;
      fabric.sheen = .28;
      fabric.sheenColor.set(0xfff5ed);
      fabric.sheenRoughness = .67;
      fabric.normalScale.set(.11,.11);
      fabric.onBeforeCompile = shader => {
        const relief = ShaderChunk.normal_fragment_maps.replace(
          'mapN.xy *= normalScale;', 'mapN.xy *= normalScale;\n' + tailoring);
        shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>',relief);
      };
      [fabric.normalMap,fabric.roughnessMap] = knit(Math.min(4,max));
    }
    // Each garment uses the full atlas width but has a different circumference.
    const repeat = mesh.name.startsWith('Jacket') ? [74,130] :
      mesh.name.startsWith('Track') ? [36,225] : [28,168];
    if (!tiles.has(repeat[0])) {
      const mat = fabric.clone();
      mat.onBeforeCompile = fabric.onBeforeCompile;
      for (const key of ['normalMap','roughnessMap']) {
        mat[key] = fabric[key].clone();
        mat[key].repeat.set(...repeat);
      }
      tiles.set(repeat[0],mat);
    }
    mesh.material = tiles.get(repeat[0]);
  });
}

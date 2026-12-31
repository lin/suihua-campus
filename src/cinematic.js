import * as T from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { surfaceQueue } from './surfaces.js';

const vertexShader = `
  varying vec2 uv0;
  void main() { uv0=uv; gl_Position=vec4(position.xy,0.,1.); }
`;

const common = `
  varying vec2 uv0;
  uniform sampler2D colorTex, glowTex, glowWideTex, aoTex;
  uniform vec2 pixel, stepUV;
  uniform float aoStrength, bloomStrength, wideBloomStrength, vignetteStrength, gradeStrength;
`;

const bright = `
  void main(){
    vec3 c=vec3(0.);
    for(int i=0;i<4;i++){
      vec2 o=vec2(i%2,i/2)*2.-1.;
      vec3 v=texture2D(colorTex,uv0+pixel*o).rgb;
      float l=dot(v,vec3(.2126,.7152,.0722));
      c+=min(v,vec3(8.))*smoothstep(.95,2.6,l);
    }
    gl_FragColor=vec4(.25*c,1.);
  }
`;

const gaussian = `
  vec3 blur(vec2 uv){
    vec3 c=texture2D(glowTex,uv).rgb*.227027;
    for(int i=-1;i<=1;i+=2){
      vec2 d=float(i)*stepUV;
      c+=texture2D(glowTex,uv+1.384615*d).rgb*.316216;
      c+=texture2D(glowTex,uv+3.230769*d).rgb*.070270;
    }
    return c;
  }
`;

const display = gaussian + `
  void main(){
    vec3 c=texture2D(colorTex,uv0).rgb;
    if (aoStrength > 0.001) {
      float ao = texture2D(aoTex, uv0).r;
      // Preserve bright sunlit highlights so GTAO deepens corners/shadows without graying out sunny areas
      float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
      float sunProtect = smoothstep(0.35, 1.35, lum);
      float effAo = mix(aoStrength, aoStrength * 0.25, sunProtect);
      c *= mix(1.0, ao, effAo);
    }
    vec3 glowCol = bloomStrength * blur(uv0);
    if (wideBloomStrength > 0.001) {
      glowCol += wideBloomStrength * texture2D(glowWideTex, uv0).rgb;
    }
    c += glowCol;
    if (gradeStrength > 0.001) {
      // Bright, airy sunlight lift + gentle filmic vibrance to counter AgX's neutral midtone roll-off
      c *= 1.0 + 0.14 * gradeStrength;
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(vec3(l), c, 1.0 + 0.14 * gradeStrength);
      c = max(c, vec3(0.0));
    }
    if (vignetteStrength > 0.001) {
      vec2 p = uv0 * 2.0 - 1.0;
      float vig = 1.0 - vignetteStrength * dot(p, p);
      c *= clamp(vig, 0.85, 1.0);
    }
    gl_FragColor=vec4(c,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <dithering_fragment>
  }
`;

export function cinematic(renderer,scene,camera,_roots,mobile,hdr) {
  const prepare=mobile ? () => {} : surfaceQueue(scene);
  if(!hdr) return () => { prepare(); renderer.render(scene,camera); };

  const maxSamples = renderer.capabilities.isWebGL2 ? renderer.capabilities.maxSamples : 0;
  const samples = Math.min(2, maxSamples);
  const target = (depthBuffer=false, msaa=0) => new T.WebGLRenderTarget(1,1,{
    type:T.HalfFloatType, depthBuffer, samples:msaa
  });
  const world=target(true, samples), glow=target(), horizontal=target();

  const pixel=new T.Vector2(), stepUV=new T.Vector2();
  const uniforms={
    pixel, stepUV, colorTex:null, glowTex:null, glowWideTex:null, aoTex:null,
    aoStrength: 0.0,
    bloomStrength: 0.052,
    wideBloomStrength: 0.0,
    vignetteStrength: 0.0,
    gradeStrength: 0.0,
  };
  for(const key in uniforms) uniforms[key]={value:uniforms[key]};

  function pass(code,output=false){
    const quad=new FullScreenQuad(new T.ShaderMaterial({
      vertexShader,
      fragmentShader:'#include <common>\n#include <dithering_pars_fragment>\n'+common+code,
      uniforms, depthTest:false, depthWrite:false, toneMapped:output, dithering:output
    }));
    return rt => { renderer.setRenderTarget(rt); quad.render(renderer); };
  }

  const threshold=pass(bright);
  const blurX=pass(gaussian+'void main(){gl_FragColor=vec4(blur(uv0),1.);}');
  const finish=pass(display,true);

  const size=new T.Vector2();
  const maxPixels = mobile ? 1200000 : 8294400;

  const draw = (pixelLimit = maxPixels) => {
    prepare();
    renderer.getDrawingBufferSize(size);
    const ratio = Math.min(1, Math.sqrt(pixelLimit / Math.max(1, size.x * size.y)));
    const w = Math.max(1, Math.round(size.x * ratio));
    const h = Math.max(1, Math.round(size.y * ratio));
    if(world.width !== w || world.height !== h){
      world.setSize(w, h);
      const gw = Math.max(1, Math.ceil(w / 4));
      const gh = Math.max(1, Math.ceil(h / 4));
      glow.setSize(gw, gh);
      horizontal.setSize(gw, gh);
      pixel.set(1 / w, 1 / h);
    }

    renderer.setRenderTarget(world);
    renderer.render(scene, camera);

    uniforms.colorTex.value = world.texture;
    threshold(glow);

    uniforms.glowTex.value = glow.texture;
    stepUV.set(1 / glow.width, 0);
    blurX(horizontal);

    uniforms.glowTex.value = horizontal.texture;
    stepUV.set(0, 1 / glow.height);
    finish(null);
  };

  // Compile against the same linear target used in play. Include off-camera
  // and seasonal variants before handing control to the player.
  return draw;
}

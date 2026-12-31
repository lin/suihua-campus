import { envUniforms } from './environment.js';
import * as T from 'three';
import { ASSET_BASE } from './assetBase.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { countrysideInstanced } from './rural240.mjs';

// Repeating surface maps generated locally, shared by the entire neighbourhood.
function finish(style){
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=512;
  const ctx=canvas.getContext('2d');
  let seed=2620;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  function shade(n){ctx.fillStyle='rgb('+[n,n,n].join(',')+')'}
  if(style==='oldroad'){
    // Weathered cracked concrete slabs for rural lanes (replacing raw mud tracks)
    ctx.fillStyle='#aba69c';ctx.fillRect(0,0,512,512);
    for(let row=0;row<4;row++)for(let col=0;col<2;col++){
      const v=Math.floor(rand()*18-9);
      ctx.fillStyle=`rgb(${164+v},${159+v},${150+v})`;
      ctx.fillRect(col*256+2,row*128+2,252,124);
    }
    // Expansion joints & subtle wheel tracks
    ctx.strokeStyle='#6d685e';ctx.lineWidth=3;
    for(let y=0;y<=512;y+=128){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(512,y);ctx.stroke();}
    ctx.beginPath();ctx.moveTo(256,0);ctx.lineTo(256,512);ctx.stroke();
    ctx.strokeStyle='rgba(78,72,62,0.28)';ctx.lineWidth=1.5;
    for(let k=0;k<18;k++){
      let px=rand()*512,py=rand()*512,a=rand()*6.28;
      ctx.beginPath();ctx.moveTo(px,py);
      for(let s=0;s<6;s++){a+=(rand()-.5)*.9;px+=Math.cos(a)*16;py+=Math.sin(a)*16;ctx.lineTo(px,py);}
      ctx.stroke();
    }
    const edge=ctx.createLinearGradient(0,0,0,512);
    for(const [off,al] of [[0,.32],[.12,0],[.88,0],[1,.30]])edge.addColorStop(off,'rgba(118,112,86,'+al+')');
    ctx.fillStyle=edge;ctx.fillRect(0,0,512,512);
  }else if(style==='yard'){
    // Natural grassy village yard + weathered concrete apron (no raw brown mud)
    ctx.fillStyle='#8c9a68';ctx.fillRect(0,0,512,512);
    for(let i=0;i<2400;i++){
      const u=rand()*512,v=rand()*512,r=rand()*24+2;
      ctx.fillStyle=rand()<.55?'rgba(104,126,64,0.22)':'rgba(154,150,136,0.18)';
      ctx.beginPath();ctx.ellipse(u,v,r,r*.55,rand()*3,0,Math.PI*2);ctx.fill();
    }
  }else if(style==='crop'){
    // Lush furrowed Northeast crop fields (soybean/corn ridges + moist furrows)
    ctx.fillStyle='#728246';ctx.fillRect(0,0,512,512);
    for(let r=0;r<32;r++){
      const y=r*16;
      ctx.fillStyle='rgba(58,64,34,0.42)';ctx.fillRect(0,y,512,5);
      ctx.fillStyle='rgba(128,154,74,0.38)';ctx.fillRect(0,y+5,512,10);
    }
    for(let i=0;i<1800;i++){
      const u=rand()*512,v=rand()*512;
      ctx.fillStyle=rand()<.5?'rgba(150,174,88,0.20)':'rgba(74,92,42,0.20)';
      ctx.fillRect(u,v,rand()*18+4,rand()*6+2);
    }
  }else{
    shade(239);ctx.fillRect(0,0,512,512);
    for(let y=0;y<32;y++)for(let j=-1;j<28;j++){
      const x=(j+(y%2)*.5)*512/28;
      shade(194+Math.floor(rand()*61));ctx.fillRect(x,y*16,17.2,14.3);
      shade(183);ctx.fillRect(x,y*16+14,17.2,1);
    }
    const wash=ctx.createLinearGradient(0,0,0,512);
    wash.addColorStop(0,'#44362866');wash.addColorStop(.13,'#342d2100');
    wash.addColorStop(.7,'#28241900');wash.addColorStop(1,'#2c211876');
    ctx.fillStyle=wash;ctx.fillRect(0,0,512,512);
  }
  const a=ctx.getImageData(0,0,512,512);
  for(let j=0;j<a.data.length;j+=4){
    const v=rand()*22-11;
    for(let i=0;i<3;i++)a.data[j+i]=Math.min(255,Math.max(0,a.data[j+i]+v));
  }
  ctx.putImageData(a,0,0);
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.anisotropy=4;
  return new T.MeshStandardMaterial({map,roughness:.95,metalness:0,envMapIntensity:.08});
}

/**
 * Upgrade loaded outskirts241.glb materials with world-space macro-weathering,
 * realistic matte turf/farmland response, crisp reflective shop glass, and plaster grain.
 */
export function enhanceOutskirtsMaterials(root, anisotropy=4){
  const seen=new Set();
  const noiseHelpers=`
    varying vec3 outWPos;
    float oHash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453123); }
    float oNoise(vec2 p){
      vec2 i=floor(p), f=fract(p);
      f=f*f*(3.-2.*f);
      return mix(mix(oHash(i),oHash(i+vec2(1.,0.)),f.x),
                 mix(oHash(i+vec2(0.,1.)),oHash(i+vec2(1.,1.)),f.x),f.y);
    }
    float oFbm(vec2 p){
      float v=0., a=.5;
      mat2 rot=mat2(.8,.6,-.6,.8);
      for(int k=0;k<3;k++){ v+=a*oNoise(p); p=rot*p*2.02+vec2(11.3,23.7); a*=.5; }
      return v;
    }
  `;
  function applyWorldShader(m, key, fragPatch, residential=false){
    m.customProgramCacheKey=()=>key;
    m.onBeforeCompile=shader=>{
      shader.vertexShader='varying vec3 outWPos;\n'+shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\noutWPos=(modelMatrix*vec4(position,1.)).xyz;'
      );
      if(residential){
        // V239 uses one vertex-colour draw for walls, frames and panes. At 250 m
        // their 23 mm gap is close to a single depth step. Bias only the two
        // window layers, preserving the silhouette and near-field geometry.
        shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>',`
          #include <project_vertex>
          float dx=outWPos.x-(outWPos.x < -267. ? -290. : -244.);
          float offset=abs(dx)-(dx>7. ? 7.24 : 6.25);
          float layer=abs(offset-.044)<.002 ? 1. : abs(offset-.067)<.002 ? 2. : 0.;
          gl_Position.z-=gl_Position.w*layer*2.4e-7*smoothstep(70.,160.,gl_Position.w);
        `);
      }
      shader.fragmentShader=noiseHelpers+shader.fragmentShader.replace('#include <color_fragment>', fragPatch);
    };
    m.needsUpdate=true;
  }

  root.traverse(obj=>{
    if(!obj.isMesh)return;
    const residential=obj.name==='Outside239_Residences' && obj.material.name==='OutskirtsPaint';
    if(residential)obj.material=obj.material.clone();
    const mats=Array.isArray(obj.material)?obj.material:[obj.material];
    for(const m of mats){
      if(!m||seen.has(m))continue;
      seen.add(m);
      for(const t of [m.map,m.normalMap,m.roughnessMap])if(t)t.anisotropy=anisotropy;
      const n=m.name||'';
      if(n==='OutMat_LampLens292'||n==='OutMat_OldConcreteRoad'){
        const lens=n==='OutMat_LampLens292';
        // The five lamps share the day/night clock. Keep the pool on the lane.
        const attachLampLight=()=>{
          const previous=m.onBeforeCompile;
          m.onBeforeCompile=function(shader,renderer){
            previous.call(this,shader,renderer);
            shader.uniforms.northDusk=envUniforms.uEvening;
            shader.fragmentShader='uniform float northDusk;\n'+shader.fragmentShader.replace(
              '#include <emissivemap_fragment>',
              '#include <emissivemap_fragment>\n'+(lens ? `
                totalEmissiveRadiance+=vec3(3.1,2.18,1.16)*northDusk;
              ` : `
                float poleY=32.+29.*clamp(floor((-outWPos.z-32.)/29.+.5),0.,4.);
                vec2 offset=vec2(outWPos.x+221.4,-outWPos.z-poleY)/vec2(4.7,6.8);
                float pool=1.-smoothstep(.0,1.,dot(offset,offset));
                totalEmissiveRadiance+=northDusk*pool*diffuseColor.rgb*vec3(.84,.56,.29);
              `));
          };
          m.customProgramCacheKey=()=>lens?'lamp-lens292':'out-old-road-v292';
          m.needsUpdate=true;
        };
        if(lens)attachLampLight();
        else{

        m.roughness=0.92; m.metalness=0.0; m.envMapIntensity=0.10;
        if('specularIntensity' in m) m.specularIntensity=0.10;
        if(m.normalScale) m.normalScale.set(1.15,1.15);
        applyWorldShader(m,'out-old-road-v262',`
          #include <color_fragment>
          vec2 wp=vec2(outWPos.x,-outWPos.z);
          float mac=oFbm(wp*0.085);
          float mid=oFbm(wp*0.38+vec2(7.1,13.4));
          float grit=oNoise(wp*8.5);
          // Break up 8m tile repeat with warm dusty patches & damp dark weathering
          diffuseColor.rgb*=0.88+0.20*mac+(grit-0.5)*0.07;
          float dust=smoothstep(0.50,0.85,mac*0.6+mid*0.4);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(0.46,0.43,0.37),dust*0.26);
          float stain=smoothstep(0.60,0.88,(1.0-mac)*0.55+mid*0.45);
          diffuseColor.rgb*=1.0-stain*0.20;
        `);
          attachLampLight();
        }
      }else if(n==='OutMat_OutskirtsLawn'){
        m.color.setRGB(0.84,0.92,0.80);
        m.roughness=0.98; m.roughnessMap=null; m.metalness=0.0; m.envMapIntensity=0.05;
        if('specularIntensity' in m) m.specularIntensity=0.04;
        if(m.normalScale) m.normalScale.set(0.45,0.45);
        applyWorldShader(m,'out-lawn-v262',`
          #include <color_fragment>
          vec2 wp=vec2(outWPos.x,-outWPos.z);
          float mac=oFbm(wp*0.09);
          float tuft=oNoise(wp*2.4);
          diffuseColor.rgb*=mix(vec3(0.86,0.90,0.82),vec3(1.10,1.05,0.92),mac);
          diffuseColor.rgb*=0.92+0.15*tuft;
        `);
      }else if(n==='OutMat_Farmland'){
        m.roughness=0.97; m.roughnessMap=null; m.metalness=0.0; m.envMapIntensity=0.05;
        if('specularIntensity' in m) m.specularIntensity=0.04;
        if(m.normalScale) m.normalScale.set(0.85,0.85);
        applyWorldShader(m,'out-farm-v262',`
          #include <color_fragment>
          vec2 wp=vec2(outWPos.x,-outWPos.z);
          float plot=oHash(floor(wp/vec2(48.0,28.0)));
          float mac=oFbm(wp*0.045);
          vec3 tint=mix(vec3(0.88,0.95,0.82),vec3(1.12,1.04,0.86),plot);
          diffuseColor.rgb*=tint*(0.88+0.22*mac);
        `);
      }else if(n==='OutMat_SidewalkSlab'||n==='OutMat_CornerBrick'||n==='OutMat_CurbStone'){
        m.roughness=0.90; m.metalness=0.0; m.envMapIntensity=0.10;
        if('specularIntensity' in m) m.specularIntensity=0.10;
        applyWorldShader(m,'out-stone-v262',`
          #include <color_fragment>
          vec2 wp=vec2(outWPos.x,-outWPos.z);
          float mac=oFbm(wp*0.16);
          diffuseColor.rgb*=0.89+0.19*mac;
        `);
      }else if(n==='OutMat_ShopForecourtTile310'||n==='OutMat_ShopForecourtRedBorder310'||n==='OutMat_ShopForecourtPanel315'){
        m.roughness=0.60; m.metalness=0.0; m.envMapIntensity=0.28;
        if('specularIntensity' in m) m.specularIntensity=0.34;
        applyWorldShader(m,'out-forecourt-v315',`
          #include <color_fragment>
          vec2 wp=vec2(outWPos.x,-outWPos.z);
          float mac=oFbm(wp*0.18);
          diffuseColor.rgb*=0.93+0.12*mac;
        `);
      }else if(n==='OutMat_ShopTile'){
        m.roughness=0.56; m.metalness=0.0; m.envMapIntensity=0.35;
        if('specularIntensity' in m) m.specularIntensity=0.38;
        applyWorldShader(m,'out-shoptile-v262',`
          #include <color_fragment>
          float gr=oFbm(vec2(outWPos.x*0.35+outWPos.z*0.35,outWPos.y*0.15));
          float splash=smoothstep(2.61,1.59,outWPos.y);
          float drip=smoothstep(8.61,9.21,outWPos.y);
          diffuseColor.rgb*=0.91+0.14*gr;
          diffuseColor.rgb*=1.0-splash*0.18-drip*0.14;
        `);
      }else if(n==='OutMat_ShopGlass'){
        m.roughness=0.10; m.metalness=0.14; m.envMapIntensity=1.35;
        if('specularIntensity' in m) m.specularIntensity=0.95;
        m.needsUpdate=true;
      }else if(n==='OutMat_ConcretePuddle'){
        m.transparent=true; m.depthWrite=false;
        m.polygonOffset=true; m.polygonOffsetFactor=-2; m.polygonOffsetUnits=-2;
        m.roughness=0.28; m.envMapIntensity=0.55;
        m.needsUpdate=true;
      }else if(n==='OutskirtsPaint'){
        m.roughness=0.90; m.metalness=0.0; m.envMapIntensity=0.12;
        applyWorldShader(m,residential?'residence317':'out-paint-v262',`
          #include <color_fragment>
          float g=oFbm(vec2((outWPos.x+outWPos.z)*0.22,outWPos.y*0.18));
          float micro=oNoise(vec2((outWPos.x+outWPos.z)*2.4,outWPos.y*2.4));
          diffuseColor.rgb*=0.90+0.16*g+(micro-0.5)*0.06;
        `,residential);
      }
    }
  });
}

const RURAL_SHADER_HELPERS=`
  varying vec3 vRuralWPos;
  varying vec3 vRuralInstOrigin;
  varying float vRuralLocalY;
  float rHash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453123); }
  float rNoise(vec2 p){
    vec2 i=floor(p), f=fract(p);
    f=f*f*(3.-2.*f);
    return mix(mix(rHash(i),rHash(i+vec2(1.,0.)),f.x),
               mix(rHash(i+vec2(0.,1.)),rHash(i+vec2(1.,1.)),f.x),f.y);
  }
  float rFbm(vec2 p){
    float v=0., a=.5;
    mat2 rot=mat2(.8,.6,-.6,.8);
    for(int k=0;k<3;k++){ v+=a*rNoise(p); p=rot*p*2.03+vec2(9.7,17.3); a*=.5; }
    return v;
  }
`;

function enhanceRuralProtoMaterial(mat){
  if(!mat||mat.userData._ruralEnhanced)return;
  mat.userData._ruralEnhanced=true;
  const n=mat.name||'';
  if(mat.map)mat.map.anisotropy=4;
  if(mat.normalMap)mat.normalMap.anisotropy=4;

  const patchShader=(key, fragPatch, extraUniforms=null)=>{
    mat.customProgramCacheKey=()=>key;
    mat.onBeforeCompile=shader=>{
      if(extraUniforms) Object.assign(shader.uniforms, extraUniforms);
      shader.vertexShader=`
        varying vec3 vRuralWPos;
        varying vec3 vRuralInstOrigin;
        varying float vRuralLocalY;
      `+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        vRuralLocalY=transformed.y;
        #ifdef USE_INSTANCING
          vRuralWPos=(modelMatrix*instanceMatrix*vec4(transformed,1.0)).xyz;
          vRuralInstOrigin=(modelMatrix*instanceMatrix*vec4(0.0,0.0,0.0,1.0)).xyz;
        #else
          vRuralWPos=(modelMatrix*vec4(transformed,1.0)).xyz;
          vRuralInstOrigin=(modelMatrix*vec4(0.0,0.0,0.0,1.0)).xyz;
        #endif
      `);
      shader.fragmentShader=RURAL_SHADER_HELPERS+(extraUniforms?'uniform float uEvening;\n':'')+shader.fragmentShader.replace(
        '#include <color_fragment>',
        fragPatch
      );
    };
    mat.needsUpdate=true;
  };

  if(n==='Mat_RuralWallBrick'||n==='Mat_RuralWallPlaster'){
    mat.roughness=0.95; mat.metalness=0.0; mat.envMapIntensity=0.08;
    if('specularIntensity' in mat) mat.specularIntensity=0.14;
    patchShader('rural-wall-v325',`
      #include <color_fragment>
      float hSeed=rHash(floor(vRuralInstOrigin.xz*0.25));
      float hTone=0.90+0.18*hSeed;
      float macro=rFbm(vec2((vRuralWPos.x+vRuralWPos.z)*0.28, vRuralWPos.y*0.42));
      float streak=rNoise(vec2((vRuralWPos.x+vRuralWPos.z)*2.6, vRuralWPos.y*0.32));
      float damp=smoothstep(0.24, 0.0, vRuralLocalY);
      float eaveAO=smoothstep(0.76, 0.99, vRuralLocalY)*(1.0-smoothstep(1.01, 1.07, vRuralLocalY));
      float weather=hTone*(0.89+0.20*macro)*(0.94+0.10*streak);
      diffuseColor.rgb*=weather;
      diffuseColor.rgb=mix(diffuseColor.rgb, diffuseColor.rgb*vec3(0.68,0.63,0.57), damp*0.52);
      diffuseColor.rgb*=1.0-eaveAO*0.28;
    `);
  }else if(n==='Mat_RuralRoof'){
    mat.roughness=0.76; mat.metalness=0.14; mat.envMapIntensity=0.22;
    if('specularIntensity' in mat) mat.specularIntensity=0.32;
    patchShader('rural-roof-v325',`
      #include <color_fragment>
      float hSeed=rHash(floor(vRuralInstOrigin.xz*0.25)+vec2(3.1,7.4));
      float grime=rFbm(vRuralWPos.xz*0.22+vec2(hSeed*9.0));
      float rustMask=smoothstep(0.56, 0.84, rFbm(vRuralWPos.xz*0.48+vec2(4.2,hSeed*13.0)));
      float eaveGrime=smoothstep(1.12, 0.96, vRuralLocalY);
      diffuseColor.rgb*=(0.86+0.22*hSeed)*(0.86+0.24*grime)*(1.0-eaveGrime*0.18);
      vec3 rustCol=vec3(0.30,0.16,0.10);
      diffuseColor.rgb=mix(diffuseColor.rgb, rustCol, rustMask*(0.20+0.22*hSeed));
    `);
  }else if(n==='Mat_RuralTileRoof'){
    mat.roughness=0.92; mat.metalness=0.0; mat.envMapIntensity=0.10;
    if('specularIntensity' in mat) mat.specularIntensity=0.16;
    patchShader('rural-tile-v325',`
      #include <color_fragment>
      float hSeed=rHash(floor(vRuralInstOrigin.xz*0.25)+vec2(5.7,2.3));
      float mot=rFbm(vRuralWPos.xz*0.36+vec2(hSeed*7.0));
      float moss=smoothstep(0.62, 0.86, rFbm(vRuralWPos.xz*0.65+vec2(1.9,8.3)));
      float eaveGrime=smoothstep(1.14, 0.96, vRuralLocalY);
      diffuseColor.rgb*=(0.85+0.22*hSeed)*(0.84+0.28*mot)*(1.0-eaveGrime*0.20);
      diffuseColor.rgb=mix(diffuseColor.rgb, vec3(0.16,0.18,0.13), moss*0.26);
    `);
  }else if(n==='Mat_RuralPlinth'||n==='Mat_RuralChimney'){
    mat.roughness=0.95; mat.metalness=0.0; mat.envMapIntensity=0.07;
    if(n==='Mat_RuralChimney') mat.color.set('#96523d');
    if('specularIntensity' in mat) mat.specularIntensity=0.12;
    patchShader('rural-masonry-v325',`
      #include <color_fragment>
      float mot=rFbm(vec2((vRuralWPos.x+vRuralWPos.z)*0.55, vRuralWPos.y*0.65));
      float damp=smoothstep(0.20, 0.0, vRuralLocalY);
      float soot=smoothstep(1.45, 1.85, vRuralLocalY);
      diffuseColor.rgb*=(0.86+0.24*mot)*(1.0-damp*0.28)*(1.0-soot*0.38);
    `);
  }else if(n==='Mat_RuralFrame'||n==='Mat_RuralDoor'){
    mat.roughness=0.86; mat.metalness=n==='Mat_RuralDoor'?0.08:0.0; mat.envMapIntensity=0.12;
    if('specularIntensity' in mat) mat.specularIntensity=0.18;
    patchShader('rural-trim-v325',`
      #include <color_fragment>
      float hSeed=rHash(floor(vRuralInstOrigin.xz*0.25)+vec2(1.4,9.2));
      float wear=rNoise(vec2((vRuralWPos.x+vRuralWPos.z)*1.8, vRuralWPos.y*1.8));
      diffuseColor.rgb*=(0.84+0.18*hSeed)*(0.88+0.20*wear);
    `);
  }else if(n==='Mat_RuralGlass'){
    mat.roughness=0.14; mat.metalness=0.08; mat.envMapIntensity=0.72;
    if('specularIntensity' in mat) mat.specularIntensity=0.75;
    mat.customProgramCacheKey=()=>'rural-glass-v325';
    mat.onBeforeCompile=shader=>{
      shader.uniforms.uEvening=envUniforms.uEvening;
      shader.vertexShader=`
        varying vec3 vRuralWPos;
        varying vec3 vRuralInstOrigin;
        varying float vRuralLocalY;
      `+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        vRuralLocalY=transformed.y;
        #ifdef USE_INSTANCING
          vRuralWPos=(modelMatrix*instanceMatrix*vec4(transformed,1.0)).xyz;
          vRuralInstOrigin=(modelMatrix*instanceMatrix*vec4(0.0,0.0,0.0,1.0)).xyz;
        #else
          vRuralWPos=(modelMatrix*vec4(transformed,1.0)).xyz;
          vRuralInstOrigin=(modelMatrix*vec4(0.0,0.0,0.0,1.0)).xyz;
        #endif
      `);
      shader.fragmentShader=RURAL_SHADER_HELPERS+'uniform float uEvening;\n'+shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
         float lit=step(0.42, rHash(floor(vRuralInstOrigin.xz*0.25)+vec2(6.3,4.1)));
         float warmVar=0.75+0.45*rHash(floor(vRuralWPos.xz*0.35));
         totalEmissiveRadiance+=vec3(1.15,0.74,0.34)*lit*warmVar*smoothstep(0.18,0.75,uEvening)*0.95;`
      );
    };
    mat.needsUpdate=true;
  }else if(n==='Mat_RuralPoplarLeaf'){
    mat.alphaTest=0.42;
    mat.side=T.DoubleSide;
    mat.transparent=false;
    mat.depthWrite=true;
    mat.roughness=0.82;
    mat.envMapIntensity=0.14;
  }else if(n==='Mat_RuralBark'){
    mat.roughness=0.94;
    mat.envMapIntensity=0.08;
  }
}

function mountInstancedProto(root, protoNode, items, colorPicker, castShadow=false){
  if(!protoNode||!items.length)return;
  const m4=new T.Matrix4(), color=new T.Color(), pos=new T.Vector3(), quat=new T.Quaternion(), scl=new T.Vector3(), yAxis=new T.Vector3(0,1,0);
  protoNode.updateMatrixWorld(true);
  protoNode.traverse(obj=>{
    if(!obj.isMesh)return;
    const mat=obj.material;
    enhanceRuralProtoMaterial(mat);
    const inst=new T.InstancedMesh(obj.geometry, mat, items.length);
    inst.name='RuralInst_'+protoNode.name+'_'+(mat.name||'m');
    inst.castShadow=castShadow;
    inst.receiveShadow=true;
    const localMat=obj.matrixWorld;
    const hasTint=Boolean(colorPicker && colorPicker(mat.name, items[0]));
    for(let i=0;i<items.length;i++){
      const it=items[i];
      pos.set(it.x, it.z, -it.y);
      if(it.ry) quat.setFromAxisAngle(yAxis, it.ry);
      else quat.identity();
      scl.set(it.sxz??it.w, it.h, it.sxz??it.d);
      m4.compose(pos, quat, scl).multiply(localMat);
      inst.setMatrixAt(i, m4);
      if(hasTint){
        const hex=colorPicker(mat.name, it);
        if(hex) inst.setColorAt(i, color.set('#'+hex));
      }
    }
    inst.instanceMatrix.needsUpdate=true;
    if(inst.instanceColor) inst.instanceColor.needsUpdate=true;
    inst.computeBoundingSphere();
    root.add(inst);
  });
}

export async function addRural(root, lite=false, loader=null){
  const {parts, houses, gates, trees}=countrysideInstanced(!lite);

  // 1. Ground plots (furrowed crop fields), weathered concrete rural lanes, grassy village yards, brick walls & poles
  const boxGeo=new T.BoxGeometry();
  const mat=new T.MeshStandardMaterial({roughness:.94,envMapIntensity:.08});
  const finishes={
    brick:finish('brick'),
    yard:finish('yard'),
    oldroad:finish('oldroad'),
    crop:finish('crop'),
  };
  finishes.oldroad.map.repeat.set(5,1);
  finishes.yard.map.repeat.set(4,4);
  finishes.crop.map.repeat.set(6,4);

  const CROP_HEXES=new Set(['777842','93854c','8a9246','ac985c','788345','9d9350','6a7c39','717339','738544','7e8e44','86964c','91984e']);
  const batches=new Map();
  for(const p of parts){
    const [kind,x,y,,,,,,fine]=p;
    let material=kind;
    if(kind==='box'){
      if(p[7]==='986951')material='brick';
      else if(p[7]==='927e62')material='yard';
      else if(p[7]==='b7a68a'||p[7]==='a8a397')material='oldroad';
      else if(CROP_HEXES.has(p[7]))material='crop';
    }
    const key=material+'_'+(fine?'trim_'+Math.floor(x/120)+'_'+Math.floor(y/120):(x<-190&&y>45&&y<500?'north':'fields'));
    if(!batches.has(key))batches.set(key,[]);
    batches.get(key).push(p);
  }
  // Soft feathered contact shadow under houses and walls
  const pads=[];
  for(const h of houses) pads.push([h.x, h.y, h.z+0.032, h.w+2.8, h.d+2.2]);
  for(const [kind,x,y,z,w,d,,c] of parts){
    if(c==='986951') pads.push([x,y,z+0.025,1.65,d]);
  }
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=64;
  const ctx=canvas.getContext('2d');
  const g=ctx.createRadialGradient(32,32,8,32,32,31);
  g.addColorStop(0,'rgba(28,22,16,0.52)');
  g.addColorStop(0.62,'rgba(28,22,16,0.34)');
  g.addColorStop(1,'rgba(28,22,16,0.0)');
  ctx.fillStyle=g;
  ctx.fillRect(0,0,64,64);
  const ao=new T.InstancedMesh(new T.PlaneGeometry(1,1).rotateX(-Math.PI/2),new T.MeshBasicMaterial({
    map:new T.CanvasTexture(canvas),transparent:true,depthWrite:false,opacity:.68
  }),pads.length);
  pads.forEach(([x,y,z,w,d],i)=>ao.setMatrixAt(i,new T.Matrix4().makeScale(w,1,d).setPosition(x,z,-y)));
  root.add(ao);

  const matrix=new T.Matrix4(), color=new T.Color();
  const rampQuat=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,0,1),-Math.atan(1.41/141.5));
  const tmpPos=new T.Vector3(), tmpScale=new T.Vector3();
  for(const [key,rows] of batches){
    const matKey=key.split('_')[0];
    const mesh=new T.InstancedMesh(boxGeo, finishes[matKey]||mat, rows.length);
    mesh.name='Rural240_'+key;
    rows.forEach(([,x,y,z,w,d,h,c,,tilt],i)=>{
      if(tilt){
        tmpPos.set(x,z+h/2,-y);
        tmpScale.set(w,h,d);
        mesh.setMatrixAt(i,matrix.compose(tmpPos,rampQuat,tmpScale));
      }else{
        mesh.setMatrixAt(i,matrix.makeScale(w,h,d).setPosition(x,z+h/2,-y));
      }
      // Use neutral tint for textured concrete roads & grassy yards so texture colors shine cleanly
      const tintHex=matKey==='oldroad'?'e8e5de':(matKey==='yard'?'d2dcbe':c);
      mesh.setColorAt(i,color.set('#'+tintHex));
    });
    if(key.includes('_trim_')){
      mesh.computeBoundingSphere();
      const lod=new T.LOD();
      lod.position.copy(mesh.boundingSphere.center);
      mesh.position.copy(lod.position).multiplyScalar(-1);
      lod.addLevel(mesh,0);
      lod.addLevel(new T.Group(),190,.08);
      root.add(lod);
    }else root.add(mesh);
  }

  // 2. Load high-craft rural bungalow & poplar tree prototypes and instance them
  const file = lite ? 'rural-proto-phone.bin' : 'rural-proto.glb';
  try{
    const resp=await fetch(ASSET_BASE + file);
    if(!resp.ok) throw Error(file + ' HTTP ' + resp.status);
    const buf=await resp.arrayBuffer();
    const gltfLoader = loader || new GLTFLoader();
    const {scene:protoScene}=await gltfLoader.parseAsync(buf, ASSET_BASE);
    for(const v of [0,1,2,3]){
      const list=houses.filter(h=>h.variant===v);
      mountInstancedProto(root, protoScene.getObjectByName('RuralHouse_'+v), list, (matName, it)=>{
        if(matName==='Mat_RuralWallBrick'||matName==='Mat_RuralWallPlaster') return it.wall;
        if(matName==='Mat_RuralRoof'||matName==='Mat_RuralTileRoof') return it.roof;
        if(matName==='Mat_RuralDoor') return it.door;
        return null;
      }, false);
    }
    mountInstancedProto(root, protoScene.getObjectByName('RuralYard_Gate'), gates, (matName, it)=>{
      if(matName==='Mat_RuralWallBrick') return it.wall;
      if(matName==='Mat_RuralDoor') return it.door;
      return null;
    }, false);
    for(const v of [0,1]){
      const list=trees.filter(t=>t.variant===v);
      mountInstancedProto(root, protoScene.getObjectByName('RuralTree_'+v), list, (matName, it)=>{
        if(matName==='Mat_RuralPoplarLeaf') return it.tint;
        return null;
      }, false);
    }
  }catch(err){
    console.warn('rural-proto load failed:', err);
  }
}

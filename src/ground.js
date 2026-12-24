import * as T from 'three';
import relief from './data/satellite_camera.json';

// Optional eye-level inspection positions. Coordinates here are project X,Y,feet Z.
const views = {
  steps53: [-182.25,86.65,1.24,.62,.23],
  door52: [-181.4,89.05,1.24,1.21,-.10],
  stairs52: [-178.5,90.333,1.24,1.571,.015],
  lower52: [-178.5,104.333,1.24,1.571,.015],
  wc51: [-176,85,1.24,.70,-.09],
  stairs51: [-179.7,90.333,1.24,1.571,-.09],
  lower51: [-179.7,104.333,1.24,1.571,-.09],
  dorm28: [-178.4,82,1.3,3.14,-.08],
  trees28: [-185,30,26,-.12,.78,true],
  coal: [-190.2, 144, 1.7, -.73, .015],
  phone28: [-152.7,108,1.67,1.57,-.03],
  water28: [-177.8,126,1.3,0,-.05],
  taps28: [-177.7,134,1.3,1.57,-.02],
  glow28: [-148,29,1.3,1.15,-.20],
  nameplate: [-2.85,-18.2,.1,-.14,0],
  motto: [-.19,.5,.13,3.002,0],
  motor89: [-11.75,-10.64,.12,-.47,.17],
  rail89: [10,-17,.12,-.14,.09],
  back89: [15,-5,.12,-2.42,-.09],
  gate82: [-5, -42, .12, -.068, -.13],
  leftgate: [-27,-30,.12,0,-.19],
  rightgate: [22,-31,.12,-.05,-.15],
  facade23: [44,35,.11,-1.54,-.22],
  paving23: [79.8,52.7,.12,0,.64],
  yun: [35.5, 111.5, .03, 1.93, -.08],
  life: [33, 11.3, .08, -1.28, -.053],
  bench: [15.1, 88.4, .11, -.51, .33],
  water: [-175, 121, 1.3, .15, -.04],
  taps: [-173.9, 131.65, 1.3, 1.02, .081],
  av84: [-162.55, 79.4, 1.66, .074, .023],
  brick84: [-177.8, 75.4, 1.67, -Math.PI/2, .16],
  dust84: [-187.4, 126.4, 1.68, -.12, .205],
  linkdoor: [-168.25, 70, 1.31, Math.PI, .065],
  bronze: [4, 69, .12, -.06, -.29],
  books: [4,62,48,0,1.12,true],
  court: [4,63,.08,0,.16],
  sail: [4, 67, .1, 0, -.234],
  sailEdge: [17, 73, 2.5, .785, -.12, true],
  link: [-58, 120.5, .09, 1.571, .054],
  entry: [-126.5, 126.6, 1.29, 3.14159, -.19],
  brass: [-124.6, 123.7, 2.95, 2.68, -.17, true],
  service: [-142, 86, 55, .17, .76, true],
  lane: [-114, 123, 1.3, 1.48, -.06],
  harvest: [12, 128, 75, -.49, .29, true],
  crops: [-122, 153, 43, -.23, .28, true],
  g3arcade: [-163.3, 68, 1.27, .68, .32],
  g3north: [-172, 45, 1.25, .12, .33],
  g3steps: [-168, 12, 1.26, 1.57, .085],
  g3fence: [-169, 12, 1.26, 2.83, .42],
  dining: [-190, 13.4, 1.71, .67, -.074],
  four: [-167, 12, 1.29, 1.571, .098],
  treads: [-172, 10, 1.29, 1.44, .205],
  gymroof: [-90.5, 60, 28, 0, .49, true],
  eaves: [-85, 65, 2, 0, -.36, true],
  artwall: [144, 130, 3, 1.571, -.09, true],
  artbay: [125, 111, 1.7, 1.43, -.24, true],
  amber: [69, 112, 1, -1.04, -.15, true],
  sunset: [49, 40, 33, -1.638, .51, true],
  green: [69, 112, 1, -1.04, -.15, true],
  mirror: [49, 40, 33, -1.638, .51, true],
  returns: [123, -6, 7, 1.01, -.12, true],
  inset: [122, 88, 8, 2.17, -.07, true],
  cheek: [78, 65, 5, -2.36, -.2, true],
  approach: [43, 40.95, 26, -1.571, .56, true],
  apron: [101, -42, 39, 0, .98, true],
  hoops: [1, 108, 3, 0, .02, true],
  trio: [-102, 60, 1.32, -1.57, -.14],
  facade: [-126, 41.9, 1.32, 1.571, -.218],
  study: [-126, 41.9, 1.32, 1.571, -.218],
  fixture: [-157.65, 48.1, 1.32, 1.47, -.11],
  tubes: [-155.8, 48.5, 1.32, 1.38, -.58],
  base: [-158, 21.5, 1.32, 1.04, .38],
  entry: [-150, 30, 1.32, 1.46, -.05],
  spill: [-150, 30, 1.32, 1.46, -.05],
  dusk: [-141, 28, 1.32, 1.17, -.19],
  window: [115.35, 53, .12, 1.47, -.15],
  sill: [-158.4, 25.8, 1.32, 1.19, -.12],
  panes: [90.8, 61, .12, -1.1, -.32],
  glass: [78, 42, .12, -1.92, -.56],
  vent: [114.1, 66.55, 7.72, 1.31, -.18, true],
  cooler: [117.4, 44.8, 10.9, 1.87, -.05, true],
  tile: [116.65, 47.4, .12, 1.91, -.45],
  upper: [117, 58, 5.2, 1.14, .06, true],
  blades: [41, 51.5, .1, -1.73, .79],
  hips: [-67, 120, 21.6, .82, .48, true],
  seams: [-76.5, 140, 16.6, 1.12, .58, true],
  poplar: [46.5, -16.5, .16, -1.98, -.43],
  iron: [-69, 140, 20.5, 1.21, .67, true],
  ridge: [-77, 132, 18.1, .47, .40, true],
  silver: [-74, 91, 20.1, 1.10, .54, true],
  canteen: [-93, 125, 23.6, .60, .63, true],
  gymwall: [-84, 74.5, 1.36, .07, -.31],
  stucco: [-157, 26, 1.31, 1.67, -.22],
  bark: [43, 49.6, .12, -.69, .24],
  canopy: [40.6, 47, .12, -.69, -.41],
  lawn: [38, 52, .12, -1.29, .48],
  beds: [-155.2, 43.6, 1.32, .58, .18],
  lane: [-152, 13.8, 1.32, 2.69, -.083],
  bikes: [-152, 10.6, 1.32, 2.49, .215],
  cycles: [-150.75, 7.55, 1.32, 2.45, .31],
  scooters: [-157.75, 8.6, 1.32, 2.56, .32],
  corner: [-153, 14.2, 1.32, 1.08, -.29],
  bulletin: [-14.7, 16, .12, 1.571, .08],
  reading: [14.3, 28.55, .12, -1.74, .09],
  lamps: [37.8, 47.4, .12, -1.02, -.34],
  steps: [-153.6, 27.58, 1.32, 2.53, .19],
  grove: [40, 46, .12, -1.03, -.15],
  meadow: [31, 55, .12, -1.12, .59],
  trees: [34, -11, .12, -2.02, -.19],
  soil: [153, 40, .12, -.85, .55],
  grass: [-53, 86.8, .12, -.84, .56],
  front: [44, 40, .12, -1.65, -.19],
  stands: [181, 40.95, .15, 1.571, -.145],
  hall: [71, 40.95, .13, -1.571, -.37],
  porch: [122, 40.95, .52, 1.571, -.15],
  wing: [129, 60, .22, 1.49, -.37],
  pots: [-154.35, 34.03, 1.31, 2.1, .29],
  flowers: [-154.9, 37.93, 1.31, 2.19, .37],
  crest: [134.2, 37.45, .15, 1.54, -.89],
  senior: [-139, 35.6, 1.31, 1.55, .08],
  stone: [-1.2, -2.25, .14, 3.085, .01],
  spray: [4, 72, .16, 0, -.12],
  drain: [5, 75, .16, .08, .40],
  street: [-86, -24.24, .16, -1.94, .095],
  flags: [158, 40.95, .18, Math.PI/2, -.18],
  podium: [136, 31.45, .13, .76, .12],
  southStairs: [123, 36.45, .37, 1.14, .23],
  trackSteps: [134, 33.45, .13, Math.PI/2, .21],
  fromTrack: [134, 40.95, .13, Math.PI/2, .16],
  southGlass: [137, 40.95, .12, Math.PI/2, -.39],
  southTiles: [124, 36.45, .52, 1.12, .48],
  toFlags: [123, 40.95, .52, -Math.PI/2, .08],
  chain: [132, 37.45, .15, 1.93, .07],
  gatebrick: [122, 37.45, .52, 1.7, .75],
  nightTrees: [165,47,.12,-1.45,-.04],
  night: [44, 42, .12, -1.66, -.16],
  tech: [-119.25, 53, 1.31, 0, -.12],
  techAngle: [-152, 65, 8.5, -1.32, -.12],
  bend: [201, 34, .16, .12, .32],
  plaza: [81.1, 78.2, .09, -.26, .52],
  brick: [81.1, 78.2, .09, -.26, .99],
  park: [-59, 87.88, .09, -Math.PI/2, .44],
  square: [-124, 42, 1.28, 1.44, .47],
  road: [30, 42, .09, -Math.PI/2, .46],
  field: [134.8, 36, .09, 0, .65],
  dorm: [-180.4, 74.5, 1.28, 2.73, -.11],
  dormcourt: [-180.4, 75.5, 1.28, 2.70, -.11],
  dormpot: [-189.2, 49.8, 2.12, 2.25, .25],
  dormdoor: [-189.6, 44.56, 2.12, 1.571, -.14],
  dormtrees: [-180.3, 67, 1.28, 3.48, -.12],
  wall: [49, -13.8, .09, -1.91, .56],
  wcPink: [135.0, 140.0, -.32, -.45, .28],
  g1Tiles: [117.0, 62.0, .08, -1.25, .30],
  g1Steps: [122.0, -8.0, .08, -.78, .22],
  trackDust: [134.5, 42.0, -.32, -.35, .20],
  waterTank: [-175.85, 130.65, 1.66, .96, -.02],
  waterTankClose: [-176.95, 131.85, 1.66, 1.24, -.04],
};
const key = new URLSearchParams(location.search).get('ground');
export const groundView = Object.hasOwn(views,key) ? views[key] : null;

// A single site-space mask keeps contact shading tied to the current footprints,
// and breaks up repeated patterns without instancing individual bricks.
function siteMask() {
  const canvas=document.createElement('canvas');
  canvas.width=2048;
  canvas.height=1024;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#ccc';
  ctx.fillRect(0,0,2048,1024);
  let seed=200609;
  for(const size of [48,160,640]){
    const layer=document.createElement('canvas');
    layer.width=size;
    layer.height=size/2;
    const c=layer.getContext('2d'), data=c.createImageData(size,size/2);
    for(let i=0;i<data.data.length;i+=4){
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      data.data[i]=data.data[i+1]=data.data[i+2]=seed>>>24;
      data.data[i+3]=255;
    }
    c.putImageData(data,0,0);
    ctx.globalAlpha=.11;
    ctx.drawImage(layer,0,0,2048,1024);
  }
  // Local dust and scuffs in the worn straight lanes and along the park path.
  ctx.globalAlpha=1;
  ctx.save();
  ctx.setTransform(4,0,0,-4,1024,768);
  function wornLine(x,y,endX,endY,width){
    ctx.beginPath();
    ctx.moveTo(x,y);
    ctx.lineTo(endX,endY);
    ctx.lineCap='round';
    for(const [w,a] of [[1,.06],[.62,.09],[.28,.11]]){
      ctx.lineWidth=width*w;
      ctx.strokeStyle='rgba(75,59,40,'+a+')';
      ctx.stroke();
    }
  }
  wornLine(-65,86.15,-19,85.43,.84);
  wornLine(-65,89.78,-19,89.02,.84);
  wornLine(-187.1,35.5,-187.1,79,1.25);
  for(const x of [136.5,200.5]){
    for(let i=0;i<5;i++) wornLine(x-2.5+1.16*i,15+i*2.2,x-2.6+1.16*i,79-i,1.15);
  }
  ctx.restore();
  ctx.setTransform(4,0,0,-4,1024,768);
  ctx.lineJoin='round';
  for(const [name,points] of Object.entries(relief.outlines)){
    if(['G3_Tech_Connector','G3_Tech_Return'].includes(name))continue;
    ctx.beginPath();
    points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
    ctx.closePath();
    for(const [width,alpha] of [[2.5,.07],[1.25,.13],[.55,.2]]){
      ctx.strokeStyle='rgba(0,0,0,'+alpha+')';
      ctx.lineWidth=width;
      ctx.stroke();
    }
  }
  return new T.CanvasTexture(canvas);
}

export function groundFinish(campus,renderer){
  const mask=siteMask();
  const tinted = new WeakSet();
  const anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
  campus.traverse(obj=>{
    const m=obj.material;
    if(m?.name==='Slabs75'||m?.name==='Chalk75'){
      // The Blender height input is a grayscale bump source, not a tangent
      // normal. Keep the same lighting on worn paint and exposed concrete.
      if(m.name==='Slabs75' && !tinted.has(m)){
        m.color.multiplyScalar(.81);
        tinted.add(m);
      }
      m.normalMap=null;
      return;
    }
    if(m?.name==='Mat_Fields17'){
      // Blend the distant field into haze before the far clip.
      m.transparent=true;
      m.depthWrite=false;
      obj.renderOrder=-2;
      m.customProgramCacheKey=()=>'field17';
      m.onBeforeCompile=shader=>{
        shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
          #include <map_fragment>
          vec2 soil=(vMapUv-.5)*2048.;
          float row17=soil.x+.49*soil.y>303.?dot(soil,vec2(.898,.44)):soil.y;
          float stripe=cos(7.5*row17)*(1.-smoothstep(.1,.49,fwidth(row17)));
          vec3 grain=texture2D(map,fract(vMapUv*57.)).rgb;
          diffuseColor.rgb*=.82+.48*grain.g+.11*stripe;
        `);
        shader.fragmentShader=shader.fragmentShader.replace('#include <fog_fragment>',`
          #include <fog_fragment>
          #ifdef USE_FOG
            gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,smoothstep(145.,975.,vFogDepth)*.58);
            gl_FragColor.a*=1.-smoothstep(570.,984.,vFogDepth);
          #endif
        `);
      };
    }
    if(m?.name==='Mat_SillShade14'){
      obj.castShadow=false;
      m.depthWrite=false;
      return;
    }
    if(m?.name==='Mat_Ground_Grass'){
      // Eliminate plastic/glossy grazing glare on secondary grass areas
      m.roughness=0.98;
      m.metalness=0.0;
      m.envMapIntensity=0.05;
      if('specularIntensity' in m) m.specularIntensity=0.04;
      m.needsUpdate=true;
      return;
    }
    if(m?.name==='Mat_FieldEdging'){
      for(const t of [m.map,m.normalMap,m.roughnessMap])if(t)t.anisotropy=anisotropy;
      m.roughness=0.92;
      m.metalness=0.0;
      m.envMapIntensity=0.08;
      if('specularIntensity' in m) m.specularIntensity=0.08;
      m.customProgramCacheKey=()=>'track-curb-v138';
      m.onBeforeCompile=shader=>{
        shader.vertexShader='varying vec3 curbWPos;\n'+shader.vertexShader.replace(
          '#include <begin_vertex>','#include <begin_vertex>\ncurbWPos=(modelMatrix*vec4(position,1.)).xyz;');
        shader.fragmentShader=`
          varying vec3 curbWPos;
          float curbHash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
        `+shader.fragmentShader.replace('#include <color_fragment>',`
          #include <color_fragment>
          vec2 blockId=floor(vec2(curbWPos.x,-curbWPos.z)*1.0);
          float bh=curbHash(blockId);
          float bh2=curbHash(blockId+19.3);
          // Subtle per-block precast concrete tone & weathered dust variation
          diffuseColor.rgb*=mix(0.86,1.08,bh)*mix(vec3(0.96,0.97,1.0),vec3(1.04,0.99,0.93),bh2);
        `);
      };
      m.needsUpdate=true;
      return;
    }
    const isPaver=/^Mat_(grid112|Plaza_Grid47|Plaza_Stone|Plaza_apron26|Plaza_court26|arcadeRed112|arcadeWhite112|WCBrick128|PinkBrick100|dorm\d+|lozenge\d+|parkSlabs111|West_RoadPavers76|Footpath_|Square_)/.test(m?.name||'');
    const isTrackSurface=/^Mat_(Track_Dry|Track_ApronDirty|Pitch_Green)$/.test(m?.name||'');
    if(!m?.normalMap || (!isPaver && !isTrackSurface && !/^Mat_(Lawn_|Ground_Base|DormTread)/.test(m.name)))return;
    for(const t of [m.map,m.normalMap,m.roughnessMap])if(t)t.anisotropy=anisotropy;
    const isLawn=m.name==='Mat_Lawn_Green';
    const isTrackDry=m.name==='Mat_Track_Dry';
    const isWCPink=m.name==='Mat_WCBrick128';
    if(isLawn){
      // Grounded matte turf: kill grazing Fresnel sky glare & overdriven green channel
      m.color.setRGB(0.68,0.88,0.64);
      m.roughness=0.98;
      m.roughnessMap=null;
      m.metalness=0.0;
      m.envMapIntensity=0.05;
      if('specularIntensity' in m) m.specularIntensity=0.04;
      if(m.normalScale) m.normalScale.set(0.35,0.35);
      m.needsUpdate=true;
    }
    if(isTrackSurface){
      m.roughness=0.98;
      m.metalness=0.0;
      m.envMapIntensity=0.04;
      if('specularIntensity' in m) m.specularIntensity=0.03;
      if(m.normalScale) m.normalScale.set(0.85,0.85);
      m.needsUpdate=true;
    }
    const natural=/^Mat_(Lawn_|Track_|Ground_Base|Pitch_)/.test(m.name);
    const tread=m.name==='Mat_DormTread17';
    m.customProgramCacheKey=()=>tread?'weathered17':isLawn?'ground-lawn-v2':isTrackDry?'ground-track-v138':isTrackSurface?'ground-dirt-v138':isWCPink?'ground-wcpink-v138':isPaver?'ground-paver-v138':natural?'ground-organic':'ground-hard';
    m.onBeforeCompile=shader=>{
      shader.uniforms.groundWear={value:mask};
      shader.vertexShader='varying vec2 groundUV;\n'+shader.vertexShader.replace(
        '#include <begin_vertex>', '#include <begin_vertex>\nvec3 pointG=(modelMatrix*vec4(position,1.)).xyz; groundUV=(vec2(pointG.x,-pointG.z)+vec2(256.,64.))/vec2(512.,256.);');
      const helperGlsl=(isPaver||isTrackSurface)?`
        float gHash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453123); }
        float gNoise(vec2 p){
          vec2 i=floor(p), f=fract(p);
          f=f*f*(3.-2.*f);
          return mix(mix(gHash(i),gHash(i+vec2(1.,0.)),f.x),
                     mix(gHash(i+vec2(0.,1.)),gHash(i+vec2(1.,1.)),f.x),f.y);
        }
        float gFbm(vec2 p){
          float v=0., a=0.5;
          mat2 rot=mat2(0.8,0.6,-0.6,0.8);
          for(int k=0;k<4;k++){ v+=a*gNoise(p); p=rot*p*2.03+vec2(17.1,31.7); a*=0.5; }
          return v;
        }
      `:'';
      shader.fragmentShader='varying vec2 groundUV; uniform sampler2D groundWear;\n'+helperGlsl+shader.fragmentShader.replace(
        '#include <map_fragment>', isLawn
          ? '#include <map_fragment>\nfloat wear=clamp(texture2D(groundWear,groundUV).r*1.12,0.52,1.04); diffuseColor.rgb*=wear;'
          : isTrackSurface
            ? '#include <map_fragment>\nfloat wear=clamp(texture2D(groundWear,groundUV).r*1.28,0.68,1.14); diffuseColor.rgb*=wear;'
            : '#include <map_fragment>\nfloat wear=texture2D(groundWear,groundUV).r*1.41; diffuseColor.rgb*=wear;');
      if(tread)shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        float grain17=texture2D(map,vMapUv*vec2(2.7,3.4)+.43).g;
        float stain17=texture2D(map,vMapUv*.61+.15).r;
        float face17=1.-abs(inverseTransformDirection(normalize(vNormal),viewMatrix).y);
        vec2 site17=groundUV*vec2(512.,256.)-vec2(256.,64.);
        float edge17=abs(fract((site17.x+68.5)/.416667+.5)-.5);
        if(site17.x < -175.9)edge17=abs(fract((site17.x+178.)/.48+.5)-.5);
        float wear17=1.-smoothstep(.012,.096,edge17);
        diffuseColor.rgb*=vec3(1.05,1.01, .94)*(.48+1.67*grain17+.91*stain17);
        float dark17=.27+.09*sin(site17.y*1.1+site17.x*.75);
        diffuseColor.rgb*=.91+.18*wear17-dark17*face17;
      `);
      if(isLawn){
        shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`
          #include <color_fragment>
          vec2 siteL=groundUV*vec2(512.,256.)-vec2(256.,64.);
          vec3 second=texture2D(map,mat2(.42,.26,-.26,.42)*vMapUv).rgb;
          float macro1=sin(siteL.x*.16+sin(siteL.y*.13)*1.8)*cos(siteL.y*.19-siteL.x*.08);
          float macro2=sin(siteL.x*.52-siteL.y*.41)*0.5+0.5;
          vec3 turfTint=mix(vec3(0.92,0.98,0.88),vec3(1.04,0.97,0.82),clamp(macro1*0.35+macro2*0.25+0.35,0.0,1.0));
          diffuseColor.rgb=mix(diffuseColor.rgb,second*wear,.32)*turfTint*clamp(0.84+(wear-0.80)*0.65,0.62,1.04);
        `).replace('#include <lights_fragment_end>',`
          #include <lights_fragment_end>
          // Real turf absorbs grazing specular rather than reflecting sky like plastic
          reflectedLight.directSpecular *= 0.06;
          reflectedLight.indirectSpecular *= 0.04;
        `);
      } else if(isTrackDry){
        shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`
          #include <color_fragment>
          vec2 siteT=groundUV*vec2(512.,256.)-vec2(256.,64.);
          vec3 secondT=texture2D(map,mat2(.51,.33,-.33,.51)*vMapUv+vec2(.17,.41)).rgb;
          diffuseColor.rgb=mix(diffuseColor.rgb,secondT*wear,0.34);
          // True 400m oval distance from inner curb (R=30.35) to outer curb (R=37.55)
          vec2 relT=vec2(siteT.x-168.50, siteT.y-clamp(siteT.y,10.0,81.0));
          float radT=length(relT);
          float laneF=(radT-30.35)/1.20;
          float nBroad=gFbm(siteT*0.09);
          float nMed=gFbm(siteT*0.42+vec2(9.3,4.7));
          float nFine=gNoise(siteT*2.8);
          // Compacted darker cinder running grooves in middle of lanes 1-5
          float groove=sin(clamp(laneF,0.0,6.0)*3.14159265);
          float laneUse=1.0-smoothstep(0.5,5.8,laneF);
          float wornPath=pow(max(0.0,abs(groove)),1.35)*(0.45+0.55*laneUse)*(0.72+0.28*nBroad);
          diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(0.84,0.80,0.77),wornPath*0.42);
          // Powdery dry windblown dust drifts near inner/outer curbstones & dry scuffs
          float edgeDrift=smoothstep(31.4,30.45,radT)+smoothstep(36.4,37.45,radT);
          float dustPatch=clamp(edgeDrift*0.62+smoothstep(0.52,0.84,nBroad)*0.36+smoothstep(0.58,0.88,nMed)*0.24,0.0,0.78);
          vec3 powderCol=vec3(0.50,0.44,0.36)*(0.90+0.18*nFine);
          diffuseColor.rgb=mix(diffuseColor.rgb,powderCol,dustPatch*0.48);
          // Scuffed, hand-rolled powdery lime/chalk lane dividers between lanes 1..5
          float lineDist=abs(fract(laneF+0.5)-0.5);
          float inInnerLines=step(0.6,laneF)*step(laneF,5.4);
          float chalkMask=inInnerLines*(1.0-smoothstep(0.018,0.044,lineDist));
          float chalkWear=smoothstep(0.28,0.76,nMed*0.65+nFine*0.35);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(0.68,0.65,0.59),chalkMask*chalkWear*0.58);
        `).replace('#include <lights_fragment_end>',`
          #include <lights_fragment_end>
          // Dry powdery cinder/dirt has virtually zero specular sheen
          reflectedLight.directSpecular *= 0.04;
          reflectedLight.indirectSpecular *= 0.03;
        `);
      } else if(isTrackSurface){
        shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`
          #include <color_fragment>
          vec2 siteD=groundUV*vec2(512.,256.)-vec2(256.,64.);
          vec3 secondD=texture2D(map,mat2(.44,.29,-.29,.44)*vMapUv+vec2(.23,.11)).rgb;
          diffuseColor.rgb=mix(diffuseColor.rgb,secondD*wear,0.34);
          float nd1=gFbm(siteD*0.075);
          float nd2=gFbm(siteD*0.35+vec2(5.1,8.9));
          // Dusty compacted earth patches & worn central foot-traffic zones
          vec3 dustyCol=vec3(0.49,0.43,0.35);
          float dryDrift=smoothstep(0.45,0.82,nd1*0.65+nd2*0.35);
          diffuseColor.rgb=mix(diffuseColor.rgb,dustyCol,dryDrift*0.36);
          diffuseColor.rgb*=mix(0.84,1.12,nd2);
        `).replace('#include <lights_fragment_end>',`
          #include <lights_fragment_end>
          reflectedLight.directSpecular *= 0.04;
          reflectedLight.indirectSpecular *= 0.03;
        `);
      } else if(isPaver){
        shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`
          #include <color_fragment>
          vec2 siteP=groundUV*vec2(512.,256.)-vec2(256.,64.);
          // Per-40cm-tile random tone & warmth so adjacent tiles & big squares never repeat
          vec2 slabId=floor(siteP/0.40);
          vec2 slabF=fract(siteP/0.40);
          float h1=gHash(slabId);
          float h2=gHash(slabId+vec2(37.2,11.9));
          // Per-macro-square (7.2m) subtle aging offset to break big-square uniformity
          vec2 bigId=floor(siteP/7.20);
          float hBig=gHash(bigId+vec2(5.3,19.1));
          // Continuous multi-scale non-repeating world-space weathering
          float wMacro=gFbm(siteP*0.085);
          float wMid=gFbm(siteP*0.31+vec2(14.7,23.2));
          float wFine=gNoise(siteP*1.9);
          // Per-slab brightness & hue shift
          float slabShade=mix(0.89,1.10,h1)*mix(0.94,1.05,hBig);
          vec3 slabTint=mix(vec3(0.96,0.97,1.01),vec3(1.04,0.99,0.94),h2);
          diffuseColor.rgb*=slabShade*slabTint;
          // Non-repeating sun-bleached / dusty patches
          float dustPatch=smoothstep(0.46,0.82,wMacro*0.6+wMid*0.4);
          vec3 dustTone=${isWCPink ? 'vec3(0.62,0.55,0.52)' : 'vec3(0.50,0.46,0.41)'};
          diffuseColor.rgb=mix(diffuseColor.rgb,dustTone,dustPatch*(${isWCPink ? '0.32' : '0.26'}+0.10*wFine));
          // Non-repeating damp / weathered dark streaks
          float darkPatch=smoothstep(0.54,0.86,(1.0-wMacro)*0.55+wMid*0.45);
          diffuseColor.rgb*=1.0-darkPatch*0.20;
          // Subtle mossy-olive tint inside damp 40cm tile joints
          float jointDist=min(min(slabF.x,1.0-slabF.x),min(slabF.y,1.0-slabF.y));
          float jointMask=1.0-smoothstep(0.015,0.065,jointDist);
          float mossPatch=smoothstep(0.56,0.82,gFbm(siteP*0.22+vec2(41.2,7.8)));
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(0.16,0.22,0.10),jointMask*mossPatch*0.42);
        `).replace('#include <roughnessmap_fragment>',`
          #include <roughnessmap_fragment>
          vec2 sitePR=groundUV*vec2(512.,256.)-vec2(256.,64.);
          float rSlab=gHash(floor(sitePR/0.40)+vec2(83.1,29.4));
          float rDust=gFbm(sitePR*0.25);
          roughnessFactor=clamp(roughnessFactor+(rSlab-0.5)*0.14+rDust*0.10,0.58,0.99);
        `);
      } else if(natural)shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        vec3 second=texture2D(map,mat2(.42,.26,-.26,.42)*vMapUv).rgb;
        diffuseColor.rgb=mix(diffuseColor.rgb,second*wear,.28)*clamp(1.+(wear-1.)*.95,.59,1.22);
      `);
    };
  });
  return manifest=>{
    const ctx=mask.image.getContext('2d');
    for(const [kind,trees] of Object.entries(manifest))for(const {x,z,s} of trees) {
      const size=s*(kind==='bush'?.8:2.25);
      const shade=ctx.createRadialGradient(x,-z,0,x,-z,size);
      shade.addColorStop(0,'rgba(34,24,12,.84)');
      shade.addColorStop(.28,'rgba(58,46,20,.43)');
      shade.addColorStop(1,'rgba(64,55,34,0)');
      ctx.fillStyle=shade;
      ctx.fillRect(x-size,-z-size,size*2,size*2);
    }
    mask.needsUpdate=true;
  };
}

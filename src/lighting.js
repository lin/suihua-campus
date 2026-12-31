import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import {installContact} from './contact.js';
import {installFacadeUplights} from './facadeUplights.js';
import {
  envUniforms,
  evaluateAtmosphere,
  computeShadowLightDir,
  createSkyDome,
  createPrecipitation,
  applyWeatherSurface,
  formatMinutes,
  getPeriodLabel,
} from './environment.js';
import relief from './data/satellite_camera.json';
import layout from './data/layout_overrides.json';
import * as T from 'three';
import { ASSET_BASE } from './assetBase.js';

// Assign one lighting value per connected pane. Adjacent panes share a room seed.
function classrooms(geometry,study) {
  const p = geometry.attributes.position;
  const values = new Float32Array(p.count);
  const indices = geometry.index?.array;
  const parent = Int32Array.from(values, (_,i) => i);
  function root(i) {
    while (parent[i] !== i) i = parent[i];
    return i;
  }
  for(let i=0;i<(indices?.length ?? p.count);i+=3) {
    const a = root(indices?.[i] ?? i);
    parent[root(indices?.[i+1] ?? i+1)] = a;
    parent[root(indices?.[i+2] ?? i+2)] = a;
  }
  for(let i=0;i<p.count;i++) {
    const j = root(i);
    const x=p.getX(j), y=p.getY(j), z=p.getZ(j);
    if(study){
      // Only the dedicated senior building glass, not the nearby bridge or tech block.
      const floor=Math.floor((y-relief.outlines.G3_Teaching[0][2])/3.6);
      values[i]=floor>=0 && floor<3 ? .9+.08*Math.sin(Math.floor(z/8)*7+floor*2) : 0;
      continue;
    }
    const main = x>84 && x<114 && z>-99;
    const senior = x<-84 && x>-177 && z<-18 && z>-92;
    if (!main && !senior) continue;
    const bay = Math.floor((x > -152 && senior ? x : z)/7);
    const seed = Math.sin(bay*78.23 + Math.floor(y/3.8)*43.17 + (main?1:2))*43758;
    const n = seed - Math.floor(seed);
    values[i] = n < .24 ? 0 : .46 + n*.9;
  }
  geometry.setAttribute('room',new T.BufferAttribute(values,1));
}

// Eight views of the actual campus, packed two per row by bake_reflections.py.
// Project into a local sphere to compensate for distance from the capture point.
function glazing(material, atlas, power, room, sunDir) {
  const library=material.name==='Mat_LibraryGlass277';
  const dormDoor=material.name==='Mat_DormDoorGlass277';
  const guardGlass=material.name==='Mat_GateGuardGlass301';
  const southGlass=material.name==='Mat_SouthGlass36';
  const mainGreen=southGlass || material.name==='Mat_MainGreen23';
  const artGreen=/^Mat_(Art_DarkGlass|Curtain_Glass)$/.test(material.name);
  const green=mainGreen || artGreen;
  if(green){
    material.roughness=mainGreen ? .08 : .06;
    material.metalness=mainGreen ? .10 : .36;
    material.envMapIntensity=mainGreen ? .16 : .32;
    if(artGreen) material.color.setRGB(.0664,.1650,.1494);
    else material.color.setRGB(.0193,.1509,.1175);
  }
  if(guardGlass){
    material.roughness=.05;
    material.metalness=.08;
    material.envMapIntensity=.42;
    material.color.setRGB(.022,.030,.034);
  }
  const entry=material.name==='Mat_EntryGlass17';
  const doorGlass=dormDoor || /^Mat_(EntryGlass17|G1DoorGlass|SeniorDoorGlass)$/.test(material.name);
  // Prevent back faces of 2 cm thick opaque glass boxes from z-fighting with front faces at night.
  if(room || green || guardGlass) material.side=T.FrontSide;
  material.customProgramCacheKey=()=>guardGlass?'guard301':dormDoor?'dorm277':library?'library277':southGlass?'south152':mainGreen?'mainGreen152':doorGlass?'doorGlass188':artGreen?'artGreen147':room?'class15':'lobby14';
  material.onBeforeCompile=shader=>{
    shader.uniforms.evening=power;
    shader.uniforms.siteReflection={value:atlas};
    shader.uniforms.uSunDir={value:sunDir};
    shader.uniforms.uOvercast=envUniforms.uOvercast;
    shader.uniforms.uTime=envUniforms.uTime;
    shader.vertexShader=`
      varying vec3 glassPoint;
      ${room?'attribute float room; varying float warmth;':''}
    `+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      glassPoint=(modelMatrix*vec4(position,1.)).xyz;
      ${room?'warmth=room;':''}
    `);
    shader.fragmentShader=`
      uniform float evening;
      uniform sampler2D siteReflection;
      uniform vec3 uSunDir;
      uniform float uOvercast;
      uniform float uTime;
      varying vec3 glassPoint;
      ${room?'varying float warmth;':''}
      float gHash21(vec2 p){
        p=fract(p*vec2(123.34,456.21));
        p+=dot(p,p+45.32);
        return fract(p.x*p.y);
      }
      float gNoise2(vec2 p){
        vec2 i=floor(p), f=fract(p);
        f=f*f*(3.-2.*f);
        return mix(
          mix(gHash21(i),gHash21(i+vec2(1.,0.)),f.x),
          mix(gHash21(i+vec2(0.,1.)),gHash21(i+vec2(1.,1.)),f.x),
          f.y
        );
      }
      float gCloudFbm(vec2 p){
        float v=0., a=.52;
        for(int i=0;i<3;i++){
          v+=a*gNoise2(p);
          p=p*2.07+vec2(13.4,7.9);
          a*=.48;
        }
        return v;
      }
    `+shader.fragmentShader;
    if(room)shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      vec3 eye=normalize(cameraPosition-glassPoint);
      vec3 panelNormal=normalize(inverseTransformDirection(normalize(vNormal),viewMatrix));
      vec2 innerUV=fract(vMapUv*4.);
      vec2 offset=vec2(dot(eye,cross(vec3(0.,1.,0.),panelNormal)), -eye.y);
      // Keep the curtain image in its own tile at grazing angles.
      vec2 shifted=clamp(innerUV+offset*.105,vec2(.019),vec2(.981));
      // Derive the mip level from continuous UVs, not the tile seam.
      vec3 interior=textureGrad(map,(floor(vMapUv*4.)+shifted)*.25,dFdx(vMapUv),dFdy(vMapUv)).rgb;
      diffuseColor.rgb*=interior;
    `).replace('#include <emissivemap_fragment>',`
      #include <emissivemap_fragment>
      float brightness=clamp(.24+dot(interior,vec3(2.,4.2,1.)),.25,1.3);
      // Project the sight ray onto three rows of suspended luminaires.
      // glTF texture V runs from lintel to sill. The frames occlude
      // the virtual room without drawing hundreds of extra transparent meshes.
      float head=dot(eye,panelNormal);
      float rise=-eye.y/max(.15,abs(head));
      float side=-offset.x/max(.15,abs(head));
      float tube=0.,aura=0.,housing=0.,cord=0.;
      for(int i=0;i<3;i++){
        float depth=1.15+float(i)*2.05;
        vec2 q=vec2((innerUV.x-.5)*1.78+depth*side,-innerUV.y*1.94+rise*depth-.18);
        q.x=mod(q.x+1.4,2.8)-1.4;
        float aa=clamp(fwidth(q.y),.009,.19);
        float endFade=1.-smoothstep(.55,.63,abs(q.x));
        float beam=(1.-smoothstep(.014,.036+aa,abs(q.y)))*min(1.,.057/aa);
        float hanger=1.-smoothstep(.006,.009+clamp(fwidth(q.x),.004,.045),abs(abs(q.x)-.47));
        cord=max(cord,hanger*smoothstep(.05,.09,q.y)*(1.-smoothstep(.32,.36,q.y)));
        tube=max(tube,endFade*beam);
        aura=max(aura,endFade*exp(-abs(q.y)*9.));
        housing=max(housing,endFade*(1.-smoothstep(.028,.052+aa,abs(q.y-.054))));
      }
      float curtain=smoothstep(.02,.18,min(innerUV.x,1.-innerUV.x));
      // Reduce direct light behind the more closed curtain variants.
      curtain*=smoothstep(.042+.072*floor(vMapUv.y*4.),.16+.084*floor(vMapUv.y*4.),min(innerUV.x,1.-innerUV.x));
      float lit=evening*warmth;
      float gradient=1.09-.45*innerUV.y;
      vec3 back=vec3(.84,.67,.42)*gradient*brightness*(1.-(.68*housing+.49*cord)*curtain);
      totalEmissiveRadiance+=lit*(back+curtain*(tube*vec3(6.,6.5,6.6)+aura*vec3(.66,.68,.59)));
    `);
    if(material.name==='Mat_SeniorDoorGlass'){
      shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',`
        #include <emissivemap_fragment>
        vec3 ray15=normalize(glassPoint-cameraPosition);
        float across=glassPoint.z+ray15.z*1.8;
        float bar=abs(fract(across*.43)-.5);
        float hall=(.23+.77*smoothstep(.024,.14,bar))*(.47+.53*smoothstep(2.1,4.2,glassPoint.y));
        totalEmissiveRadiance+=evening*vec3(.29,.20,.105)*hall;
      `);
    }
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 N=normalize(inverseTransformDirection(normal,viewMatrix));
      vec3 V=normalize(cameraPosition-glassPoint);
      // Reconstruct cylindrical/elliptical normals across export segments.
      bool crown=${mainGreen?'true':'false'} && glassPoint.y>=21.2
        && abs(N.y)<.5 && abs(length(glassPoint.xz-vec2(102.6125,-40.95))-10.65)<.18;
      float crownAng=0., crownColAO=1.;
      if(crown){
        crownAng=atan(glassPoint.z+40.95,glassPoint.x-102.6125);
        float bayF=fract(crownAng/(6.2831853/16.));
        // Subtle recessed shadow right beside the 16 white vertical columns
        crownColAO=mix(.78,1.,smoothstep(0.,.065,min(bayF,1.-bayF)));
        // Segmented architectural glass panes (2 sub-panes per bay = 32 facets)
        float paneStep=6.2831853/32.;
        float paneCenter=(floor(crownAng/paneStep)+.5)*paneStep;
        vec3 cylN=normalize(vec3(glassPoint.x-102.6125,0.,glassPoint.z+40.95));
        vec3 facetN=normalize(vec3(cos(paneCenter),0.,sin(paneCenter)));
        N=normalize(mix(cylN,facetN,.68));
      }
      vec2 ebRel=glassPoint.xz-vec2(113.5,-40.95);
      bool semiBay=${southGlass?'true':'false'} && glassPoint.y>=4.0 && glassPoint.y<=7.7
        && abs(N.y)<.5 && glassPoint.x>113.42 && abs(length(ebRel/vec2(2.414,7.554))-1.)<.12;
      if(semiBay) N=normalize(vec3(ebRel.x/(2.414*2.414),0.,ebRel.y/(7.554*7.554)));
      bool audBand=${artGreen?'true':'false'} && glassPoint.y>=2.85 && glassPoint.y<=6.1
        && abs(N.y)<.5 && abs(length(glassPoint.xz-vec2(85.,-145.))-11.26)<.22;
      if(audBand) N=normalize(vec3(glassPoint.x-85.,0.,glassPoint.z+145.));
      const bool coated=${green?'true':'false'};
      // Subtle tempered-glass roller wave + per-pane installation micro-tilt on Main Building glass.
      float glassWave=0., paneTone=1.;
      if(coated && abs(N.y)<.6){
        float hCoord;
        if(crown) hCoord=crownAng*10.65;
        else if(semiBay) hCoord=atan(ebRel.y/7.554,ebRel.x/2.414)*5.2;
        else if(audBand) hCoord=atan(glassPoint.z+145.,glassPoint.x-85.)*11.26;
        else hCoord=(abs(N.x)>.5 ? glassPoint.z : glassPoint.x);
        float w1=sin(hCoord*2.15+glassPoint.y*.75)*.55+sin(hCoord*4.6-glassPoint.y*1.45)*.30;
        float w2=cos(glassPoint.y*2.35+hCoord*.95)*.55+cos(glassPoint.y*5.1+hCoord*1.7)*.30;
        glassWave=w1;
        vec3 Tg=normalize(cross(vec3(0.,1.,0.),N+vec3(1e-5,0.,0.)));
        vec3 Bg=normalize(cross(N,Tg));
        float warp=(crown || semiBay || audBand) ? .0055 : .0085;
        vec2 tilt=vec2(0.);
        if(${mainGreen?'true':'false'}){
          vec2 paneId=crown
            ? vec2(floor(crownAng/(6.2831853/32.)), step(23.25,glassPoint.y))
            : semiBay
              ? vec2(floor(atan(ebRel.y/7.554,ebRel.x/2.414)/.35), step(3.9,glassPoint.y))
              : vec2(floor(hCoord/1.72), floor((glassPoint.y-.35)/2.20));
          float rx=gHash21(paneId+vec2(3.7,11.3))-.5;
          float ry=gHash21(paneId+vec2(29.1,5.9))-.5;
          tilt=vec2(rx,ry)*(crown ? vec2(.036,.024) : vec2(.030,.022));
          paneTone=.93+.14*gHash21(paneId+vec2(71.4,19.2));
        }
        N=normalize(N + Tg*(w1*warp+tilt.x) + Bg*(w2*warp*.75+tilt.y));
      }
      // Each pane of the library fanlight reflects a slightly different part of the courtyard.
      if(${library?'true':'false'}){
        vec2 pane=vec2(floor((glassPoint.x+116.735)/.848),step(7.39,glassPoint.y)+step(9.85,glassPoint.y)+step(11.81,glassPoint.y));
        vec2 tilt=vec2(gHash21(pane+3.5),gHash21(pane+17.2))-.5;
        N=normalize(N+vec3(tilt*.026,0.));
      }
      vec3 R=reflect(-V,N);
      vec3 probe;
      float row;
      float influence=0.;
      float radius=54.;
      if(${dormDoor?'true':'false'}){
        probe=glassPoint;
        row=7.;
        influence=.87*smoothstep(.45,.92,abs(N.x));
      }else if(${guardGlass?'true':'false'}){
        probe=glassPoint;
        row=0.;
        influence=.92*smoothstep(.25,.85,abs(N.x)+abs(N.z));
      }else if(glassPoint.x < -73. && glassPoint.x > -175. && glassPoint.z < -114. && glassPoint.z > -134.){
        row=6.;
        probe=vec3(-126.5,3.2,-121.);
        influence=.79*smoothstep(.4,.93,abs(N.z));
        radius=18.;
      }else if(glassPoint.x < -182. && glassPoint.z > -24.){
        row=7.;
        probe=vec3(-197.,3.2,-17.);
        influence=.84*smoothstep(.4,.93,N.z);
        radius=22.;
      }else if(glassPoint.x>84. && glassPoint.x<117. && glassPoint.z>-100.){
        bool plaza=N.x<0.;
        probe=crown ? vec3(glassPoint.x,14.5,glassPoint.z) : (plaza?vec3(82.,7.,-39.):vec3(119.,7.,-37.));
        row=plaza?0.:1.;
        influence=coated?1.:max(.48,smoothstep(.34,.91,abs(N.x)));
        radius=crown?68.:(plaza?44.:73.);
      }else if(glassPoint.x>68. && glassPoint.x<116. && glassPoint.z<=-100.){
        bool field=glassPoint.x>108. && N.x>.4;
        probe=field?vec3(117.,7.,-121.):vec3(92.,6.,-122.);
        row=field?5.:4.;
        influence=1.;
        radius=field?63.:45.;
      }else if(glassPoint.x < -153. && glassPoint.x > -177. && glassPoint.z < -17. && glassPoint.z > -70.) {
        probe=vec3(-156.,7.,-39.);row=2.;
        influence=smoothstep(.4,.93,N.x);
      }else{
        probe=vec3(-85.,7.,-80.);row=3.;
        if(glassPoint.x < -78. && glassPoint.x > -150. && glassPoint.z < -74. && glassPoint.z > -91.)
          influence=smoothstep(.4,.93,N.z);
      }
      if(coated && influence<.01){
        // Away from a dedicated capture, retain sky and distant tree reflections.
        probe=glassPoint;
        row=0.;
        influence=.65;
      }
      if(influence>0.){
        vec3 d=glassPoint-probe;
        float r=max(radius,length(d)+15.);
        float proj=dot(d,R);
        vec3 ray=normalize(d+R*(sqrt(proj*proj+r*r-dot(d,d))-proj));
        vec2 uv=vec2((mod(row,2.)+clamp(.5+atan(ray.x,-ray.z)/6.2831853,.002,.998))*.5,
                     (floor(row*.5)+clamp(.5-asin(clamp(ray.y,-1.,1.))/3.14159265,.006,.994))/4.);
        float NdotV=clamp(dot(N,V),0.,1.);
        float fresnel=pow(1.-NdotV,3.);
        float fresnel5=pow(1.-NdotV,5.);
        vec3 envRaw=texture2D(siteReflection,uv).rgb;
        float sun=pow(1.-evening,2.);
        float dusk=4.*evening*(1.-evening);
        vec3 reflected=envRaw*mix(vec3(.04,.074,.13),vec3(.85,.98,1.08),sun);
        float blend=influence*(.29+.47*fresnel)*(.55+.45*sun);
        if(${guardGlass?'true':'false'}){
          // Photorealistic recessed guardhouse window glass: shaded neutral interior with parallax depth
          // + crisp Fresnel sky/cloud/campus reflection + subtle sun specular & warm evening lamp glow.
          vec3 inRayG=normalize(glassPoint-cameraPosition);
          float hPosG=glassPoint.z+inRayG.z*1.6;
          float vPosG=glassPoint.y+inRayG.y*1.4;
          float backWall=smoothstep(1.15,2.45,vPosG);
          float sideShade=.78+.22*smoothstep(.1,.45,abs(fract(hPosG*.45)-.5));
          vec3 guardInterior=mix(vec3(.014,.016,.017),vec3(.036,.038,.036),backWall*sideShade);
          float ceilLamp=smoothstep(1.85,2.48,vPosG)*smoothstep(.15,.48,sideShade);
          guardInterior+=mix(vec3(.010,.011,.012),vec3(.34,.25,.14),evening)*ceilLamp;
          float skyElevG=clamp(R.y,0.,1.);
          vec3 skyG=mix(vec3(.76,.85,.94),vec3(.24,.48,.78),pow(skyElevG,.55));
          skyG=mix(skyG,vec3(.56,.60,.65),uOvercast*.75)*mix(vec3(.05,.08,.14),vec3(1.),sun);
          vec3 envG=mix(envRaw*mix(vec3(.05,.08,.14),vec3(.88,.96,1.02),sun),skyG,smoothstep(-.04,.22,R.y)*.68);
          vec3 sunUG=normalize(uSunDir);
          float specG=pow(max(0.,dot(N,normalize(V+sunUG))),140.)*.45*sun*(1.-uOvercast*.85);
          float reflW=clamp(.09+.52*fresnel5+.18*fresnel,0.,.68)*(.45+.55*sun);
          reflected=mix(guardInterior,envG,reflW)+vec3(1.,.98,.94)*specG;
          blend=influence*.90;
        }else if(${doorGlass?'true':'false'}){
          // Photorealistic tempered entrance door glass: softly-lit shaded vestibule interior
          // (neither pitch-black nor bright) with subtle parallax inner wall/frame depth + Fresnel reflection.
          vec3 inRayD=normalize(glassPoint-cameraPosition);
          float hPos=(abs(N.x)>.5 ? glassPoint.z+inRayD.z*1.85 : glassPoint.x+inRayD.x*1.85);
          float vPos=glassPoint.y+inRayD.y*1.65;
          float innerMull=smoothstep(.04,.16,abs(fract(hPos*.52)-.5));
          float floorGrad=smoothstep(.35,2.7,vPos);
          vec3 vestInterior=mix(vec3(.022,.026,.028),vec3(.044,.050,.054),floorGrad*(.45+.55*innerMull));
          // Very subtle indoor lobby ambient in linear space (sRGB ~0.19-0.26, shaded but not pitch black)
          float ceilingGlow=smoothstep(1.9,3.4,vPos)*smoothstep(.15,.45,innerMull);
          vestInterior+=mix(vec3(.014,.016,.018),vec3(.22,.17,.11),evening)*ceilingGlow;
          float doorReflW=clamp(.07+.42*fresnel5+.14*fresnel,0.,.56)*(.50+.50*sun);
          vec3 skyReflDoor=mix(envRaw,vec3(dot(envRaw,vec3(.2126,.7152,.0722))),.25)*mix(vec3(.06,.10,.16),vec3(.88,.96,1.02),sun);
          reflected=mix(vestInterior,skyReflDoor,doorReflW);
          blend=influence*.86;
        }else if(${entry?'true':'false'})blend*=.46+.4*fresnel;
        if(coated){
          // Expand bright sky/cloud dynamic range from LDR atlas for realistic mirror brilliance.
          float rawLum=dot(envRaw,vec3(.2126,.7152,.0722));
          float skyMask=smoothstep(-.03,.18,ray.y);
          float hdrBoost=1.+skyMask*(.42*smoothstep(.18,.64,rawLum)+.58*smoothstep(.45,.88,rawLum));
          vec3 envHdr=envRaw*hdrBoost*mix(vec3(.045,.082,.14),vec3(.90,1.0,1.06),sun);
          float envLum=dot(envHdr,vec3(.2126,.7152,.0722));
          // Keep natural sky/cloud/tree hue while letting the green coating unify the reflection.
          vec3 envRefl=mix(vec3(envLum),envHdr,${mainGreen?'.37':'.11'});
          vec3 warmSky=vec3(.68,.33,.13)*smoothstep(-.08,.48,ray.y);
          // Subtle architectural interior depth & horizontal floor-slab spandrel bands.
          float storyF=fract((glassPoint.y-.35)/3.82);
          float spandrel=1.-smoothstep(.04,.22,storyF);
          if(crown) spandrel=max(spandrel,1.-smoothstep(21.45,22.25,glassPoint.y));
          float vision=1.-spandrel*.62;
          // Parallax interior shadow behind vision panes.
          vec3 inRay=normalize(glassPoint-cameraPosition);
          float inX=(abs(N.x)>.5 ? glassPoint.z+inRay.z*2.2 : glassPoint.x+inRay.x*2.2);
          float bayShade=.78+.22*smoothstep(.08,.35,abs(fract(inX*.24)-.5));
          // Physical sun-dir specular highlight.
          vec3 sunU=normalize(uSunDir);
          vec3 H=normalize(V+sunU);
          float sunSpec=pow(max(0.,dot(N,H)),180.)*.50+pow(max(0.,dot(N,H)),40.)*.07;
          if(${mainGreen?'true':'false'}){
            // Grade 1 Teaching Building (physically grounded emerald architectural glass).
            float sBoost=${southGlass?'1.02':'1.'};
            float clearDay=sun*(1.-uOvercast*.85);
            // Analytic dynamic sky + drifting clouds matching scene sun & weather
            float skyElev=clamp(R.y,0.,1.);
            vec3 skyZenith=mix(vec3(.22,.46,.78),vec3(.38,.42,.48),uOvercast);
            vec3 skyHorizon=mix(vec3(.78,.88,.97),vec3(.60,.64,.69),uOvercast);
            vec3 liveSky=mix(skyHorizon,skyZenith,pow(skyElev,.52));
            // Sun-side atmospheric glow vs. deeper anti-solar sky
            float sunAlign=max(0.,dot(R,sunU));
            liveSky+=vec3(.42,.40,.34)*pow(sunAlign,3.5)*(1.-uOvercast*.85)*.50;
            // Soft sunlit clouds reflected in the upper hemisphere
            vec2 cloudUV=R.xz/(max(R.y,.08)+.16)*1.15+vec2(uTime*.004,uTime*.002);
            float cl=smoothstep(.40,.74,gCloudFbm(cloudUV))*smoothstep(.01,.22,R.y);
            vec3 cloudCol=mix(vec3(1.02,1.04,1.08),vec3(.66,.69,.73),uOvercast);
            liveSky=mix(liveSky,cloudCol,cl*(.64-.20*uOvercast));
            liveSky=liveSky*mix(vec3(.04,.065,.11),vec3(1.),sun)+dusk*warmSky*.85;
            // Blend campus atlas (trees/ground/plaza) below horizon with crisp dynamic sky above
            float upperSky=smoothstep(-.05,.18,R.y);
            vec3 combinedEnv=mix(envHdr,mix(envHdr,liveSky,.78),upperSky);
            // Architectural overhang cornice shadow & soffit reflection occlusion
            float soffitAO=1., eaveSunLit=1., soffitHit=0.;
            if(crown){
              float distTop=max(0.,25.80-glassPoint.y);
              soffitAO=mix(.34,1.,smoothstep(0.,.74,distTop))*crownColAO;
              float sunHoriz=max(.24,length(sunU.xz));
              float eaveDrop=clamp(.67*max(0.,sunU.y)/sunHoriz,.38,1.38);
              eaveSunLit=mix(smoothstep(eaveDrop-.14,eaveDrop+.10,distTop),1.,uOvercast*.75);
              float rOut=max(.06,dot(R.xz,N.xz));
              soffitHit=smoothstep(distTop/.72-.16,distTop/.72+.12,max(0.,R.y)/rOut);
            }else if(!semiBay){
              // Subtle recessed lintel occlusion under 5F parapet (y~20.1) & 2F transom (y~8.35)
              float d5=abs(20.18-glassPoint.y);
              float d2=abs(8.38-glassPoint.y);
              float nearTop=step(glassPoint.y,20.22)*(1.-smoothstep(0.,.42,d5))
                           +step(glassPoint.y,8.42)*(1.-smoothstep(0.,.36,d2));
              soffitAO=1.-clamp(nearTop,0.,1.)*.36;
            }
            // Reflections aiming upward into the rotunda overhang see the shaded soffit, not open sky
            vec3 soffitCol=vec3(.11,.14,.16)*(.12+.88*sun);
            combinedEnv=mix(combinedEnv,soffitCol,soffitHit*.90);
            // Preserve V149 emerald-teal architectural glass with crisp dielectric Fresnel sky reflections
            float envL=dot(combinedEnv,vec3(.2126,.7152,.0722));
            vec3 envBalanced=mix(vec3(envL),combinedEnv,.62);
            float R0=${southGlass?'.30':'.28'};
            float reflWeight=R0+(1.-R0)*(.48*fresnel+.46*fresnel5);
            // Normal incidence carries the emerald coating tint; grazing Fresnel shifts toward crisp natural sky
            vec3 coatTint=mix(
              vec3(.155,.595,.465)*sBoost,
              vec3(.68,.86,.90),
              .46*fresnel+.44*fresnel5
            );
            // Sunlit vs shaded directional body depth
            float NdotL=max(0.,dot(N,sunU));
            float dirShade=.62+.38*NdotL*eaveSunLit*(1.-uOvercast*.6);
            vec3 bodyColor=vec3(.0110,.0561,.0704)*(${southGlass?'1.224':'1.'})*vision*bayShade*dirShade;
            vec3 interior=bodyColor*(.08+.92*sun)*soffitAO;
            vec3 skyRefl=coatTint*envBalanced*(.88+.07*glassWave)*paneTone*mix(.48,1.,soffitAO);
            // Crisp physical sun specular glint only where sun actually reflects (no fake plastic band)
            float crispSun=(pow(max(0.,dot(N,H)),360.)*1.35+pow(max(0.,dot(N,H)),72.)*.10)
              *clearDay*eaveSunLit*(1.-soffitHit);
            reflected=mix(interior,skyRefl,reflWeight)+vec3(.90,.98,1.)*crispSun;
            blend=influence*clamp(.86+.09*fresnel,0.,1.);
          }else{
            // Art Building (V147 user-tuned reflective coated glass).
            float R0=.21;
            float reflWeight=R0+(1.-R0)*(.52*fresnel+.36*fresnel5);
            vec3 coatTint=mix(vec3(.44,.82,.75),vec3(.74,.94,.89),.62*fresnel+.22*fresnel5);
            vec3 bodyColor=vec3(.008,.029,.024)*vision*bayShade;
            vec3 interior=bodyColor*(.08+.92*sun);
            vec3 skyRefl=coatTint*(envRefl+dusk*warmSky)*(.74+.04*glassWave);
            float glint=audBand ? pow(max(0.,dot(normalize(R.xz+vec2(1e-5)),normalize(vec2(-1.,.08)))),180.)*smoothstep(-.04,.2,R.y)*.38 : 0.;
            reflected=mix(interior,skyRefl,reflWeight)
              +vec3(.76,.95,.92)*sun*(glint+sunSpec*(audBand?.80:.32));
            blend=influence*clamp(.60+.09*fresnel,0.,1.);
          }
        }
        if(${library?'true':'false'}){
          float upper=smoothstep(7.8,13.2,glassPoint.y);
          vec3 sky=mix(vec3(.61,.77,.92),vec3(.14,.36,.65),smoothstep(.03,.80,R.y));
          sky=mix(sky,vec3(.48,.54,.60),uOvercast);
          vec3 view=mix(envRaw,sky,.36*smoothstep(.01,.40,R.y));
          vec3 coat=mix(vec3(.16,.34,.61),vec3(.24,.53,.84),upper);
          reflected=view*coat*(.065+.935*sun)*(.56+.33*upper+.55*fresnel);
          blend=.59+.25*fresnel;
        }
        outgoingLight=mix(outgoingLight,reflected,blend);
      }
      #include <opaque_fragment>
    `);
  };
}

export function softDisk() {
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=128;
  const ctx=canvas.getContext('2d'), g=ctx.createRadialGradient(64,64,0,64,64,64);
  for(let i=0;i<=16;i++){
    const r=i/16;
    const a=r>=1?0:Math.exp(-6.5*r*r)*Math.pow(1-r,2);
    g.addColorStop(r,'rgba(255,255,255,'+a.toFixed(5)+')');
  }
  ctx.fillStyle=g;
  ctx.fillRect(0,0,128,128);
  return new T.CanvasTexture(canvas);
}

// The sky panorama has a mirrored lower hemisphere. Approximate the gate's
// pavement and shaded tree line for the reflection on stainless steel only.
function gateReflection(source) {
  const canvas=document.createElement('canvas');
  canvas.width=512;
  canvas.height=256;
  const ctx=canvas.getContext('2d');
  ctx.drawImage(source.image,0,0,512,256);
  const ground=ctx.createLinearGradient(0,109,0,256);
  for(const [t,c] of [[0,'#3e483600'],[.08,'#454937'],[.13,'#272a24'],
    [.16,'#817e73'],[.27,'#c8c4bc'],[1,'#8e8c87']]) ground.addColorStop(t,c);
  ctx.fillStyle=ground;
  ctx.fillRect(0,109,512,147);
  const env=new T.CanvasTexture(canvas);
  env.mapping=source.mapping;
  env.colorSpace=T.SRGBColorSpace;
  return env;
}

// High-contrast outdoor reflection map for the central plaza bronze sails,
// brushed stainless gulls, and polished black granite pedestal: bright sky +
// crisp dark treeline horizon + warm sunlit plaza bounce below.
function plazaReflection(source) {
  const canvas=document.createElement('canvas');
  canvas.width=512;
  canvas.height=256;
  const ctx=canvas.getContext('2d');
  ctx.drawImage(source.image,0,0,512,256);
  // Subtle sunlit sky brilliance boost in the upper hemisphere
  ctx.globalCompositeOperation='screen';
  const skyBoost=ctx.createLinearGradient(0,0,0,120);
  skyBoost.addColorStop(0,'rgba(72,115,175,0.22)');
  skyBoost.addColorStop(.55,'rgba(165,195,220,0.18)');
  skyBoost.addColorStop(1,'rgba(220,215,200,0.08)');
  ctx.fillStyle=skyBoost;
  ctx.fillRect(0,0,512,120);
  // Crisp sun hotspot for realistic metallic specular glints
  const sunGlow=ctx.createRadialGradient(148,58,2,148,58,54);
  sunGlow.addColorStop(0,'rgba(255,250,235,0.85)');
  sunGlow.addColorStop(.3,'rgba(255,244,218,0.34)');
  sunGlow.addColorStop(1,'rgba(255,240,210,0)');
  ctx.fillStyle=sunGlow;
  ctx.fillRect(90,0,120,120);
  // Horizon treeline & campus silhouette + warm plaza stone / fountain lower bounce
  ctx.globalCompositeOperation='source-over';
  const ground=ctx.createLinearGradient(0,112,0,256);
  for(const [t,c] of [
    [0,'#222b1e00'],[.07,'#263222'],[.13,'#1a2018'],
    [.19,'#5f5a51'],[.34,'#9d968b'],[.65,'#6a665f'],[1,'#3a3835']
  ]) ground.addColorStop(t,c);
  ctx.fillStyle=ground;
  ctx.fillRect(0,112,512,144);
  const env=new T.CanvasTexture(canvas);
  env.mapping=source.mapping;
  env.colorSpace=T.SRGBColorSpace;
  return env;
}

const SCULPTURE_NOISE_GLSL=`
float sHash3(vec3 p){
  p=fract(p*.1031);
  p+=dot(p,p.yzx+33.33);
  return fract((p.x+p.y)*p.z);
}
float sNoise3(vec3 p){
  vec3 i=floor(p), f=fract(p);
  f=f*f*(3.-2.*f);
  float n000=sHash3(i+vec3(0.,0.,0.)), n100=sHash3(i+vec3(1.,0.,0.));
  float n010=sHash3(i+vec3(0.,1.,0.)), n110=sHash3(i+vec3(1.,1.,0.));
  float n001=sHash3(i+vec3(0.,0.,1.)), n101=sHash3(i+vec3(1.,0.,1.));
  float n011=sHash3(i+vec3(0.,1.,1.)), n111=sHash3(i+vec3(1.,1.,1.));
  return mix(
    mix(mix(n000,n100,f.x),mix(n010,n110,f.x),f.y),
    mix(mix(n001,n101,f.x),mix(n011,n111,f.x),f.y),
    f.z
  );
}
float sFbm3(vec3 p){
  float v=0., a=.52;
  for(int i=0;i<3;i++){ v+=a*sNoise3(p); p=p*2.13+vec3(17.1,9.3,23.7); a*=.48; }
  return v;
}
vec3 sPerturbNormal(vec3 N, vec3 pos, float h, float scale){
  vec3 dPx=dFdx(pos), dPy=dFdy(pos);
  vec3 R1=cross(dPy,N), R2=cross(N,dPx);
  float det=dot(dPx,R1);
  if(abs(det)<1e-7) return N;
  vec3 grad=sign(det)*(dFdx(h)*R1+dFdy(h)*R2);
  return normalize(abs(det)*N-scale*grad);
}
`;

export const waterTime={value:0}, fountainOn={value:0};

export function lighting(scene,sun,dir,hemi,ambient,isMobile=false,useHDR=true) {
  let gateEnv, plazaEnv;
  const craftedMetals=[], power={value:0};
  const glow=new T.Group();
  scene.add(glow);
  const map=softDisk();
  const options={map,transparent:true,depthWrite:false,blending:T.AdditiveBlending,fog:false};
  const halo=new T.SpriteMaterial({...options,color:0xeaf2ff});
  const pool=new T.MeshBasicMaterial({...options,color:0xdbeaff,fog:true});
  const waterHaloMat=new T.SpriteMaterial({...options,color:0xffb848,opacity:0});
  const waterHalo=new T.Sprite(waterHaloMat);
  waterHalo.scale.setScalar(0.95);
  waterHalo.position.set(-177.55, 4.81, -133.90);
  const waterRoomLight=new T.PointLight(0xffa430, 0, 10.5, 1.65);
  waterRoomLight.position.set(-177.55, 4.72, -133.90);
  glow.add(waterHalo, waterRoomLight);
  const urlParams = new URLSearchParams(location.search);
  const view = urlParams.get("ground");
  const initMode=['fixture','study','tubes','spill','night','nightTrees','nightArt','nightArtClose','nightGate','nightG1','nightG3Tech','nightTechGym','nightArcade','nightLibAv','nightG1South','nightArtSouth','nightWater'].includes(view)?2:['dusk','amber','sunset','glow28'].includes(view)?1:0;

  function parseUrlMinutes(raw) {
    if (!raw) return null;
    const m = /^(\d{1,2}):(\d{2})$/.exec(raw.trim());
    if (m) {
      const h = Number(m[1]), min = Number(m[2]);
      if (h >= 0 && h <= 23 && min >= 0 && min <= 59) return h * 60 + min;
      if (h === 24 && min === 0) return 0;
    }
    const num = Number(raw);
    if (Number.isFinite(num) && num >= 0 && num < 24) return Math.round(num * 60) % 1440;
    return null;
  }

  const skyDome = createSkyDome(scene);
  const precip = createPrecipitation(scene, isMobile);

  const urlMinutes = parseUrlMinutes(urlParams.get("t"));
  const state = {
    minutes: urlMinutes ?? (initMode === 2 ? 1230 : initMode === 1 ? 1150 : 750), // 20:30 / 19:10 / 12:30
    weather: 'clear', // 'clear' | 'overcast' | 'precip'
    playing: false,
  };

  let globe, lane, arcade, waterBulb, updateUplights;
  let currentAtmo = evaluateAtmosphere(state.minutes, 'summer', state.weather);

  const TIME_PHASE_ICONS = {
    day: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2.5M12 19.5V22M4.93 4.93l1.77 1.77M17.3 17.3l1.77 1.77M2 12h2.5M19.5 12H22M6.7 17.3l-1.77 1.77M19.07 4.93l-1.77 1.77"/></svg>',
    golden: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v2.5M4.93 7.93l1.77 1.77M19.07 7.93l-1.77 1.77M2 16h20"/><path d="M7 16a5 5 0 0 1 10 0"/><path d="M5 20h14"/></svg>',
    night: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.3 14.4A8.5 8.5 0 1 1 9.6 3.7a6.6 6.6 0 0 0 10.7 10.7Z"/></svg>',
  };

  function timePhase() {
    if (currentAtmo.sinElev < -0.02) return 'night';
    if (currentAtmo.goldenSmooth > 0.35) return 'golden';
    return 'day';
  }

  let lastPanelState;
  let lastIconPhase;
  function syncUI() {
    const phase = timePhase();
    const key = [Math.round(state.minutes), phase].join('/');
    if (key === lastPanelState) return;
    lastPanelState = key;
    const timeStr = formatMinutes(state.minutes);
    const periodStr = getPeriodLabel(state.minutes, 'summer');
    const triggerBtnEl = document.getElementById('env-toggle');
    if (triggerBtnEl) triggerBtnEl.dataset.timePhase = phase;
    const panelEl = document.getElementById('env-panel');
    if (panelEl) panelEl.dataset.timePhase = phase;
    if (phase !== lastIconPhase) {
      lastIconPhase = phase;
      const svg = TIME_PHASE_ICONS[phase];
      const triggerIcon = document.getElementById('env-trigger-icon');
      if (triggerIcon) triggerIcon.innerHTML = svg;
      const panelIcon = document.getElementById('env-panel-icon');
      if (panelIcon) panelIcon.innerHTML = svg;
    }
    const triggerText = document.getElementById('env-trigger-text');
    if (triggerText) triggerText.textContent = timeStr;
    const clockEl = document.getElementById('env-clock');
    if (clockEl) clockEl.textContent = timeStr;
    const tagEl = document.getElementById('env-period-tag');
    if (tagEl) tagEl.textContent = periodStr;
    const slider = document.getElementById('env-time-slider');
    if (slider && document.activeElement !== slider) {
      slider.value = String(Math.round(state.minutes));
    }
  }

  function applyState() {
    currentAtmo = evaluateAtmosphere(state.minutes, 'summer', state.weather);
    const a = currentAtmo;

    envUniforms.uSunDir.value.copy(a.trueSun);
    envUniforms.uSunElev.value = a.sinElev;
    envUniforms.uSnow.value = a.snow;
    fountainOn.value = Number(state.minutes >= 360 && state.minutes < 1080 && a.snow < .5);
    envUniforms.uWet.value = a.wet;
    envUniforms.uOvercast.value = a.cloudiness;
    envUniforms.uEvening.value = a.lampPower;

    sun.color.copy(a.sunColor);
    sun.intensity = a.sunIntensity;
    computeShadowLightDir(a.trueSun, dir);

    hemi.color.copy(a.hemiSky);
    hemi.groundColor.copy(a.hemiGround);
    hemi.intensity = a.hemiIntensity * .83;
    ambient.intensity = a.ambientIntensity * .72;
    scene.environmentIntensity = a.envIntensity;
    scene.fog.color.copy(a.fogColor);
    scene.fog.density = Math.hypot(a.fogDensity, .00125);
    scene.background = a.fogColor;

    const metalDayScale = T.MathUtils.lerp(0.10, 1.0, a.dayFactor) * (1 - a.cloudiness * 0.35);
    const basinDayScale = T.MathUtils.lerp(0.18, 1.0, a.dayFactor) * (1 - a.cloudiness * 0.28);
    for(const material of craftedMetals){
      const steel=material.name.startsWith('Gate88') || material.name==='Gate121Satin';
      const isSculptBronze=material.name==='SailBronze19';
      const isSculptGull=material.name==='SailGulls19';
      const isSculptGranite=material.name==='SailStone29' || material.name==='SailTyre29';
      const isFountainBasin=material.name==='Mat_Plaza_basin26';
      const isYunPaint=/^Mat_YunPaint31_(Red|Yellow|Blue)$/.test(material.name);
      const isYunGold=material.name==='Mat_YunGold31';
      const isYun=isYunPaint || isYunGold;
      const isLifeGold=material.name==='Mat_Life242_Gold';
      const isLifePaint=/^Mat_Life242_(Red|Yellow|Blue)$/.test(material.name);
      const isSculpt=isLifeGold || isLifePaint || isSculptBronze || isSculptGull || isSculptGranite || isFountainBasin || isYun;
      const probe=(isSculpt ? plazaEnv : steel ? gateEnv : null) ?? scene.environment;
      if (probe !== material.envMap) {
        material.envMap=probe;
        material.needsUpdate=true;
      }
      const isWaterTank=material.name==='Mat_WaterTank139';
      const isWaterTray=material.name==='Mat_WaterTray139';
      const isFaucetMetal=material.name==='Mat_FaucetMetal139';
      const isValveRed=material.name==='Mat_ValveRed139';
      const brass=/Gold_Text|GateInlay/.test(material.name);
      const baseIntensity=isLifeGold?1.95:isLifePaint?1.10:isSculptGull?1.70:isYunGold?1.65:isSculptBronze?1.90:isSculptGranite?(material.name==='SailTyre29' ? 1.68 : 1.53):isYunPaint?1.04:isFountainBasin?1.05:steel?1.46:isWaterTank?0.74:isFaucetMetal?0.86:isWaterTray?0.58:isValveRed?0.42:brass?1.15:1.05;
      material.envMapIntensity=baseIntensity*(isFountainBasin ? basinDayScale : metalDayScale);
    }

    const lit = a.lampPower;
    glow.visible = lit > 0.02;
    halo.opacity = lit * 0.22;
    pool.opacity = lit * 0.21;
    power.value = lit;
    if(arcade) arcade.emissive.set(0xf4f8ff).multiplyScalar(0.74 + lit * 2.1);
    if(globe) globe.emissive.set(0xf2f7ff).multiplyScalar(0.25 + lit * 6.0);
    if(lane) lane.emissive.set(0xedf4ff).multiplyScalar(lit * 4.5);
    if(waterBulb) waterBulb.emissive.set(0xffb440).multiplyScalar(0.08 + lit * 8.5);
    waterRoomLight.intensity = lit * 4.5;
    waterHaloMat.opacity = lit * 0.52;
    if(updateUplights) updateUplights(lit);
    syncUI();
  }

  // Bind Environment Panel UI
  const panel = document.getElementById('env-panel');
  const triggerBtn = document.getElementById('env-toggle');
  if (triggerBtn && panel) {
    triggerBtn.addEventListener('click', () => {
      const open = panel.hidden;
      panel.hidden = !open;
      triggerBtn.setAttribute('aria-expanded', String(open));
      triggerBtn.setAttribute('aria-pressed', String(open));
    });
  }
  const timeSlider = document.getElementById('env-time-slider');
  if (timeSlider) {
    timeSlider.addEventListener('input', () => {
      state.minutes = Number(timeSlider.value);
      applyState();
    });
  }
  const playBtn = document.getElementById('env-play');
  if (playBtn) {
    playBtn.addEventListener('click', () => {
      state.playing = !state.playing;
      syncUI();
    });
  }
  document.querySelectorAll('[data-time-preset]').forEach(btn => {
    btn.addEventListener('click', () => {
      state.minutes = Number(btn.dataset.minutes);
      state.playing = false;
      applyState();
    });
  });
  document.querySelectorAll('[data-weather]').forEach(btn => {
    btn.addEventListener('click', () => {
      state.weather = btn.dataset.weather;
      applyState();
    });
  });

  // Three automatically convolves the linear panorama into roughness-dependent PMREM levels.
  // Keep the photographic dome independent so its weather animation never rebakes the probe.
  const base = ASSET_BASE;
  if (useHDR) new RGBELoader().load(`${base}campus-sky.hdr`, hdr => {
    hdr.mapping = T.EquirectangularReflectionMapping;
    scene.environment = hdr;
    applyState();
  }, undefined, () => console.warn('HDR sky unavailable, using photographic probe'));
  new T.TextureLoader().load(`${base}sky.jpg`,tex=>{
    tex.mapping=T.EquirectangularReflectionMapping;
    tex.colorSpace=T.SRGBColorSpace;
    tex.wrapS=T.RepeatWrapping;
    scene.environment ??= tex;
    skyDome.setTexture(tex);
    gateEnv=gateReflection(tex);
    plazaEnv=plazaReflection(tex);

    applyState();
  });
  applyState();

  const setup = campus=>{
    if (!isMobile) installContact(campus,power);
    const lamps=[];
    const atlas=new T.TextureLoader().load(`${base}glass17.webp`);
    atlas.colorSpace=T.SRGBColorSpace;
    atlas.flipY=false;
    atlas.wrapS=T.RepeatWrapping;
    campus.traverse(({geometry,material})=>{
      if(/^Mat_(Gold_Text|GateInlay23|WaterBrushed28|WaterTank139|WaterTray139|FaucetMetal139|ValveRed139|Chrome28|PhoneEnamel28|Life242_(Red|Yellow|Blue|Gold)|YunGold31|YunPaint31_(Red|Yellow|Blue))$/.test(material?.name)
        && !craftedMetals.includes(material)) craftedMetals.push(material);
      if(/^Mat_YunPaint31_(Red|Yellow|Blue)$/.test(material?.name)){
        material.envMap=plazaEnv ?? scene.environment;
        // Preserve individual V280 paint and clearcoat settings from the GLB.
        material.envMapIntensity=1.04;
        material.customProgramCacheKey=()=> 'yunPaint280';
        material.onBeforeCompile=shader=>{
          shader.vertexShader=`
            varying vec3 yWorldPos;
            varying vec3 yWorldNorm;
          `+shader.vertexShader.replace('#include <begin_vertex>',`
            #include <begin_vertex>
            yWorldPos=(modelMatrix*vec4(position,1.)).xyz;
            yWorldNorm=normalize(mat3(modelMatrix)*objectNormal);
          `);
          shader.fragmentShader=`
            varying vec3 yWorldPos;
            varying vec3 yWorldNorm;
            ${SCULPTURE_NOISE_GLSL}
          `+shader.fragmentShader
          .replace('#include <color_fragment>',`
            #include <color_fragment>
            vec3 yp=yWorldPos;
            vec3 yn=normalize(yWorldNorm);
            float weather=sFbm3(yp*1.15+vec3(2.1,0.7,4.3));
            float baseAo=0.87+0.13*smoothstep(1.00,1.38,yp.y);
            float upSun=0.96+0.06*smoothstep(-0.2,0.85,yn.y);
            float tonal=0.97+0.05*smoothstep(0.25,0.78,weather);
            diffuseColor.rgb*=baseAo*upSun*tonal;
          `)
          .replace('#include <roughnessmap_fragment>',`
            #include <roughnessmap_fragment>
            float rW=sFbm3(yWorldPos*1.25+vec3(5.2,1.9,3.1));
            float rBase=1.-smoothstep(1.00,1.32,yWorldPos.y);
            roughnessFactor=clamp(roughnessFactor+0.035*(rW-0.5)+0.025*rBase,0.29,0.42);
          `)
          .replace('#include <normal_fragment_maps>',`
            #include <normal_fragment_maps>
            float yFade=1.-smoothstep(2.0,14.,distance(cameraPosition,yWorldPos));
            if(yFade>.01){
              float sheet=sNoise3(yWorldPos*1.8)*0.75+sNoise3(yWorldPos*5.0)*0.25;
              normal=sPerturbNormal(normal,-vViewPosition,sheet,0.0010*yFade);
            }
          `);
        };
      }
      if(material?.name==='Mat_YunGold31'){
        material.envMap=plazaEnv ?? scene.environment;
        material.envMapIntensity=1.65;
        material.customProgramCacheKey=()=> 'yunGold280';
        material.onBeforeCompile=shader=>{
          shader.vertexShader=`
            varying vec3 ygWorldPos;
            varying vec3 ygWorldNorm;
          `+shader.vertexShader.replace('#include <begin_vertex>',`
            #include <begin_vertex>
            ygWorldPos=(modelMatrix*vec4(position,1.)).xyz;
            ygWorldNorm=normalize(mat3(modelMatrix)*objectNormal);
          `);
          shader.fragmentShader=`
            varying vec3 ygWorldPos;
            varying vec3 ygWorldNorm;
            ${SCULPTURE_NOISE_GLSL}
          `+shader.fragmentShader
          .replace('#include <color_fragment>',`
            #include <color_fragment>
            float gPat=sFbm3(ygWorldPos*3.6+vec3(1.1,2.7,0.5));
            float gUp=smoothstep(-0.3,0.8,normalize(ygWorldNorm).y);
            diffuseColor.rgb*=mix(0.86,1.07,clamp(gPat*0.6+gUp*0.4,0.,1.));
          `)
          .replace('#include <roughnessmap_fragment>',`
            #include <roughnessmap_fragment>
            float gr=sNoise3(ygWorldPos*7.0);
            roughnessFactor=clamp(roughnessFactor+0.04*(gr-0.5),0.23,0.30);
          `);
        };
      }
      if(/^(Gate88(Steel|Edge)|Gate121Satin)$/.test(material?.name)){
        if(!craftedMetals.includes(material)) craftedMetals.push(material);
        material.customProgramCacheKey=()=> 'gateSatin91';
        material.onBeforeCompile=shader=>{
          shader.vertexShader='varying vec3 gatePoint;\n'+shader.vertexShader.replace('#include <begin_vertex>',
            '#include <begin_vertex>\ngatePoint=(modelMatrix*vec4(position,1.)).xyz;');
          shader.fragmentShader='varying vec3 gatePoint;\n'+shader.fragmentShader.replace('#include <roughnessmap_fragment>',`
            #include <roughnessmap_fragment>
            float along=dot(gatePoint.xz,vec2(.990268,.139173));
            float phase=gatePoint.y*1280.+sin(along*8.);
            float grain=sin(phase)*.6+sin(phase*1.73)*.4;
            float fade=1.-smoothstep(2.,8.,distance(cameraPosition,gatePoint));
            roughnessFactor+=.052*grain*fade;
            diffuseColor.rgb*=1.+.056*grain*fade;
          `);
        };
      }
      if(material?.name==='SailBronze19'){
        if(!craftedMetals.includes(material)) craftedMetals.push(material);
        material.envMap=plazaEnv ?? scene.environment;
        material.envMapIntensity=1.90;
        material.metalness=.70;
        material.roughness=.485;
        material.customProgramCacheKey=()=> 'sailBronze245';
        material.onBeforeCompile=shader=>{
          shader.vertexShader='varying vec3 sWorldPos;\n'+shader.vertexShader.replace('#include <begin_vertex>',
            '#include <begin_vertex>\nsWorldPos=(modelMatrix*vec4(position,1.)).xyz;');
          shader.fragmentShader=`
            varying vec3 sWorldPos;
            ${SCULPTURE_NOISE_GLSL}
          `+shader.fragmentShader
          .replace('#include <color_fragment>',`
            #include <color_fragment>
            // Keep the dark seam, rubbed lips and broader wear baked into Color.
            vec3 sp=sWorldPos;
            float age=sFbm3(sp*2.1+vec3(2.,.4,7.));
            float marks=sNoise3(sp*vec3(12.,67.,12.));
            float nearSail=1.-smoothstep(5.,26.,distance(cameraPosition,sp));
            diffuseColor.rgb*=mix(vec3(.95,.96,1.),vec3(1.67,1.59,1.47),age);
            diffuseColor.rgb*=1.+(marks-.5)*.16*nearSail;
            diffuseColor.rgb*=.86+.14*smoothstep(2.4,4.4,sp.y);
          `)
          .replace('#include <roughnessmap_fragment>',`
            #include <roughnessmap_fragment>
            roughnessFactor=clamp(roughnessFactor+.22*(.5-age)+.08*(marks-.5)*nearSail,.35,.63);
          `)
          .replace('#include <normal_fragment_maps>',`
            #include <normal_fragment_maps>
            float sheet=sNoise3(sp*7.6)+.20*marks;
            normal=sPerturbNormal(normal,-vViewPosition,sheet,.007*nearSail);
          `);
        };
      }
      if(material?.name==='SailGulls19'){
        if(!craftedMetals.includes(material)) craftedMetals.push(material);
        material.envMap=plazaEnv ?? scene.environment;
        material.envMapIntensity=1.70;
        material.color.setRGB(.77,.756,.708);
        material.metalness=.79;
        material.roughness=.32;
        material.customProgramCacheKey=()=> 'sailGulls245';
        material.onBeforeCompile=shader=>{
          shader.vertexShader='varying vec3 gWorldPos;\n'+shader.vertexShader.replace('#include <begin_vertex>',
            '#include <begin_vertex>\ngWorldPos=(modelMatrix*vec4(position,1.)).xyz;');
          shader.fragmentShader=`
            varying vec3 gWorldPos;
            ${SCULPTURE_NOISE_GLSL}
          `+shader.fragmentShader
          .replace('#include <roughnessmap_fragment>',`
            #include <roughnessmap_fragment>
            float gDist=1.-smoothstep(3.,16.,distance(cameraPosition,gWorldPos));
            float brush=sNoise3(gWorldPos*vec3(17.,76.,76.));
            roughnessFactor+=.09*(brush-.5)*gDist;
          `)
          .replace('#include <normal_fragment_maps>',`
            #include <normal_fragment_maps>
            normal=sPerturbNormal(normal,-vViewPosition,brush,.00052*gDist);
          `);
        };
      }
      if(material?.name==='SailTyre29' || material?.name==='SailStone29'){
        // The joints follow the three individual slabs in the baked UVs.
        const tyre=material.name==='SailTyre29';
        if(!craftedMetals.includes(material)) craftedMetals.push(material);
        material.envMap=plazaEnv ?? scene.environment;
        material.envMapIntensity=tyre ? 1.68 : 1.53;
        material.metalness=0;
        material.roughness=tyre ? .51 : .34;
        // Keep shaded rubber legible in the plaza's backlit daytime lighting.
        if(tyre) material.color.setRGB(.059,.057,.056);
        else material.color.setScalar(1.37);
        if(!tyre){
          material.customProgramCacheKey=()=> 'sailStone257';
          material.onBeforeCompile=shader=>{
            shader.vertexShader='varying vec3 stonePos;\n'+shader.vertexShader.replace('#include <begin_vertex>',
              '#include <begin_vertex>\nstonePos=(modelMatrix*vec4(position,1.)).xyz;');
            shader.fragmentShader=`
              varying vec3 stonePos;
              ${SCULPTURE_NOISE_GLSL}
            `+shader.fragmentShader
            .replace('#include <map_fragment>',`
              #include <map_fragment>
              float wetStone=1.-smoothstep(.32,.89,stonePos.y);
              float grain=sNoise3(stonePos*74.);
              float mineral=sNoise3(stonePos*vec3(7.,2.,7.));
              diffuseColor.rgb*=1.-.19*wetStone+.08*(mineral-.5)+.14*(grain-.5);
            `)
            .replace('#include <roughnessmap_fragment>',`
              #include <roughnessmap_fragment>
              roughnessFactor+=.045*(mineral-.5)-.088*wetStone;
            `)
            .replace('#include <normal_fragment_maps>',`
              #include <normal_fragment_maps>
              normal=sPerturbNormal(normal,-vViewPosition,grain,.00042*(1.-smoothstep(4.,16.,distance(cameraPosition,stonePos))));
            `);
          };
        }
      }
      if(material?.name==='Mat_Plaza_basin26'){
        if(!craftedMetals.includes(material)) craftedMetals.push(material);
        material.envMap=plazaEnv ?? scene.environment;
        material.envMapIntensity=1.05;
        material.metalness=.04;
        material.roughness=.24;
        const pcx=layout.sculpture_plaza.cx.toFixed(3);
        const pcz=(-layout.sculpture_plaza.cy).toFixed(3);
        material.customProgramCacheKey=()=> 'fountainBasin317';
        material.onBeforeCompile=shader=>{
          shader.uniforms.uWaterTime=waterTime;
          shader.uniforms.uFountainOn=fountainOn;
          shader.uniforms.uSunDir={value:dir};
          shader.uniforms.uEvening=power;
          shader.vertexShader=`
            varying vec3 bWorldPos;
          `+shader.vertexShader.replace('#include <begin_vertex>',`
            #include <begin_vertex>
            bWorldPos=(modelMatrix*vec4(position,1.)).xyz;
          `);
          shader.fragmentShader=`
            uniform float uWaterTime, uFountainOn;
            uniform vec3 uSunDir;
            uniform float uEvening;
            varying vec3 bWorldPos;
            ${SCULPTURE_NOISE_GLSL}
            void basinJetInfo(vec2 xz, out float hitDist, out float wetMask, out float rippleH){
              if(uFountainOn<.5){hitDist=100.;wetMask=0.;rippleH=0.;return;}
              vec2 rel=xz-vec2(${pcx},${pcz});
              float rad=length(rel);
              float ang=atan(-rel.y,rel.x);
              float stepA=6.2831853/48.;
              float sec=floor(ang/stepA+.5)*stepA;
              vec2 hit=vec2(cos(sec),-sin(sec))*6.78;
              hitDist=length(rel-hit);
              // Damp stone surface (draining dry-deck fountain, no standing pond):
              // darkest & glossiest around jet landing ring, organically damp elsewhere
              float dampPatch=sFbm3(vec3(xz*.55,1.2));
              float inBasin=smoothstep(10.0,9.1,rad);
              float splashZone=exp(-hitDist*1.25);
              wetMask=clamp(inBasin*(.48+.30*smoothstep(.25,.78,dampPatch)+.32*splashZone),0.,1.);
              // Very subtle local micro-ripples only right at the splash impact spots
              float ringRip=sin(hitDist*34.-uWaterTime*11.)*exp(-hitDist*3.2)*.38;
              float microFilm=(sNoise3(vec3(xz*5.5,uWaterTime*.75))-.5)*.14*splashZone;
              rippleH=(ringRip+microFilm)*wetMask;
            }
          `+shader.fragmentShader
          .replace('#include <map_fragment>',`
            #include <map_fragment>
            float bHit, bWet, bRip;
            basinJetInfo(bWorldPos.xz, bHit, bWet, bRip);
            // Damp stone darkens naturally while keeping clear tile color & joints
            diffuseColor.rgb*=mix(1.,.64,bWet);
            // Delicate splash mist/foam right at each jet's landing point
            float foamNoise=sNoise3(vec3(bWorldPos.xz*10.,uWaterTime*3.2));
            float splashRing=uFountainOn*exp(-bHit*bHit*16.)*(.38+.62*foamNoise);
            diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.88,.94,.99),clamp(splashRing*.36,0.,.42));
          `)
          .replace('#include <roughnessmap_fragment>',`
            #include <roughnessmap_fragment>
            float rHit, rWet, rRip;
            basinJetInfo(bWorldPos.xz, rHit, rWet, rRip);
            float stoneTex=(sNoise3(vec3(bWorldPos.xz*9.,3.1))-.5)*.06;
            // Damp stone satin-gloss (0.16 in wettest splash patches, 0.34-0.46 where barely damp)
            roughnessFactor=clamp(mix(.46,.16,rWet)+stoneTex,.14,.52);
          `)
          .replace('#include <normal_fragment_maps>',`
            #include <normal_fragment_maps>
            float nFade=1.-smoothstep(5.,30.,distance(cameraPosition,bWorldPos));
            if(nFade>.01){
              float nHit, nWet, nRip;
              basinJetInfo(bWorldPos.xz, nHit, nWet, nRip);
              normal=sPerturbNormal(normal,-vViewPosition,nRip,.026*nFade);
            }
          `)
          .replace('#include <opaque_fragment>',`
            {
              float oHit, oWet, oRip;
              basinJetInfo(bWorldPos.xz, oHit, oWet, oRip);
              vec3 Nw=normalize(inverseTransformDirection(normal,viewMatrix));
              vec3 Vw=normalize(cameraPosition-bWorldPos);
              float NdotV=max(0.,dot(Nw,Vw));
              float fresnel=pow(1.-NdotV,3.8);
              // Subtle damp stone sheen & sunlit wet glints (preserves stone floor readability)
              vec3 H=normalize(Vw+normalize(uSunDir));
              float sunGlint=pow(max(0.,dot(Nw,H)),90.)*.65+pow(max(0.,dot(Nw,H)),22.)*.12;
              float microSpark=pow(max(0.,dot(Nw,H)),36.)*smoothstep(.62,.94,sNoise3(vec3(bWorldPos.xz*12.,uWaterTime*1.8)))*.55;
              float dayFactor=1.-.82*uEvening;
              vec3 skyReflect=mix(vec3(.52,.68,.84),vec3(.80,.90,.98),fresnel)*dayFactor;
              vec3 sunColor=mix(vec3(1.,.98,.92),vec3(1.,.78,.52),smoothstep(.1,.6,uEvening))*dayFactor;
              outgoingLight+=oWet*(skyReflect*(.018+.13*fresnel)+sunColor*(sunGlint+microSpark)*(.35+.65*fresnel));
            }
            #include <opaque_fragment>
          `);
        };
      }
      if(material?.name==='Mat_GateInlay23'){
        material.color.setRGB(.86,.57,.22);
        material.metalness=.88;
        material.roughness=.23;
        material.envMapIntensity=2.8;
      }
      if(material?.name==='Mat_InscriptionStone'){
        material.customProgramCacheKey=()=> 'gate-granite23';
        material.onBeforeCompile=shader=>{
          shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
            #include <map_fragment>
            diffuseColor.rgb=.56*diffuseColor.rgb+vec3(.014,.012,.014);
          `);
        };
      }
      if(/^Mat_(StainlessDoor188|EntrySteel17|SeniorSteel|G1Alloy)$/.test(material?.name)){
        // Brushed 304 stainless steel door frames, grilles & tubular U-handles
        material.color.setRGB(1,1,1);
        material.metalness=.88;
        material.roughness=.95;
        material.envMapIntensity=1.55;
      }
      if(material?.name==='Mat_DoorGlassClear188'){
        material.transparent=true;
        material.opacity=.34;
        material.roughness=.06;
        material.metalness=.10;
        material.depthWrite=false;
        material.side=T.DoubleSide;
        material.envMapIntensity=1.15;
      }
      if(material?.name==='Mat_ShowcaseGlass248' || material?.name==='Mat_LinkGlassClear248'){
        material.transparent=true;
        material.opacity=material.name==='Mat_ShowcaseGlass248' ? .14 : .16;
        material.roughness=.04;
        material.metalness=.16;
        material.depthWrite=false;
        material.side=T.DoubleSide;
        material.envMapIntensity=1.55;
      }
      if(material?.name==='Mat_G3WC250_DoorGlass'){
        material.transparent=true;
        material.opacity=.32;
        material.roughness=.08;
        material.metalness=.14;
        material.depthWrite=false;
        material.side=T.DoubleSide;
        material.envMapIntensity=1.25;
      }
      if(material?.name==='Mat_G3WC250_TransomGlass'){
        material.transparent=true;
        material.opacity=.84;
        material.roughness=.46;
        material.metalness=.08;
        material.depthWrite=false;
        material.side=T.DoubleSide;
        material.envMapIntensity=0.85;
      }
      if(material?.name==='Mat_G3WC250_Steel' || material?.name==='Mat_G3WC250_Handle'){
        material.metalness=material.name==='Mat_G3WC250_Handle' ? .90 : .82;
        material.roughness=material.name==='Mat_G3WC250_Handle' ? .22 : .30;
        material.envMapIntensity=1.45;
      }
      if(material?.name==='Mat_G3WC250_SignMen' || material?.name==='Mat_G3WC250_SignWomen'){
        material.color.setRGB(1,1,1);
        material.metalness=.72;
        material.envMapIntensity=1.25;
      }
      if(material?.name==='Mat_ArcadeLight21') arcade=material;
      if(material?.name==='Mat_WaterIncandescent307'){
        waterBulb=material;
        geometry.computeBoundingBox();
        const bulbCenter=geometry.boundingBox.getCenter(new T.Vector3());
        waterHalo.position.copy(bulbCenter);
        waterRoomLight.position.set(bulbCenter.x, bulbCenter.y - 0.09, bulbCenter.z);
      }
      if(material?.name==='Mat_Gold_Text'){
        // Metal048A supplies color, metalness, roughness and OpenGL normal maps.
        // White multipliers preserve the supplied brass instead of tinting it twice.
        material.color.setRGB(1,1,1);
        material.metalness=1;
        material.roughness=1;
        material.emissive.set(0);
      }
      if(material?.name==='Mat_LaneLight12'){
        lane=material;
        geometry.computeBoundingBox();
        const centre=geometry.boundingBox.getCenter(new T.Vector3());
        const light=new T.Sprite(halo);
        light.scale.setScalar(2.6);
        light.position.copy(centre);
        const spill=new T.Mesh(new T.PlaneGeometry(10,9),pool);
        spill.rotation.x=-Math.PI/2;
        spill.position.copy(centre);
        spill.position.y-=6.11-.012;
        glow.add(light,spill);
      }
      const study=material?.name==='Mat_StudyGlass15';
      const room=study || material?.name==='Mat_Window_Glass' || material?.name==='Mat_G1ClassGlass';
      if(room)classrooms(geometry,study);
      const isGlass = room || /^Mat_(GateGuardGlass301|DormDoorGlass277|LibraryGlass277|Art_DarkGlass|Curtain_Glass|MainGreen23|SouthGlass36|G1DoorGlass|EntryGlass17|SeniorDoorGlass|Vent14)$/.test(material?.name);
      if(isGlass) glazing(material,atlas,power,room,dir);
      else if(material && material.isMeshStandardMaterial) applyWeatherSurface(material);
      if(material?.name!=='Mat_Lamp_Globe') return;
      globe=material;
      const p=geometry.attributes.position;
      // Only the apex of the central globe reaches 5.2 m.
      for(let i=0;i<p.count;i++){
        if(p.getY(i)<5.18) continue;
        const pos=new T.Vector3(p.getX(i),4.76,p.getZ(i));
        if(lamps.some(v=>v.distanceToSquared(pos)<1)) continue;
        lamps.push(pos);
        const light=new T.Sprite(halo);
        light.scale.setScalar(3.2);
        light.position.copy(pos);
        glow.add(light);
      }
    });
    const pools=new T.InstancedMesh(new T.PlaneGeometry(13,13),pool,lamps.length);
    lamps.forEach(({x,z},i)=>pools.setMatrixAt(i,new T.Matrix4().makeRotationX(-Math.PI/2).setPosition(x,.105,z)));
    glow.add(pools);
    // Blue architectural LED outline tubes — measured directly from V284 copings, eaves & roofs.
    const trim=new T.MeshBasicMaterial({color:new T.Color(0x3898ff).multiplyScalar(0.58),toneMapped:false});
    // Each segment stores { pos, quat, sx, sy, sz } in Three.js world space so horizontal,
    // sloped (Art curved roof, Gym gable), circular (Auditorium, G1 Rotunda) and vertical tubes
    // all share one InstancedMesh + one aura InstancedMesh (2 draw calls total).
    const segs=[];
    const _v0=new T.Vector3(), _v1=new T.Vector3(), _dir=new T.Vector3(), _mid=new T.Vector3();
    const _xAxis=new T.Vector3(1,0,0), _up=new T.Vector3(0,1,0);
    function addSeg3D(a,b,thick=.16,height=.20){
      // a, b in Blender [bx, by, bz]
      _v0.set(a[0],a[2],-a[1]);
      _v1.set(b[0],b[2],-b[1]);
      const len=_v0.distanceTo(_v1);
      if(len<1e-3)return;
      _mid.addVectors(_v0,_v1).multiplyScalar(.5);
      _dir.subVectors(_v1,_v0).divideScalar(len);
      const q=new T.Quaternion();
      if(Math.abs(_dir.y)>.999){
        q.identity();
        segs.push({pos:_mid.clone(),quat:q,sx:thick,sy:len,sz:thick});
      }else{
        // Build orthonormal frame: local X = _dir, local Z = horizontal perpendicular, local Y = cross(Z, X)
        const right=new T.Vector3().crossVectors(_dir,_up);
        if(right.lengthSq()<1e-6) right.set(0,0,1);
        else right.normalize();
        const localY=new T.Vector3().crossVectors(right,_dir).normalize();
        const m=new T.Matrix4().makeBasis(_dir,localY,right);
        q.setFromRotationMatrix(m);
        segs.push({pos:_mid.clone(),quat:q,sx:len+thick*.85,sy:height,sz:thick});
      }
    }
    function path3D(pts,thick=.16,height=.20){
      for(let i=1;i<pts.length;i++) addSeg3D(pts[i-1],pts[i],thick,height);
    }
    function pathAt(z,pts,thick=.16,height=.20){
      for(let i=1;i<pts.length;i++) addSeg3D([pts[i-1][0],pts[i-1][1],z],[pts[i][0],pts[i][1],z],thick,height);
    }
    function ring(z,x0,y0,x1,y1,thick=.16,height=.20){
      pathAt(z,[[x0,y0],[x1,y0],[x1,y1],[x0,y1],[x0,y0]],thick,height);
    }
    function posts(z0,z1,pts,thick=.13){
      for(const [x,y] of pts) addSeg3D([x,y,z0],[x,y,z1],thick,thick);
    }
    function arc(cx,cy,r,z,a0,a1,steps,thick=.15,height=.19){
      const pts=[];
      for(let i=0;i<=steps;i++){
        const a=a0+(a1-a0)*(i/steps);
        pts.push([cx+Math.cos(a)*r, cy+Math.sin(a)*r, z]);
      }
      path3D(pts,thick,height);
    }

    // 1. Main Teaching Building (高一教学楼) — V276/V284 exact coping coordinates
    // Central Pavilion (Coping X[91.75,113.48], Y[28.85,53.02], Z=21.38; rotunda opening Y[37.76,44.14])
    for(const x of [91.71,113.52]){
      pathAt(21.36,[[x,28.81],[x,37.76]]);
      pathAt(21.36,[[x,44.14],[x,53.06]]);
    }
    pathAt(21.36,[[91.71,28.81],[113.52,28.81]]);
    pathAt(21.36,[[91.71,53.06],[113.52,53.06]]);
    posts(0.05,21.36,[[91.71,28.81],[91.71,53.06],[113.52,28.81],[113.52,53.06]]);
    // Rotunda top cornice ring (center 102.61, 40.95; CorniceCap outer R=11.32, Z=26.52)
    arc(102.61,40.95,11.36,26.48,0,Math.PI*2,48,.15,.19);
    // South Wing & North Wing (Coping X[96.47,111.48], Z=20.38)
    pathAt(20.36,[[96.43,1.52],[96.43,28.81]]);
    pathAt(20.36,[[111.52,1.48],[111.52,28.81]]);
    pathAt(20.36,[[107.52,1.48],[111.52,1.48]]);
    pathAt(20.36,[[96.43,53.06],[96.43,80.38]]);
    pathAt(20.36,[[111.52,53.06],[111.52,80.42]]);
    pathAt(20.36,[[107.52,80.42],[111.52,80.42]]);
    // South End Block (Coping X[91.75,107.48], Y[-14.58,1.60], Z=20.38)
    pathAt(20.36,[[96.43,1.56],[91.71,1.56],[91.71,-14.62],[107.52,-14.62],[107.52,1.48]]);
    posts(0.05,20.36,[[91.71,-14.62],[91.71,1.56],[107.52,-14.62],[107.52,1.48]]);
    // North End Block (Coping X[91.75,107.48], Y[80.33,96.48], Z=20.38)
    pathAt(20.36,[[96.43,80.34],[91.71,80.34],[91.71,96.52],[107.52,96.52],[107.52,80.42]]);
    posts(0.05,20.36,[[91.71,80.34],[91.71,96.52],[107.52,80.42],[107.52,96.52]]);
    // Both V276 Rooftop Penthouses (X[99.25,103.15], Y[-12.25,-8.35] & [90.25,94.15], Z=21.78)
    for(const [py0,py1] of [[-12.29,-8.31],[90.21,94.19]]){
      ring(21.78,99.21,py0,103.19,py1,.13,.16);
      posts(20.36,21.78,[[99.21,py0],[103.19,py0],[103.19,py1],[99.21,py1]],.11);
    }

    // 2. Art Building & Auditorium (艺术楼与演播厅) — V297 curved east roof + circular auditorium crown
    const artRoofZ = y => y <= 125.20 ? 14.91 : 14.91 + 0.65 * Math.pow(Math.min(1, (y - 125.20) / 31.0), 1.65);
    // Flat south/west main perimeter & curved east half (Y=125.20..156.30, 16 smooth segments)
    pathAt(14.91,[[98.15,104.66],[98.15,104.10],[108.85,104.10],[108.85,125.20]]);
    pathAt(14.91,[[98.15,125.20],[98.15,118.12],[94.48,118.12],[94.48,110.14]]);
    const artCurveW=[], artCurveE=[];
    for(let i=0;i<=16;i++){
      const y=125.20+(156.30-125.20)*(i/16);
      const z=artRoofZ(y);
      artCurveW.push([98.15,y,z]);
      artCurveE.push([108.85,y,z]);
    }
    path3D(artCurveW);
    path3D(artCurveE);
    pathAt(artRoofZ(156.30),[[98.15,156.30],[108.85,156.30]]);
    // Vertical corner tubes on Art Building
    posts(0.90,14.91,[[98.15,104.10],[108.85,104.10],[94.48,118.12]]);
    posts(0.90,artRoofZ(156.30),[[108.85,156.30],[98.15,156.30]]);
    // Corner Pylon (Cap X[93.30,99.30], Y[104.70,110.10], Z=17.00)
    ring(16.98,93.26,104.66,99.34,110.14);
    posts(0.90,16.98,[[93.26,104.66],[93.26,110.14]]);
    posts(14.91,16.98,[[99.34,104.66],[99.34,110.14]]);
    // Art Building Main Entrance Canopy (V285: X[94.70,98.35], Y[120.85,129.55], Z=4.05)
    pathAt(4.06,[[98.22,120.80],[94.63,120.80],[94.63,129.60],[98.22,129.60]],.14,.14);
    // Auditorium (演播厅) circular crown ring — chord-cut cleanly at Art Building wall X=98.28
    {
      const acx=89.20, acy=146.50, rTop=11.53, rLow=11.28;
      const cutA=Math.acos(Math.min(1,(98.28-acx)/rTop));
      const cutALow=Math.acos(Math.min(1,(98.28-acx)/rLow));
      // Main bright top blue ring + slimmer lower ring + vertical balustrade accents matching HD night photo
      arc(acx,acy,rTop,10.16,cutA,Math.PI*2-cutA,36,.15,.19);
      arc(acx,acy,rLow,9.44,cutALow,Math.PI*2-cutALow,32,.10,.11);
      const strutPts=[];
      for(let k=0;k<15;k++){
        const a=cutA+0.12+(Math.PI*2-2*cutA-0.24)*(k/14);
        strutPts.push([acx+Math.cos(a)*11.38, acy+Math.sin(a)*11.38]);
      }
      posts(9.44,10.16,strutPts,.09);
    }

    // 3. G3 Teaching Building (高三教学楼) — true L-shaped outer perimeter at exact V284 coping Z=20.74
    pathAt(20.74,[
      [-160.88,18.38],[-160.88,65.62],[-170.62,65.62],
      [-170.62,42.62],[-176.12,42.62],[-176.12,18.38],[-160.88,18.38]
    ]);
    posts(1.60,20.74,[[-160.88,18.38],[-160.88,65.62],[-170.62,65.62],[-170.62,42.62],[-176.12,42.62],[-176.12,18.38]]);
    // G3 Entrance Canopy (V315 recessed canopy X[-161.05,-157.365], Y[24.995,37.665], Z=6.02)
    pathAt(6.04,[[-160.95,24.98],[-157.35,24.98],[-157.35,37.68],[-160.95,37.68]],.14,.14);

    // 4. G3–Tech Arcade Connector (连廊) — V274 widened L-shape (upper coping Z=12.84 only; lower fascia strip removed)
    pathAt(12.84,[[-170.20,65.62],[-170.20,84.20],[-159.46,84.20]]);
    pathAt(12.84,[[-166.00,65.62],[-166.00,79.88],[-159.46,79.88]]);
    posts(5.38,12.84,[[-170.20,84.20],[-166.00,79.88]],.12);

    // 5. Tech Building (科技楼) — V263/V265/V266 exact white cornice, top beam & rebuilt entrance canopy
    // 5F Main block white cornice (X[-159.86,-101.64], Y[79.39,92.11], Z=20.92)
    ring(20.88,-159.90,79.35,-101.60,92.15);
    posts(1.60,20.88,[[-159.90,79.35],[-159.90,92.15]]);
    posts(11.40,20.88,[[-101.60,92.15]]);
    posts(14.14,20.88,[[-101.60,79.35]]);
    // 3F SouthWing top white beam (WhiteFrame263 X[-131.37,-90.54], Y[75.13,83.24], Z=14.16)
    pathAt(14.12,[[-131.41,79.35],[-131.41,75.09],[-90.50,75.09],[-90.50,83.24]]);
    // Lower 1F belt & rebuilt V263 Entrance Canopy (X[-123.45,-110.65], Y[67.40,75.35], Z=6.10)
    pathAt(6.08,[
      [-131.41,79.35],[-131.41,75.09],[-123.49,75.09],[-123.49,67.36],
      [-110.61,67.36],[-110.61,75.09],[-90.50,75.09]
    ],.14,.14);
    posts(1.60,14.12,[[-131.41,75.09],[-90.50,75.09]]);
    // Tech–Library Connector (Coping X[-124.58,-113.42], Y[91.67,102.08], Z=13.36)
    pathAt(13.34,[[-124.62,92.15],[-124.62,101.88]]);
    pathAt(13.34,[[-113.38,92.15],[-113.38,101.88]]);

    // 6. Gymnasium (体育馆) — V266 lowered gable roof (eaves Z=9.92, ridge Z=11.42 at X=-90.50) & canopy
    // Front exposed pitched gable (right of Tech SouthWing, above the gold sign text)
    path3D([[-90.50,79.34,11.42],[-78.42,79.34,9.92]]);
    // South eave (full length) & North eave (east of Tech Main)
    pathAt(9.92,[[-78.42,79.34],[-78.42,116.58]]);
    pathAt(9.92,[[-102.58,92.15],[-102.58,116.58]]);
    // Back pitched gable (Y=116.58)
    path3D([[-102.58,116.58,9.92],[-90.50,116.58,11.42],[-78.42,116.58,9.92]]);
    // Gymnasium Entrance Canopy (X[-90.62,-78.88], Y[77.28,80.03], Z=5.82)
    pathAt(5.80,[[-90.64,79.96],[-90.64,77.24],[-78.84,77.24],[-78.84,79.96]],.14,.14);
    posts(1.60,9.92,[[-78.92,79.96],[-78.92,116.04],[-102.08,116.04]]);

    // 7. Library (图书馆) — V260 recessed arched wall & stepped coping (Z=15.06 / 15.72)
    {
      const outer=[
        [-146.12,101.88],[-103.88,101.88],[-103.88,116.12],
        [-112.64,116.12],[-112.64,115.17],[-120.83,115.17],[-120.83,116.12],[-146.12,116.12]
      ];
      pathAt(15.04,[...outer.slice(5),...outer.slice(0,5)]);
      pathAt(15.70,[[-112.20,115.17],[-121.27,115.17]]);
      posts(15.04,15.70,[[-112.64,115.17],[-120.83,115.17]]);
      posts(1.60,15.04,[outer[0],outer[1],outer[2],outer[7]]);
      posts(6.98,15.04,[outer[3],outer[6]]);
    }

    // 8. AudioVisual Building (电教馆) — V302 coping (main 2F Z=9.94, east 1F bay Z=6.14)
    ring(9.94,-170.62,85.38,-155.38,111.86);
    pathAt(6.14,[[-170.62,111.86],[-170.62,115.62],[-155.38,115.62],[-155.38,111.86]]);
    for(const x of [-170.62,-155.38]){
      posts(1.60,9.94,[[x,85.38]]);
      posts(6.14,9.94,[[x,111.86]]);
      posts(1.60,6.14,[[x,115.62]]);
    }

    // Keep the established distant/night appearance. Only the nearby physical
    // cross-section resolves into a rounded tube; brightness and blue stay intact.
    // Keep distant LED cores visible across pixel boundaries and clear of copings.
    trim.polygonOffset=true;
    trim.polygonOffsetUnits=-2;
    const viewport=new T.Vector2();
    trim.onBeforeRender=renderer=>renderer.getDrawingBufferSize(viewport);
    trim.onBeforeCompile=shader=>{
      shader.uniforms.ledViewport={value:viewport};
      shader.vertexShader='uniform vec2 ledViewport;\n'+shader.vertexShader;
      shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        vec3 tubeSize=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
        vec3 worldTube=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;
        float nearTube=1.-smoothstep(7.,18.,distance(cameraPosition,worldTube));
        vec3 shortAxis=1.-step(vec3(max(tubeSize.x,max(tubeSize.y,tubeSize.z))-.001),tubeSize);
        vec3 other=position.yzx*shortAxis.yzx+position.zxy*shortAxis.zxy;
        vec3 rounded=position*sqrt(max(vec3(.5),1.-2.*other*other));
        transformed=mix(position,rounded,shortAxis*nearTube);
        transformed*=mix(vec3(1.),vec3(.34),shortAxis*nearTube);
        float pixelWidth=2.0*max(0.,-(viewMatrix*vec4(worldTube,1.)).z)
                         /max(1.,ledViewport.y*projectionMatrix[1][1]);
        vec3 coverage=clamp(1.35*pixelWidth/tubeSize,vec3(1.),vec3(2.8));
        transformed*=mix(vec3(1.),coverage,shortAxis);
      `);
    };
    const lines=new T.InstancedMesh(new T.BoxGeometry(1,1,1,4,4,4),trim,segs.length);
    const _mat4=new T.Matrix4(), _sc=new T.Vector3();
    segs.forEach(({pos,quat,sx,sy,sz},i)=>{
      _mat4.compose(pos,quat,_sc.set(sx,sy,sz));
      lines.setMatrixAt(i,_mat4);
    });
    const auraMaterial=new T.MeshBasicMaterial({
      color:0x186eff,transparent:true,opacity:.075,blending:T.AdditiveBlending,depthWrite:false
    });
    auraMaterial.onBeforeCompile=shader=>{
      shader.vertexShader='varying float nearGlow; varying vec3 glowLocal; varying vec3 glowShort;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        vec3 size=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
        glowShort=1.-step(vec3(max(size.x,max(size.y,size.z))-.001),size);
        glowLocal=position;
        nearGlow=1.-smoothstep(7.,18.,distance(cameraPosition,(modelMatrix*instanceMatrix*vec4(position,1.)).xyz));
      `);
      shader.fragmentShader='varying float nearGlow; varying vec3 glowLocal; varying vec3 glowShort;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
        vec3 across=abs(glowLocal)*glowShort;
        float edge=across.x+across.y+across.z-max(across.x,max(across.y,across.z));
        // Feather the nearby halo's edges instead of exposing a transparent box.
        diffuseColor.a*=mix(1.,exp(-16.*edge*edge)*(1.-smoothstep(.42,.5,edge)),nearGlow);
        #include <opaque_fragment>
      `);
    };
    const aura=new T.InstancedMesh(lines.geometry,auraMaterial,segs.length);
    segs.forEach(({pos,quat,sx,sy,sz},i)=>{
      _mat4.compose(pos,quat,_sc.set(sx+.36,sy+.44,sz+.36));
      aura.setMatrixAt(i,_mat4);
    });
    glow.add(lines,aura);
    updateUplights=installFacadeUplights(campus,glow,map,power,isMobile);
    applyState();
  };

  setup.update = (dt, camera) => {
    envUniforms.uTime.value += dt;
    if (state.playing) {
      // 18 simulated minutes per real second (~80s per full 24h cycle)
      state.minutes = (state.minutes + dt * 18) % 1440;
      applyState();
    }
    skyDome.update(camera, currentAtmo, dt);
    precip.update(camera, currentAtmo, dt);
  };
  // Raise exposure only after twilight deepens so sunset/dusk never washes out into bright fog.
  setup.exposure = () => {
    const nightBoost = 1.0 - T.MathUtils.smoothstep(currentAtmo.sinElev, -0.16, -0.04);
    return T.MathUtils.lerp(1.05 + currentAtmo.goldenSmooth * 0.22, 4.6, nightBoost);
  };
  setup.getMinutes = () => state.minutes;
  setup.state = state;
  setup.applyState = applyState;
  return setup;
}

import * as T from 'three';
import { softDisk, waterTime, fountainOn } from './lighting.js';
import { envUniforms } from './environment.js';
import layout from './data/layout_overrides.json';

// Recover tyre contacts from the merged mesh so moving a bike in Blender moves
// its shadow too. All parked wheels sit on the same upper terrace.
export function wheelShadows(scene,geometry) {
  geometry.computeBoundingBox();
  const floor=geometry.boundingBox.min.y;
  const points=geometry.attributes.position;
  const contacts=[];
  for(let i=0;i<points.count;i++){
    if(points.getY(i)>floor+.023)continue;
    const p=new T.Vector3().fromBufferAttribute(points,i);
    const cluster=contacts.find(c=>c.origin.distanceToSquared(p)<.09);
    if(cluster){
      cluster.sum.add(p);
      cluster.n++;
    }else contacts.push({origin:p,sum:p.clone(),n:1});
  }
  const shade=new T.InstancedMesh(new T.PlaneGeometry(1.12,1.12),
    new T.MeshBasicMaterial({color:0x1c140e,map:softDisk(),transparent:true,opacity:.68,depthWrite:false}),
    contacts.length);
  contacts.forEach(({sum,n},i)=>{
    sum.divideScalar(n);
    sum.y=floor+.005;
    shade.setMatrixAt(i,new T.Matrix4().makeRotationX(-Math.PI/2).setPosition(sum));
  });
  scene.add(shade);
}

// Compute wheel contact shadows directly from instanced bike prototypes & matrices.
export function wheelShadowsInstanced(scene, tyreEntries) {
  const worldContacts = [];
  const tmp = new T.Vector3();
  const mat = new T.Matrix4();
  let minY = Infinity;
  for (const { geometry, matrices } of tyreEntries) {
    geometry.computeBoundingBox();
    const localFloor = geometry.boundingBox.min.y;
    const points = geometry.attributes.position;
    const localClusters = [];
    for (let i = 0; i < points.count; i++) {
      if (points.getY(i) > localFloor + 0.03) continue;
      const p = new T.Vector3().fromBufferAttribute(points, i);
      const cl = localClusters.find(c => c.origin.distanceToSquared(p) < 0.09);
      if (cl) {
        cl.sum.add(p);
        cl.n++;
      } else {
        localClusters.push({ origin: p, sum: p.clone(), n: 1 });
      }
    }
    const localPts = localClusters.map(c => c.sum.divideScalar(c.n));
    for (const mArr of matrices) {
      mat.fromArray(mArr);
      for (const lp of localPts) {
        tmp.copy(lp).applyMatrix4(mat);
        if (tmp.y < minY) minY = tmp.y;
        worldContacts.push(tmp.clone());
      }
    }
  }
  const grounded = worldContacts.filter(p => p.y <= minY + 0.12);
  if (!grounded.length) return;
  const shade = new T.InstancedMesh(
    new T.PlaneGeometry(1.12, 1.12),
    new T.MeshBasicMaterial({ color: 0x1c140e, map: softDisk(), transparent: true, opacity: 0.68, depthWrite: false }),
    grounded.length
  );
  grounded.forEach((p, i) => {
    p.y = minY + 0.005;
    shade.setMatrixAt(i, new T.Matrix4().makeRotationX(-Math.PI / 2).setPosition(p));
  });
  shade.instanceMatrix.needsUpdate = true;
  scene.add(shade);
}

// Recover the 64 × 24 cloth grid after Draco vertex reordering. The blue
// flags use a cropped UV rectangle. Keep every point on the hoist fixed.
function flyingFlag(geometry,material) {
  const {position:p,uv}=geometry.attributes;
  const school=material.name==='Flag195_School';
  const width=school ? 1.6 : 1.92;
  const grid=new Uint16Array(65*25);
  for(let i=0;i<p.count;i++){
    const u=school ? (uv.getX(i)-.065)/.87 : uv.getX(i);
    const v=school ? (.965-uv.getY(i))/.85 : 1-uv.getY(i);
    grid[Math.round(v*24)*65+Math.round(u*64)]=i;
  }
  const seed=p.getZ(grid[0])*.39;
  material.side=T.DoubleSide;
  material.roughness=.83;
  material.emissiveMap=material.map;
  material.emissive.setRGB(.13,.13,.13);
  // A folded hem and fine ribbing in the yarn catch grazing light.
  material.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      vec2 clothUV=${school?'(vMapUv-vec2(.065,.035))/vec2(.87,.85)':'vMapUv'};
      vec2 edge=min(clothUV,1.-clothUV)*vec2(1.5,1.);
      float border=min(edge.x,edge.y);
      float aa=max(fwidth(border),.0003);
      float seam=1.-smoothstep(.0006,.0006+aa,abs(border-.012));
      float yarn=sin(clothUV.x*3700.)*sin(clothUV.y*2466.);
      diffuseColor.rgb*=1.-.12*seam*(1.-smoothstep(.003,.015,aa))
        +.035*yarn*(1.-smoothstep(.0004,.0012,fwidth(clothUV.y)));
    `);
  };
  material.customProgramCacheKey=()=>material.name;
  p.setUsage(T.DynamicDrawUsage);
  geometry.computeBoundingSphere();
  geometry.boundingSphere.radius+=.5;
  return t=>{
    const gust=.84+.14*Math.sin(t*1.4+seed)+.08*Math.sin(t*.73);
    for(let j=0;j<=24;j++){
      const v=j/24, start=grid[j*65];
      const x=p.getX(start), y=p.getY(start), z=p.getZ(start);
      let length=0, last=0, drop=0;
      for(let k=1;k<=64;k++){
        const u=k/64;
        const a=9*u-3.8*t+seed+.89*v+.45*Math.sin(4*u-t*2+v);
        // Shallow diagonal creases fan out from the taut sleeve.
        const crease=.011*Math.sin(23*v-10*u+.8*Math.sin(a))*
          Math.sin(Math.PI*u)*(1-u);
        const dx=width*crease+width*u*gust*(.085*Math.sin(a)+.016*Math.sin(2*a+3*v-t)
          +.006*u*Math.sin(3.5*a-2*v+t));
        const dy=width*u*(.026*Math.sin(a+.75)-(.145-.063*gust)*Math.sqrt(u));
        // Integrate along each row to limit stretch as waves travel outward.
        length+=Math.sqrt(Math.max(.00001,(width/64)**2-(dx-last)**2-(dy-drop)**2));
        p.setXYZ(grid[j*65+k],x+dx,y+dy,z-length);
        last=dx;
        drop=dy;
      }
    }
    p.needsUpdate=true;
    geometry.computeVertexNormals();
  };
}

// The stone and grates are in the GLB. Spray is visual only, outside the Octree.
export function photoDetails(scene,campus) {
  const time={value:0};
  const flags=[];
  const {cx,cy}=layout.sculpture_plaza;
  campus.traverse(({material:m,geometry})=>{
    if(!m) return;
    if(m.name==='Mat_WaterConcrete28'){
      m.color.setRGB(.23,.235,.22);
      m.roughness=.94;
      m.customProgramCacheKey=()=> 'unfinished-concrete28';
      m.onBeforeCompile=shader=>{
        shader.vertexShader='varying vec3 finishPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>',
          '#include <begin_vertex>\nfinishPoint=(modelMatrix*vec4(position,1.)).xyz;');
        shader.fragmentShader='varying vec3 finishPoint;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
          #include <color_fragment>
          float mottling=sin(finishPoint.x*9.+sin(finishPoint.y*6.))*sin(finishPoint.z*7.+cos(finishPoint.z*13.));
          float grain=fract(sin(dot(finishPoint,vec3(127.1,311.7,74.7)))*43758.5453);
          diffuseColor.rgb*=.93+.055*mottling+.06*grain;
        `);
      };
    }
    if(m.name==='Mat_WaterBrushed28'){
      m.customProgramCacheKey=()=> 'brushed-stainless28';
      m.onBeforeCompile=shader=>{
        shader.vertexShader='varying vec3 steelPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>',
          '#include <begin_vertex>\nsteelPoint=(modelMatrix*vec4(position,1.)).xyz;');
        shader.fragmentShader='varying vec3 steelPoint;\n'+shader.fragmentShader.replace('#include <roughnessmap_fragment>',`
          #include <roughnessmap_fragment>
          float brush=sin(steelPoint.y*540.+sin(steelPoint.z*23.));
          roughnessFactor=.25+.035*brush*(1.-smoothstep(3.,14.,distance(cameraPosition,steelPoint)));
        `);
      };
    }
    if(m.name==='Mat_WaterTank139' || m.name==='Mat_WaterTray139'){
      const isTank = m.name==='Mat_WaterTank139';
      m.customProgramCacheKey=()=> isTank ? 'water-tank139' : 'water-tray139';
      m.onBeforeCompile=shader=>{
        shader.vertexShader='varying vec3 wtWorld;\n'+shader.vertexShader.replace('#include <begin_vertex>',
          '#include <begin_vertex>\nwtWorld=(modelMatrix*vec4(position,1.)).xyz;');
        shader.fragmentShader='varying vec3 wtWorld;\n'+shader.fragmentShader
          .replace('#include <color_fragment>',`
            #include <color_fragment>
            // Subtle warm-concrete interior bounce & crevice darkening near base/back wall
            float backOcc = smoothstep(-179.82, -178.95, wtWorld.x);
            float baseOcc = smoothstep(2.44, 2.74, wtWorld.y);
            diffuseColor.rgb *= mix(0.76, 1.0, backOcc * 0.65 + baseOcc * 0.35);
          `)
          .replace('#include <roughnessmap_fragment>',`
            #include <roughnessmap_fragment>
            float fineBrush = ${isTank
              ? 'sin(atan(wtWorld.z + 132.62, wtWorld.x + 179.04)*520. + sin(wtWorld.y*18.))'
              : 'sin(wtWorld.z*720. + sin(wtWorld.x*31.))'};
            roughnessFactor = clamp(roughnessFactor + 0.028*fineBrush*(1.-smoothstep(2.5,11.,distance(cameraPosition,wtWorld))), 0.12, 0.96);
          `);
      };
    }
    if(m.name==='Mat_Tyres12') wheelShadows(scene,geometry);
    if(m.name==='Mat_Fountain_Spray'){
      // Replaced by smooth animated volumetric water-jet ribbons + multi-layer spray below
      m.visible=false;
    }
    if(/^Flag195_(School|National)$/.test(m.name)){
      flags.push(flyingFlag(geometry,m));
    }
  });

  // -------------------------------------------------------------------------
  // Realistic Central Plaza Fountain:
  //   1. 48 smooth camera-facing volumetric water-jet ribbons (zero poly kinks)
  //   2. Fine sparkling aerated spray droplets
  //   3. Soft sunlit water-mist halo
  //   4. Lively bouncing splash crowns at each jet's landing spot
  // -------------------------------------------------------------------------
  const uSprayFade = {value: 1};
  const fountainGroup=new T.Group();
  fountainGroup.position.set(cx,0,-cy);
  scene.add(fountainGroup);

  const JETS=48;

  // 1. Smooth animated volumetric water-jet ribbons (44 segments per arc)
  const SEGS=44;
  const rPos=new Float32Array(JETS*(SEGS+1)*2*3);
  const rMeta=new Float32Array(JETS*(SEGS+1)*2*3); // (angle, t, side)
  const rIdx=[];
  let rv=0;
  for(let j=0;j<JETS;j++){
    const a=j*Math.PI*2/JETS;
    const base=rv;
    for(let s=0;s<=SEGS;s++){
      const t=s/SEGS;
      for(const side of [-1,1]){
        rPos[rv*3]=0; rPos[rv*3+1]=0; rPos[rv*3+2]=0;
        rMeta[rv*3]=a; rMeta[rv*3+1]=t; rMeta[rv*3+2]=side;
        rv++;
      }
      if(s<SEGS){
        const k=base+s*2;
        rIdx.push(k,k+1,k+2, k+1,k+3,k+2);
      }
    }
  }
  const ribbonGeo=new T.BufferGeometry();
  ribbonGeo.setAttribute('position',new T.BufferAttribute(rPos,3));
  ribbonGeo.setAttribute('aMeta',new T.BufferAttribute(rMeta,3));
  ribbonGeo.setIndex(rIdx);
  ribbonGeo.boundingSphere=new T.Sphere(new T.Vector3(0,1.2,0),11);
  const ribbonMat=new T.ShaderMaterial({
    uniforms:{time, uSprayFade, uEvening: envUniforms.uEvening},
    transparent:true,
    depthWrite:false,
    side:T.DoubleSide,
    vertexShader:`
      uniform float time;
      attribute vec3 aMeta;
      varying vec2 vUv;
      varying float vAngle;
      varying float vSpec;
      vec3 jetPos(float a, float t){
        float r=9.16-2.38*t;
        float peak=1.72+.20*cos(3.*a)+.03*sin(time*2.6+a*5.);
        float h=mix(.31,.20,t)+4.*t*(1.-t)*peak;
        return vec3(r*cos(a),h,-r*sin(a));
      }
      void main(){
        float a=aMeta.x, t=aMeta.y, side=aMeta.z;
        vec3 p=jetPos(a,t);
        vec3 pNext=jetPos(a,min(1.,t+.015));
        vec3 pPrev=jetPos(a,max(0.,t-.015));
        vec3 tang=normalize(pNext-pPrev);
        vec3 worldP=(modelMatrix*vec4(p,1.)).xyz;
        vec3 toCam=normalize(cameraPosition-worldP);
        vec3 right=normalize(cross(tang,toCam));
        // Tight glass-water core near nozzle, widening into aerated froth toward splashdown
        float halfW=mix(.020,.066,pow(t,.72))*(.92+.12*sin(t*18.-time*11.+a*7.));
        worldP+=right*side*halfW;
        vUv=vec2(side*.5+.5,t);
        vAngle=a;
        vec3 sunD=normalize(vec3(.44,.69,-.57));
        vSpec=pow(max(0.,dot(normalize(toCam+sunD),normalize(cross(right,tang)))),4.);
        gl_Position=projectionMatrix*viewMatrix*vec4(worldP,1.);
      }`,
    fragmentShader:`
      uniform float time;
      uniform float uSprayFade;
      uniform float uEvening;
      varying vec2 vUv;
      varying float vAngle;
      varying float vSpec;
      float hash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      float vnoise(vec2 p){
        vec2 i=floor(p), f=fract(p);
        f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),
                   mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),f.x),f.y);
      }
      void main(){
        float edge=abs(vUv.x-.5)*2.;
        float core=exp(-edge*edge*3.4);
        float flow=vUv.y*12.-time*9.2+vAngle*3.7;
        float froth=vnoise(vec2(vUv.x*5.5,flow))*.6+vnoise(vec2(vUv.x*12.,flow*1.9))*.4;
        // Crisp glassy core at start, breaking into frothy aerated droplets toward apex & fall
        float breakUp=smoothstep(.18,.88,vUv.y);
        float streamMask=mix(core,core*smoothstep(.26,.78,froth),breakUp*.82);
        float ends=smoothstep(0.,.05,vUv.y)*(1.-smoothstep(.92,1.,vUv.y));
        float sparkle=pow(froth,4.5)*(1.1+1.8*vSpec);
        vec3 waterCol=mix(vec3(.78,.90,.98),vec3(1.,1.,1.),clamp(.35+froth*.45+sparkle*.6,0.,1.));
        vec3 nightMul=mix(vec3(1.),vec3(.24,.23,.22),uEvening);
        float alpha=uSprayFade*clamp(streamMask*ends*(.46+.30*froth+.35*sparkle),0.,.78)*mix(1.,.65,uEvening);
        if(alpha<.015) discard;
        gl_FragColor=vec4(waterCol*nightMul,alpha);
      }`
  });
  fountainGroup.add(new T.Mesh(ribbonGeo,ribbonMat));

  // 2. Fine sparkling spray droplets (48 * 240 = 11,520 crisp water beads)
  const dropCount=JETS*240;
  const dropGeo=new T.BufferGeometry();
  const dropData=new Float32Array(dropCount*4); // (angle, phase, seed1, seed2)
  for(let i=0;i<dropCount;i++){
    const s1=Math.sin(i*172.89+1.3);
    const s2=Math.cos(i*91.37+2.7);
    dropData[i*4]=(i%JETS)*Math.PI*2/JETS;
    dropData[i*4+1]=((i*137)%dropCount)/dropCount;
    dropData[i*4+2]=s1;
    dropData[i*4+3]=s2;
  }
  dropGeo.setAttribute('position',new T.BufferAttribute(new Float32Array(dropCount*3),3));
  dropGeo.setAttribute('aDrop',new T.BufferAttribute(dropData,4));
  dropGeo.boundingSphere=new T.Sphere(new T.Vector3(0,1.2,0),11);
  const drops=new T.Points(dropGeo,new T.ShaderMaterial({
    uniforms:{time, uSprayFade, uEvening: envUniforms.uEvening},transparent:true,depthWrite:false,
    vertexShader:`
      uniform float time;
      attribute vec4 aDrop;
      varying float vAlpha;
      varying float vGlint;
      void main(){
        float a=aDrop.x, ph=aDrop.y, s1=aDrop.z, s2=aDrop.w;
        float t=fract(ph+time*(.88+s1*.07));
        float spread=pow(t,1.15);
        float r=9.16-t*(2.38+.36*s1)+s2*.14*spread;
        float peak=1.72+.20*cos(3.*a)+s1*.16;
        float h=mix(.31,.20,t)+4.*t*(1.-t)*peak+s2*.09*spread;
        a+=(.018*s2+.008*sin(time*1.7+s1*9.))*spread;
        vec4 mv=modelViewMatrix*vec4(r*cos(a),h,-r*sin(a),1.);
        gl_Position=projectionMatrix*mv;
        float size=(22.+16.*abs(s1))/max(1.,-mv.z);
        gl_PointSize=clamp(size,1.1,3.5);
        float glint=pow(.5+.5*sin(time*14.+ph*90.+s1*30.),4.);
        vGlint=glint;
        vAlpha=(.34+.42*abs(s2)+.30*glint)*smoothstep(0.,.08,t)*(1.-smoothstep(.90,1.,t));
      }`,
    fragmentShader:`
      uniform float uSprayFade;
      uniform float uEvening;
      varying float vAlpha;
      varying float vGlint;
      void main(){
        float d=length(gl_PointCoord-.5);
        float soft=1.-smoothstep(.12,.5,d);
        vec3 col=mix(vec3(.86,.95,1.),vec3(1.,1.,1.),.45+.55*vGlint)*mix(vec3(1.),vec3(.25,.24,.23),uEvening);
        gl_FragColor=vec4(col,uSprayFade*vAlpha*soft*mix(1.,.62,uEvening));
      }`
  }));
  fountainGroup.add(drops);

  // 3. Soft sunlit water-mist halo drifting around the upper arc & landing zone
  const mistCount=JETS*56;
  const mistGeo=new T.BufferGeometry();
  const mistData=new Float32Array(mistCount*4);
  for(let i=0;i<mistCount;i++){
    mistData[i*4]=(i%JETS)*Math.PI*2/JETS;
    mistData[i*4+1]=((i*89)%mistCount)/mistCount;
    mistData[i*4+2]=Math.sin(i*63.17);
    mistData[i*4+3]=Math.cos(i*41.93);
  }
  mistGeo.setAttribute('position',new T.BufferAttribute(new Float32Array(mistCount*3),3));
  mistGeo.setAttribute('aMist',new T.BufferAttribute(mistData,4));
  mistGeo.boundingSphere=new T.Sphere(new T.Vector3(0,1.2,0),11);
  const mist=new T.Points(mistGeo,new T.ShaderMaterial({
    uniforms:{time, uSprayFade, uEvening: envUniforms.uEvening},transparent:true,depthWrite:false,
    vertexShader:`
      uniform float time;
      attribute vec4 aMist;
      varying float vAlpha;
      void main(){
        float a=aMist.x, ph=aMist.y, s1=aMist.z, s2=aMist.w;
        float t=fract(ph+time*(.52+s1*.08));
        float r=9.16-t*2.38+s1*.28*t;
        float peak=1.72+.20*cos(3.*a);
        float h=mix(.31,.22,t)+4.*t*(1.-t)*peak+.16*t*abs(s2);
        a+=.032*s2*t;
        vec4 mv=modelViewMatrix*vec4(r*cos(a),h,-r*sin(a),1.);
        gl_Position=projectionMatrix*mv;
        gl_PointSize=clamp((120.+90.*t)/max(1.5,-mv.z),4.,24.);
        vAlpha=.095*smoothstep(.15,.55,t)*(1.-smoothstep(.75,1.,t));
      }`,
    fragmentShader:`
      uniform float uSprayFade;
      uniform float uEvening;
      varying float vAlpha;
      void main(){
        float d=length(gl_PointCoord-.5)*2.;
        float a=uSprayFade*exp(-d*d*3.2)*vAlpha*mix(1.,.45,uEvening);
        if(a<.004) discard;
        gl_FragColor=vec4(vec3(.92,.97,1.)*mix(vec3(1.),vec3(.22,.22,.24),uEvening),a);
      }`
  }));
  fountainGroup.add(mist);

  // 4. Lively bouncing splash crowns at each jet's landing spot (r = 6.78, y = 0.20)
  const splashCount=JETS*64;
  const splashGeo=new T.BufferGeometry();
  const splashData=new Float32Array(splashCount*4);
  for(let i=0;i<splashCount;i++){
    splashData[i*4]=(i%JETS)*Math.PI*2/JETS;
    splashData[i*4+1]=((i*53)%splashCount)/splashCount;
    splashData[i*4+2]=((Math.floor(i/JETS)*29+(i%JETS)*13)%64)/64*Math.PI*2; // radial splash azimuth
    splashData[i*4+3]=Math.abs(Math.sin(i*113.7)); // speed/height seed
  }
  splashGeo.setAttribute('position',new T.BufferAttribute(new Float32Array(splashCount*3),3));
  splashGeo.setAttribute('aSplash',new T.BufferAttribute(splashData,4));
  splashGeo.boundingSphere=new T.Sphere(new T.Vector3(0,.5,0),11);
  const splashes=new T.Points(splashGeo,new T.ShaderMaterial({
    uniforms:{time, uSprayFade, uEvening: envUniforms.uEvening},transparent:true,depthWrite:false,
    vertexShader:`
      uniform float time;
      attribute vec4 aSplash;
      varying float vAlpha;
      void main(){
        float a=aSplash.x, ph=aSplash.y, dir=aSplash.z, spd=aSplash.w;
        float t=fract(ph+time*(1.65+.55*spd));
        vec2 center=vec2(cos(a),-sin(a))*6.78;
        float rad=(.04+.38*t)*(.55+.65*spd);
        vec2 xz=center+vec2(cos(dir),sin(dir))*rad;
        float h=.205+4.*t*(1.-t)*(.12+.26*spd);
        vec4 mv=modelViewMatrix*vec4(xz.x,h,xz.y,1.);
        gl_Position=projectionMatrix*mv;
        gl_PointSize=clamp((26.+16.*spd)/max(1.,-mv.z),1.2,4.2);
        vAlpha=(.58+.32*spd)*smoothstep(0.,.12,t)*(1.-smoothstep(.68,1.,t));
      }`,
    fragmentShader:`
      uniform float uSprayFade;
      uniform float uEvening;
      varying float vAlpha;
      void main(){
        float d=length(gl_PointCoord-.5);
        float soft=1.-smoothstep(.1,.5,d);
        gl_FragColor=vec4(vec3(.95,.98,1.)*mix(vec3(1.),vec3(.24,.23,.22),uEvening),uSprayFade*vAlpha*soft*mix(1.,.60,uEvening));
      }`
  }));
  fountainGroup.add(splashes);

  return (dt,camera)=>{
    time.value+=dt;
    if(fountainOn.value) waterTime.value=time.value;
    if(Math.hypot(camera.position.x-141,camera.position.z+40.95)<95){
      for(const update of flags) update(time.value);
    }
    const distance = camera.position.distanceTo(fountainGroup.position);
    const height = T.MathUtils.smoothstep(camera.position.y, 4, 55);
    uSprayFade.value = 1 - T.MathUtils.smoothstep(distance, 52 + 18*height, 78 + 28*height);
    fountainGroup.visible = !!fountainOn.value && uSprayFade.value > 0;
  };
}

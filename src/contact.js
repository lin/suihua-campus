import * as T from 'three';
import site from './data/satellite_camera.json';

// Rasterize only narrow strips along the actual edges. Each byte encodes
// ground level and proximity. The bridge has no walls at ground level.
function contacts(){
  const w=4096,h=2048,k=8,bytes=new Uint8Array(w*h).fill(128);
  function segment([x,y,b],[u,v]){
    const dx=u-x,dy=v-y,sq=dx*dx+dy*dy;
    if(!sq)return;
    const r=2.8;
    const x0=Math.max(0,Math.floor((256+Math.min(x,u)-r)*k));
    const x1=Math.min(w,Math.ceil((256+Math.max(x,u)+r)*k));
    const y0=Math.max(0,Math.floor((64+Math.min(y,v)-r)*k));
    const y1=Math.min(h,Math.ceil((64+Math.max(y,v)+r)*k));
    for(let j=y0;j<y1;j++)for(let i=x0;i<x1;i++){
      const a=(i+.5)/k-256-x,c=(j+.5)/k-64-y;
      const t=Math.min(1,Math.max(0,(a*dx+c*dy)/sq));
      const d=Math.sqrt((a-dx*t)**2+(c-dy*t)**2);
      const f=Math.round(127*(1-d/r));
      if(f>Math.abs(bytes[j*w+i]-128))bytes[j*w+i]=128+(b>1?f:-f);
    }
  }
  for(const [name,points] of Object.entries(site.outlines)){
    if(name.startsWith('G3_Tech_'))continue;
    points.forEach((p,i)=>{
      const q=points[(i+1)%points.length];
      if(name==='Utility_Bathhouse' && i===0) {
        // The first two bays on the west elevation open onto the courtyard.
        segment([p[0]+7.5,p[1],p[2]],q);
        segment([p[0]+1.9,p[1],p[2]],[p[0]+1.9,p[1]+7.7]);
      }else if(name==='G3_Teaching' && i===2){
        segment(p,[-167.59,p[1]]);
        segment([-168.91,p[1],p[2]],q);
      }else segment(p,q);
    });
  }
  const tex=new T.DataTexture(bytes,w,h,T.RedFormat);
  tex.magFilter=tex.minFilter=T.LinearFilter;
  tex.needsUpdate=true;
  return tex;
}

export function installContact(campus,power){
  const distance=contacts(),seen=new Set();
  const [[,y0,base],[x], [,end]]=site.outlines.G3_Teaching;
  const pitch=(end-y0)*.91/15;
  const front=new T.Vector4(x,y0,base,pitch);
  campus.traverse(({material:m})=>{
    if(!m || seen.has(m) || !/^Mat_(ArcadePlaster21|Main_Plinth|Main_TrimWhite|G1Panels|Bldg_|Wing_Wall|SeniorMasonry|Granite_Steps|Lawn_|Plaza_|Ground_Base|Footpath_|West_Road|Road_Asphalt|Square_|DormTread)/.test(m.name))return;
    seen.add(m);
    const previous=m.onBeforeCompile,key=m.customProgramCacheKey();
    m.customProgramCacheKey=()=>key+'-contact15';
    m.onBeforeCompile=(shader,renderer)=>{
      previous.call(m,shader,renderer);
      Object.assign(shader.uniforms,{wallDist:{value:distance},localPower:power,seniorFront:{value:front}});
      shader.vertexShader='varying vec3 wallPos;\n'+shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\nwallPos=(modelMatrix*vec4(position,1.)).xyz;');
      shader.fragmentShader=`
        uniform sampler2D wallDist;
        uniform float localPower;
        uniform vec4 seniorFront;
        varying vec3 wallPos;
      `+shader.fragmentShader.replace('#include <opaque_fragment>',`
        if(wallPos.y<5.6){
          vec2 siteXY=vec2(wallPos.x,-wallPos.z);
          float packedD=texture2D(wallDist,(siteXY+vec2(256.,64.))/vec2(512.,256.)).r*255.;
          float height=wallPos.y-1.2*step(128.,packedD);
          float dist=2.8*(1.-abs(packedD-128.)/127.);
          float farFade=1.-smoothstep(26.,65.,length(cameraPosition-wallPos));
          float nearWall=1.-smoothstep(.08,1.8,dist);
          float upFacing=abs(inverseTransformDirection(normal,viewMatrix).y);
          float fall=mix(max(height-.05,0.),max(dist-.055,0.),upFacing);
          float shade=(.47*exp(-fall*12.)+.22*exp(-fall*1.9))*nearWall;
          shade*=1.-smoothstep(.16,.73,height*upFacing);
          float s=siteXY.x+siteXY.y;
          float dirt=clamp(.57+.19*sin(3.7*s)+.13*sin(11.1*s+height*18.)+.08*sin(s*39.),0.,1.);
          float dust=(1.-upFacing)*nearWall*(1.-smoothstep(.02,.17+.42*dirt,height))*dirt;
          outgoingLight*=1.-farFade*(vec3(shade)+dust*vec3(.14,.18,.23));
          // Warm spill along the two legs of the sheltered passage (V268 4.0m widened 6-pillar 5-bay layout).
          if(siteXY.x < -157. && siteXY.x > -172. && siteXY.y>63. && siteXY.y<86.){
            vec2 ns=siteXY-vec2(-168.10,67.65);
            ns.y-=3.6*clamp(floor(ns.y/3.6+.5),0.,3.);
            vec2 ns5=siteXY-vec2(-168.10,82.04);
            vec2 ew=siteXY-vec2(-162.34,82.04);
            float r2=min(min(dot(ns,ns),dot(ns5,ns5)),dot(ew,ew));
            float spread=1.45+.29*abs(4.7-wallPos.y);
            float light=exp(-r2/(spread*spread))*(1.-smoothstep(4.8,5.5,wallPos.y));
            outgoingLight+=light*vec3(1.,.88,.68)*(.106+.19*localPower);
            float colX=abs(abs(siteXY.x+168.10)-1.73);
            float colY5=abs(siteXY.y-65.85-3.6*clamp(floor((siteXY.y-65.85)/3.6+.5),0.,4.));
            float colY=min(colY5,abs(siteXY.y-83.83));
            float edge=max(colX,colY);
            outgoingLight*=1.-.38*exp(-max(edge-.31,0.)*5.)*(1.-smoothstep(1.27,1.95,wallPos.y));
          }
          if(siteXY.x > -170.14 && siteXY.x < -161.4 && abs(siteXY.y-63.3)<2.05){
            outgoingLight+=vec3(.12,.107,.08)*(.75+localPower)*exp(-.24*abs(siteXY.y-63.3));
          }
          vec2 court=siteXY-seniorFront.xy;
          float slot=court.y/seniorFront.w;
          float dy=wallPos.y-seniorFront.z;
          if(court.x>-.15 && court.x<7. && slot>0. && slot<15.){
            float gate=abs(court.y-seniorFront.w*4.5);
            float under=(1.-smoothstep(4.9,6.5,gate))*(1.-smoothstep(1.2,4.4,court.x));
            float column=length(vec2(court.x-3.1,gate-4.8));
            outgoingLight*=1.-.37*under-.39*exp(-max(column-.26,0.)*6.)*(1.-smoothstep(.5,1.,dy));
            float cone=.62+max(0.,court.x)*.21;
            float stripe=1.-smoothstep(.2*cone,cone,abs(fract(slot)-.5)*seniorFront.w);
            float light=(.28+.72*stripe)*smoothstep(4.,4.5,gate)*exp(-.54*abs(court.x-1.15));
            light*=(.16+.84*upFacing)*(1.-smoothstep(.24,1.36,dy));
            float porch=exp(-.14*pow(abs(court.x-2.2),2.)-.048*gate*gate)*(1.-smoothstep(3.45,3.8,dy));
            outgoingLight+=localPower*vec3(.97,.81,.57)*(.19*light+.16*porch);
          }
        }
        ${m.name==='Mat_Main_Plinth'?`
          if(wallPos.y>4.95 && wallPos.y<5.87 && wallPos.x>-170. && wallPos.x< -159.45 &&
             wallPos.z< -65.45 && wallPos.z> -83.6){
            vec2 stone=vec2(wallPos.x+wallPos.z,wallPos.y-5.);
            vec2 grid=stone/vec2(1.24,.425);
            grid.x+=.5*floor(grid.y);
            vec2 seam=abs(fract(grid+.5)-.5)*vec2(1.24,.425);
            vec2 aa=max(fwidth(stone),vec2(.002));
            float grout=min(smoothstep(.003,.004+aa.x,seam.x),smoothstep(.003,.004+aa.y,seam.y));
            float fleck=fract(sin(dot(floor(stone*53.),vec2(17.31,73.57)))*1248.);
            float slab=fract(sin(dot(floor(grid),vec2(51.19,17.03)))*728.);
            outgoingLight*=vec3(1.24,1.13,1.01)*(.84+.12*slab+.09*fleck)*(.66+.34*grout);
            outgoingLight*=.76+.24*smoothstep(5.,5.17,wallPos.y);
          }
        `:''}
        ${m.name==='Mat_ArcadePlaster21'?`
          vec2 plaster=vec2(wallPos.x+wallPos.z,wallPos.y);
          float grain=fract(sin(dot(floor(plaster*110.),vec2(12.9898,78.233)))*43758.5453);
          float joint=abs(fract(wallPos.y/.62)-.5);
          outgoingLight*=.96+.08*grain-.12*(1.-smoothstep(.002,.014,joint));
          outgoingLight*=.79+.21*smoothstep(1.7,2.18,wallPos.y);
        `:''}
        #include <opaque_fragment>
      `);
    };
  });
}

import drains310 from '../../scripts/g1_drains310.json';
import {addRural, enhanceOutskirtsMaterials} from './outdoor240.js';
import square231 from '../../scripts/square231.json';
import g1Pots from '../../scripts/g1_pots220.json';
import bins from '../../scripts/bins174.json';
import { plant } from './vegetation.js';
import { groundFinish } from './ground.js';
import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
import layout from '../../scripts/layout_overrides.json';
import buildingNames from './data/building_names.json';

const placeName = (key, fallback = '') =>
  buildingNames.buildings[key]?.displayName ??
  buildingNames.landmarks[key]?.displayName ??
  fallback;

import flags from '../../scripts/flags35.json';
import relief from '../../scripts/satellite_camera.json';
import site from '../../scripts/site_2010.json';
import imageToSite from '../../scripts/image_to_site.json';
import satelliteURL from '../../references/satelite-2010.png?url';
import calibration from '../../scripts/view_calibration.json';
import northURL from '../../references/卫星图-2010-正北方向.png?url';
import birdURL from '../../references/全校鸟瞰图-2012年.webp?url';
const {bird,north,validation}=calibration;
const birdImage=new Image(), northImage=new Image();
birdImage.src=birdURL;
northImage.src=northURL;
import julyURL from '../../references/satelite-2018-07-01.png?url';
import july from '../../scripts/satellite_2018.json';
const satellite=new Image(), julyImage=new Image();
julyImage.src=julyURL;
satellite.src=satelliteURL;
const blend=document.querySelector('#blend');
blend.value=Math.max(0,Math.min(100,Number(new URLSearchParams(location.search).get('overlay'))||0));
const views = {
  apron296:[-65,21,36,35,'西侧台阶草坪'],
  avenue295:[-77.25,44,48,27,'主路两级坡'],
  bins:[27,56,177,116,'垃圾桶分布'],
  square229:[-115,36,108,89,'高三广场花坛与自行车'],
  potsG1:[78,50,66,122,'高一楼北侧盆花'],
  binsG1:[81,46,73,107,'高一楼北侧垃圾桶'],
  books:[layout.sculpture_plaza.cx,layout.sculpture_plaza.cy,62,60,'雕塑广场'],
  sail:[layout.sculpture_plaza.cx,layout.sculpture_plaza.cy,38,30,'帆船雕塑'],
  north95:[-189,108,39,53,'北门小棚与寝室旁公厕'],
  service93:[-151,142,70,46,'热水房、烟囱与超市'],
  coal:[-177,151,60,59,'锅炉房煤场'],
  library260:[-116.735,114.4,22,13,'图书馆凹口与屋顶'],
  service247:[-118,130,69,66,'图书馆与大食堂'],
  library:[-119,108,93,48,'图书馆与体育馆'],
  lawns225:[-113.5,125,74,35,'大食堂与两馆绿带'],
  brick225:[-168.5,10.7,33,21,'高三楼西侧铺砖'],
  mess:[-106,147,76,55,'大食堂、超市与寝室'],
  av302:[-163,100.5,55,43,'阶梯教室'],
  service:[-134,131,143,101,'生活区'],
  dining:[-188,16,47,29,'餐厅平地与高三北端台阶'],
  gym:[-90,99,58,51,'体育馆'],
  gymRail:[-64.56,88,14,9,'体育馆台阶扶手'],
  dormRail:[-64.56,120.5,14,9,'高三寝室台阶扶手'],
  street:[-48,-36,133,66,'正门外人行道'],
  courts:[-5,142,115,60,'篮球场'],
  avenue:[-4,40,200,76,"高一主路"],
  axis:[77,28,129,116,'主楼中线'],
  senior:[-161,42,52,62,"高三楼"],
  flags:[(flags.cx+layout.main_teaching_building.cx)/2,flags.cy,56,34,'南门旗杆'],
  gap:[98,(relief.outlines.north_end_block[2][1]+relief.outlines.art[0][1])/2,56,42,'楼间距'],
  tech318:[-117.045,71.8,25,18,'科技楼正门'],
  strip:[-84,40,51,79,'广场台阶'],
  northWC:[-185,102,32,36,"高三公厕"],
  wc:[149,145,65,42,'公厕入口'],
  position:[5,-27,485,436,'鸟瞰机位'],
  bird:[0,0,1200,675,'2012 鸟瞰'],
  north:[0,0,1118*.35,1406*.35,'2010 正北'],
  arcade:[-161,72,42,31,"连廊入口"],
  corridor:[-139,65,95,65,'高三连廊'],
  park232:[0,85,144,82,'中心草坪路缘石'],
  life242:[42,14,8,5,'多彩生活'],
  park:[1,66,195,127,'中心公园'],
  curbs:[layout.track_field.cx+32,81,32,45,'跑道南侧路缘石'],
  roof235:[-129,95,148,176,'高三楼与图书馆屋顶'],
  wall234:[193,59,106,218,'操场南侧砖墙'],
  field:[172,65,122,212,'跑道与公厕'],
  westRoad:[72,-10,141,60,"西墙水泥路"],
  rampTrees:[-71.1,1,19,14,'西坡柳树'],
  bend:[-80,4,61,55,'围墙转折'],
  approach:[-2,-4,96,105,"正门通道"],
  portal:[-1,-9,82,46,'正门细部'],
  gate:[5,-1,310,106,'正门沿线'],
  artSouth:[layout.art_building.cx+6,layout.art_building.cy-6.5,32,23,'艺术楼南门'],
  art:[94,133,69,80,placeName('art_building','艺术楼')],
  main:[100,40,87,139,placeName('main_teaching_building','主教学楼')],
  all: [8,65,464,244,'全校'],
  west: [-143,92,163,181,'北侧生活区'],
  shops321: [-267,19,81,35,'校外商服'],
  street321: [-34,65,565,295,'全校及商服'],
  estate239: [-246,55,175,153,'寝室外街区'],
  dorm: [-185,43,62,80,'高一寝室'],
};
const params = new URLSearchParams(location.search);
const year=document.querySelector('#year');
let useJuly=params.get('year')==='2018';
const isJuly=()=>useJuly && !['north','bird'].includes(view);
const sourceName=()=>isJuly()?'2018-07-01 卫星图':'2010 卫星图';
year.onclick=()=>{
  useJuly=!useJuly;
  const url=new URL(location.href);
  if(useJuly)url.searchParams.set('year','2018');
  else url.searchParams.delete('year');
  history.replaceState(null,'',url);
  if(!+blend.value)blend.value=65;
  if(mode==='trial')changeMode('sat');
  reset(view);
};
const angle=document.querySelector('#angle');
let mode=params.get('camera') || 'auto';
const trial=document.querySelector('#trial');
const oblique=()=>mode==='sat'||(mode==='trial'&&!isJuly())||(mode==='auto' && +blend.value>0);
function angleLabel(){
  angle.hidden=view==='bird';
  year.hidden=['bird','north'].includes(view);
  year.setAttribute('aria-pressed',String(isJuly()));
  trial.hidden=angle.hidden||isJuly();
  angle.setAttribute('aria-pressed',String(oblique()));
  trial.setAttribute('aria-pressed',String(mode==='trial'));
  angle.textContent=oblique()?(mode==='trial'?'卫星斜视':isJuly()?'估算斜视 ≈'+Math.round(july.tilt)+'°':'卫星斜视 '+relief.tilt.toFixed(1)+'°'):'垂直俯视';
  document.querySelector('#source').textContent=view==='bird'?'2012 鸟瞰图':sourceName();
}
function changeMode(value){
  mode=value;
  const url=new URL(location.href);
  url.searchParams.set('camera',mode);
  history.replaceState(null,'',url);
  angleLabel();resize();
}
angle.onclick=()=>changeMode(oblique()?'top':'sat');
trial.onclick=()=>changeMode(mode==='trial'?'sat':'trial');
let view = Object.hasOwn(views,params.get('view')) ? params.get('view') : 'all';
if(!params.has('overlay') && (isJuly()||['bird','north'].includes(view))) blend.value=55;
const canvas=document.querySelector('#map'), status=document.querySelector('#status');
const ctx=canvas.getContext('2d');
const renderer=new T.WebGLRenderer({antialias:true});
renderer.shadowMap.enabled=true;
renderer.shadowMap.type=T.PCFSoftShadowMap;
const scene=new T.Scene(), camera=new T.OrthographicCamera(-1,1,1,-1,1,700);
camera.up.set(0,0,-1);
scene.background=new T.Color(0xd9dfd4);
scene.add(new T.HemisphereLight(0xfffefe,0xbabfab,1.85));
const sun=new T.DirectionalLight(0xfff2dc,2.25);
sun.position.set(-110,340,60);
sun.target.position.set(0,0,-60);
sun.castShadow=true;
sun.shadow.mapSize.setScalar(Math.min(4096,renderer.capabilities.maxTextureSize));
Object.assign(sun.shadow.camera,{left:-265,right:265,top:265,bottom:-265,near:5,far:700});
sun.shadow.camera.updateProjectionMatrix();
sun.shadow.bias=-.00016;
scene.add(sun,sun.target);
const loader=new GLTFLoader();
const BASE = import.meta.env.BASE_URL;
const draco=new DRACOLoader().setDecoderPath(`${BASE}draco/`).setDecoderConfig({type:'js'}).setWorkerLimit(1);
const ktx2=new KTX2Loader().setTranscoderPath(`${BASE}basis/`).detectSupport(renderer);
loader.setDRACOLoader(draco);
loader.setKTX2Loader(ktx2);
const trees=new T.Group();
scene.add(trees);
const wingLabels=Object.entries(layout.buildings_wings).flatMap(([key,b])=>{
  if(/Connector|Front/.test(key)) return [];
  const title=placeName(key, b.名称.slice(2));
  return [[b.cx,b.cy,title,key]];
});
const labelAt=({cx,cy},key,fallback='')=>[cx,cy,placeName(key,fallback),key];
const labels=[...wingLabels,labelAt(layout.main_teaching_building,'main_teaching_building','主教学楼'),
  labelAt(flags,'flags','旗杆'),labelAt(layout.art_building,'art_building','艺术楼'),[84,148,placeName('auditorium','演播厅'),'auditorium'],
  labelAt(layout.basketball_zone,'basketball_zone','篮球场'),labelAt(layout.track_field,'track_field','运动场'),
  labelAt(layout.sculpture_plaza,'sculpture_plaza','雕塑广场'),[-1.5,-8.79,placeName('main_gate','正门'),'main_gate'],[...site.northGate,placeName('north_gate','北门'),'north_gate']];
const wings=layout.buildings_wings;
const dorm=wings.G1_Dorm;
const doors=Object.entries(site.dormBays).map(([i,label])=>[dorm.cy-dorm.l/2+(Number(i)+.5)*dorm.l/16,label]);
let cx,cy,zoom,scale,ready=false;
const enabled=id=>document.getElementById(id).getAttribute('aria-pressed')==='true';
function reset(key) {
  if(key!==view && ['bird','north'].includes(key) && +blend.value===0)blend.value=55;
  view=key;
  angleLabel();
  document.querySelector('#percent').textContent=blend.value+'%';
  [cx,cy]=views[key];
  zoom=1;
  document.querySelectorAll('[data-view]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.view===key));
  const url=new URL(location.href);
  url.searchParams.set('view',key);
  url.searchParams.set('overlay',blend.value);
  history.replaceState(null,'',url);
  resize();
}

// Plate coordinates in metres on the rectified display. Each row acts on
// (Blender X, Y, elevation, 1). Both WebGL and canvas use these same rows.
function plate(){
  if(view==='bird'){
    const row=(r,factor)=>[...r.map(a=>factor*a),-factor*r.reduce((sum,a,i)=>sum+a*bird.position[i],0)];
    const [right,down,forward]=bird.rotation;
    return [row(right,bird.focal),row(down,-bird.focal),row(forward,1)];
  }
  const {dx,dy,k=0}=!oblique()?{dx:0,dy:0}:isJuly()?july:mode==='trial'?validation.trial:relief;
  if(view==='north'){
    const [a,b,c,d,e,f]=north.matrix, det=a*d-b*c;
    const row=(x,y,offset)=>[x,y,x*dx+y*dy-k*offset,offset];
    const u=.35*d/det,v=-.35*c/det,t=.35*b/det,q=-.35*a/det;
    return [row(u,v,-u*e-v*f-559*.35),row(t,q,-t*e-q*f+703*.35),[0,0,-k,1]];
  }
  return [[1,0,dx,0],[0,1,dy,0],[0,0,-k,1]];
}
function draw(){
  if(!ready)return;
  const w=canvas.width,h=canvas.height, ratio=w/canvas.clientWidth;
  const [, ,spanX,spanY]=views[view];
  scale=zoom*Math.min(w/spanX,h/spanY);
  const halfW=w/(2*scale),halfH=h/(2*scale);
  const [u,v,den]=plate();
  // Rows use (X,Y,H,1); WebGL uses (X,H,-Y,1). Keep the same perspective
  // denominator for the photograph, 3D geometry, labels and ground outlines.
  const gl=r=>[r[0],r[2],-r[1],r[3]];
  const clip=(r,c,span)=>gl(r.map((a,i)=>(a-c*den[i])/span));
  const depth=view==='bird'?den.map((a,i)=>a-(i===3?10:0)):[0,0,-.01,0];
  const transform=new T.Matrix4().set(...clip(u,cx,halfW),...clip(v,cy,halfH),...gl(depth),...gl(den));
  const ray=new T.Vector3(u[0],u[1],u[2]).cross(new T.Vector3(v[0],v[1],v[2])).normalize();
  if(view==='bird'){
    const [x,y,h]=bird.position;
    camera.position.set(x,h,-y);
    camera.lookAt(x-ray.x,h-ray.z,-y+ray.y);
  }else{
    camera.position.set(350*ray.x,350*ray.z,-350*ray.y);
    camera.lookAt(0,0,0);
  }
  camera.updateMatrixWorld();
  camera.projectionMatrix.multiplyMatrices(transform,camera.matrixWorld);
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  trees.visible=enabled('trees');
  renderer.setSize(w,h,false);
  renderer.render(scene,camera);
  ctx.drawImage(renderer.domElement,0,0);
  ctx.save();
  ctx.textBaseline='middle';
  ctx.scale(ratio,ratio);
  const W=w/ratio,H=h/ratio,px=scale/ratio;
  const X=x=>W/2+(x-cx)*px,Y=y=>H/2-(y-cy)*px;
  function project(x,y,h=0){
    const dot=r=>(r[0]*x+r[1]*y+r[2]*h+r[3])/(den[0]*x+den[1]*y+den[2]*h+den[3]);
    return [X(dot(u)),Y(dot(v))];
  }
  const font=Math.max(10,Math.min(16,px*3.6));
  function tag(x,y,title,bg='#102f39df',size=font){
    ctx.font='600 '+size+'px system-ui';
    const width=ctx.measureText(title).width+size;
    ctx.beginPath();
    ctx.roundRect(x-width/2,y-size*.83,width,size*1.66,5);
    ctx.fillStyle=bg;
    ctx.fill();
    ctx.fillStyle='white';
    ctx.textAlign='center';
    ctx.textBaseline='middle';
    ctx.fillText(title,x,y);
  }
  const special=view==='bird'||view==='north';
  if(+blend.value){
    ctx.save();
    ctx.globalAlpha=Number(blend.value)/100;
    if(special){
      ctx.drawImage(view==='bird'?birdImage:northImage,X(-spanX/2),Y(spanY/2),spanX*px,spanY*px);
    }else{
      const [a,b,c,d,e,f]=isJuly()?july.imageToSite:imageToSite;
      ctx.transform(px*a,-px*b,px*c,-px*d,X(e),Y(f));
      ctx.drawImage(isJuly()?julyImage:satellite,0,0);
    }
    ctx.restore();
  }
  if(view==='avenue295' && enabled('names')){
    ctx.save();
    ctx.strokeStyle='#00726b';
    ctx.lineWidth=2;
    for(const [x,z] of [[-96,1.63],[-86,.84],[-68.5,.84],[-58.5,.055]]){
      ctx.beginPath();
      ctx.moveTo(...project(x,Math.min(36.5,36.014-(x+64)*.486/28),z));
      ctx.lineTo(...project(x,51.5-Math.max(0,x+64)*1.7145/83,z));
      ctx.stroke();
    }
    ctx.restore();
    for(const [x,z,label] of [[-91,1.235,'北坡 7.9%'],[-77.25,.84,'水平平台 17.5 m'],[-63.5,.4475,'南坡 7.85%']])
      tag(...project(x,44,z),label,'#075959ed',13);
  }
  if(enabled('walls')){
    ctx.save();
    ctx.lineJoin='round';
    ctx.setLineDash(px<4?[3,2]:[5,4]);
    for(const [name,points] of Object.entries(relief.outlines)){
      if(name==='Library' && view==='library260')continue;
      ctx.beginPath();
      points.forEach((p,i)=>i?ctx.lineTo(...project(...p)):ctx.moveTo(...project(...p)));
      ctx.closePath();
      ctx.lineWidth=px<4?2.1:2.8;
      ctx.strokeStyle='#462b0977';ctx.stroke();
      ctx.lineWidth=px<4?1.2:1.65;ctx.strokeStyle='#ffcf65';ctx.stroke();
      if(name==='hallDoor' && px>5){
        const a=project(...points[0]),b=project(...points[1]);
        ctx.save();ctx.setLineDash([]);ctx.strokeStyle='#ffb632';ctx.lineWidth=3;
        ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.stroke();ctx.restore();
      }
    }
    ctx.restore();
    if(view==='portal'){
      // Gate-local east faces, along the 8 degree fence.
      const east=(x,y)=>project(-1.5+.990268*x+.139173*y,-8.78919-.139173*x+.990268*y);
      ctx.save();
      ctx.setLineDash([]);
      ctx.strokeStyle='#00ffeb';
      ctx.lineWidth=2;
      ctx.beginPath();
      ctx.moveTo(...east(18.75,.70));
      ctx.lineTo(...east(26.44,.70));
      ctx.stroke();
      tag(...east(22,3),'右门房与翼墙东沿', '#095262ed',12);
      for(const x of [-9.21,18.36]){
        ctx.beginPath();
        ctx.arc(...east(x,0),Math.max(4,.38*px),0,2*Math.PI);
        ctx.stroke();
      }
      ctx.restore();
    }
    if(view==='approach'){
      ctx.save();
      for(const line of [...relief.gateEdges,relief.gateAxis]){
        ctx.setLineDash([8,5]);
        ctx.beginPath();
        line.forEach(([x,y],i)=>i?ctx.lineTo(...project(x,y)):ctx.moveTo(...project(x,y)));
        ctx.strokeStyle='#13373c99';ctx.lineWidth=3;ctx.stroke();
        ctx.strokeStyle=line===relief.gateAxis?'#ffe075':'#52faff';ctx.lineWidth=1.6;ctx.stroke();
      }
      ctx.restore();
      if(W>440)tag(W-105,H-83,'进校方向向右偏 '+relief.gateAngle+'°','#095262ed',12);
    }
    if((view==='library260' || (['service','coal','west','library','mess','lawns225','av302'].includes(view) && oblique() && +blend.value))){
      ctx.save();
      ctx.setLineDash([6,4]);
      for(const [key,height] of Object.entries(relief.serviceEaves)){
        if(view==='av302' && key!=='AudioVisual_Bldg')continue;
        if(key==='AudioVisual_Bldg'){
          for(const [west,east,h] of [[85.5,111.75,9.96],[111.75,115.5,6.16]]){
            ctx.beginPath();
            ctx.moveTo(...project(-170.5,west,h));
            ctx.lineTo(...project(-155.5,west,h));
            ctx.lineTo(...project(-155.5,east,h));
            ctx.lineTo(...project(-170.5,east,h));
            ctx.closePath();
            ctx.strokeStyle='#163943bb';ctx.lineWidth=3;ctx.stroke();
            ctx.strokeStyle='#56faff';ctx.lineWidth=1.6;ctx.stroke();
          }
          continue;
        }
        const z=relief.outlines[key][0][2]+height;
        ctx.beginPath();
        const line=key==='Library'?relief.libraryEaves:relief.outlines[key].map(([x,y])=>[x,y,z]);
        line.forEach((p,i)=>i?ctx.lineTo(...project(...p)):ctx.moveTo(...project(...p)));
        ctx.closePath();
        ctx.strokeStyle='#163943bb';ctx.lineWidth=3;ctx.stroke();
        ctx.strokeStyle='#56faff';ctx.lineWidth=1.6;ctx.stroke();
      }
      ctx.restore();
      if(W>440)tag(W-90,H-81,'青色虚线 · 墙顶投影','#095262ed',12);
    }
    if(view==='av302' && !oblique()){
      tag(X(-163),Y(113.6),'东端一层');
      tag(X(-163),Y(98),'主体二层');
      tag(X(-162.3425),Y(85.5),'西门');
    }
    if(['service','mess','library'].includes(view) && !oblique()){
      const books=view==='library';
      const a=books?wings.Library:wings.Supermarket;
      const b=books?wings.Gymnasium:wings.G3_Dorm;
      const edge=o=>o.cy+(books?1:-1)*o.l/2;
      const y=edge(a),end=edge(b);
      ctx.save();
      ctx.strokeStyle='#078780';
      ctx.lineWidth=2;
      ctx.setLineDash([7,4]);
      ctx.beginPath();
      ctx.moveTo(...project(a.cx-a.w/2-1,y));
      ctx.lineTo(...project(b.cx+b.w/2+1,y));
      if(!books){
        ctx.moveTo(...project(b.cx-b.w/2-2,end));
        ctx.lineTo(...project(b.cx+b.w/2+1,end));
      }
      ctx.stroke();
      ctx.restore();
      tag(...project((a.cx+b.cx)/2,y+(books?7:-8)),books?'东墙对齐':'寝室向西多出 '+(y-end).toFixed(2)+' 米','#075959ed',13);
    }
    if(['axis','westRoad','avenue'].includes(view)){
      ctx.save();
      ctx.strokeStyle='#14f1ea';
      ctx.lineWidth=2;
      ctx.setLineDash([9,4]);
      const lines=view==='avenue'?relief.avenue:view==='axis'?[relief.approach,relief.westRoad]:[relief.westRoad];
      for(const line of lines){
        ctx.beginPath();
        line.forEach(([x,y],i)=>i?ctx.lineTo(...project(x,y,.05)):ctx.moveTo(...project(x,y,.05)));
        ctx.stroke();
      }
      ctx.restore();
    }
    if (['main','axis','all'].includes(view) && oblique() && +blend.value && px>=3) {
      ctx.save();
      ctx.setLineDash([7,4]);
      for (const [name,h] of Object.entries(relief.g1Heights)) {
        ctx.beginPath();
        relief.outlines[name].forEach(([x,y],i)=>{
          const point=project(x,y,h);
          if(i)ctx.lineTo(...point);
          else ctx.moveTo(...point);
        });
        ctx.closePath();
        ctx.lineWidth=3; ctx.strokeStyle='#083740aa'; ctx.stroke();
        ctx.lineWidth=1.6; ctx.strokeStyle='#64f6ff'; ctx.stroke();
      }
      ctx.restore();
      if(W>440)tag(W-88,H-81,'青色虚线 · 高一楼檐口','#095262ed',12);
    }
    if(view==='gap'){
      const y1=relief.outlines.north_end_block[2][1],y2=relief.outlines.art[0][1];
      const x=relief.outlines.north_end_block[0][0];
      ctx.save();
      if(oblique() && +blend.value){
        // Only the facing eaves. The tower has its own height and setback.
        ctx.setLineDash([8,4]);
        for(const [name,h] of Object.entries(relief.gapHeights)){
          const corners=relief.outlines[name];
          const i=name==='north_end_block'?2:0;
          const [a,b]=corners.slice(i,i+2).map(([x,y])=>project(x,y,h));
          ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);
          ctx.lineWidth=4;ctx.strokeStyle='#07343dbb';ctx.stroke();
          ctx.lineWidth=2;ctx.strokeStyle='#64f6ff';ctx.stroke();
        }
        ctx.setLineDash([]);
        if(W>440)tag(W-88,H-81,'青色虚线 · 檐口投影','#095262ed',12);
      }
      ctx.strokeStyle='#ffd05b';ctx.lineWidth=2;
      ctx.beginPath();ctx.moveTo(X(x),Y(y1-8));ctx.lineTo(X(x),Y(y2+8));
      for(const y of [y1,y2]){
        ctx.moveTo(X(x-5),Y(y));ctx.lineTo(X(x+10),Y(y));
      }
      ctx.moveTo(X(x-4),Y(y1));ctx.lineTo(X(x-4),Y(y2));ctx.stroke();ctx.restore();
      tag(X(x-4),Y((y1+y2)/2),'净距 '+(y2-y1).toFixed(1)+' 米','#694208ef',13);
    }
    if(W>440)tag(W-88,H-54,'金色虚线 · 墙脚','#624b21e8',12);
  }
  if(enabled('names')){
    if (['field','wall234','all'].includes(view)) {
      ctx.save();
      ctx.beginPath();
      relief.brickWall.forEach(([x,y],i)=>{
        const point=project(x,y,-.4);
        if(i) ctx.lineTo(...point); else ctx.moveTo(...point);
      });
      ctx.strokeStyle='#9b3e27';
      ctx.lineWidth=3;
      ctx.stroke();
      ctx.restore();
      if(view!=='all') tag(X(214),Y(61),'旧砖墙','#803421ee',13);
    }
    // The two fence returns are obscured in the original image.
    ctx.save();
    ctx.lineWidth=3; ctx.strokeStyle='#f69423'; ctx.setLineDash([5,3]);
    if(!special)for(const [x,y,u,v] of [[-208,site.northReturnY,site.northGate[0],site.northReturnY],relief.wallJog.flat()]){
      ctx.beginPath();ctx.moveTo(X(x),Y(y));ctx.lineTo(X(u),Y(v));ctx.stroke();
    }
    ctx.restore();
    if(!special && ['all','west','gate','dorm'].includes(view)) tag(W-75,H-27,'橙色虚线 · 待核','#713f17e8',12);
    if(['all','west','service','coal'].includes(view) && px>2.5)tag(X(-184),Y(150),'煤场');
    if(view==='bend')tag(X(-79),Y(-10),'沿街缓坡','#326433');
    if(view==='north95')tag(X(-188),Y(118),'铁皮屋面','#326433');
    if(view==='shops321'){
      const a=-9.4*Math.PI/180;
      const point=(i,j)=>project(-267+i*Math.cos(a)-j*Math.sin(a),22+i*Math.sin(a)+j*Math.cos(a));
      const shops=['MP3音乐','打字复印','','益民药店','晨光文具','台球厅','松江大饭店','','麻辣烫','冬梅超市','',''];
      shops.forEach((title,k)=>{
        const i=(k-5.5)*5.6;
        if(title)tag(...point(i+([6,9].includes(k)?2.8:0),k%2?-1.7:1.7),title,k===9?'#066344':'#102f39ee',14);
        tag(...point(i,-8.7),String(12-k),[9,10].includes(k)?'#066344':'#574538',13);
      });
    }
    if(view==='street321')tag(...project(-246,16),'冬梅超市','#066344',13);
    const visibleLabels = view === 'estate239'
      ? [...labels,[-297,27,'MP3音乐'],[-263,20,'松江大饭店'],[-254,11,'麻辣烫'],[-246,19,'冬梅超市'],[-275,101,'红顶平房'],[-267,62,'住宅小院'],[-290,66,'北侧住宅'],[-244,66,'南侧住宅'],[-335,76,'平房区']]
      : labels;
    for(const [x,y,title,key] of visibleLabels) {
      if(px<4 && ['RedAnnex','Canteen_NorthAnnex','Student_Teacher_Canteen','G3_Restroom','auditorium'].includes(key))continue;
      if(px<2.3 && !['main_teaching_building','G3_Teaching','basketball_zone','track_field','main_gate','art_building','north_gate'].includes(key)) continue;
      if(view==='courts' && key==='basketball_zone') continue;
      if(view==='main' && key==='main_teaching_building') continue;
      if(view==='art' && key==='auditorium') continue;
      const caption = view==='all' ? ({Supermarket:'超市'})[key] ?? title : title;
      tag(...project(x,y),caption);
    }
    if(view==='life242') tag(...project(40.3,14),'多彩生活 · 题字朝北','#634012ed',14);
    if(view==='main'||view==='art'){
      // Highlight downpipe axes only in the local labelled views.
      const pipes=view==='main' ? drains310.flatMap(([y,n,s])=>[[n-.115,y],[s+.115,y]]) :
        [137.42,129.05,120.72].map(y=>[98.13,y]);
      ctx.save();
      for(const [x,y] of pipes){
        const [u,v]=project(x,y,.2);
        ctx.beginPath();ctx.arc(u,v,3.2,0,2*Math.PI);
        ctx.fillStyle='#21788c';ctx.fill();ctx.strokeStyle='white';ctx.lineWidth=1;ctx.stroke();
      }
      ctx.restore();
    }
    if(view==='artSouth'||view==='art'){
      const [x,y]=project(110.68,125.2,.14);
      tag(x+108,y,'← 艺术楼南门 · 三级台阶','#664424ef',14);
    }
    if(view==='northWC'){
      tag(...project(-180,88+28/12),'左门 · 上二楼');
      tag(...project(-180,102+28/12),'右门 · 一楼');
    }
    if(view==='library260')tag(...project(-116.735,119.3,0),'拱窗墙内退约 0.95 米','#215799',14);
    if(view==='service247'){
      for(const [x,y,z,label] of [[-131.016,132,1.65,'出口'],[-126.984,132,1.65,'入口'],[-113.5,130,1.65,placeName('Large_Canteen','大食堂')],[-116.735,118.5,1.65,placeName('Library','图书馆')]]){
        tag(...project(x,y,z),label,'#215799',12);
      }
    }
    if(['mess','lawns225','service'].includes(view)) tag(...project(-113.5,129.6,1.64),`${placeName('Large_Canteen','大食堂')}入口`,'#215799');
    if(!special && px>=4.5) {
      const bridge=wings.G3_Tech_Connector;
      tag(X(bridge.cx-bridge.w/2+site.bridgeWidth/2),Y(bridge.cy),'高三连廊');
    }
    if(!special && view!=='position' && (px>=6 || (view!=='all' && px>=2.7))){
      for(const [y,title] of doors){
        const x=layout.buildings_wings.G1_Dorm.cx+layout.buildings_wings.G1_Dorm.w/2;
        ctx.fillStyle='#ffdd76';
        ctx.strokeStyle='#693b12';
        ctx.beginPath();ctx.arc(X(x),Y(y),4,0,Math.PI*2);ctx.fill();ctx.stroke();
        ctx.beginPath();ctx.moveTo(X(x),Y(y));ctx.lineTo(X(x+10),Y(y));ctx.stroke();
        tag(X(x+11),Y(y),title,'#88431df5',Math.max(10,Math.min(font,px*1.75)));
      }
      const entry=(x,y,label)=>tag(X(x),Y(y),label,'#88431df5',Math.max(10,Math.min(font,px*2.2)));
      const wc=wings.G1_Restroom;
      entry(wc.cx+wc.womenDX,wc.cy-wc.l/2-2.5,'女厕');
      entry(wc.cx+wc.menDX,wc.cy-wc.l/2-2.5,'男厕');
      const utility=wings.Utility_Bathhouse;
      entry(-177.5625,utility.cy-utility.l/2,'热水房入口');
      if(view==='flags'){
        entry(128.36,flags.cy,'主席台');
        entry(128.69,flags.cy+10,'三级台阶');
      }
      if(view==='courts'){
        const z=layout.basketball_zone, a=z.angleDeg*Math.PI/180;
        entry(z.entryX,z.cy-16.2,"球场入口");
        for(let i=0;i<z.num_courts;i++){
          const dx=(i-(z.num_courts-1)/2)*(15+z.court_gap);
          tag(...project(z.cx+dx*Math.cos(a),z.cy+dx*Math.sin(a)),String(i+1));
        }
      }
      if(view==='corridor' || view==='arcade'){
        entry(-168.25,65.5,'西入口');        entry(-166.95,62.55,'南侧内门');        entry(-159.5,82.25,'南端门');
        entry(-158,71,'连廊红砖');
        const av=wings.AudioVisual_Bldg;
        entry(av.cx,av.cy-av.l/2,'电教馆门');
      }
      if(view==='park' || view==='gate'){
        entry(27.5,108.5,'韵');
        entry(42,14,'多彩生活');
      }
      if(view==='corridor' || view==='service')entry(wings.AudioVisual_Bldg.cx+wings.AudioVisual_Bldg.w/2,108,'插卡电话');
      entry(-177,11,'四级台阶');
      entry(-64.56,120.5,'寝室缓阶');
      entry(-64.56,88,'体育馆缓阶');
      const lib=wings.Library,g3=wings.G3_Dorm;
      if(!['service247','library260'].includes(view)) entry(lib.cx+site.libraryDoorOffset,lib.cy+lib.l/2+2,'图书馆入口');
      entry(g3.cx,g3.cy-g3.l/2-1.5,'四级台阶');
      if(view==='dining'){
        entry(-191.205,20.69,'北窗');
        entry(-186.81,20.59,'南门');
        entry(-195,16.28,'门前平地');
        entry(-177,13,'高三北端五级');
        entry(-193,8.7,'沿墙草坪');
      }
      if(view==='estate239'){
        entry(-199,16,'第三餐厅');
        entry(-195,8,'第四餐厅');
        entry(-185,16,'教师餐厅');
      }else for(const {name,building,offset,signOffset} of site.dining){
        const b=wings[building];
        entry(b.cx+(signOffset??offset),b.cy-b.l/2-2,name);
      }
    }
  }
  if(view==='square229' && enabled('names')){
    ctx.save();
    square231.beds.forEach(([x,y,a],i)=>{
      const [u,v]=project(x,y,square231.base);
      tag(u+(a?0:3.2*px),v-(a?3.2*px:0),'花坛'+(i+1),'#98364b',12);
    });
    for(const [zone,x,y] of [[1,-148,10],[2,-111,10],[3,-108,25]]){
      const count=square231.bikes.filter(b=>b[0]===zone).length;
      tag(...project(x,y,square231.base),'新增 '+count+' 辆','#205388',12);
    }
    tag(...project(-118,-4.5),'沿栏草坪','#326433',12);
    ctx.restore();
  }
  if(view==='potsG1'||params.get('pots')==='1'){
    ctx.save();
    g1Pots.forEach(([x,y],i)=>{
      const [u,v]=project(x,y);
      ctx.beginPath();
      ctx.moveTo(u-1.4*px,v);
      ctx.lineTo(u-3.7*px,v);
      ctx.strokeStyle='#a21156';
      ctx.lineWidth=2;
      ctx.stroke();
      tag(u-3.7*px-10,v,String(i+1),'#951648',12);
    });
    ctx.restore();
  }
  if(view==='courts'||view==='bins'||view==='binsG1'||params.get('bins')==='1'){
    ctx.save();
    const radius=view==='all'?4:7;
    for(const [x,y,h] of bins){
      const [u,v]=project(x,y,h+.92);
      ctx.beginPath();ctx.arc(u,v,radius,0,2*Math.PI);
      ctx.fillStyle='#de1850';ctx.fill();
      ctx.strokeStyle='white';ctx.lineWidth=2;ctx.stroke();
    }
    ctx.restore();
  }
  if(view==='position'){
    const [x,y,h]=bird.position;
    const [vx,vy,vz]=bird.rotation[2];
    const [ox,oy]=project(x,y),[tx,ty]=project(x-vx*h/vz,y-vy*h/vz);
    const bearing=Math.atan2(ty-oy,tx-ox);
    ctx.save();ctx.translate(ox,oy);ctx.rotate(bearing);
    const length=Math.hypot(tx-ox,ty-oy);
    const edges=[-1,1].map(sign=>{
      const [a,b,c]=bird.rotation[0].map((value,i)=>bird.rotation[2][i]+sign*value*600/bird.focal);
      const [ex,ey]=project(x-a*h/c,y-b*h/c);
      return [(ex-ox)*Math.cos(bearing)+(ey-oy)*Math.sin(bearing),
              (ey-oy)*Math.cos(bearing)-(ex-ox)*Math.sin(bearing)];
    });
    ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(...edges[0]);ctx.lineTo(...edges[1]);
    ctx.closePath();ctx.fillStyle='#13776822';ctx.fill();
    ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(length,0);
    ctx.strokeStyle='#006b60';ctx.lineWidth=3;ctx.stroke();
    ctx.fillStyle='#006b60';ctx.beginPath();ctx.moveTo(length+6,0);
    ctx.lineTo(length-10,-6);ctx.lineTo(length-10,6);ctx.fill();
    ctx.beginPath();ctx.arc(0,0,8,0,Math.PI*2);ctx.fill();ctx.restore();
    tag(ox,oy+24,'估计机位 · 高约 '+Math.round(h)+' m','#00574e',13);
    tag(tx,ty-22,'镜头朝向','#00574e',12);
  }
  const a=north.angle*Math.PI/180;
  const [ox,oy]=project(0,0),[nx,ny]=project(Math.cos(a),Math.sin(a));
  const az=Math.atan2(ny-oy,nx-ox);
  ctx.save();ctx.translate(W-40,40);
  ctx.fillStyle='#102f39ed';ctx.beginPath();ctx.arc(0,0,32,0,2*Math.PI);ctx.fill();
  ctx.rotate(az);ctx.fillStyle='#ffd26d';ctx.beginPath();
  ctx.moveTo(26,0);ctx.lineTo(-8,-6);ctx.lineTo(-3,0);ctx.lineTo(-8,6);ctx.fill();ctx.restore();
  tag(W-40,84,'真北','#173935ed',12);
  if(!special && W>490)tag(W-166,26,'图面  ← 北　↑ 东　南 →　↓ 西','#173935ec',12);
  const source=view==='bird'?'2012 鸟瞰 · 约 '+(90-bird.tilt).toFixed(1)+'° 俯角':view==='north'?'2010 正北图':sourceName();
  if(+blend.value || special)tag(104,26,source+'  '+blend.value+'%','#173935ec',12);
  if(view==='bird'){
    tag(99,H-25,'2012 原片 · 透视叠图','#173935ed',12);
    ctx.restore();
    return;
  }
  const meters=[100,50,20,10,5,2,1].find(n=>n*px<150)??1;
  const end=meters*px;
  ctx.fillStyle='#173935e8';ctx.fillRect(12,H-53,end+30,41);
  ctx.fillStyle='white';ctx.font='12px system-ui';ctx.textAlign='center';
  ctx.fillText(meters+' 米',27+end/2,H-39);
  ctx.fillRect(27,H-24,end,2);
  for(const x of [27,27+end-2])ctx.fillRect(x,H-29,2,7);
  ctx.restore();
}
function resize(){
  const w=innerWidth,h=innerHeight-document.querySelector('header').offsetHeight;
  const ratio=Math.min(2,4096/Math.max(w,h));
  canvas.style.width=w+'px';canvas.style.height=h+'px';
  canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);
  draw();
}
document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>reset(b.dataset.view));
for(const id of ['trees','names','walls'])document.getElementById(id).onclick=e=>{
  e.target.setAttribute('aria-pressed',!enabled(id));draw();
};
document.querySelector('#save').onclick=()=>{
  if(!ready)return;
  const a=document.createElement('a');
  a.download='绥化一中-'+views[view][4]+'.png';
  a.href=canvas.toDataURL();
  a.click();
};
let drag;
canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY];};
canvas.onlostpointercapture=()=>drag=null;
canvas.onpointermove=e=>{
  if(!drag||!ready)return;
  const m=canvas.width/canvas.clientWidth/scale;
  cx-=(e.clientX-drag[0])*m;cy+=(e.clientY-drag[1])*m;
  drag=[e.clientX,e.clientY];draw();
};
canvas.onwheel=e=>{
  e.preventDefault();
  if(!ready)return;
  const old=zoom;
  zoom=T.MathUtils.clamp(zoom*Math.exp(-e.deltaY*.0015),.8,18);
  const m=(1-old/zoom)*canvas.width/canvas.clientWidth/scale;
  cx+=(e.offsetX-canvas.clientWidth/2)*m;cy-=(e.offsetY-canvas.clientHeight/2)*m;
  draw();
};
function setBlend(){
  angleLabel();
  document.querySelector('#percent').textContent=blend.value+'%';
  const url=new URL(location.href);
  url.searchParams.set('overlay',blend.value);
  history.replaceState(null,'',url);
  resize();
}
blend.oninput=setBlend;
setBlend();
addEventListener('resize',resize);
if (!['all','estate239','field','park','dining','street','approach','bend','rampTrees','lawns225'].includes(view)) document.getElementById('trees').setAttribute('aria-pressed','false');
resize();
reset(view);
async function init(){
  const version='?v='+Date.now();
  const [{scene:campus},manifest]=await Promise.all([
    loader.loadAsync(`${BASE}campus.glb`+version),fetch(`${BASE}foliage_manifest.json`+version).then(r=>r.json()),satellite.decode(),julyImage.decode(),birdImage.decode(),northImage.decode()
  ]);
  campus.traverse(o=>{if(o.isMesh)o.castShadow=o.receiveShadow=true;});
  groundFinish(campus,renderer);
  scene.add(campus);
  await loader.loadAsync(`${BASE}outskirts241.glb`).then(async ({scene: outside}) => {
    enhanceOutskirtsMaterials(outside, 2);
    await addRural(outside, false, loader);
    scene.add(outside);
  }).catch(error => console.warn("校外场景加载失败", error));
  await plant(trees,manifest);
  draco.dispose();
  ready=true;draw();status.hidden=true;
}
init().catch(e=>{status.textContent='俯视图加载失败，请刷新重试';console.error(e);});

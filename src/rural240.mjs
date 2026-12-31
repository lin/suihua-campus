// Metres in project XY, z at base. Both Blender and the browser consume this seed.
// Keep the sunken Grade 1 East basement supermarket stairwell (X in [93.50, 100.06],
// Y in [96.12, 97.80], floor Z = -2.05m) clear of underground farmland slabs.
const G1_STAIRWELL_CUTOUT = [92.5, 101.0, 95.0, 99.0];

const X_RAMP_START = -68.5;
const X_RAMP_END = -210.0;
const NORTH_DZ = 1.41;

function northLift(x) {
  if (x >= X_RAMP_START) return 0;
  if (x <= X_RAMP_END) return NORTH_DZ;
  return NORTH_DZ * (X_RAMP_START - x) / (X_RAMP_START - X_RAMP_END);
}

function emitSplitRamp(emit, x, y, z, w, d, h, c) {
  if (w > 1000) {
    emit(x, y, z, w, d, h, c, 'box', false, 0);
    return;
  }
  const x0 = x - w * 0.5, x1 = x + w * 0.5;
  if (x1 <= X_RAMP_END || x0 >= X_RAMP_START) {
    emit(x, y, z, w, d, h, c, 'box', false, 0);
    return;
  }
  if (x0 < X_RAMP_END) {
    const sw = X_RAMP_END - x0;
    emit((x0 + X_RAMP_END) * 0.5, y, z, sw, d, h, c, 'box', false, 0);
  }
  const r0 = Math.max(x0, X_RAMP_END), r1 = Math.min(x1, X_RAMP_START);
  if (r1 > r0) {
    emit((r0 + r1) * 0.5, y, z, r1 - r0, d, h, c, 'box', false, 1);
  }
  if (x1 > X_RAMP_START) {
    const sw = x1 - X_RAMP_START;
    emit((X_RAMP_START + x1) * 0.5, y, z, sw, d, h, c, 'box', false, 0);
  }
}

function blockAvoidCutout(emit, x, y, z, w, d, h, c) {
  const [hx0, hx1, hy0, hy1] = G1_STAIRWELL_CUTOUT;
  const x0 = x - w * 0.5, x1 = x + w * 0.5;
  const y0 = y - d * 0.5, y1 = y + d * 0.5;
  if (x1 <= hx0 || x0 >= hx1 || y1 <= hy0 || y0 >= hy1) {
    emitSplitRamp(emit, x, y, z, w, d, h, c);
    return;
  }
  const ix0 = Math.max(x0, hx0), ix1 = Math.min(x1, hx1);
  if (x0 < hx0) emitSplitRamp(emit, (x0 + hx0) * 0.5, y, z, hx0 - x0, d, h, c);
  if (x1 > hx1) emitSplitRamp(emit, (hx1 + x1) * 0.5, y, z, x1 - hx1, d, h, c);
  if (ix1 > ix0) {
    if (y0 < hy0) emitSplitRamp(emit, (ix0 + ix1) * 0.5, (y0 + hy0) * 0.5, z, ix1 - ix0, hy0 - y0, h, c);
    if (y1 > hy1) emitSplitRamp(emit, (ix0 + ix1) * 0.5, (hy1 + y1) * 0.5, z, ix1 - ix0, y1 - hy1, h, c);
  }
}

export function countryside(detail=true){
  const parts=[];
  let state=20060901;
  const rnd=()=>((state=Math.imul(1664525,state)+1013904223>>>0)/4294967296);
  const pick=a=>a[Math.floor(rnd()*a.length)];
  function block(x,y,z,w,d,h,c,kind='box',fine=false,tilt=0){
    const dz = w > 1000 ? 0 : northLift(x);
    if(detail||!fine)parts.push([kind,x,y,z+dz,w,d,h,c,+fine,tilt]);
  }
  // Fields stay below the sunken track. Break up the plots with unploughed borders.
  blockAvoidCutout(block,-220,0,-1.1,2120,1640,.26,'777842');
  for(let x=-1170;x<785;){
    const width=105+Math.floor(rnd()*128);
    for(let y=-750;y<690;){
      const d=31+rnd()*58;
      const inYard=x<261&&x+width>-230&&y<205&&y+d>-110;
      const level=inYard||Math.floor(x+y)%3===0?-.64:-.34;
      const cropCol=pick(['8a9246','7e8e44','86964c','788345','91984e','6a7c39']);
      blockAvoidCutout(block,x+width/2,y+d/2,level-.18,width-1.9,d-1.3,.18,cropCol);
      for(let i=3;i<d-1;i+=4)blockAvoidCutout(block,x+width/2,y+i,level+.01,width-3,.32,.03,'717339');
      y+=d;
    }
    x+=width;
  }
  function tree(x,y,h){
    const w=h*(.27+.16*rnd());
    block(x,y,-.86,.29,.29,h*.64,'62533f');
    block(x,y,h*.29,w,w*.94,h*.69,pick(['486132','5c773b','688043','385632']),'crown');
    block(x+.21*w,y-.16*w,h*.44,w*.76,w*.8,h*.5,pick(['708b48','597439','56713a']),'crown',true);
  }
  for(let i=0;i<135;i++){
    tree(259-i*.18+rnd()*3,-42+i*4,10+rnd()*7);
    if(i<104)tree(-178+i*4,181+rnd()*3,8+rnd()*5);
    tree(-644+i*7,-342+rnd()*10,9+rnd()*7);
    if(i>11&&i<89)for(const s of [-16,16])tree(-326-i*7,-4.3+i*.728+s,8+rnd()*4);
  }
  for(let i=0;i<60;i++)tree(-182+i*5,-160-i*.6+rnd()*6,8+rnd()*6);
  for(let i=0;i<14;i++)tree(-312+i*5,-191+rnd()*2,6+rnd()*3);
  // Lanes follow the 2010 roof rows. Leave the later development plot open.
  const lots=[[-535,-385,386,474],[-494,-378,301,372],[-457,-325,238,290],
    [-435,-196,174,225],[-316,-202,264,291],[-313,-205,300,372],
    [-390,-305,99,153],[-365,-307,57,86]];
  for(const [left,right,b,t] of lots){
    const rightPad = (b === 57 && right === -307) ? -305.6 : right;
    block((left+rightPad)/2,(b+t)/2,-.78,rightPad-left,t-b,.74,'927e62');
    block((left+rightPad)/2,b-2,-.6,rightPad-left,3.6,.59,'b7a68a');
    for(let xx=left+4;xx<right-6;xx+=24){
      block(xx,b-3.25,-.04,.18,.18,6.65,'5f513e');
      block(xx,b-3.25,6.18,.14,1.42,.12,'4e443c','box',true);
      if(xx+24<right-6)for(const offset of [-.57,.57])block(xx+12,b-3.25+offset,6.31,24,.032,.032,'342f28','box',true);
    }
    const count=Math.max(1,Math.round((t-b)/22));
    const depth=(t-b)/count;
    for(let x=left;x<right-9;){
      const pitch=10.8+rnd()*3.9;
      if(x+pitch>right+.8)break;
      const w=pitch-4.5;
      for(let k=0;k<count;k++){
        const y=b+depth*k+depth/2, u=x+w/2+.42;
        if(u< -408-(y-84)*.497+17 || (y<85 && u< -323-(y-16)*1.25+15))continue;
        const d=depth*(.62+.16*rnd()),h=2.95+rnd()*.55;
        const wall=pick(['ad7356','b3886a','c2af91','a66c4f','c6b59e']);
        const roof=pick(['985143','abb4af','727b80','9aa5a8','547489','bcbbb3','916251']);
        block(u,y,-.06,w,d,h,wall);
        const yard=(dx,dy,z,b,l,t,c)=>block(u+dx,y+dy,z,b,l,t,c,'box',true);
        const a=w*.5;
        const gate=['61392d','3b5c54','6c3327','385159'][Math.abs(Math.round(u+y))%4];
        yard(0,0,-.03,w+.13,d+.15,.47,'655a4b');
        yard(a+.48,0,-.03,1,1.72,.18,'858579');
        yard(a+.26,0,.15,.63,1.45,.14,'9b9684');
        yard(a+.11,0,.35,.12,1.36,2.03,'b39973');
        yard(a+.18,0,.39,.1,1.18,1.88,gate);
        yard(a+.26,0,1.17,.08,.89,.84,'415157');
        yard(a+.36,0,2.36,.88,1.82,.12,'695d52');
        for(const side of [-1,1]){
          yard(side*(a+.22),0,h-.19,.14,d+.62,.16,'665244');
          yard(a+.1,side*d*.29,.71,.34,2.46,.105,'a29782');
          yard(a+.16,side*d*.29,2.22,.41,2.47,.085,'775642');
          yard(0,side*(d*.5+.047),.76,2.18,.08,1.54,'ddd0ab');
          yard(0,side*(d*.5+.12),1.76,1.97,.04,.08,'c9be9e');
          yard(a+2+1.72*side,-depth*.5+.2,0,.34,.44,2.12,'a97150');
          yard(a+2+1.72*side,-depth*.5+.2,2.12,.49,.58,.13,'655c52');
          yard(a+2+.77*side,-depth*.5+.06,.09,1.49,.15,1.77,gate);
          for(const z of [.24,1.54])yard(a+2+.77*side,-depth*.5-.047,z,1.48,.043,.073,'b28d62');
        }
        yard(a+2,-depth*.5+.2,1.96,3.83,.73,.12,'574a43');
        yard(a+3.75,0,1.46,.35,depth-.4,.11,'675646');
        if(Math.floor(-u)%3===1){
          yard(-1.35,(depth+d)*.25,0,3.86,(depth-d)*.5-.35,1.98,'9a785c');
          yard(-1.35,(depth+d)*.25,1.98,4.1,(depth-d)*.5-.19,.17,'657981');
        }
        block(u,y,h-.08,w+.56,d+.54,1.32,roof,'roof');
        block(u,y,h+1.25,.25,d+.61,.09,roof);
        block(u-1,y+d*.29,h+.42,.53,.55,1.42,'854d39');
        block(u-1,y+d*.29,h+1.82,.7,.73,.15,'504138', 'box',true);
        const front=u+w*.5;
        block(front,y,0,.1,1.1,2.14,'564331');
        for(const side of [-1,1]){
          const v=y+side*d*.29;
          block(front,v,.77,.105,2.24,1.43,'e0d5b9','box',true);
          block(front+.065,v,.88,.06,2,1.18,'45606a');
          block(front+.11,v,.86,.05,.08,1.23,'dfd9bc','box',true);
          block(front+.11,v,1.68,.06,2,.07,'dfd9bc','box',true);
        }
        block(x+pitch-.33,y,0,.22,depth-.43,1.47,'986951');
        block(front+2,y-depth*.5+.2,0,3.84,.19,1.74,'6f5340');
        block(front+2,y+depth*.31,0,2.6,4,.17,'606938','box',true);
        for(let j=-1;j<2;j++)block(front+2+j*.75,y+depth*.31,.17,.48,3.65,.14,'789042','box',true);
        for(const sign of [-1,1]){
          block(u,y+sign*(d/2+.098),.85,1.96,.07,1.32,'4b6268','box',true);
          block(u,y+sign*(d/2+.145),.85,.085,.06,1.32,'d9ccae','box',true);
        }
        if(rnd()<.27)tree(front+2,y-depth*.32,4+rnd()*2);
        else for(let i=0;i<3;i++)block(front+1.4,y-d*.35+i*.45,0,1.8,.4,.58,'715035','box',true);
      }
      x+=pitch;
    }
  }
  return parts;
}

// Structured countryside data for InstancedMesh prototypes (houses, gates, poplar trees + ground/lanes/poles).
export function countrysideInstanced(detail=true){
  const parts=[],houses=[],gates=[],trees=[];
  let state=20060901;
  const rnd=()=>((state=Math.imul(1664525,state)+1013904223>>>0)/4294967296);
  const pick=a=>a[Math.floor(rnd()*a.length)];
  function block(x,y,z,w,d,h,c,kind='box',fine=false,tilt=0){
    const dz = w > 1000 ? 0 : northLift(x);
    if(detail||!fine)parts.push([kind,x,y,z+dz,w,d,h,c,+fine,tilt]);
  }
  blockAvoidCutout(block,-220,0,-1.1,2120,1640,.26,'777842');
  for(let x=-1170;x<785;){
    const width=105+Math.floor(rnd()*128);
    for(let y=-750;y<690;){
      const d=31+rnd()*58;
      const inYard=x<261&&x+width>-230&&y<205&&y+d>-110;
      const level=inYard||Math.floor(x+y)%3===0?-.64:-.34;
      const cropCol=pick(['8a9246','7e8e44','86964c','788345','91984e','6a7c39']);
      blockAvoidCutout(block,x+width/2,y+d/2,level-.18,width-1.9,d-1.3,.18,cropCol);
      for(let i=3;i<d-1;i+=4)blockAvoidCutout(block,x+width/2,y+i,level+.01,width-3,.32,.03,'717339');
      y+=d;
    }
    x+=width;
  }
  function addTree(x,y,h,zBase=-.86){
    const sxz=h*(.78+.30*rnd());
    trees.push({
      x,y,z:zBase+northLift(x),h,sxz,
      ry:rnd()*6.283,
      variant:rnd()<.5?0:1,
      tint:pick(['98b878','89aa6a','a8c484','7d9e60','91b272'])
    });
  }
  for(let i=0;i<135;i++){
    addTree(259-i*.18+rnd()*3,-42+i*4,10+rnd()*7);
    if(i<104)addTree(-178+i*4,181+rnd()*3,8+rnd()*5);
    addTree(-644+i*7,-342+rnd()*10,9+rnd()*7);
    if(i>11&&i<89)for(const s of [-16,16])addTree(-326-i*7,-4.3+i*.728+s,8+rnd()*4);
  }
  for(let i=0;i<60;i++)addTree(-182+i*5,-160-i*.6+rnd()*6,8+rnd()*6);
  for(let i=0;i<14;i++)addTree(-312+i*5,-191+rnd()*2,6+rnd()*3);

  // 2006/2011 weathered Northeast roof palettes: oxidized galvanized iron, rust-red iron, slate-blue iron, clay tiles
  const ROOF_PALETTE=[
    'b8bdc0','adb3b6','a2a8ac','bfc3c5','9ea4a8',
    '8d493d','7f4036','985245',
    '68747c','596c7a','747f86'
  ];
  const TILE_ROOFS=['64686d','5b6066','707375','834b3e','764438'];
  const BRICK_WALLS=['9e624d','8f5642','a86b54','86503e','965d49'];
  const PLASTER_WALLS=['c8bfa9','bfb6a2','d0c7b3','b8b09e'];
  const GATES=['4d2e25','2f4a43','592c23','2c4048'];

  const lots=[[-535,-385,386,474],[-494,-378,301,372],[-457,-325,238,290],
    [-435,-196,174,225],[-316,-202,264,291],[-313,-205,300,372],
    [-390,-305,99,153],[-365,-307,57,86]];
  for(const [left,right,b,t] of lots){
    const rightPad = (b === 57 && right === -307) ? -305.6 : right;
    block((left+rightPad)/2,(b+t)/2,-.78,rightPad-left,t-b,.74,'927e62');
    block((left+rightPad)/2,b-2,-.6,rightPad-left,3.6,.59,'b7a68a');
    for(let xx=left+4;xx<right-6;xx+=24){
      block(xx,b-3.25,-.04,.18,.18,6.65,'5f513e');
      block(xx,b-3.25,6.18,.14,1.42,.12,'4e443c','box',true);
      if(xx+24<right-6)for(const offset of [-.57,.57])block(xx+12,b-3.25+offset,6.31,24,.032,.032,'342f28','box',true);
    }
    const count=Math.max(1,Math.round((t-b)/22));
    const depth=(t-b)/count;
    for(let x=left;x<right-9;){
      const pitch=10.8+rnd()*3.9;
      if(x+pitch>right+.8)break;
      const w=pitch-4.5;
      for(let k=0;k<count;k++){
        const y=b+depth*k+depth/2, u=x+w/2+.42;
        if(u< -408-(y-84)*.497+17 || (y<85 && u< -323-(y-16)*1.25+15))continue;
        const d=depth*(.62+.16*rnd()),h=2.95+rnd()*.55;
        const vRoll=rnd();
        const variant=vRoll<.30?0:(vRoll<.56?1:(vRoll<.78?2:3));
        const wall=variant===1?pick(PLASTER_WALLS):pick(BRICK_WALLS);
        const roof=variant===3?pick(TILE_ROOFS):pick(ROOF_PALETTE);
        const door=GATES[Math.abs(Math.round(u+y))%4];
        houses.push({x:u,y,z:-.06+northLift(u),w,d,h,wall,roof,door,variant});

        const front=u+w*.5;
        // Courtyard brick side wall + coping
        block(x+pitch-.33,y,0,.22,depth-.43,1.47,'986951');
        block(front+3.75,y,1.46,.35,depth-.4,.11,'675646','box',true);
        // Instanced courtyard front gate
        gates.push({x:front+2,y:y-depth*.5+.2,z:northLift(front+2),w:3.84,d:.44,h:2.12,wall:'b36d53',door});
        // Vegetable garden plot + firewood stacks or courtyard tree
        block(front+2,y+depth*.31,0,2.6,4,.17,'606938','box',true);
        for(let j=-1;j<2;j++)block(front+2+j*.75,y+depth*.31,.17,.48,3.65,.14,'789042','box',true);
        if(rnd()<.27)addTree(front+2,y-depth*.32,5+rnd()*2.5,-.04);
        else for(let i=0;i<3;i++)block(front+1.4,y-d*.35+i*.45,0,1.8,.4,.58,'715035','box',true);
      }
      x+=pitch;
    }
  }
  return {parts,houses,gates,trees};
}

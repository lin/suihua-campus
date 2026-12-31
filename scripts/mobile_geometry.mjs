// Offline only. The phone never needs a Draco worker for this asset.
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { gzipSync } from 'node:zlib';
import { MeshoptSimplifier as simplify } from 'meshoptimizer';
const root = new URL('../public/', import.meta.url);
const factory = new Function('require','__dirname',fs.readFileSync(new URL('draco/draco_wasm_wrapper.js',root),'utf8')+';return DracoDecoderModule;')(createRequire(import.meta.url), root.pathname);
const d = await factory({wasmBinary:fs.readFileSync(new URL('draco/draco_decoder.wasm',root))});
await simplify.ready;
const decoder = new d.Decoder();
convert(fs.readFileSync(0),process.argv[2]);
convert(fs.readFileSync(new URL('outskirts241.glb',root)),new URL('outskirts-phone.bin',root));
function convert(input,output) {
const end = 20+input.readUInt32LE(12);
const doc = JSON.parse(input.subarray(20,end));
const source = doc.bufferViews;
function read(i) {
  const v=source[i], start=end+8+(v.byteOffset||0);
  return input.subarray(start,start+v.byteLength);
}
doc.bufferViews=[];
const blocks=[];
let size=0, decoded=0, triangles=0;
function append(data, compress=false) {
  const bytes=compress ? gzipSync(data) : data;
  const view={buffer:0,byteOffset:size,byteLength:bytes.length};
  if(compress) view.extensions={SUIHUA_gzip:{length:data.byteLength}};
  const pad=Buffer.alloc((-bytes.length)&3);
  blocks.push(bytes,pad);
  size+=bytes.length+pad.length;
  decoded+=data.byteLength;
  return doc.bufferViews.push(view)-1;
}
function extract(Type,count,fill) {
  const length=count*Type.BYTES_PER_ELEMENT;
  const ptr=d._malloc(length);
  if (!fill(length,ptr)) throw Error('Draco read failed');
  const data=new Type(d.HEAPU8.buffer,ptr,count).slice();
  d._free(ptr);
  return data;
}
function save(id,array,count,type) {
  Object.assign(doc.accessors[id],{count,componentType:type,bufferView:append(Buffer.from(array.buffer,array.byteOffset,array.byteLength),true)});
}
for(const mesh of doc.meshes) for(const p of mesh.primitives) {
  const ext=p.extensions.KHR_draco_mesh_compression;
  const bytes=read(ext.bufferView);
  const geo=new d.Mesh();
  const status=decoder.DecodeArrayToMesh(bytes,bytes.length,geo);
  if(!status.ok()) throw Error(status.error_msg());
  let indices=extract(Uint32Array,geo.num_faces()*3,(n,b)=>decoder.GetTrianglesUInt32Array(geo,n,b));
  const attrs={};
  for(const [key,id] of Object.entries(ext.attributes)) {
    const a=decoder.GetAttributeByUniqueId(geo,id);
    const stride=a.num_components();
    attrs[key]=extract(Float32Array,geo.num_points()*stride,(n,b)=>decoder.GetAttributeDataArrayForAllPoints(geo,a,d.DT_FLOAT32,n,b));
  }
  const vertices=geo.num_points();
  d.destroy(geo);
  const material=doc.materials[p.material].name;
  // Only dense ornamental flowers, pots and bike details. Keep all collision meshes intact.
  if (/FacadeDetails|Foliage/.test(mesh.name) && /^(Porcelain228|BlueSpray228|PetuniaMarigold228|Stem228|Mat_(Tyres|Nickel|Saddle|Reflector)12)$/.test(material)) {
    [indices]=simplify.simplify(indices,attrs.POSITION,3,3*Math.ceil(indices.length/18),0.025,['Permissive','ErrorAbsolute']);
  }
  const [map,count]=simplify.compactMesh(indices);
  triangles+=indices.length/3;
  save(p.indices,count>65535?indices:new Uint16Array(indices),indices.length,count>65535?5125:5123);
  for(const [key,array] of Object.entries(attrs)) {
    const stride=array.length/vertices;
    const data=new Float32Array(count*stride);
    for(let i=0;i<vertices;i++) if(map[i]<count)
      for(let k=0;k<stride;k++) data[map[i]*stride+k]=array[i*stride+k];
    save(p.attributes[key],data,count,5126);
  }
  delete p.extensions.KHR_draco_mesh_compression;
}
for(const image of doc.images||[]) image.bufferView=append(read(image.bufferView));
for(const key of ['extensionsUsed','extensionsRequired']) doc[key]=doc[key].map(x=>x==='KHR_draco_mesh_compression'?'SUIHUA_gzip':x);
doc.buffers[0].byteLength=size;
const json=Buffer.from(JSON.stringify(doc));
const header=Buffer.alloc(20), bin=Buffer.alloc(8), padding=Buffer.alloc((-json.length)&3,32);
header.write('glTF');header.writeUInt32LE(2,4);header.writeUInt32LE(28+json.length+padding.length+size,8);
header.writeUInt32LE(json.length+padding.length,12);header.write('JSON',16);
bin.writeUInt32LE(size);bin.write('BIN',4);
fs.writeFileSync(output,Buffer.concat([header,json,padding,bin,...blocks]));
console.log({triangles,size,decoded});
}

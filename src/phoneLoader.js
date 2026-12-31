import { DataTexture, TextureLoader } from 'three';
import { gunzipSync } from 'three/examples/jsm/libs/fflate.module.js';

// Gzip each attribute independently offline. Yield between batches and avoid
// retaining a second, uncompressed copy of the whole model.
export function phoneLoader(parser, report, skipImages) {
  const views = parser.json.bufferViews;
  const total = views.filter(v => v.extensions?.SUIHUA_gzip).length;
  const images = parser.json.images?.length || 0;
  let done = 0, loaded = 0, active = 0;
  const queue = [];
  let expired = skipImages;
  const normals = new Set(parser.json.materials.map(m => m.normalTexture?.index));
  // Custom field and window shaders still need UVs and a sampler on timeout.
  function fallback({resolve, normal}) {
    const pixel = normal ? [128,128,255,255] : [255,255,255,255];
    const texture = new DataTexture(new Uint8Array(pixel), 1, 1);
    texture.needsUpdate = true;
    resolve(texture);
  }
  const loader = new TextureLoader();
  function pump() {
    while (active < 4 && queue.length) {
      const {url, resolve, normal} = queue.shift();
      active++;
      let finished = false;
      function finish(texture) {
        if (finished) return;
        finished = true;
        clearTimeout(timer);
        active--;
        loaded++;
        if (total && done === total) report?.('贴图', loaded, images);
        if (texture) resolve(texture);
        else fallback({resolve, normal});
        pump();
      }
      const timer = setTimeout(() => {
        // If the browser stops decoding images, don't wait for every batch.
        if (!expired) console.warn("校园贴图读取超时，跳过剩余贴图");
        expired = true;
        queue.splice(0).forEach(fallback);
        finish();
      }, 5000);
      loader.load(url, finish, undefined, () => finish());
    }
  }
  let batch = Promise.resolve(), started = performance.now();
  return {
    name: 'SUIHUA_gzip',
    loadTexture(index) {
      const normal = normals.has(index);
      return parser.loadTextureImage(index, parser.json.textures[index].source, {
        load(url, resolve) {
          if (expired) return fallback({resolve, normal});
          queue.push({url, resolve, normal});
          pump();
        }
      });
    },
    loadBufferView(index) {
      const v = views[index];
      const meta = v.extensions?.SUIHUA_gzip;
      if (!meta) return null;
      const buffer = parser.getDependency('buffer',v.buffer);
      batch = batch.then(async () => {
        if (performance.now() - started > 20) {
          report?.('几何数据',done,total);
          await new Promise(resolve => setTimeout(resolve,0));
          started = performance.now();
        }
        const data = gunzipSync(new Uint8Array(await buffer,v.byteOffset,v.byteLength));
        if (data.byteLength !== meta.length) throw Error('手机模型数据不完整');
        if (++done === total && images) report?.('贴图',loaded,images);
        return data.buffer;
      });
      return batch;
    }
  };
}

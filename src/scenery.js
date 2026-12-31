import {estateGrove} from './vegetation.js';
import { ASSET_BASE } from './assetBase.js';
import {marketCollision} from './market240.js';
import {addRural, enhanceOutskirtsMaterials} from './outdoor240.js';
import { Group, InstancedMesh, Matrix4, Mesh } from 'three';
import { CampusCollision } from './campusCollision.js';
import { wheelShadows, wheelShadowsInstanced } from './photoDetails.js';

// Every pack owns its geometries, materials and images, including wheel decals.
function disposePack(root) {
  root.removeFromParent();
  const resources = new Set();
  root.traverse(obj => {
    if (!obj.isMesh) return;
    if (obj.isInstancedMesh) resources.add(obj);
    resources.add(obj.geometry);
    resources.add(obj.material);
    for (const item of Object.values(obj.material)) if (item?.isTexture) resources.add(item);
  });
  for (const item of resources) {
    item.dispose();
    item.image?.close?.();
  }
}

export function scenery({scene, world, loader, lite, mobile, refresh}) {
  const suffix = lite ? '-phone.bin' : '.glb';
  const files = {
    flowers: { model: 'campus-flowers-inst' + suffix, manifest: 'campus-flowers-inst.json' },
    bikes: { model: 'campus-bikes-inst' + suffix, manifest: 'campus-bikes-inst.json' },
    outside: { model: lite ? 'outskirts-phone.bin' : 'outskirts241.glb', manifest: null }
  };
  estateGrove.visible=false;
  const active = new Set();
  const controls = [];
  for (const [key, entry] of Object.entries(files)) {
    const file = entry.model;
    const manifestFile = entry.manifest;
    const input = document.getElementById('show-' + key);
    if (mobile && (key === 'flowers' || key === 'bikes')) {
      const label = input?.closest('label');
      if (label) label.style.display = 'none';
      if (input) input.checked = false;
      continue;
    }
    const status = input?.parentElement?.querySelector('small') ?? null;
    const pref = 'suihua.scenery.' + (mobile ? 'mobile.' : 'desktop.') + key;
    const size = status?.dataset?.[lite ? 'lite' : 'full'] ?? '';
    let enabled = true;
    if (input) {
      let saved;
      try { saved = localStorage.getItem(pref); } catch {}
      enabled = saved == null ? !mobile : saved === '1';
      input.checked = enabled;
      if (status) status.textContent = enabled ? '等待加载' : size;
    }
    let current, root, collision;
    function remove() {
      current?.abort();
      current = null;
      if (collision) {
        const index = world.subTrees.indexOf(collision);
        if (index >= 0) world.subTrees.splice(index, 1);
        collision = null;
      }
      if (root) {
        disposePack(root);
        root = null;
        if(key==='outside')estateGrove.visible=false;
        active.delete(key);
        refresh();
      }
      if (status) status.textContent = size;
    }
    async function load() {
      if ((input ? !input.checked : !enabled) || root || current) return;
      const request = current = new AbortController();
      if (status) status.textContent = '加载中…';
      try {
        const fetches = [fetch(ASSET_BASE + file, {signal:request.signal})];
        if (manifestFile) fetches.push(fetch(ASSET_BASE + manifestFile, {signal:request.signal}));
        const responses = await Promise.all(fetches);
        for (const r of responses) if (!r.ok) throw Error(r.url + ' HTTP ' + r.status);
        const data = await responses[0].arrayBuffer();
        const manifest = manifestFile ? await responses[1].json() : null;
        if (current !== request) return;
        const {scene:pack} = await loader.parseAsync(data, ASSET_BASE);
        if (current !== request) return disposePack(pack);
        const bars = new Group();
        if (manifest) {
          root = new Group();
          root.name = 'Scenery_' + key;
          const tyreEntries = [];
          const m4 = new Matrix4();
          pack.updateMatrixWorld(true);
          for (const [protoName, matrices] of Object.entries(manifest)) {
            if (!matrices.length) continue;
            const protoNode = pack.getObjectByName(protoName);
            if (!protoNode) continue;
            protoNode.traverse(obj => {
              if (!obj.isMesh) return;
              if (obj.material.map) obj.material.map.anisotropy = mobile ? 2 : 4;
              const inst = new InstancedMesh(obj.geometry, obj.material, matrices.length);
              inst.castShadow = key !== 'flowers' && key !== 'bikes';
              inst.receiveShadow = true;
              const localMat = obj.matrixWorld;
              for (let i = 0; i < matrices.length; i++) {
                m4.fromArray(matrices[i]).multiply(localMat);
                inst.setMatrixAt(i, m4);
                if (obj.material.name === 'BlackFlatBar228') {
                  const bar = new Mesh(obj.geometry, obj.material);
                  bar.matrixAutoUpdate = false;
                  bar.matrix.copy(m4);
                  bars.add(bar);
                }
              }
              inst.instanceMatrix.needsUpdate = true;
              inst.computeBoundingSphere();
              root.add(inst);
              if (obj.material.name === 'Mat_Tyres12') {
                tyreEntries.push({ geometry: obj.geometry, matrices });
              }
            });
          }
          if (tyreEntries.length) wheelShadowsInstanced(root, tyreEntries);
        } else {
          root = pack;
          root.name = 'Scenery_' + key;
          let tyres;
          root.traverse(obj => {
            if (!obj.isMesh) return;
            if (key !== 'outside' || /^Outside(239|240|241|262)_|^Print240_/.test(obj.name)) {
              obj.castShadow = obj.receiveShadow = true;
            }
            if (obj.material.map) obj.material.map.anisotropy = mobile ? 2 : 4;
            if (obj.material.name === 'BlackFlatBar228') {
              obj.updateWorldMatrix(true,false);
              const bar = obj.clone();
              bar.matrixAutoUpdate = false;
              bar.matrix.copy(obj.matrixWorld);
              bars.add(bar);
            }
            if (obj.material.name === 'Mat_Tyres12') tyres = obj.geometry;
          });
          if (tyres) wheelShadows(root, tyres);
        }
        if (key==='outside') {
          enhanceOutskirtsMaterials(root, mobile ? 2 : 4);
          await addRural(root,lite,loader);
          if (current !== request) return disposePack(root);
          marketCollision(bars);
          estateGrove.visible=true;
        }
        // Free CPU-side KTX2 mipmap buffers right after GPU upload.
        root.traverse(obj => {
          if (!obj.isMesh || !obj.material) return;
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const mat of mats) {
            for (const val of Object.values(mat)) {
              if (val?.isCompressedTexture && val.mipmaps?.length && !val.onUpdate) {
                val.onUpdate = () => { val.onUpdate = null; val.mipmaps = []; };
              }
            }
          }
        });
        if (bars.children.length) {
          collision = new CampusCollision().fromGraphNode(bars);
          world.subTrees.push(collision);
          for(const m of bars.children) if(key==='outside'){m.geometry.dispose();m.material.dispose();}
        }
        scene.add(root);
        active.add(key);
        refresh();
        if (status) status.textContent = '已显示';
      } catch (error) {
        if (current !== request) return;
        remove();
        if (input) input.checked = false;
        if (status) status.textContent = '失败，点按重试';
        console.warn(file, error);
      } finally {
        if (current === request) current = null;
      }
    }
    input?.addEventListener('change', () => {
      try { localStorage.setItem(pref,input.checked ? '1' : '0'); } catch {}
      if (input.checked) load();
      else remove();
    });
    controls.push(load);
  }
  return {
    active,
    async start() {
      // Stagger background work so the first frame and controls come first.
      for (const load of controls) {
        await new Promise(resolve => setTimeout(resolve, 250));
        await load();
      }
    }
  };
}

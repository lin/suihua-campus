import * as T from 'three';
import { softDisk } from './lighting.js';

export const MEMORIES_ENABLED = import.meta.env.VITE_ENABLE_MEMORIES === 'true';

const BASE = import.meta.env.BASE_URL;
const resolveAsset = (p) => (p && p.startsWith('/') ? `${BASE}${p.slice(1)}` : p);

const FALLBACK_MEMORIES = [
  {
    id: 'gate',
    title: '正门',
    subtitle: '校门记忆',
    category: '地标建筑',
    description: '绥化市第一中学正门。每天清晨与放学时分，这里汇聚着进出校园的脚步声与单车铃声。',
    pos: [-11, 0, 19],
    photos: [{ src: `${BASE}memories/gate.jpg`, caption: '正门老照片' }],
    view: { eye: [-4, 1.65, 28], target: [-1.5, 2.1, 8.79], fov: 32, period: 0 },
  },
];

export function memories(scene, camera, student) {
  const button = document.querySelector('#memory');
  const toggle = document.querySelector('#memory-toggle');
  const dialog = document.querySelector('#memory-dialog');

  if (!MEMORIES_ENABLED) {
    if (toggle) toggle.hidden = true;
    if (button) button.hidden = true;
    return {
      dialog,
      open() {},
      getItems() {
        return [];
      },
      setItems() {},
      setEnabled() {},
      setEditHandler() {},
      pickMarkerAt() {
        return null;
      },
      update() {},
    };
  }

  if (toggle) toggle.hidden = false;

  // Keep the central window visible while counting bays from the inspection spot.
  const inspect = ['study', 'facade'].includes(new URLSearchParams(location.search).get('ground'));
  const markers = new T.Group();
  markers.name = 'MemoryMarkersGroup';
  scene.add(markers);

  const haloMat = new T.SpriteMaterial({
    map: softDisk(),
    transparent: true,
    color: 0xffcf61,
    opacity: 0.85,
    depthWrite: false,
  });
  const ringGeo = new T.TorusGeometry(0.42, 0.036, 10, 32);
  const ringMat = new T.MeshBasicMaterial({
    color: 0xffecaa,
    transparent: true,
    opacity: 0.92,
  });
  const coreGeo = new T.OctahedronGeometry(0.18, 0);
  const coreMat = new T.MeshStandardMaterial({
    color: 0xffe49e,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.85,
    roughness: 0.2,
    metalness: 0.35,
  });
  const hitGeo = new T.SphereGeometry(0.95, 10, 10);
  const hitMat = new T.MeshBasicMaterial({ visible: false });

  let items = [];
  let nearest = null;
  let activeItem = null;
  let activePhotoIdx = 0;
  let savedCamera = null;
  let compareMode = false;
  let editHandler = null;
  let elapsed = 0;

  const cardEl = dialog.querySelector('.codex-card');
  const categoryEl = dialog.querySelector('#codex-category');
  const titleEl = dialog.querySelector('#codex-title');
  const subtitleEl = dialog.querySelector('#codex-subtitle');
  const editBtn = dialog.querySelector('#codex-edit');
  const closeXBtn = dialog.querySelector('#codex-close-x');
  const mediaEl = dialog.querySelector('#codex-media');
  const photoEl = dialog.querySelector('#codex-photo');
  const prevBtn = dialog.querySelector('#codex-prev');
  const nextBtn = dialog.querySelector('#codex-next');
  const counterEl = dialog.querySelector('#codex-counter');
  const captionEl = dialog.querySelector('#codex-caption');
  const thumbsEl = dialog.querySelector('#codex-thumbs');
  const descEl = dialog.querySelector('#codex-description');
  const bodyEl = dialog.querySelector('#codex-body');
  const compareBtn = dialog.querySelector('#compare');
  const backBtn = dialog.querySelector('#back');
  const compareBar = dialog.querySelector('#codex-compare-bar');
  const compareTitle = dialog.querySelector('#codex-compare-title');
  const compareReturnBtn = dialog.querySelector('#codex-compare-return');
  const compareCloseBtn = dialog.querySelector('#codex-compare-close');

  function rebuildMarkers() {
    while (markers.children.length > 0) {
      markers.remove(markers.children[0]);
    }
    items.forEach((item, index) => {
      const marker = new T.Group();
      marker.userData = { memoryIndex: index, memoryId: item.id, baseY: item.pos[1] + 1.48 };
      marker.position.set(item.pos[0], item.pos[1] + 1.48, item.pos[2]);

      const sprite = new T.Sprite(haloMat);
      sprite.scale.setScalar(2.35);

      const ring = new T.Mesh(ringGeo, ringMat);
      ring.name = 'ring';

      const core = new T.Mesh(coreGeo, coreMat);
      core.name = 'core';

      const hit = new T.Mesh(hitGeo, hitMat);
      hit.userData = { memoryIndex: index };

      marker.add(sprite, ring, core, hit);
      markers.add(marker);
    });
  }

  function display(enabled) {
    markers.visible = enabled;
    toggle.setAttribute('aria-pressed', String(enabled));
    toggle.textContent = enabled ? '记忆点开' : '记忆点关';
    nearest = null;
    button.hidden = true;
    for (const marker of markers.children) marker.visible = enabled;
  }

  // Default ON unless user explicitly turned it off
  display(localStorage.getItem('campus.memories') !== 'off');

  toggle.onclick = () => {
    display(!markers.visible);
    localStorage.setItem('campus.memories', markers.visible ? 'on' : 'off');
  };

  function renderPhotoGallery() {
    const photos = activeItem?.photos || [];
    if (photos.length === 0) {
      mediaEl.hidden = true;
      bodyEl.classList.add('codex-body-text-only');
      return;
    }
    mediaEl.hidden = false;
    bodyEl.classList.remove('codex-body-text-only');
    activePhotoIdx = Math.max(0, Math.min(activePhotoIdx, photos.length - 1));
    const current = photos[activePhotoIdx];
    photoEl.src = current.src;
    photoEl.alt = current.caption || activeItem.title || '';

    const hasMulti = photos.length > 1;
    prevBtn.hidden = !hasMulti;
    nextBtn.hidden = !hasMulti;
    counterEl.hidden = !hasMulti;
    if (hasMulti) {
      counterEl.textContent = `${activePhotoIdx + 1} / ${photos.length}`;
    }

    if (current.caption) {
      captionEl.textContent = current.caption;
      captionEl.hidden = false;
    } else {
      captionEl.textContent = '';
      captionEl.hidden = true;
    }

    thumbsEl.innerHTML = '';
    thumbsEl.hidden = !hasMulti;
    if (hasMulti) {
      photos.forEach((p, idx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'codex-thumb' + (idx === activePhotoIdx ? ' active' : '');
        const img = document.createElement('img');
        img.src = p.src;
        img.alt = p.caption || `照片 ${idx + 1}`;
        btn.appendChild(img);
        btn.onclick = () => {
          activePhotoIdx = idx;
          renderPhotoGallery();
        };
        thumbsEl.appendChild(btn);
      });
    }
  }

  function renderDescription(text) {
    descEl.innerHTML = '';
    const trimmed = (text || '').trim();
    if (!trimmed) {
      const p = document.createElement('p');
      p.className = 'codex-empty-desc';
      p.textContent = '暂无文字记录。';
      descEl.appendChild(p);
      return;
    }
    for (const para of trimmed.split(/\n{2,}/)) {
      const p = document.createElement('p');
      const lines = para.split('\n');
      lines.forEach((line, i) => {
        if (i > 0) p.appendChild(document.createElement('br'));
        p.appendChild(document.createTextNode(line));
      });
      descEl.appendChild(p);
    }
  }

  function enterCompareMode() {
    if (!activeItem?.view) return;
    if (!savedCamera) {
      savedCamera = [
        camera.position.clone(),
        camera.quaternion.clone(),
        student.visible,
        camera.fov,
        document.querySelector('[data-period][aria-pressed="true"]'),
      ];
    }
    const { eye, target, fov, period } = activeItem.view;
    if (Number.isInteger(period)) {
      const periodBtn = document.querySelectorAll('[data-period]')[period];
      if (periodBtn) periodBtn.click();
    }
    const targetFov = fov || 45;
    camera.fov = camera.aspect < 1 ? Math.min(85, targetFov * 1.65) : targetFov;
    camera.updateProjectionMatrix();
    student.visible = false;
    markers.visible = false;
    camera.position.set(...eye);
    camera.lookAt(...target);

    compareMode = true;
    dialog.classList.add('is-comparing');
    cardEl.hidden = true;
    compareBar.hidden = false;
    compareTitle.textContent = activeItem.title;
  }

  function restoreCamera() {
    if (!savedCamera) return;
    camera.position.copy(savedCamera[0]);
    camera.quaternion.copy(savedCamera[1]);
    student.visible = savedCamera[2];
    camera.fov = savedCamera[3];
    camera.updateProjectionMatrix();
    savedCamera[4]?.click();
    savedCamera = null;
  }

  function exitCompareMode() {
    compareMode = false;
    dialog.classList.remove('is-comparing');
    cardEl.hidden = false;
    compareBar.hidden = true;
    restoreCamera();
  }

  function open(explicitItem) {
    const targetItem = explicitItem || nearest;
    if (!targetItem || dialog.open) return;
    if (!explicitItem && !markers.visible) return;
    if (document.pointerLockElement) document.exitPointerLock();

    activeItem = targetItem;
    activePhotoIdx = 0;
    compareMode = false;
    dialog.classList.remove('is-comparing');
    cardEl.hidden = false;
    compareBar.hidden = true;

    categoryEl.textContent = targetItem.category || '校园记忆';
    titleEl.textContent = targetItem.title || '未命名记忆点';
    if (targetItem.subtitle) {
      subtitleEl.textContent = targetItem.subtitle;
      subtitleEl.hidden = false;
    } else {
      subtitleEl.textContent = '';
      subtitleEl.hidden = true;
    }

    renderPhotoGallery();
    renderDescription(targetItem.description);

    compareBtn.hidden = !targetItem.view;
    editBtn.hidden = !editHandler;

    dialog.showModal();
  }

  button.onclick = () => open();
  prevBtn.onclick = () => {
    const len = activeItem?.photos?.length || 0;
    if (len < 2) return;
    activePhotoIdx = (activePhotoIdx - 1 + len) % len;
    renderPhotoGallery();
  };
  nextBtn.onclick = () => {
    const len = activeItem?.photos?.length || 0;
    if (len < 2) return;
    activePhotoIdx = (activePhotoIdx + 1) % len;
    renderPhotoGallery();
  };
  compareBtn.onclick = enterCompareMode;
  compareReturnBtn.onclick = exitCompareMode;
  compareCloseBtn.onclick = () => dialog.close();
  backBtn.onclick = () => dialog.close();
  closeXBtn.onclick = () => dialog.close();

  editBtn.onclick = () => {
    const itemToEdit = activeItem;
    dialog.close();
    if (editHandler && itemToEdit) editHandler(itemToEdit);
  };

  dialog.addEventListener('click', (e) => {
    if (e.target === dialog && !compareMode) dialog.close();
  });

  dialog.onclose = () => {
    const wasVisible = toggle.getAttribute('aria-pressed') === 'true';
    restoreCamera();
    markers.visible = wasVisible;
    compareMode = false;
    dialog.classList.remove('is-comparing');
    cardEl.hidden = false;
    compareBar.hidden = true;
    activeItem = null;
  };

  async function loadMemories() {
    try {
      const url = import.meta.env.DEV
        ? `${BASE}memories/memories.json?t=${Date.now()}`
        : `${BASE}memories/memories.json`;
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (Array.isArray(data)) {
        items = data;
      } else {
        items = FALLBACK_MEMORIES;
      }
    } catch (err) {
      console.warn('Failed to load memories.json, using fallback:', err);
      items = FALLBACK_MEMORIES;
    }
    rebuildMarkers();
  }

  loadMemories();

  return {
    dialog,
    open,
    getItems() {
      return items;
    },
    setItems(nextItems) {
      items = Array.isArray(nextItems) ? nextItems : [];
      rebuildMarkers();
    },
    setEnabled(enabled) {
      display(Boolean(enabled));
      localStorage.setItem('campus.memories', enabled ? 'on' : 'off');
    },
    setEditHandler(fn) {
      editHandler = fn;
    },
    pickMarkerAt(raycaster) {
      if (!markers.visible || dialog.open) return null;
      const hits = raycaster.intersectObjects(markers.children, true);
      if (!hits.length) return null;
      let obj = hits[0].object;
      while (obj && obj.userData?.memoryIndex === undefined) obj = obj.parent;
      if (obj && Number.isInteger(obj.userData.memoryIndex)) {
        return items[obj.userData.memoryIndex] || null;
      }
      return null;
    },
    update(position, dt = 0.016) {
      if (!markers.visible) return;
      elapsed += dt;
      let best = 10;
      nearest = null;
      markers.children.forEach((m, i) => {
        const item = items[i];
        if (!item) return;
        const bob = Math.sin(elapsed * 2.2 + i * 1.1) * 0.12;
        m.position.y = m.userData.baseY + bob;
        const ring = m.getObjectByName('ring');
        if (ring) ring.quaternion.copy(camera.quaternion);
        const core = m.getObjectByName('core');
        if (core) {
          core.rotation.y = elapsed * 1.3 + i;
          core.rotation.x = Math.sin(elapsed * 0.9 + i) * 0.25;
        }
        const distance = m.position.distanceTo(position);
        const checking =
          inspect &&
          item.id === 'senior' &&
          Math.hypot(position.x + 126, position.z + 41.9) < 2;
        m.visible = !checking && distance > 1.8 && distance < 95;
        if (distance < best) {
          best = distance;
          nearest = item;
        }
      });
      button.hidden = !nearest;
      if (nearest) {
        const label =
          '◎  ' +
          nearest.title +
          ' · 查看记忆' +
          (matchMedia('(pointer:fine)').matches ? '  [E]' : '');
        if (button.textContent !== label) button.textContent = label;
      }
    },
  };
}

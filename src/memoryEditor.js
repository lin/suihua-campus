import * as T from 'three';

const CATEGORIES = ['校园记忆', '地标建筑', '老照片', '日常片段', '人物故事'];

function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('读取图片失败'));
    reader.readAsDataURL(file);
  });
}

export async function initMemoryEditor({
  scene,
  camera,
  domElement,
  album,
  getCampus,
  getPlayerPos,
  teleportTo,
}) {
  // Verify local dev write endpoint is reachable from localhost
  try {
    const res = await fetch('/__memory_api/ping');
    if (!res.ok) return null;
    const data = await res.json();
    if (!data?.ok) return null;
  } catch {
    return null;
  }

  // 3D Preview Beacon (cyan/blue so it stands out from saved gold markers)
  const previewGroup = new T.Group();
  previewGroup.name = 'MemoryEditorPreviewBeacon';
  previewGroup.visible = false;
  const ringMesh = new T.Mesh(
    new T.TorusGeometry(0.46, 0.042, 10, 32),
    new T.MeshBasicMaterial({ color: 0x2563eb, transparent: true, opacity: 0.92 })
  );
  ringMesh.position.y = 1.48;
  const coreMesh = new T.Mesh(
    new T.OctahedronGeometry(0.2, 0),
    new T.MeshBasicMaterial({ color: 0x38bdf8 })
  );
  coreMesh.position.y = 1.48;
  const stemMesh = new T.Mesh(
    new T.CylinderGeometry(0.025, 0.025, 1.48, 8),
    new T.MeshBasicMaterial({ color: 0x3b82f6, transparent: true, opacity: 0.75 })
  );
  stemMesh.position.y = 0.74;
  const baseDisc = new T.Mesh(
    new T.RingGeometry(0.22, 0.42, 24),
    new T.MeshBasicMaterial({ color: 0x2563eb, side: T.DoubleSide, transparent: true, opacity: 0.85 })
  );
  baseDisc.rotation.x = -Math.PI / 2;
  baseDisc.position.y = 0.04;
  previewGroup.add(ringMesh, coreMesh, stemMesh, baseDisc);
  scene.add(previewGroup);

  // Add author-only toggle button in #weather bar
  const weatherNav = document.querySelector('#weather');
  const toggleBtn = document.createElement('button');
  toggleBtn.id = 'memory-studio-toggle';
  toggleBtn.type = 'button';
  toggleBtn.setAttribute('aria-pressed', 'false');
  toggleBtn.textContent = '✦ 编辑记忆点';
  weatherNav?.appendChild(toggleBtn);

  // Create Studio Side Panel (Light Mode)
  const panel = document.createElement('aside');
  panel.id = 'memory-studio';
  panel.hidden = true;
  panel.innerHTML = `
    <div class="ms-header">
      <h3>记忆点编辑器 <span class="ms-dev-tag">仅本地作者</span></h3>
      <button type="button" class="codex-close-btn" id="ms-close" aria-label="关闭编辑器">✕</button>
    </div>
    <div class="ms-tabs">
      <button type="button" class="ms-tab active" data-ms-tab="form">新增 / 编辑</button>
      <button type="button" class="ms-tab" data-ms-tab="list">全部记忆点 (<span id="ms-count">0</span>)</button>
    </div>
    <div class="ms-scroll" id="ms-form-view">
      <div class="ms-pick-banner" id="ms-pick-banner">
        先在三维校园里选定位置，再填写百科标题、照片与文字，保存后直接写入游戏。
      </div>
      <div class="ms-row">
        <button type="button" class="ms-btn ms-btn-amber" id="ms-pick-3d">📍 在 3D 中选点</button>
        <button type="button" class="ms-btn" id="ms-use-player">放在角色位置</button>
        <button type="button" class="ms-btn" id="ms-new-draft">新建空白</button>
      </div>
      <div class="ms-coords" id="ms-coords">坐标：未选定（请点击 3D 场景或角色位置）</div>

      <div class="ms-field">
        <label for="ms-title">标题 *</label>
        <input id="ms-title" class="ms-input" type="text" placeholder="例如：高一教学楼门前 / 课间篮球场" />
      </div>

      <div class="ms-row">
        <div class="ms-field" style="flex:1">
          <label for="ms-category">分类</label>
          <select id="ms-category" class="ms-select">
            ${CATEGORIES.map((c) => `<option value="${c}">${c}</option>`).join('')}
          </select>
        </div>
        <div class="ms-field" style="flex:1">
          <label for="ms-subtitle">时间 / 副标题</label>
          <input id="ms-subtitle" class="ms-input" type="text" placeholder="例如：2006 年秋" />
        </div>
      </div>

      <div class="ms-field">
        <label for="ms-desc">百科文字 / 记忆描述</label>
        <textarea id="ms-desc" class="ms-textarea" placeholder="写下关于这个地点的回忆、故事或介绍（支持多段换行）…"></textarea>
      </div>

      <div class="ms-field">
        <label>照片（可多张，支持拖拽或粘贴）</label>
        <div class="ms-dropzone" id="ms-dropzone">
          点击选择图片 / 拖入图片到这里 / Ctrl+V 粘贴图片
          <input id="ms-file-input" type="file" accept="image/*" multiple hidden />
        </div>
        <div class="ms-photo-list" id="ms-photo-list"></div>
      </div>

      <div class="ms-field">
        <label>同角度 3D 镜头（可选）</label>
        <div class="ms-row">
          <button type="button" class="ms-btn" id="ms-capture-view">记录当前镜头角度</button>
          <button type="button" class="ms-btn" id="ms-clear-view" hidden>清除镜头</button>
        </div>
        <div class="ms-list-item-meta" id="ms-view-status">未绑定镜头（打开时仅展示百科卡片）</div>
      </div>
    </div>

    <div class="ms-scroll" id="ms-list-view" hidden>
      <div class="ms-list" id="ms-list"></div>
    </div>

    <div class="ms-footer" id="ms-footer">
      <button type="button" class="ms-btn ms-btn-danger" id="ms-delete" hidden>删除此点</button>
      <div style="flex:1"></div>
      <button type="button" class="ms-btn ms-btn-primary" id="ms-save">保存到游戏</button>
    </div>
  `;
  document.body.appendChild(panel);

  const toastEl = document.createElement('div');
  toastEl.className = 'ms-toast';
  toastEl.hidden = true;
  document.body.appendChild(toastEl);

  let toastTimer = null;
  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.hidden = true;
    }, 2800);
  }

  // Elements
  const closeBtn = panel.querySelector('#ms-close');
  const tabs = panel.querySelectorAll('.ms-tab');
  const countEl = panel.querySelector('#ms-count');
  const formView = panel.querySelector('#ms-form-view');
  const listView = panel.querySelector('#ms-list-view');
  const footerEl = panel.querySelector('#ms-footer');
  const pickBanner = panel.querySelector('#ms-pick-banner');
  const pick3dBtn = panel.querySelector('#ms-pick-3d');
  const usePlayerBtn = panel.querySelector('#ms-use-player');
  const newDraftBtn = panel.querySelector('#ms-new-draft');
  const coordsEl = panel.querySelector('#ms-coords');
  const titleInput = panel.querySelector('#ms-title');
  const categorySelect = panel.querySelector('#ms-category');
  const subtitleInput = panel.querySelector('#ms-subtitle');
  const descInput = panel.querySelector('#ms-desc');
  const dropzone = panel.querySelector('#ms-dropzone');
  const fileInput = panel.querySelector('#ms-file-input');
  const photoListEl = panel.querySelector('#ms-photo-list');
  const captureViewBtn = panel.querySelector('#ms-capture-view');
  const clearViewBtn = panel.querySelector('#ms-clear-view');
  const viewStatusEl = panel.querySelector('#ms-view-status');
  const listEl = panel.querySelector('#ms-list');
  const deleteBtn = panel.querySelector('#ms-delete');
  const saveBtn = panel.querySelector('#ms-save');

  let isOpen = false;
  let isPicking = false;
  let editingId = null; // null = new point
  let draftPos = null;
  let draftPhotos = [];
  let draftView = null;

  const raycaster = new T.Raycaster();
  const pointer = new T.Vector2();
  const groundPlane = new T.Plane(new T.Vector3(0, 1, 0), 0);
  const hitPoint = new T.Vector3();

  function setPicking(active) {
    isPicking = Boolean(active);
    document.body.classList.toggle('memory-picking-3d', isPicking);
    pick3dBtn.textContent = isPicking ? '✕ 取消 3D 选点' : '📍 在 3D 中选点';
    pickBanner.classList.toggle('active', isPicking);
    pickBanner.textContent = isPicking
      ? '选点模式已开启：移动鼠标预览位置，单击 3D 场景中的地面或建筑即可放置（按住拖动仍可旋转视角）。'
      : '先在三维校园里选定位置，再填写百科标题、照片与文字，保存后直接写入游戏。';
    if (!isPicking && !draftPos) {
      previewGroup.visible = false;
    }
  }

  function updateCoordsUI() {
    if (draftPos) {
      coordsEl.textContent = `坐标：X ${draftPos[0].toFixed(2)}, Y ${draftPos[1].toFixed(2)}, Z ${draftPos[2].toFixed(2)}`;
      previewGroup.position.set(draftPos[0], draftPos[1], draftPos[2]);
      previewGroup.visible = isOpen;
    } else {
      coordsEl.textContent = '坐标：未选定（请点击 3D 场景或角色位置）';
      if (!isPicking) previewGroup.visible = false;
    }
  }

  function updateViewUI() {
    if (draftView) {
      viewStatusEl.textContent = `已绑定镜头：(${draftView.eye.map((n) => n.toFixed(1)).join(', ')}) · FOV ${draftView.fov}°`;
      clearViewBtn.hidden = false;
    } else {
      viewStatusEl.textContent = '未绑定镜头（打开时仅展示百科卡片）';
      clearViewBtn.hidden = true;
    }
  }

  function renderDraftPhotos() {
    photoListEl.innerHTML = '';
    draftPhotos.forEach((p, idx) => {
      const row = document.createElement('div');
      row.className = 'ms-photo-item';
      const img = document.createElement('img');
      img.src = p.src;
      img.alt = p.caption || '';
      const cap = document.createElement('input');
      cap.type = 'text';
      cap.placeholder = '图片说明（可选）';
      cap.value = p.caption || '';
      cap.oninput = () => {
        draftPhotos[idx].caption = cap.value;
      };
      const rm = document.createElement('button');
      rm.type = 'button';
      rm.className = 'ms-btn ms-btn-danger';
      rm.textContent = '删';
      rm.onclick = () => {
        draftPhotos.splice(idx, 1);
        renderDraftPhotos();
      };
      row.append(img, cap, rm);
      photoListEl.appendChild(row);
    });
  }

  function resetDraft() {
    editingId = null;
    draftPos = null;
    draftPhotos = [];
    draftView = null;
    titleInput.value = '';
    categorySelect.value = CATEGORIES[0];
    subtitleInput.value = '';
    descInput.value = '';
    deleteBtn.hidden = true;
    saveBtn.textContent = '保存到游戏';
    updateCoordsUI();
    updateViewUI();
    renderDraftPhotos();
  }

  function loadDraftFromItem(item) {
    editingId = item.id;
    draftPos = [...item.pos];
    draftPhotos = (item.photos || []).map((p) => ({ src: p.src, caption: p.caption || '' }));
    draftView = item.view
      ? {
          eye: [...item.view.eye],
          target: [...item.view.target],
          fov: item.view.fov || 45,
          period: Number.isInteger(item.view.period) ? item.view.period : 0,
        }
      : null;
    titleInput.value = item.title || '';
    categorySelect.value = CATEGORIES.includes(item.category) ? item.category : CATEGORIES[0];
    subtitleInput.value = item.subtitle || '';
    descInput.value = item.description || '';
    deleteBtn.hidden = false;
    saveBtn.textContent = '更新并保存到游戏';
    updateCoordsUI();
    updateViewUI();
    renderDraftPhotos();
    switchTab('form');
  }

  function switchTab(name) {
    tabs.forEach((t) => t.classList.toggle('active', t.dataset.msTab === name));
    formView.hidden = name !== 'form';
    footerEl.hidden = name !== 'form';
    listView.hidden = name !== 'list';
    if (name === 'list') {
      setPicking(false);
      renderList();
    }
  }

  function renderList() {
    const items = album.getItems();
    countEl.textContent = String(items.length);
    listEl.innerHTML = '';
    if (items.length === 0) {
      listEl.innerHTML = '<div class="ms-list-item-meta">还没有记忆点，点击“新增 / 编辑”添加一个吧。</div>';
      return;
    }
    items.forEach((item) => {
      const card = document.createElement('div');
      card.className = 'ms-list-item';
      const head = document.createElement('div');
      head.className = 'ms-list-item-head';
      const title = document.createElement('span');
      title.className = 'ms-list-item-title';
      title.textContent = item.title;
      const cat = document.createElement('span');
      cat.className = 'ms-dev-tag';
      cat.textContent = item.category || '校园记忆';
      head.append(title, cat);

      const meta = document.createElement('div');
      meta.className = 'ms-list-item-meta';
      const photoCount = item.photos?.length || 0;
      meta.textContent = `${photoCount} 张图 · (${item.pos.map((n) => Number(n).toFixed(1)).join(', ')})`;

      const actions = document.createElement('div');
      actions.className = 'ms-row';
      const goBtn = document.createElement('button');
      goBtn.type = 'button';
      goBtn.className = 'ms-btn';
      goBtn.textContent = '传送过去';
      goBtn.onclick = () => {
        teleportTo?.(item.pos);
        showToast(`已传送到「${item.title}」附近`);
      };
      const viewBtn = document.createElement('button');
      viewBtn.type = 'button';
      viewBtn.className = 'ms-btn';
      viewBtn.textContent = '预览';
      viewBtn.onclick = () => album.open(item);

      const editItemBtn = document.createElement('button');
      editItemBtn.type = 'button';
      editItemBtn.className = 'ms-btn ms-btn-primary';
      editItemBtn.textContent = '编辑';
      editItemBtn.onclick = () => loadDraftFromItem(item);

      actions.append(goBtn, viewBtn, editItemBtn);
      card.append(head, meta, actions);
      listEl.appendChild(card);
    });
  }

  function setStudioOpen(open) {
    isOpen = Boolean(open);
    panel.hidden = !isOpen;
    toggleBtn.setAttribute('aria-pressed', String(isOpen));
    if (isOpen) {
      album.setEnabled(true);
      countEl.textContent = String(album.getItems().length);
      updateCoordsUI();
    } else {
      setPicking(false);
      previewGroup.visible = false;
    }
  }

  async function uploadFiles(files) {
    const imageFiles = Array.from(files || []).filter((f) => f.type.startsWith('image/'));
    if (!imageFiles.length) return;
    showToast(`正在上传 ${imageFiles.length} 张图片…`);
    for (const file of imageFiles) {
      try {
        const dataUrl = await fileToDataUrl(file);
        const res = await fetch('/__memory_api/upload', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ filename: file.name || 'memory.jpg', dataUrl }),
        });
        const result = await res.json();
        if (!res.ok || !result.ok) throw new Error(result.error || '上传失败');
        draftPhotos.push({ src: result.src, caption: '' });
      } catch (err) {
        showToast(`图片上传失败：${err.message}`);
      }
    }
    renderDraftPhotos();
    showToast('图片已保存到 public/memories/');
  }

  async function persistAll(nextItems, message) {
    saveBtn.disabled = true;
    try {
      const res = await fetch('/__memory_api/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ memories: nextItems }),
      });
      const result = await res.json();
      if (!res.ok || !result.ok) throw new Error(result.error || '保存失败');
      album.setItems(nextItems);
      countEl.textContent = String(nextItems.length);
      showToast(message || `已写入游戏！共 ${nextItems.length} 个记忆点`);
      return true;
    } catch (err) {
      showToast(`保存失败：${err.message}`);
      return false;
    } finally {
      saveBtn.disabled = false;
    }
  }

  // Raycast helper for 3D placement
  function raycastScene(clientX, clientY) {
    const rect = domElement.getBoundingClientRect();
    pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);

    const campus = getCampus?.();
    if (campus) {
      const hits = raycaster.intersectObject(campus, true);
      if (hits.length > 0) {
        return [hits[0].point.x, hits[0].point.y, hits[0].point.z];
      }
    }
    if (raycaster.ray.intersectPlane(groundPlane, hitPoint)) {
      return [hitPoint.x, hitPoint.y, hitPoint.z];
    }
    return null;
  }

  // Track click vs drag on 3D canvas
  let downX = 0;
  let downY = 0;
  domElement.addEventListener('mousedown', (e) => {
    if (e.button === 0) {
      downX = e.clientX;
      downY = e.clientY;
    }
  });
  domElement.addEventListener('mousemove', (e) => {
    if (!isPicking) return;
    const pt = raycastScene(e.clientX, e.clientY);
    if (pt) {
      previewGroup.position.set(pt[0], pt[1], pt[2]);
      previewGroup.visible = true;
    }
  });
  domElement.addEventListener('mouseup', (e) => {
    if (e.button !== 0 || !isPicking) return;
    const dist = Math.hypot(e.clientX - downX, e.clientY - downY);
    if (dist > 5) return; // User was dragging camera, not clicking to place
    const pt = raycastScene(e.clientX, e.clientY);
    if (pt) {
      draftPos = pt.map((n) => Number(n.toFixed(2)));
      setPicking(false);
      updateCoordsUI();
      showToast('已选定 3D 位置');
    }
  });

  // UI Event bindings
  toggleBtn.onclick = () => setStudioOpen(!isOpen);
  closeBtn.onclick = () => setStudioOpen(false);
  tabs.forEach((t) => {
    t.onclick = () => switchTab(t.dataset.msTab);
  });
  pick3dBtn.onclick = () => setPicking(!isPicking);
  usePlayerBtn.onclick = () => {
    const p = getPlayerPos?.();
    if (!p) return;
    draftPos = [Number(p.x.toFixed(2)), Number(p.y.toFixed(2)), Number(p.z.toFixed(2))];
    setPicking(false);
    updateCoordsUI();
    showToast('已设为当前角色位置');
  };
  newDraftBtn.onclick = () => {
    resetDraft();
    setPicking(true);
  };

  dropzone.onclick = () => fileInput.click();
  fileInput.onchange = () => {
    if (fileInput.files?.length) uploadFiles(fileInput.files);
    fileInput.value = '';
  };
  dropzone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropzone.classList.add('dragover');
  });
  dropzone.addEventListener('dragleave', () => dropzone.classList.remove('dragover'));
  dropzone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropzone.classList.remove('dragover');
    if (e.dataTransfer?.files?.length) uploadFiles(e.dataTransfer.files);
  });
  window.addEventListener('paste', (e) => {
    if (!isOpen || formView.hidden) return;
    const files = [];
    for (const item of e.clipboardData?.items || []) {
      if (item.type.startsWith('image/')) {
        const f = item.getAsFile();
        if (f) files.push(f);
      }
    }
    if (files.length) uploadFiles(files);
  });

  captureViewBtn.onclick = () => {
    const dir = new T.Vector3();
    camera.getWorldDirection(dir);
    const target = camera.position.clone().addScaledVector(dir, 18);
    const periods = Array.from(document.querySelectorAll('[data-period]'));
    const periodIdx = Math.max(
      0,
      periods.findIndex((b) => b.getAttribute('aria-pressed') === 'true')
    );
    draftView = {
      eye: [camera.position.x, camera.position.y, camera.position.z].map((n) => Number(n.toFixed(2))),
      target: [target.x, target.y, target.z].map((n) => Number(n.toFixed(2))),
      fov: Number(camera.fov.toFixed(1)),
      period: periodIdx,
    };
    updateViewUI();
    showToast('已记录当前 3D 镜头角度');
  };
  clearViewBtn.onclick = () => {
    draftView = null;
    updateViewUI();
  };

  saveBtn.onclick = async () => {
    const title = titleInput.value.trim();
    if (!title) {
      showToast('请先填写记忆点标题');
      titleInput.focus();
      return;
    }
    if (!draftPos) {
      showToast('请先在 3D 场景中选点或使用角色位置');
      return;
    }
    const entry = {
      id: editingId || `mem-${Date.now().toString(36)}`,
      title,
      subtitle: subtitleInput.value.trim(),
      category: categorySelect.value,
      description: descInput.value.trim(),
      pos: [...draftPos],
      photos: draftPhotos.map((p) => ({ src: p.src, caption: (p.caption || '').trim() })),
    };
    if (draftView) entry.view = draftView;

    const current = [...album.getItems()];
    const idx = editingId ? current.findIndex((x) => x.id === editingId) : -1;
    if (idx >= 0) {
      current[idx] = entry;
    } else {
      current.push(entry);
    }
    const ok = await persistAll(current, idx >= 0 ? `已更新「${title}」并写入游戏` : `已新增「${title}」并写入游戏`);
    if (ok) {
      editingId = entry.id;
      deleteBtn.hidden = false;
      saveBtn.textContent = '更新并保存到游戏';
    }
  };

  deleteBtn.onclick = async () => {
    if (!editingId) return;
    const target = album.getItems().find((x) => x.id === editingId);
    if (!window.confirm(`确定要删除记忆点「${target?.title || editingId}」吗？`)) return;
    const next = album.getItems().filter((x) => x.id !== editingId);
    const ok = await persistAll(next, `已删除「${target?.title || editingId}」`);
    if (ok) resetDraft();
  };

  // Register edit button inside Codex reader modal
  album.setEditHandler((item) => {
    setStudioOpen(true);
    loadDraftFromItem(item);
  });

  return {
    isPicking: () => isPicking,
    update(dt = 0.016) {
      if (!previewGroup.visible) return;
      ringMesh.quaternion.copy(camera.quaternion);
      coreMesh.rotation.y += dt * 2.2;
    },
  };
}

// Lightweight Light-Mode interactive tuner for pine trees (size, density, color)
export const DEFAULT_PINE_PARAMS = {
  scale: 1.0,
  boughs: 74,
  coreCount: 26,
  clusterScale: 1.0,
  color: '#9ab09e',
  rough: 0.84,
  env: 0.10,
  innerTint: '#adc6c1',
  outerTint: '#ccefe6',
};

function hexToRgbNorm(hex) {
  const clean = hex.replace('#', '');
  const n = parseInt(clean.length === 3 ? clean.split('').map(c => c + c).join('') : clean, 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

export function normalizePineParams(p = {}) {
  const merged = { ...DEFAULT_PINE_PARAMS, ...p };
  return {
    ...merged,
    innerRgb: merged.innerRgb || hexToRgbNorm(merged.innerTint),
    outerRgb: merged.outerRgb || hexToRgbNorm(merged.outerTint),
  };
}

export function mountPineTuner({ onScaleChange, onMaterialChange, onRebuild, onReset }) {
  if (typeof document === 'undefined') return;
  if (document.getElementById('pine-tuner-root')) return;

  const state = { ...DEFAULT_PINE_PARAMS };

  const style = document.createElement('style');
  style.textContent = `
    #pine-tuner-root {
      position: fixed;
      top: 64px;
      right: 16px;
      z-index: 9000;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", sans-serif;
      color: #0f172a;
      font-size: 12px;
      line-height: 1.4;
      pointer-events: auto;
    }
    .pt-toggle {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 7px 12px;
      background: rgba(255, 255, 255, 0.94);
      color: #0f172a;
      border: 1px solid #cbd5e1;
      border-radius: 999px;
      box-shadow: 0 2px 10px rgba(15, 23, 42, 0.10);
      cursor: pointer;
      font-size: 12px;
      font-weight: 600;
      backdrop-filter: blur(8px);
    }
    .pt-toggle:hover { background: #ffffff; border-color: #94a3b8; }
    .pt-panel {
      width: 268px;
      margin-top: 8px;
      background: rgba(255, 255, 255, 0.96);
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      box-shadow: 0 10px 28px rgba(15, 23, 42, 0.14);
      backdrop-filter: blur(10px);
      overflow: hidden;
      display: none;
    }
    .pt-panel.open { display: block; }
    .pt-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 10px 14px;
      background: #f8fafc;
      border-bottom: 1px solid #e2e8f0;
      font-weight: 600;
      font-size: 13px;
    }
    .pt-close {
      border: none;
      background: transparent;
      color: #64748b;
      font-size: 16px;
      cursor: pointer;
      padding: 0 4px;
      line-height: 1;
    }
    .pt-close:hover { color: #0f172a; }
    .pt-body {
      padding: 12px 14px;
      display: flex;
      flex-direction: column;
      gap: 10px;
      max-height: 70vh;
      overflow-y: auto;
    }
    .pt-group-title {
      font-size: 11px;
      font-weight: 600;
      color: #64748b;
      letter-spacing: 0.04em;
      margin-top: 2px;
    }
    .pt-row {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .pt-label {
      display: flex;
      justify-content: space-between;
      align-items: center;
      color: #334155;
    }
    .pt-val {
      font-variant-numeric: tabular-nums;
      color: #0f172a;
      font-weight: 600;
    }
    .pt-range {
      width: 100%;
      accent-color: #16a34a;
      cursor: pointer;
    }
    .pt-color-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      color: #334155;
    }
    .pt-color {
      width: 38px;
      height: 22px;
      padding: 0;
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      background: #ffffff;
      cursor: pointer;
    }
    .pt-actions {
      display: flex;
      gap: 8px;
      padding: 10px 14px;
      background: #f8fafc;
      border-top: 1px solid #e2e8f0;
    }
    .pt-btn {
      flex: 1;
      padding: 6px 10px;
      border-radius: 8px;
      border: 1px solid #cbd5e1;
      background: #ffffff;
      color: #0f172a;
      font-size: 12px;
      font-weight: 500;
      cursor: pointer;
    }
    .pt-btn:hover { background: #f1f5f9; }
    .pt-btn.primary {
      background: #16a34a;
      border-color: #16a34a;
      color: #ffffff;
    }
    .pt-btn.primary:hover { background: #15803d; }
  `;
  document.head.appendChild(style);

  const root = document.createElement('div');
  root.id = 'pine-tuner-root';
  root.innerHTML = `
    <button type="button" class="pt-toggle" id="pt-toggle">松树参数</button>
    <div class="pt-panel" id="pt-panel">
      <div class="pt-head">
        <span>松树调试</span>
        <button type="button" class="pt-close" id="pt-close" title="收起">&times;</button>
      </div>
      <div class="pt-body">
        <div class="pt-group-title">大小</div>
        <div class="pt-row">
          <div class="pt-label"><span>整体缩放</span><span class="pt-val" id="pt-v-scale">1.00</span></div>
          <input class="pt-range" id="pt-scale" type="range" min="0.50" max="1.80" step="0.02" value="${state.scale}">
        </div>

        <div class="pt-group-title">疏密（松手后更新）</div>
        <div class="pt-row">
          <div class="pt-label"><span>大枝数量</span><span class="pt-val" id="pt-v-boughs">${state.boughs}</span></div>
          <input class="pt-range" id="pt-boughs" type="range" min="24" max="110" step="2" value="${state.boughs}">
        </div>
        <div class="pt-row">
          <div class="pt-label"><span>单簇大小</span><span class="pt-val" id="pt-v-clusterScale">1.00</span></div>
          <input class="pt-range" id="pt-clusterScale" type="range" min="0.55" max="1.65" step="0.05" value="${state.clusterScale}">
        </div>
        <div class="pt-row">
          <div class="pt-label"><span>树干内核簇</span><span class="pt-val" id="pt-v-coreCount">${state.coreCount}</span></div>
          <input class="pt-range" id="pt-coreCount" type="range" min="0" max="44" step="2" value="${state.coreCount}">
        </div>

        <div class="pt-group-title">颜色与质感</div>
        <div class="pt-color-row">
          <span>整体主色</span>
          <input class="pt-color" id="pt-color" type="color" value="${state.color}">
        </div>
        <div class="pt-color-row">
          <span>内暗色调（松手）</span>
          <input class="pt-color" id="pt-innerTint" type="color" value="${state.innerTint}">
        </div>
        <div class="pt-color-row">
          <span>外亮色调（松手）</span>
          <input class="pt-color" id="pt-outerTint" type="color" value="${state.outerTint}">
        </div>
        <div class="pt-row">
          <div class="pt-label"><span>粗糙度</span><span class="pt-val" id="pt-v-rough">0.84</span></div>
          <input class="pt-range" id="pt-rough" type="range" min="0.30" max="1.00" step="0.02" value="${state.rough}">
        </div>
        <div class="pt-row">
          <div class="pt-label"><span>环境反射</span><span class="pt-val" id="pt-v-env">0.10</span></div>
          <input class="pt-range" id="pt-env" type="range" min="0.00" max="0.45" step="0.01" value="${state.env}">
        </div>
      </div>
      <div class="pt-actions">
        <button type="button" class="pt-btn" id="pt-reset">重置</button>
        <button type="button" class="pt-btn primary" id="pt-copy">复制参数</button>
      </div>
    </div>
  `;
  document.body.appendChild(root);

  const panel = root.querySelector('#pt-panel');
  const toggle = root.querySelector('#pt-toggle');
  const close = root.querySelector('#pt-close');
  const copyBtn = root.querySelector('#pt-copy');
  const resetBtn = root.querySelector('#pt-reset');

  const openPanel = new URLSearchParams(window.location.search).get('pineLab') === '1';
  if (openPanel) panel.classList.add('open');

  toggle.addEventListener('click', () => panel.classList.toggle('open'));
  close.addEventListener('click', () => panel.classList.remove('open'));

  const bindRange = (id, fmt, onInput, onChange) => {
    const el = root.querySelector(`#pt-${id}`);
    const val = root.querySelector(`#pt-v-${id}`);
    el.addEventListener('input', () => {
      const v = Number(el.value);
      state[id] = v;
      val.textContent = fmt(v);
      if (onInput) onInput(v);
    });
    if (onChange) {
      el.addEventListener('change', () => onChange(Number(el.value)));
    }
  };

  bindRange('scale', v => v.toFixed(2), v => onScaleChange?.(v));
  bindRange('boughs', v => String(Math.round(v)), null, () => onRebuild?.(normalizePineParams(state)));
  bindRange('clusterScale', v => v.toFixed(2), null, () => onRebuild?.(normalizePineParams(state)));
  bindRange('coreCount', v => String(Math.round(v)), null, () => onRebuild?.(normalizePineParams(state)));
  bindRange('rough', v => v.toFixed(2), () => onMaterialChange?.(state));
  bindRange('env', v => v.toFixed(2), () => onMaterialChange?.(state));

  const colorEl = root.querySelector('#pt-color');
  colorEl.addEventListener('input', () => {
    state.color = colorEl.value;
    onMaterialChange?.(state);
  });

  for (const key of ['innerTint', 'outerTint']) {
    const el = root.querySelector(`#pt-${key}`);
    el.addEventListener('change', () => {
      state[key] = el.value;
      onRebuild?.(normalizePineParams(state));
    });
  }

  copyBtn.addEventListener('click', async () => {
    const text = JSON.stringify(state, null, 2);
    try {
      await navigator.clipboard.writeText(text);
      const prev = copyBtn.textContent;
      copyBtn.textContent = '已复制';
      setTimeout(() => { copyBtn.textContent = prev; }, 1200);
    } catch {
      window.prompt('复制当前松树参数：', text);
    }
  });

  resetBtn.addEventListener('click', () => {
    Object.assign(state, DEFAULT_PINE_PARAMS);
    root.querySelector('#pt-scale').value = state.scale;
    root.querySelector('#pt-v-scale').textContent = state.scale.toFixed(2);
    root.querySelector('#pt-boughs').value = state.boughs;
    root.querySelector('#pt-v-boughs').textContent = String(state.boughs);
    root.querySelector('#pt-clusterScale').value = state.clusterScale;
    root.querySelector('#pt-v-clusterScale').textContent = state.clusterScale.toFixed(2);
    root.querySelector('#pt-coreCount').value = state.coreCount;
    root.querySelector('#pt-v-coreCount').textContent = String(state.coreCount);
    root.querySelector('#pt-color').value = state.color;
    root.querySelector('#pt-innerTint').value = state.innerTint;
    root.querySelector('#pt-outerTint').value = state.outerTint;
    root.querySelector('#pt-rough').value = state.rough;
    root.querySelector('#pt-v-rough').textContent = state.rough.toFixed(2);
    root.querySelector('#pt-env').value = state.env;
    root.querySelector('#pt-v-env').textContent = state.env.toFixed(2);
    onReset?.();
  });
}

// Lightweight Light-Mode interactive tuner for weeping willows (size, density, drape, color)
export const DEFAULT_WILLOW_PARAMS = {
  scale: 1.0,
  mainLimbs: 7,
  domeCount: 26,
  drapeScale: 1.0,
  widthScale: 1.0,
  color: '#b6cc9e',
  rough: 0.76,
  env: 0.14,
};

export function mountWillowTuner({ onScaleChange, onMaterialChange, onRebuild, onReset }) {
  if (typeof document === 'undefined') return;
  if (document.getElementById('willow-tuner-root')) return;

  const state = { ...DEFAULT_WILLOW_PARAMS };

  const style = document.createElement('style');
  style.textContent = `
    #willow-tuner-root {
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
    .wt-toggle {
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
    .wt-toggle:hover { background: #ffffff; border-color: #94a3b8; }
    .wt-panel {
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
    .wt-panel.open { display: block; }
    .wt-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 10px 14px;
      background: #f8fafc;
      border-bottom: 1px solid #e2e8f0;
      font-weight: 600;
      font-size: 13px;
    }
    .wt-close {
      border: none;
      background: transparent;
      color: #64748b;
      font-size: 16px;
      cursor: pointer;
      padding: 0 4px;
      line-height: 1;
    }
    .wt-close:hover { color: #0f172a; }
    .wt-body {
      padding: 12px 14px;
      display: flex;
      flex-direction: column;
      gap: 10px;
      max-height: 70vh;
      overflow-y: auto;
    }
    .wt-group-title {
      font-size: 11px;
      font-weight: 600;
      color: #64748b;
      letter-spacing: 0.04em;
      margin-top: 2px;
    }
    .wt-row {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .wt-label {
      display: flex;
      justify-content: space-between;
      align-items: center;
      color: #334155;
    }
    .wt-val {
      font-variant-numeric: tabular-nums;
      color: #0f172a;
      font-weight: 600;
    }
    .wt-range {
      width: 100%;
      accent-color: #16a34a;
      cursor: pointer;
    }
    .wt-color-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      color: #334155;
    }
    .wt-color {
      width: 38px;
      height: 22px;
      padding: 0;
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      background: #ffffff;
      cursor: pointer;
    }
    .wt-actions {
      display: flex;
      gap: 8px;
      padding: 10px 14px;
      background: #f8fafc;
      border-top: 1px solid #e2e8f0;
    }
    .wt-btn {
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
    .wt-btn:hover { background: #f1f5f9; }
    .wt-btn.primary {
      background: #16a34a;
      border-color: #16a34a;
      color: #ffffff;
    }
    .wt-btn.primary:hover { background: #15803d; }
  `;
  document.head.appendChild(style);

  const root = document.createElement('div');
  root.id = 'willow-tuner-root';
  root.innerHTML = `
    <button type="button" class="wt-toggle" id="wt-toggle">柳树参数</button>
    <div class="wt-panel" id="wt-panel">
      <div class="wt-head">
        <span>柳树调试</span>
        <button type="button" class="wt-close" id="wt-close" title="收起">&times;</button>
      </div>
      <div class="wt-body">
        <div class="wt-group-title">大小</div>
        <div class="wt-row">
          <div class="wt-label"><span>整体缩放</span><span class="wt-val" id="wt-v-scale">1.00</span></div>
          <input class="wt-range" id="wt-scale" type="range" min="0.50" max="1.60" step="0.02" value="${state.scale}">
        </div>

        <div class="wt-group-title">疏密与垂帘（松手后更新）</div>
        <div class="wt-row">
          <div class="wt-label"><span>主枝数量</span><span class="wt-val" id="wt-v-mainLimbs">${state.mainLimbs}</span></div>
          <input class="wt-range" id="wt-mainLimbs" type="range" min="3" max="12" step="1" value="${state.mainLimbs}">
        </div>
        <div class="wt-row">
          <div class="wt-label"><span>顶部帘束</span><span class="wt-val" id="wt-v-domeCount">${state.domeCount}</span></div>
          <input class="wt-range" id="wt-domeCount" type="range" min="8" max="44" step="2" value="${state.domeCount}">
        </div>
        <div class="wt-row">
          <div class="wt-label"><span>垂帘长度</span><span class="wt-val" id="wt-v-drapeScale">1.00</span></div>
          <input class="wt-range" id="wt-drapeScale" type="range" min="0.55" max="1.45" step="0.05" value="${state.drapeScale}">
        </div>
        <div class="wt-row">
          <div class="wt-label"><span>垂帘宽度</span><span class="wt-val" id="wt-v-widthScale">1.00</span></div>
          <input class="wt-range" id="wt-widthScale" type="range" min="0.55" max="1.50" step="0.05" value="${state.widthScale}">
        </div>

        <div class="wt-group-title">颜色与质感</div>
        <div class="wt-color-row">
          <span>整体主色</span>
          <input class="wt-color" id="wt-color" type="color" value="${state.color}">
        </div>
        <div class="wt-row">
          <div class="wt-label"><span>粗糙度</span><span class="wt-val" id="wt-v-rough">0.76</span></div>
          <input class="wt-range" id="wt-rough" type="range" min="0.30" max="1.00" step="0.02" value="${state.rough}">
        </div>
        <div class="wt-row">
          <div class="wt-label"><span>环境反射</span><span class="wt-val" id="wt-v-env">0.14</span></div>
          <input class="wt-range" id="wt-env" type="range" min="0.00" max="0.45" step="0.01" value="${state.env}">
        </div>
      </div>
      <div class="wt-actions">
        <button type="button" class="wt-btn" id="wt-reset">重置</button>
        <button type="button" class="wt-btn primary" id="wt-copy">复制参数</button>
      </div>
    </div>
  `;
  document.body.appendChild(root);

  const panel = root.querySelector('#wt-panel');
  const toggle = root.querySelector('#wt-toggle');
  const close = root.querySelector('#wt-close');
  const copyBtn = root.querySelector('#wt-copy');
  const resetBtn = root.querySelector('#wt-reset');

  if (new URLSearchParams(window.location.search).get('willowLab') === '1') {
    panel.classList.add('open');
  }

  toggle.addEventListener('click', () => panel.classList.toggle('open'));
  close.addEventListener('click', () => panel.classList.remove('open'));

  const bindRange = (id, fmt, onInput, onChange) => {
    const el = root.querySelector(`#wt-${id}`);
    const val = root.querySelector(`#wt-v-${id}`);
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
  bindRange('mainLimbs', v => String(Math.round(v)), null, () => onRebuild?.({ ...state }));
  bindRange('domeCount', v => String(Math.round(v)), null, () => onRebuild?.({ ...state }));
  bindRange('drapeScale', v => v.toFixed(2), null, () => onRebuild?.({ ...state }));
  bindRange('widthScale', v => v.toFixed(2), null, () => onRebuild?.({ ...state }));
  bindRange('rough', v => v.toFixed(2), () => onMaterialChange?.(state));
  bindRange('env', v => v.toFixed(2), () => onMaterialChange?.(state));

  const colorEl = root.querySelector('#wt-color');
  colorEl.addEventListener('input', () => {
    state.color = colorEl.value;
    onMaterialChange?.(state);
  });

  copyBtn.addEventListener('click', async () => {
    const text = JSON.stringify(state, null, 2);
    try {
      await navigator.clipboard.writeText(text);
      const prev = copyBtn.textContent;
      copyBtn.textContent = '已复制';
      setTimeout(() => { copyBtn.textContent = prev; }, 1200);
    } catch {
      window.prompt('复制当前柳树参数：', text);
    }
  });

  resetBtn.addEventListener('click', () => {
    Object.assign(state, DEFAULT_WILLOW_PARAMS);
    root.querySelector('#wt-scale').value = state.scale;
    root.querySelector('#wt-v-scale').textContent = state.scale.toFixed(2);
    root.querySelector('#wt-mainLimbs').value = state.mainLimbs;
    root.querySelector('#wt-v-mainLimbs').textContent = String(state.mainLimbs);
    root.querySelector('#wt-domeCount').value = state.domeCount;
    root.querySelector('#wt-v-domeCount').textContent = String(state.domeCount);
    root.querySelector('#wt-drapeScale').value = state.drapeScale;
    root.querySelector('#wt-v-drapeScale').textContent = state.drapeScale.toFixed(2);
    root.querySelector('#wt-widthScale').value = state.widthScale;
    root.querySelector('#wt-v-widthScale').textContent = state.widthScale.toFixed(2);
    root.querySelector('#wt-color').value = state.color;
    root.querySelector('#wt-rough').value = state.rough;
    root.querySelector('#wt-v-rough').textContent = state.rough.toFixed(2);
    root.querySelector('#wt-env').value = state.env;
    root.querySelector('#wt-v-env').textContent = state.env.toFixed(2);
    onReset?.();
  });
}

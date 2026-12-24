import * as THREE from 'three';

// Both motor heads share one double-sided set of clock faces.
export function gateClock(campus, getMinutes = null) {
  const materials = new Set();
  campus.traverse(o => {
    if (o.material?.name === 'Gate88Clock') materials.add(o.material);
  });
  if (!materials.size) return;
  const panel = document.createElement('canvas');
  panel.width = 512;
  panel.height = 192;
  const ctx = panel.getContext('2d');
  const led = new THREE.CanvasTexture(panel);
  led.flipY = false;
  led.colorSpace = THREE.SRGBColorSpace;
  for (const mat of materials) {
    mat.map = mat.emissiveMap = led;
    mat.emissive.set(0xffffff);
    mat.emissiveIntensity = .38;
  }
  const time = new Intl.DateTimeFormat('en-GB', {
    timeZone:'Asia/Shanghai', hour:'2-digit', minute:'2-digit', hourCycle:'h23'
  });
  const digits = ['111101101101111','010110010010111','111001111100111',
    '111001111001111','101101111001001','111100111001111','111100111101111',
    '111001001001001','111101111101111','111101111001111'];
  let lastKey = '';
  function refresh() {
    let text;
    if (typeof getMinutes === 'function') {
      const m = ((Math.round(getMinutes()) % 1440) + 1440) % 1440;
      text = `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
    } else {
      text = time.format(Date.now());
    }
    if (lastKey === text) return;
    lastKey = text;
    ctx.fillStyle = '#100f0e';
    ctx.fillRect(0,0,512,192);
    [...text].forEach((c,i) => {
      const bits = c === ':' ? '000010000010000' : digits[c];
      for (let j=0;j<15;j++) {
        ctx.fillStyle = bits[j] === '1' ? '#bd2413' : '#1d1010';
        const x = 105+i*62+(j%3)*18, y = 51+Math.floor(j/3)*18;
        for (let u=0;u<3;u++) for (let v=0;v<3;v++) {
          ctx.beginPath();
          ctx.arc(x+3+6*u,y+3+6*v,2.55,0,2*Math.PI);
          ctx.fill();
        }
      }
    });
    led.needsUpdate = true;
  }
  refresh();
  return refresh;
}

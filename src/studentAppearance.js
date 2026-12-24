import { Float32BufferAttribute, MathUtils } from 'three';

// Bind-space coordinates of the bundled avatar, in metres. Warp the eye
// layers and the skin together so the eyelids follow the new sockets.
const bell = (x, radius) => Math.exp(-((x / radius) ** 2));

export function studentAppearance(model) {
  const face = model.getObjectByName('Face');
  if (!face || !model.getObjectByName('J_Bip_C_Head')) return;
  model.getObjectByName('J_Bip_C_Head').scale.multiplyScalar(1.09);
  model.traverse(mesh => {
    if (!mesh.isMesh) return;
    const mat = mesh.material;
    const skin = /_SKIN$/.test(mat.name);
    const facial = /_(FACE|EYE)$|Face_00_SKIN/.test(mat.name);
    if (!skin && !facial) return;
    if (skin || /_EYE$/.test(mat.name)) {
      // Soft fill follows the ambient light, including the night preset.
      // Use diffuseColor to keep the cheek tint and texture in shadow.
      mat.onBeforeCompile = shader => {
        shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', `
          #include <emissivemap_fragment>
          totalEmissiveRadiance += diffuseColor.rgb * ambientLightColor * 1.65;
        `);
      };
    }
    if (skin) {
      mat.color.setRGB(1, .51, .32);
      mat.roughness = .88;
    }
    if (!facial) return;
    const geometry = mesh.geometry;
    const pos = geometry.attributes.position;
    const colors = skin && new Float32BufferAttribute(new Float32Array(pos.count*3), 3);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const side = Math.abs(x);
      const front = MathUtils.smoothstep(z, -.018, .046);
      const cheek = bell(side-.053,.033)*bell(y-1.448,.034)*front;
      const jaw = bell(y-1.404,.043)*MathUtils.smoothstep(z,-.045,.022);
      const smile = bell(y-1.419,.012)*bell(side-.022,.009)*front;
      const eye = bell(side-.038,.033)*bell(y-1.482,.027)*front;
      const nose = bell(x,.015)*bell(y-1.448,.015)*front;
      pos.setXYZ(i, x*(1+.11*jaw)+(.22*eye)*(x-Math.sign(x)*.038),
        y + .45*eye*(y-1.482) + .004*smile + .012*bell(y-1.377,.034)*MathUtils.smoothstep(z,-.015,.04),
        z + .006*cheek + .004*jaw - .005*nose);
      if (colors) {
        const blush = .35*cheek + .28*nose;
        const lip = bell(y-1.419,.004)*bell(x,.024)*front;
        colors.setXYZ(i, 1+.17*blush-.28*lip, 1-blush-.63*lip, 1-.63*blush-.55*lip);
      }
    }
    pos.needsUpdate = true;
    if (colors) {
      geometry.setAttribute('color', colors);
      mat.vertexColors = true;
    }
  });
}

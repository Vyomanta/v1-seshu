import * as THREE from 'three';

/**
 * Procedural macro jewelry photography light-tent PMREM environment.
 * Combines overhead softboxes, warm/cool vertical side reflector strips, and
 * crisp dark negative-fill panels so polished gold and diamonds show authentic
 * luxury contrast gradients instead of flat gray reflections.
 */
export function createJewelryStudioEnvironment(
  renderer: THREE.WebGLRenderer,
): THREE.WebGLRenderTarget {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const tent = new THREE.Scene();
  tent.background = new THREE.Color('#14171d');

  const disposables: { dispose: () => void }[] = [];

  const addPanel = (
    w: number,
    h: number,
    pos: [number, number, number],
    lookAt: [number, number, number],
    color: [number, number, number],
  ) => {
    const geo = new THREE.PlaneGeometry(w, h);
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color().setRGB(color[0], color[1], color[2]),
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(pos[0], pos[1], pos[2]);
    mesh.lookAt(lookAt[0], lookAt[1], lookAt[2]);
    tent.add(mesh);
    disposables.push(geo, mat);
  };

  const domeGeo = new THREE.SphereGeometry(28, 32, 16);
  const domeMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#232833'),
    side: THREE.BackSide,
    toneMapped: false,
  });
  tent.add(new THREE.Mesh(domeGeo, domeMat));
  disposables.push(domeGeo, domeMat);

  addPanel(18, 14, [0, 13, 0], [0, 0, 0], [4.2, 4.2, 4.35]);
  addPanel(14, 5, [0, 8.5, 11], [0, 0, 0], [3.6, 3.65, 3.8]);
  addPanel(5.5, 16, [12, 2.5, 4.5], [0, 0, 0], [3.5, 3.35, 3.15]);
  addPanel(5.5, 16, [-12, 2.5, 5.5], [0, 0, 0], [3.1, 3.3, 3.65]);
  addPanel(6, 13, [9.5, 3.5, -10], [0, 0, 0], [2.8, 2.85, 3.0]);
  addPanel(6, 13, [-9.5, 3.5, -10], [0, 0, 0], [2.9, 2.95, 3.15]);

  addPanel(4.2, 16, [7.5, 1.0, 10.5], [0, 0, 0], [0.06, 0.07, 0.09]);
  addPanel(4.2, 16, [-7.5, 1.0, 10.5], [0, 0, 0], [0.06, 0.07, 0.09]);
  addPanel(12, 10, [0, 1.5, -13], [0, 0, 0], [0.09, 0.1, 0.13]);

  addPanel(20, 20, [0, -11, 0], [0, 0, 0], [0.75, 0.72, 0.68]);

  const target = pmrem.fromScene(tent, 0.02);

  for (const d of disposables) d.dispose();
  pmrem.dispose();
  return target;
}

export function createStudioContactShadow(radius: number): {
  mesh: THREE.Mesh;
  dispose: () => void;
} {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const half = size * 0.5;
    const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
    grad.addColorStop(0.0, 'rgba(6, 10, 18, 0.55)');
    grad.addColorStop(0.38, 'rgba(6, 10, 18, 0.26)');
    grad.addColorStop(0.72, 'rgba(6, 10, 18, 0.07)');
    grad.addColorStop(1.0, 'rgba(6, 10, 18, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;

  const span = Math.max(radius * 2.5, 0.8);
  const geo = new THREE.PlaneGeometry(span, span);
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
    side: THREE.FrontSide,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.renderOrder = -1;

  return {
    mesh,
    dispose: () => {
      geo.dispose();
      mat.dispose();
      tex.dispose();
    },
  };
}

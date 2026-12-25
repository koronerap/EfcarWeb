// Distant city lights. They stay on the horizon, so the car never reaches them.
import * as THREE from 'three';

const WIDTH = 4096;
const HEIGHT = 128;
const RADIUS = 450;

function skylineTexture({ color, windows }) {
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const context = canvas.getContext('2d');
  const random = (min, max) => min + Math.random() * (max - min);
  for (let x = 0; x < WIDTH; ) {
    const width = Math.min(Math.round(random(18, 70)), WIDTH - x);
    // Slow waves group the towers into districts.
    const district = 0.5 + 0.5 * Math.sin((x / WIDTH) * Math.PI * 6);
    const height = Math.round(random(0.12, 0.3 + district * 0.65) * HEIGHT);
    const top = HEIGHT - height;
    context.fillStyle = color;
    context.fillRect(x, top, width - 2, height);
    const lit = random(0.08, 0.4);
    for (let wy = top + 4; wy < HEIGHT - 4; wy += 5) {
      for (let wx = x + 3; wx < x + width - 5; wx += 5) {
        if (Math.random() > lit) continue;
        context.fillStyle = windows[Math.floor(Math.random() * windows.length)];
        context.globalAlpha = random(0.35, 1);
        context.fillRect(wx, wy, 3, 3);
        context.globalAlpha = 1;
      }
    }
    x += width;
  }
  // Haze swallows the street level.
  context.globalCompositeOperation = 'destination-out';
  const haze = context.createLinearGradient(0, HEIGHT * 0.45, 0, HEIGHT);
  haze.addColorStop(0, 'rgb(0 0 0 / 0)');
  haze.addColorStop(1, 'rgb(0 0 0 / 0.9)');
  context.fillStyle = haze;
  context.fillRect(0, 0, WIDTH, HEIGHT);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}

export function createSkyline() {
  const material = new THREE.MeshBasicMaterial({ side: THREE.BackSide, transparent: true, depthWrite: false, fog: false });
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(RADIUS, RADIUS, 1, 96, 1, true).translate(0, 0.5, 0), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -1;
  let drawn;
  return {
    mesh,
    apply({ skyline }) {
      mesh.scale.y = skyline.height;
      const key = JSON.stringify([skyline.color, skyline.windows]);
      if (key === drawn) return;
      drawn = key;
      material.map?.dispose();
      material.map = skylineTexture(skyline);
      material.needsUpdate = true;
    },
    update(camera, visibility) {
      mesh.position.set(camera.position.x, 0, camera.position.z);
      material.opacity = visibility;
    },
  };
}

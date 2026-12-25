// The phone people hold in the scenes. Its screen is drawn here so that it can be
// translated.
import * as THREE from 'three';
import { t } from '../i18n.js';

const [WIDTH, HEIGHT] = [345, 745];
const font = (size, weight = 400) => `${weight} ${size}px "Segoe UI", system-ui, sans-serif`;

export function createPhoneProp(model) {
  let caller; // The name on the screen.
  const canvas = Object.assign(document.createElement('canvas'), { width: WIDTH, height: HEIGHT });
  const c = canvas.getContext('2d');
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  map.flipY = false; // As the model was unwrapped.
  const screen = model.getObjectByName('phoneScreen');
  screen.material = new THREE.MeshBasicMaterial({ map, toneMapped: false });
  let shown;

  function fillBack() {
    const back = c.createLinearGradient(0, 0, 0, HEIGHT);
    back.addColorStop(0, '#24405e');
    back.addColorStop(1, '#0c141f');
    c.fillStyle = back;
    c.fillRect(0, 0, WIDTH, HEIGHT);
  }

  return {
    model,
    setCaller: (name) => (caller = name),
    // Shows a message that arrived.
    showText(text) {
      const state = `${t(caller)}: ${text}`;
      if (state === shown) return;
      shown = state;
      fillBack();
      c.fillStyle = '#f1f5fa';
      c.beginPath();
      c.roundRect(24, 250, WIDTH - 48, 190, 30);
      c.fill();
      c.textAlign = 'left';
      c.fillStyle = '#5a6c82';
      c.font = font(36, 600);
      c.fillText(t(caller), 52, 312, WIDTH - 104);
      c.fillStyle = '#17273a';
      c.font = font(58, 700);
      c.fillText(text, 52, 392, WIDTH - 104);
      map.needsUpdate = true;
    },
  };
}

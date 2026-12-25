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
    // Shows an incoming call, or a call that lasts for some seconds already.
    show(ringing, seconds) {
      const clock = `0:${String(Math.floor(seconds)).padStart(2, '0')}`;
      const line = ringing ? t('isCalling') : clock;
      const state = `${t(caller)} ${line}`;
      if (state === shown) return;
      shown = state;
      fillBack();
      c.fillStyle = '#9fb4cc';
      c.beginPath();
      c.arc(WIDTH / 2, 215, 78, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#17273a';
      c.beginPath();
      c.arc(WIDTH / 2, 192, 28, 0, Math.PI * 2);
      c.fill();
      c.beginPath();
      c.arc(WIDTH / 2, 276, 48, Math.PI, 0);
      c.fill();
      c.textAlign = 'center';
      c.fillStyle = '#ffffff';
      c.font = font(62, 700);
      c.fillText(t(caller), WIDTH / 2, 392, WIDTH - 40);
      c.fillStyle = '#b8c8da';
      c.font = font(38);
      c.fillText(line, WIDTH / 2, 448, WIDTH - 40);
      for (const [x, color, turn] of ringing ? [[95, '#e2483d', 2.36], [250, '#3fbf62', 0]] : [[WIDTH / 2, '#e2483d', 2.36]]) {
        c.fillStyle = color;
        c.beginPath();
        c.arc(x, 625, 48, 0, Math.PI * 2);
        c.fill();
        // A handset: a thick arc with two ends.
        c.save();
        c.translate(x, 625);
        c.rotate(turn);
        c.strokeStyle = '#ffffff';
        c.lineWidth = 9;
        c.beginPath();
        c.arc(14, -14, 30, Math.PI * 0.55, Math.PI * 0.95);
        c.stroke();
        c.lineCap = 'round';
        c.lineWidth = 16;
        for (const angle of [0.55, 0.95]) {
          c.beginPath();
          c.arc(14, -14, 27, Math.PI * angle - 0.12, Math.PI * angle + 0.12);
          c.stroke();
        }
        c.restore();
      }
      map.needsUpdate = true;
    },
  };
}

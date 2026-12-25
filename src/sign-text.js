// The words on a lit sign. They lie just above the plate and follow the language.
import * as THREE from 'three';
import { onLanguageChange, t } from './i18n.js';

const LETTERS = 0.62; // Height of the text on the plate.
const ABOVE = 0.012; // Metres in front of the plate.
const PIXELS = 1024;

// `plate` is a box in the coordinates of its parent that looks to +z.
export function createSignText(key, plate) {
  const size = plate.getSize(new THREE.Vector3());
  const canvas = Object.assign(document.createElement('canvas'), { width: PIXELS, height: Math.round((PIXELS * size.y) / size.x) });
  const c = canvas.getContext('2d');
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size.x, size.y), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false }));
  plate.getCenter(mesh.position).setZ(plate.max.z + ABOVE);
  function draw() {
    const { width, height } = canvas;
    c.clearRect(0, 0, width, height);
    c.fillStyle = '#ffffff';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = `700 ${Math.round(height * LETTERS)}px "Segoe UI", system-ui, sans-serif`;
    c.fillText(t(key), width / 2, height * 0.53, width * 0.9);
    map.needsUpdate = true;
  }
  draw();
  onLanguageChange(draw);
  return mesh;
}

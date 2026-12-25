// The player's own text on the number plate. It covers the board of the model,
// wherever that is, and takes the place of its letters.
import * as THREE from 'three';

export const PLATE_LENGTH = 9;
const WIDTH = 512;
const GAP = 0.0012; // Metres in front of the board.

// Plates have capital letters without accents, digits and spaces.
export const cleanPlate = (text) =>
  String(text ?? '')
    .replace(/ı/g, 'i')
    .normalize('NFD')
    .toUpperCase()
    .replace(/[^A-Z0-9 ]/g, '')
    .replace(/ +/g, ' ')
    .trimStart()
    .slice(0, PLATE_LENGTH);

// Finds the flat face of the board that looks away from the car.
function findFace(geometry) {
  const { position } = geometry.attributes;
  const index = geometry.index.array;
  const [a, b, c, ab, ac] = Array.from({ length: 5 }, () => new THREE.Vector3());
  const best = { area: 0 };
  for (let i = 0; i < index.length; i += 3) {
    [a, b, c].forEach((point, k) => point.fromBufferAttribute(position, index[i + k]));
    const normal = ab.subVectors(b, a).cross(ac.subVectors(c, a)).clone();
    const area = normal.length();
    if (normal.z < 0 && area > best.area) Object.assign(best, { area, normal: normal.normalize(), point: a.clone() });
  }
  return best;
}

export function createNumberPlate(part) {
  const letters = part.children.find((child) => child.material?.name === 'trim');
  const board = part.children.find((child) => child.material?.name === 'plate');
  const { normal, point } = findFace(board.geometry);
  board.geometry.computeBoundingBox();
  const size = board.geometry.boundingBox.getSize(new THREE.Vector3());
  const middle = board.geometry.boundingBox.getCenter(new THREE.Vector3());
  middle.addScaledVector(normal, normal.dot(point.clone().sub(middle)) + GAP);

  const height = size.y * 0.86;
  const width = size.x * 0.94;
  const canvas = Object.assign(document.createElement('canvas'), { width: WIDTH, height: Math.round((WIDTH * height) / width) });
  const context = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  const label = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshStandardMaterial({ map: texture, transparent: true, depthWrite: false, roughness: 0.6 }));
  label.position.copy(middle);
  label.quaternion.setFromRotationMatrix(new THREE.Matrix4().lookAt(normal, new THREE.Vector3(), new THREE.Vector3(0, 1, 0)));
  part.add(label);

  let shown;
  // Without a text the plate keeps the letters of the model.
  return (text, color) => {
    const own = cleanPlate(text).trim();
    label.visible = own !== '';
    letters.visible = !label.visible;
    if (!own || shown === own + color) return;
    shown = own + color;
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = color;
    context.font = `700 ${canvas.height * 0.98}px "Arial Narrow", "Bahnschrift", "Roboto Condensed", Arial, sans-serif`;
    context.textAlign = 'center';
    context.textBaseline = 'alphabetic';
    const { actualBoundingBoxAscent: ascent } = context.measureText(own);
    context.fillText(own, canvas.width / 2, (canvas.height + ascent) / 2, canvas.width * 0.96);
    texture.needsUpdate = true;
  };
}

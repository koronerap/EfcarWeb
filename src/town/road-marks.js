// Where the road was mended and where its covers lie. The town is cut into squares, and
// the asphalt looks up what is in the square it is drawing.
import * as THREE from 'three';

export const SQUARE = 12; // Metres. Each holds one patch and one cover at most.
const EDGE = 1.2; // Metres that a cover keeps from the kerb.

export const roadMarks = {
  marks: { value: null },
  marksArea: { value: new THREE.Vector4(0, 0, 1, 1) }, // Corner, and squares across and down.
};

const chance = (x, z, n) => {
  const value = Math.sin(x * 127.1 + z * 311.7 + n * 74.7) * 43758.5453;
  return value - Math.floor(value);
};

// Two texels for every square: the cover as { x, z, heading, 1 } and the patch as
// { x, z, half its length, half its width }, both from the corner of the square. The
// length also carries the heading of the patch, in steps of 10 for a fiftieth radian.
export function findMarks(town, { coverShare, patchShare, coverRadius }) {
  const points = town.roads.flatMap((road) => road.samples.map((sample) => ({ ...sample, half: road.width / 2 })));
  const x0 = Math.floor(Math.min(...points.map(({ x }) => x)) / SQUARE) * SQUARE;
  const z0 = Math.floor(Math.min(...points.map(({ z }) => z)) / SQUARE) * SQUARE;
  const across = Math.floor((Math.max(...points.map(({ x }) => x)) - x0) / SQUARE) + 1;
  const down = Math.floor((Math.max(...points.map(({ z }) => z)) - z0) / SQUARE) + 1;
  const values = new Float32Array(across * down * 2 * 4);
  const squares = new Map();
  for (const point of points) {
    const key = Math.floor((point.z - z0) / SQUARE) * across + Math.floor((point.x - x0) / SQUARE);
    squares.set(key, [...(squares.get(key) ?? []), point]);
  }
  for (const [key, inside] of squares) {
    const [column, row] = [key % across, Math.floor(key / across)];
    const [left, top] = [x0 + column * SQUARE, z0 + row * SQUARE];
    const put = (layer, reach, share, extra) => {
      const roll = (n) => chance(column, row, n + layer * 10);
      if (roll(0) > share) return;
      const { x, z, heading, half } = inside[Math.floor(roll(1) * inside.length)];
      const lateral = (roll(2) < 0.5 ? -1 : 1) * (half - EDGE - reach) * (0.35 + 0.6 * roll(3));
      const at = [x + Math.cos(heading) * lateral, z - Math.sin(heading) * lateral];
      // Whatever would be cut by the border of its square is left out.
      const [dx, dz] = [at[0] - left, at[1] - top];
      if (Math.min(dx, dz) < reach || Math.max(dx, dz) > SQUARE - reach || town.terrain?.wild(...at) > 0.5) return;
      values.set([dx, dz, ...extra(heading, roll)], (layer * across * down + key) * 4);
    };
    put(0, coverRadius * 1.3, coverShare, (heading) => [heading, 1]);
    put(1, 2.1, patchShare, (heading, roll) => [0.9 + roll(4) * 0.9 + 10 * Math.round((((heading % Math.PI) + Math.PI) % Math.PI) * 50), 0.45 + roll(5) * 0.5]);
  }
  return { x0, z0, across, down, values };
}

export function createRoadMarks(town, asphalt) {
  const { x0, z0, across, down, values } = findMarks(town, asphalt);
  roadMarks.marks.value?.dispose();
  const texture = new THREE.DataTexture(values, across, down * 2, THREE.RGBAFormat, THREE.FloatType);
  texture.needsUpdate = true;
  roadMarks.marks.value = texture;
  roadMarks.marksArea.value.set(x0, z0, across, down);
}

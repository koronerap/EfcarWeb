// The painted shell of a car goes on under its windows, like a lid over the cabin. That
// was fine behind dark glass. Here the lid is taken off, so one can look inside.
import { BufferGeometry, Float32BufferAttribute } from 'three';

const CELL = 0.08; // Metres.
const GAP = 0.035; // Paint this far below a roof or window is out of sight.
const CUTS = 3; // How often a triangle on the edge of the lid is halved.

// The highest thing over every place of the car. Triangles have three corners, which
// begin with x, y and z.
export function createSkylight(triangles) {
  const cells = new Map(); // Which triangles lie over each square of the ground.
  const key = (x, z) => Math.floor(x / CELL) * 4096 + Math.floor(z / CELL);
  for (const triangle of triangles) {
    const [xs, zs] = [0, 2].map((i) => triangle.map((corner) => Math.floor(corner[i] / CELL)));
    for (let x = Math.min(...xs); x <= Math.max(...xs); x++) {
      for (let z = Math.min(...zs); z <= Math.max(...zs); z++) {
        const cell = x * 4096 + z;
        if (!cells.has(cell)) cells.set(cell, []);
        cells.get(cell).push(triangle);
      }
    }
  }
  return (x, z) => {
    let highest = -Infinity;
    for (const [[ax, ay, az], [bx, by, bz], [cx, cy, cz]] of cells.get(key(x, z)) ?? []) {
      const whole = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);
      if (Math.abs(whole) < 1e-10) continue; // Upright, so nothing lies under it.
      const b = ((x - ax) * (cz - az) - (cx - ax) * (z - az)) / whole;
      const c = ((bx - ax) * (z - az) - (x - ax) * (bz - az)) / whole;
      if (b < 0 || c < 0 || b + c > 1) continue;
      highest = Math.max(highest, ay + b * (by - ay) + c * (cy - ay));
    }
    return highest;
  };
}

const middle = (a, b) => a.map((value, i) => (value + b[i]) / 2);

// Sorts out the lid. `triangles` have three corners each, which begin with x, y and z and
// may carry more numbers. Along the edge of the lid they are cut into smaller ones.
export function withoutLid(triangles, top) {
  const kept = [];
  function sort(triangle, cuts) {
    const [a, b, c] = triangle;
    const upward = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
    const long = Math.hypot((b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), upward, (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
    if (upward <= long * 0.3) return kept.push(triangle);
    const covered = (point) => top(point[0], point[2]) - point[1] > GAP;
    const center = [0, 1, 2].map((i) => (a[i] + b[i] + c[i]) / 3);
    const inside = covered(center);
    // Its corners count from a little further in, since they lie on the edges of others.
    const mixed = triangle.some((corner) => covered([0, 1, 2].map((i) => corner[i] + (center[i] - corner[i]) * 0.02)) !== inside);
    if (!mixed || !cuts) return inside || kept.push(triangle);
    const [ab, bc, ca] = [middle(a, b), middle(b, c), middle(c, a)];
    for (const part of [[a, ab, ca], [ab, b, bc], [ca, bc, c], [ab, bc, ca]]) sort(part, cuts - 1);
  }
  for (const triangle of triangles) sort(triangle, CUTS);
  return kept;
}

// Both are meshes of a body, `paint` and `glass`. Takes the lid off the paint and returns
// how high the car is at a place.
export function openCabin(paint, glass) {
  const trianglesOf = ({ geometry }) => {
    const { position, normal } = geometry.attributes;
    const index = geometry.index?.array ?? Array.from({ length: position.count }, (_, i) => i);
    const corner = (i) => [position.getX(i), position.getY(i), position.getZ(i), normal.getX(i), normal.getY(i), normal.getZ(i)];
    return Array.from({ length: index.length / 3 }, (_, i) => [corner(index[i * 3]), corner(index[i * 3 + 1]), corner(index[i * 3 + 2])]);
  };
  const shell = trianglesOf(paint);
  const top = createSkylight([...shell, ...trianglesOf(glass)]);
  const corners = withoutLid(shell, top).flat();
  const open = new BufferGeometry();
  open.setAttribute('position', new Float32BufferAttribute(corners.flatMap((corner) => corner.slice(0, 3)), 3));
  open.setAttribute('normal', new Float32BufferAttribute(corners.flatMap((corner) => corner.slice(3)), 3));
  paint.geometry.dispose();
  paint.geometry = open;
  return top;
}

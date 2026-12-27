// The painted shell of a car goes on under its windows, like a lid over the cabin. That
// was fine behind dark glass. Here the lid is taken off, so one can look inside.
import { BufferGeometry, Float32BufferAttribute } from 'three';

const CELL = 0.08; // Metres.
const GAP = 0.035; // Paint this far below a roof or window is out of sight.
const CUTS = 3; // How often a triangle on the edge of the lid is halved.
const PILLAR = 0.05; // How far a pillar reaches into the cabin, in metres.
const STEP = 0.02; // For finding the lower edge of a window, in metres.
const SHELF_FRONT = 0.5; // How far the shelf is closed downwards, in metres.
const DEEPEST = 0.8; // How far below the windows a wall may start.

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

// Cuts triangles along a line across the car. Returns those in front of it and those behind.
export function splitAt(triangles, z) {
  const parts = [[], []];
  for (const triangle of triangles) {
    parts.forEach((part, i) => {
      const ahead = triangle.map((corner) => (corner[2] - z) * (i ? -1 : 1));
      if (ahead.every((distance) => distance >= 0)) return part.push(triangle);
      const rest = [];
      triangle.forEach((corner, n) => {
        const next = (n + 1) % 3;
        if (ahead[n] > 0) rest.push(corner);
        if (ahead[n] > 0 === ahead[next] > 0) return;
        const share = ahead[n] / (ahead[n] - ahead[next]);
        rest.push(corner.map((value, k) => value + (triangle[next][k] - value) * share));
      });
      for (let n = 2; n < rest.length; n++) part.push([rest[0], rest[n - 1], rest[n]]);
    });
  }
  return parts;
}

// The pillars between the windows go through the whole cabin like walls. Only their ends
// at the windows stay. `halfWidth` gives the inner half width of the cabin at a height.
export function withoutWalls(triangles, halfWidth) {
  const kept = [];
  for (const triangle of triangles) {
    const [a, b, c] = triangle;
    const [u, v] = [b, c].map((corner) => [0, 1, 2].map((i) => corner[i] - a[i]));
    const across = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const widths = triangle.map(([, y, z]) => halfWidth(y, z) - PILLAR);
    const wall = Math.abs(across[2]) > Math.hypot(...across) * 0.5 && widths.every(Number.isFinite);
    if (!wall || [-1, 1].some((side) => triangle.every(([x], i) => x * side >= widths[i]))) {
      kept.push(triangle);
      continue;
    }
    for (const side of [-1, 1]) {
      const beyond = triangle.map(([x], i) => x * side - widths[i]);
      const rest = [];
      triangle.forEach((corner, i) => {
        const next = (i + 1) % 3;
        if (beyond[i] >= 0) rest.push(corner);
        if (beyond[i] >= 0 === beyond[next] >= 0) return;
        const part = beyond[i] / (beyond[i] - beyond[next]);
        rest.push(corner.map((value, n) => value + (triangle[next][n] - value) * part));
      });
      for (let i = 2; i < rest.length; i++) kept.push([rest[0], rest[i - 1], rest[i]]);
    }
  }
  return kept;
}

// The inner half width of the cabin. Below the side windows it is that of their lower
// edge, but only under the roof: what lies under the front and rear window carries the
// dashboard and the shelf. `aside` gives the half width of the windows.
export function cabinWidth(aside, isUnderRoof) {
  return (y, z) => {
    if (!isUnderRoof(z)) return aside(y, z);
    for (let up = 0; up < DEEPEST; up += STEP) {
      const width = aside(y + up, z);
      if (Number.isFinite(width)) return width;
    }
    return -Infinity;
  };
}

// Closes the space under the shelf towards the seats.
function shelfFront(rear, top, aside, z) {
  const level = createSkylight(rear.filter((triangle) => triangle.every(([x, y, at]) => top(x, at) - y > GAP)));
  const height = Math.min(...[-0.4, 0, 0.4].map((x) => level(x, z - 0.01)));
  const half = cabinWidth(aside, () => true)(height - DEEPEST / 2, z) - PILLAR;
  if (!Number.isFinite(height) || !Number.isFinite(half)) return [];
  const corner = (x, y) => [x, y, z, 0, 0, 1];
  const [low, high] = [height - SHELF_FRONT, height];
  return [[corner(-half, low), corner(half, low), corner(half, high)], [corner(-half, low), corner(half, high), corner(-half, high)]];
}

// Takes the meshes of a body. Opens its cabin in front of `shelf` and returns how high the
// car is at a place.
export function openCabin({ paint, glass, trim }, shelf) {
  const trianglesOf = ({ geometry }) => {
    const { position, normal } = geometry.attributes;
    const index = geometry.index?.array ?? Array.from({ length: position.count }, (_, i) => i);
    const corner = (i) => [position.getX(i), position.getY(i), position.getZ(i), normal.getX(i), normal.getY(i), normal.getZ(i)];
    return Array.from({ length: index.length / 3 }, (_, i) => [corner(index[i * 3]), corner(index[i * 3 + 1]), corner(index[i * 3 + 2])]);
  };
  const shell = trianglesOf(paint);
  const windows = trianglesOf(glass);
  const top = createSkylight([...shell, ...windows]);
  const reshape = (mesh, triangles) => {
    const corners = triangles.flat();
    const open = new BufferGeometry();
    open.setAttribute('position', new Float32BufferAttribute(corners.flatMap((corner) => corner.slice(0, 3)), 3));
    open.setAttribute('normal', new Float32BufferAttribute(corners.flatMap((corner) => corner.slice(3)), 3));
    mesh.geometry.dispose();
    mesh.geometry = open;
  };
  reshape(paint, withoutLid(shell, top));
  // The windows go all around the cabin. Lying on its side, their top is its width.
  const aside = createSkylight(windows.map((triangle) => triangle.map(([x, y, z]) => [y, x, z])));
  const overhead = createSkylight(windows);
  // The black core of the body has a lid of its own just under the painted one.
  const [front, rear] = splitAt(trianglesOf(trim), shelf);
  const width = cabinWidth(aside, (z) => z >= shelf && !Number.isFinite(overhead(0, z)));
  reshape(trim, withoutWalls([...withoutLid(front, top), ...rear], width).concat(shelfFront(rear, top, aside, shelf)));
  return top;
}

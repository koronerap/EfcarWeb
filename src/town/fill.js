// Fills the space between closed lines with ground that lies on the terrain. The
// terrain is a grid whose cells are two triangles each. Triangles away from the lines
// are used whole, and those on a line are cut along it.
import * as THREE from 'three';

const NEAR = 1e-7;

// The corners of the lower or upper triangle of a cell, counterclockwise.
const cornersOf = (i, k, upper) => (upper ? [[i + 1, k + 1], [i, k + 1], [i + 1, k]] : [[i, k], [i + 1, k], [i, k + 1]]);

// Splits a line from a to b where it crosses the edges of the triangles.
function pieces(a, b) {
  const cuts = [];
  for (const side of [(p) => p[0], (p) => p[1], (p) => p[0] + p[1]]) {
    const [from, to] = [side(a), side(b)];
    for (let line = Math.ceil(Math.min(from, to)); line < Math.max(from, to); line++) cuts.push((line - from) / (to - from));
  }
  cuts.sort((p, q) => p - q);
  const points = [a, ...cuts.map((t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]), b];
  return points.slice(1).map((point, n) => [points[n], point]);
}

// How far along the edge of a triangle a point on that edge lies, from 0 to 3.
function along(corners, [x, z]) {
  let best = 0;
  let nearest = Infinity;
  corners.forEach((a, n) => {
    const b = corners[(n + 1) % 3];
    const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
    const t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz)));
    const away = Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t);
    if (away < nearest) [nearest, best] = [away, (n + t) % 3];
  });
  return best;
}

// The ground lies to the left of every loop when looking down with +x to the right
// and +z up. `y` is the height above the terrain.
export function fill(loops, y, { x0, z0, cell, height, normal, wild }) {
  const result = { positions: [], normals: [], wild: [], index: [] };
  const vertex = ([i, k]) => {
    const [x, z] = [x0 + i * cell, z0 + k * cell];
    result.positions.push(x, y + height(x, z), z);
    result.normals.push(...normal(x, z));
    result.wild.push(wild(x, z));
    return result.positions.length / 3 - 1;
  };
  const shared = new Map();
  const corner = (i, k) => {
    const key = `${i},${k}`;
    if (!shared.has(key)) shared.set(key, vertex([i, k]));
    return shared.get(key);
  };

  // The way of every loop through each triangle, and where it crosses the rows.
  const chains = new Map();
  const rows = new Map();
  for (const loop of loops) {
    // No corner may lie exactly on an edge of the grid.
    const points = loop.map(([x, z]) => {
      let [i, k] = [(x - x0) / cell, (z - z0) / cell];
      while ([i, k, i + k].some((value) => Math.abs(value - Math.round(value)) < NEAR)) [i, k] = [i + NEAR * 3.1, k + NEAR * 4.7];
      return [i, k];
    });
    const parts = [];
    points.forEach((a, n) => {
      const b = points[(n + 1) % points.length];
      for (const [from, to] of pieces(a, b)) {
        const [i, k] = [Math.floor((from[0] + to[0]) / 2), Math.floor((from[1] + to[1]) / 2)];
        const key = `${i},${k},${(from[0] + to[0]) / 2 - i + (from[1] + to[1]) / 2 - k > 1 ? 1 : 0}`;
        if (parts.at(-1)?.key === key) parts.at(-1).points.push(to);
        else parts.push({ key, points: [from, to] });
      }
      for (const upper of [0, 1]) {
        const share = (1 + upper) / 3;
        for (let k = Math.ceil(Math.min(a[1], b[1]) - share); k + share < Math.max(a[1], b[1]); k++) {
          const row = k * 2 + upper;
          if (!rows.has(row)) rows.set(row, []);
          rows.get(row).push(a[0] + ((b[0] - a[0]) * (k + share - a[1])) / (b[1] - a[1]));
        }
      }
    });
    if (parts.length > 1 && parts[0].key === parts.at(-1).key) parts[0].points.unshift(...parts.pop().points.slice(0, -1));
    for (const { key, points: way } of parts) {
      if (!chains.has(key)) chains.set(key, []);
      chains.get(key).push(way);
    }
  }

  for (const [row, crossings] of rows) {
    const [k, upper] = [Math.floor(row / 2), row & 1];
    const middle = (1 + upper) / 3;
    crossings.sort((a, b) => a - b);
    for (let n = 0; n + 1 < crossings.length; n += 2) {
      for (let i = Math.ceil(crossings[n] - middle); i + middle < crossings[n + 1]; i++) {
        if (chains.has(`${i},${k},${upper}`)) continue;
        const [a, b, c] = cornersOf(i, k, upper).map((at) => corner(...at));
        result.index.push(a, c, b);
      }
    }
  }

  for (const [key, ways] of chains) {
    const corners = cornersOf(...key.split(',').map(Number));
    const open = ways.map((points) => ({ points, from: along(corners, points[0]), to: along(corners, points.at(-1)) }));
    while (open.length) {
      const first = open.pop();
      const shape = [...first.points];
      for (let current = first; ; ) {
        // On along the edge of the triangle to where the next way comes in.
        const ahead = (value) => (value - current.to + 3) % 3;
        const next = [first, ...open].reduce((a, b) => (ahead(b.from) < ahead(a.from) ? b : a));
        const passed = [0, 1, 2].filter((n) => ahead(n) < ahead(next.from)).sort((a, b) => ahead(a) - ahead(b));
        shape.push(...passed.map((n) => corners[n]));
        if (next === first) break;
        shape.push(...next.points);
        open.splice(open.indexOf(next), 1);
        current = next;
      }
      const contour = shape.map(([i, k]) => new THREE.Vector2(i, k));
      const ids = shape.map(vertex);
      for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(contour, [])) {
        const [p, q, r] = [shape[a], shape[b], shape[c]];
        const turn = (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
        if (turn) result.index.push(ids[a], ids[turn > 0 ? c : b], ids[turn > 0 ? b : c]);
      }
    }
  }
  return result;
}

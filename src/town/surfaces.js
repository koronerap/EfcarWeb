// Builds the ground of the town from its outlines: asphalt, painted lines, kerb,
// pavement, land and shore. Neighbours share their edge, so none overlap.
import * as THREE from 'three';
import { clamp } from '../game/math.js';
import { fill } from './fill.js';

const PAVEMENT_Y = 0.12;
const LAND_Y = 0.1;
const PAINT_Y = 0.004;
const FAR = 320; // The land goes on behind the fog, on every side of the town.

// Cuts flat faces along the triangles of the terrain and lifts them onto it, as fill.js
// does with the ground. So paint keeps its distance to the asphalt on any slope.
function drape({ positions, index }, { x0, z0, cell, height, normal }) {
  const result = { positions: [], normals: [], index: [] };
  const cut = (shape, side) => {
    const [low, high] = [[], []];
    shape.forEach((a, i) => {
      const b = shape[(i + 1) % shape.length];
      const [from, to] = [side(a), side(b)];
      if (from <= 0) low.push(a);
      if (from >= 0) high.push(a);
      if (from * to < 0) {
        const t = from / (from - to);
        const middle = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
        low.push(middle);
        high.push(middle);
      }
    });
    return [low, high];
  };
  const add = (shape, y) => {
    if (shape.length < 3) return;
    const start = result.positions.length / 3;
    for (const [i, k] of shape) {
      const [x, z] = [x0 + i * cell, z0 + k * cell];
      result.positions.push(x, y + height(x, z), z);
      result.normals.push(...normal(x, z));
    }
    for (let n = 2; n < shape.length; n++) result.index.push(start, start + n - 1, start + n);
  };
  // Halves a shape along the lines of the grid until it lies in a single cell.
  const divide = (shape, y) => {
    if (shape.length < 3) return;
    for (const axis of [0, 1]) {
      let [from, to] = [Infinity, -Infinity];
      for (const point of shape) {
        from = Math.min(from, point[axis]);
        to = Math.max(to, point[axis]);
      }
      const [first, last] = [Math.floor(from + 1e-6), Math.ceil(to - 1e-6)];
      if (last - first <= 1) continue;
      const line = Math.floor((first + last) / 2);
      for (const half of cut(shape, (point) => point[axis] - line)) divide(half, y);
      return;
    }
    const middle = shape.reduce((sum, [i, k]) => [sum[0] + i / shape.length, sum[1] + k / shape.length], [0, 0]);
    const corner = Math.floor(middle[0]) + Math.floor(middle[1]) + 1;
    for (const half of cut(shape, ([i, k]) => i + k - corner)) add(half, y);
  };
  for (let n = 0; n < index.length; n += 3) {
    divide([0, 1, 2].map((c) => [(positions[index[n + c] * 3] - x0) / cell, (positions[index[n + c] * 3 + 2] - z0) / cell]), positions[index[n] * 3 + 1]);
  }
  return result;
}

// Lifts what already has corners close together, such as the kerb.
function lift({ positions, index }, { height }) {
  return { positions: positions.map((value, i) => (i % 3 === 1 ? value + height(positions[i - 1], positions[i + 1]) : value)), index };
}

function geometry(pieces, colors) {
  const positions = [];
  const normals = [];
  const index = [];
  for (const piece of pieces) {
    const start = positions.length / 3;
    for (const value of piece.normals ?? []) normals.push(value);
    for (const value of piece.positions) positions.push(value);
    for (const i of piece.index) index.push(start + i);
  }
  const result = new THREE.BufferGeometry();
  result.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  if (colors) result.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  result.setIndex(index);
  if (pieces[0].wild) result.setAttribute('wild', new THREE.Float32BufferAttribute(pieces.flatMap(({ wild }) => wild), 1));
  if (normals.length) result.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  else result.computeVertexNormals();
  return result;
}

// Points away from the road at every corner of a line.
function normals(loop) {
  return loop.map((_, i) => {
    const [a, b] = [loop.at(i - 1), loop[(i + 1) % loop.length]];
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [(b[1] - a[1]) / length, -(b[0] - a[0]) / length];
  });
}

function sweep(loop, profileAt, closed = true) {
  const positions = [];
  const index = [];
  const away = normals(loop);
  const across = profileAt(loop[0]).length;
  loop.forEach((at, i) => {
    for (const [out, y] of profileAt(at)) positions.push(at[0] + away[i][0] * out, y, at[1] + away[i][1] * out);
  });
  for (let i = 0; i < loop.length - (closed ? 0 : 1); i++) {
    const next = (i + 1) % loop.length;
    for (let p = 0; p < across - 1; p++) {
      const [a, b, c, d] = [i * across + p, i * across + p + 1, next * across + p, next * across + p + 1];
      index.push(a, c, b, c, d, b);
    }
  }
  return { positions, index };
}

function stripe(from, to, width) {
  const length = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1;
  const [nx, nz] = [((to[1] - from[1]) / length) * (width / 2), (-(to[0] - from[0]) / length) * (width / 2)];
  const positions = [[from[0] + nx, from[1] + nz], [from[0] - nx, from[1] - nz], [to[0] + nx, to[1] + nz], [to[0] - nx, to[1] - nz]].flatMap(([x, z]) => [x, PAINT_Y, z]);
  return { positions, index: [0, 1, 2, 2, 1, 3] };
}

function paint(town, map) {
  const { dash, gap, line, crossing } = map.paint;
  const pieces = [];
  const lots = Object.values(town.lots);
  const inLot = (x, z, margin) => lots.some(([cx, cz, w, d]) => Math.abs(x - cx) < w / 2 + margin && Math.abs(z - cz) < d / 2 + margin);
  // Another road is near its edge. The samples are kept by place, to find them quickly.
  const beside = crossing + 4.5;
  const reach = beside + Math.max(...town.roads.map(({ width }) => width)) / 2;
  const cells = new Map();
  for (const road of town.roads) {
    for (const { x, z } of road.samples) {
      const key = `${Math.floor(x / reach)},${Math.floor(z / reach)}`;
      if (!cells.has(key)) cells.set(key, []);
      cells.get(key).push({ x, z, road });
    }
  }
  const meets = (own, x, z) => {
    const [i, k] = [Math.floor(x / reach), Math.floor(z / reach)];
    for (let di = -1; di <= 1; di++) {
      for (let dk = -1; dk <= 1; dk++) {
        for (const { x: sx, z: sz, road } of cells.get(`${i + di},${k + dk}`) ?? []) if (road !== own && Math.hypot(sx - x, sz - z) - road.width / 2 <= beside) return true;
      }
    }
    return false;
  };

  for (const road of town.roads) {
    const at = (along) => {
      const place = clamp(along / road.step, 0, road.samples.length - 1.001);
      const [a, b] = [road.samples[Math.floor(place)], road.samples[Math.floor(place) + 1]];
      const t = place - Math.floor(place);
      return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, heading: Math.atan2(b.x - a.x, b.z - a.z) };
    };
    const side = ({ x, z, heading }, lateral, ahead = 0) => [x + Math.cos(heading) * lateral + Math.sin(heading) * ahead, z - Math.sin(heading) * lateral + Math.cos(heading) * ahead];
    const free = [];
    for (let along = 0; along < road.length; along += 1) {
      const { x, z } = at(along);
      free.push(!meets(road, x, z) && !(road.closed && inLot(x, z, 9)));
    }
    for (let along = 0; along + dash < road.length; along += dash + gap) {
      const [a, b] = [Math.floor(along), Math.floor(along + dash)];
      if (!free[a] || !free[b]) continue;
      const [from, to] = [at(along), at(along + dash)];
      pieces.push(stripe([from.x, from.z], [to.x, to.z], line));
    }
    // Zebra crossings where a street leaves or meets another one.
    if (road.closed) continue;
    for (let along = 1; along < road.length - 1; along++) {
      if (free[along] === free[along - 1]) continue;
      const leaving = free[along];
      const middle = at(along + (leaving ? -crossing / 2 - 1 : crossing / 2 + 1));
      const half = road.width / 2 - 1.1;
      for (let lateral = -half; lateral <= half + 0.01; lateral += (half * 2) / Math.round(half * 2)) pieces.push(stripe(side(middle, lateral, -crossing / 2), side(middle, lateral, crossing / 2), 0.5));
      const stop = at(along + (leaving ? 0.9 : -0.9));
      const right = leaving ? 1 : -1;
      pieces.push(stripe(side(stop, right * 0.5), side(stop, right * (road.width / 2 - 0.6)), 0.35));
    }
  }
  // Parking places: "x z heading count", side by side from the first one.
  for (const text of map.bays) {
    const [x, z, degrees, count] = text.split(' ').map(Number);
    const heading = (degrees * Math.PI) / 180;
    for (let i = 0; i <= count; i++) {
      const start = [x + i * 2.9, z];
      pieces.push(stripe(start, [start[0] + Math.sin(heading) * 5, start[1] + Math.cos(heading) * 5], line));
    }
  }
  return pieces;
}

export function createSurfaces(town, map) {
  const { terrain } = town;
  const { barrier, beach, ground } = map;
  const openings = map.openings.map((text) => text.split(' ').map(Number));
  const reversed = (loops) => loops.map((loop) => loop.toReversed());

  const kerb = town.edge.map((loop) =>
    sweep(loop, ([x, z]) => {
      // Low enough to step over in front of the places people walk to.
      const open = Math.max(0, ...openings.map(([ox, oz, radius]) => clamp((radius - Math.hypot(x - ox, z - oz)) / 1.5, 0, 1)));
      const top = barrier.height + (barrier.kerb + 0.03 - barrier.height) * open;
      return [[0, -0.05], [0, top - 0.05], [0.05, top], [barrier.width - 0.05, top], [barrier.width, top - 0.05], [barrier.width, 0]];
    }),
  );

  // The pavement starts underneath the kerb and ends where the land begins.
  const away = town.edge.map((loop) => {
    const out = normals(loop);
    return loop.map(([x, z], i) => [x + (out[i][0] * barrier.width) / 2, z + (out[i][1] * barrier.width) / 2]);
  });
  const shore = town.shore;
  const [left, right, top] = [shore[0][0] - FAR, shore.at(-1)[0] + FAR, Math.max(...town.pavement.flat().map(([, z]) => z)) + FAR];
  const border = [...shore, [right, shore.at(-1)[1]], [right, top], [left, top], [left, shore[0][1]]];

  // The side of the pavement, down into the land.
  const rims = town.pavement.map((loop) => {
    const rim = lift(sweep(loop, () => [[0, PAVEMENT_Y], [0, LAND_Y - 0.1]]), terrain);
    const out = normals(loop);
    rim.normals = loop.flatMap((_, i) => [out[i][0], 0, out[i][1], out[i][0], 0, out[i][1]]);
    rim.wild = loop.flatMap(([x, z]) => [terrain.wild(x, z), terrain.wild(x, z)]);
    return rim;
  });

  // A stone quay that turns into a beach.
  const colors = [];
  const [stone, sand] = [new THREE.Color(ground.stone), new THREE.Color(ground.sand)];
  const mixed = new THREE.Color();
  const bank = sweep(shore, ([x]) => {
    const soft = clamp(Math.min(x - beach.from, beach.to - x) / beach.blend, 0, 1);
    const share = soft * soft * (3 - 2 * soft);
    mixed.lerpColors(stone, sand, share);
    for (let i = 0; i < 5; i++) colors.push(mixed.r, mixed.g, mixed.b);
    return [[0, LAND_Y], [0.02 + beach.width * 0.1 * share, LAND_Y - 0.1], [0.04 + beach.width * 0.4 * share, -0.55 - 0.05 * share], [0.05 + beach.width * 0.75 * share, -1.2], [0.06 + beach.width * share, -beach.depth - 1.4 * (1 - share)]];
  }, false);

  return {
    asphalt: geometry([fill(town.edge, 0, terrain)]),
    paint: geometry(paint(town, map).map((piece) => drape(piece, terrain))),
    barrier: geometry(kerb.map((piece) => lift(piece, terrain))),
    pavement: geometry([fill([...town.pavement, ...reversed(away)], PAVEMENT_Y, terrain), ...rims]),
    land: geometry([fill([border, ...reversed(town.pavement)], LAND_Y, terrain)]),
    shore: geometry([lift(bank, terrain)], colors),
  };
}

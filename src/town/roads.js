// The roads of the town without any graphics. Roads and open lots melt into one
// shape, and everything beside it follows the outline of that shape. So the
// crossings need no special parts and nothing can lie on top of anything else.
import { clamp } from '../game/math.js';
import { createTerrain } from './terrain.js';

const SAMPLE = 2; // Metres between the samples of a road.
const FAR = 26; // Distances are only worked out this close to a road.

const numbers = (text) => text.trim().split(/\s+/).map(Number);

// A smooth line through the points, sampled evenly.
export function smoothLine(points, closed, step) {
  const count = points.length;
  const at = (i) => points[closed ? (i + count) % count : clamp(i, 0, count - 1)];
  const dense = [];
  for (let i = 0; i < (closed ? count : count - 1); i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const pieces = Math.max(2, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / 0.5));
    for (let k = 0; k < pieces; k++) {
      const t = k / pieces;
      dense.push([0, 1].map((n) => 0.5 * (2 * b[n] + (c[n] - a[n]) * t + (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * t * t + (3 * b[n] - a[n] - 3 * c[n] + d[n]) * t ** 3)));
    }
  }
  dense.push([...(closed ? dense[0] : at(count - 1))]);
  return evenly(dense, step);
}

// Places points at equal distances along a line, both ends included.
export function evenly(line, step) {
  let length = 0;
  for (let i = 1; i < line.length; i++) length += Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]);
  const count = Math.max(3, Math.round(length / step));
  const gap = length / count;
  const result = [[...line[0]]];
  let passed = 0;
  for (let i = 1; i < line.length; i++) {
    const [ax, az] = line[i - 1];
    const [bx, bz] = line[i];
    const piece = Math.hypot(bx - ax, bz - az);
    while (result.length < count && passed + piece >= result.length * gap) {
      const t = (result.length * gap - passed) / piece;
      result.push([ax + (bx - ax) * t, az + (bz - az) * t]);
    }
    passed += piece;
  }
  result.push([...line.at(-1)]);
  return result;
}

function createRoad(name, { region, width, closed, points, canyon = false }) {
  const line = smoothLine(points.map(numbers), closed, SAMPLE);
  const length = line.slice(1).reduce((sum, [x, z], i) => sum + Math.hypot(x - line[i][0], z - line[i][1]), 0);
  const last = line.length - 1;
  const samples = line.map(([x, z], i) => {
    const before = line[i > 0 ? i - 1 : closed ? last - 1 : 0];
    const after = line[i < last ? i + 1 : closed ? 1 : last];
    return { x, z, heading: Math.atan2(after[0] - before[0], after[1] - before[1]) };
  });
  return { name, region, width, closed, canyon, samples, length, step: length / last };
}

// Signed distance to a box with round corners: "x z width depth radius".
function lotDistance([cx, cz, width, depth, radius], x, z) {
  const dx = Math.abs(x - cx) - width / 2 + radius;
  const dz = Math.abs(z - cz) - depth / 2 + radius;
  return Math.hypot(Math.max(dx, 0), Math.max(dz, 0)) + Math.min(Math.max(dx, dz), 0) - radius;
}

// How far every cell of a grid is from the road shape, negative on it.
function createField(roads, lots, { cell, blend }) {
  const all = roads.flatMap((road) => road.samples);
  const xs = [...all.map(({ x }) => x), ...lots.flatMap(([x, , w]) => [x - w / 2, x + w / 2])];
  const zs = [...all.map(({ z }) => z), ...lots.flatMap(([, z, , d]) => [z - d / 2, z + d / 2])];
  const x0 = Math.floor(Math.min(...xs) - FAR);
  const z0 = Math.floor(Math.min(...zs) - FAR);
  const across = Math.ceil((Math.max(...xs) + FAR - x0) / cell) + 1;
  const down = Math.ceil((Math.max(...zs) + FAR - z0) / cell) + 1;
  const field = new Float32Array(across * down).fill(FAR);
  const melt = (i, distance) => {
    const near = Math.max(0, blend - Math.abs(field[i] - distance));
    field[i] = Math.min(field[i], distance) - (near * near) / (4 * blend);
  };
  const inReach = (fromX, toX, fromZ, toZ, visit) => {
    for (let k = Math.max(0, Math.floor((fromZ - z0) / cell)); k <= Math.min(down - 1, Math.ceil((toZ - z0) / cell)); k++) {
      for (let i = Math.max(0, Math.floor((fromX - x0) / cell)); i <= Math.min(across - 1, Math.ceil((toX - x0) / cell)); i++) visit(k * across + i, x0 + i * cell, z0 + k * cell);
    }
  };
  // Squares of distances, since this runs millions of times.
  const own = new Float64Array(field.length).fill(Infinity);
  for (const { samples, width } of roads) {
    const reach = width / 2 + FAR;
    for (let n = 1; n < samples.length; n++) {
      const [a, b] = [samples[n - 1], samples[n]];
      const [dx, dz] = [b.x - a.x, b.z - a.z];
      const share = 1 / (dx * dx + dz * dz || 1);
      inReach(Math.min(a.x, b.x) - reach, Math.max(a.x, b.x) + reach, Math.min(a.z, b.z) - reach, Math.max(a.z, b.z) + reach, (i, x, z) => {
        const t = ((x - a.x) * dx + (z - a.z) * dz) * share;
        const near = t < 0 ? 0 : t > 1 ? 1 : t;
        const [awayX, awayZ] = [x - a.x - dx * near, z - a.z - dz * near];
        const square = awayX * awayX + awayZ * awayZ;
        if (square < own[i]) own[i] = square;
      });
    }
    // Only the ground around this road, since the town is far larger.
    const [eastward, northward] = [samples.map(({ x }) => x), samples.map(({ z }) => z)];
    inReach(Math.min(...eastward) - reach, Math.max(...eastward) + reach, Math.min(...northward) - reach, Math.max(...northward) + reach, (i) => {
      const distance = Math.sqrt(own[i]) - width / 2;
      if (distance < FAR) melt(i, distance);
      own[i] = Infinity;
    });
  }
  for (const lot of lots) inReach(lot[0] - lot[2] / 2 - FAR, lot[0] + lot[2] / 2 + FAR, lot[1] - lot[3] / 2 - FAR, lot[1] + lot[3] / 2 + FAR, (i, x, z) => melt(i, Math.min(FAR, lotDistance(lot, x, z))));
  return { field, x0, z0, across, down, cell };
}

// Closed lines where the field has the given level, with the road on their left
// when looking down on the map with +x to the right and +z up.
export function outline({ field, x0, z0, across, down, cell }, level, step) {
  const next = new Map();
  const at = new Map();
  // A crossing point lies on the edge from one cell to its right or upper neighbour.
  const cross = (i, k, vertical) => {
    const from = k * across + i;
    const key = from * 2 + vertical;
    if (!at.has(key)) {
      const a = field[from] - level;
      const b = field[vertical ? from + across : from + 1] - level;
      const t = a / (a - b);
      at.set(key, [x0 + (i + (vertical ? 0 : t)) * cell, z0 + (k + (vertical ? t : 0)) * cell]);
    }
    return key;
  };
  for (let k = 0; k < down - 1; k++) {
    for (let i = 0; i < across - 1; i++) {
      const from = k * across + i;
      const kind = (field[from] < level) + (field[from + 1] < level) * 2 + (field[from + across + 1] < level) * 4 + (field[from + across] < level) * 8;
      if (kind === 0 || kind === 15) continue;
      const bottom = () => cross(i, k, 0);
      const right = () => cross(i + 1, k, 1);
      const top = () => cross(i, k + 1, 0);
      const left = () => cross(i, k, 1);
      const lines = { 1: [[bottom, left]], 2: [[right, bottom]], 3: [[right, left]], 4: [[top, right]], 5: [[bottom, left], [top, right]], 6: [[top, bottom]], 7: [[top, left]], 8: [[left, top]], 9: [[bottom, top]], 10: [[right, bottom], [left, top]], 11: [[right, top]], 12: [[left, right]], 13: [[bottom, right]], 14: [[left, bottom]] }[kind];
      for (const [from, to] of lines) next.set(from(), to());
    }
  }
  const loops = [];
  while (next.size) {
    const [first] = next.keys();
    const loop = [];
    for (let key = first; next.has(key); ) {
      loop.push(at.get(key));
      const following = next.get(key);
      next.delete(key);
      key = following;
    }
    if (loop.length < 8) continue;
    // Averages out the steps of the grid.
    const soft = loop.map(([x, z], i) => {
      const [a, b] = [loop.at(i - 1), loop[(i + 1) % loop.length]];
      return [(a[0] + 2 * x + b[0]) / 4, (a[1] + 2 * z + b[1]) / 4];
    });
    loops.push(evenly([...soft, soft[0]], step).slice(0, -1));
  }
  return loops;
}

export const area = (loop) => loop.reduce((sum, [x, z], i) => sum + x * loop[(i + 1) % loop.length][1] - loop[(i + 1) % loop.length][0] * z, 0) / 2;

// Pieces of wall, found quickly by their place.
function createWalls(loops) {
  const size = 8;
  const cells = new Map();
  for (const loop of loops) {
    loop.forEach((a, i) => {
      const b = loop[(i + 1) % loop.length];
      const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const wall = { a, b, length, along: [(b[0] - a[0]) / length, (b[1] - a[1]) / length] };
      for (let x = Math.floor(Math.min(a[0], b[0]) / size); x <= Math.floor(Math.max(a[0], b[0]) / size); x++) {
        for (let z = Math.floor(Math.min(a[1], b[1]) / size); z <= Math.floor(Math.max(a[1], b[1]) / size); z++) {
          const key = `${x},${z}`;
          if (!cells.has(key)) cells.set(key, []);
          cells.get(key).push(wall);
        }
      }
    });
  }
  return (x, z) => {
    const found = new Set();
    for (let i = -1; i <= 1; i++) for (let k = -1; k <= 1; k++) for (const wall of cells.get(`${Math.floor(x / size) + i},${Math.floor(z / size) + k}`) ?? []) found.add(wall);
    return found;
  };
}

export function createTown(map) {
  const roads = Object.entries(map.roads).map(([name, road]) => createRoad(name, road));
  const lots = Object.fromEntries(Object.entries(map.lots).map(([name, text]) => [name, numbers(text)]));
  const { shape } = map;
  const field = createField(roads, Object.values(lots), shape);
  const edge = outline(field, 0, shape.step);
  const [x, z, heading] = numbers(map.spawn);
  const shore = smoothLine(map.shore.map(numbers), false, 2);
  const terrain = createTerrain(map.terrain, roads, lots, shore);
  return {
    terrain,
    height: terrain.height,
    roads,
    lots,
    // The kerb and the back of the pavement.
    edge,
    pavement: outline(field, shape.pavement, shape.step),
    // Lines beside the roads, this many metres from the kerb.
    contour: (metres) => outline(field, metres, shape.step),
    shore,
    wallsNear: createWalls(edge),
    spawn: { x, z, heading: (heading * Math.PI) / 180 },
    // Metres to the road shape, negative on it.
    distance(x, z) {
      const { across, down, cell, x0, z0 } = field;
      const i = clamp((x - x0) / cell, 0, across - 1.001);
      const k = clamp((z - z0) / cell, 0, down - 1.001);
      const [i0, k0] = [Math.floor(i), Math.floor(k)];
      const value = (di, dk) => field.field[(k0 + dk) * across + i0 + di];
      const low = value(0, 0) + (value(1, 0) - value(0, 0)) * (i - i0);
      return low + (value(0, 1) + (value(1, 1) - value(0, 1)) * (i - i0) - low) * (k - k0);
    },
  };
}

const PACE = 0.4; // Metres moved between two looks at the walls.

// How deep a piece of wall reaches into the car, and the free space between them
// if it does not. Only the piece itself counts, not the line it lies on.
function touch(car, corners, { a, b, length, along }, { halfLength, halfWidth }) {
  // The road lies to the left of a wall. The back of a wall is never touched.
  const [nx, nz] = [-along[1], along[0]];
  if ((car.x - a[0]) * nx + (car.z - a[1]) * nz <= 0) return undefined;
  let depth = 0;
  let gap = Infinity;
  let at; // Where it is deepest.
  const deeper = (next, x, z) => {
    if (next > depth) [depth, at] = [next, { x, z }];
  };
  for (const [x, z] of corners) {
    const t = (x - a[0]) * along[0] + (z - a[1]) * along[1];
    const inside = (x - a[0]) * nx + (z - a[1]) * nz;
    if (t >= 0 && t <= length) deeper(-inside, x, z);
    const beside = t - clamp(t, 0, length);
    gap = Math.min(gap, Math.hypot(beside, inside));
  }
  // The tip of a corner can also reach into the side of the car.
  const [sin, cos] = [Math.sin(car.heading), Math.cos(car.heading)];
  const [outAhead, outAside] = [-(nx * sin + nz * cos), -(nx * cos - nz * sin)];
  for (const [x, z] of [a, b]) {
    const [dx, dz] = [x - car.x, z - car.z];
    const [ahead, aside] = [dx * sin + dz * cos, dx * cos - dz * sin];
    const [overAhead, overAside] = [Math.abs(ahead) - halfLength, Math.abs(aside) - halfWidth];
    gap = Math.min(gap, Math.hypot(Math.max(0, overAhead), Math.max(0, overAside)));
    if (overAhead >= 0 || overAside >= 0) continue;
    const leave = (out, half, at) => (Math.abs(out) < 1e-6 ? Infinity : (half - at * Math.sign(out)) / Math.abs(out));
    deeper(Math.min(leave(outAhead, halfLength, ahead), leave(outAside, halfWidth, aside)), x, z);
  }
  return { nx, nz, depth, at, gap: depth > 0 ? 0 : gap };
}

function cornersOf({ x, z, heading }, { halfLength, halfWidth }) {
  const [sin, cos] = [Math.sin(heading), Math.cos(heading)];
  return [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([ahead, aside]) => [x + sin * halfLength * ahead + cos * halfWidth * aside, z + cos * halfLength * ahead - sin * halfWidth * aside]);
}

// Changes the way a car moves by this much towards (nx, nz). With `straighten` its nose turns
// along.
export function shove(car, nx, nz, by, straighten = false) {
  const vx = car.speed * Math.sin(car.travel) + nx * by;
  const vz = car.speed * Math.cos(car.travel) + nz * by;
  const ahead = vx * Math.sin(car.heading) + vz * Math.cos(car.heading);
  const sign = (straighten ? car.speed : ahead) < 0 ? -1 : 1;
  const travel = Math.atan2(vx * sign, vz * sign);
  // The nose turns with the path, which keeps the drift angle.
  if (straighten) car.heading += Math.atan2(Math.sin(travel - car.travel), Math.cos(travel - car.travel));
  car.travel = travel;
  car.speed = sign * Math.hypot(vx, vz);
}

// Keeps the car on the roads. `from` is where it was before this step. Returns
// the speed it hit a wall with, the free space beside the car and, while they touch, the
// `contact`: the place and the way out of the wall as { x, z, nx, nz }. With
// `straighten` a hit turns the nose along the wall. Without it the nose stays as
// it is, and the player has to steer or reverse away.
export function keepInTown(car, from, town, wall, size, straighten = true) {
  const target = { x: car.x, z: car.z };
  const pieces = Math.max(1, Math.ceil(Math.hypot(target.x - from.x, target.z - from.z) / PACE));
  const step = { x: (target.x - from.x) / pieces, z: (target.z - from.z) / pieces };
  let impact = 0;
  let gap = Infinity;
  let contact;
  car.x = from.x;
  car.z = from.z;
  for (let n = 0; n < pieces; n++) {
    const last = { x: car.x, z: car.z };
    car.x += step.x;
    car.z += step.z;
    gap = Infinity;
    let corners = cornersOf(car, size);
    for (const piece of town.wallsNear(car.x, car.z)) {
      const touched = touch(car, corners, piece, size);
      if (!touched) continue;
      const { nx, nz, depth, at } = touched;
      gap = Math.min(gap, touched.gap);
      if (depth <= 0) continue;
      contact = { ...at, nx, nz };
      car.x += nx * depth;
      car.z += nz * depth;
      const into = -car.speed * (Math.sin(car.travel) * nx + Math.cos(car.travel) * nz);
      if (into > 0) {
        impact = Math.max(impact, into);
        // Lose the speed into the wall, keep the speed along it.
        shove(car, nx, nz, into * (1 + wall.bounce), straighten);
        // A slide would swing the nose round by itself.
        if (!straighten && into > wall.endsDriftFrom) car.looseness = car.turnRate = 0;
        // The rest of this step follows the new direction.
        const left = -(step.x * nx + step.z * nz);
        if (left > 0) {
          step.x += nx * left;
          step.z += nz * left;
        }
      }
      corners = cornersOf(car, size);
    }
    // Squeezed between two walls. The place before was free.
    if (town.distance(car.x, car.z) > -0.3) Object.assign(car, last);
  }
  return { impact, gap, contact };
}

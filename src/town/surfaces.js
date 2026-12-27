// Builds the ground of the town from its outlines: asphalt, painted lines, kerb,
// pavement, land and shore. Neighbours share their edge, so none overlap.
import * as THREE from 'three';
import { clamp } from '../game/math.js';
import { findCrossings, placesOn } from './crossings.js';
import { fill } from './fill.js';
import { smoothLine } from './roads.js';

const PAVEMENT_Y = 0.12; // The kerb is level with it. Everything on the pavement was placed at this height.
const LAND_Y = 0.1;
const PAINT_Y = 0.004;
const RAIL_STEP = 0.5;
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
function lift({ positions, index, along }, { height }) {
  return { along, positions: positions.map((value, i) => (i % 3 === 1 ? value + height(positions[i - 1], positions[i + 1]) : value)), index };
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
  if (pieces[0].along) result.setAttribute('along', new THREE.Float32BufferAttribute(pieces.flatMap(({ along }) => along), 1));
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

// Draws a profile along a line. A measured one ends with a second row of corners at its start,
// so that the metres do not jump back to 0 within a piece.
function sweep(line, profileAt, closed = true, isMeasured = false) {
  const loop = isMeasured ? [...line, line[0]] : line;
  const positions = [];
  const index = [];
  const along = []; // Metres from the start of the line.
  let metres = 0;
  const away = isMeasured ? [...normals(line), normals(line)[0]] : normals(loop);
  const across = profileAt(loop[0]).length;
  loop.forEach((at, i) => {
    if (i) metres += Math.hypot(at[0] - loop[i - 1][0], at[1] - loop[i - 1][1]);
    for (const [out, y] of profileAt(at)) {
      positions.push(at[0] + away[i][0] * out, y, at[1] + away[i][1] * out);
      along.push(metres);
    }
  });
  for (let i = 0; i < loop.length - (closed && !isMeasured ? 0 : 1); i++) {
    const next = (i + 1) % loop.length;
    for (let p = 0; p < across - 1; p++) {
      const [a, b, c, d] = [i * across + p, i * across + p + 1, next * across + p, next * across + p + 1];
      index.push(a, c, b, c, d, b);
    }
  }
  return { positions, index, along };
}

function stripe(from, to, width) {
  const length = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1;
  const [nx, nz] = [((to[1] - from[1]) / length) * (width / 2), (-(to[0] - from[0]) / length) * (width / 2)];
  const positions = [[from[0] + nx, from[1] + nz], [from[0] - nx, from[1] - nz], [to[0] + nx, to[1] + nz], [to[0] - nx, to[1] - nz]].flatMap(([x, z]) => [x, PAINT_Y, z]);
  return { positions, index: [0, 1, 2, 2, 1, 3] };
}

function paint(town, map) {
  const { dash, gap, line: thin, crossing } = map.paint;
  const pieces = [];
  for (const { road, free, places } of findCrossings(town, map)) {
    const { at, side } = placesOn(road);
    for (let along = 0; along + dash < road.length; along += dash + gap) {
      const [a, b] = [Math.floor(along), Math.floor(along + dash)];
      if (!free[a] || !free[b]) continue;
      const [from, to] = [at(along), at(along + dash)];
      pieces.push(stripe([from.x, from.z], [to.x, to.z], thin));
    }
    // Zebra crossings where a street leaves or meets another one.
    for (const { along, leaving, stop: line } of places) {
      const middle = at(along + (leaving ? -crossing / 2 - 1 : crossing / 2 + 1));
      const half = road.width / 2 - 1.1;
      for (let lateral = -half; lateral <= half + 0.01; lateral += (half * 2) / Math.round(half * 2)) pieces.push(stripe(side(middle, lateral, -crossing / 2), side(middle, lateral, crossing / 2), 0.5));
      const stop = at(line);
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
      pieces.push(stripe(start, [start[0] + Math.sin(heading) * 5, start[1] + Math.cos(heading) * 5], thin));
    }
  }
  return pieces;
}

// The old railway, sunk into the asphalt: the head of each rail between two dark grooves.
// Behind the pavement the track is part of the models that stand there.
function rails(town, { railway, shape, barrier, ground }) {
  const { gauge, head, groove } = railway;
  const line = smoothLine(railway.points.map((text) => text.split(' ').map(Number)), false, RAIL_STEP);
  const away = line.map((_, i) => {
    const [a, b] = [line[Math.max(0, i - 1)], line[Math.min(line.length - 1, i + 1)]];
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return [(b[1] - a[1]) / length, -(b[0] - a[0]) / length];
  });
  const levelAt = ([x, z]) => {
    const distance = town.distance(x, z);
    if (distance < 0) return PAINT_Y;
    return distance > barrier.width && distance < shape.pavement ? PAVEMENT_Y + PAINT_Y : undefined;
  };
  const [steel, dark] = [new THREE.Color(ground.rail), new THREE.Color(ground.groove)];
  const pieces = [];
  const colors = [];
  for (let i = 1; i < line.length; i++) {
    const y = levelAt(line[i]);
    if (y === undefined || levelAt(line[i - 1]) !== y) continue;
    for (const side of [-gauge / 2, gauge / 2]) {
      for (const [from, to, color] of [[-head / 2 - groove, -head / 2, dark], [-head / 2, head / 2, steel], [head / 2, head / 2 + groove, dark]]) {
        const corner = (n, lateral) => [line[n][0] + away[n][0] * (side + lateral), y, line[n][1] + away[n][1] * (side + lateral)];
        const piece = drape({ positions: [corner(i - 1, to), corner(i - 1, from), corner(i, to), corner(i, from)].flat(), index: [0, 1, 2, 2, 1, 3] }, town.terrain);
        for (let n = 0; n < piece.positions.length; n += 3) colors.push(color.r, color.g, color.b);
        pieces.push(piece);
      }
    }
  }
  return geometry(pieces, colors);
}

export function createSurfaces(town, map) {
  const { terrain } = town;
  const { barrier, beach, ground } = map;
  const reversed = (loops) => loops.map((loop) => loop.toReversed());

  const kerb = town.edge.map((loop) =>
    sweep(loop, () => [[0, -0.05], [0, PAVEMENT_Y - 0.03], [0.03, PAVEMENT_Y], [barrier.width, PAVEMENT_Y], [barrier.width, 0]], true, true),
  );

  // The pavement starts at the back of the kerb and ends where the land begins.
  const away = town.edge.map((loop) => {
    const out = normals(loop);
    return loop.map(([x, z], i) => [x + out[i][0] * barrier.width, z + out[i][1] * barrier.width]);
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
    rails: rails(town, map),
    barrier: geometry(kerb.map((piece) => lift(piece, terrain))),
    pavement: geometry([fill([...town.pavement, ...reversed(away)], PAVEMENT_Y, terrain), ...rims]),
    land: geometry([fill([border, ...reversed(town.pavement)], LAND_Y, terrain)]),
    shore: geometry([lift(bank, terrain)], colors),
  };
}

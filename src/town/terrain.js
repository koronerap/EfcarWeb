// How high the ground of the town is. map.json gives the height of some spots and a
// smooth surface runs through them. Roads and lots lie on it, level from side to side,
// and the ground beside them runs out into the natural slope. A canyon road is cut into
// the mountain: rock rises on its upper side and falls away on its lower side.
import { clamp } from '../game/math.js';

const numbers = (text) => text.trim().split(/\s+/).map(Number);
const smooth = (t) => t * t * (3 - 2 * t);
const ramp = (value, from, length) => smooth(clamp((value - from) / length, 0, 1));

// Even noise between 0 and 1, in lumps of about `size` metres.
function lumps(x, z, size) {
  const hash = (i, k) => {
    const value = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
    return value - Math.floor(value);
  };
  const [i, k] = [Math.floor(x / size), Math.floor(z / size)];
  const [u, v] = [smooth(x / size - i), smooth(z / size - k)];
  return (hash(i, k) * (1 - u) + hash(i + 1, k) * u) * (1 - v) + (hash(i, k + 1) * (1 - u) + hash(i + 1, k + 1) * u) * v;
}

// A thin plate through all spots, bent as little as possible.
export function createPlate(spots) {
  const count = spots.length;
  const size = count + 3;
  const bend = (dx, dz) => {
    const square = dx * dx + dz * dz;
    return square > 0 ? square * Math.log(square) : 0;
  };
  const rows = Array.from({ length: size }, (_, i) => {
    const row = new Float64Array(size + 1);
    if (i < count) {
      const [x, z, y] = spots[i];
      spots.forEach(([sx, sz], k) => (row[k] = bend(x - sx, z - sz)));
      row.set([1, x, z, y], count);
    } else spots.forEach((spot, k) => (row[k] = i === count ? 1 : spot[i - count - 1]));
    return row;
  });
  for (let i = 0; i < size; i++) {
    let best = i;
    for (let k = i + 1; k < size; k++) if (Math.abs(rows[k][i]) > Math.abs(rows[best][i])) best = k;
    [rows[i], rows[best]] = [rows[best], rows[i]];
    for (let k = 0; k < size; k++) {
      if (k === i) continue;
      const share = rows[k][i] / rows[i][i];
      if (share) for (let n = i; n <= size; n++) rows[k][n] -= share * rows[i][n];
    }
  }
  const weights = rows.map((row, i) => row[size] / row[i]);
  return (x, z) => {
    let y = weights[count] + weights[count + 1] * x + weights[count + 2] * z;
    for (let k = 0; k < count; k++) y += weights[k] * bend(x - spots[k][0], z - spots[k][1]);
    return Math.max(0, y); // The sea is the lowest place.
  };
}

// Evens out the heights along a road over about `reach` metres.
function evenOut(heights, step, reach, closed) {
  const last = heights.length - 1;
  const span = Math.round(reach / step);
  return heights.map((_, i) => {
    let sum = 0;
    let total = 0;
    // The window shrinks toward the ends, so roads still meet at one height.
    const free = closed ? span : Math.min(span, i, last - i);
    for (let k = -free; k <= free; k++) {
      const share = free ? 1 + Math.cos((Math.PI * k) / (free + 1)) : 1;
      sum += heights[closed ? (i + k + last) % last : i + k] * share;
      total += share;
    }
    return sum / total;
  });
}

// `roads` have samples, `lots` are [x, z, width, depth, radius] by name and `shore` is the line
// of the sea from one side to the other. `halls` are [x, z, width, depth] of buildings
// with an open floor, by the lot in front of them, whose height they share.
export function createTerrain({ spots, cell, even, level, spread, soften, bank, canyon, bare, halls = {} }, roads, lots, shore) {
  const plate = createPlate(spots.map(numbers));
  // Over the last `bank` metres the land comes down to the sea.
  const shoreAt = (x) => {
    const next = shore.findIndex((point) => point[0] >= x);
    if (next <= 0) return shore.at(next)[1];
    const [a, b] = [shore[next - 1], shore[next]];
    return a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0] || 1);
  };
  const natural = (x, z) => {
    const y = plate(x, z);
    return z < bank * 4 ? y * ramp(z - shoreAt(x), 0, bank) : y;
  };
  const place = ([x, z, width, depth], y) => ({ x, z, width, depth, y, away: (px, pz) => Math.hypot(Math.max(0, Math.abs(px - x) - width / 2), Math.max(0, Math.abs(pz - z) - depth / 2)) });
  const places = Object.values(lots).map((lot) => place(lot, natural(lot[0], lot[1])));
  const floors = Object.entries(halls).map(([name, text]) => place(numbers(text), natural(lots[name][0], lots[name][1])));
  // Lots are level, so a road is already at their height when it reaches them.
  const planned = ({ x, z }) => places.reduce((y, place) => y + (place.y - y) * (1 - smooth(clamp(place.away(x, z) / even, 0, 1))), natural(x, z));
  const profiles = roads.map(({ samples, step, closed }) => evenOut(samples.map(planned), step, even, closed));
  const reach = level + spread;
  const all = roads.flatMap(({ samples }) => samples);
  const x0 = Math.min(shore[0][0], ...all.map(({ x }) => x - 120));
  const z0 = Math.min(...all.map(({ z }) => z)) - 120;
  const across = Math.ceil((Math.max(shore.at(-1)[0], ...all.map(({ x }) => x + 120)) - x0) / cell) + 1;
  const down = Math.ceil((Math.max(...all.map(({ z }) => z)) + 120 - z0) / cell) + 1;

  // The natural ground is smooth, so every fourth spot is enough.
  const COARSE = 4;
  const wide = Math.ceil(across / COARSE) + 2;
  const coarse = new Float32Array(wide * (Math.ceil(down / COARSE) + 2)).map((_, i) => natural(x0 + (i % wide) * cell * COARSE, z0 + Math.floor(i / wide) * cell * COARSE));
  const heights = new Float32Array(across * down);
  const sums = new Float64Array(heights.length);
  const totals = new Float64Array(heights.length);
  const nearest = new Float32Array(heights.length).fill(Infinity);

  const visit = (fromX, toX, fromZ, toZ, look) => {
    for (let k = Math.max(0, Math.ceil((fromZ - z0) / cell)); k <= Math.min(down - 1, Math.floor((toZ - z0) / cell)); k++) {
      for (let i = Math.max(0, Math.ceil((fromX - x0) / cell)); i <= Math.min(across - 1, Math.floor((toX - x0) / cell)); i++) look(k * across + i, x0 + i * cell, z0 + k * cell);
    }
  };
  // Where roads meet, every road counts by how close it is.
  const count = (i, away, y) => {
    const share = 1 / (away + 0.5) ** 3;
    sums[i] += y * share;
    totals[i] += share;
    nearest[i] = Math.min(nearest[i], away);
  };
  // The closest canyon road of every spot, and its height there.
  const canyonAway = new Float32Array(heights.length).fill(Infinity);
  const canyonY = new Float32Array(heights.length);
  // The way to the closest road of the region with bare ground.
  const bareAway = new Float32Array(heights.length).fill(Infinity);
  const best = new Float32Array(heights.length).fill(Infinity);
  const own = new Float32Array(heights.length);
  const canyonReach = level + canyon.steep + canyon.crest + canyon.back;
  roads.forEach(({ samples, width, region, canyon: isCanyon }, r) => {
    const isBare = bare?.region === region;
    const far = width / 2 + Math.max(reach, isCanyon ? canyonReach : 0, isBare ? bare.reach : 0);
    const touched = [];
    for (let n = 1; n < samples.length; n++) {
      const [a, b] = [samples[n - 1], samples[n]];
      const [dx, dz] = [b.x - a.x, b.z - a.z];
      visit(Math.min(a.x, b.x) - far, Math.max(a.x, b.x) + far, Math.min(a.z, b.z) - far, Math.max(a.z, b.z) + far, (i, x, z) => {
        const t = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1), 0, 1);
        const away = Math.hypot(x - a.x - dx * t, z - a.z - dz * t);
        if (away >= best[i]) return;
        if (best[i] === Infinity) touched.push(i);
        best[i] = away;
        own[i] = profiles[r][n - 1] + (profiles[r][n] - profiles[r][n - 1]) * t;
      });
    }
    for (const i of touched) {
      const away = Math.max(0, best[i] - width / 2);
      if (away < reach) count(i, away, own[i]);
      if (isBare) bareAway[i] = Math.min(bareAway[i], away);
      if (isCanyon && away < canyonAway[i]) [canyonAway[i], canyonY[i]] = [away, own[i]];
      best[i] = Infinity;
    }
  });
  [...places, ...floors].forEach(({ x, z, width, depth, y, away }) => {
    visit(x - width / 2 - reach, x + width / 2 + reach, z - depth / 2 - reach, z + depth / 2 + reach, (i, px, pz) => away(px, pz) < reach && count(i, away(px, pz), y));
  });
  // Toward other roads and lots the rocks end, so that streets meet in the open.
  for (const [x, z, width, depth] of (bare?.lots ?? []).map((name) => lots[name])) {
    const [far, half] = [bare.reach, [width / 2, depth / 2]];
    visit(x - half[0] - far, x + half[0] + far, z - half[1] - far, z + half[1] + far, (i, px, pz) => {
      bareAway[i] = Math.min(bareAway[i], Math.hypot(Math.max(0, Math.abs(px - x) - half[0]), Math.max(0, Math.abs(pz - z) - half[1])));
    });
  }
  const rocky = roads.filter((road) => road.canyon).flatMap(({ samples }) => samples);
  const near = canyonReach + level * 2 + canyon.calm + 20;
  const [west, east, south, north] = [Math.min(...rocky.map(({ x }) => x)), Math.max(...rocky.map(({ x }) => x)), Math.min(...rocky.map(({ z }) => z)), Math.max(...rocky.map(({ z }) => z))];
  const calmPlaces = roads.filter((road) => !road.canyon).flatMap(({ samples }) => samples).filter(({ x, z }, n) => n % 2 === 0 && x > west - near && x < east + near && z > south - near && z < north + near);
  function rocks(i) {
    const away = canyonAway[i];
    const shape = ramp(away, level, canyon.steep) * (1 - ramp(away, level + canyon.steep + canyon.crest, canyon.back));
    if (!shape) return 0;
    const [x, z] = [x0 + (i % across) * cell, z0 + Math.floor(i / across) * cell];
    let calm = Math.min(...places.map((place) => place.away(x, z)));
    for (const spot of calmPlaces) calm = Math.min(calm, Math.hypot(spot.x - x, spot.z - z) - level);
    const share = ramp(calm, level, canyon.calm);
    if (!share) return 0;
    const upper = ramp(natural(x, z) - canyonY[i], -2.5, 2);
    const rough = 0.6 + 0.8 * lumps(x, z, 13);
    return share * shape * rough * (canyon.wall * upper - canyon.drop * (1 - upper));
  }
  for (let i = 0; i < heights.length; i++) {
    const [cx, cz] = [(i % across) / COARSE, Math.floor(i / across) / COARSE];
    const at = Math.floor(cz) * wide + Math.floor(cx);
    const [u, v] = [cx % 1, cz % 1];
    const ground = (coarse[at] * (1 - u) + coarse[at + 1] * u) * (1 - v) + (coarse[at + wide] * (1 - u) + coarse[at + wide + 1] * u) * v;
    const share = totals[i] ? smooth(clamp((nearest[i] - level) / spread, 0, 1)) : 1;
    heights[i] = share < 1 ? (sums[i] / totals[i]) * (1 - share) + ground * share : ground;
  }
  // Rounds off the last kinks, which a fast car would feel as bumps.
  const before = new Float32Array(heights.length);
  for (let round = 0; round < soften; round++) {
    for (const step of [1, across]) {
      before.set(heights);
      for (let i = across; i < heights.length - across; i++) heights[i] = (before[i - step] + 2 * before[i] + before[i + step]) / 4;
    }
  }
  for (let i = 0; i < heights.length; i++) if (canyonAway[i] < canyonReach) heights[i] += rocks(i);

  // Every cell is two triangles, the same ones the ground is drawn with. So what lies
  // on the ground touches it exactly.
  const at = (i, k) => heights[clamp(k, 0, down - 1) * across + clamp(i, 0, across - 1)];
  const height = (x, z) => {
    const i = clamp((x - x0) / cell, 0, across - 1.001);
    const k = clamp((z - z0) / cell, 0, down - 1.001);
    const [i0, k0] = [Math.floor(i), Math.floor(k)];
    const [u, v] = [i - i0, k - k0];
    const [right, up] = [at(i0 + 1, k0), at(i0, k0 + 1)];
    if (u + v <= 1) {
      const corner = at(i0, k0);
      return corner + (right - corner) * u + (up - corner) * v;
    }
    const corner = at(i0 + 1, k0 + 1);
    return corner + (up - corner) * (1 - u) + (right - corner) * (1 - v);
  };
  return {
    // 1 beside a canyon road, down to -1 on the yards of the industry, 0 elsewhere.
    wild(x, z) {
      const at = clamp(Math.round((z - z0) / cell), 0, down - 1) * across + clamp(Math.round((x - x0) / cell), 0, across - 1);
      return canyonAway[at] < Infinity && canyonAway[at] <= nearest[at] + 0.5 ? 1 : bareAway[at] < Infinity ? -clamp((bare.reach - bareAway[at]) / bare.fade, 0, 1) : 0;
    },
    cell,
    x0,
    z0,
    across,
    heights, // Row by row, for the scripts in scripts/blender.
    height,
    // Points up from the ground, evened out over `reach` metres.
    normal(x, z, reach = cell) {
      const [dx, dz] = [height(x - reach, z) - height(x + reach, z), height(x, z - reach) - height(x, z + reach)];
      const length = Math.hypot(dx, 2 * reach, dz);
      return [dx / length, (2 * reach) / length, dz / length];
    },
  };
}

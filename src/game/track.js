// Road layout and walls, without any graphics.
//
// A path is a list such as "straight 80", "left 90 45" (degrees, radius) and
// "finish". Lateral distance is positive to the left of the driving direction.
import { clamp, radians } from './math.js';

export const STEP = 2; // Metres between samples.
const SEARCH = 25;
const END_MARGIN = 4;

function parsePath(path) {
  const segments = [];
  let length = 0;
  let finish;
  for (const item of path) {
    const [kind, ...numbers] = item.trim().split(/\s+/);
    const [amount, radius] = numbers.map(Number);
    if (kind === 'finish') {
      finish = length;
      continue;
    }
    const isTurn = kind === 'left' || kind === 'right';
    if (!(amount > 0) || (isTurn ? !(radius > 0) : kind !== 'straight')) throw new Error(`Unknown path item "${item}"`);
    const segment = isTurn
      ? { length: radians(amount) * radius, curvature: (kind === 'left' ? 1 : -1) / radius }
      : { length: amount, curvature: 0 };
    segments.push(segment);
    length += segment.length;
  }
  if (!segments.length) throw new Error('The path is empty');
  return { segments, length, finish: finish ?? length };
}

export function createTrack({ path, width, easing }) {
  const { segments, length, finish } = parsePath(path);
  const count = Math.floor(length / STEP) + 1;
  const raw = [];
  let segment = 0;
  let start = 0;
  for (let i = 0; i < count; i++) {
    while (segment < segments.length - 1 && i * STEP >= start + segments[segment].length) start += segments[segment++].length;
    raw.push(segments[segment].curvature);
  }
  // Bends tighten and open gradually instead of all at once.
  const reach = Math.max(0, Math.round(easing / STEP / 2));
  const curvatures = raw.map((_, i) => {
    let sum = 0;
    for (let k = -reach; k <= reach; k++) sum += raw[clamp(i + k, 0, count - 1)];
    return sum / (reach * 2 + 1);
  });

  const samples = [];
  let x = 0;
  let z = 0;
  let heading = 0;
  for (const curvature of curvatures) {
    samples.push({ x, z, heading, curvature });
    const middle = heading + (curvature * STEP) / 2;
    x += Math.sin(middle) * STEP;
    z += Math.cos(middle) * STEP;
    heading += curvature * STEP;
  }
  return { samples, width, length: (count - 1) * STEP, finish };
}

export function pointAt(track, along, lateral = 0) {
  const index = clamp(Math.round(along / STEP), 0, track.samples.length - 1);
  const sample = track.samples[index];
  const ahead = along - index * STEP;
  const heading = sample.heading + sample.curvature * ahead;
  const middle = sample.heading + (sample.curvature * ahead) / 2;
  return {
    x: sample.x + Math.sin(middle) * ahead + Math.cos(heading) * lateral,
    z: sample.z + Math.cos(middle) * ahead - Math.sin(heading) * lateral,
    heading,
    curvature: sample.curvature,
  };
}

// `near` is the previous place, so crossing roads never confuse the search.
export function locate(track, x, z, near) {
  const { samples } = track;
  const center = near ? Math.round(near.along / STEP) : 0;
  const from = near ? Math.max(0, center - SEARCH) : 0;
  const to = near ? Math.min(samples.length - 1, center + SEARCH) : samples.length - 1;
  let best = from;
  let closest = Infinity;
  for (let i = from; i <= to; i++) {
    const distance = (samples[i].x - x) ** 2 + (samples[i].z - z) ** 2;
    if (distance < closest) [best, closest] = [i, distance];
  }
  const sample = samples[best];
  const dx = x - sample.x;
  const dz = z - sample.z;
  const ahead = dx * Math.sin(sample.heading) + dz * Math.cos(sample.heading);
  return {
    along: best * STEP + ahead,
    lateral: dx * Math.cos(sample.heading) - dz * Math.sin(sample.heading),
    heading: sample.heading + sample.curvature * ahead,
    curvature: sample.curvature,
  };
}

// Keeps the car between the guard rails. Returns the speed it hit them with and
// stores the free space beside the car in `place.gap`. `size` is that of the car.
export function keepOnRoad(car, track, place, wall, size, dt) {
  let impact = 0;
  const end = clamp(place.along, END_MARGIN, track.length - END_MARGIN);
  if (end !== place.along) {
    const edge = pointAt(track, end, place.lateral);
    car.x = edge.x;
    car.z = edge.z;
    impact = Math.abs(car.speed);
    car.speed = 0;
    place.along = end;
  }

  const turned = car.heading - place.heading;
  const reach = Math.abs(Math.sin(turned)) * size.halfLength + Math.abs(Math.cos(turned)) * size.halfWidth;
  const limit = track.width / 2 + wall.railOffset - reach;
  const side = Math.sign(place.lateral);
  const over = Math.abs(place.lateral) - limit;
  place.gap = Math.max(0, -over);
  if (over <= 0) return impact;

  car.x -= Math.cos(place.heading) * side * over;
  car.z += Math.sin(place.heading) * side * over;
  place.lateral = side * limit;

  const direction = car.travel - place.heading;
  const outward = car.speed * Math.sin(direction) * side;
  if (outward > 0) {
    // Lose the speed into the rail, keep the speed along it.
    const forward = car.speed * Math.cos(direction);
    const inward = -outward * wall.bounce * side;
    const sign = forward < 0 ? -1 : 1;
    const travel = place.heading + Math.atan2(inward * sign, Math.abs(forward));
    // The nose turns with the path, which keeps the drift angle.
    car.heading += travel - car.travel;
    car.travel = travel;
    car.speed = sign * Math.hypot(forward, inward);
    impact = Math.max(impact, outward);
  }
  car.speed -= Math.sign(car.speed) * Math.min(Math.abs(car.speed), wall.friction * dt);
  return impact;
}

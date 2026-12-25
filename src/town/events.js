// Drift events of the town, without any graphics. An event closes a piece of
// road and asks for points, one long chain or time beside the wall.
import { STEP, pointAt } from '../game/track.js';

const SMOOTH = 4; // Samples on each side that share their curvature.
const LOOK = 0.5; // Metres between two looks at the edge of the road.
const ROOM = 0.1; // Metres between a barrier and the kerb behind it.

export const measures = {
  points: (run) => Math.floor(run.score),
  chain: (run) => run.longestChain,
  nearWall: (run) => run.wallTime,
};

export const goalsReached = (event, value) => event.goals.filter((goal) => value >= goal).length;

// Goals reached before pay a share only, so new ones are worth more.
export const eventPay = (event, reached, before, repeatShare) =>
  Math.round(event.money.slice(0, reached).reduce((sum, money, i) => sum + money * (i < before ? repeatShare : 1), 0));

export function chainPay(points, { moneyPerThousand, smallest }) {
  const money = Math.floor((points / 1000) * moneyPerThousand);
  return money >= smallest ? money : 0;
}

// A spot on a road, `along` metres from its beginning.
function spotOn({ samples, step, length, closed }, along) {
  const wrapped = closed ? ((along % length) + length) % length : Math.min(length, Math.max(0, along));
  const index = Math.min(samples.length - 2, Math.floor(wrapped / step));
  const share = wrapped / step - index;
  const [a, b] = [samples[index], samples[index + 1]];
  return { x: a.x + (b.x - a.x) * share, z: a.z + (b.z - a.z) * share };
}

// The road of an event as a track. "ring 120 700" starts 120 metres along the
// ring and ends at 700. A smaller second number runs the other way.
// `before` metres lie behind the start and `after` metres past the finish. On a closed
// road the numbers may lead around it several times.
export function createRoute(town, { route }, { before, after }) {
  const [name, from, to] = route.trim().split(/\s+/).map((part, i) => (i ? Number(part) : part));
  const road = town.roads.find((item) => item.name === name);
  const distance = Math.abs(to - from);
  if (!road || !(distance > 0)) throw new Error(`Unknown route "${route}"`);
  const way = Math.sign(to - from);
  const count = Math.floor((before + distance + after) / STEP) + 1;
  const spots = Array.from({ length: count + 2 }, (_, i) => spotOn(road, from + way * ((i - 1) * STEP - before)));
  const samples = spots.slice(1, -1).map(({ x, z }, i) => ({ x, z, heading: Math.atan2(spots[i + 2].x - spots[i].x, spots[i + 2].z - spots[i].z) }));
  samples.forEach((sample, i) => {
    const [a, b] = [samples[Math.max(0, i - SMOOTH)], samples[Math.min(count - 1, i + SMOOTH)]];
    const turn = b.heading - a.heading;
    sample.curvature = Math.atan2(Math.sin(turn), Math.cos(turn)) / ((Math.min(count - 1, i + SMOOTH) - Math.max(0, i - SMOOTH)) * STEP);
  });
  return { samples, width: road.width, length: (count - 1) * STEP, start: before, finish: before + distance, lap: road.closed && distance >= road.length ? road.length : 0 };
}

// Lines of barriers: across both ends and along every side street, bay and lot
// that opens to the route. Each line keeps the route on its left. The kerb bends
// away before a side street. A line begins as soon as a barrier fits in front of
// it, so no car slips through between the two.
function openLines(town, route, depth) {
  const edge = (along, side, out = 0) => {
    const { x, z } = pointAt(route, along, side * (route.width / 2 + out));
    return [x, z];
  };
  // Laps have no ends to close.
  const lines = route.lap ? [] : [[edge(0, -1), edge(0, 1)], [edge(route.length, 1), edge(route.length, -1)]];
  for (const side of [1, -1]) {
    let line = [];
    const finish = () => {
      // Fewer points draw the same line.
      const thin = line.filter((_, i) => i % Math.round(STEP / LOOK) === 0 || i === line.length - 1);
      if (thin.length > 1) lines.push(side > 0 ? thin : thin.reverse());
      line = [];
    };
    const isOpen = (along) => town.distance(...edge(along, side, depth + ROOM)) < 0;
    let from = 0;
    // One lap, begun beside a kerb so that no line is cut in two.
    if (route.lap) while (isOpen(from) && from < route.lap) from += LOOK;
    for (let along = from; along <= from + (route.lap || route.length); along += LOOK) {
      if (isOpen(along)) line.push(edge(along, side));
      else finish();
    }
    finish();
  }
  return lines;
}

// Where the barriers stand and the walls the car feels. `pitch` is the length of
// one barrier with the gap to the next.
export function closeRoads(town, route, { pitch, depth }) {
  const walls = [];
  const barriers = [];
  for (const line of openLines(town, route, depth)) {
    let length = 0;
    const pieces = line.slice(1).map((b, i) => {
      const a = line[i];
      const size = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const piece = { a, b, length: size, along: [(b[0] - a[0]) / size, (b[1] - a[1]) / size], from: length };
      length += size;
      return piece;
    });
    walls.push(...pieces);
    const count = Math.round(length / pitch - 0.35);
    const at = (distance) => {
      const { a, along, from } = pieces.findLast((piece) => piece.from <= distance) ?? pieces[0];
      return [a[0] + along[0] * (distance - from), a[1] + along[1] * (distance - from)];
    };
    for (let i = 0; i < count; i++) {
      const middle = ((i + 0.5) * length) / count;
      const [a, b] = [at(Math.max(0, middle - pitch / 2)), at(Math.min(length, middle + pitch / 2))];
      const size = Math.hypot(b[0] - a[0], b[1] - a[1]);
      // It looks at the route. Its front stands on the wall and the rest behind.
      const [nx, nz] = [-(b[1] - a[1]) / size, (b[0] - a[0]) / size];
      barriers.push({ x: (a[0] + b[0] - nx * depth) / 2, z: (a[1] + b[1] - nz * depth) / 2, heading: Math.atan2(nx, nz) });
    }
  }
  return {
    barriers,
    walls,
    // The town as the car feels it while the event runs.
    town: {
      ...town,
      wallsNear(x, z) {
        const found = [...town.wallsNear(x, z)];
        for (const wall of walls) if (Math.hypot(wall.a[0] - x, wall.a[1] - z) < 10) found.push(wall);
        return found;
      },
    },
  };
}

// The closest spot in the middle of a road, turned the way the car looks.
export function nearestSpot(town, { x, z, heading }) {
  let best;
  let closest = Infinity;
  for (const { samples } of town.roads) {
    for (const sample of samples) {
      const distance = Math.hypot(sample.x - x, sample.z - z);
      if (distance < closest) [best, closest] = [sample, distance];
    }
  }
  return { x: best.x, z: best.z, heading: Math.cos(best.heading - heading) < 0 ? best.heading + Math.PI : best.heading };
}

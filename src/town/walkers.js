// Where the people of the streets walk, without any graphics. They follow the pavement at
// the same distance from the kerb, step around whatever stands there, keep to the right of
// each other and turn back where their street ends.
import { clamp, mix, wrapAngle } from '../game/math.js';
import { evenly } from './roads.js';

const STEP = 0.5; // Metres between two places of a path.
const ASIDE = 0.15; // Metres to the side that one step of the path may take.
const SHORTEST = 15; // Metres. There is no walk on shorter pieces of pavement.
const CORNER = 12; // Metres. This far around a corner a pavement still belongs to its street.
const BLOCKED = 1000; // What a metre inside of something costs, against a metre beside the line.

const turnTo = (from, to) => wrapAngle(to - from);

// Finds what is near a place without asking everything there is.
function createGrid(things, cell) {
  const cells = new Map();
  const key = (i, k) => i * 100003 + k;
  for (const thing of things) {
    const at = key(Math.floor(thing.x / cell), Math.floor(thing.z / cell));
    if (cells.has(at)) cells.get(at).push(thing);
    else cells.set(at, [thing]);
  }
  // At least everything within one cell.
  return (x, z) => {
    const [i, k] = [Math.floor(x / cell), Math.floor(z / cell)];
    const near = [];
    for (let di = -1; di <= 1; di++) for (let dk = -1; dk <= 1; dk++) near.push(...(cells.get(key(i + di, k + dk)) ?? []));
    return near;
  };
}

// The pieces of pavement where people walk, as { line, crowds }. `crowds` says for every
// place how many there are on 100 metres, which `crowded` tells for a region or for one of
// its roads. Between two streets with people a piece goes on around the corner.
export function findStrips(town, { crowded, fromKerb }) {
  const samples = town.roads.flatMap(({ name, region, width, samples: all }) => all.map(({ x, z }) => ({ x, z, reach: width / 2 + fromKerb + 1.5, crowd: crowded[name] ?? crowded[region] ?? 0 })));
  const near = createGrid(samples, 16);
  const crowdAt = ([x, z]) => {
    let nearest = Infinity;
    let crowd = 0;
    for (const sample of near(x, z)) {
      const away = Math.hypot(sample.x - x, sample.z - z) - sample.reach;
      if (away < nearest) [nearest, crowd] = [away, sample.crowd];
    }
    return nearest < CORNER ? crowd : 0;
  };
  return town.contour(fromKerb).flatMap((loop) => {
    const crowds = loop.map(crowdAt);
    const start = crowds.indexOf(0);
    if (start < 0) return [{ line: [...loop, loop[0]], crowds: [...crowds, crowds[0]] }];
    const strips = [];
    let strip = { line: [], crowds: [] };
    for (let n = 1; n <= loop.length; n++) {
      const i = (start + n) % loop.length;
      if (crowds[i]) {
        strip.line.push(loop[i]);
        strip.crowds.push(crowds[i]);
        continue;
      }
      const length = strip.line.reduce((sum, [x, z], k) => sum + (k ? Math.hypot(x - strip.line[k - 1][0], z - strip.line[k - 1][1]) : 0), 0);
      if (length > SHORTEST) strips.push(strip);
      strip = { line: [], crowds: [] };
    }
    return strips;
  });
}

// The outline of a thing from its size in `stepAround`: a radius, or half its width and depth.
export const outlineOf = (size, { x, z, heading }) => (Array.isArray(size) ? { x, z, heading, halfWidth: size[0], halfLength: size[1] } : { x, z, radius: size });

// How far a place is from the outline of a thing: { x, z, radius } or a box with
// { x, z, heading, halfWidth, halfLength }. Below zero inside of it.
export function distanceTo(thing, x, z) {
  const [dx, dz] = [x - thing.x, z - thing.z];
  if (thing.radius !== undefined) return Math.hypot(dx, dz) - thing.radius;
  const [sin, cos] = [Math.sin(thing.heading), Math.cos(thing.heading)];
  const aside = Math.abs(dx * cos - dz * sin) - thing.halfWidth;
  const ahead = Math.abs(dx * sin + dz * cos) - thing.halfLength;
  return Math.hypot(Math.max(aside, 0), Math.max(ahead, 0)) + Math.min(0, Math.max(aside, ahead));
}

// A path along a strip that keeps `side` metres beside its line, away from the road if
// above 0, and passes what `nearThings` finds with room for a person. Of all ways it takes the calmest one.
export function planPath(strip, nearThings, side, { clear, nearest, farthest }) {
  const line = evenly(strip, STEP);
  const away = line.map((_, i) => {
    const [a, b] = [line[Math.max(0, i - 3)], line[Math.min(line.length - 1, i + 3)]];
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [(b[1] - a[1]) / length, -(b[0] - a[0]) / length];
  });
  const lanes = Array.from({ length: Math.round((farthest - nearest) / ASIDE) + 1 }, (_, k) => nearest + k * ASIDE);
  const at = (i, lane) => [line[i][0] + away[i][0] * lane, line[i][1] + away[i][1] * lane];
  let sums = lanes.map(() => 0);
  const came = [];
  line.forEach((_, i) => {
    const near = nearThings(...line[i]);
    const from = [];
    sums = lanes.map((lane, k) => {
      const [x, z] = at(i, lane);
      const blocked = near.reduce((sum, thing) => sum + Math.max(0, clear - distanceTo(thing, x, z)), 0);
      let best = k;
      for (const other of [k - 1, k + 1]) if (other >= 0 && other < lanes.length && sums[other] + 0.05 < sums[best]) best = other;
      from[k] = best;
      return sums[best] + (best === k ? 0 : 0.05) + (lane - side) ** 2 + blocked * BLOCKED;
    });
    came.push(from);
  });
  let lane = sums.indexOf(Math.min(...sums));
  const chosen = [];
  for (let i = line.length - 1; i >= 0; i--) {
    chosen[i] = lanes[lane];
    lane = came[i][lane];
  }
  const smooth = chosen.map((_, i) => {
    const part = chosen.slice(Math.max(0, i - 1), i + 2);
    return part.reduce((sum, value) => sum + value, 0) / part.length;
  });
  const places = line.map((_, i) => at(i, smooth[i]));
  return {
    length: (places.length - 1) * STEP,
    places: places.map(([x, z], i) => {
      const [a, b] = [places[Math.max(0, i - 2)], places[Math.min(places.length - 1, i + 2)]];
      return { x, z, heading: Math.atan2(b[0] - a[0], b[1] - a[1]) };
    }),
  };
}

function placeOn({ places }, along) {
  const spot = clamp(along / STEP, 0, places.length - 1.001);
  const [a, b, t] = [places[Math.floor(spot)], places[Math.floor(spot) + 1], spot % 1];
  return { x: mix(a.x, b.x, t), z: mix(a.z, b.z, t), heading: a.heading + turnTo(a.heading, b.heading) * t };
}

// Both ways along every strip, one after another, since it takes a while.
export function* planWays(strips, things, { side, clear, nearest, farthest }) {
  const room = { clear, nearest, farthest };
  const near = createGrid(things, 8);
  // With the road on the left of a strip, the right is away from it.
  for (const { line, crowds } of strips) yield { out: planPath(line, near, side, room), back: planPath(line, near, -side, room), crowds };
}

// People on the ways, as many as each place wants. `metres` is how far each has come, which
// moves the legs.
export function createWalkers(ways, tuning, random = Math.random) {
  const { speed } = tuning;
  const people = [];
  let wanted = random();
  for (const way of ways) {
    way.people = [];
    const step = 1; // Metres.
    for (let along = 0; along < way.out.length; along += step) {
      wanted += (way.crowds[Math.floor((along / way.out.length) * (way.crowds.length - 1))] / 100) * step;
      if (wanted < 1) continue;
      wanted -= mix(0.5, 1.5, random());
      const person = { way, along, isBack: random() < 0.5, pace: mix(speed[0], speed[1], random()), metres: random() * 10, turning: 0 };
      way.people.push(person);
      people.push(person);
    }
  }
  const stand = (person) => {
    const { way, along, isBack, turning } = person;
    const on = placeOn(isBack ? way.back : way.out, along);
    const heading = on.heading + (isBack ? Math.PI : 0);
    if (!turning) return Object.assign(person, { x: on.x, z: on.z, heading });
    // On the way round, from one side of the pavement to the other.
    const before = placeOn(isBack ? way.out : way.back, along);
    const left = turning * turning * (3 - 2 * turning);
    return Object.assign(person, { x: mix(on.x, before.x, left), z: mix(on.z, before.z, left), heading: heading - Math.PI * left });
  };
  people.forEach(stand);
  return {
    people,
    ways,
    // Moves those that `isNear` tells. The others wait where nobody sees them.
    update(dt, isNear = () => true) {
      for (const person of people) {
        if (!isNear(person)) continue;
        const { way, isBack } = person;
        if (person.turning) {
          person.turning = Math.max(0, person.turning - dt / tuning.turnSeconds);
          person.metres += dt * person.pace * 0.6;
          stand(person);
          continue;
        }
        let { pace } = person;
        for (const other of way.people) {
          const ahead = (other.along - person.along) * (isBack ? -1 : 1);
          if (other !== person && other.isBack === isBack && ahead > 0 && ahead < tuning.behind) pace = Math.min(pace, other.turning ? 0 : other.pace * 0.95);
        }
        person.along += dt * pace * (isBack ? -1 : 1);
        person.metres += dt * pace;
        if (isBack ? person.along <= 0 : person.along >= way.out.length) {
          person.along = isBack ? 0 : way.out.length;
          person.isBack = !isBack;
          person.turning = 1;
        }
        stand(person);
      }
    },
  };
}

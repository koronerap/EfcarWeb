// The other cars on the road, without any graphics. Each drives a closed route in the right
// lane by turning its steering wheel, stops at red lights, gives way, drives around what blocks
// the road, and can be hit by the player and by the others.
import { clamp, mix, wrapAngle } from '../game/math.js';
import { createRoute } from './events.js';
import { evenly, shove } from './roads.js';
import { distanceTo } from './walkers.js';

const STEP = 1; // Metres between two places of a lane.
const LOOK = 0.8; // Metres between two looks at the way ahead.
const TO_LINE = 0.6; // Metres a car keeps from the line of a red light.
const NEAREST = 18; // Metres from the player to a car that appears.
const WATCHED = 45; // Metres around a car in which it minds the others.
const JUMP = 30; // Metres. The player was put somewhere else.
const EDGE = 0.5; // Metres on each side, to tell the way back to the road.

const turnTo = (from, to) => wrapAngle(to - from);

// The same round begun in the middle of its first road, so that its ends meet on a straight
// piece and every corner is rounded.
function beginBetween(route) {
  const [first, ...rest] = route.split(',').map((part) => part.trim());
  if (!rest.length) return route;
  const [name, from, to] = first.split(/\s+/);
  const middle = (Number(from) + Number(to)) / 2;
  return [`${name} ${middle} ${to}`, ...rest, `${name} ${from} ${middle}`].join(', ');
}

// The right lane of a closed route, with the speed that fits its bends.
export function createLane(town, route, { corner, turnGrip, braking }) {
  const { samples } = createRoute(town, { route: beginBetween(route) }, { before: 0, after: 0, corner });
  // The middle of the right half, whatever the width of the road. Junctions do not count.
  const halves = samples.map(({ x, z }) => Math.min(7, -town.distance(x, z)));
  const middle = samples.map(({ x, z, heading }, i) => {
    const near = Array.from({ length: 13 }, (_, k) => halves.at((i + k - 6) % samples.length));
    const lateral = -near.reduce((sum, half) => sum + half, 0) / near.length / 2;
    return [x + Math.cos(heading) * lateral, z - Math.sin(heading) * lateral];
  });
  while (Math.hypot(middle.at(-1)[0] - middle[0][0], middle.at(-1)[1] - middle[0][1]) < STEP * 1.5) middle.pop();
  const line = evenly([...middle, middle[0]], STEP).slice(0, -1);
  const count = line.length;
  const places = line.map(([x, z], i) => {
    const [a, b] = [line.at(i - 1), line[(i + 1) % count]];
    return { x, z, heading: Math.atan2(b[0] - a[0], b[1] - a[1]) };
  });
  places.forEach((place, i) => (place.curvature = turnTo(places.at(i - 3).heading, places[(i + 3) % count].heading) / (6 * STEP)));
  const speeds = places.map(({ curvature }) => Math.sqrt(turnGrip / Math.max(1e-4, Math.abs(curvature))));
  // Slows down in time. Twice around, since the lane is closed.
  for (let i = count * 2 - 1; i >= 0; i--) speeds[i % count] = Math.min(speeds[i % count], Math.sqrt(speeds[(i + 1) % count] ** 2 + braking * STEP));
  return { places, speeds, length: count * STEP };
}

// The stop lines of traffic lights that a lane passes, as { stop, along }.
export function stopsOn({ places }, stops) {
  return stops.flatMap((stop) => {
    const lane = { x: stop.x - (Math.cos(stop.heading) * stop.width) / 4, z: stop.z + (Math.sin(stop.heading) * stop.width) / 4 };
    let nearest = 2;
    let along;
    places.forEach(({ x, z, heading }, i) => {
      const away = Math.hypot(x - lane.x, z - lane.z);
      if (away < nearest && Math.cos(heading - stop.heading) > 0.8) [nearest, along] = [away, i * STEP];
    });
    return along === undefined ? [] : [{ stop, along }];
  });
}

const corners = ({ x, z, heading, halfWidth, halfLength }) =>
  [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([u, v]) => [x + u * halfWidth * Math.cos(heading) + v * halfLength * Math.sin(heading), z - u * halfWidth * Math.sin(heading) + v * halfLength * Math.cos(heading)]);

// How two cars overlap: how deep, where, and the way out for the first. Nothing if they do not.
export function overlap(a, b) {
  if (Math.hypot(a.x - b.x, a.z - b.z) > Math.hypot(a.halfLength, a.halfWidth) + Math.hypot(b.halfLength, b.halfWidth)) return undefined;
  const [ofA, ofB] = [corners(a), corners(b)];
  let best;
  for (const turn of [a.heading, a.heading + Math.PI / 2, b.heading, b.heading + Math.PI / 2]) {
    let [nx, nz] = [Math.sin(turn), Math.cos(turn)];
    if ((a.x - b.x) * nx + (a.z - b.z) * nz < 0) [nx, nz] = [-nx, -nz];
    const along = ([x, z]) => x * nx + z * nz;
    const depth = Math.max(...ofB.map(along)) - Math.min(...ofA.map(along));
    if (depth <= 0) return undefined;
    if (!best || depth < best.depth) best = { depth, nx, nz };
  }
  const inside = [...ofA.filter(([x, z]) => distanceTo(b, x, z) <= 0.02), ...ofB.filter(([x, z]) => distanceTo(a, x, z) <= 0.02)];
  const at = inside.length ? inside : [[(a.x + b.x) / 2, (a.z + b.z) / 2]];
  return { ...best, x: at.reduce((sum, [x]) => sum + x, 0) / at.length, z: at.reduce((sum, [, z]) => sum + z, 0) / at.length };
}

// Every route is driven both ways.
const backwards = (route) => route.split(',').reverse().map((part) => part.trim().split(/\s+/)).map(([name, from, to]) => `${name} ${to} ${from}`).join(', ');

// The lanes of all routes with their stop lines, one after another, since it takes a while.
export function* planLanes(town, stops, tuning) {
  for (const route of tuning.routes.flatMap((one) => [one, backwards(one)])) {
    const lane = createLane(town, route, tuning);
    yield { ...lane, stops: stopsOn(lane, stops) };
  }
}

// `lanes` come from planLanes. `bodies` are the vehicles, each { name, halfWidth, halfLength, frontAxle, rearAxle }, one for
// every car. `tuning` is read anew, so the panel can change it.
export function createTraffic(town, bodies, lanes, tuning, random = Math.random) {
  const cars = bodies.map((body) => ({ ...body, lane: lanes[0], along: 0, speed: 0, steer: 0, share: random(), metres: 0, braking: false, path: [] }));
  let last;
  let isPlaced = false;
  let playerStoodFor = 0;
  let most = 0; // Cars around the player, which depends on the region.
  let askIn = 0;

  const placeOn = (lane, along) => {
    const spot = ((along % lane.length) + lane.length) % lane.length / STEP;
    const [a, b, t] = [lane.places[Math.floor(spot)], lane.places[(Math.floor(spot) + 1) % lane.places.length], spot % 1];
    return { x: mix(a.x, b.x, t), z: mix(a.z, b.z, t), heading: a.heading + turnTo(a.heading, b.heading) * t, curvature: mix(a.curvature, b.curvature, t) };
  };
  const calm = () => ({ free: undefined, aside: 0, back: undefined, yieldsTo: undefined, stoodFor: 0, stuckFor: 0, behindFor: 0, thinkIn: 0, hornIn: 0, isAstray: false, isQueueing: false, clearTo: Infinity, path: [] });
  function wanted({ x, z }) {
    let nearest = Infinity;
    let region;
    for (const road of town.roads) {
      for (let i = 0; i < road.samples.length; i += 4) {
        const away = Math.hypot(road.samples[i].x - x, road.samples[i].z - z);
        if (away < nearest) [nearest, region] = [away, road.region];
      }
    }
    return Math.min(cars.length, tuning.around[region] ?? 0);
  }
  // Puts a car anywhere between two distances from the player. Returns whether there was room.
  function appear(car, player, from, to) {
    const least = Math.max(from, NEAREST);
    const free = lanes.flatMap((lane) =>
      lane.places.flatMap(({ x, z }, i) => {
        const away = Math.hypot(x - player.x, z - player.z);
        return away >= least && away <= to ? [{ lane, along: i * STEP }] : [];
      }),
    );
    for (let i = 0; i < 12 && free.length; i++) {
      const { lane, along } = free[Math.floor(random() * free.length)];
      const at = placeOn(lane, along);
      if (cars.some((other) => other !== car && other.x !== undefined && Math.hypot(other.x - at.x, other.z - at.z) < tuning.apart)) continue;
      Object.assign(car, calm(), { lane, along, x: at.x, z: at.z, heading: at.heading, steer: Math.atan((car.frontAxle - car.rearAxle) * at.curvature) });
      car.speed = Math.min(lane.speeds[Math.floor(along / STEP) % lane.speeds.length], mix(...tuning.speed, car.share));
      return true;
    }
    return false;
  }

  // The bend a driver at `pose` takes to get onto the lane, or `aside` metres beside it.
  function bendFor(lane, pose, aside, ahead = 0) {
    const { toLane, toTurn, steepest } = tuning.steering;
    const at = placeOn(lane, pose.along);
    const lateral = (pose.x - at.x) * Math.cos(at.heading) - (pose.z - at.z) * Math.sin(at.heading);
    const error = turnTo(pose.heading, at.heading + clamp((aside - lateral) / toLane, -steepest, steepest));
    return { bend: (ahead ? placeOn(lane, pose.along + ahead) : at).curvature + error / toTurn, error, lateral };
  }
  const sharpest = (car) => Math.tan((tuning.steering.farthest * Math.PI) / 180) / (car.frontAxle - car.rearAxle);
  // Rolls a car on by some metres. It turns around its rear axle.
  function roll(pose, rearAxle, bend, metres) {
    const heading = pose.heading + bend * metres;
    const middle = pose.heading + (bend * metres) / 2;
    pose.x += Math.sin(pose.heading) * rearAxle + Math.sin(middle) * metres - Math.sin(heading) * rearAxle;
    pose.z += Math.cos(pose.heading) * rearAxle + Math.cos(middle) * metres - Math.cos(heading) * rearAxle;
    pose.heading = heading;
  }
  function follow(lane, pose) {
    const at = placeOn(lane, pose.along);
    pose.along += clamp((pose.x - at.x) * Math.sin(at.heading) + (pose.z - at.z) * Math.cos(at.heading), -3, 3);
  }
  // Where a car will drive, as poses LOOK metres apart. The first is where it is now.
  function lookAhead(car, aside, far) {
    const pose = { x: car.x, z: car.z, heading: car.heading, along: car.along };
    const poses = [{ ...pose }];
    const most = sharpest(car);
    for (let ahead = LOOK; ahead <= far; ahead += LOOK) {
      roll(pose, car.rearAxle, clamp(bendFor(car.lane, pose, aside).bend, -most, most), LOOK);
      follow(car.lane, pose);
      poses.push({ ...pose });
    }
    return poses;
  }
  const wide = (car, pose, more) => ({ x: pose.x, z: pose.z, heading: pose.heading, halfWidth: car.halfWidth + more, halfLength: car.halfLength });
  const leavesRoad = (car, pose, by) => corners({ ...pose, halfWidth: car.halfWidth, halfLength: car.halfLength }).some(([x, z]) => town.distance(x, z) > by);
  // Metres to the first thing in the way, and that thing.
  function wayAlong(car, poses, others) {
    for (let i = 1; i < poses.length; i++) {
      const body = wide(car, poses[i], tuning.room);
      const thing = others.find((other) => overlap(body, other));
      if (thing) return { gap: (i - 1) * LOOK, thing };
    }
    return { gap: Infinity };
  }
  // Where the ways of two cars meet first, in metres for each.
  function meeting(a, b) {
    const near = a.halfWidth + b.halfWidth + tuning.room;
    const [ends, others] = [Math.min(a.path.length, a.clearTo / LOOK + 1), Math.min(b.path.length, b.clearTo / LOOK + 1)];
    for (let i = 0; i < ends; i++) {
      for (let j = 0; j < others; j++) if (Math.hypot(a.path[i].x - b.path[j].x, a.path[i].z - b.path[j].z) < near) return [i * LOOK, j * LOOK];
    }
    return undefined;
  }
  // Whoever is there first goes first, and it stays that way until they are past each other.
  function giveWay(car) {
    let gap = Infinity;
    let first;
    for (const other of cars) {
      if (other === car || other.x === undefined || other.free || other.yieldsTo === car || Math.hypot(other.x - car.x, other.z - car.z) > WATCHED) continue;
      const met = meeting(car, other);
      if (!met) continue;
      const [mine, theirs] = met;
      // Already in the way of the other, or the other is seen as a thing in the way.
      if (mine < car.halfLength + 0.5 || theirs < 0.5) continue;
      const isLater = mine / Math.max(car.speed, 3) >= theirs / Math.max(other.speed, 3) || theirs < other.halfLength + 0.5;
      if ((isLater || car.yieldsTo === other) && mine - car.halfLength < gap) [gap, first] = [mine - car.halfLength, other];
    }
    car.yieldsTo = first;
    return gap;
  }

  // Whether a car can drive around what stands in its way, `aside` metres beside its lane.
  function isClear(car, aside, others) {
    const poses = lookAhead(car, aside, tuning.passing.metres);
    if (wayAlong(car, poses, others).thing || poses.some((pose, i) => i && leavesRoad(car, pose, -0.1))) return false;
    // Nobody may come towards it meanwhile.
    return !cars.some((other) => other !== car && other.x !== undefined && other.speed > 0.5 && poses.some((pose, i) => i > 1 && other.path.some((at, j) => j && Math.hypot(at.x - pose.x, at.z - pose.z) < car.halfWidth + other.halfWidth + tuning.room)));
  }

  function keepOnRoad(car, pushed) {
    for (const [x, z] of corners(car)) {
      const out = town.distance(x, z);
      if (out <= 0) continue;
      const [dx, dz] = [town.distance(x + EDGE, z) - town.distance(x - EDGE, z), town.distance(x, z + EDGE) - town.distance(x, z - EDGE)];
      const length = Math.hypot(dx, dz) || 1;
      const [nx, nz] = [dx / length, dz / length];
      car.x -= nx * out;
      car.z -= nz * out;
      if (!pushed) continue;
      const into = Math.max(0, pushed.x * nx + pushed.z * nz);
      pushed.x -= nx * into;
      pushed.z -= nz * into;
      // A corner that catches the kerb turns the car.
      pushed.spin -= ((z - car.z) * nx - (x - car.x) * nz) * into * tuning.crash.spin;
    }
  }

  function drive(car, player, isGreen, dt) {
    const { braking, acceleration, hardestBraking, gap: least, steering, passing, astray, horn } = tuning;
    const { lane } = car;
    const others = [player, ...cars].filter((other) => other !== car && other.x !== undefined && Math.hypot(other.x - car.x, other.z - car.z) < WATCHED);
    const stopWithin = (metres) => Math.sqrt(2 * braking * Math.max(0, metres));
    const most = sharpest(car);
    const { bend, error, lateral } = bendFor(lane, car, car.aside, car.speed * steering.preview);
    car.isAstray = Math.abs(error) > 0.45 || Math.abs(lateral - car.aside) > 1.2;

    let wanted = Math.min(lane.speeds[Math.floor(car.along / STEP) % lane.speeds.length], mix(...tuning.speed, car.share));
    if (car.isAstray || car.aside) wanted = Math.min(wanted, astray.speed);
    let clearTo = Infinity;
    let isRed = false;
    for (const { stop, along } of lane.stops) {
      const ahead = (((along - car.along) % lane.length) + lane.length) % lane.length - car.halfLength - TO_LINE;
      // Too late to stop is late enough to go on.
      if (ahead < -0.5 || ahead > 45 || isGreen(stop) || car.speed ** 2 / (2 * hardestBraking) > ahead + 0.5) continue;
      isRed = true;
      clearTo = Math.min(clearTo, Math.max(0, ahead));
      wanted = Math.min(wanted, stopWithin(ahead));
    }
    const { gap, thing } = wayAlong(car, car.path, others);
    const stands = thing === player ? playerStoodFor > passing.after : Boolean(thing) && (thing.free || thing.isAstray || Boolean(thing.back)) && Math.abs(thing.speed) < 0.5;
    // Keeps enough room to drive around what will not move on.
    const room = thing === player || stands ? passing.room : least;
    wanted = Math.min(wanted, stopWithin(gap - room));
    clearTo = Math.min(clearTo, Math.max(0, gap - room));
    const yielding = giveWay(car);
    wanted = Math.min(wanted, stopWithin(yielding - least));
    clearTo = Math.min(clearTo, Math.max(0, yielding - least));
    car.clearTo = clearTo + car.halfLength;
    car.isQueueing = isRed || Boolean(thing?.isQueueing);
    if (wanted < 0.05) wanted = 0;

    car.stoodFor = Math.abs(car.speed) < 0.1 ? car.stoodFor + dt : 0;
    car.stuckFor = car.stoodFor && !car.isQueueing ? car.stuckFor + dt : 0;
    car.thinkIn -= dt;
    if (car.thinkIn <= 0) {
      car.thinkIn = 0.25;
      const isStuck = car.stuckFor > tuning.patience * (1 + car.share);
      if (thing && !car.isQueueing && (stands || isStuck) && gap < passing.room + 3) {
        for (let by = 0.5; by <= passing.farthest; by += 0.5) {
          const side = [by, -by].find((aside) => isClear(car, aside, others));
          if (side === undefined) continue;
          car.aside = side;
          break;
        }
      } else if (car.aside && isClear(car, 0, others)) car.aside = 0;
      // Backs off when the nose is at the kerb or at something else.
      if (!car.back && car.speed < 0.6) {
        const blocked = car.isAstray && car.path.slice(1, 4).some((pose) => leavesRoad(car, pose, 0.25));
        if (blocked || (isStuck && thing && gap < passing.room)) car.back = { metres: 0, wait: astray.pause };
      }
    }

    let turn = Math.atan((car.frontAxle - car.rearAxle) * clamp(bend, -most, most));
    if (car.back) {
      const { back } = car;
      const behind = { x: car.x, z: car.z, heading: car.heading };
      roll(behind, car.rearAxle, 0, -0.9);
      const isBlocked = others.some((other) => overlap(wide(car, behind, 0), other)) || leavesRoad(car, behind, 0.25);
      const isFree = back.metres > 1.5 && !lookAhead(car, car.aside, 6).some((pose, i) => i && (leavesRoad(car, pose, 0.1) || others.some((other) => overlap(wide(car, pose, 0.1), other))));
      if (isBlocked || isFree || back.metres > astray.back) back.isDone = true;
      // Turned the other way, backing up brings the nose around as well.
      if (!back.isDone) turn = car.isAstray ? -turn : 0;
      wanted = back.isDone ? 0 : -astray.backSpeed;
      if (back.isDone && Math.abs(car.speed) < 0.05 && (back.wait -= dt) < 0) [car.back, car.stuckFor, car.thinkIn] = [undefined, 0, 1];
    }
    // The hands need time, and the wheel comes to rest softly.
    const quickest = ((steering.degreesPerSecond * Math.PI) / 180) * dt;
    if (Math.abs(car.speed) > 0.05 || Math.abs(wanted) > 0.05) car.steer += clamp((turn - car.steer) * (1 - Math.exp(-steering.softness * dt)), -quickest, quickest);
    if (!car.back) wanted = Math.min(wanted, Math.max(1.5, Math.sqrt((tuning.turnGrip * 1.4 * (car.frontAxle - car.rearAxle)) / Math.max(1e-3, Math.abs(Math.tan(car.steer))))));

    const before = car.speed;
    const slows = Math.abs(wanted) < Math.abs(car.speed) || wanted * car.speed < 0;
    const change = (slows ? hardestBraking : acceleration) * dt;
    car.speed = clamp(wanted, car.speed - change, car.speed + change);
    car.braking = Math.abs(car.speed) < Math.abs(before) - 0.3 * dt || (Math.abs(car.speed) < 0.1 && !car.back);
    car.hornIn = Math.max(0, car.hornIn - dt);
    car.behindFor = thing === player && gap < room + 2 && car.speed < 2 && !isRed ? car.behindFor + dt : 0;
    if (car.behindFor > horn.after && !car.hornIn) honk(car);
    const metres = car.speed * dt;
    roll(car, car.rearAxle, Math.tan(car.steer) / (car.frontAxle - car.rearAxle), metres);
    follow(lane, car);
    car.along = ((car.along % lane.length) + lane.length) % lane.length;
    car.metres += metres;
    if (car.isAstray || car.aside || car.back) keepOnRoad(car);
  }
  function honk(car) {
    car.hornIn = tuning.horn.every;
    car.honks = true;
  }

  // A car that was hit slides on its braked tyres until it stands. The driver takes a breath
  // and drives back to the lane.
  function slide(car, dt) {
    const { free } = car;
    const { friction, sideFriction, spinFade } = tuning.crash;
    const [sin, cos] = [Math.sin(car.heading), Math.cos(car.heading)];
    const less = (speed, by) => Math.sign(speed) * Math.max(0, Math.abs(speed) - by * dt);
    // Tyres hold more against going sideways than against rolling.
    const ahead = less(free.x * sin + free.z * cos, friction);
    const aside = less(free.x * cos - free.z * sin, sideFriction);
    [free.x, free.z] = [ahead * sin + aside * cos, ahead * cos - aside * sin];
    free.spin = less(free.spin * Math.exp(-spinFade * dt), 0.3);
    car.x += free.x * dt;
    car.z += free.z * dt;
    car.heading += free.spin * dt;
    car.metres += ahead * dt;
    car.speed = ahead;
    keepOnRoad(car, free);
    car.braking = true;
    car.path = [];
    if (Math.hypot(free.x, free.z) > 0.1 || Math.abs(free.spin) > 0.05) return;
    car.speed = 0;
    free.rest -= dt;
    car.hornIn = Math.max(0, car.hornIn - dt);
    if (free.isAngry && !car.hornIn) {
      free.isAngry = false;
      honk(car);
    }
    if (free.rest > 0) return;
    let nearest = Infinity;
    let along = 0;
    car.lane.places.forEach(({ x, z, heading }, i) => {
      const away = Math.hypot(x - car.x, z - car.z) + (1 - Math.cos(heading - car.heading)) * 2;
      if (away < nearest) [nearest, along] = [away, i * STEP];
    });
    Object.assign(car, calm(), { along });
  }
  const loosen = (car) => {
    car.free ??= { x: Math.sin(car.heading) * car.speed, z: Math.cos(car.heading) * car.speed, spin: 0 };
    car.free.rest = mix(...tuning.crash.waitSeconds, random());
    return car.free;
  };

  // Two cars of the traffic that touch. Slowly they only push, faster they send each other off.
  function crash(a, b) {
    const hit = overlap(a, b);
    if (!hit) return;
    const { nx, nz, depth } = hit;
    a.x += (nx * depth) / 2;
    a.z += (nz * depth) / 2;
    b.x -= (nx * depth) / 2;
    b.z -= (nz * depth) / 2;
    const { bounce, gentle } = tuning.crash;
    const motion = (car) => car.free ?? { x: Math.sin(car.heading) * car.speed, z: Math.cos(car.heading) * car.speed, spin: 0 };
    const at = (car) => {
      const [x, z, { x: vx, z: vz, spin }] = [hit.x - car.x, hit.z - car.z, motion(car)];
      const lever = z * nx - x * nz;
      return { speed: (vx + spin * z) * nx + (vz - spin * x) * nz, lever, inertia: (car.halfWidth ** 2 + car.halfLength ** 2) / 3 };
    };
    const [one, two] = [at(a), at(b)];
    const into = two.speed - one.speed;
    if (into <= 0) return;
    if (into < gentle && !a.free && !b.free) {
      for (const car of [a, b]) car.speed *= 0.5;
      return;
    }
    const push = (into * (1 + bounce)) / (2 + one.lever ** 2 / one.inertia + two.lever ** 2 / two.inertia);
    for (const [car, { lever, inertia }, sign] of [[a, one, 1], [b, two, -1]]) {
      const free = loosen(car);
      free.x += nx * push * sign;
      free.z += nz * push * sign;
      free.spin += ((lever * push) / inertia) * sign;
    }
    hits.push({ x: hit.x, z: hit.z, nx, nz, speed: into });
  }
  let hits = [];

  return {
    cars,
    lanes,
    // The hits between cars since the last call, as { x, z, nx, nz, speed }.
    takeHits: () => hits.splice(0),
    // The next update places every car anew.
    clear: () => (isPlaced = false),
    // `player` is { x, z, heading, halfWidth, halfLength }. Cars farther away than `range`,
    // where nobody sees them, come back on the other side.
    update(player, range, isGreen, dt) {
      if (!isPlaced || Math.hypot(player.x - last.x, player.z - last.z) > JUMP) {
        for (const car of cars) car.x = undefined;
        most = wanted(player);
        for (const car of cars.slice(0, most)) appear(car, player, NEAREST, range);
        isPlaced = true;
        last = undefined;
      }
      playerStoodFor = last && Math.hypot(player.x - last.x, player.z - last.z) < 0.5 * dt ? playerStoodFor + dt : 0;
      last = { x: player.x, z: player.z };
      for (const car of cars) if (car.x !== undefined && !car.free) car.path = lookAhead(car, car.aside, Math.max(tuning.passing.room + 3, car.speed ** 2 / tuning.braking / 2 + 8) + car.halfLength);
      askIn -= dt;
      if (askIn <= 0) {
        askIn = 0.5;
        most = wanted(player);
        const waiting = cars.filter((car) => car.x === undefined);
        if (waiting.length && cars.length - waiting.length < most) appear(waiting[Math.floor(random() * waiting.length)], player, range, range + 15);
      }
      for (const car of cars) {
        if (car.x === undefined) continue;
        if (car.free) slide(car, dt);
        else drive(car, player, isGreen, dt);
        if (Math.hypot(car.x - player.x, car.z - player.z) > range + 20) car.x = undefined;
      }
      cars.forEach((a, i) => a.x !== undefined && cars.slice(i + 1).forEach((b) => b.x !== undefined && crash(a, b)));
    },
    // Lets the car of the player hit the others. Returns the speed of the hardest hit, and its
    // place and way out like keepInTown does.
    meet(player, size) {
      let impact = 0;
      let contact;
      if (!isPlaced) return { impact, contact };
      const { share, bounce, spin } = tuning.crash;
      for (const car of cars) {
        if (car.x === undefined) continue;
        const hit = overlap({ x: player.x, z: player.z, heading: player.heading, ...size }, car);
        if (!hit) continue;
        const { nx, nz, depth } = hit;
        const free = loosen(car);
        const into = -((player.speed * Math.sin(player.travel) - free.x) * nx + (player.speed * Math.cos(player.travel) - free.z) * nz);
        contact = { x: hit.x, z: hit.z, nx, nz };
        player.x += nx * depth * share;
        player.z += nz * depth * share;
        car.x -= nx * depth * (1 - share);
        car.z -= nz * depth * (1 - share);
        if (into <= 0) continue;
        const push = into * (1 + bounce);
        shove(player, nx, nz, push * share);
        impact = Math.max(impact, push * share);
        free.x -= nx * push * (1 - share);
        free.z -= nz * push * (1 - share);
        free.spin += ((hit.z - car.z) * -nx - (hit.x - car.x) * -nz) * push * (1 - share) * spin;
        if (into > tuning.crash.gentle) free.isAngry = true;
      }
      return { impact, contact };
    },
  };
}

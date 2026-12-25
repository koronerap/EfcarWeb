// How things lie on the roof of a car: where the mattress goes, how it bends, what rests
// on what and where the ropes run. The numbers are in load.json. In the load, z points
// ahead, x to the left and y up.
import { radians } from '../game/math.js';

const STEP = 0.05; // Metres between two looks at the roof.
const EDGE_STEP = 0.02;

const range = (from, to, step) => Array.from({ length: Math.round((to - from) / step) + 1 }, (_, i) => from + ((to - from) * i) / Math.round((to - from) / step));

// The middle of the load on the car, along its length.
function middle(top, { ahead, crown, mattress }, halfLength) {
  const heights = range(-halfLength, halfLength, STEP).map((z) => ({ z, y: top(0, z) })).filter(({ y }) => y > -Infinity);
  const highest = Math.max(...heights.map(({ y }) => y));
  const roof = heights.filter(({ y }) => y >= highest - crown);
  const [back, front] = [roof[0].z, roof.at(-1).z];
  // On a long roof it lies in the middle, on a short one it hangs over the rear window.
  return front - back > mattress.length ? (front + back) / 2 : front + ahead - mattress.length / 2;
}

// `top` tells how high the car is at a place, `spot` is what load.json says about the car.
export function shapeLoad(top, settings, { halfLength }, spot = {}) {
  const { mattress, sag, things } = settings;
  const turn = radians(spot.turn ?? 0);
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  const z0 = spot.z ?? middle(top, settings, halfLength);
  const carAt = (x, z) => [x * cos + z * sin, z0 - x * sin + z * cos];
  const roofAt = (x, z) => spot.y ?? top(...carAt(x, z));

  const wide = range(-0.4, 0.4, 0.1).map((share) => share * mattress.width);
  const looks = range(-mattress.length / 2, mattress.length / 2, STEP).map((z) => ({ z, y: Math.max(...wide.map((x) => roofAt(x, z))) }));
  // It touches the roof where it is high and sags a little beyond.
  const under = (z) => Math.max(...looks.map((look) => look.y - sag * (z - look.z) ** 2));
  const slopeAt = (z) => (under(z + 0.02) - under(z - 0.02)) / 0.04;

  // A stiff thing from z - half to z + half stands on its two ends, or on the hump between.
  // One that is a `bridge` touches nothing between its ends.
  function rest(z, half, over, bridge) {
    const [low, high] = [under(z - half), under(z + half)];
    const slope = (high - low) / (2 * half);
    const hump = bridge ? 0 : Math.max(...range(-half, half, half / 4).map((d) => under(z + d) - (low + high) / 2 - slope * d));
    return { y: (low + high) / 2 + hump + over, slope };
  }

  // Where a thing is while `left` are the things still there.
  function place(name, left) {
    const { at, half, lift, bridge, on = {} } = things[name];
    const { y, slope } = rest(at[1], half, left.includes('mattress') ? mattress.height : 0, bridge);
    const holder = Object.keys(on).find((other) => left.includes(other));
    return { x: at[0], y: y + (holder ? on[holder] : 0), z: at[1], lift, lean: -Math.atan(slope), slope };
  }

  // The last place of the car on the way out where a rope can go around.
  function edge(z, side) {
    if (spot.edge) return [side * spot.edge[0], spot.edge[1]];
    const start = roofAt(0, z);
    let found = [0, start];
    for (let x = EDGE_STEP; x < halfLength; x += EDGE_STEP) {
      const y = roofAt(side * x, z);
      if (y < start - settings.rope.drop) break;
      found = [side * x, y];
    }
    return found;
  }

  // A rope across the load, pulled tight over everything it has to hold.
  function rope(z, left) {
    const { radius } = settings.rope;
    const [first, last] = [edge(z, -1), edge(z, 1)];
    const points = [];
    if (left.includes('mattress')) for (const side of [-1, 1]) for (const y of [0.02, mattress.height]) points.push([side * (mattress.width / 2), under(z) + y + (y > 0.02 ? radius : 0)]);
    for (const name of left) {
      const { at, half, outline } = things[name] ?? {};
      if (!outline || Math.abs(z - at[1]) > half) continue;
      const { y, slope } = place(name, left);
      for (const [px, py] of outline) points.push([px, y + slope * (z - at[1]) + py + radius]);
    }
    points.push([first[0], first[1] + radius], [last[0], last[1] + radius]);
    points.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const line = [];
    for (const point of points) {
      while (line.length > 1) {
        const [a, b] = line.slice(-2);
        if ((b[0] - a[0]) * (point[1] - a[1]) - (b[1] - a[1]) * (point[0] - a[0]) < 0) break;
        line.pop();
      }
      line.push(point);
    }
    // Its ends go down the side and into the gap of the door.
    const end = ([x, y], side) => [[x + side * 0.012, y - 0.045], [x - side * 0.035, y - 0.075]];
    return [...end(first, -1).reverse(), ...line, ...end(last, 1)];
  }

  return { z0, turn, under, slopeAt, place, rope };
}

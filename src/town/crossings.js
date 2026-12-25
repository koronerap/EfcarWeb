// Where streets leave or meet another one: the zebra crossings, the lines cars stop at
// and the traffic lights beside them all come from here.
import { clamp } from '../game/math.js';

const TO_LINE = 0.9; // Metres from the end of the free road to the stop line.

// Places along a road. `lateral` and `ahead` are metres from there.
export function placesOn({ samples, step }) {
  return {
    at(along) {
      const place = clamp(along / step, 0, samples.length - 1.001);
      const [a, b] = [samples[Math.floor(place)], samples[Math.floor(place) + 1]];
      const t = place - Math.floor(place);
      return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, heading: Math.atan2(b.x - a.x, b.z - a.z) };
    },
    side: ({ x, z, heading }, lateral, ahead = 0) => [x + Math.cos(heading) * lateral + Math.sin(heading) * ahead, z - Math.sin(heading) * lateral + Math.cos(heading) * ahead],
  };
}

// For every road: which of its metres are free of other roads, and where it crosses.
// `leaving` is true where the other road is behind, in the direction of the samples.
export function findCrossings(town, { paint: { crossing } }) {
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
  return town.roads.map((road) => {
    const { at } = placesOn(road);
    const free = [];
    for (let along = 0; along < road.length; along += 1) {
      const { x, z } = at(along);
      free.push(!meets(road, x, z) && !(road.closed && inLot(x, z, 9)));
    }
    const places = [];
    if (!road.closed) for (let along = 1; along < road.length - 1; along++) if (free[along] !== free[along - 1]) places.push({ along, leaving: free[along], stop: along + (free[along] ? TO_LINE : -TO_LINE) });
    return { road, free, places };
  });
}

// The stop lines: the middle of the road there, and which way the waiting driver looks.
export const findStops = (crossings) =>
  crossings.flatMap(({ road, places }) =>
    places.map(({ stop, leaving }) => {
      const { x, z, heading } = placesOn(road).at(stop);
      return { road: road.name, width: road.width, x, z, heading: leaving ? heading + Math.PI : heading };
    }),
  );

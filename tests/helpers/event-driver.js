// Lets the self-driving car take a drift event in the town, without a window.
import { readFile } from 'node:fs/promises';
import { autopilot } from '../../src/game/autopilot.js';
import { createCarState, updateCar } from '../../src/game/driving.js';
import { createRun, updateRun } from '../../src/game/run.js';
import { locate, pointAt } from '../../src/game/track.js';
import { tuneDriving } from '../../src/game/vehicle-tuning.js';
import { closeRoads, createRoute } from '../../src/town/events.js';
import { settle, standOn } from '../../src/game/footing.js';
import { createTown, keepInTown } from '../../src/town/roads.js';

const read = async (file) => JSON.parse(await readFile(new URL(`../../src/data/${file}.json`, import.meta.url), 'utf8'));
const [driving, events, map, scoring, showcase, vehicles, load] = await Promise.all(['driving', 'events', 'map', 'scoring', 'showcase', 'vehicles', 'load'].map(read));
const dt = 1 / 60;
export const town = createTown(map);
standOn(town.terrain);
export { driving, events, map, scoring };

// `outward` metres off the middle towards the outside of the bends. `change`
// alters what the driver does, `watch` sees every step and `vehicle` is the one driven.
export function driveEvent(name, { outward = 0, change = (input) => input, watch = () => {}, seconds = 150, vehicle = 'coupe' } = {}) {
  const { body } = vehicles[vehicle];
  const tuned = tuneDriving(driving, vehicles[vehicle].driving);
  const route = createRoute(town, events.list[name], events.road);
  const closed = closeRoads(town, route, events.barrier);
  const start = pointAt(route, route.start);
  const car = Object.assign(createCarState(), { x: start.x, z: start.z, heading: start.heading, travel: start.heading, nitro: tuned.nitro.startAmount });
  const run = createRun(events.list[name].load && load.order);
  let place = locate(route, car.x, car.z);
  let widest = 0;
  for (let time = 0; time < seconds && !run.finished; time += dt) {
    const before = { x: car.x, z: car.z };
    const side = Math.sign(pointAt(route, place.along + 20).curvature);
    settle(car, body, dt); // Slopes count as they do in the game.
    updateCar(car, change(autopilot(car, route, { ...place, lateral: place.lateral + side * outward }, tuned, showcase.driver)), tuned, dt);
    const { impact, gap } = keepInTown(car, before, closed.town, tuned.wall, body);
    place = { ...locate(route, car.x, car.z, place), gap };
    widest = Math.max(widest, Math.abs(place.lateral) - route.width / 2);
    updateRun(run, { scoreRate: car.scoreRate, along: place.along, impact, gap }, { chainStartsBy: route.start + events.chainStartsBy, finish: route.finish, hit: load.hit }, scoring, dt);
    watch({ car, track: route, place, run }, dt);
  }
  return { run, route, closed, widest };
}

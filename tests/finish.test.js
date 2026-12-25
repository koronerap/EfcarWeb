import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createCarState, updateCar } from '../src/game/driving.js';
import { rollOut } from '../src/game/autopilot.js';
import { settle } from '../src/game/footing.js';
import { locate, pointAt } from '../src/game/track.js';
import { closeRoads, createRoute } from '../src/town/events.js';
import { keepInTown } from '../src/town/roads.js';
import { driving, events, town } from './helpers/event-driver.js';

const read = async (file) => JSON.parse(await readFile(new URL(`../src/data/${file}.json`, import.meta.url), 'utf8'));
const [finish, showcase, vehicles] = await Promise.all(['finish', 'showcase', 'vehicles'].map(read));
const { body } = vehicles.coupe;
const dt = 1 / 60;

test('the car stops by itself after every finish, straight or sliding', (t) => {
  for (const [name, event] of Object.entries(events.list)) {
    const route = createRoute(town, event, events.road);
    const closed = closeRoads(town, route, events.barrier).town;
    // Nobody arrives faster than the bend at the finish allows.
    const bend = Math.max(...[0, 10, 20].map((metres) => Math.abs(pointAt(route, route.finish + metres).curvature)));
    const fastest = Math.sqrt(driving.drift.corneringForce / Math.max(bend, 0.001));
    for (const [wanted, slide] of [[12, 0], [28, 0], [40, 0], [24, 0.6], [24, -0.6]]) {
      const speed = Math.min(wanted, fastest);
      const start = pointAt(route, route.finish);
      const car = Object.assign(createCarState(), { x: start.x, z: start.z, heading: start.heading + slide, travel: start.heading, speed, looseness: slide ? 1 : 0 });
      let place = locate(route, car.x, car.z, { along: route.finish });
      const stopAt = route.finish + finish.roll.metres;
      let [seconds, hardest] = [0, 0];
      for (; seconds < 12 && car.speed > 0.5; seconds += dt) {
        const before = { x: car.x, z: car.z };
        updateCar(car, rollOut(car, route, place, driving, { driver: showcase.driver, metres: stopAt - place.along, slowest: finish.roll.slowestBrake }), driving, dt);
        hardest = Math.max(hardest, keepInTown(car, before, closed, driving.wall, body, driving.wall.straightenInEvents).impact);
        place = locate(route, car.x, car.z, place);
        settle(car, body, dt);
      }
      const run = `${name} at ${speed.toFixed(0)} m/s, slide ${slide}: ${seconds.toFixed(1)} s, hit ${hardest.toFixed(1)}`;
      t.diagnostic(run);
      assert.ok(car.speed <= 0.5, run);
      assert.ok(hardest < 6, run);
    }
  }
});

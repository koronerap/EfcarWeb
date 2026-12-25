import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { autopilot } from '../src/game/autopilot.js';
import { createCarState, updateCar } from '../src/game/driving.js';
import { settle } from '../src/game/footing.js';
import { locate, pointAt } from '../src/game/track.js';
import { createRoute } from '../src/town/events.js';
import { keepInTown } from '../src/town/roads.js';
import { driving, events, town } from './helpers/event-driver.js';

const read = async (file) => JSON.parse(await readFile(new URL(`../src/data/${file}.json`, import.meta.url), 'utf8'));
const [showcase, vehicles] = await Promise.all(['showcase', 'vehicles'].map(read));
const { body } = vehicles.coupe;
const dt = 1 / 60;

for (const [name, roads] of Object.entries(showcase.routes)) {
  test(`the car behind the menu drifts along ${name} without a hit`, (t) => {
    const route = createRoute(town, { route: roads }, events.road);
    const start = pointAt(route, route.start);
    const car = Object.assign(createCarState(), { x: start.x, z: start.z, heading: start.heading, travel: start.heading, speed: showcase.startSpeed });
    let place = locate(route, car.x, car.z);
    let [seconds, drifting, hardest, widest] = [0, 0, 0, 0];
    for (; seconds < 90 && place.along < route.finish; seconds += dt) {
      const before = { x: car.x, z: car.z };
      updateCar(car, autopilot(car, route, place, driving, showcase.driver), driving, dt);
      const { impact } = keepInTown(car, before, town, driving.wall, body, driving.wall.straightenInTown);
      place = locate(route, car.x, car.z, place);
      settle(car, body, dt);
      hardest = Math.max(hardest, impact);
      widest = Math.max(widest, Math.abs(place.lateral));
      if (car.scoreRate > 0) drifting += dt;
    }
    t.diagnostic(`${seconds.toFixed(0)} s, ${Math.round((drifting / seconds) * 100)} % drifting`);
    assert.ok(place.along >= route.finish, 'reaches the end');
    assert.ok(hardest < 2, `hit a wall with ${hardest.toFixed(1)} m/s`);
    assert.ok(widest < route.width / 2, 'stays on the road');
    assert.ok(drifting > seconds * 0.4);
  });
}

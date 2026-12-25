import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createBodyMotion } from '../src/game/body-motion.js';
import { createCarState, updateCar } from '../src/game/driving.js';
import { tuneDriving } from '../src/game/vehicle-tuning.js';

const [vehicles, driving, car, garage] = await Promise.all(['vehicles', 'driving', 'car', 'garage'].map(async (name) => JSON.parse(await readFile(new URL(`../src/data/${name}.json`, import.meta.url), 'utf8'))));
const idle = { throttle: 0, brake: 0, steer: 0, handbrake: false, nitro: false };
const SHAKE = 0.02; // Metres that rough asphalt and hopping tyres may add.

// Speeds up, throws the car into a drift to the left, holds it and brakes.
function drift(name, height, dt = 1 / 60) {
  const vehicle = { body: vehicles[name].body, driving: tuneDriving(driving, vehicles[name].driving) };
  const state = createCarState();
  const motion = createBodyMotion();
  const poses = [];
  for (const [seconds, input] of [[3, { throttle: 1 }], [0.5, { throttle: 1, steer: 1, handbrake: true }], [3, { throttle: 1, steer: 0.4 }], [2, { brake: 1 }]]) {
    for (let time = 0; time < seconds - dt / 2; time += dt) {
      updateCar(state, { ...idle, ...input }, vehicle.driving, dt);
      const pose = motion.update(state, car, vehicle, { slide: 0, height }, dt);
      poses.push({ ...pose, holding: input.steer === 0.4 });
    }
  }
  return { poses, body: vehicle.body };
}

test('the car leans out of a drift to the left', () => {
  const held = drift('coupe', 0).poses.filter(({ holding }) => holding).slice(60);
  const roll = held.reduce((sum, pose) => sum + pose.roll, 0) / held.length;
  assert.ok(roll > 0.01, `roll ${roll}`); // The left side is up, the right one down.
});

for (const name of Object.keys(vehicles)) {
  test(`${name}: no side of the car rises or sinks further than its springs move`, () => {
    for (const height of [garage.stance.height.min, 0, garage.stance.height.max]) {
      const { poses, body } = drift(name, height);
      const room = Math.max(0.012, car.suspension.travel + height) + SHAKE;
      for (const { roll, pitch, lift } of poses) {
        const most = Math.abs(Math.sin(roll)) * body.frontWheelX + Math.abs(Math.sin(pitch)) * body.frontAxle + Math.abs(lift);
        assert.ok(most <= room, `${(most * 100).toFixed(1)} cm of ${(room * 100).toFixed(1)} at height ${height}`);
      }
    }
  });
}

test('the lean is the same at any frame rate', () => {
  const lean = (dt) => Math.max(...drift('coupe', 0, dt).poses.map(({ roll }) => roll));
  const [slow, fast] = [lean(1 / 30), lean(1 / 144)];
  assert.ok(Math.abs(slow - fast) < 0.25 * fast, `${slow} and ${fast}`);
});

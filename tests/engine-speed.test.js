import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { engineRpm } from '../src/audio/engine-speed.js';
import { createCarState, updateCar } from '../src/game/driving.js';

const read = async (file) => JSON.parse(await readFile(new URL(`../src/data/${file}.json`, import.meta.url), 'utf8'));
const [driving, sounds] = await Promise.all([read('driving'), read('sounds')]);

test('revs climb through every gear and drop at each shift', () => {
  const car = createCarState();
  const rpmNow = () => engineRpm(car, 1, driving.engine, sounds.engine);
  assert.equal(rpmNow(), sounds.engine.idleRpm);
  let shifts = 0;
  for (let i = 0; i < 60 * 12; i++) {
    const [gear, before] = [car.gear, rpmNow()];
    updateCar(car, { throttle: 1, brake: 0, steer: 0, handbrake: false, nitro: false }, driving, 1 / 60);
    if (car.gear > gear) {
      shifts++;
      assert.ok(rpmNow() < before - 800, `shift ${shifts}: ${before} to ${rpmNow()}`);
    }
    assert.ok(rpmNow() <= sounds.engine.redlineRpm * 1.08);
  }
  assert.equal(shifts, driving.engine.shiftSpeeds.length);
});

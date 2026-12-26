import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createDriftFollower } from '../src/audio/drift-follower.js';
import { createCarState, updateCar } from '../src/game/driving.js';

const read = async (file) => JSON.parse(await readFile(new URL(`../src/data/${file}.json`, import.meta.url), 'utf8'));
const [driving, audio] = await Promise.all([read('driving'), read('audio')]);
const dt = 1 / 60;

function session() {
  const car = createCarState();
  const follow = createDriftFollower();
  return (seconds, input) => {
    const levels = [];
    for (let i = 0; i < Math.round(seconds / dt); i++) {
      updateCar(car, { throttle: 0, brake: 0, steer: 0, handbrake: false, ...input }, driving, dt);
      levels.push(follow(car.scoreRate, audio.response, dt));
    }
    return levels;
  };
}

test('the level eases in and out without sudden turns', () => {
  const follow = createDriftFollower();
  const levels = [0, ...Array.from({ length: 240 }, (_, i) => follow(i < 90 ? 1 : 0, audio.response, dt))];
  const slopes = levels.slice(1).map((level, i) => (level - levels[i]) / dt);
  const sharpest = Math.max(...slopes.slice(1).map((slope, i) => Math.abs(slope - slopes[i])));
  assert.ok(sharpest < 1.8, `sharpest ${sharpest}`); // A straight ramp of this length jumps by 2.6.
});

test('music slows right after the handbrake and recovers with the car', (t) => {
  const drive = session();
  drive(3, { throttle: 1 });
  const start = [...drive(0.4, { throttle: 1, steer: 1, handbrake: true }), ...drive(1.6, { throttle: 1, steer: 0.6 })];
  const full = (start.findIndex((level) => level > 0.95) + 1) * dt;
  const first = (start.findIndex((level) => level > 0) + 1) * dt;
  t.diagnostic(`starts after ${first.toFixed(2)} s, full after ${full.toFixed(2)} s`);
  assert.ok(first > 0 && first < 0.3);
  assert.ok(full > 0 && full < 0.9);

  const flick = Math.min(...drive(1.2, { throttle: 1, steer: -1 }));
  t.diagnostic(`lowest level while changing sides ${flick.toFixed(2)}`);
  assert.ok(flick > 0.5);

  // The level only comes close to zero within fallSeconds, so it gets twice that to end.
  const { holdSeconds, fallSeconds } = audio.response;
  const end = drive(2 + holdSeconds + fallSeconds * 2, {});
  t.diagnostic(`clean ${((end.findIndex((level) => level === 0) + 1) * dt).toFixed(2)} s after letting go`);
  assert.equal(end.at(-1), 0);
});

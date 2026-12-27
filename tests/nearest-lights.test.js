import test from 'node:test';
import assert from 'node:assert/strict';
import { nearestLights } from '../src/town/nearest-lights.js';

const row = Array.from({ length: 20 }, (_, i) => ({ x: i * 10, z: 0 }));

test('the nearest lights come first and never more than asked for', () => {
  const near = nearestLights(row, { x: 52, z: 0 }, 4, 100);
  assert.deepEqual(near.map(({ light }) => light.x), [50, 60, 40, 70]);
});

test('no light appears or leaves at once while driving past', () => {
  let before = new Map();
  for (let x = 0; x < 190; x += 0.1) {
    const now = new Map(nearestLights(row, { x, z: 3 }, 4, 45).map(({ light, share }) => [light, share]));
    if (x > 0) for (const light of row) assert.ok(Math.abs((now.get(light) ?? 0) - (before.get(light) ?? 0)) < 0.05);
    before = now;
  }
});

test('nothing shines from beyond the reach', () => {
  assert.equal(nearestLights(row, { x: -60, z: 0 }, 4, 50).length, 0);
});

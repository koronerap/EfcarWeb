import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { shapeLoad } from '../src/story/load-shape.js';

const read = async (file) => JSON.parse(await readFile(new URL(`../src/data/${file}.json`, import.meta.url), 'utf8'));
const [settings, vehicles] = await Promise.all(['load', 'vehicles'].map(read));
const { mattress, order } = settings;
// A roof between two places, with a bonnet and a boot that lie lower.
const car = (back, front, high = 1.3) => (x, z) => (Math.abs(x) > 0.7 || Math.abs(z) > 2 ? -Infinity : z > front ? high - (z - front) * 0.7 : z < back ? Math.max(0.9, high - (back - z) * 0.5) : high - x * x * 0.1);
const body = { halfLength: 2 };

test('the mattress keeps off the windscreen and hangs over the rear window', () => {
  const { z0 } = shapeLoad(car(-0.6, 0.2), settings, body);
  assert.ok(z0 + mattress.length / 2 < 0.4, `${z0}`);
});

test('on a long roof it lies in the middle', () => {
  assert.ok(Math.abs(shapeLoad(car(-1.6, 0.4), settings, body).z0 + 0.6) < 0.1);
});

test('the mattress bends with the roof but never goes into it', () => {
  const top = car(-0.6, 0.2);
  const { under, z0 } = shapeLoad(top, settings, body);
  for (let z = -mattress.length / 2; z <= mattress.length / 2; z += 0.05) assert.ok(under(z) > top(0, z0 + z) - 0.02, `${z}`);
  assert.ok(under(0.4) - under(-mattress.length / 2) > 0.05);
});

test('what is left comes down when the thing under it is gone', () => {
  const { place } = shapeLoad(car(-1.6, 0.4), settings, body);
  const left = [...order];
  let height = place('plant', left).y;
  for (const name of order) {
    left.shift();
    const next = place('plant', left).y;
    assert.ok(next <= height + 1e-9, name);
    height = next;
  }
  assert.ok(Math.abs(height - 1.3) < 0.02, `${height}`); // On the bare roof.
});

test('a rope goes over everything and ends at both sides of the car', () => {
  const { rope } = shapeLoad(car(-1.6, 0.4), settings, body);
  for (const z of settings.ropes) {
    const line = rope(z, order);
    assert.ok(line[0][0] < -0.6 && line.at(-1)[0] > 0.6);
    assert.ok(Math.max(...line.map(([, y]) => y)) > 1.3 + mattress.height + 0.6);
    assert.ok(Math.max(...rope(z, ['mattress']).map(([, y]) => y)) < 1.3 + mattress.height + 0.1);
  }
});

test('every car of the game and every thing has what the load needs', () => {
  for (const name of Object.keys(settings.spots)) assert.ok(vehicles[name], name);
  for (const name of order) assert.ok(name === 'mattress' || settings.things[name], name);
});

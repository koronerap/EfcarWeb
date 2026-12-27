import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { tintOf } from '../src/picture/tone.js';
import { createRegions, mainRegion } from '../src/town/regions.js';

const read = async (file) => JSON.parse(await readFile(new URL(`../src/data/${file}.json`, import.meta.url), 'utf8'));
const line = (region, x) => ({ region, samples: Array.from({ length: 50 }, (_, i) => ({ x, z: i * 2 })) });

test('regions mix around their border and are pure elsewhere', () => {
  const at = createRegions([line('left', 0), line('right', 100)]);
  assert.deepEqual(at(0, 40, 60), { left: 1, right: 0 });
  assert.deepEqual(at(50, 40, 60), { left: 0.5, right: 0.5 });
  const { left, right } = at(40, 40, 60);
  assert.ok(left > right && right > 0 && Math.abs(left + right - 1) < 1e-9);
  assert.equal(mainRegion(at(60, 40, 0)), 'right');
});

test('every region of the map has a look, and a tint does not change the brightness', async () => {
  const [map, { looks }] = await Promise.all(['map', 'regions'].map(read));
  assert.deepEqual(Object.keys(looks).sort(), Object.keys(map.regions).sort());
  for (const { shadows, lights } of Object.values(looks)) {
    for (const [r, g, b] of [shadows, lights].map((color) => tintOf([1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16) / 255)))) assert.ok(Math.abs(r * 0.2126 + g * 0.7152 + b * 0.0722 - 1) < 1e-9);
  }
});

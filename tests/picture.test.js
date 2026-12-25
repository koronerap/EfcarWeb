import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { filmCurve, lightFor } from '../src/picture/tone.js';

const read = async (file) => JSON.parse(await readFile(new URL(`../src/data/${file}.json`, import.meta.url), 'utf8'));
const [atmosphere, graphics, world] = await Promise.all(['atmosphere', 'graphics', 'world'].map(read));
const linear = (hex) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));

test('sky and fog keep the colours of the data after the film curve', () => {
  for (const { zenith, horizon } of [world.sky, atmosphere.storm]) {
    for (const color of [zenith, horizon].map(linear)) {
      const { exposure } = world.light;
      const light = lightFor(color, exposure);
      assert.ok(light.every((value) => value >= 0 && Number.isFinite(value)));
      filmCurve(light, exposure).forEach((value, i) => assert.ok(Math.abs(value - color[i]) < 0.002, `${value} instead of ${color[i]}`));
    }
  }
});

test('every quality level knows every setting', () => {
  const [first, ...others] = Object.values(graphics).map((level) => Object.entries(level).map(([key, value]) => `${key}: ${typeof value}`));
  for (const level of others) assert.deepEqual(level, first);
});

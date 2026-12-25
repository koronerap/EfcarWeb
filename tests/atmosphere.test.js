import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createWeather, updateWeather } from '../src/game/atmosphere.js';

const tuning = JSON.parse(await readFile(new URL('../src/data/atmosphere.json', import.meta.url), 'utf8'));
const run = (weather, mood, seconds) => {
  for (let i = 0; i < seconds * 60; i++) updateWeather(weather, mood, tuning, 1 / 60);
};

test('fog comes before rain, and the ground dries after the rain stops', () => {
  const weather = createWeather();
  run(weather, tuning.rain.startsAt, 1);
  assert.ok(weather.storm > 0);
  assert.equal(weather.rain, 0);
  run(weather, 1, tuning.wet.soakSeconds + 0.5);
  assert.deepEqual(weather, { storm: 1, rain: 1, wet: 1 });
  run(weather, 0, 1);
  assert.equal(weather.rain, 0);
  assert.ok(weather.wet > 0.5);
  run(weather, 0, tuning.wet.drySeconds);
  assert.equal(weather.wet, 0);
});

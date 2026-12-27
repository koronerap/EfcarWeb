import assert from 'node:assert/strict';
import test from 'node:test';
import { CLOSEST, lampFalloff, tableOf } from '../src/town/light-map.js';

test('a lamp is brightest right below and ends at its radius', () => {
  assert.equal(lampFalloff(0, 15, 7), 1);
  assert.equal(lampFalloff(15, 15, 7), 0);
  assert.equal(lampFalloff(40, 15, 7), 0);
  for (let metres = 1; metres <= 15; metres++) assert.ok(lampFalloff(metres, 15, 7) < lampFalloff(metres - 1, 15, 7));
});

test('every square of the table knows the lamps that reach it, the closest first', () => {
  const lamp = (x, z, radius = 10) => ({ x, y: 7, z, radius, rgb: [1, 1, 1], reach: 7 });
  const lights = [lamp(60, 60), lamp(4, 4), lamp(12, 4), ...Array.from({ length: 6 }, (_, i) => lamp(30 + i * 0.1, 30))];
  const { table, across, down } = tableOf(lights, { x0: 0, z0: 0, width: 80, height: 80 });
  const at = (x, z) => Array.from({ length: CLOSEST }, (_, n) => table.slice(((Math.floor(z / 8) * across + Math.floor(x / 8)) * CLOSEST + n) * 8).slice(0, 4)).filter((place) => place[3] > 0);
  assert.equal(table.length, across * down * CLOSEST * 8);
  assert.deepEqual(at(1, 1).map(([x]) => x), [4, 12]);
  assert.equal(at(30, 30).length, CLOSEST);
  assert.equal(at(45, 5).length, 0);
});

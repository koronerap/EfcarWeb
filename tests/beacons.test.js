// The red lamps on the radio mast.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { beaconAt } from '../src/town/beacons.js';

const read = async (file) => readFile(new URL(`../src/${file}`, import.meta.url));
const map = JSON.parse(await read('data/map.json'));

test('a beacon is dark, lights up and goes out again in every turn', () => {
  const { seconds, litShare } = map.beacons;
  const turn = Array.from({ length: 200 }, (_, i) => beaconAt((i / 200) * seconds, map.beacons));
  assert.equal(turn[0], 0);
  assert.ok(turn.every((value) => value >= 0 && value <= 1));
  assert.ok(turn[Math.round((litShare / 2) * 200)] > 0.95);
  assert.ok(turn.slice(Math.ceil(litShare * 200)).every((value) => value === 0));
  assert.equal(beaconAt(seconds * 3.2, map.beacons).toFixed(6), beaconAt(seconds * 0.2, map.beacons).toFixed(6));
});

test('beacons and chimneys belong to models that stand on the hill', async () => {
  const glb = await read('assets/sets/hill.glb');
  const names = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString()).meshes.map(({ name }) => name);
  for (const spots of [map.beacons.at, map.chimneys.at]) {
    for (const [name, points] of Object.entries(spots)) {
      assert.ok(names.includes(name), name);
      for (const point of points) assert.equal(point.split(' ').filter((value) => Number.isFinite(Number(value))).length, 3, point);
    }
  }
});

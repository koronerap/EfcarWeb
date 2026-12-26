import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createGuide } from '../src/town/guide.js';
import { createTown } from '../src/town/roads.js';

const read = async (file) => JSON.parse(await readFile(new URL(`../src/data/${file}.json`, import.meta.url), 'utf8'));
const [map, shops, missions] = await Promise.all(['map', 'shops', 'missions'].map(read));
const town = createTown(map);
const find = createGuide(town);
const length = (way) => way.slice(1).reduce((sum, [x, z], i) => sum + Math.hypot(x - way[i][0], z - way[i][1]), 0);

test('the way to every place stays on the road', (t) => {
  const places = [...Object.values(shops.places), ...Object.values(missions.goals)].map(({ at }) => at.split(' ').map(Number));
  for (const [x, z] of places) {
    const way = find(town.spawn, { x, z });
    assert.ok(way.every(([px, pz]) => town.distance(px, pz) < 0), `${x} ${z}`);
    assert.ok(way.slice(1, -1).every(([px, pz], i) => Math.hypot(px - way[i][0], pz - way[i][1]) < 22), 'no jumps');
    // The last bit may cross a yard, as long as nothing stands in between.
    const [[ax, az], [bx, bz]] = way.slice(-2);
    for (let part = 0; part <= 1; part += 0.02) assert.ok(town.distance(ax + (bx - ax) * part, az + (bz - az) * part) < -1, `${x} ${z} across the yard`);
  }
  for (const { name, samples } of town.roads) {
    const way = find(town.spawn, samples[Math.floor(samples.length / 2)]);
    assert.ok(way.every(([px, pz]) => town.distance(px, pz) < 0), name);
    assert.ok(way.slice(1).every(([px, pz], i) => Math.hypot(px - way[i][0], pz - way[i][1]) < 22), name);
  }
  const hospital = length(find(town.spawn, { x: -60, z: 233 }));
  t.diagnostic(`${hospital.toFixed(0)} m from the first spot to the hospital`);
  assert.ok(hospital > 190 && hospital < 400, 'through the side streets, not around the ring');
});

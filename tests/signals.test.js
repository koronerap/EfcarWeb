// The traffic lights: every one has its stop line, and crossing cars never get green together.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { findCrossings, findStops } from '../src/town/crossings.js';
import { createTown } from '../src/town/roads.js';
import { LAMPS, lampsOn, planStops, stopOf } from '../src/town/signals.js';

const read = async (file) => JSON.parse(await readFile(new URL(`../src/data/${file}.json`, import.meta.url), 'utf8'));
const [map, timing] = await Promise.all([read('map'), read('signals')]);
const planned = planStops(findStops(findCrossings(createTown(map), map)));
const lights = [];
for (const region of Object.keys(map.regions)) {
  const glb = await readFile(new URL(`../src/assets/sets/${region}.glb`, import.meta.url));
  const { nodes, meshes } = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString());
  for (const { mesh, translation: [x, , z] = [0, 0, 0], rotation: [, turn, , w] = [0, 0, 0, 1] } of nodes) {
    if (['trafficLight', 'trafficMast'].includes(meshes[mesh]?.name)) lights.push({ region, x, z, heading: 2 * Math.atan2(turn, w) });
  }
}

test('every traffic light stands at a stop line of its own', () => {
  const taken = lights.map((light) => stopOf(light, planned));
  taken.forEach((stop, i) => assert.ok(stop, `${lights[i].region} ${lights[i].x.toFixed()} ${lights[i].z.toFixed()}`));
  assert.equal(new Set(taken).size, lights.length);
  const centre = planned.filter(({ road }) => map.roads[road].region === 'centre');
  for (const stop of centre) assert.ok(taken.includes(stop), `no light at ${stop.road} ${stop.x.toFixed()} ${stop.z.toFixed()}`);
});

test('streets that cross never have green together', () => {
  const { greenSeconds, yellowSeconds, clearSeconds, readySeconds } = timing;
  assert.ok(readySeconds <= clearSeconds);
  const cycle = 2 * (greenSeconds + yellowSeconds + clearSeconds);
  let crossings = 0;
  planned.forEach((a, i) => planned.slice(i + 1).forEach((b) => {
    if (a.junction !== b.junction || a.turn === b.turn) return;
    crossings++;
    for (let time = 0; time < cycle; time += 0.1) {
      const [one, other] = [lampsOn(time, a, timing), lampsOn(time, b, timing)];
      assert.ok(one === LAMPS.RED || other === LAMPS.RED || (one | other) === (LAMPS.RED | LAMPS.YELLOW), `${a.road} and ${b.road}`);
    }
  }));
  assert.ok(crossings > 10, `${crossings}`);
});

test('a light goes from green over yellow and red to red with yellow', () => {
  const seen = [];
  const cycle = 2 * (timing.greenSeconds + timing.yellowSeconds + timing.clearSeconds);
  for (let time = 0.05; time < cycle; time += 0.1) {
    const lamps = lampsOn(time, { turn: 0, offset: 0 }, timing);
    if (seen.at(-1) !== lamps) seen.push(lamps);
  }
  assert.deepEqual(seen, [LAMPS.GREEN, LAMPS.YELLOW, LAMPS.RED, LAMPS.RED + LAMPS.YELLOW]);
});

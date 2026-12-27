import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createCarState, updateCar } from '../src/game/driving.js';
import { createTown, keepInTown } from '../src/town/roads.js';

const file = (path) => new URL(`../src/${path}`, import.meta.url);
const json = async (path) => JSON.parse(await readFile(file(path), 'utf8'));
const map = await json('data/map.json');
const street = await json('data/street.json');
const driving = await json('data/driving.json');
const { wall } = driving;
const { body } = (await json('data/vehicles.json')).coupe;
const regions = {};
for (const name of Object.keys(map.regions)) {
  const glb = await readFile(file(`assets/sets/${name}.glb`));
  regions[name] = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString());
}
const town = createTown(map);
const models = Object.values(regions).flatMap(({ nodes, meshes }) => nodes.filter((node) => node.mesh !== undefined).map(({ mesh, translation: [x, y, z] = [0, 0, 0], rotation: [, turn, , turnW] = [0, 0, 0, 1] }) => ({ name: meshes[mesh].name, x, y, z, heading: 2 * Math.atan2(turn, turnW) })));

// Washing hangs across the street, so only its two posts stand somewhere.
const { meshes, accessors } = regions.oldTown;
const washing = meshes.find(({ name }) => name === 'washingLine');
const post = Math.max(...washing.primitives.map(({ attributes }) => accessors[attributes.POSITION].max[0]));
const feet = ({ name, x, z, heading }) => (name === 'washingLine' ? [-post, post].map((side) => ({ name, x: x + Math.cos(heading) * side, z: z - Math.sin(heading) * side })) : [{ name, x, z }]);

// The corners of the kerb by place, since the town has thousands.
const CELL = 8;
const corners = new Map();
for (const [x, z] of town.edge.flat()) {
  const key = `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`;
  corners.set(key, [...(corners.get(key) ?? []), [x, z]]);
}
const cornersNear = (x, z) => [-1, 0, 1].flatMap((i) => [-1, 0, 1].flatMap((k) => corners.get(`${Math.floor(x / CELL) + i},${Math.floor(z / CELL) + k}`) ?? []));

test('all roads and lots are one connected surface', () => {
  const outer = town.edge.filter((loop) => loop.reduce((sum, [x, z], i) => sum + x * loop[(i + 1) % loop.length][1] - loop[(i + 1) % loop.length][0] * z, 0) > 0);
  assert.equal(outer.length, 1);
  for (const [x, z] of Object.values(town.lots)) assert.ok(town.distance(x, z) < 0);
  assert.ok(town.distance(town.spawn.x, town.spawn.z) < -3);
  for (const [name, { region }] of Object.entries(map.roads)) assert.ok(map.regions[region], name);
});

test('the pavement stays on land', () => {
  for (const [x, z] of town.pavement.flat()) {
    for (const [sx, sz] of town.shore) assert.ok(Math.hypot(x - sx, z - sz) > 2, `${x.toFixed()} ${z.toFixed()}`);
  }
});

test('a car never leaves the roads, however it hits the wall', () => {
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  let hits = 0;
  for (let run = 0; run < 3 * town.roads.length; run++) {
    const { samples } = town.roads[run % town.roads.length];
    const start = samples[Math.floor(random() * samples.length)];
    const heading = random() * Math.PI * 2;
    const car = { x: start.x, z: start.z, heading, travel: heading, speed: 20 + random() * 50 };
    for (let step = 0; step < 240; step++) {
      const from = { x: car.x, z: car.z };
      car.heading += (random() - 0.5) * 0.2;
      car.speed = Math.max(car.speed, 25);
      car.x += Math.sin(car.travel) * car.speed / 60;
      car.z += Math.cos(car.travel) * car.speed / 60;
      const { impact, contact } = keepInTown(car, from, town, wall, body);
      if (impact > 0) {
        hits++;
        // Sparks fly from here, so it has to be on the car and at the kerb.
        assert.ok(Math.hypot(contact.x - car.x, contact.z - car.z) < Math.hypot(body.halfLength, body.halfWidth) + 1.5);
        assert.ok(Math.abs(town.distance(contact.x, contact.z)) < 1.5);
      }
      assert.ok(town.distance(car.x, car.z) < 0.2, `run ${run} step ${step}: ${car.x.toFixed(1)} ${car.z.toFixed(1)}`);
    }
  }
  assert.ok(hits > 100);
});

test('nothing pushes a car that touches no wall', () => {
  const reach = Math.hypot(body.halfLength, body.halfWidth) + 0.05;
  let spots = 0;
  for (const road of town.roads) {
    for (const { x: sx, z: sz, heading: way } of road.samples) {
      for (const lateral of [-3, 0, 3]) {
        const [x, z] = [sx + Math.cos(way) * lateral, sz - Math.sin(way) * lateral];
        const free = cornersNear(x, z).every(([ax, az]) => Math.hypot(x - ax, z - az) > reach + map.shape.step / 2);
        if (!free) continue;
        spots++;
        for (const heading of [0, 1, 2, 3]) {
          const car = { x, z, heading, travel: heading, speed: 20 };
          const { impact } = keepInTown(car, { x, z }, town, wall, body);
          assert.deepEqual([car.x, car.z, car.heading, impact], [x, z, heading, 0], `${x.toFixed()} ${z.toFixed()}`);
        }
      }
    }
  }
  assert.ok(spots > 2000);
});

test('outside of events a wall does not turn the car', () => {
  const road = town.roads.find(({ name }) => name === 'ring');
  let hits = 0;
  for (let n = 20; n < road.samples.length - 20; n += 37) {
    for (const turn of [0.3, 0.8, 1.5, -0.6, -1.2]) {
      for (const looseness of [0, 1]) {
        const { x, z, heading } = road.samples[n];
        const car = { ...createCarState(), x, z, heading: heading + turn, travel: heading + turn, speed: 25, looseness };
        const step = (input) => {
          const from = { x: car.x, z: car.z };
          updateCar(car, { throttle: 0, brake: 0, steer: 0, handbrake: false, ...input }, driving, 1 / 60);
          const nose = car.heading;
          const { impact } = keepInTown(car, from, town, wall, body, false);
          assert.equal(car.heading, nose);
          assert.ok(town.distance(car.x, car.z) < 0.2);
          return impact;
        };
        let hit = false;
        for (let i = 0; i < 180; i++) hit = step({ throttle: 1 }) > wall.endsDriftFrom || hit;
        if (!hit) continue;
        hits++;
        assert.ok(Math.abs(Math.atan2(Math.sin(car.heading - heading - turn), Math.cos(car.heading - heading - turn))) < 0.02, `turned at ${x.toFixed()} ${z.toFixed()}`);
        // It may still be rolling, brake and come back past the same spot.
        const stuck = { x: car.x, z: car.z };
        let farthest = 0;
        for (let i = 0; i < 90; i++) {
          step({ brake: 1 });
          farthest = Math.max(farthest, Math.hypot(car.x - stuck.x, car.z - stuck.z));
        }
        assert.ok(farthest > 1.5, `cannot reverse at ${x.toFixed()} ${z.toFixed()}`);
      }
    }
  }
  assert.ok(hits > 100);
});

// The placement is edited by hand in Blender.
test('nothing stands on the road', () => {
  assert.ok(models.length > 1000);
  for (const { name, x, z } of models.flatMap(feet)) {
    if (town.distance(x, z) > 4) continue; // Metres to the kerb, or a little less near a corner.
    let onRoad = false;
    let gap = Infinity;
    for (const loop of town.edge) {
      loop.forEach(([ax, az], i) => {
        const [bx, bz] = loop[(i + 1) % loop.length];
        if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) onRoad = !onRoad;
        const [dx, dz] = [bx - ax, bz - az];
        const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
        gap = Math.min(gap, Math.hypot(x - ax - dx * t, z - az - dz * t));
      });
    }
    assert.ok(!onRoad && gap > 0.5, `${name} at ${x.toFixed(1)} ${z.toFixed(1)}`);
  }
});

test('every part of the town has a color, and every light its model', () => {
  for (const { materials } of Object.values(regions)) for (const { name } of materials) assert.ok(map.colors[name], name);
  const names = new Set([...models.map(({ name }) => name), ...Object.keys(map.landmarks), ...Object.keys(street.signs)]);
  for (const name of Object.keys(map.lights)) assert.ok(names.has(name), name);
  for (const part of [...Object.keys(map.glow), ...map.tinted, ...map.windows]) assert.ok(map.colors[part], part);
});

// Files of other regions only hold a tiny mesh for the models they share.
test('the coast has every model the other regions borrow', () => {
  const { coast, ...others } = regions;
  const full = new Set(coast.meshes.map(({ name }) => name));
  for (const [region, { meshes, accessors }] of Object.entries(others)) {
    for (const { name, primitives } of meshes) {
      const corners = primitives.reduce((sum, { attributes }) => sum + accessors[attributes.POSITION].count, 0);
      assert.ok(corners > 3 || full.has(name), `${name} in ${region}`);
      assert.ok(corners <= 3 || !full.has(name), `${name} is in two files`);
    }
  }
});

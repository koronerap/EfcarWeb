// The hills of the town: steep enough to feel, even enough to drive.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { ground, settle, standOn } from '../src/game/footing.js';
import { createTown, smoothLine } from '../src/town/roads.js';
import { createSurfaces } from '../src/town/surfaces.js';

const map = JSON.parse(await readFile(new URL('../src/data/map.json', import.meta.url), 'utf8'));
const town = createTown(map);
const { terrain } = town;

test('every road can be driven and is level from side to side', () => {
  for (const { name, samples, width } of town.roads) {
    for (let i = 4; i < samples.length; i++) {
      const [a, b] = [samples[i - 4], samples[i]];
      const slope = (terrain.height(b.x, b.z) - terrain.height(a.x, a.z)) / Math.hypot(b.x - a.x, b.z - a.z);
      assert.ok(Math.abs(slope) < 0.24, `${name} climbs ${(slope * 100).toFixed()}% at ${b.x.toFixed()} ${b.z.toFixed()}`);
      const [aside, ahead] = [(Math.cos(b.heading) * width) / 2, (-Math.sin(b.heading) * width) / 2];
      const lean = (terrain.height(b.x + aside, b.z + ahead) - terrain.height(b.x - aside, b.z - ahead)) / width;
      assert.ok(Math.abs(lean) < 0.13, `${name} leans ${(lean * 100).toFixed()}% at ${b.x.toFixed()} ${b.z.toFixed()}`);
    }
  }
});

test('the coast stays at the sea and the canyon rises far above it', () => {
  for (const [x, z] of town.shore) assert.ok(terrain.height(x, z) < 0.6, `${x.toFixed()} ${z.toFixed()}`);
  const heights = town.roads.filter(({ canyon }) => canyon).flatMap(({ samples }) => samples.map(({ x, z }) => terrain.height(x, z)));
  assert.ok(Math.max(...heights) - Math.min(...heights) > 80);
});

test('all layers of the ground lie on the terrain, so none cuts through another', () => {
  const { asphalt, paint, pavement } = createSurfaces(town, map);
  for (const [layer, above] of [[asphalt, 0], [paint, 0.004], [pavement, 0.12]]) {
    const { array } = layer.attributes.position;
    const { array: corners } = layer.index;
    for (let i = 0; i < corners.length; i += 3) {
      const [a, b, c] = [0, 1, 2].map((n) => corners[i + n] * 3);
      const [x, y, z] = [0, 1, 2].map((axis) => (array[a + axis] + array[b + axis] + array[c + axis]) / 3);
      const upright = Math.abs((array[b + 2] - array[a + 2]) * (array[c] - array[a]) - (array[b] - array[a]) * (array[c + 2] - array[a + 2])) < 1e-3;
      if (!upright) assert.ok(Math.abs(y - above - terrain.height(x, z)) < 0.001, `${x} ${z}`);
    }
  }
});

test('no grass comes through the floor of an open hall', async () => {
  const glb = await readFile(new URL('../src/assets/sets/coast.glb', import.meta.url));
  const { nodes, meshes, accessors } = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString());
  for (const name of Object.keys(map.terrain.halls)) {
    if (!['gallery', 'workshop'].includes(name)) continue; // The others stand in other regions, see below.
    const { translation: [x, y, z], mesh } = nodes.find((node) => node.name === name);
    // The base is the first thing of a hall. Both halls look straight at the coast road.
    const { min, max } = accessors[meshes[mesh].primitives[0].attributes.POSITION];
    const floor = y + terrain.height(x, z - max[2]) + max[1];
    for (let aside = min[0]; aside <= max[0]; aside += 0.5) {
      for (let ahead = min[2]; ahead <= max[2]; ahead += 0.5) {
        const land = terrain.height(x + aside, z + ahead) + 0.1;
        assert.ok(floor - land > 0.05, `${name}: ${(floor - land).toFixed(2)} m at ${aside} ${ahead}`);
      }
    }
  }
});

test('the car stands on its wheels on a slope', () => {
  standOn({ height: (x, z) => 0.1 * z + 0.05 * x, normal: () => [0, 1, 0] });
  const body = { frontAxle: 1.3, rearAxle: -1.25, frontWheelX: 0.75 };
  const car = { x: 10, z: 20, heading: 0, pitch: 0, roll: 0 };
  settle(car, body);
  assert.ok(Math.abs(car.y - 2.5) < 1e-9 && Math.abs(Math.tan(car.pitch) - 0.1) < 1e-9 && Math.abs(Math.tan(car.roll) - 0.05) < 1e-9);
  settle(Object.assign(car, { heading: Math.PI }), body);
  assert.ok(Math.abs(Math.tan(car.pitch) + 0.1) < 1e-9 && Math.abs(Math.tan(car.roll) + 0.05) < 1e-9);
  standOn();
  assert.equal(ground.height(5, 5), 0);
});

const RAISED = 0.42; // `raised` in industry_kit.py
const TERRACE = 0.345; // `TERRACE` in hill_kit.py
for (const [region, count, FLOORS] of [
  ['industry', 7, { garageRow: RAISED, tyreShop: RAISED, scrapyard: RAISED, repairShop: RAISED, oilShop: 0.24 }],
  ['hill', 10, { teaHouse: TERRACE, lookout: TERRACE, grillHouse: TERRACE, fuelStation: 0.24, roadSpring: 0.23, weddingHall: 0.24, villaPool: 0.24, villaTerrace: 0.24, villaSale: 0.24, viewTerrace: 0.44 }],
]) test(`no ground comes through the open floors of the ${region}`, async () => {
  const glb = await readFile(new URL(`../src/assets/sets/${region}.glb`, import.meta.url));
  const { nodes, meshes, accessors } = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString());
  let floors = 0;
  for (const { mesh, translation: [x, y, z] = [], rotation: [, turn, , turnW] = [0, 0, 0, 1] } of nodes.filter((node) => node.mesh !== undefined)) {
    const { name, primitives } = meshes[mesh];
    if (!(name in FLOORS)) continue;
    floors++;
    const boxes = primitives.map(({ attributes }) => accessors[attributes.POSITION]);
    const [min, max] = [[0, 1, 2].map((k) => Math.min(...boxes.map((box) => box.min[k]))), [0, 1, 2].map((k) => Math.max(...boxes.map((box) => box.max[k])))];
    const heading = 2 * Math.atan2(turn, turnW);
    const at = (aside, ahead) => terrain.height(x + Math.cos(heading) * aside + Math.sin(heading) * ahead, z - Math.sin(heading) * aside + Math.cos(heading) * ahead);
    const floor = y + at((min[0] + max[0]) / 2, max[2]) + FLOORS[name];
    // The slope in front of the floor may meet the ground.
    for (let aside = min[0]; aside <= max[0]; aside += 0.5) for (let ahead = min[2]; ahead <= max[2] - 1.8; ahead += 0.5) assert.ok(floor - at(aside, ahead) - 0.1 > 0.03, `${name} at ${x.toFixed()} ${z.toFixed()}`);
  }
  assert.ok(floors >= count);
});

test('the old railway ends where its wagons stand', async () => {
  const glb = await readFile(new URL('../src/assets/sets/industry.glb', import.meta.url));
  const { nodes, meshes } = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString());
  const wagons = nodes.filter(({ mesh }) => mesh !== undefined && ['openWagon', 'boxWagon', 'bufferStop'].includes(meshes[mesh].name));
  const line = smoothLine(map.railway.points.map((text) => text.split(' ').map(Number)), false, 0.5);
  assert.equal(wagons.length, 4);
  for (const { translation: [x, , z] } of wagons) {
    assert.ok(town.distance(x, z) > map.shape.pavement, 'a wagon stands on the road');
    assert.ok(Math.min(...line.map(([lx, lz]) => Math.hypot(lx - x, lz - z))) < 0.5, 'a wagon stands beside the rails');
  }
});

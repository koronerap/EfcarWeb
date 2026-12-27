// What street.json puts into the town is typed by hand, so it is checked against the rest.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { createTown } from '../src/town/roads.js';
import { createWalkers, distanceTo, findStrips, outlineOf, planWays } from '../src/town/walkers.js';

const read = (path) => readFile(new URL(`../src/${path}`, import.meta.url));
const json = async (path) => JSON.parse(await read(path));
const gltf = async (path) => ((glb) => JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12))))(await read(path));
const [street, map, vehicles, characters, coast, models] = await Promise.all([json('data/street.json'), json('data/map.json'), json('data/vehicles.json'), json('data/characters.json'), gltf('assets/sets/coast.glb'), gltf('assets/sets/street.glb')]);
const regions = [coast, ...(await Promise.all(Object.keys(map.regions).slice(1).map((name) => gltf(`assets/sets/${name}.glb`))))];
const placed = regions.flatMap(({ nodes, meshes }) => nodes.filter(({ mesh, translation }) => translation && meshes[mesh]).map(({ mesh, translation: [x, , z], rotation = [0, 0, 0, 1] }) => ({ name: meshes[mesh].name, x, z, heading: 2 * Math.atan2(rotation[1], rotation[3]) })));
const town = createTown(map);

const spot = (text) => {
  const [x, y, z, degrees] = text.split(' #')[0].split(' ').map(Number);
  assert.ok([x, y, z, degrees].every(Number.isFinite), text);
  return { text, x, z, turn: (degrees * Math.PI) / 180 };
};
const cars = Object.entries(street.cars).flatMap(([name, at]) => at.map((text) => ({ name, ...spot(text), ...vehicles[name].body })));
const people = Object.entries(street.people.at).flatMap(([name, at]) => at.map((text) => ({ name, ...spot(text) })));

// Metres from a point to the outline of a car from above, below zero inside of it.
function gapTo({ x, z, turn, halfWidth, halfLength }, px, pz) {
  const [dx, dz] = [px - x, pz - z];
  const aside = Math.abs(dx * Math.cos(turn) - dz * Math.sin(turn)) - halfWidth;
  const ahead = Math.abs(dx * Math.sin(turn) + dz * Math.cos(turn)) - halfLength;
  return Math.hypot(Math.max(aside, 0), Math.max(ahead, 0)) + Math.min(0, Math.max(aside, ahead));
}
const outline = ({ x, z, turn, halfWidth, halfLength }) =>
  [-1, 0, 1].flatMap((u) => [-1, -0.5, 0, 0.5, 1].map((v) => [x + u * halfWidth * Math.cos(turn) + v * halfLength * Math.sin(turn), z - u * halfWidth * Math.sin(turn) + v * halfLength * Math.cos(turn)]));

test('every name in the street is known', () => {
  const names = models.nodes.map(({ name }) => name);
  for (const name of Object.keys(street.signs)) assert.ok(names.includes(name), name);
  for (const { name } of models.materials) assert.ok(map.colors[name], name);
  const { at, groups, faces } = street.people;
  for (const name of Object.keys(at)) assert.ok(groups[name], name);
  for (const [who, expression] of Object.entries(faces)) assert.ok(characters.cast[who] && characters.expressions[expression], who);
  for (const { who, poses } of Object.values(groups)) assert.ok(faces[who] && poses.every((pose) => characters.poses[pose]), who);
});

test('parked cars and people leave the road free', () => {
  assert.ok(cars.length && people.length);
  for (const car of cars) for (const [x, z] of outline(car)) assert.ok(town.distance(x, z) > 0.1, `${car.name} ${car.text}`);
  for (const { name, text, x, z } of people) assert.ok(town.distance(x, z) > 0.5, `${name} ${text}`);
});

test('nothing stands inside a parked car', () => {
  const radius = { lamp: 0.25, treeA: 0.35, treeB: 0.35, bin: 0.35, planter: 0.5, bench: 0.4, powerBox: 0.3, trafficLight: 0.2 };
  const things = placed.filter(({ name }) => radius[name]);
  for (const car of cars) {
    for (const { name, x, z } of things) assert.ok(gapTo(car, x, z) > radius[name], `${car.name} ${car.text} and a ${name}`);
    for (const { name, x, z } of people) assert.ok(gapTo(car, x, z) > 0.4, `${car.name} ${car.text} and ${name}`);
    for (const other of cars) if (other !== car) for (const [x, z] of outline(other)) assert.ok(gapTo(car, x, z) > 0.4, `${car.name} ${car.text} and ${other.name} ${other.text}`);
  }
});

test('people walk on the pavement and around what stands there', () => {
  const { walkers } = street.people;
  const things = placed.filter(({ name }) => walkers.stepAround[name]).map((thing) => ({ name: thing.name, ...outlineOf(walkers.stepAround[thing.name], thing) }));
  things.push(...cars.map(({ x, z, turn, halfWidth, halfLength }) => ({ x, z, heading: turn, halfWidth, halfLength })), ...people.map(({ x, z }) => ({ x, z, radius: 0.3 })));
  const strips = findStrips(town, walkers);
  assert.ok(strips.length >= 2);
  let seed = 5;
  const ways = [...planWays(strips, things, walkers)];
  const crowd = createWalkers(ways, walkers, () => (seed = (seed * 16807) % 2147483647) / 2147483647);
  for (const { out, back } of ways) {
    for (const { x, z } of [...out.places, ...back.places]) {
      assert.ok(town.distance(x, z) > 0.8, `${x.toFixed(1)} ${z.toFixed(1)} is on the road`);
      for (const thing of things) if (Math.abs(thing.x - x) < 5 && Math.abs(thing.z - z) < 5) assert.ok(distanceTo(thing, x, z) > 0.15, `${x.toFixed(1)} ${z.toFixed(1)} is in the ${thing.name ?? 'thing'} at ${thing.x} ${thing.z}`);
    }
  }
  assert.ok(crowd.people.length > 200);
  const before = crowd.people.map(({ x, z }) => ({ x, z }));
  for (let time = 0; time < 200; time += 1 / 30) {
    const last = crowd.people.map(({ x, z }) => [x, z]);
    crowd.update(1 / 30);
    crowd.people.forEach(({ x, z }, i) => assert.ok(Math.hypot(x - last[i][0], z - last[i][1]) < 0.12, 'somebody jumped'));
  }
  crowd.people.forEach(({ x, z, metres }, i) => assert.ok(metres > 60 && (x !== before[i].x || z !== before[i].z)));
});

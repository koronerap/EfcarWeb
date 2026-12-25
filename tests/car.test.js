import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const file = (path) => readFile(new URL(path, import.meta.url));
const car = JSON.parse(await file('../src/data/car.json'));
const glb = await file('../src/assets/sets/car.glb');
const model = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString());

test('every chosen part exists in the car model', () => {
  const names = model.nodes.map((node) => node.name);
  for (const [slot, variant] of Object.entries(car.parts)) if (variant !== 'none') assert.ok(names.includes(`${slot}_${variant}`), `${slot}_${variant}`);
});

test('every material of the car has a colour', () => {
  for (const { name } of model.materials) assert.ok(car.colors[name], name);
});

test('every exhaust has a place for its flames', () => {
  const exhausts = model.nodes.filter((node) => node.name.startsWith('exhaust_'));
  assert.ok(exhausts.length > 0);
  for (const { name, children = [] } of exhausts) assert.ok(children.some((child) => model.nodes[child].name.startsWith('flame')), name);
});

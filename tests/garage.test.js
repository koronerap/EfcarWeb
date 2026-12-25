import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import en from '../src/locales/en.js';
import tr from '../src/locales/tr.js';
import { createGarage } from '../src/garage/store.js';

const file = (path) => readFile(new URL(path, import.meta.url));
const settings = JSON.parse(await file('../src/data/garage.json'));
const car = JSON.parse(await file('../src/data/car.json'));
const vehicles = JSON.parse(await file('../src/data/vehicles.json'));
const models = await Promise.all(
  Object.values(vehicles).map(async ({ model }) => {
    const glb = await file(`../src/assets/sets/${model}.glb`);
    return JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString());
  }),
);

function useStorage(garage) {
  const values = garage === undefined ? {} : { 'efcar.garage': JSON.stringify(garage) };
  globalThis.localStorage = { getItem: (key) => values[key] ?? null, setItem: (key, value) => (values[key] = value) };
}
const open = (max = 3) =>
  createGarage({
    max,
    choices: { coupe: { hood: ['stock', 'vented'] }, sedan: { hood: ['stock', 'scoop'] } },
    names: { finish: ['gloss', 'matte'], pattern: ['none', 'twin'] },
    ranges: { height: { min: -1, max: 1 } },
    mayMiss: ['neon'],
    cleanPlate: (text) => text.toUpperCase(),
    standard: () => ({ parts: { hood: 'stock' }, colors: { paint: '#ffffff', neon: 'none' }, stance: { height: 0 }, finish: 'gloss', pattern: 'none', plate: '' }),
  });

test('cars come back after a reload and copies are independent', () => {
  useStorage();
  const garage = open();
  assert.equal(garage.current, undefined);
  garage.create();
  garage.rename('  Night  ');
  garage.change({ parts: { hood: 'vented' }, colors: { paint: '#112233', neon: '#00ff00' }, finish: 'matte', pattern: 'twin', stance: { height: 0.5 }, plate: '34 ef' });
  garage.copy();
  garage.change({ ...garage.current, colors: { paint: '#445566' } });
  const again = open();
  assert.deepEqual(again.cars, garage.cars);
  assert.equal(again.selected, 1);
  assert.equal(again.cars[0].colors.paint, '#112233');
  assert.equal(again.cars[0].name, 'Night');
  assert.deepEqual([again.cars[0].plate, again.cars[0].pattern, again.cars[0].stance.height], ['34 EF', 'twin', 0.5]);
  assert.equal(again.cars[1].number, 2);
  assert.equal(again.cars[1].name, 'Night 2');
});

test('every car keeps its vehicle and the parts made for it', () => {
  useStorage({ cars: [{ number: 1, name: 'Old', parts: { hood: 'vented' } }] });
  const garage = open();
  assert.equal(garage.current.vehicle, 'coupe'); // Saved before there were other vehicles.
  assert.equal(garage.fresh('sedan').vehicle, 'sedan');
  garage.create('sedan');
  garage.change({ ...garage.current, parts: { hood: 'vented' } });
  assert.deepEqual([garage.current.vehicle, garage.current.parts.hood], ['sedan', 'stock']);
  garage.change({ ...garage.current, parts: { hood: 'scoop' } });
  garage.copy();
  assert.deepEqual(open().cars.map(({ vehicle, parts }) => [vehicle, parts.hood]), [['coupe', 'vented'], ['sedan', 'scoop'], ['sedan', 'scoop']]);
});

test('a camber from before the axles had their own goes to both', () => {
  useStorage({ cars: [{ stance: { camber: 3 } }, { stance: { frontCamber: 1, rearCamber: 4 } }] });
  const range = { min: 0, max: 8 };
  const garage = createGarage({
    max: 3,
    choices: { coupe: { hood: ['stock'] } },
    names: {},
    ranges: { frontCamber: range, rearCamber: range },
    cleanPlate: (text) => text,
    standard: () => ({ parts: {}, colors: {}, stance: { frontCamber: 0, rearCamber: 0 } }),
  });
  assert.deepEqual(garage.cars.map(({ stance }) => stance), [{ frontCamber: 3, rearCamber: 3 }, { frontCamber: 1, rearCamber: 4 }]);
});

test('a deleted car frees its number and leaves a car selected', () => {
  useStorage();
  const garage = open(2);
  garage.create();
  garage.create();
  assert.ok(garage.full);
  garage.select(0);
  garage.remove();
  assert.equal(garage.current.number, 2);
  garage.create();
  assert.equal(garage.current.number, 1);
});

test('damaged cars get standard parts instead of stopping the game', () => {
  useStorage({ cars: [null, 5, { name: 7, parts: { hood: 'gone', extra: 'x' }, colors: { paint: 'none', neon: 'none' }, finish: 'none', stance: { height: 40 } }], selected: 9 });
  const garage = open();
  assert.deepEqual(garage.cars, [{ number: 1, name: '', vehicle: 'coupe', parts: { hood: 'stock' }, colors: { paint: '#ffffff', neon: 'none' }, stance: { height: 1 }, finish: 'gloss', pattern: 'none', plate: '' }]);
  assert.equal(garage.selected, 0);
  useStorage('text');
  assert.equal(open().cars.length, 0);
});

test('every part and colour of the garage has a name, and every slot a view', () => {
  const capital = (name) => name[0].toUpperCase() + name.slice(1);
  const slots = Object.keys(car.parts);
  const keys = [...slots.map((slot) => `slot${capital(slot)}`), 'variantNone', 'colorFinish'];
  for (const name of Object.keys(vehicles)) keys.push(`vehicle${capital(name)}`);
  for (const { name } of models.flatMap(({ nodes }) => nodes)) if (slots.includes(name.split('_')[0])) keys.push(`variant${capital(name.split('_')[1])}`);
  for (const name of Object.keys(settings.colors)) {
    keys.push(`color${capital(name)}`);
    assert.ok(car.colors[name] ?? ['flame', 'smoke'].includes(name), name);
  }
  for (const name of Object.keys(settings.patterns)) keys.push(`pattern${capital(name)}`);
  for (const name of Object.keys(settings.stance)) keys.push(`stance${capital(name)}`);
  for (const name of Object.keys(settings.finishes)) keys.push(`finish${capital(name)}`);
  for (const key of keys) for (const texts of [en, tr]) assert.ok(texts[key], key);
  for (const slot of slots) assert.ok(settings.views[slot], slot);
});

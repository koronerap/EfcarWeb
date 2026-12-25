import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { lookPrice, partPrice, partsOwned, sellPrice } from '../src/garage/prices.js';
import { pointAt } from '../src/game/track.js';
import { createGarage } from '../src/garage/store.js';
import { createSaves } from '../src/story/saves.js';
import { createRoute } from '../src/town/events.js';
import en from '../src/locales/en.js';
import tr from '../src/locales/tr.js';
import { events, town } from './helpers/event-driver.js';

const read = async (file) => JSON.parse(await readFile(new URL(`../src/data/${file}.json`, import.meta.url), 'utf8'));
const [shops, car, garage, vehicles] = await Promise.all(['shops', 'car', 'garage', 'vehicles'].map(read));
const capital = (text) => text[0].toUpperCase() + text.slice(1);

test('everything on offer has a price and every shop its texts', () => {
  assert.deepEqual(Object.keys(shops.vehicles).sort(), Object.keys(vehicles).sort());
  assert.deepEqual(Object.keys(shops.parts).sort(), Object.keys(car.parts).sort());
  for (const name of [...Object.keys(garage.colors), 'finish', 'patternShape']) assert.ok(shops.looks[name] > 0, name);
  for (const name of Object.keys(shops.places)) {
    const keys = [`shop${capital(name)}`, ...Array.from({ length: shops.greetings }, (_, i) => `${name}Hello${i + 1}`)];
    for (const key of keys) for (const texts of [en, tr]) assert.ok(texts[key], key);
  }
});

test('shops stand on open ground, away from the events and each other', () => {
  const starts = Object.values(events.list).map((event) => createRoute(town, event, events.road)).map((route) => pointAt(route, route.start));
  for (const [name, { at, exit }] of Object.entries(shops.places)) {
    const [x, z] = at.split(' ').map(Number);
    const [outX, outZ] = exit.split(' ').map(Number);
    assert.ok(town.distance(x, z) < -3 && town.distance(outX, outZ) < -1.3, name);
    for (const start of starts) assert.ok(Math.hypot(start.x - x, start.z - z) > events.startNear * 2, name);
  }
});

test('a part is paid once for each car', () => {
  const mine = { parts: { hood: 'vented' } };
  assert.equal(partPrice(shops, mine, 'hood', 'vented'), 0);
  assert.equal(partPrice(shops, mine, 'hood', 'stock'), 0);
  assert.equal(partPrice(shops, mine, 'hood', 'scoop'), shops.parts.hood);
  const changed = { parts: { hood: 'scoop' }, bought: partsOwned(mine, 'hood', 'scoop') };
  assert.equal(partPrice(shops, changed, 'hood', 'vented'), 0);
  assert.equal(lookPrice(shops, 'neon', 'none', '#00ff00'), 0);
  assert.equal(lookPrice(shops, 'paint', '#111111', '#222222'), shops.looks.paint);
});

test('buying and selling never makes money', () => {
  const { vehicles: price, parts, sellShare } = shops;
  assert.equal(sellPrice(shops, { vehicle: 'coupe' }), Math.round(price.coupe * sellShare));
  // It came with the vented hood, so only the scoop counts. Taking a part off is free.
  let mine = { vehicle: 'coupe', parts: { hood: 'vented', spoiler: 'wing' } };
  const wear = (slot, variant) => (mine = { ...mine, bought: partsOwned(mine, slot, variant), parts: { ...mine.parts, [slot]: variant } });
  wear('hood', 'scoop');
  wear('spoiler', 'none');
  wear('hood', 'vented');
  assert.equal(sellPrice(shops, mine), Math.round((price.coupe + parts.hood) * sellShare));
  assert.ok(sellShare < 1);
});

test('the garage has room for every vehicle', () => assert.ok(garage.maxCars >= Object.keys(vehicles).length));

test('a saved game keeps its own cars and never spends more than it has', () => {
  const values = {};
  globalThis.localStorage = { getItem: (key) => values[key] ?? null, setItem: (key, value) => (values[key] = value) };
  const open = (saves) => createGarage({
    max: 3,
    choices: { coupe: { hood: ['stock', 'vented'] }, sedan: { hood: ['stock'] } },
    names: {},
    ranges: {},
    cleanPlate: (text) => text,
    standard: () => ({ parts: { hood: 'stock' }, colors: {}, stance: {}, plate: '' }),
    read: () => saves.slots[0].garage,
    save: (value) => saves.keepGarage(0, value),
  });
  const saves = createSaves(2, ['a']);
  saves.create(0);
  saves.earn(0, 100);
  assert.equal(saves.pay(0, 101), false);
  assert.equal(saves.pay(0, 40), true);
  assert.equal(saves.slots[0].money, 60);
  const cars = open(saves);
  assert.equal(cars.current, undefined);
  cars.create();
  cars.change({ ...cars.current, parts: { hood: 'vented' }, bought: ['hood vented'] });
  cars.create('sedan');
  const again = open(createSaves(2, ['a']));
  assert.deepEqual(again.cars, cars.cars);
  assert.equal(again.current.vehicle, 'sedan');
  assert.deepEqual(again.cars[0].bought, ['hood vented']);
  assert.equal(values['efcar.garage'], undefined);
  // Selling another car keeps the one the player drives.
  cars.create();
  cars.select(1);
  cars.remove(0);
  assert.equal(cars.current.vehicle, 'sedan');
  cars.remove(1);
  assert.deepEqual([cars.cars.length, cars.current.vehicle], [1, 'sedan']);
});

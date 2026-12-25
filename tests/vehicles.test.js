import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createCarState, driftAngle, updateCar } from '../src/game/driving.js';
import { tuneDriving, tuneEngine } from '../src/game/vehicle-tuning.js';

const file = (path) => readFile(new URL(path, import.meta.url));
const read = async (name) => JSON.parse(await file(`../src/data/${name}.json`));
const [vehicles, driving, sounds, car, garage] = await Promise.all(['vehicles', 'driving', 'sounds', 'car', 'garage'].map(read));
const idle = { throttle: 0, brake: 0, steer: 0, handbrake: false, nitro: false };
const degrees = (state) => (driftAngle(state) * 180) / Math.PI;

function drive(state, tuning, seconds, input) {
  for (let i = 0; i < seconds * 60; i++) updateCar(state, { ...idle, ...input }, tuning, 1 / 60);
}

test('the car of the story drives and sounds exactly as the shared settings say', () => {
  assert.deepEqual(tuneDriving(driving, vehicles.coupe.driving), driving);
  assert.deepEqual(tuneEngine(sounds.engine, vehicles.coupe.sound), { ...sounds.engine, cylinders: 6 });
});

for (const [name, { driving: factors }] of Object.entries(vehicles)) {
  test(`${name}: the handbrake starts a drift that scores and throttle holds it`, () => {
    const tuning = tuneDriving(driving, factors);
    const state = createCarState();
    drive(state, tuning, 3, { throttle: 1 });
    drive(state, tuning, 0.5, { throttle: 1, steer: 1, handbrake: true });
    assert.ok(degrees(state) > 20, `angle ${degrees(state)}`);
    drive(state, tuning, 5, { throttle: 1, steer: 0.4 });
    assert.ok(degrees(state) > 20, `held angle ${degrees(state)}`);
    assert.ok(state.speed > tuning.drift.minSpeed + 4, `speed ${state.speed}`);
    drive(state, tuning, 2, { throttle: 0.6, steer: -0.3 });
    drive(state, tuning, 2, { throttle: 0.6 });
    assert.ok(Math.abs(degrees(state)) < 5, `the car straightens, ${degrees(state)}`);
  });
}

for (const [name, { model: fileName, parts = {}, colors = {} }] of Object.entries(vehicles)) {
  test(`${name}: the model has every body part and only known materials`, async () => {
    const glb = await file(`../src/assets/sets/${fileName}.glb`);
    const model = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString());
    const slots = {};
    for (const { name: node } of model.nodes) (slots[node.split('_')[0]] ??= []).push(node.split('_')[1]);
    const known = [...Object.keys(car.parts), 'body', 'headlights', 'taillights', 'plate', 'brakes'];
    for (const index of model.scenes[0].nodes) assert.ok(known.includes(model.nodes[index].name.split('_')[0]), `${model.nodes[index].name} is no part`);
    for (const slot of Object.keys(car.parts)) if (!['wheels', 'exhaust'].includes(slot)) assert.ok(slots[slot], slot);
    for (const slot of ['frontBumper', 'rearBumper', 'hood', 'skirts']) assert.ok(slots[slot].length >= 3, slot);
    for (const material of model.materials) assert.ok(car.colors[material.name], material.name);
    for (const [slot, variant] of Object.entries(parts)) if (!['wheels', 'exhaust'].includes(slot)) assert.ok(slots[slot].includes(variant), `${slot} ${variant}`);
    if (name !== 'coupe') assert.ok(colors.paint);
    for (const [part, color] of Object.entries(colors)) assert.ok(garage.colors[part].includes(color), 'the first colours can be chosen again');
  });
}

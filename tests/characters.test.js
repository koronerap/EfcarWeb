import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const file = (path) => new URL(`../src/${path}`, import.meta.url);
const characters = JSON.parse(await readFile(file('data/characters.json'), 'utf8'));
const story = JSON.parse(await readFile(file('data/story.json'), 'utf8'));

for (const group of ['expressions', 'poses']) {
  test(`all ${group} set the same values`, () => {
    const [first, ...rest] = Object.values(characters[group]);
    for (const other of rest) {
      assert.deepEqual(Object.keys(other), Object.keys(first));
      for (const key in first) assert.equal([other[key]].flat().length, [first[key]].flat().length, key);
    }
  });
}

// Models may be edited by hand in Blender, so check the names the game needs.
for (const [name, { as, model: shape = name, extras = [], colors }] of Object.entries(characters.cast)) {
  test(`${name}.glb has every part the game moves`, async () => {
    const glb = await readFile(file(`assets/characters/${shape}.glb`));
    const model = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString());
    const nodes = new Set(model.nodes.map((node) => node.name));
    const sides = ['upperArm', 'foreArm', 'fingers', 'thigh', 'shin', 'eye', 'lidUpper', 'lidLower', 'brow'];
    for (const part of ['spine', 'chest', 'neck', 'head', ...sides.flatMap((side) => [`${side}L`, `${side}R`]), ...extras]) assert.ok(nodes.has(part), part);
    const materials = new Set(model.materials.map((material) => material.name));
    for (const part of Object.keys({ ...characters.shared, ...colors })) assert.ok(materials.has(part), part);
    const known = { ...characters.shared, ...characters.cast[as]?.colors, ...colors };
    for (const material of materials) assert.ok(known[material], `${material} has a color`);
    const face = model.meshes.find((mesh) => mesh.extras?.targetNames);
    assert.deepEqual(face.extras.targetNames, ['open', 'smile', 'wide', 'skew']);
  });
}

// The game moves these, draws on them or puts somebody there.
const moved = {
  stretcher: ['patient', 'handleLeft', 'handleRight'],
  hospital: ['doorLeft', 'doorRight', 'sign'],
  ward: ['patient', 'vase', 'monitorScreen'],
  phone: ['phoneScreen'],
  entrance: ['entranceSign'],
};
for (const [name, parts] of Object.entries(moved)) {
  test(`${name}.glb has every part the game uses`, async () => {
    const glb = await readFile(file(`assets/sets/${name}.glb`));
    const model = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString());
    const nodes = model.nodes.map((node) => node.name);
    for (const part of parts) assert.ok(nodes.includes(part), part);
    for (const { name: material } of model.materials) assert.ok(story.colors[material], material);
  });
}

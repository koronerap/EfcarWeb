import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const file = (path) => readFile(new URL(path, import.meta.url));
const read = async (name) => JSON.parse(await file(`../src/data/${name}.json`));
const [vehicles, interiors, cockpit] = await Promise.all(['vehicles', 'interiors', 'cockpit'].map(read));

for (const name of Object.keys(vehicles)) {
  test(`${name}: the cockpit has all that moves in it and only known materials`, async () => {
    const { eyes, colors } = interiors[name];
    assert.equal(eyes.length, 3);
    const glb = await file(`../src/assets/sets/cockpit_${name}.glb`);
    const model = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString());
    const nodes = Object.fromEntries(model.nodes.map((node) => [node.name, node]));
    for (const part of ['inside', 'wheel', 'rim', 'lever', 'handbrake', 'handbrakeGrip', 'paneFront', 'paneLeft', 'paneRight']) assert.ok(nodes[part], part);
    assert.ok(nodes.leverKnob || nodes.leverGrip, 'something to hold on the lever');
    assert.ok(nodes.screenDials || (nodes.dialRevs && nodes.dialSpeed && nodes.needleRevs && nodes.needleSpeed), 'dials');
    const { pivots, length } = nodes.paneFront.extras;
    pivots.forEach((_, i) => assert.ok(nodes[`wiper${i}`], `wiper ${i}`));
    assert.ok(length > 0.3, `the blades reach over the glass, ${length}`);
    const known = { ...cockpit.colors, ...colors, paint: true };
    for (const material of model.materials) assert.ok(known[material.name], material.name);
  });
}

import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { signLights } from '../src/town/sign-lights.js';

const map = { colors: { neon: '#ff0000', wall: '#ffffff' }, signs: { strength: 2, radius: 7, highest: 7, parts: { neon: 0.5 } } };
const board = (x, y, z, width = 2) => ({ name: 'neon', geometry: new THREE.PlaneGeometry(width, 2).translate(x, y, z) });

test('a sign shines in front of itself, and only what is listed is a sign', () => {
  const lights = signLights([board(1, 3, 4), { ...board(0, 1, 0), name: 'wall' }], map);
  assert.equal(lights.length, 1);
  assert.deepEqual(lights[0].at.map((v) => Math.round(v * 100) / 100), [1, 3, 5]);
  assert.equal(lights[0].color, '#ff0000');
  assert.equal(lights[0].strength, 1);
});

test('signs apart from each other, and long ones, become several lights', () => {
  const two = { name: 'neon', geometry: new THREE.PlaneGeometry(1, 1).translate(-5, 2, 0) };
  assert.equal(signLights([two, board(5, 2, 0)], map).length, 2);
  assert.equal(signLights([board(0, 2, 0, 18)], map).length, 2);
});

test('signs on the roof do not reach the street', () => {
  assert.equal(signLights([board(0, 20, 0)], map).length, 0);
});

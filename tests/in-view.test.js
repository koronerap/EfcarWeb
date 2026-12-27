// What is left out of the picture must really be outside of it.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { MoonShadow } from '../src/game/moon-shadow.js';
import { createWedge } from '../src/town/in-view.js';
import { cutIntoPieces } from '../src/town/pieces.js';
import { isWorth, levelWithin, simplify } from '../src/town/simple.js';

const random = ((seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647)(7);
const between = (from, to) => from + random() * (to - from);

function cameraAt(x, y, z, heading, pitch, fov = 60) {
  const camera = new THREE.PerspectiveCamera(fov, 16 / 9, 0.3, 1200);
  camera.position.set(x, y, z);
  camera.rotation.set(pitch, heading, between(-0.1, 0.1), 'YXZ');
  camera.updateMatrixWorld();
  return camera;
}

test('everything in the picture or in its mirror image is seen, and most of the rest is not', () => {
  let [left, hidden] = [0, 0];
  for (let n = 0; n < 150; n++) {
    const camera = cameraAt(between(-50, 50), between(0.5, 12), between(-50, 50), between(-3, 3), between(-0.5, 0.3), between(30, 95));
    const wedge = createWedge();
    wedge.follow(camera);
    // The wedge is kept while the camera moves a little.
    camera.position.x += between(-2.5, 2.5);
    camera.position.z += between(-2.5, 2.5);
    camera.rotation.y += between(-0.12, 0.12);
    assert.equal(wedge.follow(camera), false);
    const frustums = [camera, camera.clone()].map((eye, i) => {
      if (i) {
        eye.position.y *= -1;
        eye.rotation.x *= -1;
        eye.rotation.z *= -1;
      }
      eye.updateMatrixWorld();
      return new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse));
    });
    for (let i = 0; i < 200; i++) {
      const spot = { x: between(-150, 150), z: between(-150, 150), size: between(0.5, 15) };
      const sphere = new THREE.Sphere(new THREE.Vector3(spot.x, 0, spot.z), spot.size);
      if (frustums.some((frustum) => frustum.intersectsSphere(sphere))) assert.ok(wedge.sees(spot), JSON.stringify([spot, camera.position, camera.rotation]));
      else if (wedge.sees(spot)) left++;
      else hidden++;
    }
  }
  assert.ok(hidden > left * 2, `${hidden} hidden, ${left} drawn for nothing`);
});

test('a camera that turns or drives on looks again, and one that looks down sees all', () => {
  const wedge = createWedge();
  assert.ok(wedge.follow(cameraAt(0, 2, 0, 0, 0)));
  assert.ok(!wedge.sees({ x: 0, z: 60, size: 2 }));
  assert.ok(wedge.follow(cameraAt(0, 2, 0, Math.PI, 0)));
  assert.ok(wedge.sees({ x: 0, z: 60, size: 2 }));
  assert.ok(wedge.follow(cameraAt(9, 2, 0, Math.PI, 0)));
  wedge.follow(cameraAt(9, 40, 0, Math.PI, -1.4));
  assert.ok(wedge.sees({ x: 0, z: -60, size: 2 }));
});

test('the pieces of the ground are the whole ground', () => {
  const ground = new THREE.PlaneGeometry(500, 500, 80, 80).rotateX(-Math.PI / 2);
  const pieces = cutIntoPieces(ground, 120);
  assert.ok(pieces.length > 9);
  const corners = (geometry) => Array.from({ length: geometry.index.count / 3 }, (_, i) => [0, 1, 2].map((k) => geometry.index.getX(i * 3 + k)).join());
  assert.deepEqual(pieces.flatMap(corners).sort(), corners(ground).sort());
  for (const { attributes } of pieces) assert.equal(attributes.position, ground.attributes.position);
  const small = new THREE.PlaneGeometry(500, 500);
  assert.deepEqual(cutIntoPieces(small, 120), [small]);
});

test('the far shadows are kept for a few frames, unless the camera or the car moves away', () => {
  const shadow = new MoonShadow();
  shadow.camera.far = 95;
  const light = new THREE.Object3D();
  light.position.set(6, 12, -5);
  light.updateMatrixWorld();
  const car = new THREE.Vector3(0, 0, -5);
  const frame = (camera, subject = car) => {
    shadow.plan(camera, subject, 3);
    const count = shadow.getViewportCount();
    shadow.map ??= new THREE.WebGLRenderTarget(shadow.mapSize.x * 2, shadow.mapSize.y);
    const before = shadow.getMatrix(1).clone();
    shadow.updateMatrices(light, camera);
    assert.equal(shadow.getMatrix(1).equals(before), count === 1, 'a kept picture keeps its matrix');
    assert.equal(shadow.map.scissorTest, count === 1);
    assert.equal(shadow.getViewportCount(), 2);
    return count;
  };
  const drive = (z, heading = 0) => cameraAt(0, 2, z, heading, 0);
  assert.deepEqual([0, -0.4, -0.8, -1.2, -1.6].map((z) => frame(drive(z))), [2, 1, 1, 2, 1]);
  assert.equal(frame(drive(-9)), 2);
  assert.equal(frame(drive(-9.1, 0.4)), 2);
  assert.equal(frame(drive(-9.2, 0.4), new THREE.Vector3(0, 0, -60)), 2);
  shadow.map = null; // Another size was chosen.
  assert.equal(frame(drive(-9.3, 0.4)), 2);
});

test('simple models share the corners of the full one and keep windows and lamps', async () => {
  const wall = new THREE.SphereGeometry(4, 64, 48);
  const knob = new THREE.SphereGeometry(0.03, 12, 8).translate(0, 0, 9);
  const parts = [wall, knob, knob.clone(), knob.clone()];
  const geometry = mergeGeometries(parts);
  const pieces = parts.map(({ index: { count } }, i) => ({ count, isKept: i === 2, isBright: i === 3 }));
  const full = Uint32Array.from(geometry.index.array);
  const model = { index: full, position: geometry.attributes.position.array, pieces, errors: [0.04, 0.12], places: 50, room: full.length * 2 };
  const more = await simplify(model);
  const index = Uint32Array.from([...full, ...more.index]);
  const levels = [{ error: 0, start: 0, count: full.length }, ...more.levels];
  assert.deepEqual(levels.map(({ error }) => error), [0, 0.04, 0.12]);
  const offsets = parts.map((_, i) => parts.slice(0, i).reduce((sum, { attributes }) => sum + attributes.position.count, 0));
  for (const [i, { start, count }] of levels.entries()) {
    assert.equal(start, i && levels[i - 1].start + levels[i - 1].count);
    const corners = [...index.subarray(start, start + count)];
    const of = (n) => corners.filter((at) => at >= offsets[n] && at < (offsets[n + 1] ?? Infinity)).length;
    assert.equal(of(2), pieces[2].count, 'a window never changes');
    assert.ok(of(3) > 0, 'a lamp stays');
    if (!i) continue;
    assert.equal(of(1), 0, 'a knob is too small to see');
    assert.ok(count < levels[i - 1].count * 0.7);
  }
  assert.equal(index.length, levels.at(-1).start + levels.at(-1).count);
  assert.deepEqual([0, 0.03, 0.05, 1].map((metres) => levelWithin(levels, metres)), [0, 0, 1, 2]);
  assert.ok(!isWorth(knob.index.count, 2), 'too little to gain');
  assert.equal((await simplify({ ...model, room: full.length })).levels.length, 0, 'no room');
});

test('far trees keep whole leaves, and fewer of them', async () => {
  const crown = new THREE.SphereGeometry(2, 40, 30);
  const leaf = new THREE.PlaneGeometry(0.3, 0.2);
  const leaves = mergeGeometries(Array.from({ length: 200 }, (_, i) => leaf.clone().translate(i, 0, 3)));
  const geometry = mergeGeometries([crown, leaves]);
  const index = Uint32Array.from(geometry.index.array);
  const pieces = [{ count: crown.index.count, isKept: false, isBright: false }, { count: leaves.index.count, isLeafy: true }];
  const { index: made, levels } = await simplify({ index, position: geometry.attributes.position.array, pieces, errors: [0.04, 0.12], leaves: [0.5, 0.1], places: 100, room: index.length * 2 });
  const first = crown.attributes.position.count;
  const kept = levels.map(({ start, count }) => [...made.subarray(start - index.length, start - index.length + count)].filter((corner) => corner >= first));
  assert.deepEqual(kept.map(({ length }) => Math.round(length / 6 / 20)), [5, 1]);
  for (const corners of kept) for (let i = 0; i < corners.length; i += 6) assert.equal(new Set(corners.slice(i, i + 6).map((corner) => Math.floor((corner - first) / 4))).size, 1);
});

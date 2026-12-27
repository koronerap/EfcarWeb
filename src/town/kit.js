// The buildings, trees and street furniture of the town. Every region is placed in
// its own file, such as art/coast.blend, which also holds the models they share.
// Every model is drawn once for all its places.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { data } from '../data/index.js';
import { AROUND_LAYER } from '../game/layers.js';
import { loadFile } from '../models.js';
import { settings } from '../settings.js';
import { WALLS } from './facades.js';
import { loadPerson } from './people.js';
import { leavesFrom, stuffOf } from './stuffs.js';
import { createWedge } from './in-view.js';
import { isWorth, levelWithin } from './simple.js';

const LOW = 2.2; // Metres. Lower things lean with the ground.
const BASE = 7; // Metres a house reaches into the ground.
const WALL = 0.2; // The base is as wide as the lowest part of a house, up to this height.
// The lamps of traffic lights, below the numbers of the walls.
const LAMPS = { lightStop: -3, lightReady: -4, lightGo: -5 };
export const signalUniforms = { darkLamp: { value: 0.1 } }; // How bright a lamp is that is off.
const SHADOW_LENGTH = 30; // Metres a shadow may reach into the picture from outside.
const REFRESH = 10; // Metres driven before the list of near things is made again.

// Where a corner lies on its window: metres to the right of the middle and above it, and
// the size of the pane. The height of shop windows is negative.
function paneOf({ position, normal }, ids, isShop) {
  const { count } = position;
  const pane = new Float32Array(count * 4);
  const panes = new Map();
  for (let i = 0; i < count; i++) {
    const [nx, nz] = [normal.getX(i), normal.getZ(i)];
    if (Math.hypot(nx, nz) < 0.5) continue;
    const key = [ids(i), Math.round(nx * 4), Math.round(nz * 4)].join();
    const along = position.getX(i) * nz - position.getZ(i) * nx;
    const up = position.getY(i);
    const box = panes.get(key) ?? { left: Infinity, right: -Infinity, bottom: Infinity, top: -Infinity, corners: [] };
    Object.assign(box, { left: Math.min(box.left, along), right: Math.max(box.right, along), bottom: Math.min(box.bottom, up), top: Math.max(box.top, up) });
    box.corners.push([i, along, up]);
    panes.set(key, box);
  }
  for (const { left, right, bottom, top, corners } of panes.values()) {
    for (const [i, along, up] of corners) pane.set([along - (left + right) / 2, up - (bottom + top) / 2, right - left, (top - bottom) * (isShop ? -1 : 1)], i * 4);
  }
  return pane;
}

// Joins the parts of a model. Their colours move into the corners.
export function bake(parts, { colors, glow, tinted = [], windows = [], marks = {}, stuff }, isOpen = false) {
  const color = new THREE.Color();
  const pieces = parts.map(({ geometry, name, matrix, color: own }) => {
    if (!own && !colors[name]) console.error(`There is no color for "${name}"`);
    const piece = new THREE.BufferGeometry();
    piece.setIndex(geometry.index);
    for (const key of ['position', 'normal']) piece.setAttribute(key, matrix ? geometry.attributes[key].clone() : geometry.attributes[key]);
    for (const key of ['boneIndex', 'boneShare']) if (geometry.attributes[key]) piece.setAttribute(key, geometry.attributes[key]);
    if (matrix) piece.applyMatrix4(matrix);
    const { count } = geometry.attributes.position;
    color.set(own ?? colors[name] ?? '#ff00ff');
    const tint = new Float32Array(count * 3);
    const part = new Float32Array(count * 3);
    const isWindow = windows.includes(name);
    const { uv } = geometry.attributes;
    for (let i = 0; i < count; i++) {
      color.toArray(tint, i * 3);
      part[i * 3] = glow[name] ?? 0;
      // Windows from number 1000 on are lit in any case.
      part[i * 3 + 1] = isWindow && uv ? Math.round(uv.getX(i)) + (isOpen ? 1000 : 1) : (stuff ?? marks[name] ?? WALLS[name] ?? LAMPS[name] ?? stuffOf(name, uv ? Math.round(uv.getX(i)) : 0) ?? 0);
      part[i * 3 + 2] = tinted.includes(name) ? 1 : 0;
    }
    piece.setAttribute('color', new THREE.BufferAttribute(tint, 3));
    piece.setAttribute('part', new THREE.BufferAttribute(part, 3));
    const pane = (isWindow || name === 'poster') && uv ? paneOf(piece.attributes, (i) => uv.getX(i), name === 'shopWindow') : new Float32Array(count * 4);
    piece.setAttribute('pane', new THREE.BufferAttribute(pane, 4));
    return piece;
  });
  return mergeGeometries(pieces);
}

// "x y z degrees", and for some things how far they are stretched to the side.
function placeAt(text) {
  const [x, y, z, degrees, wide = 1] = text.split(' ').map(Number);
  return new THREE.Matrix4().makeRotationY((degrees * Math.PI) / 180).scale(new THREE.Vector3(wide, 1, 1)).setPosition(x, y, z);
}

// The same places with a colour of their own behind them, such as "12 0.12 98 90 #a02c2c".
function colouredPlaces(texts, usual) {
  const split = texts.map((text) => text.split(' #'));
  return { places: split.map(([at]) => placeAt(at)), tints: split.map(([, tint]) => (tint ? `#${tint}` : usual)) };
}

// All meshes below an object, as one model.
function partsOf(object) {
  const parts = [];
  object.updateMatrixWorld(true);
  object.traverse((mesh) => {
    if (mesh.isMesh) parts.push({ geometry: mesh.geometry, name: mesh.material.name, matrix: mesh.matrixWorld });
  });
  return parts;
}

// Buildings of the story stand in the town as well.
async function loadLandmark({ model, at, without }) {
  const { scene } = await loadFile(model);
  for (const name of without) scene.getObjectByName(name)?.removeFromParent();
  return { places: [placeAt(at)], parts: partsOf(scene), colors: 'story' };
}

// A whole vehicle wearing the chosen parts. Without `hasWheels` they come from somewhere else.
async function carParts(name, wanted, { hasName = true, hasWheels = true } = {}) {
  const { vehicles } = data;
  const { model, body } = vehicles[name];
  const [{ scene }, { scene: shared }] = await Promise.all([loadFile(model), loadFile('car')]);
  const chosen = new THREE.Group();
  // Slots without a choice have one stock part.
  const fixed = scene.children.map((part) => part.name.split('_')).filter(([slot, variant]) => variant === 'stock' && !wanted[slot]);
  for (const [slot, variant] of [...Object.entries(wanted), ...fixed]) {
    const source = ['wheels', 'brakes', 'exhaust'].includes(slot) ? shared : scene;
    const part = source.getObjectByName(`${slot}_${variant}`);
    if (!part) continue; // Some slots may stay empty.
    if (slot === 'brakes' || (slot === 'wheels' && !hasWheels)) continue; // Brakes are too small to see from the road.
    // Only the player's car has a name on its plate.
    if (slot === 'plate' && !hasName) part.remove(...part.children.filter(({ material }) => material?.name === 'trim'));
    if (slot !== 'wheels') {
      if (slot === 'exhaust') part.position.add({ x: 0, y: body.lift, z: -body.exhaustBack });
      chosen.add(part);
      continue;
    }
    for (const [x, z] of [[body.frontWheelX, body.frontAxle], [body.rearWheelX, body.rearAxle]]) {
      for (const side of [1, -1]) {
        const wheel = part.clone();
        wheel.position.set(x * side, body.wheelRadius, z);
        wheel.scale.setScalar(body.wheelRadius / 0.32);
        if (side < 0) wheel.rotation.y = Math.PI;
        chosen.add(wheel);
      }
    }
  }
  return partsOf(chosen);
}

const painted = (parts, color) => parts.map((part) => (part.name === 'paint' ? { ...part, color } : part));

// A car for the dealer's window. They stand on level floors.
async function loadCarOnShow(name, paint, at, view) {
  return { places: [placeAt(at)], parts: painted(await carParts(name, data.car.parts), paint), colors: 'car', view, isLevel: true };
}

const chance = (x, z) => {
  const value = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453;
  return value - Math.floor(value);
};

// The models of a file by the name of their mesh, and where they were placed.
async function readKinds(file) {
  const { parser, scene } = await loadFile(file);
  scene.updateMatrixWorld(true);
  const kinds = {};
  const { nodes, meshes, materials } = parser.json;
  // Meshes with several materials arrive as a group with one child for each.
  scene.traverse((object) => {
    const id = parser.associations.get(object);
    if (id?.nodes === undefined || nodes[id.nodes].mesh === undefined) return;
    const { mesh } = nodes[id.nodes];
    const kind = (kinds[meshes[mesh].name] ??= { places: [], parts: [] });
    if (!kind.parts.length) (object.isMesh ? [object] : object.children).forEach((part, i) => kind.parts.push({ geometry: part.geometry, name: materials[meshes[mesh].primitives[i].material].name }));
    kind.places.push(object.matrixWorld.clone());
  });
  return kinds;
}

// The other regions only bring places for the models of the coast, and their own.
async function readRegions([coast, ...others]) {
  const [kinds, ...more] = await Promise.all([coast, ...others].map(readKinds));
  for (const [name, kind] of more.flatMap((region) => Object.entries(region))) {
    if (kinds[name]) kinds[name].places.push(...kind.places);
    else kinds[name] = kind;
  }
  return kinds;
}

// The parked cars, the traffic and the people. The town is complete without them, so they
// come later.
export async function loadLife() {
  const { cars, parked, people, view } = data.street;
  const life = { parked: {}, vehicles: {}, people: {} };
  for (const [name, at] of Object.entries(cars)) {
    life.parked[`${name}Parked`] = { ...colouredPlaces(at, data.car.colors.paint), parts: painted(await carParts(name, parked.parts, { hasName: false }), '#ffffff'), colors: 'parked', view, errors: parked.simple };
  }
  for (const name of Object.keys(data.traffic.vehicles)) life.vehicles[name] = painted(await carParts(name, parked.parts, { hasName: false, hasWheels: false }), '#ffffff');
  const { scene } = await loadFile('car');
  life.wheel = partsOf(scene.getObjectByName(`wheels_${parked.parts.wheels}`));
  for (const who of Object.keys(people.faces)) life.people[who] = await loadPerson(who, people);
  return life;
}

// `kinds` is what stands in the town and `events` the parts of the drift events.
export async function loadKit() {
  const [kinds, events, street] = await Promise.all([readRegions(Object.keys(data.map.regions)), readKinds('events'), readKinds('street')]);
  const { signs, signLight } = data.street;
  for (const [name, at] of Object.entries(signs)) kinds[name] = { places: at.map(placeAt), parts: street[name].parts, shine: signLight, isLevel: !name.startsWith('fence') };
  const { landmarks, carsOnShow } = data.map;
  await Promise.all([
    ...Object.entries(landmarks).map(async ([name, landmark]) => (kinds[name] = await loadLandmark(landmark))),
    ...carsOnShow.vehicles.map(async (name, i) => (kinds[`${name}OnShow`] = await loadCarOnShow(name, carsOnShow.paint[i], carsOnShow.at[i], carsOnShow.view))),
  ]);
  return { kinds, events: Object.fromEntries(Object.entries(events).map(([name, { parts }]) => [name, parts])) };
}

// How a model stands on the ground at its place. Houses take the height of the street
// in front of their door and get a base for the side where the ground falls away. Low
// things lean with the ground and the rest stands upright.
const lean = new THREE.Matrix4();
function onGround(matrix, box, { height }, isLevel) {
  const under = (x, z) => {
    const at = new THREE.Vector3(x, 0, z).applyMatrix4(matrix);
    return height(at.x, at.z);
  };
  const { x, y, z } = new THREE.Vector3().setFromMatrixPosition(matrix);
  const result = matrix.clone();
  if (isHouse(box)) {
    result.elements[13] = y + under((box.min.x + box.max.x) / 2, box.max.z);
    return result;
  }
  if (box.max.y > LOW || isLevel) return result.setPosition(x, y + height(x, z), z);
  const [left, right, back, front] = [Math.min(box.min.x, -0.3), Math.max(box.max.x, 0.3), Math.min(box.min.z, -0.3), Math.max(box.max.z, 0.3)];
  const [aside, ahead] = [(under(right, 0) - under(left, 0)) / (right - left), (under(0, front) - under(0, back)) / (front - back)];
  lean.set(1, 0, 0, 0, aside, 1, ahead, 0, 0, 0, 1, 0, 0, 0, 0, 1); // Its upright edges stay upright.
  result.multiply(lean);
  return result.setPosition(x, y + under(left, 0) - aside * left, z);
}

const isHouse = ({ min, max }) => max.y > 3 && max.x - min.x > 4 && max.z - min.z > 4 && min.y > -1;

// The base of a house, a little smaller than its walls, so that no faces meet. Steps
// and what stands at the door end higher than the walls and do not count.
function baseOf({ min, max }, parts) {
  const walls = new THREE.Box3();
  for (const { geometry, matrix } of parts) {
    const { position } = geometry.attributes;
    const at = new THREE.Vector3();
    for (let i = 0; i < position.count; i++) {
      at.fromBufferAttribute(position, i);
      if (matrix) at.applyMatrix4(matrix);
      if (at.y < min.y + WALL) walls.expandByPoint(at);
    }
  }
  if (walls.isEmpty()) walls.set(min, max);
  const [width, depth] = [walls.max.x - walls.min.x - 0.1, walls.max.z - walls.min.z - 0.1];
  return new THREE.BoxGeometry(width, BASE, depth).translate((walls.min.x + walls.max.x) / 2, 0.02 - BASE / 2, (walls.min.z + walls.max.z) / 2);
}

// The places a mesh draws at the moment.
export function createPlaces(geometry, material, most) {
  const mesh = new THREE.InstancedMesh(geometry, material, most);
  const own = new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4);
  geometry.setAttribute('own', own);
  mesh.frustumCulled = false; // The places are chosen one by one.
  mesh.matrixAutoUpdate = false;
  mesh.count = 0;
  let spots = [];
  const upload = (attribute, count) => {
    attribute.clearUpdateRanges();
    attribute.addUpdateRange(0, count * attribute.itemSize);
    attribute.needsUpdate = true;
  };
  function put(next) {
    spots = next;
    mesh.count = next.length;
    if (!next.length) return;
    next.forEach((spot, i) => {
      mesh.setMatrixAt(i, spot.matrix);
      spot.color.toArray(own.array, i * 4);
      own.array[i * 4 + 3] = spot.seed;
    });
    upload(mesh.instanceMatrix, next.length);
    upload(own, next.length);
  }
  return {
    mesh,
    put,
    // The same, for things that stand still.
    show: (next) => (next.length !== spots.length || next.some((spot, i) => spot !== spots[i])) && put(next),
    // The colour of a place has changed.
    refresh(spot) {
      const i = spots.indexOf(spot);
      if (i < 0) return;
      spot.color.toArray(own.array, i * 4);
      upload(own, spots.length);
    },
    dispose() {
      mesh.geometry.dispose();
      mesh.dispose();
    },
  };
}

// Simple models arrive one by one while the game runs. Until then the full ones are drawn.
const waiting = new Map();
let worker;
export function askSimple(model, done) {
  worker ??= Object.assign(new Worker(new URL('./simple-worker.js', import.meta.url), { type: 'module' }), {
    onmessage: ({ data: { id, ...simple } }) => {
      waiting.get(id)(simple);
      waiting.delete(id);
    },
    onerror: (event) => console.error('Every model stays as it is.', event.message),
  });
  const id = waiting.size ? Math.max(...waiting.keys()) + 1 : 0;
  waiting.set(id, done);
  worker.postMessage({ id, ...model });
}

// The same corners again, for a mesh with other places. `level` tells which triangles.
export function sharedGeometry(geometry, { start, count }) {
  const result = new THREE.BufferGeometry();
  result.setIndex(geometry.index);
  for (const [name, attribute] of Object.entries(geometry.attributes)) result.setAttribute(name, attribute);
  result.setDrawRange(start, count);
  result.boundingBox = geometry.boundingBox;
  result.boundingSphere = geometry.boundingSphere;
  return result;
}

// Without a terrain the places are taken as they are.
export function createKit(kinds, map, material, terrain) {
  const group = new THREE.Group();
  const seen = new THREE.Group();
  group.add(seen);
  const wedge = createWedge();
  let isStale = false; // There are new simple models.
  let disposed = false;
  const facades = map.facades.map((value) => new THREE.Color(value));
  const place = new THREE.Vector3();
  const { story, car } = data;
  const cars = { colors: car.colors, glow: { headlight: 0.4, taillight: 0.3 } };
  const paints = {
    story: { colors: { ...story.colors, paint: car.colors.paint }, glow: story.glow },
    car: cars,
    parked: { colors: { ...car.colors, ...data.street.parked.colors }, glow: {}, tinted: ['paint'] },
  };
  const drawn = Object.entries(kinds).map(([name, { places, tints, parts, colors, view = Infinity, isLevel = false, errors = map.simple.errors }]) => {
    const box = new THREE.Box3();
    for (const { geometry, matrix } of parts) {
      geometry.computeBoundingBox();
      box.union(matrix ? geometry.boundingBox.clone().applyMatrix4(matrix) : geometry.boundingBox);
    }
    const based = terrain && isHouse(box) ? [...parts, { geometry: baseOf(box, parts), name: 'base', color: map.colors.stone }] : parts;
    const paint = paints[colors] ?? map;
    const geometry = bake(based, paint, map.alwaysOpen.includes(name));
    geometry.computeBoundingSphere();
    const { count } = geometry.index;
    const isSimplified = (view === Infinity || tints) && isWorth(count, places.length);
    const levels = [{ error: 0, start: 0, count }];
    const index = new Uint32Array(count * (isSimplified ? 2 : 1)); // With room for the simpler versions.
    index.set(geometry.index.array);
    geometry.setIndex(new THREE.BufferAttribute(index, 1));
    const around = createPlaces(sharedGeometry(geometry, levels[0]), material, places.length);
    const { mesh } = around;
    mesh.name = name;
    mesh.layers.set(AROUND_LAYER);
    mesh.castShadow = mesh.receiveShadow = true;
    // In the picture every version of the model has its own mesh.
    const inView = [];
    const addLevel = (level) => {
      const shown = createPlaces(sharedGeometry(geometry, level), material, places.length);
      shown.mesh.name = name;
      shown.mesh.receiveShadow = true;
      seen.add(shown.mesh);
      inView.push(shown);
    };
    addLevel(levels[0]);
    if (isSimplified) {
      const pieces = based.flatMap(({ name: part, geometry: shape }) => {
        const { index: corners } = shape;
        const crown = leavesFrom(part, shape);
        const piece = { count: crown, isKept: paint.windows?.includes(part) ?? false, isBright: paint.glow[part] > 0 };
        return crown < corners.count ? [piece, { count: corners.count - crown, isLeafy: true }] : [piece];
      });
      askSimple({ index: index.slice(0, count), position: geometry.attributes.position.array, pieces, errors, leaves: map.simple.leaves, places: places.length, room: index.length }, (more) => {
        if (disposed || !more.levels.length) return;
        index.set(more.index, count);
        geometry.index.addUpdateRange(count, more.index.length);
        geometry.index.needsUpdate = true;
        levels.push(...more.levels);
        more.levels.forEach(addLevel);
        isStale = true;
      });
    }
    // Around the car one version has to do for all places.
    const useLevel = (metres) => {
      const { start, count } = levels[levelWithin(levels, metres)];
      mesh.geometry.setDrawRange(start, count);
    };
    // Only what stands near enough throws its shadow into the picture.
    const kindOf = { away: [], near: [] };
    let shown;
    mesh.onBeforeShadow = (_, __, ___, light) => {
      shown = mesh.count;
      const { shadow, headlightShadow } = data.effects;
      const reach = light.isPerspectiveCamera ? headlightShadow.range + REFRESH : Math.min(light.right * 2, shadow.range) + SHADOW_LENGTH;
      if (!light.isPerspectiveCamera) useLevel((light.right * 2) / settings.graphics.shadowSize); // A pixel of the shadow.
      const beyond = kindOf.away.findIndex((metres) => metres > reach);
      mesh.count = !settings.graphics.townShadows ? 0 : beyond < 0 ? shown : beyond;
    };
    mesh.onAfterShadow = () => {
      mesh.count = shown;
      useLevel(0);
    };
    group.add(mesh);
    const spots = places.map((flat, i) => {
      const matrix = terrain ? onGround(flat, box, terrain, isLevel) : flat;
      place.setFromMatrixPosition(matrix);
      const seed = chance(place.x, place.z);
      return { matrix, x: place.x, z: place.z, seed, color: tints ? new THREE.Color(tints[i]) : facades[Math.floor(seed * facades.length)], size: (geometry.boundingSphere.radius + geometry.boundingSphere.center.length()) * matrix.getMaxScaleOnAxis() };
    });
    return { name, isHouse: isHouse(box), mesh, around, inView, levels, useLevel, spots, view, kindOf };
  });

  let from;
  let hidden;
  function findNear(x, z, range, height) {
    from = { x, z, range, height };
    for (const { name, mesh, around, spots, view, kindOf } of drawn) {
      for (const spot of spots) spot.away = Math.hypot(spot.x - x, spot.z - z) - spot.size;
      kindOf.near = spots.filter(({ away }) => away <= Math.min(range, view) + REFRESH).sort((a, b) => a.away - b.away);
      kindOf.away = kindOf.near.map(({ away }) => away);
      around.show(kindOf.near);
      mesh.visible = mesh.count > 0 && name !== hidden;
    }
  }

  return {
    group,
    // Shows what stands on all sides of the car up to this far, for as long as `draw` takes.
    // Its models may be simpler by an error in metres.
    within(metres, error, draw) {
      const counts = drawn.map(({ mesh }) => mesh.count);
      for (const { mesh, kindOf, useLevel } of drawn) {
        useLevel(error);
        const beyond = kindOf.away.findIndex((away) => away > metres + REFRESH);
        if (beyond >= 0) mesh.count = beyond;
      }
      seen.visible = false;
      draw();
      seen.visible = true;
      drawn.forEach(({ mesh, useLevel }, i) => {
        mesh.count = counts[i];
        useLevel(0);
      });
    },
    // Draws the whole town, except some kinds, with the material that `materialFor` gives for
    // a house or another thing.
    drawAll(renderer, camera, without, materialFor) {
      seen.visible = false;
      for (const { name, isHouse, mesh, around, spots } of drawn) {
        around.show(spots);
        mesh.visible = !without.includes(name);
        mesh.material = materialFor(isHouse);
      }
      const { parent } = group;
      renderer.render(new THREE.Scene().add(group), camera);
      parent?.add(group);
      for (const { mesh } of drawn) mesh.material = material;
      seen.visible = true;
      from = undefined; // Look again for what is near.
    },
    places: (name) => drawn.find((kind) => kind.name === name)?.spots ?? [],
    // Changes which lamps of a traffic light are on.
    light(name, spot, lamps) {
      const { around, inView } = drawn.find((kind) => kind.name === name);
      spot.color.setRGB(lamps, 0, 0, THREE.LinearSRGBColorSpace);
      around.refresh(spot);
      for (const level of inView) level.refresh(spot);
    },
    // A story scene brings its own model of the place it plays at.
    hide(name) {
      hidden = name;
      from = undefined;
    },
    // Only what the fog lets through and the camera looks at is drawn.
    // `height` is that of the picture in pixels.
    update(x, z, range, camera, height) {
      const looks = wedge.follow(camera);
      const moved = !from || Math.hypot(x - from.x, z - from.z) >= REFRESH || Math.abs(range - from.range) >= 5 || height !== from.height;
      if (moved) findNear(x, z, range, height);
      if (!moved && !looks && !isStale) return;
      isStale = false;
      // Metres at a distance of one metre that nobody would miss.
      const { pixels } = map.simple;
      const share = (2 * pixels) / (height * camera.projectionMatrix.elements[5]);
      for (const { name, inView, levels, kindOf } of drawn) {
        const lists = levels.map(() => []);
        for (const spot of kindOf.near) if (wedge.sees(spot)) lists[levelWithin(levels, Math.max(0, wedge.distance(spot)) * share)].push(spot);
        inView.forEach(({ show, mesh }, i) => {
          show(lists[i]);
          mesh.visible = mesh.count > 0 && name !== hidden;
        });
      }
    },
    dispose() {
      disposed = true;
      for (const { around, inView } of drawn) {
        around.dispose();
        for (const level of inView) level.dispose();
      }
    },
  };
}

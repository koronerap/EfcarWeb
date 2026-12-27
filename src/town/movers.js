// Draws the models of the town that move: people and cars. Like the kit it draws every model
// once for all its places and takes simpler versions for far ones, but the places are new in
// every frame.
import * as THREE from 'three';
import { AROUND_LAYER } from '../game/layers.js';
import { createWedge } from './in-view.js';
import { askSimple, bake, createPlaces, sharedGeometry } from './kit.js';
import { levelWithin } from './simple.js';

const AROUND_ERROR = 0.03; // Metres. The version for shadows and for what the car mirrors.

// `kinds` are { parts, paint, errors, most }, with room for `most` of each. `shadow` is the
// material for shadows, if the usual one does not know how they move.
export function createMovers(kinds, simple, material, shadow) {
  const group = new THREE.Group();
  const seen = new THREE.Group();
  group.add(seen);
  const wedge = createWedge();
  let disposed = false;
  const drawn = Object.entries(kinds).map(([name, { parts, paint, errors, most }]) => {
    const geometry = bake(parts, paint);
    geometry.computeBoundingSphere();
    const { count } = geometry.index;
    const index = new Uint32Array(count * 2);
    index.set(geometry.index.array);
    geometry.setIndex(new THREE.BufferAttribute(index, 1));
    const levels = [{ error: 0, start: 0, count }];
    const around = createPlaces(sharedGeometry(geometry, levels[0]), material, most);
    around.mesh.layers.set(AROUND_LAYER);
    around.mesh.castShadow = true;
    if (shadow) around.mesh.customDepthMaterial = shadow;
    group.add(around.mesh);
    const inView = [];
    const addLevel = (level) => {
      const shown = createPlaces(sharedGeometry(geometry, level), material, most);
      shown.mesh.name = name;
      shown.mesh.receiveShadow = true;
      seen.add(shown.mesh);
      inView.push(shown);
    };
    addLevel(levels[0]);
    const pieces = parts.map((part) => ({ count: part.geometry.index.count, isBright: paint.glow[part.name] > 0 }));
    askSimple({ index: index.slice(0, count), position: geometry.attributes.position.array, pieces, errors, places: most, room: index.length }, (more) => {
      if (disposed || !more.levels.length) return;
      index.set(more.index, count);
      geometry.index.addUpdateRange(count, more.index.length);
      geometry.index.needsUpdate = true;
      levels.push(...more.levels);
      more.levels.forEach(addLevel);
      const { start, count: length } = levels[levelWithin(levels, AROUND_ERROR)];
      around.mesh.geometry.setDrawRange(start, length);
    });
    const { center, radius } = geometry.boundingSphere;
    return { name, around, inView, levels, size: center.length() + radius };
  });
  return {
    group,
    // `places` has a list for every kind, each entry with a `matrix`, a `color` and a `seed`.
    // `height` is that of the picture in pixels.
    show(places, camera, height) {
      wedge.follow(camera);
      const share = (2 * simple.pixels) / (height * camera.projectionMatrix.elements[5]);
      for (const { name, around, inView, levels, size } of drawn) {
        const all = places[name] ?? [];
        const lists = inView.map(() => []);
        for (const spot of all) {
          const [x, z] = [spot.matrix.elements[12], spot.matrix.elements[14]];
          const at = { x, z, size };
          if (wedge.sees(at)) lists[levelWithin(levels, Math.max(0, wedge.distance(at)) * share)].push(spot);
        }
        around.put(all);
        around.mesh.visible = all.length > 0;
        inView.forEach(({ put, mesh }, i) => {
          put(lists[i]);
          mesh.visible = mesh.count > 0;
        });
      }
    },
    // Leaves out what only the picture needs, for as long as `draw` takes.
    within(draw) {
      seen.visible = false;
      draw();
      seen.visible = true;
    },
    dispose() {
      disposed = true;
      for (const { around, inView } of drawn) for (const places of [around, ...inView]) places.dispose();
    },
  };
}

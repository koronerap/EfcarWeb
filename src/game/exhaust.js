// Warm breath of the exhaust in the cold night, while the car stands or rolls slowly.
import * as THREE from 'three';
import { data } from '../data/index.js';
import { clamp } from './math.js';
import { createPuffs } from './puffs.js';

export function createExhaust(scene, model) {
  const breath = createPuffs(() => data.particles.exhaust);
  const point = new THREE.Vector3();
  scene.add(breath.mesh);
  return {
    clouds: [breath.mesh],
    clear: breath.clear,
    update(car, dt) {
      const { blow, carried, goneAt } = data.particles.exhaust;
      const amount = clamp(1 - Math.abs(car.speed) / goneAt, 0, 1);
      model.body.updateWorldMatrix(true, false);
      const place = (n) => {
        const { x, y, z } = model.body.localToWorld(point.copy(model.pipes[n % 2]));
        return { x, y, z };
      };
      // Out to the back, and along with the car. `carried` is the share of both.
      const speed = car.speed - blow / carried;
      breath.stream(place, { x: Math.sin(car.heading) * speed, y: 0, z: Math.cos(car.heading) * speed }, amount, dt);
      breath.update(scene.fog.density, dt);
    },
  };
}

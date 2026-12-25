// How much the edges of the picture streak outward at high speed, and around which spot.
import * as THREE from 'three';
import { data } from '../data/index.js';
import { vehicle } from './vehicles.js';
import { clamp } from './math.js';
import { createSpring } from './spring.js';

export function createSpeedBlur() {
  const strength = createSpring();
  const onScreen = new THREE.Vector3();
  const blur = { amount: 0, center: new THREE.Vector2(), clearRadius: 0 };
  return {
    // Around `focus`, a point of the world, the picture stays clear.
    update(car, view, focus, dt) {
      const { startsAt, speed, nitro, clearRadius } = data.camera.blur;
      const { maxSpeed } = vehicle.driving.engine;
      const fast = clamp((car.speed / maxSpeed - startsAt) / (1 - startsAt), 0, 1);
      strength.step(fast * speed + (car.boosting ? nitro : 0), 6, 1, dt);
      onScreen.copy(focus).project(view);
      blur.center.set(onScreen.x * 0.5 + 0.5, onScreen.y * 0.5 + 0.5);
      blur.amount = strength.value;
      blur.clearRadius = clearRadius;
      return blur;
    },
  };
}

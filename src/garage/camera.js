// Walks around the parked car and stops at the part being changed. The player
// can turn it by dragging or with the right stick.
import * as THREE from 'three';
import { data } from '../data/index.js';
import { radians, wrapAngle } from '../game/math.js';
import { STORY_VEHICLE, vehicle } from '../game/vehicles.js';

// Where to stand for things that share a view.
const SAME_VIEW = { finish: 'paint', rim: 'wheels', smoke: 'exhaust' };
export const viewOf = (name) => data.garage.views[SAME_VIEW[name] ?? name] ?? data.garage.views.overview;

// Puts a camera around a point. At angle 0 it looks at the front of the car.
export function orbit(camera, target, angle, pitch, distance) {
  const flat = Math.cos(pitch) * distance;
  camera.position.set(target.x + Math.sin(angle) * flat, target.y + Math.sin(pitch) * distance, target.z + Math.cos(angle) * flat);
  camera.lookAt(target);
}

export function createGarageCamera({ calm }) {
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 1200);
  const target = new THREE.Vector3();
  const wanted = new THREE.Vector3();
  const spot = new THREE.Vector3(); // The same point in the world.
  const now = { angle: 0, pitch: 0, distance: 1 };
  let view = 'overview';
  let turned = 0; // Added by the player.
  let snap = true;

  return {
    camera,
    restart() {
      view = 'overview';
      turned = 0;
      snap = true;
    },
    look(name) {
      if (name === view) return;
      view = name;
      // Keeps the place the camera has now and takes the short way from there.
      turned = 0;
    },
    turn(angle) {
      turned += angle;
    },
    update(dt, car) {
      const { fov, follow, spin, carUp, narrow } = data.garage.camera;
      const { angle, pitch, distance, target: point } = viewOf(view);
      if (view === 'overview' && !calm) turned += radians(spin) * dt;
      const size = Math.max(1, vehicle.body.halfLength / data.vehicles[STORY_VEHICLE].body.halfLength);
      const amount = snap || calm ? 1 : 1 - Math.exp(-follow * dt);
      snap = false;
      now.angle += wrapAngle(radians(angle) + turned - now.angle) * amount;
      now.pitch += (radians(pitch) - now.pitch) * amount;
      now.distance += (distance * size * Math.max(1, narrow / camera.aspect) - now.distance) * amount;
      // The views were set up around the car of the story.
      wanted.fromArray(point);
      wanted.z *= size;
      target.lerp(wanted, amount);
      spot.copy(target).applyAxisAngle(camera.up, car.heading);
      spot.x += car.x;
      spot.y += car.y;
      spot.z += car.z;
      orbit(camera, spot, now.angle + car.heading, now.pitch, now.distance);
      camera.fov = fov;
      // The picture moves up to leave room for the menu below the car.
      camera.setViewOffset(1000 * camera.aspect, 1000, 0, 500 * carUp, 1000 * camera.aspect, 1000);
    },
  };
}

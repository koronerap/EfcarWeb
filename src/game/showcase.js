// The camera work behind the main menu while the car drives itself.
import * as THREE from 'three';
import { data } from '../data/index.js';
import { ground } from './footing.js';
import { mix, radians, wrapAngle } from './math.js';
import { pointAt } from './track.js';

const ABOVE_GROUND = 0.35; // Metres the camera keeps from the slope of a hill.

const shift = new THREE.Vector3();

// Looks at the target, with the car a share of the picture to the right and up.
export function leaveRoom(camera, target, aside, up) {
  camera.lookAt(target);
  const halfHeight = Math.tan(radians(camera.fov) / 2) * camera.position.distanceTo(target);
  camera.updateMatrix();
  if (camera.aspect > 1) target.addScaledVector(shift.setFromMatrixColumn(camera.matrix, 0), -halfHeight * camera.aspect * aside);
  target.addScaledVector(shift.setFromMatrixColumn(camera.matrix, 1), -halfHeight * up);
  camera.lookAt(target);
  camera.updateProjectionMatrix();
}

export function createShowcaseCamera({ calm }) {
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 1200);
  const target = new THREE.Vector3();
  let index = 0;
  let time = 0;
  let direction = 0;
  let post; // Where a camera beside the road stands.

  // Metres to the left, up and forward of the car.
  const beside = (into, car, [left, up, forward]) => {
    const [sin, cos] = [Math.sin(direction), Math.cos(direction)];
    return into.set(car.x + left * cos + forward * sin, car.y + up, car.z - left * sin + forward * cos);
  };

  return {
    camera,
    restart(car) {
      time = index = 0;
      post = undefined;
      direction = car.travel;
    },
    update(car, track, place, dt) {
      const { shots, still, turnRate, carAside, carUp } = data.showcase;
      const all = Object.values(shots);
      let shot = calm ? still : all[index % all.length];
      time += dt;
      // A camera beside the road does not look after the car for long.
      const gone = post && place.along > post.along + shot.past;
      if (!calm && (time >= shot.seconds || gone)) {
        time = 0;
        index++;
        post = undefined;
        shot = all[index % all.length];
      }
      direction += wrapAngle(car.travel - direction) * (1 - Math.exp(-turnRate * dt));
      if (shot.ahead) {
        const along = Math.min(track.finish, place.along + shot.ahead);
        post ??= { ...pointAt(track, along, shot.lateral), along };
        camera.position.set(post.x, ground.height(post.x, post.z) + shot.height, post.z);
      } else {
        const amount = calm ? 0 : THREE.MathUtils.smoothstep(time / shot.seconds, 0, 1);
        beside(camera.position, car, shot.from.map((value, i) => mix(value, (shot.to ?? shot.from)[i], amount)));
        camera.position.y = Math.max(camera.position.y, ground.height(camera.position.x, camera.position.z) + ABOVE_GROUND);
      }
      beside(target, car, shot.look);
      // The car leaves room for the menu below it, and on wide screens for the
      // name of the game on the left.
      camera.fov = shot.fov;
      leaveRoom(camera, target, carAside, carUp);
    },
  };
}

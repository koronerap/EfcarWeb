// The moment after the finish of an event: the car rolls out by itself while the
// camera swings from behind it to its front. The result opens after that.
import * as THREE from 'three';
import { data } from '../data/index.js';
import { rollOut } from './autopilot.js';
import { ground } from './footing.js';
import { mix, radians, wrapAngle } from './math.js';
import { leaveRoom } from './showcase.js';

export function createFinish({ calm }) {
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 1200);
  const focus = new THREE.Vector3();
  const target = new THREE.Vector3();
  let time = 0;
  let from; // Where the camera of the drive was, seen from the car.
  let side = 1; // The camera passes the car where the road has more room.
  let direction = 0;
  let reach = 1; // Shorter where the full distance would leave the road.
  let stopAt = 0;

  const finish = {
    camera,
    focus, // Where the picture stays clear at speed.
    active: false,
    get over() {
      return time >= data.finish.seconds;
    },
    // `inward` points from the car to the middle of the road.
    begin(car, track, place, inward, last) {
      const [x, z] = [last.position.x - car.x, last.position.z - car.z];
      direction = car.heading;
      from = {
        angle: wrapAngle(Math.atan2(x, z) - direction - Math.PI),
        distance: Math.max(Math.hypot(x, z), data.finish.room.closest),
        height: last.position.y - car.y,
        fov: last.fov,
      };
      side = inward.x * Math.cos(direction) - inward.z * Math.sin(direction) > 0 ? -1 : 1;
      time = 0;
      reach = 1;
      const room = track.lap ? Infinity : track.length - place.along - data.finish.shot.distance * 2;
      stopAt = place.along + Math.min(data.finish.roll.metres, room);
      finish.active = true;
    },
    end() {
      finish.active = false;
    },
    skip() {
      if (time >= data.finish.skipAfter) time = Math.max(time, data.finish.seconds);
    },
    input: (car, track, place, driving) => rollOut(car, track, place, driving, { driver: data.showcase.driver, metres: stopAt - place.along, slowest: data.finish.roll.slowestBrake }),
    // `edge` tells how far a spot is outside the road, negative on it.
    update(car, edge, dt) {
      const { seconds, shot, room } = data.finish;
      time += dt;
      const amount = calm ? 1 : THREE.MathUtils.smootherstep(time / seconds, 0, 1);
      const after = calm ? 0 : Math.max(0, time - seconds) * radians(shot.turnPerSecond);
      direction += wrapAngle(car.heading - direction) * (1 - Math.exp(-shot.followRate * dt));
      const angle = direction + Math.PI + mix(from.angle, side * radians(shot.angle), amount) + side * after;
      const distance = mix(from.distance, shot.distance, amount);
      const spot = (share) => [car.x + Math.sin(angle) * distance * share, car.z + Math.cos(angle) * distance * share];
      let wanted = 1;
      while (wanted * distance > room.closest && edge(...spot(wanted)) > -room.fromKerb) wanted -= 0.05;
      reach += (wanted - reach) * (1 - Math.exp(-room.rate * dt));
      const [x, z] = spot(reach);
      camera.position.set(x, Math.max(car.y + mix(from.height, shot.height, amount), ground.height(x, z) + room.aboveGround), z);
      focus.set(car.x, car.y + shot.look, car.z);
      camera.fov = mix(from.fov, shot.fov, amount);
      // Room for the menu below and for the score on the left.
      leaveRoom(camera, target.copy(focus), shot.carAside * amount, shot.carUp * amount);
    },
  };
  return finish;
}

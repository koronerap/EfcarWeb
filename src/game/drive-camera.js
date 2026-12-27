// The camera while driving. camera.json lists its views: some follow behind the
// car, hang back and swing wide, the others ride on it, such as the eyes of the driver.
import * as THREE from 'three';
import { data } from '../data/index.js';
import { settings } from '../settings.js';
import { driftAngle } from './driving.js';
import { ground } from './footing.js';
import { clamp, mix, radians, wrapAngle } from './math.js';
import { createSpring } from './spring.js';
import { vehicle } from './vehicles.js';

const FAR_AHEAD = 40; // Metres to the point a riding camera drives toward.

// Smooth noise from a few sine waves, between -1 and 1.
const wobble = (time, seed) => (Math.sin(time * 1.0 + seed * 12.9) + Math.sin(time * 1.73 + seed * 4.1) + Math.sin(time * 2.51 + seed * 7.7)) / 3;

// `body` is the part of the car that leans, for the views that ride on it.
export function createDriveCamera({ body, calm = false }) {
  const { views } = data.camera;
  const camera = new THREE.PerspectiveCamera(60, 1, 0.3, 1200);
  const focus = new THREE.Vector3();
  const forward = new THREE.Vector3();
  let name = Object.keys(views)[0];
  const yaw = createSpring();
  const distance = createSpring();
  const gaze = createSpring(); // How far a riding camera looks away from the nose.
  const sway = createSpring();
  const roll = createSpring();
  const close = createSpring(); // How far the camera has come down to a sliding car.
  const climb = createSpring(); // The slope the camera follows, a moment after the car.
  const fov = createSpring(views[name].fov);
  let time = 0;
  let jolt = 0;
  let glance = 0;

  function follow(car, view, tuning, corner, dt) {
    // Looking partly along the path shows the car from the side in a drift.
    const wanted = car.heading - driftAngle(car) * tuning.travelBias;
    yaw.step(yaw.value + wrapAngle(wanted - yaw.value), tuning.followRate, tuning.followDamping, dt);
    const pull = clamp(car.acceleration / vehicle.driving.engine.acceleration, -1.5, 2) * tuning.accelerationPull + (car.boosting ? tuning.nitroPull : 0);
    // In a drift it comes down and closer, and leans into the slide.
    const slide = calm ? 0 : car.looseness * clamp(Math.abs(driftAngle(car)) / radians(tuning.drift.fullAt), 0, 1);
    close.step(slide, tuning.drift.rate, 1, dt);
    distance.step(view.distance * (1 - tuning.drift.closer * close.value) + pull, tuning.pullRate, 0.8, dt);
    sway.step(corner * tuning.sway, tuning.swayRate, 0.75, dt);
    roll.step(corner * radians(tuning.roll + tuning.drift.roll * close.value), tuning.swayRate, 0.75, dt);

    const x = Math.sin(yaw.value);
    const z = Math.cos(yaw.value);
    // Along the nose of the car it goes up, straight across the slope it does not.
    climb.step(Math.tan(car.pitch) * Math.cos(yaw.value - car.heading) + Math.tan(car.roll) * Math.sin(yaw.value - car.heading), tuning.climbRate, 1, dt);
    camera.position.set(car.x - x * distance.value + z * sway.value, 0, car.z - z * distance.value - x * sway.value);
    camera.position.y = Math.max(car.y + view.height * (1 - tuning.drift.lower * close.value) - climb.value * distance.value, ground.height(camera.position.x, camera.position.z) + tuning.aboveGround);
    camera.lookAt(car.x + x * view.lookAhead, car.y + view.lookHeight + climb.value * view.lookAhead, car.z + z * view.lookAhead);
    camera.rotateZ(roll.value);
    focus.set(car.x, car.y + 0.7, car.z);
  }

  function ride(car, view, tuning, corner, dt) {
    // From the eyes of the driver or from the foot of the windscreen.
    const { front, height } = vehicle.body.windscreen;
    const [x, y, z] = view.fromEyes ? data.interiors[vehicle.name].eyes : [0, height, front];
    // The head leans out of the corner and forward under braking.
    sway.step(-corner * view.sway, tuning.swayRate, 0.75, dt);
    distance.step(clamp(car.acceleration / vehicle.driving.engine.braking, -1, 1) * view.nod, tuning.pullRate, 0.8, dt);
    gaze.step(-driftAngle(car) * view.lookIntoDrift - radians(view.glance) * glance, tuning.followRate, 1, dt);
    body.updateWorldMatrix(true, false);
    body.localToWorld(camera.position.set(x + view.aside + sway.value, y + view.above, z + view.ahead - distance.value));

    const looking = car.heading + gaze.value;
    const down = radians(view.lookDown) - car.pitch * Math.cos(gaze.value);
    camera.lookAt(forward.set(Math.sin(looking) * Math.cos(down), -Math.sin(down), Math.cos(looking) * Math.cos(down)).add(camera.position));
    camera.rotateZ(-body.rotation.z * view.lean - car.roll * Math.cos(gaze.value));
    focus.set(car.x + Math.sin(car.travel) * FAR_AHEAD, camera.position.y, car.z + Math.cos(car.travel) * FAR_AHEAD);
  }

  function snap(car) {
    const view = views[name];
    yaw.set(car.heading);
    distance.set(view.distance ?? 0);
    gaze.set(-driftAngle(car) * (view.lookIntoDrift ?? 0));
    sway.set(0);
    roll.set(0);
    close.set(0);
    climb.set(Math.tan(car.pitch));
    fov.set(view.fov);
    jolt = 0;
  }

  return {
    camera,
    focus, // Where the picture stays clear at speed.
    get view() {
      return name;
    },
    // Jumps to its place after the car is moved.
    snap,
    // Another of the views in camera.json.
    use(next, car) {
      if (next === name || !views[next]) return;
      name = next;
      snap(car);
    },
    // With `beside` the driver turns to whoever sits there, from 0 to 1.
    update(car, dt, beside = 0) {
      glance = calm ? 0 : beside;
      const { shake, ...tuning } = data.camera;
      const view = views[name];
      const speed = clamp(Math.abs(car.speed) / vehicle.driving.engine.maxSpeed, 0, 1.4);
      const corner = clamp((car.turnRate * car.speed) / vehicle.driving.drift.corneringForce, -1, 1);
      const wider = speed * tuning.speedFov + car.intensity * tuning.driftFov + (car.boosting ? tuning.nitroFov : 0);
      fov.step(view.fov + wider * view.widening, tuning.fovRate, 0.7, dt);
      (view.distance ? follow : ride)(car, view, tuning, corner, dt);

      // Speed, sliding tyres and nitro rumble. Hits add a jolt that dies away.
      time += dt;
      jolt = Math.max(clamp(car.impact / shake.impactSpeed, 0, 1), jolt - dt / shake.impactSeconds);
      const slide = car.looseness * Math.abs(Math.sin(driftAngle(car)));
      const rumble = speed * speed * shake.speed + slide * speed * shake.drift + (car.boosting ? shake.nitro : 0);
      const strength = (rumble + jolt * jolt * shake.impact) * settings.shake * view.shaking;
      const beat = time * shake.frequency;
      camera.rotateX(radians(wobble(beat, 1) * strength));
      camera.rotateY(radians(wobble(beat, 2) * strength * 0.7));
      camera.rotateZ(radians(wobble(beat * 0.8, 3) * strength * 0.9));
      camera.position.y += wobble(beat, 4) * strength * 0.03;

      camera.fov = calm ? mix(view.fov, fov.value, 0.4) : fov.value;
      camera.updateProjectionMatrix();
    },
  };
}

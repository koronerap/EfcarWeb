// The part Tolga leaves on the bonnet. It rides along until the car slides, then it
// flies off and stays behind on the road.
import * as THREE from 'three';
import { data } from '../data/index.js';
import { ground } from '../game/footing.js';
import { vehicle } from '../game/vehicles.js';
import { loadPlace } from './place.js';

const LOOK = 0.09; // Metres between two looks at the shape of the car, about half the part.
const STEEPEST = 0.35; // Radians a bonnet may lean.
const NEARER = 0.25; // How much a place within reach of the bumper counts, per metre.

// The flattest place in front of the windscreen, in the coordinates of the body.
export function bonnetSpot({ body }) {
  body.updateWorldMatrix(true, true);
  const shown = [];
  const collect = (object) => {
    if (!object.visible) return;
    if (object.isMesh) shown.push(object);
    object.children.forEach(collect);
  };
  body.children.forEach(collect);
  const ray = new THREE.Raycaster();
  ray.layers.enableAll(); // The car may be hidden for a shot from inside.
  const point = new THREE.Vector3();
  const down = new THREE.Vector3(0, -1, 0).transformDirection(body.matrixWorld);
  const height = (x, z) => {
    ray.set(body.localToWorld(point.set(x, 3, z)), down);
    const [hit] = ray.intersectObjects(shown, false);
    return hit ? body.worldToLocal(hit.point).y : -Infinity;
  };
  const look = (z) => {
    const [middle, front, back, left, right] = [height(0, z), height(0, z + LOOK), height(0, z - LOOK), height(LOOK, z), height(-LOOK, z)];
    const lean = Math.atan2(back - front, 2 * LOOK);
    // It stands on the highest place under it.
    return { x: 0, y: Math.max(middle, left, right, (front + back) / 2), z, lean, uneven: Math.abs(lean) + (Math.abs(front + back - 2 * middle) + Math.abs(left + right - 2 * middle)) * 4 };
  };
  const { halfLength, windscreen } = vehicle.body;
  let best = { uneven: Infinity };
  for (let z = halfLength - 0.3; z > windscreen.front + LOOK * 2; z -= LOOK) {
    const spot = look(z);
    spot.uneven += (halfLength - z) * NEARER;
    if (Math.abs(spot.lean) < STEEPEST && spot.uneven < best.uneven) best = spot;
  }
  // A car without a bonnet carries it on the roof.
  return best.uneven < Infinity ? best : look(0);
}

export function createLoosePart(scene, model) {
  const velocity = new THREE.Vector3();
  let box;
  let loading;
  let state = 'away'; // on: rides along, flying, lies, away
  let slid = 0;
  let shown = false;

  function put() {
    if (!box || !shown) return;
    const { x, y, z, lean } = bonnetSpot(model);
    model.body.add(box);
    box.position.set(x, y, z);
    box.rotation.set(lean, 0.25, 0);
    box.visible = true;
    state = 'on';
    slid = 0;
  }

  return {
    get state() {
      return state;
    },
    // What the paint must not mirror, since it is too close.
    get shapes() {
      return box ? [box] : [];
    },
    show(wanted) {
      shown = wanted;
      state = 'away';
      if (box) box.visible = false;
      if (!wanted) return;
      loading ??= loadPlace('partBox').then((loaded) => (box = loaded), (error) => {
        loading = undefined; // The next try loads it again.
        console.error(error);
      });
      loading.then(put);
    },
    // Tells the moment it leaves the car.
    update(car, dt) {
      if (state === 'on') {
        const { slideSeconds, hitSpeed, up, outward } = data.missions.part;
        slid = car.looseness > 0.5 ? slid + dt : 0;
        if (slid < slideSeconds && car.impact < hitSpeed) return false;
        scene.attach(box);
        // To the outside of the slide, a little slower than the car.
        const side = Math.sign(Math.sin(car.travel - car.heading)) || 1;
        velocity.set(Math.sin(car.travel), 0, Math.cos(car.travel)).multiplyScalar(car.speed * 0.8);
        velocity.add(new THREE.Vector3(Math.cos(car.heading) * side * outward, up, -Math.sin(car.heading) * side * outward));
        state = 'flying';
        return true;
      }
      if (state !== 'flying') return false;
      velocity.y -= 9.81 * dt;
      box.position.addScaledVector(velocity, dt);
      box.rotation.x += velocity.length() * 0.5 * dt;
      box.rotation.z += velocity.length() * 0.3 * dt;
      const floor = ground.height(box.position.x, box.position.z);
      if (box.position.y > floor || velocity.y > 0) return false;
      box.position.y = floor + 0.01;
      velocity.multiplyScalar(0.55).setY(-velocity.y * 0.35);
      if (velocity.length() < 1.2) {
        box.rotation.set(0, box.rotation.y, 0);
        state = 'lies';
      }
      return false;
    },
  };
}

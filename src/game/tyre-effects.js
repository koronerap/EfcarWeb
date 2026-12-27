// Skid marks and tyre smoke from the rear wheels.
import * as THREE from 'three';
import { data, onDataChange } from '../data/index.js';
import { driftAngle } from './driving.js';
import { ground } from './footing.js';
import { rearWheels } from './car-model.js';
import { clamp, radians } from './math.js';
import { createPuffs, shineOnPuffs } from './puffs.js';
import { vehicle } from './vehicles.js';

const SKID_HEIGHT = 0.012;
const SKID_STEP = 0.25;

// Wheels that spin as the car pulls away, or lock as it stops hard.
export function wheelspin(car, input) {
  const { launch, lockUp } = data.world.skid;
  if (input.throttle > 0.9 && car.speed > 0.2 && car.speed < launch.below && car.acceleration > 0) return launch.amount * (1 - car.speed / launch.below) ** 0.5;
  return input.brake > 0.8 && car.speed > lockUp.above ? lockUp.amount : 0;
}

function slideAmount(car, input) {
  const spinning = wheelspin(car, input);
  if (Math.abs(car.speed) < 2) return spinning;
  const sideways = clamp(Math.abs(driftAngle(car)) / radians(30), 0, 1) * car.looseness;
  return Math.max(sideways, input.handbrake ? 0.7 : 0, spinning);
}

function wheelPositions(car) {
  const sin = Math.sin(car.heading);
  const cos = Math.cos(car.heading);
  return rearWheels.map(({ x, z }) => ({ x: car.x + x * cos + z * sin, z: car.z - x * sin + z * cos }));
}

function createSkidMarks() {
  const material = new THREE.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    // Keeps distant marks clearly above the ground.
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  let count = 0;
  let next = 0;
  let trails;

  function applyData() {
    const { skid } = data.world;
    material.color.set(skid.color);
    material.opacity = skid.opacity;
    if (count === skid.segments) return;
    count = skid.segments;
    next = 0;
    trails = [null, null];
    const index = [];
    for (let i = 0; i < count; i++) index.push(...[0, 1, 2, 2, 1, 3].map((corner) => i * 4 + corner));
    mesh.geometry.dispose();
    mesh.geometry = new THREE.BufferGeometry();
    mesh.geometry.setIndex(index);
    mesh.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 12), 3));
    mesh.geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(count * 16).fill(1), 4));
  }
  applyData();
  onDataChange('world', applyData);

  return {
    mesh,
    clear() {
      trails = [null, null];
      mesh.geometry.attributes.position.array.fill(0);
      mesh.geometry.attributes.position.needsUpdate = true;
    },
    update(car, wheels, amount) {
      const { position, color } = mesh.geometry.attributes;
      wheels.forEach((wheel, side) => {
        const last = trails[side];
        if (amount < 0.1) {
          trails[side] = null;
          return;
        }
        if (!last) {
          trails[side] = { ...wheel, alpha: 0 };
          return;
        }
        const dx = wheel.x - last.x;
        const dz = wheel.z - last.z;
        const length = Math.hypot(dx, dz);
        if (length < SKID_STEP) return;
        // Marks widen as the tyre turns sideways to its path.
        const half = (data.world.skid.width * (1 + Math.abs(Math.sin(driftAngle(car))) * 0.6)) / 2;
        const ox = (dz / length) * half;
        const oz = (-dx / length) * half;
        const start = last.edge ?? [last.x + ox, last.z + oz, last.x - ox, last.z - oz];
        const edge = [wheel.x + ox, wheel.z + oz, wheel.x - ox, wheel.z - oz];
        [[start[0], start[1], last.alpha], [start[2], start[3], last.alpha], [edge[0], edge[1], amount], [edge[2], edge[3], amount]].forEach(([x, z, alpha], corner) => {
          position.setXYZ(next * 4 + corner, x, ground.height(x, z) + SKID_HEIGHT, z);
          color.setW(next * 4 + corner, alpha);
        });
        next = (next + 1) % count;
        trails[side] = { ...wheel, alpha: amount, edge };
        position.needsUpdate = color.needsUpdate = true;
      });
    },
  };
}

const tail = new THREE.Vector3();

export function createTyreEffects(scene) {
  const skids = createSkidMarks();
  const smoke = createPuffs(() => data.world.smoke);
  const spray = createPuffs(() => data.atmosphere.spray);
  scene.add(skids.mesh, smoke.mesh, spray.mesh);
  return {
    // Marks lie on the ground and must not appear in its reflection.
    groundMarks: skids.mesh,
    clouds: [smoke.mesh, spray.mesh],
    dyeSmoke: smoke.dye,
    clear() {
      skids.clear();
      smoke.clear();
      spray.clear();
    },
    update(car, input, wet, dt) {
      const { taillight, colors } = data.car;
      const { halfLength } = vehicle.body;
      tail.set(car.x - Math.sin(car.heading) * halfLength, car.y + 0.6, car.z - Math.cos(car.heading) * halfLength);
      shineOnPuffs(tail, colors.taillight, taillight.onSmoke * (input.brake > 0 && car.speed > 0 ? 1 : 0.4));
      const amount = slideAmount(car, input);
      const wheels = wheelPositions(car);
      skids.update(car, wheels, amount);
      const velocity = { x: Math.sin(car.travel) * car.speed, y: 0, z: Math.cos(car.travel) * car.speed };
      const behind = (n) => ({ x: wheels[n % 2].x, y: ground.height(wheels[n % 2].x, wheels[n % 2].z) + 0.25, z: wheels[n % 2].z });
      smoke.stream(behind, velocity, amount * (1 - wet * data.atmosphere.spray.lessSmoke), dt);
      smoke.update(scene.fog.density, dt);
      const { from, full } = data.atmosphere.spray;
      spray.stream(behind, velocity, wet * clamp((Math.abs(car.speed) - from) / (full - from), 0, 1), dt);
      spray.update(scene.fog.density, dt);
    },
  };
}

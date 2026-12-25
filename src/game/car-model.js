// The car made in Blender. It faces +z and its left side is +x. Objects are
// named <slot>_<variant>, and data.car.parts chooses the variant of each slot.
// Every vehicle has its own body, while wheels, brakes and exhausts are shared.
import * as THREE from 'three';
import { data, onDataChange } from '../data/index.js';
import { loadModel } from '../models.js';
import { addPattern, addWeave } from './car-paint.js';
import { driftAngle } from './driving.js';
import { clamp, radians } from './math.js';
import { createNeon } from './neon.js';
import { createNumberPlate } from './number-plate.js';
import { createSpring } from './spring.js';
import { STORY_VEHICLE, setVehicle, vehicle } from './vehicles.js';

const WHEEL = { radius: 0.32, width: 0.22 }; // As modelled.
const LAMP = { front: 0.62, rear: 0.73, ahead: 0.15, behind: 0.1 }; // Where the light starts, from the ends of the car.
const UNCUT = 1e4; // Metres below the road, where the cut takes nothing away.
const NONE = 'none'; // Slots that may stay empty offer this as well.
const OPTIONAL = ['spoiler', 'fenders', 'roof'];
export const rearWheels = [{}, {}]; // Left and right, on the car.

function createMaterials() {
  const solid = (options) => new THREE.MeshStandardMaterial(options);
  const glow = (options) => new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false, ...options });
  const materials = {
    paint: solid(),
    glass: solid(),
    rim: solid(),
    trim: solid({ roughness: 0.75 }),
    carbon: solid(),
    tyre: solid({ roughness: 0.9 }),
    metal: solid({ roughness: 0.3, metalness: 0.8 }),
    pipe: solid({ roughness: 0.4, metalness: 0.6, side: THREE.DoubleSide }),
    disc: solid({ roughness: 0.4, metalness: 0.7 }),
    caliper: solid({ roughness: 0.5 }),
    plate: solid({ roughness: 0.6 }),
    leather: solid({ roughness: 0.7 }),
    signal: solid({ roughness: 0.3 }),
    reflector: solid({ roughness: 0.3 }),
    headlight: solid({ emissiveIntensity: 4 }),
    taillight: solid({ roughness: 0.3 }),
    flame: glow({ opacity: 0.55 }),
    core: glow(),
  };
  for (const [name, material] of Object.entries(materials)) material.name = name;
  return materials;
}

function paint(materials, colors, finish) {
  for (const [name, color] of Object.entries(colors)) materials[name]?.color.set(color);
  for (const [name, { roughness, metalness }] of Object.entries(finish)) Object.assign(materials[name], { roughness, metalness });
  for (const name of ['headlight', 'taillight']) materials[name].emissive.set(colors[name]);
}

export async function createCarModel() {
  const materials = createMaterials();
  // Keeps only what is ahead of the windscreen while the driver looks out.
  const cut = new THREE.Plane();
  for (const material of Object.values(materials)) material.clippingPlanes = [cut];
  const plain = createMaterials(); // For the pictures of single parts.
  const inside = createMaterials(); // For the parts the driver sees from the cockpit.
  const setPattern = addPattern(materials.paint);
  const setWeave = [materials, plain, inside].map((set) => addWeave(set.carbon));
  const neon = createNeon();

  const root = new THREE.Group();
  const body = new THREE.Group();
  const exhausts = new THREE.Group(); // Moves to the tail of each vehicle.
  body.add(exhausts);
  root.add(body);
  const wheels = [];
  for (const front of [true, false]) {
    for (const side of [1, -1]) {
      const mount = new THREE.Group();
      const spinner = new THREE.Group();
      mount.add(spinner);
      root.add(mount);
      wheels.push({ mount, spinner, side, front });
    }
  }

  // Wheels and brakes exist once in the file and are repeated on all corners.
  const shared = { wheels: {}, brakes: {}, exhaust: {} }; // Slot, variant, then the objects that show it.
  const bodies = {}; // The same for the slots each vehicle has for itself.
  async function addVehicle(name) {
    const { model } = await loadModel(data.vehicles[name].model);
    model.traverse((object) => {
      if (object.isMesh) object.material = materials[object.material.name];
    });
    const group = new THREE.Group();
    const variants = {};
    for (const part of [...model.children]) {
      const [slot, variant] = part.name.split('_');
      const onWheels = { wheels: 'spinner', brakes: 'mount' }[slot];
      const objects = onWheels ? wheels.map((wheel) => wheel[onWheels].add(part.clone()).children.at(-1)) : [part];
      if (onWheels) objects.forEach((object, i) => (object.scale.x = wheels[i].side));
      else (slot === 'exhaust' ? exhausts : group).add(part);
      const slots = shared[slot] ?? (variants[slot] ??= {});
      slots[variant] = objects;
    }
    bodies[name] = { group, variants, setPlate: createNumberPlate(variants.plate.stock[0]) };
  }
  await addVehicle(STORY_VEHICLE);
  const variantsOf = (name, slot) => shared[slot] ?? bodies[name].variants[slot];

  // Flames start inside the pipes of each exhaust.
  const cone = new THREE.ConeGeometry(1, 1, 8, 1, true).translate(0, 0.5, 0).rotateX(-Math.PI / 2);
  const flames = [];
  for (const [exhaust] of Object.values(shared.exhaust)) {
    for (const tip of exhaust.children.filter((child) => child.name.startsWith('flame'))) {
      for (const [part, width, reach] of [['flame', 1, 1], ['core', 0.5, 0.5]]) {
        const mesh = new THREE.Mesh(cone, materials[part]);
        mesh.position.copy(tip.position);
        mesh.quaternion.copy(tip.quaternion);
        mesh.renderOrder = 2;
        mesh.visible = false;
        exhaust.add(mesh);
        flames.push({ mesh, radius: tip.scale.x * width, reach });
      }
    }
  }

  // Hidden variants stay in the scene, so changing a part needs no loading.
  let worn = {};
  function wear(parts) {
    worn = parts;
    for (const [slot, chosen] of Object.entries(parts)) {
      for (const [variant, objects] of Object.entries(variantsOf(vehicle.name, slot))) for (const object of objects) object.visible = variant === chosen;
    }
  }

  const beam = new THREE.SpotLight(0xffffff, 1, 1, 0.62, 0.75, 1.6);
  const glow = new THREE.SpotLight(0xffffff, 1, 7, 1.1, 1, 1.5);
  root.add(beam, beam.target, glow, glow.target);

  let design; // A car from the garage. Without one it is the car of the story.
  let stance;
  let flameColor;
  let flamesShown = false;
  function applyData() {
    const { car } = data;
    setVehicle(design?.vehicle ?? STORY_VEHICLE);
    const { halfLength, halfWidth, frontAxle, rearAxle, frontWheelX, rearWheelX, wheelRadius, exhaustBack, lift: raised } = vehicle.body;
    for (const [name, { group }] of Object.entries(bodies)) {
      if (name === vehicle.name) body.add(group);
      else group.removeFromParent();
    }
    exhausts.position.set(0, raised, -exhaustBack);
    beam.position.set(0, LAMP.front + raised, halfLength + LAMP.ahead);
    beam.target.position.set(0, 0.1, halfLength + 12);
    glow.position.set(0, LAMP.rear + raised, -halfLength - LAMP.behind);
    glow.target.position.set(0, 0, -halfLength - 2);

    const finish = design ? { ...car.finish, paint: data.garage.finishes[design.finish] } : car.finish;
    const colors = { ...car.colors, flame: car.flame.color, ...design?.colors };
    paint(materials, colors, finish);
    paint(inside, colors, finish);
    setPattern(data.garage.patterns[design?.pattern ?? car.pattern], colors.pattern, finish.paint.edge);
    for (const set of setWeave) set(car.weave);
    bodies[vehicle.name].setPlate(design?.plate ?? car.plate, colors.trim);
    neon.set(colors.neon, car.neon, halfWidth * 2, halfLength * 2);
    beam.color.set(colors.headlight);
    beam.intensity = car.headlight.strength;
    beam.distance = car.headlight.range;
    flameColor = colors.flame;
    materials.core.color.set(car.flame.core);
    wear({ ...car.parts, ...design?.parts });

    // The tops of leaning wheels point inward and their lower edge stays on the road.
    stance = { ...car.stance, ...design?.stance };
    const size = wheelRadius / WHEEL.radius;
    for (const { mount, side, front } of wheels) {
      const camber = radians(front ? stance.frontCamber : stance.rearCamber);
      mount.rotation.order = 'YXZ';
      mount.rotation.z = side * camber;
      mount.scale.setScalar(size);
      mount.position.x = side * ((front ? frontWheelX : rearWheelX) + stance.track);
      mount.position.y = size * (WHEEL.radius * Math.cos(camber) + (WHEEL.width / 2) * Math.sin(camber));
      mount.position.z = front ? frontAxle : rearAxle;
    }
    rearWheels.forEach((wheel, i) => Object.assign(wheel, { x: (i ? -1 : 1) * (rearWheelX + stance.track), z: rearAxle }));
  }
  applyData();
  onDataChange('car', applyData);
  onDataChange('garage', applyData);
  onDataChange('vehicles', applyData);

  const roll = createSpring();
  const pitch = createSpring();
  const lift = createSpring();
  let time = 0;
  let steering = 0;
  let cutOpen = false;
  return {
    root,
    body, // Leans on the wheels.
    get worn() {
      return worn;
    },
    // How far the front wheels are turned, 1 is all the way to the left.
    get steering() {
      return steering;
    },
    // Seen from the driver's seat the cabin gives way to the cockpit.
    cutAway(inside) {
      cutOpen = inside;
      if (!cutOpen) return cut.setComponents(0, 1, 0, UNCUT);
      body.updateWorldMatrix(true, false);
      cut.setComponents(0, 0, 1, -vehicle.body.windscreen.front).applyMatrix4(body.matrixWorld);
    },
    neon: neon.mesh, // Lies on the road, so it is not part of the car.
    get design() {
      return design;
    },
    // `look` is a car of the garage. Nothing means the car of the story.
    dress(look) {
      design = look;
      applyData();
    },
    // Lights the flames of a parked car, to show their colour.
    showFlames(shown) {
      flamesShown = shown;
    },
    // A copy of one part, in place on the car, with paint that shows its shape.
    samplePart(name, slot, variant) {
      const { car, garage } = data;
      paint(plain, { ...car.colors, paint: garage.photo.paint, carbon: garage.photo.carbon }, { ...car.finish, paint: garage.finishes.metallic });
      const part = variantsOf(name, slot)[variant][0].clone();
      part.visible = true;
      for (const child of [...part.children]) if ([materials.flame, materials.core].includes(child.material)) part.remove(child);
      part.traverse((object) => {
        if (object.isMesh) object.material = plain[object.material.name];
      });
      return part;
    },
    // Loads what the garage needs beside the car of the story.
    async addVehicles() {
      await Promise.all(Object.keys(data.vehicles).filter((name) => !bodies[name]).map(addVehicle));
    },
    // A copy of what the car wears in a slot. It is not cut away for the driver.
    copyForDriver(slot) {
      const copy = variantsOf(vehicle.name, slot)[worn[slot]][0].clone();
      copy.traverse((object) => {
        if (object.isMesh) object.material = inside[object.material.name];
        object.castShadow = object.receiveShadow = false;
      });
      return copy;
    },
    // Every variant a slot of this vehicle can take.
    choices: (name) => Object.fromEntries(Object.keys(data.car.parts).map((slot) => [slot, [...(OPTIONAL.includes(slot) ? [NONE] : []), ...Object.keys(variantsOf(name, slot))]])),
    update(car, input, dt) {
      const tuning = data.car;
      root.position.set(car.x, 0, car.z);
      root.rotation.y = car.heading;
      neon.mesh.position.x = car.x;
      neon.mesh.position.z = car.z;
      neon.mesh.rotation.y = car.heading;

      const { maxSpeed, braking } = vehicle.driving.engine;
      const sideways = THREE.MathUtils.clamp((car.turnRate * car.speed) / vehicle.driving.grip.corneringForce, -1, 1);
      const { suspension } = tuning;
      if (car.impact > 1) {
        const kick = clamp(car.impact / 10, 0, 1) * suspension.impactKick;
        roll.velocity += kick * (Math.random() < 0.5 ? -1 : 1);
        pitch.velocity += kick * 0.5;
      }
      // Uneven asphalt and hopping tyres keep the body alive.
      time += dt;
      const speed = clamp(Math.abs(car.speed) / maxSpeed, 0, 1);
      const slide = car.looseness * Math.abs(Math.sin(driftAngle(car)));
      const bumps = speed * suspension.roadBumps + slide * speed * suspension.slideShake;
      const shudder = Math.sin(time * 61) * 0.6 + Math.sin(time * 97 + 1) * 0.4;
      const { frequency, damping } = suspension;
      roll.step(sideways * radians(tuning.bodyRoll), frequency, damping, dt);
      pitch.step(clamp(-car.acceleration / braking, -1, 1) * radians(tuning.bodyPitch), frequency, damping, dt);
      lift.step(Math.sin(time * 23) * bumps * 0.5, frequency * 2, damping, dt);
      body.rotation.set(pitch.value + shudder * bumps * 0.25, 0, -roll.value + Math.sin(time * 71) * bumps * 0.35);
      // Leaning lifts the body as well, so no wheel is pushed through its arch.
      const lean = Math.abs(Math.sin(body.rotation.z)) * vehicle.body.frontWheelX + Math.abs(Math.sin(body.rotation.x)) * vehicle.body.frontAxle;
      body.position.y = stance.height + lift.value + shudder * bumps * 0.3 + lean * Math.min(1, suspension.cornerLift - stance.height * suspension.lowLift);

      // While sliding the front wheels point where the car is going.
      const limit = radians(tuning.maxWheelAngle);
      const steerAngle = THREE.MathUtils.clamp(car.steer * limit * 0.8 - driftAngle(car) * car.looseness, -limit, limit);
      steering = steerAngle / limit;
      for (const { mount, spinner, front } of wheels) {
        if (front) mount.rotation.y = steerAngle;
        const wheelSpeed = !front && input.handbrake ? 0 : car.speed + (front ? 0 : car.looseness * input.throttle * maxSpeed * 0.3);
        spinner.rotation.x += (wheelSpeed / vehicle.body.wheelRadius) * dt;
      }

      const stopping = input.brake > 0 && car.speed > 0;
      const strength = stopping ? tuning.taillight.braking : tuning.taillight.idle;
      materials.taillight.emissiveIntensity = strength;
      // While boosting, the flames light the road instead of the tail lights.
      const burning = car.boosting || flamesShown;
      if (burning) materials.flame.color.set(flameColor);
      glow.color.set(burning ? flameColor : tuning.colors.taillight);
      glow.intensity = burning ? tuning.flame.light : strength * tuning.taillight.glow;
      for (const { mesh, radius, reach } of flames) {
        mesh.visible = burning;
        mesh.scale.set(radius, radius, tuning.flame.length * reach * (0.75 + Math.random() * 0.5));
      }
    },
  };
}

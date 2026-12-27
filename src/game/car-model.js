// The car made in Blender. It faces +z and its left side is +x. Objects are
// named <slot>_<variant>, and data.car.parts chooses the variant of each slot.
// Every vehicle has its own body, while wheels, brakes and exhausts are shared.
import * as THREE from 'three';
import { data, onDataChange } from '../data/index.js';
import { loadModel } from '../models.js';
import { addRim } from '../picture/rim.js';
import { createBodyMotion } from './body-motion.js';
import { createCarLamps, findLamp } from './car-lamps.js';
import { addCoat } from './car-coat.js';
import { addPattern, addWeave } from './car-paint.js';
import { addBeads, addClearGlass, addLens, setLens, wetCar } from './car-surface.js';
import { driftAngle } from './driving.js';
import { radians } from './math.js';
import { stand } from './footing.js';
import { createSteering, shareAt } from './steering.js';
import { openCabin } from './open-cabin.js';
import { NEON_HEIGHT, createNeon } from './neon.js';
import { createNumberPlate } from './number-plate.js';
import { addSurroundings } from './surroundings.js';
import { STORY_VEHICLE, setVehicle, vehicle } from './vehicles.js';

const WHEEL = { radius: 0.32, width: 0.22 }; // As modelled.
const UNCUT = 1e4; // Metres below the road, where the cut takes nothing away.
const NONE = 'none'; // Slots that may stay empty offer this as well.
const OPTIONAL = ['spoiler', 'fenders', 'roof'];
const COATED = ['paint', 'glass', 'rim', 'carbon', 'taillight', 'trim'];
const MIRRORING = ['paint', 'glass', 'rim', 'carbon', 'metal', 'trim', 'pipe', 'plate', 'taillight'];
export const rearWheels = [{}, {}]; // Left and right, on the car.

function createMaterials() {
  const solid = (options) => new THREE.MeshStandardMaterial(options);
  const glow = (options) => new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false, ...options });
  const materials = {
    paint: solid(),
    glass: solid(),
    rim: solid(),
    trim: solid(),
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
    taillight: solid(),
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
  for (const material of Object.values(materials)) if (material.isMeshStandardMaterial) addRim(material, 'car');
  for (const name of MIRRORING) addSurroundings(materials[name]);
  const setCoat = Object.fromEntries(COATED.map((name) => [name, addCoat(materials[name])]));
  for (const name of ['paint', 'glass', 'carbon']) addBeads(materials[name]);
  addLens(materials.taillight);
  addClearGlass(materials.glass).transparent = true;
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
    const lamps = { head: findLamp(variants.headlights.stock[0], 'headlight'), tail: findLamp(variants.taillights.stock[0], 'taillight') };
    const shell = Object.fromEntries(variants.body.stock[0].children.map((mesh) => [mesh.material.name, mesh]));
    // Behind the front seats the lid stays as a shelf. The cockpit ends under it.
    const shelf = data.vehicles[name].driver ? Infinity : data.interiors[name].eyes[2] - data.car.windows.shelf;
    const top = openCabin(shell, shelf);
    bodies[name] = { group, variants, lamps, top, setPlate: createNumberPlate(variants.plate.stock[0]) };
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

  const lamps = createCarLamps(root, body);
  // The outermost pipes of the exhaust, left and right.
  const pipes = [new THREE.Vector3(), new THREE.Vector3()];
  function findPipes() {
    const [exhaust] = shared.exhaust[worn.exhaust];
    const tips = exhaust.children.filter(({ name }) => name.startsWith('flame')).sort((a, b) => b.position.x - a.position.x);
    [tips.at(0), tips.at(-1)].forEach((tip, i) => pipes[i].copy(tip.position).add(exhaust.position).add(exhausts.position));
  }

  // One can only look inside where there is something to see.
  let seats;
  let closed = false;
  function glaze() {
    const { glass } = materials;
    const clear = !closed && (seats || data.vehicles[vehicle.name].driver);
    glass.opacity = clear ? data.car.windows.opacity : 1;
    glass.depthWrite = !clear;
  }

  let takenOff = []; // Slots that stay empty while something lies in their place.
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

    const finish = design ? { ...car.finish, paint: data.garage.finishes[design.finish] } : car.finish;
    const colors = { ...car.colors, flame: car.flame.color, ...design?.colors };
    paint(materials, colors, finish);
    paint(inside, colors, finish);
    for (const [name, set] of Object.entries(setCoat)) set(finish[name].coat, finish[name].flakes);
    setPattern(data.garage.patterns[design?.pattern ?? car.pattern], colors.pattern, finish.paint.edge);
    for (const set of setWeave) set(car.weave);
    bodies[vehicle.name].setPlate(design?.plate ?? car.plate, colors.trim);
    setLens(car.taillight.lens);
    neon.set(colors.neon, car.neon, halfWidth * 2, halfLength * 2);
    lamps.place(bodies[vehicle.name].lamps, car.headlight, colors.headlight);
    flameColor = colors.flame;
    materials.core.color.set(car.flame.core);
    wear({ ...car.parts, ...design?.parts, ...Object.fromEntries(takenOff.map((slot) => [slot, NONE])) });
    findPipes();
    glaze();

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

  const motion = createBodyMotion();
  const steering = createSteering();
  let cutOpen = false;
  let throttleFor = 0; // Seconds on full throttle.
  let shifting = false;
  let popLeft = 0;
  let backfired = false;
  return {
    root,
    body, // Leans on the wheels.
    get worn() {
      return worn;
    },
    // The steering wheel and where the hands hold it.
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
    // Everything of the car that can be seen, without its lights.
    get shapes() {
      return [...body.children, ...wheels.map(({ mount }) => mount)].filter((object) => !object.isLight);
    },
    // Whether unburnt fuel just went off in the exhaust.
    get backfired() {
      return backfired;
    },
    // The outermost pipes, left and right, on the body.
    pipes,
    // How high the roof is over a place of the car.
    roofOver: (x, z) => bodies[vehicle.name].top(x, z),
    // The cockpit seen through the windows, or nothing while it is not there.
    setSeats(cockpit) {
      if (cockpit) body.add(cockpit);
      if (seats === cockpit) return;
      seats = cockpit;
      glaze();
    },
    // Dark windows, for a photo of a car whose cockpit was never loaded.
    closeWindows(shut) {
      closed = shut;
      if (seats) seats.visible = !shut;
      glaze();
    },
    wet: (weather, dt) => wetCar(weather.rain, data.effects.beads, dt),
    dimHeadlights: lamps.dim,
    neon: neon.mesh, // Lies on the road, so it is not part of the car.
    get design() {
      return design;
    },
    // `look` is a car of the garage. Nothing means the car of the story.
    dress(look) {
      design = look;
      applyData();
    },
    takeOff(slots) {
      takenOff = slots;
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
      stand(root, car);
      stand(neon.mesh, car);
      neon.mesh.position.y += NEON_HEIGHT;

      const { maxSpeed } = vehicle.driving.engine;
      const slide = car.looseness * Math.abs(Math.sin(driftAngle(car)));
      const pose = motion.update(car, tuning, vehicle, { slide, height: stance.height }, dt);
      body.rotation.set(pose.pitch, 0, pose.roll);
      body.position.y = stance.height + pose.lift;

      // While sliding the front wheels point where the car is going.
      const limit = radians(tuning.maxWheelAngle);
      const { steeringWheel } = tuning;
      steering.update(car.steer * shareAt(car.speed, steeringWheel) - (driftAngle(car) / limit) * car.looseness, steeringWheel, data.cockpit.wheel, dt);
      const steerAngle = steering.share(steeringWheel.lockDegrees) * limit;
      for (const { mount, spinner, front } of wheels) {
        if (front) mount.rotation.y = steerAngle;
        const wheelSpeed = !front && input.handbrake ? 0 : car.speed + (front ? 0 : car.looseness * input.throttle * maxSpeed * 0.3);
        spinner.rotation.x += (wheelSpeed / vehicle.body.wheelRadius) * dt;
      }

      const stopping = input.brake > 0 && car.speed > 0;
      const strength = stopping ? tuning.taillight.braking : tuning.taillight.idle;
      materials.taillight.emissiveIntensity = strength;
      // While boosting, the flames light the road instead of the tail lights.
      const { backfire } = data.particles;
      const shifts = car.shiftLeft > 0 && !shifting && car.gear >= backfire.fromGear;
      const lifts = input.throttle < 0.1 && throttleFor > backfire.liftAfterSeconds && car.speed > backfire.fromSpeed;
      shifting = car.shiftLeft > 0;
      throttleFor = input.throttle > 0.9 ? throttleFor + dt : 0;
      backfired = dt > 0 && !car.boosting && (shifts || lifts) && Math.random() < backfire.share;
      popLeft = backfired ? backfire.seconds : Math.max(0, popLeft - dt);
      const pops = popLeft > 0 && !car.boosting;
      const burning = car.boosting || flamesShown || pops;
      if (burning) materials.flame.color.set(pops ? backfire.color : flameColor);
      if (pops) lamps.shine(backfire.color, backfire.light, pipes);
      else if (burning) lamps.shine(flameColor, tuning.flame.light, pipes);
      else lamps.shine(tuning.colors.taillight, strength * tuning.taillight.glow);
      lamps.update();
      for (const { mesh, radius, reach } of flames) {
        mesh.visible = burning;
        mesh.scale.set(radius, radius, tuning.flame.length * reach * (pops ? backfire.size : 1) * (0.75 + Math.random() * 0.5));
      }
    },
  };
}

// The things tied on the roof of the car. The models stand on their own feet, here they
// are laid down, the mattress is bent over the roof and the ropes are pulled tight. What
// a crash shakes off flies ahead and stays behind on the road.
import * as THREE from 'three';
import { data, onDataChange } from '../data/index.js';
import { ground } from '../game/footing.js';
import { clamp, ease, radians } from '../game/math.js';
import { createSpring } from '../game/spring.js';
import { vehicle } from '../game/vehicles.js';
import { shapeLoad } from './load-shape.js';
import { loadPlace } from './place.js';

const PLANT = 'plant'; // Stays whatever happens.
const CORNER = 0.03; // Metres before and after a corner in which a rope bends.

// Lays a mesh along the line of the roof. `rest` keeps what it looked like flat.
function bend(mesh, rest, { under, slopeAt }) {
  const { position, normal } = mesh.geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    const [y, z] = [rest.position.getY(i), rest.position.getZ(i)];
    const slope = slopeAt(z);
    const long = Math.hypot(1, slope);
    position.setXYZ(i, rest.position.getX(i), under(z) + y / long, z - (y * slope) / long);
    const [ny, nz] = [rest.normal.getY(i), rest.normal.getZ(i)];
    normal.setXYZ(i, rest.normal.getX(i), (ny + nz * slope) / long, (nz - ny * slope) / long);
  }
  position.needsUpdate = normal.needsUpdate = true;
  mesh.geometry.computeBoundingSphere();
}

function ropeGeometry(line, z, radius) {
  const points = [];
  line.forEach(([x, y], i) => {
    const point = new THREE.Vector3(x, y, z);
    for (const other of [line[i - 1], line[i + 1]]) {
      if (!other) points.push(point.clone());
      else {
        const way = new THREE.Vector3(other[0] - x, other[1] - y, 0);
        points.push(point.clone().add(way.setLength(Math.min(CORNER, way.length() / 3))));
      }
    }
  });
  const path = new THREE.CatmullRomCurve3(points, false, 'centripetal');
  return new THREE.TubeGeometry(path, points.length * 6, radius, 7);
}

const FLAT = { under: () => 0, slopeAt: () => 0 };
const UP = new THREE.Vector3(0, 1, 0);
const GRAVITY = 9.81;
const FEEL = 0.6; // Metres before and after a thing on the road where the ground is felt.
const STILL = 0.4; // Metres per second at which a sliding thing stops.

export function createRoofLoad(scene, model) {
  const group = new THREE.Group();
  // Everything above the mattress leans to the outside together, ropes included.
  const swaying = new THREE.Group();
  swaying.matrixAutoUpdate = false;
  group.add(swaying);
  const lean = { x: createSpring(), z: createSpring() };
  const plantLean = { x: createSpring(), z: createSpring() };
  const before = { vx: 0, vz: 0 };
  let foot = 0; // How high the mattress is. What is below it does not lean.
  const targets = {}; // Where every thing belongs, since it comes down when another is gone.
  const loose = []; // Things that fell off.
  const ropes = data.load.ropes.map(() => new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ roughness: 0.9 })));
  for (const rope of ropes) rope.castShadow = rope.receiveShadow = true;
  swaying.add(...ropes);
  const holders = {}; // Stand on the roof and carry the models, laid down.
  const flat = new Map();
  let loading;
  let left = [];
  let shown = false;
  let ready = false;

  async function loadThings() {
    const models = await loadPlace('homeLoad');
    for (const name of [...data.load.order, PLANT]) {
      const holder = (holders[name] = new THREE.Group());
      holder.add(models.getObjectByName(name));
      (name === 'mattress' ? group : swaying).add(holder);
    }
    holders.mattress.traverse((object) => {
      if (object.isMesh) flat.set(object, object.geometry.clone().attributes);
    });
  }

  // `atOnce` puts everything in its place. Without it things sink there.
  function arrange(atOnce) {
    const spot = data.load.spots[vehicle.name];
    const shape = shapeLoad(model.roofOver, data.load, vehicle.body, spot);
    group.position.z = shape.z0;
    group.rotation.y = shape.turn;
    foot = shape.place(PLANT, left.filter((name) => name === 'mattress')).y;
    for (const [name, holder] of Object.entries(holders)) {
      if (!left.includes(name) && name !== PLANT) continue;
      if (name === 'mattress') continue;
      const { x, y, z, lift, lean: pitch } = shape.place(name, left);
      const { turn, scale = 1, shift = 0 } = data.load.things[name];
      targets[name] = { x, y, z, lean: pitch };
      if (atOnce) {
        holder.position.set(x, y, z);
        holder.rotation.set(pitch, 0, 0);
      }
      holder.children[0].position.set(0, lift, shift);
      holder.children[0].rotation.set(...turn.map(radians));
      holder.children[0].scale.setScalar(scale);
    }
    if (left.includes('mattress')) for (const [mesh, rest] of flat) bend(mesh, rest, shape);
    ropes.forEach((rope, i) => {
      rope.visible = left.length > 0;
      rope.geometry.dispose();
      const z = data.load.ropes[i];
      rope.geometry = ropeGeometry(shape.rope(z, left), z, data.load.rope.radius);
      rope.material.color.set(data.story.colors.rope);
    });
  }

  // Puts everything back that lies on the road.
  function collect() {
    loose.length = 0;
    for (const [name, holder] of Object.entries(holders)) {
      const home = name === 'mattress' ? group : swaying;
      if (holder.parent !== home) home.add(holder);
      holder.position.set(0, 0, 0);
      holder.rotation.set(0, 0, 0);
      holder.scale.setScalar(1);
    }
  }

  // Leans the load away from where the car is pushed.
  const push = new THREE.Vector3();
  function sway(car, dt) {
    const { perG, most, frequency, damping, plant } = data.load.sway;
    const [vx, vz] = [Math.sin(car.travel) * car.speed, Math.cos(car.travel) * car.speed];
    const [ax, az] = [(vx - before.vx) / dt / GRAVITY, (vz - before.vz) / dt / GRAVITY];
    Object.assign(before, { vx, vz });
    const [sin, cos] = [Math.sin(car.heading + group.rotation.y), Math.cos(car.heading + group.rotation.y)];
    push.set(ax * cos - az * sin, 0, ax * sin + az * cos);
    for (const axis of ['x', 'z']) {
      const target = clamp(-push[axis] * perG, -most, most);
      lean[axis].step(target, frequency, damping, dt);
      plantLean[axis].step(target * plant, frequency * 0.6, damping * 0.7, dt);
    }
    const [shearX, shearZ] = [Math.tan(radians(lean.x.value)), Math.tan(radians(lean.z.value))];
    swaying.matrix.set(1, shearX, 0, -foot * shearX, 0, 1, 0, 0, 0, shearZ, 1, -foot * shearZ, 0, 0, 0, 1);
    swaying.matrixWorldNeedsUpdate = true;
  }

  // One thing on its way over the road. `inside` tells whether a place is on it.
  const normal = new THREE.Vector3();
  const turned = new THREE.Quaternion();
  function fly(thing, inside, dt) {
    const { holder, velocity } = thing;
    const { spin, bounce, grip } = data.load.fall;
    const next = holder.position.clone().addScaledVector(velocity, dt);
    if (!inside(next.x, next.z)) {
      velocity.x = velocity.z = 0; // The kerb or a wall stops it.
      next.setX(holder.position.x).setZ(holder.position.z);
    }
    holder.position.copy(next);
    const at = (x, z) => ground.height(next.x + x, next.z + z);
    const floor = ground.height(next.x, next.z);
    if (!thing.down) {
      velocity.y -= GRAVITY * dt;
      thing.turn += thing.spin * spin * dt;
      holder.quaternion.setFromAxisAngle(UP, thing.heading + thing.turn).multiply(turned.setFromAxisAngle(thing.axis, Math.sin(Math.min(1, thing.air * 1.6) * Math.PI) * 0.5));
      thing.air += dt;
      if (next.y > floor || velocity.y > 0) return;
      velocity.y *= -bounce;
      if (velocity.y > 1) return void (holder.position.y = floor);
      thing.down = true;
    }
    const pace = Math.hypot(velocity.x, velocity.z);
    const slower = Math.max(0, pace - grip * dt) / (pace || 1);
    velocity.set(velocity.x * slower, 0, velocity.z * slower);
    thing.turn += thing.spin * spin * dt * Math.min(1, pace / 6);
    // It lies along the slope, on the highest ground under it.
    normal.set(at(-FEEL, 0) - at(FEEL, 0), 4 * FEEL * 0.5, at(0, -FEEL) - at(0, FEEL)).normalize();
    holder.quaternion.setFromUnitVectors(UP, normal).multiply(turned.setFromAxisAngle(UP, thing.heading + thing.turn));
    holder.position.y = floor + 0.015;
    thing.still = pace < STILL;
  }

  // The next thing in the order comes off. `inward` points to the middle of the road.
  function drop(car, inward) {
    const name = left.shift();
    const holder = holders[name];
    const { keep, up, inward: aside } = data.load.fall;
    for (const axis of ['x', 'z']) lean[axis].set(0);
    sway(car, 1);
    if (name === 'mattress') for (const [mesh, rest] of flat) bend(mesh, rest, FLAT);
    group.updateWorldMatrix(true, true);
    const place = holders[name].getWorldPosition(new THREE.Vector3());
    if (name === 'mattress') place.y += foot - data.load.mattress.height;
    scene.add(holder);
    holder.position.copy(place);
    holder.scale.setScalar(1);
    const velocity = new THREE.Vector3(Math.sin(car.travel) * car.speed * keep + inward.x * aside, up, Math.cos(car.travel) * car.speed * keep + inward.z * aside);
    loose.push({ name, holder, velocity, heading: car.heading + group.rotation.y, turn: 0, spin: loose.length % 2 ? -4 : 4, air: 0, axis: new THREE.Vector3(1, 0, loose.length % 2 ? 0.6 : -0.6).normalize() });
    arrange(false);
  }

  onDataChange('load', () => shown && ready && arrange(true));
  onDataChange('story', () => ropes.forEach((rope) => rope.material.color.set(data.story.colors.rope)));

  function prepare() {
    loading ??= loadThings().then(() => (ready = true), (error) => {
      loading = undefined; // The next try loads it again.
      throw error;
    });
    return loading;
  }

  return {
    group,
    prepare,
    // What came through the last event. The story shows it afterwards.
    kept: undefined,
    get left() {
      return left;
    },
    get shown() {
      return shown;
    },
    // What the paint must not mirror, since it is too close.
    get shapes() {
      return shown ? [group] : [];
    },
    // `wanted` is what should still be on the roof. Tells the moment a thing comes off.
    update(car, wanted, inward, inside, dt) {
      if (!ready || !shown || dt <= 0) return false;
      const falls = wanted && wanted.length < left.length;
      if (falls) drop(car, inward);
      sway(car, dt);
      const { settles } = data.load.sway;
      for (const name of [...left, PLANT]) {
        const target = targets[name];
        if (!target) continue;
        const { position, rotation } = holders[name];
        for (const axis of ['x', 'y', 'z']) position[axis] = ease(position[axis], target[axis], settles, dt);
        const own = name === PLANT ? plantLean : undefined;
        rotation.x = target.lean + (own ? radians(own.z.value) : 0);
        rotation.z = own ? -radians(own.x.value) : 0;
      }
      for (const thing of loose) if (!thing.still) fly(thing, inside, dt);
      return Boolean(falls);
    },
    // Ties everything on the car that is driven now, or only the `things` named.
    async show(things = data.load.order) {
      shown = true;
      await prepare();
      if (!shown) return;
      collect();
      for (const axis of ['x', 'z']) for (const spring of [lean, plantLean]) spring[axis].set(0);
      swaying.matrix.identity();
      swaying.matrixWorldNeedsUpdate = true;
      left = [...things];
      for (const [name, holder] of Object.entries(holders)) holder.visible = left.includes(name) || name === PLANT;
      model.takeOff(data.load.spots[vehicle.name]?.hidden ?? data.load.hidden);
      model.body.add(group);
      arrange(true);
    },
    hide() {
      if (!shown) return;
      shown = false;
      left = [];
      collect();
      group.removeFromParent();
      model.takeOff([]);
    },
  };
}

// What flies when the car meets a wall: sparks, bits of the wall and of the paint, dust.
import * as THREE from 'three';
import { data, onDataChange } from '../data/index.js';
import { ground } from './footing.js';
import { clamp, mix } from './math.js';
import { createPuffs } from './puffs.js';
import { vehicle } from './vehicles.js';

const LOWEST = 0.2; // Metres above the road where car and wall touch.
const HIGHEST = 0.65;
const HOP = 0.25; // Metres per second below which nothing hops any more.
const GRAVITY = 9.8;

const any = (from, to) => mix(from, to, Math.random());
// From nothing at `from` to 1 at `full`.
const forceOf = (speed, { from, full }) => clamp((speed - from) / (full - from), 0, 1);

// Moves something that falls and hops off the ground. True on the step it lands.
export function fly(item, { gravity = GRAVITY, bounce }, floor, dt) {
  item.vy -= gravity * dt;
  item.x += item.vx * dt;
  item.y += item.vy * dt;
  item.z += item.vz * dt;
  if (item.y > floor) return false;
  item.y = floor;
  if (item.vy < 0) item.vy = -item.vy > HOP ? -item.vy * bounce : 0;
  item.vx *= 0.6;
  item.vz *= 0.6;
  return true;
}

// Bright streaks as long as the way of a moment.
function createSparks() {
  const uniforms = { hot: { value: new THREE.Color() }, cold: { value: new THREE.Color() }, strength: { value: 1 }, width: { value: 0.01 } };
  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec3 head; attribute vec3 tail; attribute float heat; uniform float width;
      varying float vHeat; varying float vAlong;
      void main() {
        vec3 a = (viewMatrix * vec4(tail, 1.0)).xyz;
        vec3 b = (viewMatrix * vec4(head, 1.0)).xyz;
        vec3 at = mix(a, b, position.y + 0.5);
        vec3 aside = cross(b - a, at);
        // Far away it stays about as wide as a pixel.
        float wide = max(width, -at.z * 0.0011) * step(0.001, heat);
        at += aside / max(length(aside), 1e-5) * position.x * wide;
        vHeat = heat;
        vAlong = position.y + 0.5;
        gl_Position = projectionMatrix * vec4(at, 1.0);
      }`,
    fragmentShader: `varying float vHeat; varying float vAlong; uniform vec3 hot, cold; uniform float strength;
      void main() {
        gl_FragColor = vec4(mix(cold, hot, vHeat * vHeat) * strength * vHeat, vAlong);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  let sparks = [];
  let next = 0;
  let owed = 0;

  function applyData() {
    const { hot, cold, strength, width, most } = data.particles.sparks;
    uniforms.hot.value.set(hot);
    uniforms.cold.value.set(cold);
    uniforms.strength.value = strength;
    uniforms.width.value = width;
    const count = Math.max(1, Math.round(most));
    if (sparks.length === count) return;
    sparks = Array.from({ length: count }, () => ({ left: 0 }));
    next = 0;
    const quad = new THREE.PlaneGeometry(1, 1);
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.index = quad.index;
    geometry.setAttribute('position', quad.attributes.position);
    for (const [name, size] of [['head', 3], ['tail', 3], ['heat', 1]]) geometry.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(count * size), size));
    geometry.instanceCount = count;
    mesh.geometry.dispose();
    mesh.geometry = geometry;
  }
  applyData();
  onDataChange('particles', applyData);

  return {
    mesh,
    clear() {
      owed = 0;
      for (const spark of sparks) spark.left = 0;
      mesh.visible = false;
    },
    // Sparks fly along the wall and off it. `along` is the speed of the car as { x, z }.
    throw(count, place, { nx, nz }, along) {
      const { speed, carried, up, lifeSeconds } = data.particles.sparks;
      for (owed += count; owed >= 1; owed--) {
        const away = any(0.1, 1) * speed;
        const aside = any(-0.5, 0.5) * speed;
        const push = any(0.3, 1) * carried;
        const life = lifeSeconds * any(0.35, 1);
        Object.assign(sparks[next], { ...place(), vx: nx * away - nz * aside + along.x * push, vy: any(-0.3, 1) * up, vz: nz * away + nx * aside + along.z * push, life, left: life });
        next = (next + 1) % sparks.length;
      }
    },
    update(dt) {
      const { trailSeconds, gravity, bounce } = data.particles.sparks;
      const { head, tail, heat } = mesh.geometry.attributes;
      mesh.visible = sparks.some(({ left }) => left > 0);
      if (!mesh.visible) return;
      sparks.forEach((spark, i) => {
        spark.left -= dt;
        if (spark.left <= 0) return heat.setX(i, 0);
        fly(spark, { gravity, bounce }, ground.height(spark.x, spark.z) + 0.02, dt);
        head.setXYZ(i, spark.x, spark.y, spark.z);
        tail.setXYZ(i, spark.x - spark.vx * trailSeconds, spark.y - spark.vy * trailSeconds, spark.z - spark.vz * trailSeconds);
        heat.setX(i, spark.left / spark.life);
      });
      head.needsUpdate = tail.needsUpdate = heat.needsUpdate = true;
    },
  };
}

// Splinters that hop over the road, lie there for a while and are gone.
function createChips() {
  const material = new THREE.MeshStandardMaterial({ roughness: 0.9, flatShading: true });
  const shape = new THREE.TetrahedronGeometry(1);
  const none = new THREE.Matrix4().makeScale(0, 0, 0);
  const holder = new THREE.Group();
  const matrix = new THREE.Matrix4();
  const position = new THREE.Vector3();
  const turn = new THREE.Quaternion();
  const angles = new THREE.Euler();
  const scale = new THREE.Vector3();
  const color = new THREE.Color();
  let mesh;
  let chips = [];
  let next = 0;

  function applyData() {
    const count = Math.max(1, Math.round(data.particles.chips.most));
    if (chips.length === count) return;
    mesh?.removeFromParent();
    mesh?.dispose();
    mesh = new THREE.InstancedMesh(shape, material, count);
    mesh.frustumCulled = false;
    mesh.receiveShadow = true;
    chips = Array.from({ length: count }, () => ({ left: 0 }));
    next = 0;
    chips.forEach((_, i) => {
      mesh.setMatrixAt(i, none);
      mesh.setColorAt(i, color.set('#ffffff'));
    });
    holder.add(mesh);
  }
  applyData();
  onDataChange('particles', applyData);

  return {
    holder,
    clear() {
      for (const chip of chips) chip.left = 0;
      holder.visible = false;
    },
    throw(count, place, { nx, nz }, along, paint) {
      const { colors, paintShare, speed, carried, up, smallest, largest, lifeSeconds } = data.particles.chips;
      for (let n = 0; n < count; n++) {
        const away = any(0.15, 1) * speed;
        const aside = any(-0.6, 0.6) * speed;
        const push = any(0.2, 1) * carried;
        const size = mix(smallest, largest, Math.random() ** 2);
        const painted = Math.random() < paintShare;
        Object.assign(chips[next], {
          ...place(), vx: nx * away - nz * aside + along.x * push, vy: any(0.1, 1) * up, vz: nz * away + nx * aside + along.z * push,
          size: [size, size * (painted ? 0.15 : any(0.4, 0.9)), size * any(0.6, 1)], turn: [any(0, 6), any(0, 6), any(0, 6)], spin: [any(-14, 14), any(-9, 9), any(-14, 14)], left: lifeSeconds * any(0.7, 1),
        });
        mesh.setColorAt(next, color.set(painted ? paint : colors[Math.floor(Math.random() * colors.length)]));
        mesh.instanceColor.needsUpdate = true;
        next = (next + 1) % chips.length;
      }
    },
    update(dt) {
      const { bounce, shrinkSeconds } = data.particles.chips;
      holder.visible = chips.some(({ left }) => left > 0);
      if (!holder.visible) return;
      chips.forEach((chip, i) => {
        chip.left -= dt;
        if (chip.left <= 0) return mesh.setMatrixAt(i, none);
        const landed = fly(chip, { bounce }, ground.height(chip.x, chip.z) + chip.size[1] * 0.4, dt);
        chip.spin = chip.spin.map((rate) => (landed ? rate * 0.5 : rate));
        chip.turn = chip.turn.map((angle, axis) => angle + chip.spin[axis] * dt);
        matrix.compose(position.set(chip.x, chip.y, chip.z), turn.setFromEuler(angles.set(...chip.turn)), scale.set(...chip.size).multiplyScalar(Math.min(1, chip.left / shrinkSeconds)));
        mesh.setMatrixAt(i, matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}

export function createCrashEffects(scene, getPaint) {
  const sparks = createSparks();
  const chips = createChips();
  const dust = createPuffs(() => data.particles.dust);
  scene.add(sparks.mesh, chips.holder, dust.mesh);
  const all = [sparks, chips, dust];
  return {
    shapes: [sparks.mesh, chips.holder, dust.mesh],
    clear: () => all.forEach((effect) => effect.clear()),
    // `contact` is where the car touches a wall now, as keepInTown tells it.
    // `elsewhere` are the hits between other cars, as takeHits() of the traffic tells them.
    update(car, contact, elsewhere, wet, dt) {
      if (contact && dt > 0) {
        const { hit, scrape, sparks: glowing, chips: broken, dust: cloud } = data.particles;
        const { nx, nz } = contact;
        const speed = { x: Math.sin(car.travel) * car.speed, z: Math.cos(car.travel) * car.speed };
        const sliding = speed.x * -nz + speed.z * nx;
        const along = { x: -nz * sliding, z: nx * sliding };
        const base = ground.height(contact.x, contact.z);
        const { lift } = vehicle.body;
        const place = () => ({ x: contact.x + nx * 0.03, y: base + lift + any(LOWEST, HIGHEST), z: contact.z + nz * 0.03 });
        const force = forceOf(car.impact, hit);
        const rubbing = forceOf(Math.abs(sliding), scrape);
        const drySparks = 1 - wet * glowing.lessWhenWet;
        sparks.throw((force * glowing.perHit + rubbing * glowing.perSecond * dt) * drySparks, place, contact, along);
        chips.throw(Math.round(force * broken.perHit), place, contact, along, getPaint());
        const dry = 1 - wet * cloud.lessWhenWet;
        const drifting = { x: along.x + nx * 2, y: 0, z: along.z + nz * 2 };
        for (let n = 0; n < force * cloud.perHit; n++) dust.emit(place(), drifting, force * dry);
        dust.stream(place, drifting, rubbing * dry, dt);
      }
      for (const { x, z, nx, nz, speed } of elsewhere) {
        const { hit, sparks: glowing } = data.particles;
        const place = () => ({ x, y: ground.height(x, z) + any(LOWEST, HIGHEST), z });
        sparks.throw(forceOf(speed, hit) * glowing.perHit * (1 - wet * glowing.lessWhenWet), place, { nx, nz }, { x: 0, z: 0 });
      }
      sparks.update(dt);
      chips.update(dt);
      dust.update(scene.fog.density, dt);
    },
  };
}

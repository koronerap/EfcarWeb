// Skid marks and tyre smoke from the rear wheels.
import * as THREE from 'three';
import { data, onDataChange } from '../data/index.js';
import { driftAngle } from './driving.js';
import { ground } from './footing.js';
import { rearWheels } from './car-model.js';
import { clamp, radians } from './math.js';

const SKID_HEIGHT = 0.012;
const SKID_STEP = 0.25;

function slideAmount(car, input) {
  if (Math.abs(car.speed) < 2) return 0;
  const sideways = clamp(Math.abs(driftAngle(car)) / radians(30), 0, 1) * car.looseness;
  return Math.max(sideways, input.handbrake ? 0.7 : 0);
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

// Smoke, or the water that wet tyres throw up. `getTuning` gives its values.
function createPuffs(getTuning) {
  const uniforms = { color: { value: new THREE.Color() }, opacity: { value: 0 }, fogDensity: { value: 0 } };
  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: `attribute vec4 puff; attribute float fade; attribute float spin;
      varying vec2 vCorner; varying float vFade; uniform float fogDensity;
      void main() {
        vec4 center = viewMatrix * vec4(puff.xyz, 1.0);
        float s = sin(spin), c = cos(spin);
        center.xy += mat2(c, s, -s, c) * position.xy * puff.w;
        vCorner = position.xy;
        float haze = fogDensity * center.z;
        vFade = fade * exp(-haze * haze);
        gl_Position = projectionMatrix * center;
      }`,
    fragmentShader: `varying vec2 vCorner; varying float vFade; uniform vec3 color; uniform float opacity;
      void main() {
        float radius = length(vCorner) * 2.0;
        float lumps = 0.85 + 0.15 * sin(vCorner.x * 11.0 + sin(vCorner.y * 9.0) * 1.5);
        float soft = smoothstep(1.0, 0.1, radius) * lumps;
        gl_FragColor = vec4(color, soft * vFade * opacity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  let puffs = [];
  let next = 0;
  let owed = 0;
  let tint; // Set by a car with its own smoke.

  function applyData() {
    const smoke = getTuning();
    uniforms.color.value.set(tint ?? smoke.color);
    uniforms.opacity.value = smoke.opacity;
    const count = Math.max(1, Math.round(smoke.maxPuffs));
    if (puffs.length === count) return;
    puffs = Array.from({ length: count }, () => ({ age: Infinity }));
    next = 0;
    const quad = new THREE.PlaneGeometry(1, 1);
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.index = quad.index;
    geometry.setAttribute('position', quad.attributes.position);
    geometry.setAttribute('puff', new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4));
    geometry.setAttribute('fade', new THREE.InstancedBufferAttribute(new Float32Array(count), 1));
    geometry.setAttribute('spin', new THREE.InstancedBufferAttribute(new Float32Array(count), 1));
    geometry.instanceCount = count;
    mesh.geometry.dispose();
    mesh.geometry = geometry;
  }
  applyData();
  onDataChange('world', applyData);
  onDataChange('atmosphere', applyData);

  return {
    mesh,
    dye(color) {
      tint = color;
      applyData();
    },
    clear() {
      for (const item of puffs) item.age = Infinity;
    },
    update(car, wheels, amount, fogDensity, dt) {
      uniforms.fogDensity.value = fogDensity;
      const smoke = getTuning();
      owed += amount * smoke.perSecond * dt;
      for (; owed >= 1; owed--) {
        const wheel = wheels[next % 2];
        const drift = () => (Math.random() - 0.5) * smoke.spread;
        Object.assign(puffs[next], {
          age: Math.random() * dt,
          x: wheel.x,
          y: ground.height(wheel.x, wheel.z) + 0.25,
          z: wheel.z,
          vx: Math.sin(car.travel) * car.speed * smoke.carried + drift(),
          vy: smoke.rise * (0.6 + Math.random() * 0.8),
          vz: Math.cos(car.travel) * car.speed * smoke.carried + drift(),
          strength: amount,
          spin: Math.random() * Math.PI * 2,
        });
        next = (next + 1) % puffs.length;
      }
      const { puff, fade, spin } = mesh.geometry.attributes;
      puffs.forEach((item, i) => {
        item.age += dt;
        const life = item.age / smoke.lifeSeconds;
        if (!(life < 1)) {
          fade.setX(i, 0);
          puff.setW(i, 0);
          return;
        }
        const slow = Math.exp(-1.8 * dt);
        item.vx *= slow;
        item.vz *= slow;
        item.vy -= smoke.weight * dt;
        item.x += item.vx * dt;
        item.y += item.vy * dt;
        item.z += item.vz * dt;
        const size = smoke.startSize + (smoke.endSize - smoke.startSize) * Math.sqrt(life);
        puff.setXYZW(i, item.x, item.y + size * 0.2, item.z, size);
        fade.setX(i, item.strength * Math.min(1, life * 10) * (1 - life) ** 1.5);
        spin.setX(i, item.spin + life * 0.6);
      });
      puff.needsUpdate = fade.needsUpdate = spin.needsUpdate = true;
    },
  };
}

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
      const amount = slideAmount(car, input);
      const wheels = wheelPositions(car);
      skids.update(car, wheels, amount);
      smoke.update(car, wheels, amount * (1 - wet * data.atmosphere.spray.lessSmoke), scene.fog.density, dt);
      const { from, full } = data.atmosphere.spray;
      spray.update(car, wheels, wet * clamp((Math.abs(car.speed) - from) / (full - from), 0, 1), scene.fog.density, dt);
    },
  };
}

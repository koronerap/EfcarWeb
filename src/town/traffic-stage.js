// The cars of the traffic, drawn: their bodies, turning wheels, lamps and the light they
// throw on the road.
import * as THREE from 'three';
import { data } from '../data/index.js';
import { ground, settle, stand } from '../game/footing.js';
import { glowMaterial, instances } from './glow.js';
import { createMovers } from './movers.js';
import { BRAKE } from './stuffs.js';
import { createTraffic, planLanes } from './traffic.js';

const [ACROSS, ALONG] = [4, 10]; // Squares of the light on the road.
const ABOVE = 0.012; // Metres between the road and that light.
const HALF = new THREE.Matrix4().makeRotationY(Math.PI);

// The light in front of every car, laid onto the slope of the road.
function createBeams(count) {
  const corners = (ACROSS + 1) * (ALONG + 1);
  const geometry = new THREE.BufferGeometry();
  const position = new THREE.BufferAttribute(new Float32Array(count * corners * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const place = new Float32Array(count * corners * 2);
  const index = [];
  for (let car = 0; car < count; car++) {
    for (let k = 0; k <= ALONG; k++) {
      for (let i = 0; i <= ACROSS; i++) {
        const at = car * corners + k * (ACROSS + 1) + i;
        place.set([(i / ACROSS) * 2 - 1, k / ALONG], at * 2);
        if (k < ALONG && i < ACROSS) index.push(at, at + ACROSS + 1, at + 1, at + 1, at + ACROSS + 1, at + ACROSS + 2);
      }
    }
  }
  geometry.setAttribute('position', position);
  geometry.setAttribute('place', new THREE.BufferAttribute(place, 2));
  geometry.setIndex(index);
  const material = new THREE.ShaderMaterial({
    uniforms: { color: { value: new THREE.Color() }, strength: { value: 1 }, fogDensity: { value: 0 } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
    vertexShader: `attribute vec2 place; uniform float fogDensity; varying vec2 vPlace; varying float vFade;
      void main() {
        vec4 seen = viewMatrix * vec4(position, 1.0);
        vPlace = place;
        vFade = exp(-fogDensity * fogDensity * seen.z * seen.z);
        gl_Position = projectionMatrix * seen;
      }`,
    fragmentShader: `uniform vec3 color; uniform float strength; varying vec2 vPlace; varying float vFade;
      void main() {
        // Two cones that meet further ahead.
        float wide = 0.2 + 0.4 * vPlace.y;
        float apart = 0.26 * (1.0 - 0.5 * vPlace.y);
        float left = (vPlace.x - apart) / wide, right = (vPlace.x + apart) / wide;
        float cones = exp(-left * left * 1.6) + exp(-right * right * 1.6);
        float rim = smoothstep(1.0, 0.7, abs(vPlace.x));
        // At the edge of a triangle the place can lie a little outside.
        float light = cones * rim * smoothstep(0.0, 0.3, vPlace.y) * pow(max(0.0, 1.0 - vPlace.y), 1.6);
        gl_FragColor = vec4(color * light * strength * vFade, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 1.5; // After the ground and the skid marks.
  return {
    mesh,
    show(cars, fogDensity) {
      const { color, strength, length, width, from } = data.traffic.beam;
      material.uniforms.color.value.set(color);
      material.uniforms.strength.value = strength;
      material.uniforms.fogDensity.value = fogDensity;
      cars.forEach(({ x, z, heading, halfLength }, car) => {
        const [sin, cos] = [Math.sin(heading), Math.cos(heading)];
        for (let k = 0; k <= ALONG; k++) {
          for (let i = 0; i <= ACROSS; i++) {
            const [aside, ahead] = [((i / ACROSS) * 2 - 1) * (width / 2), halfLength + from + (k / ALONG) * length];
            const [px, pz] = [x + aside * cos + ahead * sin, z - aside * sin + ahead * cos];
            position.setXYZ(car * corners + k * (ACROSS + 1) + i, px, ground.height(px, pz) + ABOVE, pz);
          }
        }
      });
      geometry.setDrawRange(0, cars.length * ACROSS * ALONG * 6);
      position.needsUpdate = true;
      mesh.visible = cars.length > 0;
    },
  };
}

// The middle of the left headlight of a model.
function lampOf(parts) {
  const box = new THREE.Box3();
  const at = new THREE.Vector3();
  for (const { name, geometry, matrix } of parts) {
    if (name !== 'headlight') continue;
    const { position } = geometry.attributes;
    for (let i = 0; i < position.count; i++) if (at.fromBufferAttribute(position, i).applyMatrix4(matrix).x > 0) box.expandByPoint(at);
  }
  box.getCenter(at);
  return { x: at.x, y: at.y, z: box.max.z + 0.05 };
}

// `vehicles` are the models by name, `wheel` the one they share.
export async function createTrafficStage({ vehicles, wheel }, town, stops, materials, pause) {
  const tuning = data.traffic;
  const names = Object.entries(tuning.vehicles).flatMap(([name, share]) => Array(share).fill(name));
  const lanes = [];
  for (const lane of planLanes(town, stops, tuning)) {
    lanes.push(lane);
    await pause();
  }
  const traffic = createTraffic(town, names.map((name) => ({ name, ...data.vehicles[name].body })), lanes, tuning);
  const { lights } = tuning;
  const paint = {
    colors: { ...data.car.colors, ...data.street.parked.colors },
    glow: { headlight: lights.headlight, taillight: 1 },
    tinted: ['paint'],
    marks: { taillight: BRAKE },
  };
  const kinds = Object.fromEntries(Object.entries(vehicles).map(([name, parts]) => [name, { parts, paint, errors: tuning.simple, most: names.filter((other) => other === name).length }]).filter(([, { most }]) => most));
  kinds.wheel = { parts: wheel, paint, errors: tuning.simple, most: names.length * 4 };
  const movers = createMovers(kinds, data.map.simple, materials.kit);
  const lamps = Object.fromEntries(Object.entries(vehicles).map(([name, parts]) => [name, lampOf(parts)]));
  const beams = createBeams(names.length);
  const glow = glowMaterial();
  glow.uniforms.color.value.set('#ffffff');
  const halos = instances(new THREE.PlaneGeometry(1, 1), glow, traffic.cars.flatMap(() => [{ x: 0, z: 0 }, { x: 0, z: 0 }]));
  halos.frustumCulled = false;
  halos.renderOrder = 2;
  halos.setColorAt(0, new THREE.Color());
  const group = new THREE.Group();
  group.add(movers.group, beams.mesh, halos);
  group.visible = false;

  const drawn = traffic.cars.map((car, i) => ({
    car: Object.assign(car, { pitch: 0, roll: 0 }),
    spot: { matrix: new THREE.Matrix4(), color: new THREE.Color(tuning.paint[i % tuning.paint.length]), seed: 0 },
    wheels: Array.from({ length: 4 }, () => ({ matrix: new THREE.Matrix4(), color: new THREE.Color('#ffffff'), seed: 0 })),
  }));
  const root = new THREE.Object3D();
  const part = new THREE.Matrix4();
  const turn = new THREE.Matrix4();
  const size = new THREE.Vector3();
  const lamp = new THREE.Vector3();
  const eye = new THREE.Vector3();
  const shade = new THREE.Color();

  function placeWheels({ car, wheels }) {
    const { frontWheelX, rearWheelX, frontAxle, rearAxle, wheelRadius } = car;
    [[frontWheelX, frontAxle, car.steer], [-frontWheelX, frontAxle, car.steer], [rearWheelX, rearAxle, 0], [-rearWheelX, rearAxle, 0]].forEach(([x, z, angle], n) => {
      const { matrix } = wheels[n];
      matrix.makeRotationY(angle).multiply(turn.makeRotationX((car.metres / wheelRadius) % (Math.PI * 2)));
      if (x < 0) matrix.multiply(HALF);
      matrix.scale(size.setScalar(wheelRadius / 0.32)).setPosition(x, wheelRadius, z);
      matrix.premultiply(root.matrix);
    });
  }

  return {
    group,
    traffic,
    within: movers.within,
    isOn: false,
    // Moves the cars. The one of the player counts as one more.
    drive(player, range, isGreen, dt) {
      traffic.update(player, range, isGreen, dt);
      for (const { car } of drawn) if (car.x !== undefined) settle(car, car, dt || Infinity);
    },
    show(player, camera, pixels, range, fogDensity) {
      group.visible = this.isOn;
      if (!this.isOn) return;
      const near = drawn.filter(({ car }) => car.x !== undefined && Math.hypot(car.x - player.x, car.z - player.z) < range);
      const places = { wheel: [] };
      let halo = 0;
      camera.getWorldPosition(eye);
      const { color, size: wide, strength } = data.traffic.halo;
      glow.uniforms.size.value = wide;
      glow.uniforms.strength.value = strength;
      glow.uniforms.fogDensity.value = fogDensity;
      for (const one of near) {
        const { car, spot } = one;
        stand(root, car);
        root.updateMatrix();
        spot.matrix.copy(root.matrix);
        spot.seed = car.braking ? lights.braking : lights.taillight;
        (places[car.name] ??= []).push(spot);
        placeWheels(one);
        places.wheel.push(...one.wheels);
        for (const side of [1, -1]) {
          lamp.set(side * lamps[car.name].x, lamps[car.name].y, lamps[car.name].z).applyMatrix4(root.matrix);
          // Lamps shine ahead, so from the side their halo is gone.
          const away = Math.hypot(eye.x - lamp.x, eye.z - lamp.z) || 1;
          const facing = ((eye.x - lamp.x) * Math.sin(car.heading) + (eye.z - lamp.z) * Math.cos(car.heading)) / away;
          if (facing <= 0) continue;
          halos.setMatrixAt(halo, part.makeTranslation(lamp));
          halos.setColorAt(halo++, shade.set(color).multiplyScalar(facing ** 3));
        }
      }
      halos.count = halo;
      halos.instanceMatrix.needsUpdate = true;
      halos.instanceColor.needsUpdate = true;
      beams.show(near.map(({ car }) => car), fogDensity);
      movers.show(places, camera, pixels);
    },
    dispose() {
      movers.dispose();
      beams.mesh.material.dispose();
      beams.mesh.geometry.dispose();
      halos.geometry.dispose();
      halos.dispose();
      glow.dispose();
    },
  };
}

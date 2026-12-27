// What a drift event adds to the town: a turning sign over every start and shop, and
// barriers and a finish gate while one is running. Models: art/events.blend.
import * as THREE from 'three';
import { data } from '../data/index.js';
import { ground } from '../game/footing.js';
import { pointAt } from '../game/track.js';
import { bake, createKit } from './kit.js';

const UP = new THREE.Vector3(0, 1, 0);

function beamMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { strength: { value: 1 }, fogDensity: { value: 0 } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: `uniform float fogDensity; varying float vHeight; varying float vFade; varying vec3 vColor;
      void main() {
        vec4 at = viewMatrix * instanceMatrix * vec4(position, 1.0);
        float haze = fogDensity * 0.6 * at.z;
        vFade = exp(-haze * haze);
        vHeight = position.y;
        vColor = instanceColor;
        gl_Position = projectionMatrix * at;
      }`,
    fragmentShader: `uniform float strength; varying float vHeight; varying float vFade; varying vec3 vColor;
      void main() {
        float light = pow(1.0 - vHeight, 2.0);
        gl_FragColor = vec4(vColor * light * strength * vFade, 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

// `models` are the parts by name, `material` that of everything in the town.
export function createEventStage(models, material) {
  const group = new THREE.Group();
  const beams = beamMaterial();
  const color = new THREE.Color();
  const matrix = new THREE.Matrix4();
  const turned = new THREE.Quaternion();
  const size = new THREE.Vector3();
  const at = new THREE.Vector3();
  let signs = [];
  let closed; // Barriers and gate of the running event.
  let time = 0;

  function clearSigns() {
    for (const { mesh } of signs) {
      mesh.removeFromParent();
      mesh.geometry.dispose();
      mesh.dispose();
    }
    signs = [];
  }

  function open() {
    if (!closed) return;
    closed.group.removeFromParent();
    closed.dispose();
    closed = undefined;
  }

  // The lamps of the events are smaller and closer than those of the town.
  const palette = () => ({ ...data.map, glow: { ...data.map.glow, ...data.events.glow } });
  const placed = ({ x, z, heading }, stretch = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, ground.height(x, z), z), new THREE.Quaternion().setFromAxisAngle(UP, heading), new THREE.Vector3(stretch, 1, 1));
  // Barriers lean with the road, so that they close it without gaps.
  const leaning = (spot) => {
    const lean = new THREE.Quaternion().setFromUnitVectors(UP, new THREE.Vector3(...ground.normal(spot.x, spot.z, 1)));
    const matrix = placed(spot).setPosition(0, 0, 0).premultiply(new THREE.Matrix4().makeRotationFromQuaternion(lean));
    return matrix.setPosition(spot.x, ground.height(spot.x, spot.z), spot.z);
  };

  return {
    group,
    // Every start is { type, color, x, z }.
    showStarts(starts) {
      clearSigns();
      if (!models) return;
      const { sign } = data.events;
      for (const type of new Set(starts.map((start) => start.type))) {
        const spots = starts.filter((start) => start.type === type);
        const [{ color: own }] = spots;
        const parts = models[`${type}Sign`].map((part) => (data.events.glow[part.name] ? { ...part, color: own } : part));
        const geometry = bake(parts, palette());
        geometry.setAttribute('own', new THREE.InstancedBufferAttribute(new Float32Array(spots.length * 4), 4));
        const mesh = new THREE.InstancedMesh(geometry, material, spots.length);
        const column = new THREE.CylinderGeometry(1, 1, 1, 32, 1, true).translate(0, 0.5, 0);
        const beam = new THREE.InstancedMesh(column, beams, spots.length);
        spots.forEach((spot, i) => {
          beam.setMatrixAt(i, matrix.makeScale(sign.beamRadius, sign.beamHeight, sign.beamRadius).setPosition(spot.x, ground.height(spot.x, spot.z) + 0.02, spot.z));
          beam.setColorAt(i, color.set(own));
        });
        beam.renderOrder = 2;
        for (const item of [mesh, beam]) {
          item.frustumCulled = false;
          group.add(item);
        }
        signs.push({ mesh, spots }, { mesh: beam });
      }
    },
    close({ route, barriers }) {
      open();
      if (!models) return;
      const { gate } = data.events;
      const post = route.width / 2 + gate.beside;
      const legs = [1, -1].map((side) => placed(pointAt(route, route.finish, side * post)));
      closed = createKit(
        {
          roadBarrier: { parts: models.roadBarrier, places: barriers.map(leaning) },
          gateLeg: { parts: models.gateLeg, places: legs },
          gateBanner: { parts: models.gateBanner, places: [placed(pointAt(route, route.finish), (post * 2) / gate.span)] },
        },
        palette(),
        material,
      );
      group.add(closed.group);
    },
    open,
    // As `within` of the town's kit.
    within: (metres, error, draw) => (closed ? closed.within(metres, error, draw) : draw()),
    update(car, camera, height, range, fogDensity, dt) {
      time += dt;
      closed?.update(car.x, car.z, range, camera, height);
      // The signs make room for the event.
      for (const { mesh } of signs) mesh.visible = !closed;
      const { sign } = data.events;
      beams.uniforms.strength.value = sign.beam;
      beams.uniforms.fogDensity.value = fogDensity;
      turned.setFromAxisAngle(UP, time * sign.turnsPerSecond * Math.PI * 2);
      size.setScalar(sign.size);
      for (const { mesh, spots } of signs) {
        if (!spots) continue;
        spots.forEach(({ x, z }, i) => mesh.setMatrixAt(i, matrix.compose(at.set(x, ground.height(x, z) + sign.height + Math.sin(time * 2 + i) * sign.bob, z), turned, size)));
        mesh.instanceMatrix.needsUpdate = true;
      }
    },
    dispose() {
      clearSigns();
      open();
      beams.dispose();
    },
  };
}

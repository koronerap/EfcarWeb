// Everything seen along a level's road, built from its track.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { data } from '../data/index.js';
import { STEP, pointAt } from './track.js';

const TERRAIN_Y = -0.3;
const LAMP_OFFSET = 1.25; // From the road edge to the pole.
const ARM = 1.7;
const TERRAIN_SIZE = 1400;

// Drags a cross-section of [lateral, height] points along the road.
function sweep(track, profile) {
  const positions = [];
  const road = [];
  const index = [];
  const across = profile.length;
  track.samples.forEach((sample, i) => {
    for (const [lateral, y] of profile) {
      positions.push(sample.x + Math.cos(sample.heading) * lateral, y, sample.z - Math.sin(sample.heading) * lateral);
      road.push(lateral, i * STEP);
    }
    if (i === 0) return;
    for (let p = 0; p < across - 1; p++) {
      const back = (i - 1) * across + p;
      const front = i * across + p;
      index.push(back, front, back + 1, back + 1, front, front + 1);
    }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('road', new THREE.Float32BufferAttribute(road, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

export function instances(geometry, material, places) {
  const mesh = new THREE.InstancedMesh(geometry, material, Math.max(1, places.length));
  mesh.count = places.length;
  const dummy = new THREE.Object3D();
  places.forEach(({ x, y = 0, z, heading = 0, roll = 0, scale = 1 }, i) => {
    dummy.position.set(x, y, z);
    dummy.rotation.set(0, heading, roll);
    dummy.scale.setScalar(scale);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  });
  mesh.computeBoundingSphere();
  return mesh;
}

const box = (width, height, depth, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(width, height, depth).translate(x, y, z);

function chevronGeometry() {
  const arrows = [-0.28, 0.18].map((x) => {
    const shape = new THREE.Shape();
    [[0, 0.3], [0.17, 0.3], [0.37, 0], [0.17, -0.3], [0, -0.3], [0.2, 0]].forEach(([px, py], i) => shape[i ? 'lineTo' : 'moveTo'](x - 0.12 + px, py));
    return new THREE.ShapeGeometry(shape);
  });
  return mergeGeometries(arrows);
}

function treeGeometries() {
  const cone = (radius, height, y) => new THREE.ConeGeometry(radius, height, 7).translate(0, y, 0);
  return {
    // Each tier starts inside the one below, so no gaps or shared faces appear.
    leaves: mergeGeometries([cone(1.7, 3, 2.7), cone(1.35, 2.6, 4.3), cone(0.9, 2.2, 5.9)]),
    trunk: new THREE.CylinderGeometry(0.18, 0.24, 1.6, 6).translate(0, 0.7, 0),
  };
}

function treePlaces(track, { spacing, from, to, density }) {
  const edge = track.width / 2;
  // Coarse grid of the road, to check distances quickly.
  const cell = to + edge;
  const grid = new Map();
  track.samples.forEach((sample) => {
    const key = `${Math.floor(sample.x / cell)},${Math.floor(sample.z / cell)}`;
    if (!grid.has(key)) grid.set(key, []);
    grid.get(key).push(sample);
  });
  const distance = (x, z) => {
    let closest = Infinity;
    for (let i = -1; i <= 1; i++) {
      for (let j = -1; j <= 1; j++) {
        for (const sample of grid.get(`${Math.floor(x / cell) + i},${Math.floor(z / cell) + j}`) ?? []) {
          closest = Math.min(closest, Math.hypot(sample.x - x, sample.z - z));
        }
      }
    }
    return closest;
  };
  const xs = track.samples.map((sample) => sample.x);
  const zs = track.samples.map((sample) => sample.z);
  const places = [];
  for (let x = Math.min(...xs) - cell; x < Math.max(...xs) + cell; x += spacing) {
    for (let z = Math.min(...zs) - cell; z < Math.max(...zs) + cell; z += spacing) {
      if (Math.random() > density) continue;
      // The jitter leaves room for the crowns, so trees never grow into each other.
      const room = Math.max(0, spacing - 5.2);
      const place = { x: x + Math.random() * room, y: TERRAIN_Y - 0.1, z: z + Math.random() * room, heading: Math.random() * 6, scale: 0.85 + Math.random() * 0.6 };
      const away = distance(place.x, place.z);
      if (away > edge + from && away < edge + to) places.push(place);
    }
  }
  return places;
}

export function glowMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { color: { value: new THREE.Color() }, size: { value: 1 }, strength: { value: 1 }, fogDensity: { value: 0 } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `uniform float size; uniform float fogDensity; varying vec2 vCorner; varying float vFade;
      void main() {
        vec4 center = viewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        // Light carries further through fog than surfaces do, and its halo grows.
        float haze = fogDensity * 0.4 * center.z;
        vFade = exp(-haze * haze);
        vCorner = position.xy * 2.0;
        center.xy += position.xy * size * (1.0 + fogDensity * 25.0);
        gl_Position = projectionMatrix * center;
      }`,
    fragmentShader: `uniform vec3 color; uniform float strength; varying vec2 vCorner; varying float vFade;
      void main() {
        float radius = length(vCorner);
        float light = pow(max(0.0, 1.0 - radius), 3.5) + 1.5 * smoothstep(0.16, 0.05, radius);
        gl_FragColor = vec4(color * light * strength * vFade, 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

export function createRoadStage(track, asphalt) {
  const { roadside } = data;
  const group = new THREE.Group();
  const flat = (options) => new THREE.MeshStandardMaterial({ flatShading: true, side: THREE.DoubleSide, roughness: 0.85, ...options });
  const materials = {
    terrain: new THREE.MeshStandardMaterial({ color: roadside.terrain, roughness: 1 }),
    verge: flat({ color: roadside.terrain, roughness: 1 }),
    rail: flat({ color: roadside.rail, roughness: 0.5, metalness: 0.4 }),
    post: flat({ color: roadside.post }),
    lamp: new THREE.MeshBasicMaterial({ color: roadside.lamp.color }),
    chevron: new THREE.MeshBasicMaterial({ color: roadside.chevron.color, side: THREE.DoubleSide }),
    board: flat({ color: roadside.chevron.board }),
    finish: new THREE.MeshBasicMaterial({ color: roadside.finish.color }),
    leaves: flat({ color: roadside.trees.leaves, roughness: 1 }),
    trunk: flat({ color: roadside.trees.trunk, roughness: 1 }),
    glow: glowMaterial(),
  };
  const add = (mesh, { casts = false, receives = false } = {}) => {
    mesh.castShadow = casts;
    mesh.receiveShadow = receives;
    group.add(mesh);
    return mesh;
  };
  const half = track.width / 2;
  const rail = data.driving.wall.railOffset;

  const road = add(new THREE.Mesh(sweep(track, [[-half - 1, 0], [0, 0], [half + 1, 0]]), asphalt), { receives: true });
  const terrain = add(new THREE.Mesh(new THREE.PlaneGeometry(TERRAIN_SIZE, TERRAIN_SIZE).rotateX(-Math.PI / 2), materials.terrain), { receives: true });
  terrain.position.y = TERRAIN_Y;
  const below = [road, terrain];

  for (const side of [1, -1]) {
    below.push(add(new THREE.Mesh(sweep(track, [[side * (half + 1), 0], [side * (half + 3.4), TERRAIN_Y - 0.2]]), materials.verge), { receives: true }));
    const inner = side * (half + rail);
    const outer = side * (half + rail + 0.1);
    add(new THREE.Mesh(sweep(track, [[inner, 0.42], [inner, 0.78], [outer, 0.78], [outer, 0.42], [inner, 0.42]]), materials.rail), { casts: true, receives: true });
  }

  const nearEnd = (along) => along < 8 || along > track.length - 8;
  const posts = [];
  for (let along = 1; along < track.length; along += 4) {
    for (const side of [1, -1]) posts.push(pointAt(track, along, side * (half + rail + 0.17)));
  }
  add(instances(box(0.1, 0.92, 0.12, 0, 0.26), materials.post, posts), { casts: true });

  // Lamps take turns on both sides. The asphalt draws matching pools of light.
  const { lamp } = roadside;
  const lamps = [];
  for (let i = 0; (i + 0.5) * lamp.spacing < track.length; i++) {
    const along = (i + 0.5) * lamp.spacing;
    const side = i % 2 ? -1 : 1;
    const pole = pointAt(track, along, side * (half + LAMP_OFFSET));
    lamps.push({ ...pole, along, side, heading: pole.heading + (side > 0 ? 0 : Math.PI) });
  }
  const pole = mergeGeometries([
    new THREE.CylinderGeometry(0.06, 0.1, lamp.height + 0.5, 6).toNonIndexed().translate(0, (lamp.height - 0.5) / 2, 0),
    box(ARM, 0.08, 0.08, -ARM / 2, lamp.height, 0).toNonIndexed(),
  ]);
  add(instances(pole, materials.post, lamps));
  add(instances(box(0.6, 0.07, 0.24, -ARM, lamp.height - 0.09), materials.lamp, lamps));
  const glows = add(
    instances(
      new THREE.PlaneGeometry(1, 1),
      materials.glow,
      lamps.map(({ along, side }) => ({ ...pointAt(track, along, side * (half + LAMP_OFFSET - ARM)), y: lamp.height - 0.15 })),
    ),
  );
  glows.renderOrder = 2;
  glows.frustumCulled = false;
  materials.glow.uniforms.color.value.set(lamp.color);
  materials.glow.uniforms.size.value = lamp.glowSize;
  materials.glow.uniforms.strength.value = lamp.glow;

  // Arrow boards stand on the outside of every real bend.
  const boards = [];
  for (let along = 20; along < track.finish - 10; along += roadside.chevron.spacing) {
    const { curvature } = pointAt(track, along);
    if (Math.abs(curvature) < roadside.chevron.minCurvature) continue;
    const place = pointAt(track, along, -Math.sign(curvature) * (half + 2.7));
    boards.push({ ...place, y: 1.35, roll: curvature > 0 ? 0 : Math.PI });
  }
  add(instances(box(1.3, 0.85, 0.06), materials.board, boards));
  add(instances(chevronGeometry().translate(0, 0, -0.06), materials.chevron, boards));
  add(instances(box(0.09, 1.55, 0.06, 0, -1.2), materials.post, boards.map((board) => ({ ...board, roll: 0 }))));

  const { height } = roadside.finish;
  const arch = pointAt(track, track.finish);
  const span = (half + 2) * 2;
  add(instances(mergeGeometries([box(0.3, height + 0.5, 0.3, span / 2, (height - 0.5) / 2), box(0.3, height + 0.5, 0.3, -span / 2, (height - 0.5) / 2), box(span + 0.3, 0.7, 0.4, 0, height + 0.35)]), materials.post, [arch]), { casts: true });
  add(instances(box(span - 0.6, 0.16, 0.06, 0, height + 0.35, -0.26), materials.finish, [arch]));

  const barrier = box(half * 2 + 0.8, 0.9, 0.5, 0, 0.45);
  add(instances(barrier, materials.rail, [pointAt(track, 0.6), pointAt(track, track.length - 0.6)]), { casts: true, receives: true });

  const trees = treePlaces(track, roadside.trees).filter(({ x, z }) => !Number.isNaN(x + z));
  const tree = treeGeometries();
  add(instances(tree.leaves, materials.leaves, trees));
  add(instances(tree.trunk, materials.trunk, trees));

  return {
    group,
    below,
    // Position of the lamp light that shines on the car.
    lampNear(place, target) {
      const nearest = lamps.reduce((best, item) => (Math.abs(item.along - place.along) < Math.abs(best.along - place.along) ? item : best));
      const at = pointAt(track, nearest.along, nearest.side * (half + LAMP_OFFSET - ARM));
      target.set(at.x, lamp.height, at.z);
      const distance = Math.abs(nearest.along - place.along) / (lamp.spacing / 2);
      return nearEnd(place.along) ? 0 : Math.max(0, 1 - distance * distance);
    },
    update(car, fogDensity) {
      terrain.position.x = Math.round(car.x);
      terrain.position.z = Math.round(car.z);
      materials.glow.uniforms.fogDensity.value = fogDensity;
    },
    dispose() {
      group.traverse((object) => {
        object.geometry?.dispose();
        object.dispose?.();
      });
      for (const material of Object.values(materials)) material.dispose();
    },
  };
}

export const lampLayout = (track) => ({
  spacing: data.roadside.lamp.spacing,
  lateral: track.width / 2 + LAMP_OFFSET - ARM,
});

// Smoke over the grills and the tea kitchen. The puffs move on the graphics card, so
// they cost next to nothing. `chimneys` in map.json holds where they start.
import * as THREE from 'three';
import { pointsOn } from './beacons.js';

export function createChimneys(kit, { chimneys }) {
  const tops = pointsOn(kit, chimneys.at);
  const count = tops.length * chimneys.puffs;
  const quad = new THREE.PlaneGeometry(1, 1);
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.index = quad.index;
  geometry.setAttribute('position', quad.attributes.position);
  // Where a puff starts, and when, as a share of its life.
  const start = new Float32Array(count * 4);
  tops.forEach(({ x, y, z }, i) => {
    for (let k = 0; k < chimneys.puffs; k++) start.set([x, y, z, (k + (i * 0.37) % 1) / chimneys.puffs], (i * chimneys.puffs + k) * 4);
  });
  geometry.setAttribute('start', new THREE.InstancedBufferAttribute(start, 4));
  geometry.instanceCount = count;
  const uniforms = {
    color: { value: new THREE.Color() },
    opacity: { value: 0 },
    age: { value: 0 },
    path: { value: new THREE.Vector3() }, // Metres a puff travels in its life.
    sizes: { value: new THREE.Vector2() },
    fogDensity: { value: 0 },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: `attribute vec4 start; uniform float age, fogDensity; uniform vec3 path; uniform vec2 sizes;
      varying vec2 vCorner; varying float vFade; varying float vSeed;
      void main() {
        float turn = age + start.w;
        float t = fract(turn);
        vSeed = floor(turn) * 1.7 + start.w * 31.0;
        // The wind takes hold of a puff only as it rises.
        vec3 at = start.xyz + path * vec3(t * t, t, t * t);
        at.xz += vec2(sin(vSeed), cos(vSeed * 1.3)) * t * sizes.y * 0.16;
        vec4 center = viewMatrix * vec4(at, 1.0);
        float s = sin(vSeed + t), c = cos(vSeed + t);
        center.xy += mat2(c, s, -s, c) * position.xy * mix(sizes.x, sizes.y, sqrt(t));
        vCorner = position.xy;
        float haze = fogDensity * center.z;
        vFade = min(1.0, t * 8.0) * pow(1.0 - t, 1.4) * exp(-haze * haze);
        gl_Position = projectionMatrix * center;
      }`,
    fragmentShader: `uniform vec3 color; uniform float opacity; varying vec2 vCorner; varying float vFade; varying float vSeed;
      void main() {
        float radius = length(vCorner) * 2.0;
        float lumps = 0.8 + 0.2 * sin(vCorner.x * 9.0 + vSeed + sin(vCorner.y * 8.0) * 1.5);
        gl_FragColor = vec4(color, smoothstep(1.0, 0.1, radius) * lumps * vFade * opacity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  return {
    mesh,
    update(car, fogDensity, dt) {
      mesh.visible = tops.some(({ x, z }) => Math.hypot(x - car.x, z - car.z) < chimneys.view);
      if (!mesh.visible) return;
      const { lifeSeconds, rise, wind, startSize, endSize } = chimneys;
      uniforms.color.value.set(chimneys.color);
      uniforms.opacity.value = chimneys.opacity;
      uniforms.age.value = (uniforms.age.value + dt / lifeSeconds) % 1000;
      uniforms.path.value.set(wind[0] * lifeSeconds, rise * lifeSeconds, wind[1] * lifeSeconds);
      uniforms.sizes.value.set(startSize, endSize);
      uniforms.fogDensity.value = fogDensity;
    },
  };
}

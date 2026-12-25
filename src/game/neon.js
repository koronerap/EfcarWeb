// The light of neon tubes under the car, lying on the road around it.
import * as THREE from 'three';

export const NEON_HEIGHT = 0.016; // Above the road.

export function createNeon() {
  const uniforms = { color: { value: new THREE.Color() }, halfSize: { value: new THREE.Vector2() }, reach: { value: 1 }, strength: { value: 1 } };
  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
    vertexShader: `varying vec2 vGround; uniform vec2 halfSize; uniform float reach;
      void main() {
        vGround = position.xz * (halfSize + reach) * 2.0;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(vGround.x, position.y, vGround.y, 1.0);
      }`,
    fragmentShader: `varying vec2 vGround; uniform vec3 color; uniform vec2 halfSize; uniform float reach; uniform float strength;
      void main() {
        float away = length(max(abs(vGround) - halfSize * 0.8, 0.0)) / (reach + 0.2 * min(halfSize.x, halfSize.y));
        float light = pow(max(0.0, 1.0 - away), 2.6);
        gl_FragColor = vec4(color * light * strength, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  mesh.visible = false;
  return {
    mesh,
    // `width` and `length` are those of the car above.
    set(color, { strength, reach, inset }, width, length) {
      mesh.visible = color !== 'none';
      if (!mesh.visible) return;
      uniforms.color.value.set(color);
      uniforms.halfSize.value.set((width - inset[0]) / 2, (length - inset[1]) / 2);
      uniforms.reach.value = reach;
      uniforms.strength.value = strength;
    },
  };
}

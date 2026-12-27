// The halo around every lamp: flat pictures that always face the camera.
import * as THREE from 'three';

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

export function glowMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { color: { value: new THREE.Color() }, size: { value: 1 }, strength: { value: 1 }, fogDensity: { value: 0 } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `uniform float size; uniform float fogDensity; varying vec2 vCorner; varying float vFade; varying vec3 vOwn;
      void main() {
        vec4 center = viewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        // Light carries further through fog than surfaces do, and its halo grows.
        float haze = fogDensity * 0.4 * center.z;
        vFade = exp(-haze * haze);
        vCorner = position.xy * 2.0;
        #ifdef USE_INSTANCING_COLOR
        vOwn = instanceColor;
        #else
        vOwn = vec3(1.0);
        #endif
        center.xy += position.xy * size * (1.0 + fogDensity * 25.0);
        gl_Position = projectionMatrix * center;
      }`,
    fragmentShader: `uniform vec3 color; uniform float strength; varying vec2 vCorner; varying float vFade; varying vec3 vOwn;
      void main() {
        float radius = length(vCorner);
        float light = pow(max(0.0, 1.0 - radius), 3.5) + 1.5 * smoothstep(0.16, 0.05, radius);
        gl_FragColor = vec4(color * vOwn * light * strength * vFade, 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

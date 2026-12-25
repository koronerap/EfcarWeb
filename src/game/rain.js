// Rain streaks in a box around the camera. Drops keep their place in the world
// and wrap at the edges, so driving through them looks right.
import * as THREE from 'three';
import { data, onDataChange } from '../data/index.js';
import { onSettingsChange, settings } from '../settings.js';

export function createRain() {
  const uniforms = {
    area: { value: new THREE.Vector3() },
    fallen: { value: new THREE.Vector3() },
    velocity: { value: new THREE.Vector3() },
    streakSeconds: { value: 0 },
    width: { value: 0 },
    opacity: { value: 0 },
    amount: { value: 0 },
    gap: { value: 0 }, // Metres around the camera without drops, for scenes under a roof.
    color: { value: new THREE.Color() },
    beamColor: { value: new THREE.Color() },
    beamPosition: { value: new THREE.Vector3() },
    beamDirection: { value: new THREE.Vector3() },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: `
      attribute vec3 seed; attribute float order;
      uniform vec3 area; uniform vec3 fallen; uniform vec3 velocity;
      uniform float streakSeconds; uniform float width; uniform float amount; uniform float gap;
      uniform vec3 beamPosition; uniform vec3 beamDirection;
      varying float vAlpha; varying float vBeam; varying float vAcross;
      void main() {
        vec3 fromCamera = mod(seed * area + fallen - cameraPosition, area) - area * 0.5;
        float away = length(fromCamera);
        // Streaks follow the drop's motion as the moving camera sees it.
        vec3 along = velocity * streakSeconds;
        vec3 side = normalize(cross(along, fromCamera));
        float shown = max(width, away * 0.0011);
        vec3 world = cameraPosition + fromCamera + along * position.y + side * position.x * shown;

        vec3 fromBeam = cameraPosition + fromCamera - beamPosition;
        float beamAway = length(fromBeam);
        vBeam = smoothstep(0.78, 0.96, dot(beamDirection, fromBeam / beamAway)) / (1.0 + beamAway * beamAway * 0.02);
        vAlpha = step(order, amount) * step(gap, away) * (width / shown);
        vAlpha *= smoothstep(0.8, 2.5, away) * (1.0 - smoothstep(0.35, 0.5, length(fromCamera.xz) / area.x));
        vAcross = position.x * 2.0;
        gl_Position = vAlpha > 0.0 ? projectionMatrix * viewMatrix * vec4(world, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 color; uniform vec3 beamColor; uniform float opacity;
      varying float vAlpha; varying float vBeam; varying float vAcross;
      void main() {
        float body = 1.0 - vAcross * vAcross;
        gl_FragColor = vec4(color * 0.6 + beamColor * vBeam, clamp(vAlpha * body * opacity * (1.0 + vBeam * 2.0), 0.0, 1.0));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  mesh.visible = false;
  let count = 0;

  function applyData() {
    const { rain } = data.atmosphere;
    uniforms.area.value.set(rain.area, rain.height, rain.area);
    uniforms.width.value = rain.width;
    uniforms.opacity.value = rain.opacity;
    uniforms.streakSeconds.value = rain.streakSeconds;
    uniforms.color.value.set(rain.color);
    const drops = Math.max(1, Math.round(rain.drops * settings.graphics.rain));
    if (drops === count) return;
    count = drops;
    const quad = new THREE.PlaneGeometry(1, 1);
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.index = quad.index;
    geometry.setAttribute('position', quad.attributes.position);
    geometry.setAttribute('seed', new THREE.InstancedBufferAttribute(Float32Array.from({ length: count * 3 }, Math.random), 3));
    geometry.setAttribute('order', new THREE.InstancedBufferAttribute(Float32Array.from({ length: count }, (_, i) => (i + 1) / count), 1));
    geometry.instanceCount = count;
    mesh.geometry.dispose();
    mesh.geometry = geometry;
  }
  applyData();
  onDataChange('atmosphere', applyData);
  onDataChange('graphics', applyData);
  onSettingsChange(applyData);

  const wrap = (value, size) => ((value % size) + size) % size;
  const lastCamera = new THREE.Vector3();
  const cameraVelocity = new THREE.Vector3();
  const measured = new THREE.Vector3();
  return {
    mesh,
    update(car, camera, amount, dt, gap = 0) {
      uniforms.gap.value = gap;
      if (dt > 0) {
        measured.subVectors(camera.position, lastCamera).divideScalar(dt);
        cameraVelocity.lerp(measured, 1 - Math.exp(-12 * dt));
        lastCamera.copy(camera.position);
      }
      mesh.visible = amount > 0;
      if (!mesh.visible) return;
      const { rain } = data.atmosphere;
      const { fallen, velocity } = uniforms;
      fallen.value.x = wrap(fallen.value.x + rain.wind * dt, rain.area);
      fallen.value.y = wrap(fallen.value.y - rain.fallSpeed * dt, rain.height);
      velocity.value.set(rain.wind, -rain.fallSpeed, 0).sub(cameraVelocity);
      uniforms.amount.value = amount;
      uniforms.beamColor.value.set(data.car.colors.headlight).multiplyScalar(rain.headlightGlow);
      uniforms.beamDirection.value.set(Math.sin(car.heading), Math.tan(car.pitch), Math.cos(car.heading)).normalize();
      uniforms.beamPosition.value.set(car.x, car.y + 0.62, car.z).addScaledVector(uniforms.beamDirection.value, 2);
    },
  };
}

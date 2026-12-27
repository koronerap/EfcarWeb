// Soft clouds that face the camera: smoke, dust, or the water that wet tyres throw up.
// `getTuning` gives the values of one kind.
import * as THREE from 'three';
import { onDataChange } from '../data/index.js';

export function createPuffs(getTuning) {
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
  for (const file of ['world', 'atmosphere', 'particles']) onDataChange(file, applyData);

  return {
    mesh,
    dye(color) {
      tint = color;
      applyData();
    },
    clear() {
      for (const item of puffs) item.age = Infinity;
      // Also from the screen: nothing calls `update` while a scene plays.
      const { fade } = mesh.geometry.attributes;
      fade.array.fill(0);
      fade.needsUpdate = true;
    },
    // A cloud at a place, moving with `velocity`. Both are { x, y, z }.
    emit(at, velocity, strength, age = 0) {
      const smoke = getTuning();
      const drift = () => (Math.random() - 0.5) * smoke.spread;
      Object.assign(puffs[next], {
        age,
        ...at,
        vx: velocity.x * smoke.carried + drift(),
        vy: velocity.y + smoke.rise * (0.6 + Math.random() * 0.8),
        vz: velocity.z * smoke.carried + drift(),
        strength,
        spin: Math.random() * Math.PI * 2,
      });
      next = (next + 1) % puffs.length;
    },
    // Emits `amount` of what a second brings, from what `place` returns for each cloud.
    stream(place, velocity, amount, dt) {
      owed += amount * getTuning().perSecond * dt;
      for (; owed >= 1; owed--) this.emit(place(next), velocity, amount, Math.random() * dt);
    },
    update(fogDensity, dt) {
      uniforms.fogDensity.value = fogDensity;
      const smoke = getTuning();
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

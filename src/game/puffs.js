// Soft clouds that face the camera: smoke, dust, or the water that wet tyres throw up.
// `getTuning` gives the values of one kind.
import * as THREE from 'three';
import { onDataChange } from '../data/index.js';
import { lightUniforms, readLight } from '../town/light-map.js';
import { ground } from './footing.js';

// The rear lights shine into the clouds behind the car.
const tail = { tailAt: { value: new THREE.Vector3() }, tailColor: { value: new THREE.Color(0) } };
export function shineOnPuffs(place, color, strength) {
  tail.tailAt.value.copy(place);
  tail.tailColor.value.set(color).multiplyScalar(strength);
}

export function createPuffs(getTuning) {
  const uniforms = { color: { value: new THREE.Color() }, opacity: { value: 0 }, fogDensity: { value: 0 }, lit: { value: 0 }, billow: { value: 0 }, ...tail, ...lightUniforms };
  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: `attribute vec4 puff; attribute float fade; attribute float spin; attribute float floorAt;
      varying vec2 vCorner; varying float vFade, vSeed, vAbove, vUp; varying vec3 vLight; uniform float fogDensity, lit; uniform vec3 tailAt, tailColor;
      ${readLight}
      void main() {
        vec4 center = viewMatrix * vec4(puff.xyz, 1.0);
        float s = sin(spin), c = cos(spin);
        vec2 corner = mat2(c, s, -s, c) * position.xy;
        center.xy += corner * puff.w;
        vUp = corner.y;
        // Where the cloud meets the ground it thins out, instead of being cut.
        vAbove = (puff.y + dot(vec3(viewMatrix[0].y, viewMatrix[1].y, viewMatrix[2].y) * corner.y + vec3(viewMatrix[0].x, viewMatrix[1].x, viewMatrix[2].x) * corner.x, vec3(0.0, 1.0, 0.0)) * puff.w - floorAt) / max(puff.w, 0.01);
        vSeed = floor(fract(float(gl_InstanceID) * 0.618034) * 64.0);
        vec3 toTail = puff.xyz - tailAt;
        vLight = lit * lampsAt(townSpot(puff.xz)) + tailColor / (1.0 + dot(toTail, toTail) * 0.7);
        vCorner = position.xy;
        float haze = fogDensity * center.z;
        // It parts in front of the camera.
        vFade = fade * exp(-haze * haze) * smoothstep(0.8, 4.0, -center.z);
        gl_Position = projectionMatrix * center;
      }`,
    fragmentShader: `varying vec2 vCorner; varying float vFade, vSeed, vAbove, vUp; varying vec3 vLight; uniform vec3 color; uniform float opacity, billow;
      float speck(vec2 cell) { return fract(sin(dot(cell, vec2(127.1, 311.7))) * 43758.5453); }
      float cloudy(vec2 at) {
        vec2 cell = floor(at), f = fract(at);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(speck(cell), speck(cell + vec2(1, 0)), f.x), mix(speck(cell + vec2(0, 1)), speck(cell + 1.0), f.x), f.y);
      }
      void main() {
        float radius = length(vCorner) * 2.0;
        vec2 at = vCorner * 3.4 + vSeed * 7.3;
        float lumps = cloudy(at) * 0.62 + cloudy(at * 2.3) * 0.38;
        float soft = smoothstep(1.0, 0.1, radius + (0.5 - lumps) * 1.5 * billow) * mix(1.0, smoothstep(0.15, 0.8, lumps), billow);
        soft *= smoothstep(0.0, 0.22, vAbove);
        // Lit from above, darker in its folds.
        vec3 shade = color * (1.0 + vLight) * mix(1.0, 0.45 + 0.8 * lumps + 0.7 * vUp, billow);
        gl_FragColor = vec4(shade, soft * vFade * opacity);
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
    uniforms.lit.value = smoke.lit ?? 0;
    uniforms.billow.value = smoke.billow ?? 0;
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
    geometry.setAttribute('floorAt', new THREE.InstancedBufferAttribute(new Float32Array(count), 1));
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
        floorAt: ground.height(at.x, at.z),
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
      const { puff, fade, spin, floorAt } = mesh.geometry.attributes;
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
        floorAt.setX(i, item.floorAt);
      });
      puff.needsUpdate = fade.needsUpdate = spin.needsUpdate = floorAt.needsUpdate = true;
    },
  };
}

// What moves past an open shutter leaves a streak: the street in a drift, and at high speed
// or with nitro also the edges of the picture. The car itself stays sharp.
import * as THREE from 'three';
import { data } from '../data/index.js';
import { vehicle } from '../game/vehicles.js';
import { createPass, depthTools } from './pass.js';

const STEPS = 10;

export function createMotion(renderer, shared) {
  const pass = createPass(
    renderer,
    {
      ...shared,
      picture: { value: null },
      amount: { value: 0 },
      center: { value: new THREE.Vector2() },
      clearRadius: { value: 0 },
      aspect: { value: 1 },
      toBefore: { value: new THREE.Matrix4() }, // From in front of the camera to the last picture.
      toCar: { value: new THREE.Matrix4() },
      carHalf: { value: new THREE.Vector3() },
      shutter: { value: 0 },
      most: { value: 0 },
    },
    `${depthTools}
    uniform sampler2D picture; uniform float amount, clearRadius, aspect, shutter, most; uniform vec2 center; uniform mat4 toBefore, toCar; uniform vec3 carHalf;
    bool isCar(vec3 place) {
      vec3 at = (toCar * vec4(place, 1.0)).xyz;
      return all(lessThan(abs(at), carHalf + vec3(0.25, 0.3, 0.3))) && at.y > 0.04 - carHalf.y;
    }
    void main() {
      vec2 outward = vUv - center;
      float away = length(outward * vec2(aspect, 1.0));
      vec2 streak = -outward * amount * smoothstep(clearRadius, clearRadius + 0.55, away);
      bool moving = shutter > 0.0;
      if (moving) {
        vec3 place = placeAt(vUv, metresAt(vUv));
        if (isCar(place)) moving = false;
        else {
          vec4 before = toBefore * vec4(place, 1.0);
          if (before.w > 0.05) {
            vec2 passed = (before.xy / before.w * 0.5 + 0.5 - vUv) * shutter;
            float far = length(passed * vec2(aspect, 1.0));
            streak += passed * min(1.0, most / max(far, 0.00001));
          }
        }
      }
      vec3 here = textureLod(picture, vUv, 0.0).rgb;
      if (length(streak * vec2(textureSize(picture, 0))) < 0.75) { gl_FragColor = vec4(here, 1.0); return; }
      float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
      vec3 sum = min(here, 16.0) * 0.5;
      float total = 0.5;
      for (int i = 0; i < ${STEPS}; i++) {
        vec2 uv = vUv + streak * (float(i) + jitter) / ${STEPS.toFixed(1)};
        // The car does not smear into the street behind it.
        if (moving && isCar(placeAt(uv, metresAt(uv)))) continue;
        sum += min(textureLod(picture, uv, 0.0).rgb, 16.0);
        total += 1.0;
      }
      gl_FragColor = vec4(sum / total, 1.0);
    }`,
  );
  const last = new THREE.Matrix4();
  const lift = new THREE.Matrix4();
  let known = false;

  return {
    // The camera jumped, so nothing moved.
    cut: () => (known = false),
    // Call this once in every frame, before `draw` and with the camera where it is.
    look(camera, root, dt) {
      const { uniforms } = pass;
      const { shutterSeconds, most } = data.effects.motion;
      uniforms.shutter.value = known && root && dt > 0 ? Math.min(1.5, shutterSeconds / dt) : 0;
      uniforms.most.value = most;
      uniforms.toBefore.value.multiplyMatrices(last, camera.matrixWorld);
      if (root) {
        const { halfWidth, halfLength, windscreen } = vehicle.body;
        const half = (windscreen.height + 0.5) / 2;
        uniforms.carHalf.value.set(halfWidth, half, halfLength);
        uniforms.toCar.value.copy(root.matrixWorld).multiply(lift.makeTranslation(0, half, 0)).invert().multiply(camera.matrixWorld);
      }
      last.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      known = true;
    },
    draw(source, target, { amount = 0, center, clearRadius = 0 }) {
      const { uniforms } = pass;
      uniforms.picture.value = source.texture;
      uniforms.amount.value = amount;
      if (center) uniforms.center.value.copy(center);
      uniforms.clearRadius.value = clearRadius;
      uniforms.aspect.value = source.width / source.height;
      pass.draw(target);
    },
  };
}
